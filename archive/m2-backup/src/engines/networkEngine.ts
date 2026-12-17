import type {
  BomLineItem,
  CustomerArchetype,
  EnvelopeContribution,
  MasterCatalog,
  NetworkSummary,
  NetworkTopologyOption,
  WorkloadProfile,
} from '../types/anchorProject';

export interface NetworkEngineOutput {
  items: BomLineItem[];
  summary: NetworkSummary;
  envelopeContribution: EnvelopeContribution;
}

export interface TopologyComparisonRow {
  option: NetworkTopologyOption;
  label: string;
  protocol: 'rocev2' | 'infiniband';
  oversubscriptionRatio: string;
  totalCapexInr: number;
  switchAirHeatKw: number;
  bestFor: string;
}

export function recommendDefaultTopology(
  archetype: CustomerArchetype,
  workload: WorkloadProfile,
  totalGpus: number
): NetworkTopologyOption {
  if (workload === 'multi_node_training') {
    return totalGpus >= 512 ? 'rail_only' : 'ib_8rail_fat_tree';
  }
  if (archetype === 'commercial_ai_factory') {
    return totalGpus >= 128 ? 'ib_8rail_fat_tree' : 'roce_4rail_balanced';
  }
  if (workload === 'agentic_long_context' || workload === 'hybrid_train_infer') {
    return 'roce_4rail_balanced';
  }
  return 'roce_2rail_oversub';
}

/**
 * Pure deterministic Engine 3: Compute NICs + Topology Choice -> Switches, Optics & Air Heat Delta.
 */
export function sizeNetwork(params: {
  totalNics: number;
  totalGpus: number;
  topology: NetworkTopologyOption;
  extraStoragePorts?: number;
  catalog: MasterCatalog;
}): NetworkEngineOutput {
  const storagePorts = params.extraStoragePorts ?? 0;
  const roceSwitch =
    params.catalog.network.switches.find((s) => s.protocol === 'rocev2') ??
    params.catalog.network.switches[0];
  const ibSwitch =
    params.catalog.network.switches.find((s) => s.protocol === 'infiniband') ??
    params.catalog.network.switches[0];
  const opticSku =
    params.catalog.network.optics.find((o) => o.skuId.includes('OPT')) ??
    params.catalog.network.optics[0];
  const dacSku =
    params.catalog.network.optics.find((o) => o.skuId.includes('DAC')) ??
    params.catalog.network.optics[0];

  let protocol: 'rocev2' | 'infiniband' = 'rocev2';
  let railsPerNode = 2;
  let oversubscriptionRatio = '2:1';
  let effectiveDownlinkPorts = Math.ceil(params.totalNics * 0.5) + storagePorts;
  let uplinkFactor = 0.5;
  let rationale = '';

  switch (params.topology) {
    case 'roce_2rail_oversub':
      protocol = 'rocev2';
      railsPerNode = 2;
      oversubscriptionRatio = '2:1 Oversubscribed';
      effectiveDownlinkPorts = Math.max(16, Math.ceil(params.totalNics * 0.5) + storagePorts);
      uplinkFactor = 0.5;
      rationale =
        '2-Rail RoCEv2 Leaf-Spine (2:1): Lowest fabric CapEx and switch heat; ideal for single-node replicated Sovereign RAG inference.';
      break;
    case 'roce_4rail_balanced':
      protocol = 'rocev2';
      railsPerNode = 4;
      oversubscriptionRatio = '1:1 Pod / 2:1 Spine';
      effectiveDownlinkPorts = Math.max(32, Math.ceil(params.totalNics * 0.75) + storagePorts);
      uplinkFactor = 0.75;
      rationale =
        '4-Rail Rail-Optimized RoCEv2: Protects TTFT & tail latency for disaggregated Prefill-Decode and RDMA KV-cache streaming.';
      break;
    case 'ib_8rail_fat_tree':
      protocol = 'infiniband';
      railsPerNode = 8;
      oversubscriptionRatio = '1:1 Non-Blocking Fat-Tree';
      effectiveDownlinkPorts = Math.max(64, params.totalNics + storagePorts);
      uplinkFactor = 1.0;
      rationale =
        '8-Rail Non-Blocking InfiniBand Fat-Tree: Peak AllReduce/All-to-All bandwidth for multi-node training and bare-metal GPUaaS factories.';
      break;
    case 'rail_only':
      protocol = 'infiniband';
      railsPerNode = 8;
      oversubscriptionRatio = 'Rail-Only (No Spine Tier)';
      effectiveDownlinkPorts = Math.max(64, params.totalNics + storagePorts);
      uplinkFactor = 0.0;
      rationale =
        'Rail-Only Topology: Eliminates spine switches and inter-tier optics (35-55% fabric savings) for dense scale-out clusters relying on NVLink intra-domain.';
      break;
    case 'dragonfly':
      protocol = 'infiniband';
      railsPerNode = 8;
      oversubscriptionRatio = 'Dragonfly (Direct Global Links)';
      effectiveDownlinkPorts = Math.max(64, params.totalNics + storagePorts);
      uplinkFactor = 0.35;
      rationale =
        'Dragonfly Topology: Cuts long-reach optical cable spend at multi-pod scale while maintaining adaptive multi-path routing.';
      break;
  }

  const sw = protocol === 'infiniband' ? ibSwitch : roceSwitch;
  // Reserve ports on each leaf switch for uplinks (except rail-only where all ports are downlinks)
  const usableDownlinksPerLeaf =
    uplinkFactor === 0
      ? Math.max(16, sw.portCount - 4)
      : Math.max(16, Math.floor(sw.portCount / (1 + uplinkFactor)));

  const leafSwitches = Math.max(2, Math.ceil(effectiveDownlinkPorts / usableDownlinksPerLeaf));
  const totalUplinkPorts =
    uplinkFactor === 0 ? 0 : Math.ceil(effectiveDownlinkPorts * uplinkFactor);
  const spineSwitches =
    uplinkFactor === 0
      ? 0
      : Math.max(2, Math.ceil((totalUplinkPorts * 2) / sw.portCount));

  const totalSwitches = leafSwitches + spineSwitches;

  // Intra-rack GPU/leaf links use DAC (~35% for small/medium, ~20% for large); inter-rack & spine links use DR4 optics
  const dacShare = params.totalGpus <= 64 ? 0.35 : 0.2;
  const dacCount = Math.round(effectiveDownlinkPorts * dacShare);
  const opticsCount = Math.max(
    16,
    (effectiveDownlinkPorts - dacCount) * 2 + totalUplinkPorts * 2
  );

  // Switch & optical transceiver air-cooled heat (all network heat is air-cooled!)
  const switchKw = totalSwitches * sw.powerKwMax;
  const opticsKw = (opticsCount * opticSku.powerWatts + dacCount * dacSku.powerWatts) / 1000;
  const switchAndOpticsAirKw = Number((switchKw + opticsKw).toFixed(2));

  // Pack up to 12 switches (24U + patch panels) per dedicated network rack
  const networkRacks = Math.max(1, Math.ceil(totalSwitches / 12));
  const totalSwitchWeightKg = totalSwitches * sw.weightKg;
  const maxSingleRackWeightKg = Math.round(
    Math.min(totalSwitchWeightKg, 12 * sw.weightKg) + 220
  );

  const items: BomLineItem[] = [
    {
      id: `net-sw-${sw.skuId}`,
      skuId: sw.skuId,
      name: `${sw.name} (${leafSwitches} Leaf + ${spineSwitches} Spine)`,
      category: 'network',
      qty: totalSwitches,
      unitCost: sw.unitCost,
      sourcingTier: 'catalog_verified',
      rationale,
    },
    {
      id: `net-opt-${opticSku.skuId}`,
      skuId: opticSku.skuId,
      name: opticSku.name,
      category: 'network',
      qty: opticsCount,
      unitCost: opticSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: 'Inter-rack leaf and spine 400G optical links.',
    },
    {
      id: `net-dac-${dacSku.skuId}`,
      skuId: dacSku.skuId,
      name: dacSku.name,
      category: 'network',
      qty: dacCount,
      unitCost: dacSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: 'Low-power intra-rack passive copper DAC links.',
    },
  ];

  return {
    items,
    summary: {
      topology: params.topology,
      protocol,
      railsPerNode,
      oversubscriptionRatio,
      leafSwitches,
      spineSwitches,
      opticsCount,
      dacCount,
      networkRacks,
      switchAndOpticsAirKw,
      rationale,
    },
    envelopeContribution: {
      itLoadKw: switchAndOpticsAirKw,
      dlcHeatKw: 0,
      airHeatKw: switchAndOpticsAirKw,
      racks: networkRacks,
      maxSingleRackWeightKg,
      footprintSqm: Number((networkRacks * 1.2).toFixed(2)),
    },
  };
}

export function compareNetworkTopologies(params: {
  totalNics: number;
  totalGpus: number;
  extraStoragePorts?: number;
  catalog: MasterCatalog;
}): TopologyComparisonRow[] {
  const options: Array<{ option: NetworkTopologyOption; label: string; bestFor: string }> = [
    {
      option: 'roce_2rail_oversub',
      label: '2-Rail RoCEv2 (2:1)',
      bestFor: 'Replicated Sovereign RAG inference (lowest CapEx)',
    },
    {
      option: 'roce_4rail_balanced',
      label: '4-Rail RoCEv2 (Balanced)',
      bestFor: 'Disaggregated Prefill-Decode & RDMA KV-Cache',
    },
    {
      option: 'ib_8rail_fat_tree',
      label: '8-Rail InfiniBand (1:1)',
      bestFor: 'Multi-node training & Commercial GPUaaS',
    },
  ];

  return options.map((o) => {
    const res = sizeNetwork({
      totalNics: params.totalNics,
      totalGpus: params.totalGpus,
      topology: o.option,
      extraStoragePorts: params.extraStoragePorts,
      catalog: params.catalog,
    });
    const totalCapexInr = res.items.reduce((acc, i) => acc + i.qty * i.unitCost, 0);
    return {
      option: o.option,
      label: o.label,
      protocol: res.summary.protocol,
      oversubscriptionRatio: res.summary.oversubscriptionRatio,
      totalCapexInr,
      switchAirHeatKw: res.summary.switchAndOpticsAirKw,
      bestFor: o.bestFor,
    };
  });
}

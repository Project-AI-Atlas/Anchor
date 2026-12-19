import type {
  BomLineItem,
  CustomerArchetype,
  EnvelopeContribution,
  MasterCatalog,
  NetworkSummary,
  NetworkTopologyOption,
  WorkloadProfile,
  XdrSwitchCoolingDomain,
  XdrSwitchPlacement,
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

export interface XdrPlacementTcoRow {
  id: string;
  label: string;
  coolingDomain: XdrSwitchCoolingDomain;
  placement: XdrSwitchPlacement;
  switchCapexInr: number;
  cablingOpticsCapexInr: number;
  airCoolingOverheadKw: number;
  dlcCoolingKw: number;
  threeYearCoolingOpexInr: number;
  totalThreeYearTcoInr: number;
  cablingSummary: string;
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

export function sizeNetwork(params: {
  totalNics: number;
  totalGpus: number;
  topology: NetworkTopologyOption;
  extraStoragePorts?: number;
  switchCoolingDomain?: XdrSwitchCoolingDomain;
  switchPlacementDistance?: XdrSwitchPlacement;
  catalog: MasterCatalog;
}): NetworkEngineOutput {
  const storagePorts = params.extraStoragePorts ?? 0;
  const coolingDomain: XdrSwitchCoolingDomain = params.switchCoolingDomain ?? 'air_19in';
  const placement: XdrSwitchPlacement = params.switchPlacementDistance ?? 'adjacent_in_row';

  const roceSwitch =
    params.catalog.network.switches.find(
      (s) => s.protocol === 'rocev2' && (s.role === 'ai_leaf_spine' || !s.role)
    ) ?? params.catalog.network.switches[0];

  const ibAirSwitch =
    params.catalog.network.switches.find(
      (s) => s.protocol === 'infiniband' && s.coolingDomain !== 'mgx_dlc_busbar'
    ) ??
    params.catalog.network.switches.find((s) => s.protocol === 'infiniband') ??
    params.catalog.network.switches[0];

  const dlcSwitch = params.catalog.network.switches.find(
    (s) => s.coolingDomain === 'mgx_dlc_busbar'
  );

  const optic800 = params.catalog.network.optics.find((o) => o.speedGbps >= 800 && o.mediaType === 'smf_optic');
  const optic400 = params.catalog.network.optics.find((o) => o.skuId.includes('OPT'));
  const acc800 = params.catalog.network.optics.find((o) => o.mediaType === 'active_acc');
  const dac400 = params.catalog.network.optics.find((o) => o.skuId.includes('DAC'));
  const mpoTrunk = params.catalog.network.optics.find((o) => o.mediaType === 'mpo_trunk');

  const opticSku =
    (placement === 'segregated_air_hall' && optic800 ? optic800 : optic400) ??
    params.catalog.network.optics[0];
  const dacSku =
    (coolingDomain === 'mgx_dlc_busbar' && acc800 ? acc800 : dac400) ??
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

  const sw =
    coolingDomain === 'mgx_dlc_busbar' && dlcSwitch
      ? dlcSwitch
      : protocol === 'infiniband'
        ? ibAirSwitch
        : roceSwitch;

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

  const dacShare =
    placement === 'segregated_air_hall'
      ? 0.0
      : coolingDomain === 'mgx_dlc_busbar'
        ? 0.85
        : params.totalGpus <= 64
          ? 0.35
          : 0.2;

  const dacCount = Math.round(effectiveDownlinkPorts * dacShare);
  const opticsCount = Math.max(
    16,
    (effectiveDownlinkPorts - dacCount) * 2 + totalUplinkPorts * 2
  );

  const switchTotalKw = totalSwitches * sw.powerKwMax;
  const switchDlcPct = sw.coolingDomain === 'mgx_dlc_busbar' ? (sw.dlcSharePct ?? 85) / 100 : 0;
  const switchDlcHeatKw = Number((switchTotalKw * switchDlcPct).toFixed(2));
  const switchAirKw = switchTotalKw - switchDlcHeatKw;

  const opticsKw = (opticsCount * opticSku.powerWatts + dacCount * dacSku.powerWatts) / 1000;
  const switchAndOpticsAirKw = Number((switchAirKw + opticsKw).toFixed(2));
  const totalNetworkItKw = Number((switchDlcHeatKw + switchAndOpticsAirKw).toFixed(2));

  const switchesPerRack = sw.uHeight >= 4 ? 8 : 12;
  const networkRacks = Math.max(1, Math.ceil(totalSwitches / switchesPerRack));
  const totalSwitchWeightKg = totalSwitches * sw.weightKg;
  const maxSingleRackWeightKg = Math.round(
    Math.min(totalSwitchWeightKg, switchesPerRack * sw.weightKg) + 220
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
      rationale:
        placement === 'segregated_air_hall'
          ? 'Long-reach (>10m) segregated air-hall optical transceivers for leaf & spine runs.'
          : 'Inter-rack leaf and spine optical links.',
    },
  ];

  if (dacCount > 0) {
    items.push({
      id: `net-dac-${dacSku.skuId}`,
      skuId: dacSku.skuId,
      name: dacSku.name,
      category: 'network',
      qty: dacCount,
      unitCost: dacSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: 'Short-reach (<=3-5m) adjacent in-row low-power copper DAC/ACC links.',
    });
  }

  let trunkCapex = 0;
  if (placement === 'segregated_air_hall' && mpoTrunk) {
    const trunkQty = Math.max(4, Math.ceil(opticsCount / 16));
    trunkCapex = trunkQty * mpoTrunk.unitCost;
    items.push({
      id: `net-mpo-${mpoTrunk.skuId}`,
      skuId: mpoTrunk.skuId,
      name: mpoTrunk.name,
      category: 'network',
      qty: trunkQty,
      unitCost: mpoTrunk.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: 'Pre-terminated 30m MPO-12 fiber trunks bridging DLC compute rows to segregated air-cooled switch hall.',
    });
  }

  const cableAndOpticsCapexInr =
    opticsCount * opticSku.unitCost + dacCount * dacSku.unitCost + trunkCapex;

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
      switchCoolingDomain: coolingDomain,
      switchPlacementDistance: placement,
      switchDlcHeatKw,
      cableAndOpticsCapexInr,
      rationale,
    },
    envelopeContribution: {
      itLoadKw: totalNetworkItKw,
      dlcHeatKw: switchDlcHeatKw,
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

export function compareXdrPlacementTco(params: {
  totalNics: number;
  totalGpus: number;
  topology: NetworkTopologyOption;
  extraStoragePorts?: number;
  gridTariffInrPerKwh?: number;
  catalog: MasterCatalog;
}): XdrPlacementTcoRow[] {
  const tariff = params.gridTariffInrPerKwh ?? 9.2;
  const scenarios: Array<{
    id: string;
    label: string;
    coolingDomain: XdrSwitchCoolingDomain;
    placement: XdrSwitchPlacement;
    airCoolingOverheadFactor: number;
    cablingSummary: string;
  }> = [
    {
      id: 'xdr_dlc_adjacent',
      label: 'Liquid MGX Switch · Adjacent In-Row (≤4m Copper)',
      coolingDomain: 'mgx_dlc_busbar',
      placement: 'adjacent_in_row',
      airCoolingOverheadFactor: 0.14,
      cablingSummary: '85% passive/active copper ACC (≤4m) + 85% liquid-cooled switches',
    },
    {
      id: 'xdr_air_adjacent',
      label: 'Air 19" Switch · Adjacent In-Row (≤5m Mixed)',
      coolingDomain: 'air_19in',
      placement: 'adjacent_in_row',
      airCoolingOverheadFactor: 0.32,
      cablingSummary: 'Short in-row copper downlinks + inter-row optics; air-side RDHX cooling',
    },
    {
      id: 'xdr_air_segregated',
      label: 'Air 19" Switch · Segregated Air Hall (>10m All-Fiber)',
      coolingDomain: 'air_19in',
      placement: 'segregated_air_hall',
      airCoolingOverheadFactor: 0.4,
      cablingSummary: '100% 800G DR8 optical transceivers + 30m MPO-12 trunks + extra hall CRAH watts',
    },
  ];

  return scenarios.map((sc) => {
    const out = sizeNetwork({
      totalNics: params.totalNics,
      totalGpus: params.totalGpus,
      topology: params.topology,
      extraStoragePorts: params.extraStoragePorts,
      switchCoolingDomain: sc.coolingDomain,
      switchPlacementDistance: sc.placement,
      catalog: params.catalog,
    });
    const swItem = out.items[0];
    const switchCapexInr = swItem ? swItem.qty * swItem.unitCost : 0;
    const cablingOpticsCapexInr = out.summary.cableAndOpticsCapexInr ?? 0;
    const totalNetKw = out.envelopeContribution.itLoadKw;
    const coolingExtraKw = Number(
      (
        out.summary.switchAndOpticsAirKw * sc.airCoolingOverheadFactor +
        (out.summary.switchDlcHeatKw ?? 0) * 0.08
      ).toFixed(2)
    );
    const threeYearCoolingOpexInr = Math.round(
      (totalNetKw + coolingExtraKw) * 8760 * 3 * 0.85 * tariff
    );
    return {
      id: sc.id,
      label: sc.label,
      coolingDomain: sc.coolingDomain,
      placement: sc.placement,
      switchCapexInr,
      cablingOpticsCapexInr,
      airCoolingOverheadKw: Number((out.summary.switchAndOpticsAirKw + coolingExtraKw).toFixed(2)),
      dlcCoolingKw: out.summary.switchDlcHeatKw ?? 0,
      threeYearCoolingOpexInr,
      totalThreeYearTcoInr: switchCapexInr + cablingOpticsCapexInr + threeYearCoolingOpexInr,
      cablingSummary: sc.cablingSummary,
    };
  });
}

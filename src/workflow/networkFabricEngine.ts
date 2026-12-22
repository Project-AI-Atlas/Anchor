import type { AiFactoryIntakeLedger, CalculationStepRow } from './calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type ScaleOutFabricTechId =
  | 'infiniband_xdr_800g'
  | 'spectrum_x_roce_800g'
  | 'roce_400g';

export type FabricOversubscriptionRatio = 1.0 | 1.5 | 2.0;

export type InterconnectMediaType =
  | 'auto_reach_hybrid'
  | 'dac_copper_short'
  | 'aec_active_copper'
  | 'osfp_dr8_optical';

export type SpinePlacementMode = 'middle_of_row' | 'end_of_row';

export interface NetworkFabricDesignInput {
  scaleOutTech: ScaleOutFabricTechId;
  oversubscriptionRatio: FabricOversubscriptionRatio;
  switchRadixPorts: 64 | 128;
  interconnectMedia: InterconnectMediaType;
  dedicatedStorageFabric: boolean;
  northSouthUplinkGbps: number;
  oobRedundantPairsPerRow: boolean;
  /** Physical cabling geometry inputs (editable — zero hidden layout assumptions!) */
  rackPitchMeters: number;
  overheadTrayDropMeters: number;
  racksPerRow: number;
  spinePlacement: SpinePlacementMode;
  /** Tracks which fields user explicitly locked/modified */
  userModifiedFields?: string[];
}

export type CablePlaneTag = 'EW' | 'STORAGE_RDMA' | 'NS' | 'OOB';
export type CableMediumKind = 'copper_dac' | 'copper_aec' | 'fiber_smf' | 'copper_cat6a';

export interface PhysicalRackNodeSpec {
  rackId: string;
  rackKind: 'compute' | 'storage' | 'network_spine' | 'mmr_border';
  label: string;
  rowIndex: number;
  slotIndexInRow: number;
  nodeCount: number;
  gpuCount: number;
  ewPorts: number;
  storageRdmaPorts: number;
  nsPorts: number;
  oobPorts: number;
  powerKw: number;
}

export interface RackCableRunSpec {
  runId: string;
  plane: CablePlaneTag;
  fromRackId: string;
  toRackId: string;
  cableCount: number;
  calculatedMeters: number;
  standardLengthMeters: number;
  medium: CableMediumKind;
  mediumLabel: string;
  transceiversCount: number;
  cableWattsTotal: number;
  totalLinearMeters: number;
  skuHint: string;
}

export interface CableLengthBucketSummary {
  bucketKey: string;
  plane: CablePlaneTag;
  medium: CableMediumKind;
  mediumLabel: string;
  standardLengthMeters: number;
  cableCount: number;
  totalLinearMeters: number;
  transceiversCount: number;
  estimatedWatts: number;
  skuSpec: string;
}

export interface NetworkPlaneSummary {
  planeId: 'plane_1_ai_scaleout' | 'plane_2_storage_rdma' | 'plane_3_north_south' | 'plane_4_oob_mgmt';
  planeTag: CablePlaneTag;
  planeLabel: string;
  protocolSpec: string;
  endpointPortsConsumed: number;
  leafSwitches: number;
  spineSwitches: number;
  tierCount: 1 | 2;
  transceiversOrCables: number;
  mediaLabel: string;
  switchPowerKw: number;
  rackUnitsUsed: number;
  latencyNote: string;
}

export interface NetworkFabricBomRow {
  slotCode: string;
  subsystem: string;
  spec: string;
  qty: string;
  unitCountNumeric: number;
  unitLabel: string;
  tier: 'Catalog Tier-1' | 'Advisory Tier-2';
  note: string;
}

export interface NetworkFabricTradeOff {
  decisionArea: string;
  chosen: string;
  alternative: string;
  rationale: string;
}

export interface NetworkFabricDesignResult {
  isEdgeFleet: boolean;
  scaleOutTechLabel: string;
  oversubscriptionLabel: string;
  planes: NetworkPlaneSummary[];
  /** Physical rack layout & cable runs across all racks/nodes for interactive diagram & BOM */
  physicalRacks: PhysicalRackNodeSpec[];
  cableRuns: RackCableRunSpec[];
  cableLengthSummary: CableLengthBucketSummary[];
  totalCopperCables: number;
  totalFiberCables: number;
  totalOpticalTransceivers: number;
  totalCableLinearMeters: number;
  copperSharePct: number;
  fiberSharePct: number;
  opticsAndCablePowerKw: number;
  totalComputeNicPorts: number;
  totalStorageRdmaPorts: number;
  totalSwitchesAllPlanes: number;
  totalLeafSwitches: number;
  totalSpineSwitches: number;
  totalTransceiversAndCables: number;
  totalNetworkPowerKw: number;
  networkRackCount: number;
  networkRackWeightKg: number;
  estimatedAllReduceHopLatencyUs: number;
  headlineSummary: string;
  primaryTradeOff: string;
  mdcHandoffContract: string;
  cloudHandoffContract: string;
  calculationSteps: CalculationStepRow[];
  equationsText: string;
  tradeOffs: NetworkFabricTradeOff[];
  bomRows: NetworkFabricBomRow[];
}

export const SCALE_OUT_TECH_CATALOG: Record<
  ScaleOutFabricTechId,
  {
    label: string;
    shortLabel: string;
    portSpeedGbps: number;
    defaultRadix: 64 | 128;
    kwPerSwitch: number;
    hopLatencyUs: number;
    switchModel: string;
  }
> = {
  infiniband_xdr_800g: {
    label: '800G InfiniBand XDR (SHARP In-Network Reduction)',
    shortLabel: '800G IB XDR',
    portSpeedGbps: 800,
    defaultRadix: 64,
    kwPerSwitch: 3.4,
    hopLatencyUs: 0.42,
    switchModel: '64-Port 800G Quantum-X800 Liquid/Air Switch (2U)',
  },
  spectrum_x_roce_800g: {
    label: '800G Spectrum-X / RoCEv2 (Adaptive Routing + Telemetry)',
    shortLabel: '800G RoCEv2',
    portSpeedGbps: 800,
    defaultRadix: 64,
    kwPerSwitch: 3.1,
    hopLatencyUs: 0.78,
    switchModel: '64-Port 800G Spectrum-X Ethernet AI Switch (2U)',
  },
  roce_400g: {
    label: '400G RoCEv2 (Cost-Optimized Leaf-Spine Serving Fabric)',
    shortLabel: '400G RoCEv2',
    portSpeedGbps: 400,
    defaultRadix: 128,
    kwPerSwitch: 2.2,
    hopLatencyUs: 0.95,
    switchModel: '128-Port 400G Ultra-Ethernet / RoCEv2 Switch (2U)',
  },
};

export function createDefaultNetworkFabricInput(
  strategyInput?: StrategyWorkloadInput
): NetworkFabricDesignInput {
  const isFleet = strategyInput?.sizingDirection === 'fleet_unit_x_sites';
  return {
    scaleOutTech: isFleet ? 'roce_400g' : 'infiniband_xdr_800g',
    oversubscriptionRatio: 1.0,
    switchRadixPorts: isFleet ? 128 : 64,
    interconnectMedia: 'auto_reach_hybrid',
    dedicatedStorageFabric: true,
    northSouthUplinkGbps: 800,
    oobRedundantPairsPerRow: true,
    rackPitchMeters: 0.9,
    overheadTrayDropMeters: 3.6,
    racksPerRow: 12,
    spinePlacement: 'middle_of_row',
    userModifiedFields: [],
  };
}

const STANDARD_CABLE_LENGTHS_M = [2, 3, 5, 7, 10, 15, 20, 30, 50];

function snapToStandardCableLength(meters: number): number {
  for (let i = 0; i < STANDARD_CABLE_LENGTHS_M.length; i++) {
    if (meters <= STANDARD_CABLE_LENGTHS_M[i]) return STANDARD_CABLE_LENGTHS_M[i];
  }
  return Math.ceil(meters / 10) * 10;
}

function calcLeafSpineCounts(
  endpointPorts: number,
  radix: number,
  oversubscription: number
): {
  leafSwitches: number;
  spineSwitches: number;
  tierCount: 1 | 2;
  downlinksPerLeaf: number;
  uplinksPerLeaf: number;
  interTierLinks: number;
} {
  if (endpointPorts <= 0) {
    return {
      leafSwitches: 0,
      spineSwitches: 0,
      tierCount: 1,
      downlinksPerLeaf: 0,
      uplinksPerLeaf: 0,
      interTierLinks: 0,
    };
  }
  if (endpointPorts <= radix) {
    const leafSwitches = Math.min(2, Math.max(2, Math.ceil(endpointPorts / Math.floor(radix / 2))));
    return {
      leafSwitches,
      spineSwitches: 0,
      tierCount: 1,
      downlinksPerLeaf: Math.ceil(endpointPorts / 2),
      uplinksPerLeaf: 0,
      interTierLinks: 0,
    };
  }

  const downlinksPerLeaf = Math.max(
    16,
    Math.floor((radix * oversubscription) / (oversubscription + 1))
  );
  const uplinksPerLeaf = Math.max(8, radix - downlinksPerLeaf);
  const leafSwitches = Math.max(2, Math.ceil(endpointPorts / downlinksPerLeaf));
  const totalUplinkPorts = leafSwitches * uplinksPerLeaf;
  const spineSwitches = Math.max(2, Math.ceil(totalUplinkPorts / radix));

  return {
    leafSwitches,
    spineSwitches,
    tierCount: 2,
    downlinksPerLeaf,
    uplinksPerLeaf,
    interTierLinks: totalUplinkPorts,
  };
}

function resolveHighSpeedMedium(
  lengthMeters: number,
  policy: InterconnectMediaType,
  speedLabel: string
): {
  medium: CableMediumKind;
  mediumLabel: string;
  transceiversPerLink: number;
  wattsPerLink: number;
  skuHint: string;
} {
  const is800 = speedLabel.includes('800');
  if (policy === 'osfp_dr8_optical') {
    return {
      medium: 'fiber_smf',
      mediumLabel: `${speedLabel} SMF Optical (OSFP ${is800 ? 'DR8' : 'DR4'} + MPO-12)`,
      transceiversPerLink: 2,
      wattsPerLink: is800 ? 30 : 18,
      skuHint: `${speedLabel} OSFP Optical + SMF MPO-12`,
    };
  }
  if (policy === 'dac_copper_short') {
    if (lengthMeters <= 3.0) {
      return {
        medium: 'copper_dac',
        mediumLabel: `${speedLabel} Passive Copper DAC`,
        transceiversPerLink: 0,
        wattsPerLink: 0.5,
        skuHint: `${speedLabel} Passive Copper DAC`,
      };
    }
    return {
      medium: 'fiber_smf',
      mediumLabel: `${speedLabel} SMF Optical (exceeds 3m DAC reach)`,
      transceiversPerLink: 2,
      wattsPerLink: is800 ? 30 : 18,
      skuHint: `${speedLabel} OSFP Optical + SMF MPO-12`,
    };
  }
  if (policy === 'aec_active_copper') {
    if (lengthMeters <= 5.5) {
      return {
        medium: 'copper_aec',
        mediumLabel: `${speedLabel} Active Copper AEC`,
        transceiversPerLink: 0,
        wattsPerLink: is800 ? 10 : 6,
        skuHint: `${speedLabel} Active Electrical Cable (AEC)`,
      };
    }
    return {
      medium: 'fiber_smf',
      mediumLabel: `${speedLabel} SMF Optical (exceeds 5m AEC reach)`,
      transceiversPerLink: 2,
      wattsPerLink: is800 ? 30 : 18,
      skuHint: `${speedLabel} OSFP Optical + SMF MPO-12`,
    };
  }
  // auto_reach_hybrid: <=3m Passive DAC, <=5m Active AEC, >5m SMF Fiber Optical
  if (lengthMeters <= 3.0) {
    return {
      medium: 'copper_dac',
      mediumLabel: `${speedLabel} Passive Copper DAC (Auto <=3m)`,
      transceiversPerLink: 0,
      wattsPerLink: 0.5,
      skuHint: `${speedLabel} Passive Copper DAC`,
    };
  }
  if (lengthMeters <= 5.5) {
    return {
      medium: 'copper_aec',
      mediumLabel: `${speedLabel} Active Copper AEC (Auto <=5m)`,
      transceiversPerLink: 0,
      wattsPerLink: is800 ? 10 : 6,
      skuHint: `${speedLabel} Active Electrical Cable (AEC)`,
    };
  }
  return {
    medium: 'fiber_smf',
    mediumLabel: `${speedLabel} SMF Optical Fiber (Auto >5m)`,
    transceiversPerLink: 2,
    wattsPerLink: is800 ? 30 : 18,
    skuHint: `${speedLabel} OSFP Optical + SMF MPO-12`,
  };
}

function manhattanCableMeters(
  from: PhysicalRackNodeSpec,
  to: PhysicalRackNodeSpec,
  rackPitchM: number,
  overheadDropM: number
): number {
  const horizSlots = Math.abs(from.slotIndexInRow - to.slotIndexInRow);
  const rowJumpM = Math.abs(from.rowIndex - to.rowIndex) * 4.2; // cold/hot aisle + cross-row ladder
  const rawMeters = horizSlots * rackPitchM + rowJumpM + overheadDropM;
  return Number(rawMeters.toFixed(1));
}

function aggregateCableBuckets(runs: RackCableRunSpec[]): CableLengthBucketSummary[] {
  const map = new Map<string, CableLengthBucketSummary>();
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const key = `${r.plane}|${r.medium}|${r.standardLengthMeters}`;
    const existing = map.get(key);
    if (existing) {
      existing.cableCount += r.cableCount;
      existing.totalLinearMeters = Number((existing.totalLinearMeters + r.totalLinearMeters).toFixed(1));
      existing.transceiversCount += r.transceiversCount;
      existing.estimatedWatts = Number((existing.estimatedWatts + r.cableWattsTotal).toFixed(1));
    } else {
      map.set(key, {
        bucketKey: key,
        plane: r.plane,
        medium: r.medium,
        mediumLabel: r.mediumLabel,
        standardLengthMeters: r.standardLengthMeters,
        cableCount: r.cableCount,
        totalLinearMeters: r.totalLinearMeters,
        transceiversCount: r.transceiversCount,
        estimatedWatts: r.cableWattsTotal,
        skuSpec: `${r.skuHint} — ${r.standardLengthMeters}m`,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.plane !== b.plane) return a.plane.localeCompare(b.plane);
    return a.standardLengthMeters - b.standardLengthMeters;
  });
}

/**
 * Deterministic Wave B2 (`WBS-2.3`) 4-Plane Network Fabric, Physical Rack-to-Rack Cabling,
 * Copper-vs-Fiber Reach Engine & Pricing-Ready BOM Generator.
 */
export function evaluateNetworkFabricDesign(
  strategyInput: StrategyWorkloadInput,
  computeDesignInput: ComputeStorageDesignInput,
  networkInput: NetworkFabricDesignInput,
  intakeLedger?: AiFactoryIntakeLedger
): NetworkFabricDesignResult {
  const safeCsInput = computeDesignInput ?? createDefaultComputeStorageInput(strategyInput);
  const cs = evaluateComputeStorageDesign(strategyInput, safeCsInput, intakeLedger);
  const tech = SCALE_OUT_TECH_CATALOG[networkInput.scaleOutTech] ?? SCALE_OUT_TECH_CATALOG.infiniband_xdr_800g;
  const modified = new Set(networkInput.userModifiedFields || []);
  const provFor = (field: string): 'USER_LOCKED' | 'CONTAINS_ASSUMPTION' =>
    modified.has(field) ? 'USER_LOCKED' : 'CONTAINS_ASSUMPTION';

  const rackPitchM = Math.max(0.6, Math.min(1.5, networkInput.rackPitchMeters || 0.9));
  const overheadDropM = Math.max(1.5, Math.min(8.0, networkInput.overheadTrayDropMeters || 3.6));
  const racksPerRow = Math.max(4, Math.min(24, Math.round(networkInput.racksPerRow || 12)));

  // 1. Mobile / Distributed Edge Classical-ML Fleet Path
  if (cs.isEdgeFleet) {
    const pods = Math.max(1, strategyInput.edgeFleet.fleetContainerCount);
    const ingressGbps = strategyInput.edgeFleet.sensorIngressGbpsPerPod;
    const perPodSwitches = 2;
    const totalEdgeSwitches = pods * perPodSwitches;
    const totalWanRouters = pods;
    const totalPowerKw = Number((pods * 0.65).toFixed(1));
    const totalLinks = pods * 16;

    const physicalRacks: PhysicalRackNodeSpec[] = [
      {
        rackId: 'POD-01',
        rackKind: 'compute',
        label: `Representative Pod (×${pods} Identical Units)`,
        rowIndex: 0,
        slotIndexInRow: 0,
        nodeCount: 4,
        gpuCount: Math.max(2, Math.round(cs.finalProvisionedAccelerators / pods)),
        ewPorts: 16,
        storageRdmaPorts: 4,
        nsPorts: 2,
        oobPorts: 4,
        powerKw: Math.round(cs.totalComputeItKw / pods),
      },
      {
        rackId: 'POD-SW',
        rackKind: 'network_spine',
        label: 'In-Pod Dual TSN/PTP Switch + Backhaul',
        rowIndex: 0,
        slotIndexInRow: 1,
        nodeCount: 3,
        gpuCount: 0,
        ewPorts: 16,
        storageRdmaPorts: 4,
        nsPorts: 2,
        oobPorts: 4,
        powerKw: 0.65,
      },
    ];

    const cableRuns: RackCableRunSpec[] = [
      {
        runId: 'edge-ew',
        plane: 'EW',
        fromRackId: 'POD-01',
        toRackId: 'POD-SW',
        cableCount: totalLinks,
        calculatedMeters: 2.0,
        standardLengthMeters: 2,
        medium: 'copper_dac',
        mediumLabel: '100G Industrial Copper DAC (In-Pod)',
        transceiversCount: 0,
        cableWattsTotal: Number((totalLinks * 0.3).toFixed(1)),
        totalLinearMeters: totalLinks * 2,
        skuHint: '100G Rugged Twinax DAC',
      },
      {
        runId: 'edge-ns',
        plane: 'NS',
        fromRackId: 'POD-SW',
        toRackId: 'POD-01',
        cableCount: pods * 2,
        calculatedMeters: 5.0,
        standardLengthMeters: 5,
        medium: 'fiber_smf',
        mediumLabel: 'IP67 Bulkhead Tactical SMF Fiber / RF Feed',
        transceiversCount: pods * 4,
        cableWattsTotal: Number((pods * 4 * 2).toFixed(1)),
        totalLinearMeters: pods * 10,
        skuHint: 'Tactical IP67 SMF Patch + RF Feed',
      },
      {
        runId: 'edge-oob',
        plane: 'OOB',
        fromRackId: 'POD-01',
        toRackId: 'POD-SW',
        cableCount: pods * 4,
        calculatedMeters: 2.0,
        standardLengthMeters: 2,
        medium: 'copper_cat6a',
        mediumLabel: 'Shielded Cat6A BMC Patch (In-Pod)',
        transceiversCount: 0,
        cableWattsTotal: 0,
        totalLinearMeters: pods * 8,
        skuHint: 'Cat6A S/FTP Patch Cord',
      },
    ];

    const cableLengthSummary = aggregateCableBuckets(cableRuns);
    const totalCopperCables = totalLinks + pods * 4;
    const totalFiberCables = pods * 2;
    const totalLinearM = cableRuns.reduce((a, r) => a + r.totalLinearMeters, 0);

    const planes: NetworkPlaneSummary[] = [
      {
        planeId: 'plane_1_ai_scaleout',
        planeTag: 'EW',
        planeLabel: 'Plane 1 · Deterministic In-Pod Sensor & TSN/PTP Fabric',
        protocolSpec: '25G/100G Time-Sensitive Networking (IEEE 802.1AS PTP)',
        endpointPortsConsumed: cs.totalComputeNicPorts,
        leafSwitches: totalEdgeSwitches,
        spineSwitches: 0,
        tierCount: 1,
        transceiversOrCables: totalLinks,
        mediaLabel: 'Industrial 100G Copper DAC (2m In-Pod)',
        switchPowerKw: Number((pods * 0.45).toFixed(1)),
        rackUnitsUsed: pods * 2,
        latencyNote: 'Sub-2 µs deterministic local hop (zero WAN in actuation loop)',
      },
      {
        planeId: 'plane_3_north_south',
        planeTag: 'NS',
        planeLabel: 'Plane 3 · Async Edge-to-Hub Telemetry & Model Sync Backhaul',
        protocolSpec: 'Dual-SIM 5G / LEO Satcom / Optical Burst Sync',
        endpointPortsConsumed: pods * 2,
        leafSwitches: totalWanRouters,
        spineSwitches: 0,
        tierCount: 1,
        transceiversOrCables: pods * 2,
        mediaLabel: 'Rugged IP67 External Bulkhead Fiber/RF',
        switchPowerKw: Number((pods * 0.2).toFixed(1)),
        rackUnitsUsed: pods,
        latencyNote: 'Async store-and-forward outside real-time loop',
      },
    ];

    const steps: CalculationStepRow[] = [
      {
        stepNumber: 1,
        title: 'Upstream Wave B1 Fleet Port & Ingress Handshake',
        formulaDisplay: `${pods} rugged pods × ${ingressGbps} Gbps sensor ingress (${cs.totalComputeNicPorts} NIC ports)`,
        resultDisplay: `${pods} Autonomous Edge Switching Enclaves`,
        provenance: 'USER_LOCKED',
        note: 'Zero cross-pod east-west dependency during real-time inference',
      },
      {
        stepNumber: 2,
        title: 'In-Pod Copper DAC & Bulkhead Cable Schedule',
        formulaDisplay: `${totalLinks}× 2m 100G DAC + ${pods * 2}× 5m IP67 Fiber + ${pods * 4}× 2m Cat6A OOB`,
        resultDisplay: `${totalLinearM.toLocaleString()} m Total Cabling (${totalCopperCables} Copper / ${totalFiberCables} Fiber)`,
        provenance: 'CONTAINS_ASSUMPTION',
        note: 'Sealed in-pod routing keeps copper <=2m with zero optical power penalty',
      },
    ];

    return {
      isEdgeFleet: true,
      scaleOutTechLabel: 'Deterministic In-Pod TSN/PTP + Async Backhaul',
      oversubscriptionLabel: '1:1 Local Non-Blocking',
      planes,
      physicalRacks,
      cableRuns,
      cableLengthSummary,
      totalCopperCables,
      totalFiberCables,
      totalOpticalTransceivers: pods * 4,
      totalCableLinearMeters: totalLinearM,
      copperSharePct: Math.round((totalCopperCables / Math.max(1, totalCopperCables + totalFiberCables)) * 100),
      fiberSharePct: Math.round((totalFiberCables / Math.max(1, totalCopperCables + totalFiberCables)) * 100),
      opticsAndCablePowerKw: Number((cableRuns.reduce((a, r) => a + r.cableWattsTotal, 0) / 1000).toFixed(2)),
      totalComputeNicPorts: cs.totalComputeNicPorts,
      totalStorageRdmaPorts: cs.totalStorageRdmaPorts,
      totalSwitchesAllPlanes: totalEdgeSwitches + totalWanRouters,
      totalLeafSwitches: totalEdgeSwitches,
      totalSpineSwitches: 0,
      totalTransceiversAndCables: totalLinks + pods * 6,
      totalNetworkPowerKw: totalPowerKw,
      networkRackCount: 0,
      networkRackWeightKg: 0,
      estimatedAllReduceHopLatencyUs: 1.8,
      headlineSummary: `${totalEdgeSwitches} Rugged TSN Switches + ${totalWanRouters} Backhaul Gateways across ${pods} Pods (${totalLinearM.toLocaleString()} m cabling)`,
      primaryTradeOff: `In-pod 2m passive copper DAC keeps p99.9 actuation <= ${strategyInput.edgeFleet.latencyCeilingMs} ms even during complete WAN blackout.`,
      mdcHandoffContract: `Wave C Handoff [Edge Network]: 3U per container (${(totalPowerKw / pods).toFixed(2)} kW/pod) + IP67 bulkhead fiber/RF passthrough.`,
      cloudHandoffContract: `Wave C Handoff [Fleet Control]: Async GitOps model sync & telemetry bursts over ${totalWanRouters} SD-WAN gateways.`,
      calculationSteps: steps,
      equationsText: steps.map((s) => `Step ${s.stepNumber}: ${s.formulaDisplay} => ${s.resultDisplay}`).join('\n'),
      tradeOffs: [
        {
          decisionArea: 'In-Pod Passive Copper DAC vs Optical Fiber',
          chosen: '2m Passive Copper DAC (In-Pod)',
          alternative: 'Optical Transceivers Inside Container',
          rationale: 'Short 2m in-pod runs avoid optical thermal sensitivity under -10C to +50C field swings.',
        },
      ],
      bomRows: [
        {
          slotCode: 'WBS-2.3-EDGE-01',
          subsystem: 'Rugged Industrial 25G/100G TSN/PTP Switches',
          spec: 'MIL-STD Extended-Temp Dual-Feed 1U',
          qty: `${totalEdgeSwitches} Switches`,
          unitCountNumeric: totalEdgeSwitches,
          unitLabel: 'Switches',
          tier: 'Catalog Tier-1',
          note: `${ingressGbps} Gbps/pod deterministic local ingest`,
        },
        {
          slotCode: 'WBS-2.3-CBL-01',
          subsystem: 'In-Pod Copper DAC, Tactical Fiber & Cat6A OOB Cabling',
          spec: `100G DAC (2m) + IP67 SMF Fiber (5m) + Cat6A OOB (2m)`,
          qty: `${totalCopperCables + totalFiberCables} Cables (${totalLinearM.toLocaleString()} m)`,
          unitCountNumeric: totalCopperCables + totalFiberCables,
          unitLabel: 'Cables',
          tier: 'Catalog Tier-1',
          note: `${totalCopperCables} copper / ${totalFiberCables} fiber`,
        },
      ],
    };
  }

  // 2. Datacenter / AI Factory 4-Plane Leaf-Spine Calculation
  const computePorts = Math.max(8, cs.totalComputeNicPorts);
  const storagePorts = Math.max(0, cs.totalStorageRdmaPorts);
  const totalComputeRacks = Math.max(1, cs.totalComputeRacks);
  const totalStorageRacks = Math.max(0, cs.totalStorageRacks);
  const totalComputeAndStorageRacks = totalComputeRacks + totalStorageRacks;
  const totalNodes = Math.max(
    totalComputeRacks,
    cs.computeBlocks.reduce((acc, b) => acc + b.nodesTotal, 0)
  );
  const radix = networkInput.switchRadixPorts || tech.defaultRadix;
  const oversub = networkInput.oversubscriptionRatio || 1.0;

  // Plane 1: East-West Scale-Out AI Fabric
  const p1Endpoints = networkInput.dedicatedStorageFabric
    ? computePorts
    : computePorts + storagePorts;
  const p1 = calcLeafSpineCounts(p1Endpoints, radix, oversub);
  const p1Switches = p1.leafSwitches + p1.spineSwitches;
  const p1SwitchPowerKw = Number((p1Switches * tech.kwPerSwitch).toFixed(1));

  // Plane 2: Dedicated Storage RDMA Fabric (400G lossless, 64-port radix, 1:1 non-blocking)
  const p2 = networkInput.dedicatedStorageFabric
    ? calcLeafSpineCounts(storagePorts, 64, 1.0)
    : { leafSwitches: 0, spineSwitches: 0, tierCount: 1 as const, downlinksPerLeaf: 0, uplinksPerLeaf: 0, interTierLinks: 0 };
  const p2Switches = p2.leafSwitches + p2.spineSwitches;
  const p2SwitchPowerKw = Number((p2Switches * 1.8).toFixed(1));

  // Plane 3: North-South Tenant API, Border & Telecom MMR (strictly Ethernet/IP — zero InfiniBand on external MMR!)
  const nsUplinkGbps = Math.max(200, Math.round(networkInput.northSouthUplinkGbps));
  const nsBorderSwitches = Math.max(2, Math.ceil(nsUplinkGbps / 1600) * 2);
  const nsSwitchPowerKw = Number((nsBorderSwitches * 1.4).toFixed(1));

  // Plane 4: Out-of-Band (OOB) BMC & Host Management
  const oobAccessSwitches = networkInput.oobRedundantPairsPerRow
    ? Math.max(2, Math.ceil(totalComputeAndStorageRacks / 4) * 2)
    : Math.max(2, Math.ceil(totalComputeAndStorageRacks / 6));
  const oobAggSwitches = 2;
  const oobSwitchesTotal = oobAccessSwitches + oobAggSwitches;
  const oobSwitchPowerKw = Number((oobSwitchesTotal * 0.35).toFixed(1));

  const totalNetworkU =
    p1Switches * 2 + p2Switches * 2 + nsBorderSwitches * 2 + oobSwitchesTotal;
  const networkRackCount = Math.max(1, Math.ceil(totalNetworkU / 24));

  // =========================================================================
  // 3. PHYSICAL RACK-BY-RACK LAYOUT & MANHATTAN CABLE LENGTH CALCULATION
  // =========================================================================
  // Build deterministic physical rows: Compute Racks + Storage Racks + Network Spine Racks + MMR Border Rack
  const rawComputeList: Array<{ label: string; nodes: number; gpus: number; ewPorts: number; kw: number }> = [];
  cs.computeBlocks.forEach((blk) => {
    const rCount = Math.max(1, blk.rackCount);
    const nodesPer = Math.max(1, Math.round(blk.nodesTotal / rCount));
    const gpusPer = Math.round(blk.acceleratorsTotal / rCount);
    const portsPer = Math.max(4, Math.round(blk.nicPortsTotal / rCount));
    const kwPer = Math.round(blk.totalItPowerKw / rCount);
    for (let k = 0; k < rCount; k++) {
      rawComputeList.push({
        label: blk.title.split('·').pop()?.trim() || 'Compute',
        nodes: nodesPer,
        gpus: gpusPer,
        ewPorts: portsPer,
        kw: kwPer,
      });
    }
  });

  const physicalRacks: PhysicalRackNodeSpec[] = [];
  const totalPayloadRacks = rawComputeList.length + totalStorageRacks + networkRackCount + 1; // +1 MMR/Border rack
  const rowCount = Math.max(1, Math.ceil(totalPayloadRacks / racksPerRow));

  // Place Network Spine Racks either Middle-of-Row (MoR) or End-of-Row (EoR)
  const netSpineRackIds: string[] = [];
  const rowSlots: Array<Array<PhysicalRackNodeSpec>> = Array.from({ length: rowCount }, () => []);

  // Distribute compute & storage racks evenly across rows
  let cIdx = 1;
  let sIdx = 1;
  const allNonNet: Array<Omit<PhysicalRackNodeSpec, 'rowIndex' | 'slotIndexInRow'>> = [];
  rawComputeList.forEach((cr) => {
    allNonNet.push({
      rackId: `C${String(cIdx++).padStart(2, '0')}`,
      rackKind: 'compute',
      label: cr.label,
      nodeCount: cr.nodes,
      gpuCount: cr.gpus,
      ewPorts: cr.ewPorts,
      storageRdmaPorts: 0,
      nsPorts: Math.max(2, Math.ceil(cr.nodes / 2)),
      oobPorts: cr.nodes * 2 + 2, // dual BMC + PDU/CDU telemetry
      powerKw: cr.kw,
    });
  });

  const stoPortsPerRack = totalStorageRacks > 0 ? Math.max(4, Math.ceil(storagePorts / totalStorageRacks)) : 0;
  const stoKwPerRack = totalStorageRacks > 0 ? Math.max(4, Math.round(cs.totalStorageItKw / totalStorageRacks)) : 0;
  for (let i = 0; i < totalStorageRacks; i++) {
    allNonNet.push({
      rackId: `S${String(sIdx++).padStart(2, '0')}`,
      rackKind: 'storage',
      label: i === 0 ? 'G3.5/G4 NVMe Storage' : 'G4/G5 Storage Rack',
      nodeCount: 10,
      gpuCount: 0,
      ewPorts: networkInput.dedicatedStorageFabric ? 0 : stoPortsPerRack,
      storageRdmaPorts: networkInput.dedicatedStorageFabric ? stoPortsPerRack : 0,
      nsPorts: 2,
      oobPorts: 14,
      powerKw: stoKwPerRack,
    });
  }

  // Assign non-network racks across rows
  const perRowPayload = Math.ceil(allNonNet.length / rowCount);
  for (let i = 0; i < allNonNet.length; i++) {
    const r = Math.min(rowCount - 1, Math.floor(i / Math.max(1, perRowPayload)));
    rowSlots[r].push({ ...allNonNet[i], rowIndex: r, slotIndexInRow: 0 });
  }

  // Insert Network Spine Rack(s) into Row 0 (Middle-of-Row or End-of-Row) and MMR Border Rack at end of Row 0
  const spineRacksBuilt: PhysicalRackNodeSpec[] = [];
  for (let n = 0; n < networkRackCount; n++) {
    const nid = `N${String(n + 1).padStart(2, '0')}`;
    netSpineRackIds.push(nid);
    spineRacksBuilt.push({
      rackId: nid,
      rackKind: 'network_spine',
      label: n === 0 ? `Core Spine & Leaf (${tech.shortLabel})` : `Fabric Spine Rack ${n + 1}`,
      rowIndex: 0,
      slotIndexInRow: 0,
      nodeCount: Math.ceil(totalSwitchesAllPlanes(p1Switches, p2Switches, nsBorderSwitches, oobSwitchesTotal) / networkRackCount),
      gpuCount: 0,
      ewPorts: Math.ceil(p1Endpoints / networkRackCount),
      storageRdmaPorts: Math.ceil(storagePorts / networkRackCount),
      nsPorts: 4,
      oobPorts: 8,
      powerKw: Number((p1SwitchPowerKw / networkRackCount).toFixed(1)),
    });
  }

  const mmrRack: PhysicalRackNodeSpec = {
    rackId: 'MMR-01',
    rackKind: 'mmr_border',
    label: 'North-South Border & Telecom MMR',
    rowIndex: 0,
    slotIndexInRow: 0,
    nodeCount: nsBorderSwitches + oobAggSwitches,
    gpuCount: 0,
    ewPorts: 0,
    storageRdmaPorts: 0,
    nsPorts: Math.ceil(nsUplinkGbps / 400) * 2,
    oobPorts: oobAggSwitches * 4,
    powerKw: Number((nsSwitchPowerKw + oobSwitchPowerKw).toFixed(1)),
  };

  if (networkInput.spinePlacement === 'middle_of_row') {
    const mid = Math.floor(rowSlots[0].length / 2);
    rowSlots[0].splice(mid, 0, ...spineRacksBuilt);
  } else {
    rowSlots[0].push(...spineRacksBuilt);
  }
  rowSlots[0].push(mmrRack);

  // Stamp exact slotIndexInRow for Manhattan distance calculations
  for (let r = 0; r < rowSlots.length; r++) {
    for (let s = 0; s < rowSlots[r].length; s++) {
      rowSlots[r][s].rowIndex = r;
      rowSlots[r][s].slotIndexInRow = s;
      physicalRacks.push(rowSlots[r][s]);
    }
  }

  const primarySpineRack = physicalRacks.find((r) => r.rackKind === 'network_spine')!;
  const borderMmrRack = physicalRacks.find((r) => r.rackKind === 'mmr_border')!;
  const ewSpeedLabel = `${tech.portSpeedGbps}G`;
  const cableRuns: RackCableRunSpec[] = [];

  // Calculate exact per-rack cable runs for EW, Storage RDMA, NS, and OOB!
  for (let i = 0; i < physicalRacks.length; i++) {
    const rk = physicalRacks[i];
    if (rk.rackKind === 'network_spine' || rk.rackKind === 'mmr_border') continue;

    // A. East-West AI Scale-Out Links (Compute Rack -> Network Spine/Leaf Rack)
    if (rk.ewPorts > 0) {
      const distM = manhattanCableMeters(rk, primarySpineRack, rackPitchM, overheadDropM);
      const stdLen = snapToStandardCableLength(distM);
      const med = resolveHighSpeedMedium(stdLen, networkInput.interconnectMedia, ewSpeedLabel);
      cableRuns.push({
        runId: `ew-${rk.rackId}-${primarySpineRack.rackId}`,
        plane: 'EW',
        fromRackId: rk.rackId,
        toRackId: primarySpineRack.rackId,
        cableCount: rk.ewPorts,
        calculatedMeters: distM,
        standardLengthMeters: stdLen,
        medium: med.medium,
        mediumLabel: med.mediumLabel,
        transceiversCount: rk.ewPorts * med.transceiversPerLink,
        cableWattsTotal: Number((rk.ewPorts * med.wattsPerLink).toFixed(1)),
        totalLinearMeters: Number((rk.ewPorts * stdLen).toFixed(1)),
        skuHint: med.skuHint,
      });
    }

    // B. Dedicated Storage RDMA Links (Storage Rack -> Network Spine Rack)
    if (rk.storageRdmaPorts > 0) {
      const distM = manhattanCableMeters(rk, primarySpineRack, rackPitchM, overheadDropM);
      const stdLen = snapToStandardCableLength(distM);
      const med = resolveHighSpeedMedium(stdLen, networkInput.interconnectMedia, '400G');
      cableRuns.push({
        runId: `sto-${rk.rackId}-${primarySpineRack.rackId}`,
        plane: 'STORAGE_RDMA',
        fromRackId: rk.rackId,
        toRackId: primarySpineRack.rackId,
        cableCount: rk.storageRdmaPorts,
        calculatedMeters: distM,
        standardLengthMeters: stdLen,
        medium: med.medium,
        mediumLabel: med.mediumLabel,
        transceiversCount: rk.storageRdmaPorts * med.transceiversPerLink,
        cableWattsTotal: Number((rk.storageRdmaPorts * med.wattsPerLink).toFixed(1)),
        totalLinearMeters: Number((rk.storageRdmaPorts * stdLen).toFixed(1)),
        skuHint: med.skuHint,
      });
    }

    // C. North-South Tenant API / Control Links (Rack -> Border/MMR Rack, always SMF fiber Ethernet)
    if (rk.nsPorts > 0) {
      const distM = manhattanCableMeters(rk, borderMmrRack, rackPitchM, overheadDropM);
      const stdLen = snapToStandardCableLength(distM);
      cableRuns.push({
        runId: `ns-${rk.rackId}-${borderMmrRack.rackId}`,
        plane: 'NS',
        fromRackId: rk.rackId,
        toRackId: borderMmrRack.rackId,
        cableCount: rk.nsPorts,
        calculatedMeters: distM,
        standardLengthMeters: stdLen,
        medium: 'fiber_smf',
        mediumLabel: '100G/400G Ethernet SMF Optical (North-South)',
        transceiversCount: rk.nsPorts * 2,
        cableWattsTotal: Number((rk.nsPorts * 10).toFixed(1)),
        totalLinearMeters: Number((rk.nsPorts * stdLen).toFixed(1)),
        skuHint: 'North-South Ethernet SMF Duplex LC',
      });
    }

    // D. Out-of-Band (OOB) BMC & PDU Copper Drops (Intra-rack / adjacent ToR OOB -> MMR Mgmt Agg)
    if (rk.oobPorts > 0) {
      const oobDropLen = snapToStandardCableLength(3.0); // Node BMC -> Rack/Row OOB switch
      cableRuns.push({
        runId: `oob-${rk.rackId}-${borderMmrRack.rackId}`,
        plane: 'OOB',
        fromRackId: rk.rackId,
        toRackId: borderMmrRack.rackId,
        cableCount: rk.oobPorts,
        calculatedMeters: 2.6,
        standardLengthMeters: oobDropLen,
        medium: 'copper_cat6a',
        mediumLabel: 'Cat6A Shielded Copper BMC/Mgmt Drop',
        transceiversCount: 0,
        cableWattsTotal: 0,
        totalLinearMeters: Number((rk.oobPorts * oobDropLen).toFixed(1)),
        skuHint: 'Cat6A S/FTP Shielded Patch Cord',
      });
    }
  }

  // E. Inter-Tier Leaf-to-Spine Trunks (inside/between Network Spine Racks)
  if (p1.interTierLinks > 0) {
    const trunkDist = networkRackCount > 1 ? overheadDropM + rackPitchM : 3.0;
    const stdLen = snapToStandardCableLength(trunkDist);
    const trunkMed = resolveHighSpeedMedium(
      stdLen,
      networkInput.interconnectMedia === 'auto_reach_hybrid' ? 'osfp_dr8_optical' : networkInput.interconnectMedia,
      ewSpeedLabel
    );
    cableRuns.push({
      runId: `ew-spine-trunks`,
      plane: 'EW',
      fromRackId: primarySpineRack.rackId,
      toRackId: spineRacksBuilt[spineRacksBuilt.length - 1].rackId,
      cableCount: p1.interTierLinks,
      calculatedMeters: trunkDist,
      standardLengthMeters: stdLen,
      medium: trunkMed.medium,
      mediumLabel: `${ewSpeedLabel} Leaf-to-Spine Inter-Tier Trunk`,
      transceiversCount: p1.interTierLinks * trunkMed.transceiversPerLink,
      cableWattsTotal: Number((p1.interTierLinks * trunkMed.wattsPerLink).toFixed(1)),
      totalLinearMeters: Number((p1.interTierLinks * stdLen).toFixed(1)),
      skuHint: `${ewSpeedLabel} Leaf-Spine Trunk (${trunkMed.medium === 'fiber_smf' ? 'OSFP Optical' : 'Copper'})`,
    });
  }

  // F. North-South External Carrier MMR Trunks (400G LR4 SMF Fiber — strictly Ethernet!)
  const carrierTrunks = Math.max(2, Math.ceil(nsUplinkGbps / 400) * 2);
  cableRuns.push({
    runId: `ns-carrier-mmr`,
    plane: 'NS',
    fromRackId: borderMmrRack.rackId,
    toRackId: borderMmrRack.rackId,
    cableCount: carrierTrunks,
    calculatedMeters: 15.0,
    standardLengthMeters: 15,
    medium: 'fiber_smf',
    mediumLabel: '400G LR4 SMF Carrier Demarcation Trunk (MMR)',
    transceiversCount: carrierTrunks * 2,
    cableWattsTotal: Number((carrierTrunks * 22).toFixed(1)),
    totalLinearMeters: carrierTrunks * 15,
    skuHint: '400G LR4 Carrier SMF Trunk',
  });

  // Aggregate cabling & transceiver totals
  const cableLengthSummary = aggregateCableBuckets(cableRuns);
  let totalCopperCables = 0;
  let totalFiberCables = 0;
  let totalOpticalTransceivers = 0;
  let totalCableLinearMeters = 0;
  let totalOpticsWatts = 0;

  cableRuns.forEach((r) => {
    if (r.medium === 'fiber_smf') totalFiberCables += r.cableCount;
    else totalCopperCables += r.cableCount;
    totalOpticalTransceivers += r.transceiversCount;
    totalCableLinearMeters += r.totalLinearMeters;
    totalOpticsWatts += r.cableWattsTotal;
  });

  totalCableLinearMeters = Math.round(totalCableLinearMeters);
  const totalAllCables = Math.max(1, totalCopperCables + totalFiberCables);
  const copperSharePct = Math.round((totalCopperCables / totalAllCables) * 100);
  const fiberSharePct = 100 - copperSharePct;
  const opticsAndCablePowerKw = Number((totalOpticsWatts / 1000).toFixed(1));

  // Per-plane media & power rollup
  const ewMediaTotal = cableRuns
    .filter((r) => r.plane === 'EW')
    .reduce((a, r) => a + r.cableCount + r.transceiversCount, 0);
  const stoMediaTotal = cableRuns
    .filter((r) => r.plane === 'STORAGE_RDMA')
    .reduce((a, r) => a + r.cableCount + r.transceiversCount, 0);
  const nsMediaTotal = cableRuns
    .filter((r) => r.plane === 'NS')
    .reduce((a, r) => a + r.cableCount + r.transceiversCount, 0);
  const oobMediaTotal = cableRuns
    .filter((r) => r.plane === 'OOB')
    .reduce((a, r) => a + r.cableCount, 0);

  const planes: NetworkPlaneSummary[] = [
    {
      planeId: 'plane_1_ai_scaleout',
      planeTag: 'EW',
      planeLabel: 'Plane 1 · East-West (EW) AI Scale-Out Fabric',
      protocolSpec: `${tech.label} (${oversub === 1 ? '1:1 Non-Blocking' : `${oversub}:1 Oversubscribed`})`,
      endpointPortsConsumed: p1Endpoints,
      leafSwitches: p1.leafSwitches,
      spineSwitches: p1.spineSwitches,
      tierCount: p1.tierCount,
      transceiversOrCables: ewMediaTotal,
      mediaLabel:
        networkInput.interconnectMedia === 'auto_reach_hybrid'
          ? 'Auto-Reach Hybrid (<=3m DAC, <=5m AEC, >5m SMF Optical)'
          : networkInput.interconnectMedia === 'osfp_dr8_optical'
            ? 'Full OSFP DR8 SMF Optical'
            : networkInput.interconnectMedia === 'aec_active_copper'
              ? 'Active Copper AEC + SMF Spine Optical'
              : 'Passive Copper DAC + SMF Spine Optical',
      switchPowerKw: p1SwitchPowerKw,
      rackUnitsUsed: p1Switches * 2,
      latencyNote: `${p1.tierCount === 2 ? '3-hop Leaf→Spine→Leaf' : '1-hop Single-Tier'} (~${Number(
        (tech.hopLatencyUs * (p1.tierCount === 2 ? 3 : 1)).toFixed(2)
      )} µs transit)`,
    },
    {
      planeId: 'plane_2_storage_rdma',
      planeTag: 'STORAGE_RDMA',
      planeLabel: 'Plane 2 · Storage RDMA Fabric (G3.5 KV + G4 NVMe)',
      protocolSpec: networkInput.dedicatedStorageFabric
        ? '400G Lossless RDMA (1:1 Non-Blocking)'
        : 'Converged onto Plane 1 EW Fabric',
      endpointPortsConsumed: networkInput.dedicatedStorageFabric ? storagePorts : 0,
      leafSwitches: p2.leafSwitches,
      spineSwitches: p2.spineSwitches,
      tierCount: p2.tierCount,
      transceiversOrCables: stoMediaTotal,
      mediaLabel: networkInput.dedicatedStorageFabric
        ? '400G Reach-Matched Copper/SMF RDMA'
        : 'Shared with Plane 1',
      switchPowerKw: p2SwitchPowerKw,
      rackUnitsUsed: p2Switches * 2,
      latencyNote: networkInput.dedicatedStorageFabric
        ? 'Physically isolated from GPU AllReduce collectives'
        : 'Shared congestion domain with EW traffic',
    },
    {
      planeId: 'plane_3_north_south',
      planeTag: 'NS',
      planeLabel: 'Plane 3 · North-South (NS) Tenant API & Telecom MMR',
      protocolSpec: `${nsUplinkGbps} Gbps Redundant Ethernet Border (BGP / EVPN-VXLAN)`,
      endpointPortsConsumed: Math.ceil(nsUplinkGbps / 400) * 2,
      leafSwitches: nsBorderSwitches,
      spineSwitches: 0,
      tierCount: 1,
      transceiversOrCables: nsMediaTotal,
      mediaLabel: '100G/400G SMF Ethernet Optical + Carrier LR4 MMR',
      switchPowerKw: nsSwitchPowerKw,
      rackUnitsUsed: nsBorderSwitches * 2,
      latencyNote: 'Active-Active dual-carrier Meet-Me-Room (strictly Ethernet, zero IB)',
    },
    {
      planeId: 'plane_4_oob_mgmt',
      planeTag: 'OOB',
      planeLabel: 'Plane 4 · Out-of-Band (OOB) BMC & Facility Management',
      protocolSpec: '1G/10G Shielded Cat6A BMC + 100G Air-Gapped Mgmt VRF',
      endpointPortsConsumed: totalNodes * 2,
      leafSwitches: oobAccessSwitches,
      spineSwitches: oobAggSwitches,
      tierCount: 2,
      transceiversOrCables: oobMediaTotal,
      mediaLabel: 'Cat6A S/FTP Shielded Copper + 100G Uplinks',
      switchPowerKw: oobSwitchPowerKw,
      rackUnitsUsed: oobSwitchesTotal,
      latencyNote: 'Isolated hardware management & CDU/PDU telemetry plane',
    },
  ];

  const totalLeafSwitches = p1.leafSwitches + p2.leafSwitches + nsBorderSwitches + oobAccessSwitches;
  const totalSpineSwitches = p1.spineSwitches + p2.spineSwitches + oobAggSwitches;
  const allSwitchesCount = totalLeafSwitches + totalSpineSwitches;
  const totalSwitchesPowerKw = Number(
    (p1SwitchPowerKw + p2SwitchPowerKw + nsSwitchPowerKw + oobSwitchPowerKw).toFixed(1)
  );
  const totalNetworkPowerKw = Number((totalSwitchesPowerKw + opticsAndCablePowerKw).toFixed(1));
  const networkRackWeightKg = 820;
  const hopLatencyUs = Number(
    (tech.hopLatencyUs * (p1.tierCount === 2 ? 3 : 1) + (fiberSharePct >= 50 ? 0.15 : 0.05)).toFixed(2)
  );

  // Live trade-off comparison: 1:1 vs 2:1 oversubscription AND Hybrid Copper/Fiber vs Full Optical!
  const altOversub = oversub === 1.0 ? 2.0 : 1.0;
  const altP1 = calcLeafSpineCounts(p1Endpoints, radix, altOversub);
  const altSwitchesDelta = p1Switches - (altP1.leafSwitches + altP1.spineSwitches);
  const altKwDelta = Number((altSwitchesDelta * tech.kwPerSwitch).toFixed(1));

  const calculationSteps: CalculationStepRow[] = [
    {
      stepNumber: 1,
      title: 'Upstream Wave B1 Rack & Port Demand Handshake',
      formulaDisplay: `${totalComputeRacks} Compute Racks (${cs.finalProvisionedAccelerators.toLocaleString()} GPUs) + ${totalStorageRacks} Storage Racks → ${computePorts.toLocaleString()} EW NICs + ${storagePorts.toLocaleString()} Storage RDMA`,
      resultDisplay: `${(computePorts + storagePorts).toLocaleString()} High-Speed Ports across ${totalComputeAndStorageRacks} Payload Racks`,
      provenance: 'USER_LOCKED',
      note: 'Derived strictly from Wave B1 locked compute & 5-tier storage outputs',
    },
    {
      stepNumber: 2,
      title: `Plane 1 EW Scale-Out (${tech.shortLabel} · ${oversub}:1)`,
      formulaDisplay:
        p1.tierCount === 2
          ? `${p1Endpoints.toLocaleString()} ports ÷ ${p1.downlinksPerLeaf} downlinks/leaf (${radix}-port) = ${p1.leafSwitches} Leafs; (${p1.leafSwitches} × ${p1.uplinksPerLeaf}) ÷ ${radix} = ${p1.spineSwitches} Spines`
          : `${p1Endpoints.toLocaleString()} ports fit in 1-tier HA pair (${p1.leafSwitches} switches)`,
      resultDisplay: `${p1.leafSwitches} Leaf + ${p1.spineSwitches} Spine (${p1SwitchPowerKw} kW)`,
      provenance: provFor('scaleOutTech'),
      note: `Inter-tier trunks: ${p1.interTierLinks.toLocaleString()} links`,
    },
    {
      stepNumber: 3,
      title: 'Plane 2 Storage RDMA, Plane 3 NS Border & Plane 4 OOB Switches',
      formulaDisplay: `Storage: ${p2Switches} sw (${p2SwitchPowerKw} kW) | NS MMR Border: ${nsBorderSwitches} sw (${nsSwitchPowerKw} kW) | OOB BMC: ${oobSwitchesTotal} sw (${oobSwitchPowerKw} kW)`,
      resultDisplay: `${p2Switches + nsBorderSwitches + oobSwitchesTotal} Support Switches (${Number((p2SwitchPowerKw + nsSwitchPowerKw + oobSwitchPowerKw).toFixed(1))} kW)`,
      provenance: provFor('dedicatedStorageFabric'),
      note: `Zero InfiniBand on external Telecom MMR; ${oobAccessSwitches} row OOB switches`,
    },
    {
      stepNumber: 4,
      title: 'Physical Manhattan Cable Lengths & Copper vs. Fiber Split',
      formulaDisplay: `${rowCount} row(s) × ${rackPitchM}m rack pitch + ${overheadDropM}m overhead tray drop (${networkInput.spinePlacement === 'middle_of_row' ? 'Middle-of-Row' : 'End-of-Row'} spine) → snapped to standard OEM lengths`,
      resultDisplay: `${totalCableLinearMeters.toLocaleString()} m Total (${totalCopperCables.toLocaleString()} Copper [${copperSharePct}%] · ${totalFiberCables.toLocaleString()} Fiber [${fiberSharePct}%] · ${totalOpticalTransceivers.toLocaleString()} Optics)`,
      provenance: provFor('rackPitchMeters'),
      note: `Optics & active cable power draw: ${opticsAndCablePowerKw} kW`,
    },
    {
      stepNumber: 5,
      title: 'Total Network Footprint, Heat Rejection & Overhead Raceways',
      formulaDisplay: `${allSwitchesCount} switches (${totalNetworkU}U ÷ 24U/rack) + 1 MMR border rack | Power = ${totalSwitchesPowerKw} kW switches + ${opticsAndCablePowerKw} kW optics/AEC`,
      resultDisplay: `${networkRackCount} Spine Rack(s) + 1 MMR Rack · ${totalNetworkPowerKw} kW Total`,
      provenance: 'CONTAINS_ASSUMPTION',
      note: 'Feeds directly into Wave C MDC thermal/space & Wave D BOM pricing',
    },
  ];

  const tradeOffs: NetworkFabricTradeOff[] = [
    {
      decisionArea: 'Plane 1 Oversubscription Ratio (1:1 vs 2:1)',
      chosen: oversub === 1.0 ? '1:1 Non-Blocking Fat-Tree' : `${oversub}:1 Oversubscribed Fat-Tree`,
      alternative: altOversub === 2.0 ? '2:1 Oversubscribed Fat-Tree' : '1:1 Non-Blocking Fat-Tree',
      rationale:
        oversub === 1.0
          ? `Eliminates tail-latency bisection bottlenecks for AllReduce & Disaggregated Prefill-Decode at a delta of ${Math.abs(altSwitchesDelta)} switches (${Math.abs(altKwDelta)} kW) vs 2:1.`
          : `Saves ${Math.abs(altSwitchesDelta)} switches (${Math.abs(altKwDelta)} kW) vs 1:1 non-blocking; suited for inference-heavy MaaS where collectives stay within NVLink domains.`,
    },
    {
      decisionArea: 'Copper (DAC/AEC) vs. Optical Fiber Reach Policy',
      chosen:
        networkInput.interconnectMedia === 'auto_reach_hybrid'
          ? `Auto-Reach Hybrid (${copperSharePct}% Copper / ${fiberSharePct}% Fiber)`
          : networkInput.interconnectMedia === 'osfp_dr8_optical'
            ? 'Full Optical Fiber (100% SMF)'
            : `Copper-Preferred (${copperSharePct}% Copper / ${fiberSharePct}% Fiber)`,
      alternative:
        networkInput.interconnectMedia === 'osfp_dr8_optical'
          ? 'Middle-of-Row Spine + Auto-Reach Hybrid Copper/Fiber'
          : 'Full Optical OSFP DR8 Everywhere',
      rationale:
        networkInput.spinePlacement === 'middle_of_row'
          ? `Middle-of-Row spine placement cuts average horizontal run length in half, keeping adjacent racks on low-wattage copper DAC/AEC while routing longer runs on SMF fiber (${opticsAndCablePowerKw} kW total cable/optics draw).`
          : `End-of-Row placement increases mean cable length and shifts more runs to SMF optical transceivers; switching to Middle-of-Row reduces optics CapEx & watts.`,
    },
    {
      decisionArea: 'Dedicated Storage RDMA Plane vs. Converged Fabric',
      chosen: networkInput.dedicatedStorageFabric
        ? 'Dedicated Plane 2 Storage RDMA Fabric'
        : 'Converged Scale-Out + Storage Fabric',
      alternative: networkInput.dedicatedStorageFabric
        ? 'Converged Fabric'
        : 'Dedicated Plane 2 Storage RDMA',
      rationale: networkInput.dedicatedStorageFabric
        ? `Physically isolates ${storagePorts.toLocaleString()} G3.5 KV & G4 checkpoint ports (${p2Switches} switches, ${p2SwitchPowerKw} kW) so storage bursts never degrade GPU token latency.`
        : `Avoids separate storage switches; requires strict PFC/ECN QoS queues to protect GPU collectives.`,
    },
  ];

  // Pricing-ready BOM including exact switch counts, optical transceivers, AND every cable length bucket!
  const bomRows: NetworkFabricBomRow[] = [
    {
      slotCode: 'WBS-2.3-SW-01',
      subsystem: `Plane 1 (EW) · ${tech.shortLabel} Leaf & Spine Switches`,
      spec: tech.switchModel,
      qty: `${p1Switches} Switches (${p1.leafSwitches} Leaf + ${p1.spineSwitches} Spine)`,
      unitCountNumeric: p1Switches,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: `${p1Endpoints.toLocaleString()} ports @ ${oversub}:1 · ${p1SwitchPowerKw} kW`,
    },
    ...(networkInput.dedicatedStorageFabric && p2Switches > 0
      ? [
          {
            slotCode: 'WBS-2.3-SW-02',
            subsystem: 'Plane 2 (Storage RDMA) · 400G Lossless Switches',
            spec: '64-Port 400G Lossless RDMA Switch (2U)',
            qty: `${p2Switches} Switches (${p2.leafSwitches}L + ${p2.spineSwitches}S)`,
            unitCountNumeric: p2Switches,
            unitLabel: 'Switches',
            tier: 'Catalog Tier-1' as const,
            note: `${storagePorts.toLocaleString()} storage RDMA ports · ${p2SwitchPowerKw} kW`,
          },
        ]
      : []),
    {
      slotCode: 'WBS-2.3-SW-03',
      subsystem: 'Plane 3 (NS) · North-South Border & MMR Ethernet Switches',
      spec: `Redundant 400G EVPN-VXLAN Border Pair (${nsUplinkGbps} Gbps)`,
      qty: `${nsBorderSwitches} Switches`,
      unitCountNumeric: nsBorderSwitches,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: `${nsSwitchPowerKw} kW · Dual-carrier Telecom MMR ready`,
    },
    {
      slotCode: 'WBS-2.3-SW-04',
      subsystem: 'Plane 4 (OOB) · BMC & Facility Management Switches',
      spec: '48-Port 1G/10G BMC Access + 100G Aggregation Pair',
      qty: `${oobSwitchesTotal} Switches (${oobAccessSwitches} Access + ${oobAggSwitches} Agg)`,
      unitCountNumeric: oobSwitchesTotal,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: `${oobSwitchPowerKw} kW · Isolated management VRF`,
    },
    ...(totalOpticalTransceivers > 0
      ? [
          {
            slotCode: 'WBS-2.3-OPT-01',
            subsystem: 'Optical Transceivers (OSFP 800G DR8 / 400G DR4 / LR4)',
            spec: 'Single-Mode Optical Transceiver Modules across EW, Storage & NS',
            qty: `${totalOpticalTransceivers.toLocaleString()} Modules`,
            unitCountNumeric: totalOpticalTransceivers,
            unitLabel: 'Modules',
            tier: 'Catalog Tier-1' as const,
            note: `${opticsAndCablePowerKw} kW combined optics & AEC power`,
          },
        ]
      : []),
    ...cableLengthSummary.map((bkt, idx) => ({
      slotCode: `WBS-2.3-CBL-${String(idx + 1).padStart(2, '0')}`,
      subsystem: `[${bkt.plane}] ${bkt.skuSpec}`,
      spec: bkt.mediumLabel,
      qty: `${bkt.cableCount.toLocaleString()} Cables (${bkt.totalLinearMeters.toLocaleString()} m)`,
      unitCountNumeric: bkt.cableCount,
      unitLabel: 'Cables',
      tier: 'Catalog Tier-1' as const,
      note:
        bkt.transceiversCount > 0
          ? `Requires ${bkt.transceiversCount.toLocaleString()} optical modules · ${bkt.estimatedWatts} W`
          : `Direct copper · ${bkt.estimatedWatts} W`,
    })),
    {
      slotCode: 'WBS-2.3-TRAY-01',
      subsystem: 'Overhead Dual-Tier Fiber Raceway, Copper Ladder & Patch Panels',
      spec: `Segregated Yellow Fiber Duct + Copper Ladder (${rowCount} Row(s) · ${networkRackCount + 1} Net/MMR Racks)`,
      qty: `${Math.ceil(totalPayloadRacks * rackPitchM * 2.2)} Linear Meters`,
      unitCountNumeric: Math.ceil(totalPayloadRacks * rackPitchM * 2.2),
      unitLabel: 'Meters',
      tier: 'Advisory Tier-2',
      note: 'Separates SMF fiber bend radius from power & copper bundles',
    },
  ];

  const oversubLabel = oversub === 1.0 ? '1:1 Non-Blocking' : `${oversub}:1 Oversubscribed`;

  return {
    isEdgeFleet: false,
    scaleOutTechLabel: tech.shortLabel,
    oversubscriptionLabel: oversubLabel,
    planes,
    physicalRacks,
    cableRuns,
    cableLengthSummary,
    totalCopperCables,
    totalFiberCables,
    totalOpticalTransceivers,
    totalCableLinearMeters,
    copperSharePct,
    fiberSharePct,
    opticsAndCablePowerKw,
    totalComputeNicPorts: computePorts,
    totalStorageRdmaPorts: storagePorts,
    totalSwitchesAllPlanes: allSwitchesCount,
    totalLeafSwitches,
    totalSpineSwitches,
    totalTransceiversAndCables: totalCopperCables + totalFiberCables + totalOpticalTransceivers,
    totalNetworkPowerKw,
    networkRackCount,
    networkRackWeightKg,
    estimatedAllReduceHopLatencyUs: hopLatencyUs,
    headlineSummary: `${tech.shortLabel} (${oversubLabel}) · ${allSwitchesCount} Switches · ${totalCableLinearMeters.toLocaleString()} m Cabling (${copperSharePct}% Cu / ${fiberSharePct}% Fiber) · ${totalNetworkPowerKw} kW`,
    primaryTradeOff: tradeOffs[0].rationale,
    mdcHandoffContract: `Wave C Handoff [WBS-2.3 Network]: Add ${networkRackCount} Spine + 1 MMR 42U rack (${totalNetworkPowerKw} kW total switch+optics heat, ${networkRackWeightKg} kg/rack) + ${Math.ceil(totalPayloadRacks * rackPitchM * 2.2)}m overhead fiber/copper raceways.`,
    cloudHandoffContract: `Wave C Handoff [WBS-3.2 Cloud/MMR]: ${nsUplinkGbps} Gbps active-active Ethernet NS border (${nsBorderSwitches} switches) + isolated OOB BMC VRF (${oobSwitchesTotal} switches).`,
    calculationSteps,
    equationsText: calculationSteps
      .map((s) => `Step ${s.stepNumber} (${s.title}): ${s.formulaDisplay} => ${s.resultDisplay}`)
      .join('\n'),
    tradeOffs,
    bomRows,
  };
}

function totalSwitchesAllPlanes(p1: number, p2: number, ns: number, oob: number): number {
  return p1 + p2 + ns + oob;
}

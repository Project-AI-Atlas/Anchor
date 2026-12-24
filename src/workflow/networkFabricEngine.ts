import type { AiFactoryIntakeLedger, CalculationStepRow } from './calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import {
  getInRackSwitchCascadeImpact,
  type PhysicalFacilityModel,
} from './physicalFacilityModel';
import { getPlaybookRuleValue, type AnchorPlaybookSet } from './playbooksEngine';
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

export type BreakoutPolicyMode =
  | 'auto_by_host_speed'
  | '1_to_1_native'
  | '2x400g_breakout'
  | '4x200g_breakout';

export type SwitchCoolingClass = 'dlc_liquid' | 'ac_air';

export interface NetworkFabricDesignInput {
  scaleOutTech: ScaleOutFabricTechId;
  oversubscriptionRatio: FabricOversubscriptionRatio;
  switchRadixPorts: 64 | 128;
  interconnectMedia: InterconnectMediaType;
  dedicatedStorageFabric: boolean;
  northSouthUplinkGbps: number;
  oobRedundantPairsPerRow: boolean;
  rackPitchMeters: number;
  overheadTrayDropMeters: number;
  racksPerRow: number;
  spinePlacement: SpinePlacementMode;
  hostPortSpeedGbps?: 200 | 400 | 800;
  ewBreakoutMode?: BreakoutPolicyMode;
  nsPortSpeedGbps?: 25 | 100 | 400;
  nsDualPortActiveActive?: boolean;
  nsSwitchPorts?: 32 | 48 | 64;
  oobSwitchPorts?: 24 | 48;
  oobDualBmcPerNode?: boolean;
  switchCoolingClass?: SwitchCoolingClass;
  sparesReservePct?: number;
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
  zoneId?: 'dlc_hall' | 'ac_hall';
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
  switchSideTransceivers: number;
  hostSideTransceivers: number;
  isBreakoutCable: boolean;
  isOutdoorArmoredBridge: boolean;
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
  switchSideTransceivers: number;
  hostSideTransceivers: number;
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
  superSpineSwitches: number;
  tierCount: 1 | 2 | 3;
  usableLogicalPortsPerL1: number;
  breakoutFactor: number;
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
  physicalRacks: PhysicalRackNodeSpec[];
  cableRuns: RackCableRunSpec[];
  cableLengthSummary: CableLengthBucketSummary[];
  copperByLengthM: Record<number, number>;
  fiberByLengthM: Record<number, number>;
  totalCopperCables: number;
  totalFiberCables: number;
  totalOpticalTransceivers: number;
  switchSideOpticalTransceivers: number;
  hostSideOpticalTransceivers: number;
  sparesReservePct: number;
  sparesOpticalTransceivers: number;
  sparesCableCount: number;
  breakoutCableCount: number;
  outdoorArmoredTrunkCount: number;
  ewBreakoutFactor: number;
  ewUsableLogicalPortsPerSwitch: number;
  ewTierCount: 1 | 2 | 3;
  ewSuperSpineSwitches: number;
  inRackL1Active: boolean;
  switchesInSeparateAcZone: boolean;
  effectiveInterZoneCorridorM: number;
  totalCableLinearMeters: number;
  copperSharePct: number;
  fiberSharePct: number;
  opticsAndCablePowerKw: number;
  totalComputeNicPorts: number;
  totalStorageRdmaPorts: number;
  totalSwitchesAllPlanes: number;
  totalLeafSwitches: number;
  totalSpineSwitches: number;
  totalSuperSpineSwitches: number;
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

export const STANDARD_OEM_CABLE_LENGTHS_M = [1, 2, 3, 5, 7, 10, 15, 20, 30, 50];

export const SCALE_OUT_TECH_CATALOG: Record<
  ScaleOutFabricTechId,
  {
    label: string;
    shortLabel: string;
    portSpeedGbps: 400 | 800;
    defaultRadix: 64 | 128;
    asicTbps: number;
    maxLogicalPorts: number;
    switchModel64: string;
    switchModel128: string;
    switchKw64: number;
    switchKw128: number;
    hopLatencyUs: number;
    transceiverSku: string;
  }
> = {
  infiniband_xdr_800g: {
    label: 'InfiniBand XDR 800G (SHARP v4 In-Network Reduction)',
    shortLabel: '800G IB XDR',
    portSpeedGbps: 800,
    defaultRadix: 64,
    asicTbps: 51.2,
    maxLogicalPorts: 144,
    switchModel64: 'Quantum-X800 Q3400 (64x800G OSFP / 51.2T ASIC)',
    switchModel128: 'Quantum-X800 Q3400-144 (144x800G DLC Modular)',
    switchKw64: 3.4,
    switchKw128: 6.2,
    hopLatencyUs: 0.65,
    transceiverSku: '800G OSFP DR8 / 2x400G Twin-Port',
  },
  spectrum_x_roce_800g: {
    label: 'Spectrum-X 800G RoCEv2 Ethernet (Adaptive Routing + Telemetry)',
    shortLabel: '800G RoCEv2',
    portSpeedGbps: 800,
    defaultRadix: 64,
    asicTbps: 51.2,
    maxLogicalPorts: 128,
    switchModel64: 'Spectrum-4 SN5600 / SN5610 (64x800G OSFP / 51.2T ASIC)',
    switchModel128: 'Spectrum-X Ultra-High-Radix (128x800G Modular)',
    switchKw64: 3.1,
    switchKw128: 5.8,
    hopLatencyUs: 1.05,
    transceiverSku: '800G OSFP 2xDR4 RoCEv2',
  },
  roce_400g: {
    label: '400G RoCEv2 Standard Ethernet (ECN + PFC Lossless)',
    shortLabel: '400G RoCEv2',
    portSpeedGbps: 400,
    defaultRadix: 128,
    asicTbps: 51.2,
    maxLogicalPorts: 128,
    switchModel64: 'Tomahawk-5 / Spectrum-4 (64x400G OSFP)',
    switchModel128: 'Tomahawk-5 High-Radix (128x400G OSFP / 51.2T)',
    switchKw64: 1.8,
    switchKw128: 3.2,
    hopLatencyUs: 1.35,
    transceiverSku: '400G OSFP/QSFP-DD DR4',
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
    hostPortSpeedGbps: isFleet ? 400 : 800,
    ewBreakoutMode: 'auto_by_host_speed',
    nsPortSpeedGbps: 100,
    nsDualPortActiveActive: true,
    nsSwitchPorts: 48,
    oobSwitchPorts: 48,
    oobDualBmcPerNode: false,
    switchCoolingClass: 'dlc_liquid',
    sparesReservePct: 5,
    userModifiedFields: [],
  };
}

function snapToStandardCableLength(meters: number): number {
  for (let i = 0; i < STANDARD_OEM_CABLE_LENGTHS_M.length; i++) {
    if (meters <= STANDARD_OEM_CABLE_LENGTHS_M[i]) return STANDARD_OEM_CABLE_LENGTHS_M[i];
  }
  return Math.ceil(meters / 10) * 10;
}

function calcBandwidthDrivenFabric(params: {
  endpointPorts: number;
  physicalCages: number;
  cageSpeedGbps: number;
  hostSpeedGbps: number;
  maxLogicalPorts: number;
  breakoutMode: BreakoutPolicyMode;
  oversubscription: number;
  railAlignMultiple?: number;
  forceEvenPairs?: boolean;
}): {
  breakoutFactor: number;
  usableLogicalPortsPerSwitch: number;
  downlinkCagesPerL1: number;
  usableHostPortsPerL1: number;
  uplinkCagesPerL1: number;
  leafSwitches: number;
  spineSwitches: number;
  superSpineSwitches: number;
  tierCount: 1 | 2 | 3;
  l1ToL2Links: number;
  l2ToL3Links: number;
} {
  const {
    endpointPorts,
    physicalCages,
    cageSpeedGbps,
    hostSpeedGbps,
    maxLogicalPorts,
    breakoutMode,
    oversubscription,
    railAlignMultiple = 0,
    forceEvenPairs = true,
  } = params;

  if (endpointPorts <= 0) {
    return {
      breakoutFactor: 1,
      usableLogicalPortsPerSwitch: physicalCages,
      downlinkCagesPerL1: 0,
      usableHostPortsPerL1: 0,
      uplinkCagesPerL1: 0,
      leafSwitches: 0,
      spineSwitches: 0,
      superSpineSwitches: 0,
      tierCount: 1,
      l1ToL2Links: 0,
      l2ToL3Links: 0,
    };
  }

  let rawBreakout = 1;
  if (breakoutMode === '2x400g_breakout') rawBreakout = cageSpeedGbps >= 800 ? 2 : 1;
  else if (breakoutMode === '4x200g_breakout') rawBreakout = cageSpeedGbps >= 800 ? 4 : 2;
  else if (breakoutMode === 'auto_by_host_speed') {
    rawBreakout = Math.max(1, Math.min(4, Math.floor(cageSpeedGbps / Math.max(100, hostSpeedGbps))));
  }

  const maxBreakoutAllowed = Math.max(1, Math.floor(maxLogicalPorts / Math.max(1, physicalCages)));
  const breakoutFactor = Math.max(1, Math.min(rawBreakout, maxBreakoutAllowed));
  const usableLogicalPortsPerSwitch = Math.min(maxLogicalPorts, physicalCages * breakoutFactor);

  if (endpointPorts <= usableLogicalPortsPerSwitch) {
    const leafSwitches = Math.max(
      2,
      Math.ceil(endpointPorts / Math.max(1, Math.floor(usableLogicalPortsPerSwitch * 0.85)))
    );
    const evenLeaves = forceEvenPairs && leafSwitches % 2 !== 0 ? leafSwitches + 1 : leafSwitches;
    return {
      breakoutFactor,
      usableLogicalPortsPerSwitch,
      downlinkCagesPerL1: Math.ceil(endpointPorts / Math.max(1, evenLeaves * breakoutFactor)),
      usableHostPortsPerL1: Math.ceil(endpointPorts / Math.max(1, evenLeaves)),
      uplinkCagesPerL1: 0,
      leafSwitches: evenLeaves,
      spineSwitches: 0,
      superSpineSwitches: 0,
      tierCount: 1,
      l1ToL2Links: 0,
      l2ToL3Links: 0,
    };
  }

  const downlinkCagesPerL1 = Math.max(
    8,
    Math.min(
      physicalCages - 4,
      Math.floor((physicalCages * oversubscription) / (oversubscription + 1))
    )
  );
  const uplinkCagesPerL1 = Math.max(4, physicalCages - downlinkCagesPerL1);
  const usableHostPortsPerL1 = Math.min(
    maxLogicalPorts - uplinkCagesPerL1,
    downlinkCagesPerL1 * breakoutFactor
  );

  let leafSwitches = Math.max(2, Math.ceil(endpointPorts / Math.max(1, usableHostPortsPerL1)));
  if (railAlignMultiple > 1 && leafSwitches >= railAlignMultiple) {
    leafSwitches = Math.ceil(leafSwitches / railAlignMultiple) * railAlignMultiple;
  } else if (forceEvenPairs && leafSwitches % 2 !== 0) {
    leafSwitches += 1;
  }

  const l1ToL2Links = leafSwitches * uplinkCagesPerL1;

  if (leafSwitches > physicalCages) {
    const l2DownlinkCages = Math.floor(physicalCages / 2);
    const l2UplinkCages = physicalCages - l2DownlinkCages;
    const spineSwitches = Math.max(4, Math.ceil(l1ToL2Links / Math.max(1, l2DownlinkCages)));
    const l2ToL3Links = spineSwitches * l2UplinkCages;
    const superSpineSwitches = Math.max(2, Math.ceil(l2ToL3Links / physicalCages));
    return {
      breakoutFactor,
      usableLogicalPortsPerSwitch,
      downlinkCagesPerL1,
      usableHostPortsPerL1,
      uplinkCagesPerL1,
      leafSwitches,
      spineSwitches,
      superSpineSwitches,
      tierCount: 3,
      l1ToL2Links,
      l2ToL3Links,
    };
  }

  let spineSwitches = Math.max(2, Math.ceil(l1ToL2Links / physicalCages));
  if (forceEvenPairs && spineSwitches % 2 !== 0) spineSwitches += 1;

  return {
    breakoutFactor,
    usableLogicalPortsPerSwitch,
    downlinkCagesPerL1,
    usableHostPortsPerL1,
    uplinkCagesPerL1,
    leafSwitches,
    spineSwitches,
    superSpineSwitches: 0,
    tierCount: 2,
    l1ToL2Links,
    l2ToL3Links: 0,
  };
}

function resolveHighSpeedMedium(params: {
  lengthMeters: number;
  policy: InterconnectMediaType;
  linkSpeedGbps: number;
  breakoutFactor: number;
  isOutdoorBridge: boolean;
  playbook?: AnchorPlaybookSet;
}): {
  medium: CableMediumKind;
  mediumLabel: string;
  switchSideOpticsPerCable: number;
  hostSideOpticsPerCable: number;
  wattsPerCable: number;
  skuHint: string;
} {
  const { lengthMeters, policy, linkSpeedGbps, breakoutFactor, isOutdoorBridge, playbook } = params;
  const is800 = linkSpeedGbps >= 800;
  const dacMax800 = getPlaybookRuleValue(playbook, 'NET-05', 2.0);
  const dacMax400 = getPlaybookRuleValue(playbook, 'NET-01', 3.0);
  const effectiveDacMax = linkSpeedGbps >= 800 ? dacMax800 : linkSpeedGbps >= 400 ? dacMax400 : 5.0;
  const effectiveAecMax = linkSpeedGbps >= 800 ? dacMax800 + 2.0 : linkSpeedGbps >= 400 ? dacMax400 + 2.0 : 7.0;

  const isBreakout = breakoutFactor > 1;
  const speedTag = isBreakout
    ? `${linkSpeedGbps}G→${breakoutFactor}x${Math.round(linkSpeedGbps / breakoutFactor)}G`
    : `${linkSpeedGbps}G`;

  if (isOutdoorBridge || policy === 'osfp_dr8_optical') {
    const swOptics = 1;
    const hostOptics = isBreakout ? breakoutFactor : 1;
    return {
      medium: 'fiber_smf',
      mediumLabel: isOutdoorBridge ? 'Outdoor Armoured SMF Fiber' : 'SMF Optical Fiber',
      switchSideOpticsPerCable: swOptics,
      hostSideOpticsPerCable: hostOptics,
      wattsPerCable: is800 ? 15.0 * (swOptics + hostOptics * 0.65) : 9.0 * (swOptics + hostOptics * 0.65),
      skuHint: isOutdoorBridge
        ? `${speedTag} IP67 Armoured OS2 MPO-12 Trunk + OSFP Optics`
        : isBreakout
          ? `${speedTag} OS2 MPO-12 Y-Breakout + 1x Finned / ${hostOptics}x Flat-Top OSFP`
          : `${speedTag} OSFP DR8/DR4 + OS2 SMF Patch`,
    };
  }

  if (lengthMeters <= effectiveDacMax && (policy === 'auto_reach_hybrid' || policy === 'dac_copper_short')) {
    return {
      medium: 'copper_dac',
      mediumLabel: 'Passive Copper DAC',
      switchSideOpticsPerCable: 0,
      hostSideOpticsPerCable: 0,
      wattsPerCable: 0.4,
      skuHint: isBreakout ? `${speedTag} Passive Copper Y-Breakout DAC` : `${speedTag} Passive OSFP Copper DAC`,
    };
  }

  if (lengthMeters <= effectiveAecMax && (policy === 'auto_reach_hybrid' || policy === 'aec_active_copper')) {
    return {
      medium: 'copper_aec',
      mediumLabel: 'Active Copper AEC',
      switchSideOpticsPerCable: 0,
      hostSideOpticsPerCable: 0,
      wattsPerCable: is800 ? 11.5 : 6.5,
      skuHint: isBreakout ? `${speedTag} Active Copper Y-Breakout AEC` : `${speedTag} Active Copper AEC (Retimed)`,
    };
  }

  const swOptics = 1;
  const hostOptics = isBreakout ? breakoutFactor : 1;
  return {
    medium: 'fiber_smf',
    mediumLabel: 'SMF Optical Fiber',
    switchSideOpticsPerCable: swOptics,
    hostSideOpticsPerCable: hostOptics,
    wattsPerCable: is800 ? 15.0 * (swOptics + hostOptics * 0.65) : 9.0 * (swOptics + hostOptics * 0.65),
    skuHint: isBreakout
      ? `${speedTag} OS2 MPO-12 Y-Breakout + 1x Finned / ${hostOptics}x Flat-Top OSFP`
      : `${speedTag} OSFP DR8/DR4 + OS2 SMF Patch`,
  };
}

function manhattanCableMeters(
  from: { xM: number; yM: number; zoneId?: 'dlc_hall' | 'ac_hall' },
  to: { xM: number; yM: number; zoneId?: 'dlc_hall' | 'ac_hall' },
  verticalLegPerEndM: number,
  interZoneCorridorM: number
): number {
  const crossZone = Boolean(from.zoneId && to.zoneId && from.zoneId !== to.zoneId);
  const horizX = Math.abs(from.xM - to.xM);
  const horizY = Math.abs(from.yM - to.yM);
  const bridge = crossZone ? Math.max(6, interZoneCorridorM) : 0;
  const raw = horizX + horizY + bridge + verticalLegPerEndM * 2;
  return Number((raw * 1.1).toFixed(1));
}

function aggregateCableBuckets(runs: RackCableRunSpec[]): {
  buckets: CableLengthBucketSummary[];
  copperByLengthM: Record<number, number>;
  fiberByLengthM: Record<number, number>;
} {
  const map = new Map<string, CableLengthBucketSummary>();
  const copperByLengthM: Record<number, number> = {};
  const fiberByLengthM: Record<number, number> = {};

  runs.forEach((r) => {
    const key = `${r.plane}|${r.medium}|${r.standardLengthMeters}`;
    const existing = map.get(key);
    if (existing) {
      existing.cableCount += r.cableCount;
      existing.totalLinearMeters += r.totalLinearMeters;
      existing.transceiversCount += r.transceiversCount;
      existing.switchSideTransceivers += r.switchSideTransceivers;
      existing.hostSideTransceivers += r.hostSideTransceivers;
      existing.estimatedWatts += r.cableWattsTotal;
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
        switchSideTransceivers: r.switchSideTransceivers,
        hostSideTransceivers: r.hostSideTransceivers,
        estimatedWatts: r.cableWattsTotal,
        skuSpec: r.skuHint,
      });
    }

    if (r.medium === 'fiber_smf') {
      fiberByLengthM[r.standardLengthMeters] =
        (fiberByLengthM[r.standardLengthMeters] || 0) + r.cableCount;
    } else {
      copperByLengthM[r.standardLengthMeters] =
        (copperByLengthM[r.standardLengthMeters] || 0) + r.cableCount;
    }
  });

  const buckets = Array.from(map.values())
    .map((b) => ({
      ...b,
      totalLinearMeters: Math.round(b.totalLinearMeters),
      estimatedWatts: Math.round(b.estimatedWatts),
    }))
    .sort((a, b) =>
      a.plane !== b.plane
        ? a.plane.localeCompare(b.plane)
        : a.standardLengthMeters - b.standardLengthMeters
    );

  return { buckets, copperByLengthM, fiberByLengthM };
}

export function formatCableLengthMatrixText(net: NetworkFabricDesignResult): string {
  const allLengths = Array.from(
    new Set([
      ...Object.keys(net.copperByLengthM).map(Number),
      ...Object.keys(net.fiberByLengthM).map(Number),
    ])
  ).sort((a, b) => a - b);

  if (allLengths.length === 0) return 'No cables sized yet.';
  return allLengths
    .map((len) => {
      const cu = net.copperByLengthM[len] || 0;
      const fi = net.fiberByLengthM[len] || 0;
      const parts: string[] = [];
      if (cu > 0) parts.push(`${cu.toLocaleString()} Copper`);
      if (fi > 0) parts.push(`${fi.toLocaleString()} Fiber`);
      return `${len}m: ${parts.join(' + ')}`;
    })
    .join(' | ');
}

export function evaluateNetworkFabricDesign(
  strategyInput: StrategyWorkloadInput,
  computeInput?: ComputeStorageDesignInput,
  networkInput?: NetworkFabricDesignInput,
  intakeLedger?: AiFactoryIntakeLedger,
  physicalFacility?: PhysicalFacilityModel,
  playbook?: AnchorPlaybookSet
): NetworkFabricDesignResult {
  const isEdgeFleet = strategyInput.sizingDirection === 'fleet_unit_x_sites';
  const netIn = networkInput ?? createDefaultNetworkFabricInput(strategyInput);
  const csIn = computeInput ?? createDefaultComputeStorageInput(strategyInput);
  const cs = evaluateComputeStorageDesign(strategyInput, csIn, intakeLedger);
  const tech = SCALE_OUT_TECH_CATALOG[netIn.scaleOutTech];

  const rackPitch = Math.max(0.6, netIn.rackPitchMeters || 0.9);
  const racksPerRow = Math.max(4, Math.min(24, Math.round(netIn.racksPerRow || 12)));
  const sparesPct =
    netIn.sparesReservePct !== undefined
      ? netIn.sparesReservePct
      : getPlaybookRuleValue(playbook, 'NET-04', 5);

  const inRackMode = physicalFacility?.inRackSwitchMode ?? 'dedicated_network_racks';
  const inRackImpact = getInRackSwitchCascadeImpact(inRackMode, playbook);

  const separateAcZone =
    physicalFacility?.enclosureMode === 'bnm_separate_dlc_ac' ||
    physicalFacility?.enclosureMode === 'mdc_isolated_containers';
  const isIsolatedMdc = physicalFacility?.enclosureMode === 'mdc_isolated_containers';
  const switchesInSeparateAcZone =
    separateAcZone && (netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air';
  const effectiveInterZoneCorridorM = separateAcZone
    ? isIsolatedMdc
      ? Math.max(6, (physicalFacility?.mdcLand.containerSpacingM ?? 4.5) + 4)
      : physicalFacility?.interZoneCorridorMeters ?? 18
    : 0;

  const verticalLegPerEndM = physicalFacility
    ? physicalFacility.cableRoutingMode === 'underfloor_plenum' &&
      physicalFacility.raisedFloorHeightM >= 0.45
      ? Number((0.9 + physicalFacility.raisedFloorHeightM).toFixed(2))
      : Number((physicalFacility.rackSpecs.compute_dlc.heightM + 0.45).toFixed(2))
    : Number(((netIn.overheadTrayDropMeters || 3.6) / 2).toFixed(2));

  const totalComputeNicPorts = cs.totalComputeNicPorts;
  const totalStorageRdmaPorts = cs.totalStorageRdmaPorts;
  const totalComputeRacks = cs.totalComputeRacks;
  const totalStorageRacks = cs.totalStorageRacks;
  const totalGpus = Math.max(
    1,
    cs.finalProvisionedAccelerators || totalComputeRacks * (intakeLedger?.gpusPerRack || 8)
  );
  const totalNodes = Math.max(totalComputeRacks, Math.ceil(totalGpus / 8));

  const ewCageSpeed = tech.portSpeedGbps;
  const ewHostSpeed = netIn.hostPortSpeedGbps ?? ewCageSpeed;
  const ewBreakoutMode = netIn.ewBreakoutMode ?? 'auto_by_host_speed';

  const p1 = calcBandwidthDrivenFabric({
    endpointPorts: totalComputeNicPorts,
    physicalCages: netIn.switchRadixPorts,
    cageSpeedGbps: ewCageSpeed,
    hostSpeedGbps: ewHostSpeed,
    maxLogicalPorts: tech.maxLogicalPorts,
    breakoutMode: ewBreakoutMode,
    oversubscription: netIn.oversubscriptionRatio,
    railAlignMultiple: totalComputeNicPorts >= 512 ? 8 : 2,
    forceEvenPairs: true,
  });

  const effectiveP1Leaves = inRackImpact.l1LeafInsideComputeRack
    ? Math.max(p1.leafSwitches, totalComputeRacks)
    : p1.leafSwitches;
  const p1SwitchKwUnit = netIn.switchRadixPorts === 128 ? tech.switchKw128 : tech.switchKw64;
  const p1SwitchCount = effectiveP1Leaves + p1.spineSwitches + p1.superSpineSwitches;
  const p1SwitchPowerKw = Number((p1SwitchCount * p1SwitchKwUnit).toFixed(1));
  const p1RackU = (inRackImpact.eliminatesDedicatedL1FloorRacks
    ? p1.spineSwitches + p1.superSpineSwitches
    : p1SwitchCount) * (netIn.switchRadixPorts === 128 ? 4 : 2);

  const stgHostSpeed = Math.min(400, ewHostSpeed);
  const p2 = netIn.dedicatedStorageFabric
    ? calcBandwidthDrivenFabric({
        endpointPorts: totalStorageRdmaPorts,
        physicalCages: 64,
        cageSpeedGbps: 400,
        hostSpeedGbps: stgHostSpeed,
        maxLogicalPorts: 128,
        breakoutMode: 'auto_by_host_speed',
        oversubscription: 1.5,
        forceEvenPairs: true,
      })
    : {
        breakoutFactor: 1,
        usableLogicalPortsPerSwitch: 0,
        downlinkCagesPerL1: 0,
        usableHostPortsPerL1: 0,
        uplinkCagesPerL1: 0,
        leafSwitches: 0,
        spineSwitches: 0,
        superSpineSwitches: 0,
        tierCount: 1 as const,
        l1ToL2Links: 0,
        l2ToL3Links: 0,
      };
  const p2SwitchCount = p2.leafSwitches + p2.spineSwitches + p2.superSpineSwitches;
  const p2SwitchPowerKw = Number((p2SwitchCount * 1.4).toFixed(1));
  const p2RackU = p2SwitchCount * 2;

  const nsDualPort = netIn.nsDualPortActiveActive !== false;
  const nsPortsPerNode = nsDualPort ? 2 : 1;
  const nsPortSpeed = netIn.nsPortSpeedGbps ?? 100;
  const nsSwitchPorts = netIn.nsSwitchPorts ?? 48;
  const nsEndpoints = totalNodes * nsPortsPerNode + totalStorageRacks * 2;
  const nsL1Raw = Math.max(2, Math.ceil(nsEndpoints / Math.max(16, nsSwitchPorts - 8)));
  const nsLeafSwitches = inRackImpact.oobNsInsideComputeRack
    ? Math.max(nsL1Raw, totalComputeRacks)
    : nsL1Raw % 2 === 0
      ? nsL1Raw
      : nsL1Raw + 1;
  const nsBorderSpineSwitches = Math.max(
    2,
    Math.ceil(Math.max(netIn.northSouthUplinkGbps, nsLeafSwitches * 400) / 3200) * 2
  );
  const nsSwitchCount = nsLeafSwitches + nsBorderSpineSwitches;
  const nsSwitchPowerKw = Number((nsLeafSwitches * 0.55 + nsBorderSpineSwitches * 1.2).toFixed(1));
  const nsRackU = (inRackImpact.oobNsInsideComputeRack ? nsBorderSpineSwitches : nsSwitchCount) * 1;

  const oobSwitchPorts = netIn.oobSwitchPorts ?? 48;
  const oobBmcPerNode = netIn.oobDualBmcPerNode ? 2 : 1;
  const totalInfraRacksEst = totalComputeRacks + totalStorageRacks + 4;
  const oobEndpoints =
    totalNodes * oobBmcPerNode +
    totalInfraRacksEst * 2 +
    Math.max(2, Math.ceil(totalComputeRacks / 6)) * 2 +
    p1SwitchCount +
    p2SwitchCount +
    nsSwitchCount;
  const oobL1Raw = Math.max(2, Math.ceil(oobEndpoints / Math.max(20, oobSwitchPorts - 4)));
  const oobLeafSwitches = inRackImpact.oobNsInsideComputeRack
    ? Math.max(oobL1Raw, totalComputeRacks)
    : netIn.oobRedundantPairsPerRow
      ? Math.max(oobL1Raw % 2 === 0 ? oobL1Raw : oobL1Raw + 1, Math.ceil(totalComputeRacks / racksPerRow) * 2)
      : oobL1Raw;
  const oobAggSpineSwitches = 2;
  const oobSwitchCount = oobLeafSwitches + oobAggSpineSwitches;
  const oobSwitchPowerKw = Number((oobSwitchCount * 0.16).toFixed(1));
  const oobRackU = (inRackImpact.oobNsInsideComputeRack ? oobAggSpineSwitches : oobSwitchCount) * 1;

  const totalDedicatedNetU = p1RackU + p2RackU + nsRackU + oobRackU;
  const networkRackCount = Math.max(1, Math.ceil(totalDedicatedNetU / 30));

  const physicalRacks: PhysicalRackNodeSpec[] = [];
  const rackCoords = new Map<string, { xM: number; yM: number; zoneId: 'dlc_hall' | 'ac_hall' }>();

  const nodesPerComputeRack = Math.max(1, Math.round(totalNodes / Math.max(1, totalComputeRacks)));
  const gpusPerComputeRack = Math.max(1, Math.round(totalGpus / Math.max(1, totalComputeRacks)));
  const ewPortsPerComputeRack = Math.max(1, Math.round(totalComputeNicPorts / Math.max(1, totalComputeRacks)));
  const stgPortsPerComputeRack = Math.max(0, Math.round(totalStorageRdmaPorts / Math.max(1, totalComputeRacks)));
  const kwPerComputeRack = Math.round(cs.totalComputeItKw / Math.max(1, totalComputeRacks));

  const placedActive = (physicalFacility?.placedRacks || []).filter(
    (r) => r.phaseTag === 'day1_active' && r.rackType !== 'pac_crah' && r.rackType !== 'cdu_cooling'
  );
  const useExplicitFloorPlan = placedActive.length >= Math.max(2, totalComputeRacks);

  const spineRackIds: string[] = [];
  let mmrRackId = 'MMR-01';

  if (useExplicitFloorPlan) {
    placedActive.forEach((pr) => {
      if (pr.rackType === 'cdu_cooling' || pr.rackType === 'pac_crah') return;
      const rk: PhysicalRackNodeSpec['rackKind'] =
        pr.rackType === 'compute_dlc'
          ? 'compute'
          : pr.rackType === 'storage_ac'
            ? 'storage'
            : pr.rackType === 'mmr_border'
              ? 'mmr_border'
              : 'network_spine';
      if (rk === 'network_spine') spineRackIds.push(pr.rackId);
      if (rk === 'mmr_border') mmrRackId = pr.rackId;

      physicalRacks.push({
        rackId: pr.rackId,
        rackKind: rk,
        label: pr.label,
        rowIndex: pr.rowIndex,
        slotIndexInRow: pr.slotIndexInRow,
        zoneId: pr.zoneId,
        nodeCount: rk === 'compute' ? nodesPerComputeRack : 0,
        gpuCount: rk === 'compute' ? gpusPerComputeRack : 0,
        ewPorts: rk === 'compute' ? ewPortsPerComputeRack : 0,
        storageRdmaPorts: rk === 'compute' ? stgPortsPerComputeRack : rk === 'storage' ? Math.max(8, Math.round(totalStorageRdmaPorts / Math.max(1, totalStorageRacks))) : 0,
        nsPorts: rk === 'compute' ? nodesPerComputeRack * nsPortsPerNode : rk === 'storage' ? 2 : 0,
        oobPorts: rk === 'compute' ? nodesPerComputeRack * oobBmcPerNode + 2 : 4,
        powerKw: rk === 'compute' ? kwPerComputeRack : rk === 'storage' ? Math.round(cs.totalStorageItKw / Math.max(1, totalStorageRacks)) : Math.round((p1SwitchPowerKw + p2SwitchPowerKw) / Math.max(1, networkRackCount)),
      });
      rackCoords.set(pr.rackId, { xM: pr.xM, yM: pr.yM, zoneId: pr.zoneId });
    });
  } else {
    const totalComputeRows = Math.max(1, Math.ceil(totalComputeRacks / racksPerRow));
    let compPlaced = 0;
    for (let row = 0; row < totalComputeRows; row++) {
      const remaining = totalComputeRacks - compPlaced;
      const countThisRow = Math.min(racksPerRow, remaining);
      const midSlot = Math.floor(countThisRow / 2);
      let slotCursor = 0;

      for (let i = 0; i < countThisRow; i++) {
        if (
          !switchesInSeparateAcZone &&
          netIn.spinePlacement === 'middle_of_row' &&
          i === midSlot &&
          spineRackIds.length < networkRackCount
        ) {
          const sId = `N${String(spineRackIds.length + 1).padStart(2, '0')}`;
          spineRackIds.push(sId);
          physicalRacks.push({
            rackId: sId,
            rackKind: 'network_spine',
            label: `NET-${spineRackIds.length}`,
            rowIndex: row,
            slotIndexInRow: slotCursor,
            zoneId: 'dlc_hall',
            nodeCount: 0,
            gpuCount: 0,
            ewPorts: 0,
            storageRdmaPorts: 0,
            nsPorts: 0,
            oobPorts: 4,
            powerKw: Math.round((p1SwitchPowerKw + p2SwitchPowerKw) / Math.max(1, networkRackCount)),
          });
          rackCoords.set(sId, { xM: slotCursor * rackPitch, yM: row * 3.4, zoneId: 'dlc_hall' });
          slotCursor += 1;
        }

        compPlaced += 1;
        const cId = `C${String(compPlaced).padStart(2, '0')}`;
        physicalRacks.push({
          rackId: cId,
          rackKind: 'compute',
          label: cId,
          rowIndex: row,
          slotIndexInRow: slotCursor,
          zoneId: 'dlc_hall',
          nodeCount: nodesPerComputeRack,
          gpuCount: gpusPerComputeRack,
          ewPorts: ewPortsPerComputeRack,
          storageRdmaPorts: stgPortsPerComputeRack,
          nsPorts: nodesPerComputeRack * nsPortsPerNode,
          oobPorts: nodesPerComputeRack * oobBmcPerNode + 2,
          powerKw: kwPerComputeRack,
        });
        rackCoords.set(cId, { xM: slotCursor * rackPitch, yM: row * 3.4, zoneId: 'dlc_hall' });
        slotCursor += 1;
      }

      if (
        !switchesInSeparateAcZone &&
        netIn.spinePlacement === 'end_of_row' &&
        spineRackIds.length < networkRackCount
      ) {
        const sId = `N${String(spineRackIds.length + 1).padStart(2, '0')}`;
        spineRackIds.push(sId);
        physicalRacks.push({
          rackId: sId,
          rackKind: 'network_spine',
          label: `NET-${spineRackIds.length}`,
          rowIndex: row,
          slotIndexInRow: slotCursor,
          zoneId: 'dlc_hall',
          nodeCount: 0,
          gpuCount: 0,
          ewPorts: 0,
          storageRdmaPorts: 0,
          nsPorts: 0,
          oobPorts: 4,
          powerKw: Math.round((p1SwitchPowerKw + p2SwitchPowerKw) / Math.max(1, networkRackCount)),
        });
        rackCoords.set(sId, { xM: slotCursor * rackPitch, yM: row * 3.4, zoneId: 'dlc_hall' });
      }
    }

    let extraSlot = 0;
    const netZone: 'dlc_hall' | 'ac_hall' = switchesInSeparateAcZone ? 'ac_hall' : 'dlc_hall';
    while (spineRackIds.length < networkRackCount) {
      const sId = `N${String(spineRackIds.length + 1).padStart(2, '0')}`;
      spineRackIds.push(sId);
      physicalRacks.push({
        rackId: sId,
        rackKind: 'network_spine',
        label: `NET-${spineRackIds.length}`,
        rowIndex: totalComputeRows,
        slotIndexInRow: extraSlot,
        zoneId: netZone,
        nodeCount: 0,
        gpuCount: 0,
        ewPorts: 0,
        storageRdmaPorts: 0,
        nsPorts: 0,
        oobPorts: 4,
        powerKw: Math.round((p1SwitchPowerKw + p2SwitchPowerKw) / Math.max(1, networkRackCount)),
      });
      rackCoords.set(sId, {
        xM: (switchesInSeparateAcZone ? 1.5 : 0) + extraSlot * rackPitch,
        yM: switchesInSeparateAcZone ? 1.5 : totalComputeRows * 3.4,
        zoneId: netZone,
      });
      extraSlot += 1;
    }

    const stgZone: 'dlc_hall' | 'ac_hall' = separateAcZone ? 'ac_hall' : 'dlc_hall';
    for (let s = 0; s < totalStorageRacks; s++) {
      const stId = `S${String(s + 1).padStart(2, '0')}`;
      physicalRacks.push({
        rackId: stId,
        rackKind: 'storage',
        label: `STG-${s + 1}`,
        rowIndex: totalComputeRows,
        slotIndexInRow: extraSlot + s,
        zoneId: stgZone,
        nodeCount: 0,
        gpuCount: 0,
        ewPorts: 0,
        storageRdmaPorts: Math.max(8, Math.round(totalStorageRdmaPorts / Math.max(1, totalStorageRacks))),
        nsPorts: 2,
        oobPorts: 4,
        powerKw: Math.round(cs.totalStorageItKw / Math.max(1, totalStorageRacks)),
      });
      rackCoords.set(stId, {
        xM: (separateAcZone ? 1.5 : 0) + (extraSlot + s) * rackPitch,
        yM: separateAcZone ? 4.8 : totalComputeRows * 3.4,
        zoneId: stgZone,
      });
    }

    physicalRacks.push({
      rackId: mmrRackId,
      rackKind: 'mmr_border',
      label: 'MMR-01',
      rowIndex: totalComputeRows,
      slotIndexInRow: extraSlot + totalStorageRacks,
      zoneId: stgZone,
      nodeCount: 0,
      gpuCount: 0,
      ewPorts: 0,
      storageRdmaPorts: 0,
      nsPorts: 0,
      oobPorts: 2,
      powerKw: Math.round(nsSwitchPowerKw + oobSwitchPowerKw),
    });
    rackCoords.set(mmrRackId, {
      xM: (separateAcZone ? 1.5 : 0) + (extraSlot + totalStorageRacks) * rackPitch,
      yM: separateAcZone ? 4.8 : totalComputeRows * 3.4,
      zoneId: stgZone,
    });
  }

  if (spineRackIds.length === 0) spineRackIds.push(physicalRacks[0]?.rackId || 'N01');

  const findNearestSpine = (fromId: string): string => {
    const fc = rackCoords.get(fromId);
    if (!fc) return spineRackIds[0];
    let bestId = spineRackIds[0];
    let bestDist = Infinity;
    for (let i = 0; i < spineRackIds.length; i++) {
      const sc = rackCoords.get(spineRackIds[i]);
      if (!sc) continue;
      const d = manhattanCableMeters(fc, sc, verticalLegPerEndM, effectiveInterZoneCorridorM);
      if (d < bestDist) {
        bestDist = d;
        bestId = spineRackIds[i];
      }
    }
    return bestId;
  };

  const cableRuns: RackCableRunSpec[] = [];
  let runSeq = 0;

  const pushHighSpeedRun = (opts: {
    plane: CablePlaneTag;
    fromRackId: string;
    toRackId: string;
    cableCount: number;
    calculatedMeters: number;
    linkSpeedGbps: number;
    breakoutFactor: number;
    isOutdoorBridge: boolean;
  }) => {
    if (opts.cableCount <= 0) return;
    runSeq += 1;
    const stdLen = snapToStandardCableLength(opts.calculatedMeters);
    const resolved = resolveHighSpeedMedium({
      lengthMeters: stdLen,
      policy: netIn.interconnectMedia,
      linkSpeedGbps: opts.linkSpeedGbps,
      breakoutFactor: opts.breakoutFactor,
      isOutdoorBridge: opts.isOutdoorBridge,
      playbook,
    });
    const swOptics = resolved.switchSideOpticsPerCable * opts.cableCount;
    const hostOptics = resolved.hostSideOpticsPerCable * opts.cableCount;
    cableRuns.push({
      runId: `run-${runSeq}`,
      plane: opts.plane,
      fromRackId: opts.fromRackId,
      toRackId: opts.toRackId,
      cableCount: opts.cableCount,
      calculatedMeters: opts.calculatedMeters,
      standardLengthMeters: stdLen,
      medium: resolved.medium,
      mediumLabel: resolved.mediumLabel,
      transceiversCount: swOptics + hostOptics,
      switchSideTransceivers: swOptics,
      hostSideTransceivers: hostOptics,
      isBreakoutCable: opts.breakoutFactor > 1,
      isOutdoorArmoredBridge: opts.isOutdoorBridge,
      cableWattsTotal: Number((resolved.wattsPerCable * opts.cableCount).toFixed(1)),
      totalLinearMeters: Math.round(stdLen * opts.cableCount),
      skuHint: resolved.skuHint,
    });
  };

  const computeRackNodes = physicalRacks.filter((r) => r.rackKind === 'compute');
  const storageRackNodes = physicalRacks.filter((r) => r.rackKind === 'storage');

  computeRackNodes.forEach((cr) => {
    const fc = rackCoords.get(cr.rackId)!;
    const targetSpineId = findNearestSpine(cr.rackId);
    const sc = rackCoords.get(targetSpineId)!;
    const crossZone = fc.zoneId !== sc.zoneId;
    const isOutdoor = isIsolatedMdc && crossZone;

    if (inRackImpact.l1LeafInsideComputeRack) {
      const intraCables = Math.max(1, Math.ceil(cr.ewPorts / Math.max(1, p1.breakoutFactor)));
      pushHighSpeedRun({
        plane: 'EW',
        fromRackId: cr.rackId,
        toRackId: cr.rackId,
        cableCount: intraCables,
        calculatedMeters: 1.4,
        linkSpeedGbps: ewCageSpeed,
        breakoutFactor: p1.breakoutFactor,
        isOutdoorBridge: false,
      });

      const uplinksFromRack = Math.max(
        4,
        Math.round(p1.l1ToL2Links / Math.max(1, computeRackNodes.length))
      );
      const distToSpine = manhattanCableMeters(fc, sc, verticalLegPerEndM, effectiveInterZoneCorridorM);
      pushHighSpeedRun({
        plane: 'EW',
        fromRackId: cr.rackId,
        toRackId: targetSpineId,
        cableCount: uplinksFromRack,
        calculatedMeters: distToSpine,
        linkSpeedGbps: ewCageSpeed,
        breakoutFactor: 1,
        isOutdoorBridge: isOutdoor,
      });
    } else {
      const cablesFromRack = Math.max(1, Math.ceil(cr.ewPorts / Math.max(1, p1.breakoutFactor)));
      const distToSpine = manhattanCableMeters(fc, sc, verticalLegPerEndM, effectiveInterZoneCorridorM);
      pushHighSpeedRun({
        plane: 'EW',
        fromRackId: cr.rackId,
        toRackId: targetSpineId,
        cableCount: cablesFromRack,
        calculatedMeters: distToSpine,
        linkSpeedGbps: ewCageSpeed,
        breakoutFactor: p1.breakoutFactor,
        isOutdoorBridge: isOutdoor,
      });
    }

    if (cr.storageRdmaPorts > 0) {
      const distStg = manhattanCableMeters(fc, sc, verticalLegPerEndM, effectiveInterZoneCorridorM);
      pushHighSpeedRun({
        plane: 'STORAGE_RDMA',
        fromRackId: cr.rackId,
        toRackId: targetSpineId,
        cableCount: Math.max(1, Math.ceil(cr.storageRdmaPorts / Math.max(1, p2.breakoutFactor || 1))),
        calculatedMeters: distStg,
        linkSpeedGbps: 400,
        breakoutFactor: p2.breakoutFactor || 1,
        isOutdoorBridge: isOutdoor,
      });
    }

    const mmrCoord = rackCoords.get(mmrRackId) || sc;
    const nsCrossZone = fc.zoneId !== mmrCoord.zoneId;
    if (inRackImpact.oobNsInsideComputeRack) {
      pushHighSpeedRun({
        plane: 'NS',
        fromRackId: cr.rackId,
        toRackId: cr.rackId,
        cableCount: cr.nsPorts,
        calculatedMeters: 1.5,
        linkSpeedGbps: nsPortSpeed,
        breakoutFactor: 1,
        isOutdoorBridge: false,
      });
      const distMmr = manhattanCableMeters(fc, mmrCoord, verticalLegPerEndM, effectiveInterZoneCorridorM);
      pushHighSpeedRun({
        plane: 'NS',
        fromRackId: cr.rackId,
        toRackId: mmrRackId,
        cableCount: 2,
        calculatedMeters: distMmr,
        linkSpeedGbps: 400,
        breakoutFactor: 1,
        isOutdoorBridge: isIsolatedMdc && nsCrossZone,
      });
    } else {
      const distMmr = manhattanCableMeters(fc, mmrCoord, verticalLegPerEndM, effectiveInterZoneCorridorM);
      pushHighSpeedRun({
        plane: 'NS',
        fromRackId: cr.rackId,
        toRackId: mmrRackId,
        cableCount: cr.nsPorts,
        calculatedMeters: distMmr,
        linkSpeedGbps: nsPortSpeed,
        breakoutFactor: 1,
        isOutdoorBridge: isIsolatedMdc && nsCrossZone,
      });
    }

    runSeq += 1;
    const oobDist = inRackImpact.oobNsInsideComputeRack
      ? 1.5
      : manhattanCableMeters(fc, sc, verticalLegPerEndM, effectiveInterZoneCorridorM);
    const oobStdLen = snapToStandardCableLength(oobDist);
    const oobCrossOutdoor = !inRackImpact.oobNsInsideComputeRack && isOutdoor;
    cableRuns.push({
      runId: `run-${runSeq}`,
      plane: 'OOB',
      fromRackId: cr.rackId,
      toRackId: inRackImpact.oobNsInsideComputeRack ? cr.rackId : targetSpineId,
      cableCount: cr.oobPorts,
      calculatedMeters: oobDist,
      standardLengthMeters: oobStdLen,
      medium: oobCrossOutdoor ? 'fiber_smf' : 'copper_cat6a',
      mediumLabel: oobCrossOutdoor ? 'Outdoor Armoured SMF OOB Trunk' : 'Cat6A S/FTP Copper',
      transceiversCount: oobCrossOutdoor ? 2 : 0,
      switchSideTransceivers: oobCrossOutdoor ? 1 : 0,
      hostSideTransceivers: oobCrossOutdoor ? 1 : 0,
      isBreakoutCable: false,
      isOutdoorArmoredBridge: oobCrossOutdoor,
      cableWattsTotal: 0,
      totalLinearMeters: Math.round(oobStdLen * cr.oobPorts),
      skuHint: oobCrossOutdoor ? '10G SFP+ LR + Armoured OS2 OOB Trunk' : 'Cat6A Shielded RJ45 Patch (BMC/rPDU/CDU)',
    });
  });

  storageRackNodes.forEach((sr) => {
    const sc = rackCoords.get(sr.rackId)!;
    const targetSpineId = findNearestSpine(sr.rackId);
    const nc = rackCoords.get(targetSpineId)!;
    const dist = manhattanCableMeters(sc, nc, verticalLegPerEndM, effectiveInterZoneCorridorM);
    const isOutdoor = isIsolatedMdc && sc.zoneId !== nc.zoneId;
    pushHighSpeedRun({
      plane: 'STORAGE_RDMA',
      fromRackId: sr.rackId,
      toRackId: targetSpineId,
      cableCount: sr.storageRdmaPorts,
      calculatedMeters: dist,
      linkSpeedGbps: 400,
      breakoutFactor: 1,
      isOutdoorBridge: isOutdoor,
    });
  });

  if (!inRackImpact.l1LeafInsideComputeRack && p1.l1ToL2Links > 0) {
    const s0 = spineRackIds[0];
    const sLast = spineRackIds[spineRackIds.length - 1];
    const c0 = rackCoords.get(s0);
    const c1 = rackCoords.get(sLast);
    const trunkDist =
      c0 && c1 && s0 !== sLast
        ? manhattanCableMeters(c0, c1, verticalLegPerEndM, effectiveInterZoneCorridorM)
        : 5.0;
    pushHighSpeedRun({
      plane: 'EW',
      fromRackId: s0,
      toRackId: sLast,
      cableCount: p1.l1ToL2Links,
      calculatedMeters: trunkDist,
      linkSpeedGbps: ewCageSpeed,
      breakoutFactor: 1,
      isOutdoorBridge: false,
    });
  }

  if (p1.l2ToL3Links > 0) {
    const s0 = spineRackIds[0];
    const sLast = spineRackIds[spineRackIds.length - 1];
    pushHighSpeedRun({
      plane: 'EW',
      fromRackId: s0,
      toRackId: sLast,
      cableCount: p1.l2ToL3Links,
      calculatedMeters: 12.0,
      linkSpeedGbps: ewCageSpeed,
      breakoutFactor: 1,
      isOutdoorBridge: false,
    });
  }

  const { buckets: cableLengthSummary, copperByLengthM, fiberByLengthM } =
    aggregateCableBuckets(cableRuns);

  let totalCopperCables = 0;
  let totalFiberCables = 0;
  let totalOpticalTransceivers = 0;
  let switchSideOpticalTransceivers = 0;
  let hostSideOpticalTransceivers = 0;
  let breakoutCableCount = 0;
  let outdoorArmoredTrunkCount = 0;
  let totalCableLinearMeters = 0;
  let totalCableWatts = 0;

  cableRuns.forEach((r) => {
    if (r.medium === 'fiber_smf') totalFiberCables += r.cableCount;
    else totalCopperCables += r.cableCount;
    totalOpticalTransceivers += r.transceiversCount;
    switchSideOpticalTransceivers += r.switchSideTransceivers;
    hostSideOpticalTransceivers += r.hostSideTransceivers;
    if (r.isBreakoutCable) breakoutCableCount += r.cableCount;
    if (r.isOutdoorArmoredBridge) outdoorArmoredTrunkCount += r.cableCount;
    totalCableLinearMeters += r.totalLinearMeters;
    totalCableWatts += r.cableWattsTotal;
  });

  const totalCablesAll = Math.max(1, totalCopperCables + totalFiberCables);
  const copperSharePct = Math.round((totalCopperCables / totalCablesAll) * 100);
  const fiberSharePct = 100 - copperSharePct;
  const opticsAndCablePowerKw = Number((totalCableWatts / 1000).toFixed(1));
  const sparesOpticalTransceivers = Math.ceil((totalOpticalTransceivers * sparesPct) / 100);
  const sparesCableCount = Math.ceil(((totalCopperCables + totalFiberCables) * sparesPct) / 100);

  const totalLeafSwitches = effectiveP1Leaves + p2.leafSwitches + nsLeafSwitches + oobLeafSwitches;
  const totalSpineSwitches =
    p1.spineSwitches + p2.spineSwitches + nsBorderSpineSwitches + oobAggSpineSwitches;
  const totalSuperSpineSwitches = p1.superSpineSwitches + p2.superSpineSwitches;
  const totalSwitchesAllPlanes = totalLeafSwitches + totalSpineSwitches + totalSuperSpineSwitches;
  const totalNetworkPowerKw = Number(
    (p1SwitchPowerKw + p2SwitchPowerKw + nsSwitchPowerKw + oobSwitchPowerKw + opticsAndCablePowerKw).toFixed(1)
  );
  const networkRackWeightKg = Math.round(networkRackCount * 580 + totalSwitchesAllPlanes * 14);
  const estimatedAllReduceHopLatencyUs = Number(
    (tech.hopLatencyUs * (p1.tierCount === 3 ? 5 : p1.tierCount === 2 ? 3 : 1)).toFixed(2)
  );

  const planes: NetworkPlaneSummary[] = [
    {
      planeId: 'plane_1_ai_scaleout',
      planeTag: 'EW',
      planeLabel: 'Plane 1 · East-West AI Scale-Out Fabric',
      protocolSpec: `${tech.shortLabel} · ${netIn.switchRadixPorts}x${ewCageSpeed}G cages (${p1.breakoutFactor > 1 ? `${p1.breakoutFactor}x${ewHostSpeed}G breakout => ` : ''}${p1.usableLogicalPortsPerSwitch} usable ports/switch)`,
      endpointPortsConsumed: totalComputeNicPorts,
      leafSwitches: effectiveP1Leaves,
      spineSwitches: p1.spineSwitches,
      superSpineSwitches: p1.superSpineSwitches,
      tierCount: p1.tierCount,
      usableLogicalPortsPerL1: p1.usableHostPortsPerL1,
      breakoutFactor: p1.breakoutFactor,
      transceiversOrCables: cableRuns.filter((r) => r.plane === 'EW').reduce((a, b) => a + b.cableCount, 0),
      mediaLabel: inRackImpact.l1LeafInsideComputeRack
        ? '1–2m In-Rack Copper DAC + L1→L2 Optical Uplinks'
        : switchesInSeparateAcZone
          ? `Cross-Hall SMF Fiber (${effectiveInterZoneCorridorM}m corridor)`
          : netIn.interconnectMedia.replace(/_/g, ' '),
      switchPowerKw: p1SwitchPowerKw,
      rackUnitsUsed: p1RackU,
      latencyNote: `~${estimatedAllReduceHopLatencyUs} µs (${p1.tierCount}-tier ${p1.tierCount === 3 ? 'L3 Super-Spine' : 'Clos'})`,
    },
    {
      planeId: 'plane_2_storage_rdma',
      planeTag: 'STORAGE_RDMA',
      planeLabel: 'Plane 2 · Dedicated Storage RDMA Fabric',
      protocolSpec: netIn.dedicatedStorageFabric
        ? `400G RoCEv2 A/B Dual-Port (${p2.usableLogicalPortsPerSwitch} usable ports/switch)`
        : 'Shared on Plane 1 (VLAN/PKey isolated)',
      endpointPortsConsumed: totalStorageRdmaPorts,
      leafSwitches: p2.leafSwitches,
      spineSwitches: p2.spineSwitches,
      superSpineSwitches: p2.superSpineSwitches,
      tierCount: p2.tierCount,
      usableLogicalPortsPerL1: p2.usableHostPortsPerL1,
      breakoutFactor: p2.breakoutFactor,
      transceiversOrCables: cableRuns.filter((r) => r.plane === 'STORAGE_RDMA').reduce((a, b) => a + b.cableCount, 0),
      mediaLabel: '400G DAC/AEC/SMF RDMA',
      switchPowerKw: p2SwitchPowerKw,
      rackUnitsUsed: p2RackU,
      latencyNote: '< 4 µs GPUDirect Storage',
    },
    {
      planeId: 'plane_3_north_south',
      planeTag: 'NS',
      planeLabel: 'Plane 3 · North-South Tenant & Telecom MMR (Ethernet Only)',
      protocolSpec: `L1 ${nsSwitchPorts}p ${nsPortSpeed}G (${nsDualPort ? '2x Active-Active MC-LAG/EVPN' : '1x Single-Port'}) → L2 400G Border (${netIn.northSouthUplinkGbps} Gbps MMR)`,
      endpointPortsConsumed: nsEndpoints,
      leafSwitches: nsLeafSwitches,
      spineSwitches: nsBorderSpineSwitches,
      superSpineSwitches: 0,
      tierCount: 2,
      usableLogicalPortsPerL1: nsSwitchPorts - 8,
      breakoutFactor: 1,
      transceiversOrCables: cableRuns.filter((r) => r.plane === 'NS').reduce((a, b) => a + b.cableCount, 0),
      mediaLabel: 'Ethernet LR4/DR4 Only (Zero IB on MMR)',
      switchPowerKw: nsSwitchPowerKw,
      rackUnitsUsed: nsRackU,
      latencyNote: 'Playbook NET-03 Ethernet MMR Demarc',
    },
    {
      planeId: 'plane_4_oob_mgmt',
      planeTag: 'OOB',
      planeLabel: 'Plane 4 · Out-of-Band Management (BMC / rPDU / CDU / Switch Mgmt)',
      protocolSpec: `L1 ${oobSwitchPorts}p 1G/10G (${oobEndpoints} endpoints: BMC + 2x rPDUs + CDUs + Switch Mgmt) → L2 Agg Pair`,
      endpointPortsConsumed: oobEndpoints,
      leafSwitches: oobLeafSwitches,
      spineSwitches: oobAggSpineSwitches,
      superSpineSwitches: 0,
      tierCount: 2,
      usableLogicalPortsPerL1: oobSwitchPorts - 4,
      breakoutFactor: 1,
      transceiversOrCables: cableRuns.filter((r) => r.plane === 'OOB').reduce((a, b) => a + b.cableCount, 0),
      mediaLabel: 'Cat6A Shielded Copper (+ Armoured SMF OOB trunks if isolated MDC)',
      switchPowerKw: oobSwitchPowerKw,
      rackUnitsUsed: oobRackU,
      latencyNote: 'Air-gapped Mgmt VRF',
    },
  ];

  const oversubscriptionLabel =
    netIn.oversubscriptionRatio === 1.0
      ? '1:1 Non-Blocking'
      : netIn.oversubscriptionRatio === 1.5
        ? '1.5:1 Balanced'
        : '2:1 Oversubscribed';

  const headlineSummary = `${tech.shortLabel} (${oversubscriptionLabel}${p1.breakoutFactor > 1 ? ` · ${p1.breakoutFactor}x Breakout` : ''}${p1.tierCount === 3 ? ' · 3-Tier L3' : ''}) · ${totalSwitchesAllPlanes} switches (${totalLeafSwitches} L1 / ${totalSpineSwitches} L2${totalSuperSpineSwitches > 0 ? ` / ${totalSuperSpineSwitches} L3` : ''}) · ${totalNetworkPowerKw} kW`;

  const primaryTradeOff = switchesInSeparateAcZone
    ? `AC-cooled switches placed in Separate AC Zone (${effectiveInterZoneCorridorM}m corridor/bridge per Playbook NET-02): ${fiberSharePct}% SMF fiber (${totalOpticalTransceivers.toLocaleString()} optics + ${sparesOpticalTransceivers} spares) and switch heat routed to AC CRAH.`
    : inRackImpact.l1LeafInsideComputeRack
      ? `In-Rack DLC L1 Leaf enabled: GPU→L1 links drop to 1–2m passive copper DAC (${copperSharePct}% copper overall), saving dedicated L1 floor racks and routing L1 heat to warm-water CDU loop.`
      : `${tech.shortLabel} (${oversubscriptionLabel}) with ${netIn.spinePlacement.replace(/_/g, ' ')} placement achieves ${copperSharePct}% copper / ${fiberSharePct}% fiber across ${totalCableLinearMeters.toLocaleString()} linear meters.`;

  const mdcHandoffContract = `WBS-2.3 → WBS-3.1 Handoff: ${networkRackCount} dedicated network rack(s) (${networkRackWeightKg.toLocaleString()} kg), ${totalNetworkPowerKw} kW total network+optics power (${(netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' ? 'AC-Cooled Switches → AC CRAH load' : 'DLC-Assisted Switches → Warm-Water CDU share'}), ${inRackImpact.label}.`;

  const cloudHandoffContract = `WBS-2.3 → WBS-3.2 Handoff: ${netIn.northSouthUplinkGbps} Gbps redundant Ethernet-only MMR border (${nsLeafSwitches} L1 NS + ${nsBorderSpineSwitches} L2 Border, zero IB on external MMR) + ${oobLeafSwitches} L1 / ${oobAggSpineSwitches} L2 air-gapped OOB management.`;

  const calculationSteps: CalculationStepRow[] = [
    {
      stepNumber: 1,
      title: 'Bandwidth-Driven EW Silicon & Breakout Usable Ports (Plane 1)',
      formulaDisplay: `${netIn.switchRadixPorts}x${ewCageSpeed}G cages × ${p1.breakoutFactor}x breakout (${ewHostSpeed}G host) = ${p1.usableLogicalPortsPerSwitch} logical ports/sw | ${oversubscriptionLabel} → ${p1.usableHostPortsPerL1} host ports/L1`,
      resultDisplay: `${effectiveP1Leaves} L1 Leaf + ${p1.spineSwitches} L2 Spine${p1.superSpineSwitches > 0 ? ` + ${p1.superSpineSwitches} L3 Super-Spine` : ''} (${p1.tierCount}-Tier)`,
      provenance: 'USER_LOCKED',
      note: inRackImpact.l1LeafInsideComputeRack ? 'In-Rack DLC L1 active inside compute racks' : `NIC ports consumed: ${totalComputeNicPorts.toLocaleString()}`,
    },
    {
      stepNumber: 2,
      title: 'Storage RDMA (Plane 2) + Exact L1/L2 NS & OOB Switches (Planes 3 & 4)',
      formulaDisplay: `Stg ${totalStorageRdmaPorts}p → ${p2.leafSwitches}L1/${p2.spineSwitches}L2 | NS ${nsEndpoints}p (${nsDualPort ? '2x dual' : '1x'}) → ${nsLeafSwitches}L1/${nsBorderSpineSwitches}L2 | OOB ${oobEndpoints}p → ${oobLeafSwitches}L1/${oobAggSpineSwitches}L2`,
      resultDisplay: `${totalSwitchesAllPlanes} Total Switches (${totalLeafSwitches} L1 · ${totalSpineSwitches} L2${totalSuperSpineSwitches > 0 ? ` · ${totalSuperSpineSwitches} L3` : ''})`,
      provenance: 'USER_LOCKED',
      note: 'Includes BMC + 2x rPDUs/rack + CDU controllers + every switch mgmt port in OOB count',
    },
    {
      stepNumber: 3,
      title: '3D Manhattan Physical Cabling & Facility Zone Coupling',
      formulaDisplay: `${physicalRacks.length} racks | Vert leg ${verticalLegPerEndM}m/end (${physicalFacility?.cableRoutingMode === 'underfloor_plenum' ? 'Underfloor' : 'Overhead'}) | Inter-zone bridge ${effectiveInterZoneCorridorM}m`,
      resultDisplay: `${(totalCopperCables + totalFiberCables).toLocaleString()} Cables · ${totalCableLinearMeters.toLocaleString()} Linear m (${copperSharePct}% Cu / ${fiberSharePct}% Fiber)`,
      provenance: 'USER_LOCKED',
      note: switchesInSeparateAcZone ? 'Switches routed across separate AC Hall/Container per Playbook NET-02' : 'Inline DLC zone placement',
    },
    {
      stepNumber: 4,
      title: 'Split Optical Transceivers, Breakouts & Spares BOM (Playbook NET-04/05/06)',
      formulaDisplay: `Switch-Side (Finned): ${switchSideOpticalTransceivers.toLocaleString()} + Host-Side (Flat-Top): ${hostSideOpticalTransceivers.toLocaleString()} + ${sparesPct}% Spares (${sparesOpticalTransceivers.toLocaleString()})`,
      resultDisplay: `${(totalOpticalTransceivers + sparesOpticalTransceivers).toLocaleString()} Total Optics · ${breakoutCableCount.toLocaleString()} Breakout Cables`,
      provenance: 'CONTAINS_ASSUMPTION',
      note: `Optics+AEC draw: ${opticsAndCablePowerKw} kW${outdoorArmoredTrunkCount > 0 ? ` · ${outdoorArmoredTrunkCount} Outdoor IP67 Armoured Trunks` : ''}`,
    },
    {
      stepNumber: 5,
      title: 'Total Network Power, Rack Footprint & Thermal Handoff to WBS-3.1',
      formulaDisplay: `EW ${p1SwitchPowerKw} + Stg ${p2SwitchPowerKw} + NS ${nsSwitchPowerKw} + OOB ${oobSwitchPowerKw} + Optics ${opticsAndCablePowerKw} kW`,
      resultDisplay: `${totalNetworkPowerKw} kW · ${networkRackCount} Dedicated Network Rack(s) · ~${estimatedAllReduceHopLatencyUs} µs AllReduce`,
      provenance: 'USER_LOCKED',
      note: `Switch Cooling Class: ${(netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' ? 'AC Air-Cooled' : 'DLC Liquid-Cooled'}`,
    },
  ];

  const bomRows: NetworkFabricBomRow[] = [
    {
      slotCode: 'WBS-2.3-EW-SW',
      subsystem: `EW Scale-Out Switches (${tech.shortLabel})`,
      spec: netIn.switchRadixPorts === 128 ? tech.switchModel128 : tech.switchModel64,
      qty: `${p1SwitchCount} Switches (${effectiveP1Leaves} L1 / ${p1.spineSwitches} L2${p1.superSpineSwitches > 0 ? ` / ${p1.superSpineSwitches} L3` : ''})`,
      unitCountNumeric: p1SwitchCount,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: `${p1.usableLogicalPortsPerSwitch} usable logical ports/switch (${p1.breakoutFactor}x breakout) · ${(netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' ? 'AC-Cooled' : 'DLC-Cooled'}`,
    },
    {
      slotCode: 'WBS-2.3-STG-SW',
      subsystem: 'Storage RDMA Fabric Switches (Plane 2)',
      spec: '400G RoCEv2 Low-Latency RDMA Switch (64p)',
      qty: `${p2SwitchCount} Switches (${p2.leafSwitches} L1 / ${p2.spineSwitches} L2)`,
      unitCountNumeric: p2SwitchCount,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: 'A/B dual-ported active-active GPUDirect Storage',
    },
    {
      slotCode: 'WBS-2.3-NS-SW',
      subsystem: 'North-South L1 Access & L2 Border/MMR Switches (Ethernet Only)',
      spec: `${nsSwitchPorts}p ${nsPortSpeed}G L1 ToR + 400G L2 Border (${netIn.northSouthUplinkGbps}G MMR)`,
      qty: `${nsSwitchCount} Switches (${nsLeafSwitches} L1 / ${nsBorderSpineSwitches} L2)`,
      unitCountNumeric: nsSwitchCount,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: `${nsDualPort ? '2x active-active dual-port per node' : '1x single-port'} · Playbook NET-03 Ethernet MMR`,
    },
    {
      slotCode: 'WBS-2.3-OOB-SW',
      subsystem: 'OOB Management L1 & L2 Aggregation Switches (Plane 4)',
      spec: `${oobSwitchPorts}p 1G/10G Copper Mgmt + 10G Agg Pair`,
      qty: `${oobSwitchCount} Switches (${oobLeafSwitches} L1 / ${oobAggSpineSwitches} L2)`,
      unitCountNumeric: oobSwitchCount,
      unitLabel: 'Switches',
      tier: 'Catalog Tier-1',
      note: `Covers ${oobEndpoints} endpoints (BMCs + 2x rPDUs/rack + CDUs + switch mgmt)`,
    },
    {
      slotCode: 'WBS-2.3-OPT-SW',
      subsystem: 'Optical Transceivers — Switch Side (Finned-Top OSFP / QSFP)',
      spec: `${tech.transceiverSku} (Switch-Side Finned + ${sparesPct}% Spares)`,
      qty: `${switchSideOpticalTransceivers.toLocaleString()} Active (+${Math.ceil((switchSideOpticalTransceivers * sparesPct) / 100)} Spares)`,
      unitCountNumeric: switchSideOpticalTransceivers + Math.ceil((switchSideOpticalTransceivers * sparesPct) / 100),
      unitLabel: 'Optics',
      tier: 'Catalog Tier-1',
      note: 'Finned-top high-airflow/DLC switch cage modules',
    },
    {
      slotCode: 'WBS-2.3-OPT-HOST',
      subsystem: 'Optical Transceivers — Host NIC Side (Flat-Top OSFP / QSFP)',
      spec: `${ewHostSpeed}G Host-Side Flat-Top OSFP (+ ${sparesPct}% Spares)`,
      qty: `${hostSideOpticalTransceivers.toLocaleString()} Active (+${Math.ceil((hostSideOpticalTransceivers * sparesPct) / 100)} Spares)`,
      unitCountNumeric: hostSideOpticalTransceivers + Math.ceil((hostSideOpticalTransceivers * sparesPct) / 100),
      unitLabel: 'Optics',
      tier: 'Catalog Tier-1',
      note: p1.breakoutFactor > 1 ? `Paired ${p1.breakoutFactor}:1 with switch-side breakout optics` : '1:1 matched to switch-side optics',
    },
    ...cableLengthSummary.map((b, idx) => ({
      slotCode: `WBS-2.3-CBL-${String(idx + 1).padStart(2, '0')}`,
      subsystem: `${b.plane} · ${b.mediumLabel} (${b.standardLengthMeters}m OEM SKU)`,
      spec: b.skuSpec,
      qty: `${b.cableCount.toLocaleString()} × ${b.standardLengthMeters}m (${b.totalLinearMeters.toLocaleString()} m)`,
      unitCountNumeric: b.cableCount,
      unitLabel: 'Cables',
      tier: 'Catalog Tier-1' as const,
      note: `${b.transceiversCount > 0 ? `${b.switchSideTransceivers} Sw / ${b.hostSideTransceivers} Host optics · ` : '0 optics · '}${b.estimatedWatts} W`,
    })),
  ];

  const tradeOffs: NetworkFabricTradeOff[] = [
    {
      decisionArea: 'Switch Cooling & Hall Placement (Playbook NET-02)',
      chosen: switchesInSeparateAcZone
        ? `AC-Cooled Switches in Separate AC Zone (${effectiveInterZoneCorridorM}m bridge)`
        : inRackImpact.l1LeafInsideComputeRack
          ? 'In-Rack Liquid-Cooled L1 Leaf inside DLC Compute Racks'
          : 'DLC-Assisted Switches Inline inside DLC Hall',
      alternative: switchesInSeparateAcZone
        ? 'DLC-Cooled Switches Inline (short copper DAC)'
        : 'AC-Cooled Switches in Separate AC Hall (100% optical fiber)',
      rationale: primaryTradeOff,
    },
    {
      decisionArea: 'Switch Silicon Breakout & Usable Port Density',
      chosen: `${ewHostSpeed}G Host (${p1.breakoutFactor}x breakout => ${p1.usableLogicalPortsPerSwitch} logical ports/switch)`,
      alternative: p1.breakoutFactor > 1 ? '1:1 Native 800G (half usable ports, 2x L1 switches)' : '2x400G Breakout (2x usable ports, Y-breakout cables)',
      rationale: `Breakout factor ${p1.breakoutFactor}x yields ${p1.usableHostPortsPerL1} usable host ports per L1 switch at ${oversubscriptionLabel}.`,
    },
    {
      decisionArea: 'Clos Tier Depth & AllReduce Latency',
      chosen: `${p1.tierCount}-Tier (${effectiveP1Leaves} L1 / ${p1.spineSwitches} L2${p1.superSpineSwitches > 0 ? ` / ${p1.superSpineSwitches} L3` : ''})`,
      alternative: p1.tierCount === 3 ? 'Higher-Radix 128p Switches to stay 2-Tier' : '3-Tier Super-Spine for multi-thousand-rack scale',
      rationale: `Estimated AllReduce hop latency ~${estimatedAllReduceHopLatencyUs} µs across ${totalComputeNicPorts.toLocaleString()} compute NIC ports.`,
    },
  ];

  return {
    isEdgeFleet,
    scaleOutTechLabel: tech.label,
    oversubscriptionLabel,
    planes,
    physicalRacks,
    cableRuns,
    cableLengthSummary,
    copperByLengthM,
    fiberByLengthM,
    totalCopperCables,
    totalFiberCables,
    totalOpticalTransceivers,
    switchSideOpticalTransceivers,
    hostSideOpticalTransceivers,
    sparesReservePct: sparesPct,
    sparesOpticalTransceivers,
    sparesCableCount,
    breakoutCableCount,
    outdoorArmoredTrunkCount,
    ewBreakoutFactor: p1.breakoutFactor,
    ewUsableLogicalPortsPerSwitch: p1.usableLogicalPortsPerSwitch,
    ewTierCount: p1.tierCount,
    ewSuperSpineSwitches: p1.superSpineSwitches,
    inRackL1Active: inRackImpact.l1LeafInsideComputeRack,
    switchesInSeparateAcZone,
    effectiveInterZoneCorridorM,
    totalCableLinearMeters,
    copperSharePct,
    fiberSharePct,
    opticsAndCablePowerKw,
    totalComputeNicPorts,
    totalStorageRdmaPorts,
    totalSwitchesAllPlanes,
    totalLeafSwitches,
    totalSpineSwitches,
    totalSuperSpineSwitches,
    totalTransceiversAndCables:
      totalCopperCables + totalFiberCables + totalOpticalTransceivers + sparesOpticalTransceivers,
    totalNetworkPowerKw,
    networkRackCount,
    networkRackWeightKg,
    estimatedAllReduceHopLatencyUs,
    headlineSummary,
    primaryTradeOff,
    mdcHandoffContract,
    cloudHandoffContract,
    calculationSteps,
    equationsText: calculationSteps
      .map((s) => `Step ${s.stepNumber} (${s.title}): ${s.formulaDisplay} => ${s.resultDisplay}`)
      .join('\n'),
    tradeOffs,
    bomRows,
  };
}

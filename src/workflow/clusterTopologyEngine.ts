import type { AiFactoryIntakeLedger } from './calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  type NetworkFabricDesignInput,
  type NetworkFabricDesignResult,
} from './networkFabricEngine';
import type { PhysicalFacilityModel } from './physicalFacilityModel';
import type { AnchorPlaybookSet } from './playbooksEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type ClusterTopologyMode =
  | 'modular_rail_blocks'
  | 'silicon_reference_pod'
  | 'hpc_dragonfly_plus_cells';

export type RackScaleArchitectureClass =
  | 'rack_scale_nvl72'
  | 'rack_scale_amd_helios'
  | 'intra_node_265kw'
  | 'intra_node_generic';

export interface SiliconScaleUpProfile {
  vendor: 'nvidia' | 'amd' | 'generic';
  rackScaleClass: RackScaleArchitectureClass;
  scaleUpDomainLabel: string;
  scaleUpDetail: string;
  supportsNvidiaSuperPodSu: boolean;
  supportsAmdHeliosPod: boolean;
  podOptionLabel: string;
  podOptionShortLabel: string;
  defaultRacksPerUnit: number;
  guardrailBanner: string;
  isHardRestricted265Kw: boolean;
}

export interface ClusterTopologyConfig {
  mode: ClusterTopologyMode;
  racksPerUnit: number;
  dfGlobalPortSharePct: number;
  amdVPodIsolation?: boolean;
  locked: boolean;
  lockedAtIso?: string;
  qaStepCompleted: 1 | 2 | 3 | 4;
  lockNote?: string;
}

export interface ClusterUnitAllocation {
  unitId: string;
  shortLabel: string;
  displayTitle: string;
  rackIds: string[];
  rackCount: number;
  gpuCount: number;
  nicPorts: number;
  l1LeafSwitches: number;
  l2LocalSpineSwitches: number;
  globalTrunkLinksOut: number;
  storageRdmaPortsAllocated: number;
  storageScratchGbPerSec: number;
  containerOrRowHint: string;
  accentColor: string;
}

export interface ClosCliffOption {
  id: string;
  title: string;
  switchSavings: number;
  summary: string;
  actionKind: 'breakout_400g' | 'switch_dragonfly' | 'keep_3tier';
}

export interface ClosCliffAdvisory {
  triggered: boolean;
  currentGpus: number;
  twoTierCeilingGpus: number;
  excessGpus: number;
  excessRacks: number;
  l3SwitchesAdded: number;
  headline: string;
  options: ClosCliffOption[];
}

export interface TopologyModeComparisonRow {
  mode: ClusterTopologyMode;
  label: string;
  tierSummary: string;
  unitCount: number;
  racksPerUnit: number;
  totalEwSwitches: number;
  l1Switches: number;
  l2Switches: number;
  l3OrGlobalLabel: string;
  deltaSwitchesVsBaseline: number;
  hopSummary: string;
  note: string;
}

export interface ClusterTopologyPlan {
  config: ClusterTopologyConfig;
  siliconProfile: SiliconScaleUpProfile;
  effectiveModeLabel: string;
  scaleUpSummary: string;
  scaleOutSummary: string;
  totalComputeRacks: number;
  totalGpus: number;
  gpusPerRack: number;
  kwPerRack: number;
  units: ClusterUnitAllocation[];
  rackIdToUnitMap: Record<
    string,
    { unitId: string; shortLabel: string; accentColor: string; unitIndex: number }
  >;
  ewLeafTotal: number;
  ewSpineTotal: number;
  ewSuperSpineTotal: number;
  dfGlobalOpticalTrunksTotal: number;
  totalEwSwitches: number;
  baselineClosSwitches: number;
  switchDeltaVsBaselineClos: number;
  effectiveTierCount: 1 | 2 | 3;
  isDragonflyPlus: boolean;
  estimatedAllReduceOrGlobalUs: number;
  cliffAdvisory: ClosCliffAdvisory;
  comparisonRows: TopologyModeComparisonRow[];
  agentNegotiationNotes: {
    arjun: string;
    vikram: string;
    meera: string;
    siddharth: string;
  };
  headlineBadge: string;
}

const UNIT_PALETTE = [
  '#EA580C',
  '#0284C7',
  '#7C3AED',
  '#059669',
  '#D97706',
  '#DB2777',
  '#0891B2',
  '#4F46E5',
];

const STORAGE_KEY_PREFIX = 'anchor_cluster_topology_v1:';

export function detectSiliconScaleUpProfile(params: {
  intakeLedger?: AiFactoryIntakeLedger;
  gpusPerRack: number;
  kwPerRack: number;
}): SiliconScaleUpProfile {
  const { intakeLedger, gpusPerRack, kwPerRack } = params;
  const presetId = String(intakeLedger?.acceleratorPresetId || '').toLowerCase();
  const label = String(intakeLedger?.acceleratorLabel || '').toLowerCase();
  const sig = `${presetId} ${label}`;

  const isAmdHelios =
    sig.includes('helios') ||
    sig.includes('mi455') ||
    sig.includes('mi450') ||
    sig.includes('mi440') ||
    sig.includes('mi430') ||
    sig.includes('amd');

  // Strict hardware guardrail: 265 kW intra-node racks NEVER support NVIDIA NVL72 SuperPOD SU architecture!
  const is265KwClass = kwPerRack >= 220 || sig.includes('265kw') || sig.includes('nvl4');
  const isNvl72RackScale =
    !is265KwClass &&
    !isAmdHelios &&
    (sig.includes('nvl72') ||
      sig.includes('gb200') ||
      sig.includes('gb300') ||
      (gpusPerRack === 72 && kwPerRack >= 110 && kwPerRack <= 180));

  if (isNvl72RackScale) {
    return {
      vendor: 'nvidia',
      rackScaleClass: 'rack_scale_nvl72',
      scaleUpDomainLabel: 'Rack-Scale 72-GPU NVLink Domain (NVL72)',
      scaleUpDetail:
        '18 compute trays + 9 NVLink switch trays unified across a single 72-GPU copper backplane inside each rack.',
      supportsNvidiaSuperPodSu: true,
      supportsAmdHeliosPod: false,
      podOptionLabel: 'NVIDIA SuperPOD Reference SU (NVL72 · 8 Racks / 576 GPUs)',
      podOptionShortLabel: 'NVIDIA SuperPOD SU',
      defaultRacksPerUnit: 8,
      guardrailBanner:
        'NVL72 rack-scale domain detected: NVIDIA DGX SuperPOD Scalable Unit (SU) architecture is unlocked alongside Modular Rail Blocks and HPC Dragonfly+ Cells.',
      isHardRestricted265Kw: false,
    };
  }

  if (isAmdHelios) {
    return {
      vendor: 'amd',
      rackScaleClass: 'rack_scale_amd_helios',
      scaleUpDomainLabel: 'Rack-Scale 72-GPU UALoE Domain (AMD Helios)',
      scaleUpDetail:
        'OCP rack-scale UALink over Ethernet (UALoE) scale-up cartridges with 800G Pensando Vulcano AI NICs for UEC/RoCEv2 scale-out (supports Virtual Pods).',
      supportsNvidiaSuperPodSu: false,
      supportsAmdHeliosPod: true,
      podOptionLabel: 'AMD Helios Reference Pod (UALoE Scale-Up · UEC/RoCEv2 Scale-Out)',
      podOptionShortLabel: 'AMD Helios Pod',
      defaultRacksPerUnit: 8,
      guardrailBanner:
        'AMD Helios / MI455X class detected: AMD Helios UALoE Reference Pod (with VPod isolation) is unlocked alongside Modular Rail Blocks and Dragonfly+ Cells.',
      isHardRestricted265Kw: false,
    };
  }

  if (is265KwClass) {
    return {
      vendor: 'nvidia',
      rackScaleClass: 'intra_node_265kw',
      scaleUpDomainLabel: `Intra-Node Scale-Up (${gpusPerRack} GPUs/Rack · ${kwPerRack} kW DLC)`,
      scaleUpDetail:
        'Intra-node 4-GPU / 8-GPU high-speed scale-up inside dense 265 kW DLC racks; inter-node scale-out runs across any chosen fabric (IB XDR, RoCEv2, UEC, BXI).',
      supportsNvidiaSuperPodSu: false,
      supportsAmdHeliosPod: false,
      podOptionLabel: 'Fabric-Agnostic Scale-Out Pod (265 kW Intra-Node · Any Network)',
      podOptionShortLabel: 'Fabric-Agnostic Pod',
      defaultRacksPerUnit: 6,
      guardrailBanner:
        'Guardrail Active: 265 kW intra-node racks do NOT support NVIDIA NVL72 SuperPOD SU architecture (NVL72-only). Use Modular Rail Building Blocks, Fabric-Agnostic Scale-Out Pods over any fabric, or HPC Dragonfly+ Cells.',
      isHardRestricted265Kw: true,
    };
  }

  return {
    vendor: 'generic',
    rackScaleClass: 'intra_node_generic',
    scaleUpDomainLabel: `Intra-Node Scale-Up (${gpusPerRack} GPUs/Rack · ${kwPerRack} kW)`,
    scaleUpDetail:
      'Node-level scale-up (NVLink/xGMI/PCIe) paired with fabric-agnostic inter-node scale-out across Clos Rail Blocks, Pods, or Dragonfly+ Cells.',
    supportsNvidiaSuperPodSu: false,
    supportsAmdHeliosPod: false,
    podOptionLabel: 'Fabric-Agnostic Scale-Out Pod (Any Fabric)',
    podOptionShortLabel: 'Scale-Out Pod',
    defaultRacksPerUnit: 4,
    guardrailBanner:
      'Standard intra-node compute rack detected: Choose Modular Rail Building Blocks, Fabric-Agnostic Scale-Out Pods, or HPC Dragonfly+ Cells.',
    isHardRestricted265Kw: false,
  };
}

export function createDefaultClusterTopologyConfig(
  siliconProfile: SiliconScaleUpProfile
): ClusterTopologyConfig {
  return {
    mode: 'modular_rail_blocks',
    racksPerUnit: siliconProfile.defaultRacksPerUnit,
    dfGlobalPortSharePct: 50,
    amdVPodIsolation: siliconProfile.supportsAmdHeliosPod,
    locked: false,
    qaStepCompleted: 1,
  };
}

export function loadClusterTopologyConfig(
  branchId: string,
  siliconProfile: SiliconScaleUpProfile
): ClusterTopologyConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultClusterTopologyConfig(siliconProfile);
    }
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${branchId}`);
    if (!raw) return createDefaultClusterTopologyConfig(siliconProfile);
    const parsed = JSON.parse(raw) as Partial<ClusterTopologyConfig>;
    const validModes: ClusterTopologyMode[] = [
      'modular_rail_blocks',
      'silicon_reference_pod',
      'hpc_dragonfly_plus_cells',
    ];
    return {
      mode: validModes.includes(parsed.mode as ClusterTopologyMode)
        ? (parsed.mode as ClusterTopologyMode)
        : 'modular_rail_blocks',
      racksPerUnit:
        typeof parsed.racksPerUnit === 'number' && parsed.racksPerUnit >= 2 && parsed.racksPerUnit <= 32
          ? Math.round(parsed.racksPerUnit)
          : siliconProfile.defaultRacksPerUnit,
      dfGlobalPortSharePct:
        typeof parsed.dfGlobalPortSharePct === 'number'
          ? Math.max(25, Math.min(65, Math.round(parsed.dfGlobalPortSharePct)))
          : 50,
      amdVPodIsolation: Boolean(parsed.amdVPodIsolation ?? siliconProfile.supportsAmdHeliosPod),
      locked: Boolean(parsed.locked),
      lockedAtIso: parsed.lockedAtIso,
      qaStepCompleted: ([1, 2, 3, 4].includes(Number(parsed.qaStepCompleted))
        ? parsed.qaStepCompleted
        : 1) as 1 | 2 | 3 | 4,
      lockNote: parsed.lockNote,
    };
  } catch {
    return createDefaultClusterTopologyConfig(siliconProfile);
  }
}

export function saveClusterTopologyConfig(
  branchId: string,
  config: ClusterTopologyConfig
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${branchId}`, JSON.stringify(config));
    }
  } catch {
    // ignore quota errors
  }
}

export function evaluateClusterTopologyPlan(params: {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
  topologyConfig?: Partial<ClusterTopologyConfig>;
  precomputedNet?: NetworkFabricDesignResult;
}): ClusterTopologyPlan {
  const { strategyPhysics, computeDesign, networkDesign, intakeLedger, physicalFacility, playbook } =
    params;

  const csIn = computeDesign ?? createDefaultComputeStorageInput(strategyPhysics);
  const netIn = networkDesign ?? createDefaultNetworkFabricInput(strategyPhysics);
  const cs = evaluateComputeStorageDesign(strategyPhysics, csIn, intakeLedger);
  const net =
    params.precomputedNet ??
    evaluateNetworkFabricDesign(strategyPhysics, csIn, netIn, intakeLedger, physicalFacility, playbook);

  const totalComputeRacks = Math.max(1, cs.totalComputeRacks);
  const gpusPerRack = Math.max(
    8,
    Math.round(
      intakeLedger?.gpusPerRack ||
        net.totalComputeNicPorts / Math.max(1, totalComputeRacks) ||
        80
    )
  );
  const totalGpus = totalComputeRacks * gpusPerRack;
  const kwPerRack = Math.max(
    20,
    Math.round(intakeLedger?.kwPerRack || cs.totalComputeItKw / Math.max(1, totalComputeRacks) || 135)
  );

  const siliconProfile = detectSiliconScaleUpProfile({
    intakeLedger,
    gpusPerRack,
    kwPerRack,
  });

  const baseCfg = createDefaultClusterTopologyConfig(siliconProfile);
  const cfg: ClusterTopologyConfig = {
    ...baseCfg,
    ...params.topologyConfig,
    racksPerUnit: Math.max(
      2,
      Math.min(
        totalComputeRacks,
        Math.round(params.topologyConfig?.racksPerUnit ?? baseCfg.racksPerUnit)
      )
    ),
  };

  const physicalCages = Math.max(32, netIn.switchRadixPorts || 64);
  const breakout = Math.max(1, net.ewBreakoutFactor || 1);
  const usableLogicalPorts = physicalCages * breakout;
  const oversub = Math.max(1, netIn.oversubscriptionRatio || 1);
  const hostPortsPerL1 = Math.max(
    8,
    Math.floor((usableLogicalPorts * oversub) / (oversub + 1))
  );
  const railMultiple = 8;

  const p1 = net.planes[0];
  const baselineClosL1 = Math.max(2, p1.leafSwitches);
  const baselineClosL2 = Math.max(0, p1.spineSwitches);
  const baselineClosL3 = Math.max(0, p1.superSpineSwitches);
  const baselineClosSwitches = baselineClosL1 + baselineClosL2 + baselineClosL3;

  const twoTierCeilingGpus = physicalCages * hostPortsPerL1;

  const computeDfMath = (racksPerCell: number) => {
    const unitCount = Math.max(2, Math.ceil(totalComputeRacks / Math.max(2, racksPerCell)));
    const avgRacks = totalComputeRacks / unitCount;
    const avgNics = avgRacks * gpusPerRack;
    let l1PerCell = Math.max(2, Math.ceil(avgNics / Math.max(1, hostPortsPerL1)));
    if (l1PerCell >= 8) l1PerCell = Math.ceil(l1PerCell / 8) * 8;
    else if (l1PerCell % 2 !== 0) l1PerCell += 1;

    const uplinkCagesPerL1 = Math.max(8, Math.ceil(physicalCages / (oversub + 1)));
    const localSpineDownCages = Math.max(
      16,
      Math.floor(physicalCages * ((100 - cfg.dfGlobalPortSharePct) / 100))
    );
    const localSpineGlobalCages = Math.max(8, physicalCages - localSpineDownCages);

    let l2PerCell = Math.max(2, Math.ceil((l1PerCell * uplinkCagesPerL1) / localSpineDownCages));
    if (l2PerCell % 2 !== 0) l2PerCell += 1;

    const minGlobalPortsPerCell = (unitCount - 1) * 4;
    if (l2PerCell * localSpineGlobalCages < minGlobalPortsPerCell) {
      l2PerCell = Math.ceil(minGlobalPortsPerCell / localSpineGlobalCages);
      if (l2PerCell % 2 !== 0) l2PerCell += 1;
    }

    const totalL1 = l1PerCell * unitCount;
    const totalL2 = l2PerCell * unitCount;
    const globalOpticalTrunksTotal = Math.round((unitCount * l2PerCell * localSpineGlobalCages) / 2);

    return {
      unitCount,
      l1PerCell,
      l2PerCell,
      totalL1,
      totalL2,
      totalSwitches: totalL1 + totalL2,
      globalOpticalTrunksTotal,
      localSpineGlobalCages,
    };
  };

  const computePodOrRailMath = (racksPerBlock: number, alignToRail8: boolean) => {
    const unitCount = Math.max(1, Math.ceil(totalComputeRacks / Math.max(2, racksPerBlock)));
    const avgRacks = totalComputeRacks / unitCount;
    const avgNics = avgRacks * gpusPerRack;
    let l1PerUnit = Math.max(2, Math.ceil(avgNics / Math.max(1, hostPortsPerL1)));
    if (alignToRail8 && l1PerUnit >= railMultiple) {
      l1PerUnit = Math.ceil(l1PerUnit / railMultiple) * railMultiple;
    } else if (l1PerUnit % 2 !== 0) {
      l1PerUnit += 1;
    }
    const totalL1 = l1PerUnit * unitCount;
    const uplinkCagesPerL1 = Math.max(8, Math.ceil(physicalCages / (oversub + 1)));
    const totalL1ToL2Links = totalL1 * uplinkCagesPerL1;

    let totalL2 = 0;
    let totalL3 = 0;
    let tierCount: 1 | 2 | 3 = 2;

    if (totalL1 <= 2 && unitCount === 1) {
      tierCount = 1;
    } else if (totalL1 > physicalCages) {
      tierCount = 3;
      const l2Down = Math.floor(physicalCages / 2);
      const l2Up = physicalCages - l2Down;
      const l2PerUnit = Math.max(2, Math.ceil((l1PerUnit * uplinkCagesPerL1) / l2Down));
      totalL2 = l2PerUnit * unitCount;
      totalL3 = Math.max(2, Math.ceil((totalL2 * l2Up) / physicalCages));
      if (totalL3 % 2 !== 0) totalL3 += 1;
    } else {
      tierCount = 2;
      totalL2 = Math.max(2, Math.ceil(totalL1ToL2Links / physicalCages));
      if (totalL2 % 2 !== 0) totalL2 += 1;
    }

    return {
      unitCount,
      l1PerUnit,
      l2PerUnit: Math.max(1, Math.ceil(totalL2 / Math.max(1, unitCount))),
      totalL1,
      totalL2,
      totalL3,
      tierCount,
      totalSwitches: totalL1 + totalL2 + totalL3,
    };
  };

  const railMath = computePodOrRailMath(cfg.racksPerUnit, true);
  const podRacksTarget =
    siliconProfile.supportsNvidiaSuperPodSu || siliconProfile.supportsAmdHeliosPod
      ? siliconProfile.defaultRacksPerUnit
      : cfg.racksPerUnit;
  const podMath = computePodOrRailMath(podRacksTarget, true);
  const dfMath = computeDfMath(cfg.racksPerUnit);

  const isDragonflyPlus = cfg.mode === 'hpc_dragonfly_plus_cells';
  const activeUnitCount = isDragonflyPlus
    ? dfMath.unitCount
    : cfg.mode === 'silicon_reference_pod'
      ? podMath.unitCount
      : railMath.unitCount;

  const ewLeafTotal = isDragonflyPlus
    ? dfMath.totalL1
    : cfg.mode === 'silicon_reference_pod'
      ? podMath.totalL1
      : railMath.totalL1;
  const ewSpineTotal = isDragonflyPlus
    ? dfMath.totalL2
    : cfg.mode === 'silicon_reference_pod'
      ? podMath.totalL2
      : railMath.totalL2;
  const ewSuperSpineTotal = isDragonflyPlus
    ? 0
    : cfg.mode === 'silicon_reference_pod'
      ? podMath.totalL3
      : railMath.totalL3;
  const dfGlobalOpticalTrunksTotal = isDragonflyPlus ? dfMath.globalOpticalTrunksTotal : 0;
  const totalEwSwitches = ewLeafTotal + ewSpineTotal + ewSuperSpineTotal;
  const effectiveTierCount: 1 | 2 | 3 = isDragonflyPlus
    ? 2
    : cfg.mode === 'silicon_reference_pod'
      ? podMath.tierCount
      : railMath.tierCount;

  const computeRackIds = net.physicalRacks
    .filter((r) => r.rackKind === 'compute')
    .map((r) => r.rackId);
  const allComputeRackIds =
    computeRackIds.length >= totalComputeRacks
      ? computeRackIds.slice(0, totalComputeRacks)
      : Array.from({ length: totalComputeRacks }, (_, idx) => `C${String(idx + 1).padStart(2, '0')}`);

  const unitPrefix = isDragonflyPlus
    ? 'CELL'
    : cfg.mode === 'silicon_reference_pod'
      ? siliconProfile.supportsNvidiaSuperPodSu
        ? 'SU'
        : 'POD'
      : 'BLK';

  const isMdc =
    physicalFacility?.enclosureMode === 'mdc_isolated_containers' ||
    physicalFacility?.enclosureMode === 'mdc_mated_multi_module';

  const units: ClusterUnitAllocation[] = [];
  const rackIdToUnitMap: ClusterTopologyPlan['rackIdToUnitMap'] = {};

  let cursor = 0;
  for (let i = 0; i < activeUnitCount; i++) {
    const remainingRacks = allComputeRackIds.length - cursor;
    const remainingUnits = activeUnitCount - i;
    const racksHere = Math.max(1, Math.ceil(remainingRacks / Math.max(1, remainingUnits)));
    const sliceIds = allComputeRackIds.slice(cursor, cursor + racksHere);
    cursor += racksHere;

    const gpuCountHere = sliceIds.length * gpusPerRack;
    const nicPortsHere = Math.round(
      (net.totalComputeNicPorts * sliceIds.length) / Math.max(1, allComputeRackIds.length)
    );
    const l1Here = isDragonflyPlus
      ? dfMath.l1PerCell
      : cfg.mode === 'silicon_reference_pod'
        ? podMath.l1PerUnit
        : railMath.l1PerUnit;
    const l2Here = isDragonflyPlus
      ? dfMath.l2PerCell
      : Math.max(1, Math.round(ewSpineTotal / activeUnitCount));
    const globalOutHere = isDragonflyPlus
      ? Math.round((dfMath.l2PerCell * dfMath.localSpineGlobalCages) / Math.max(1, activeUnitCount - 1))
      : 0;

    const storageRdmaHere = Math.max(
      4,
      Math.round((net.totalStorageRdmaPorts * sliceIds.length) / Math.max(1, allComputeRackIds.length))
    );
    const storageScratchGbPerSec = Math.round(gpuCountHere * 1.8);

    const containerOrRowHint = isMdc
      ? `DLC-MOD-${String(i + 1).padStart(2, '0')} (${sliceIds.length} racks contiguous)`
      : `Contiguous Hall Row ${i + 1} (${sliceIds[0] || 'C01'}–${sliceIds[sliceIds.length - 1] || 'C01'})`;

    const shortLabel = `${unitPrefix}-${i + 1}`;
    const accentColor = UNIT_PALETTE[i % UNIT_PALETTE.length];

    units.push({
      unitId: `${unitPrefix.toLowerCase()}-${i + 1}`,
      shortLabel,
      displayTitle: isDragonflyPlus
        ? `Dragonfly+ Cell ${i + 1} (${gpuCountHere.toLocaleString()} GPUs)`
        : cfg.mode === 'silicon_reference_pod'
          ? `${siliconProfile.podOptionShortLabel} ${i + 1} (${gpuCountHere.toLocaleString()} GPUs)`
          : `Rail Building Block ${i + 1} (${gpuCountHere.toLocaleString()} GPUs)`,
      rackIds: sliceIds,
      rackCount: sliceIds.length,
      gpuCount: gpuCountHere,
      nicPorts: nicPortsHere,
      l1LeafSwitches: l1Here,
      l2LocalSpineSwitches: l2Here,
      globalTrunkLinksOut: globalOutHere,
      storageRdmaPortsAllocated: storageRdmaHere,
      storageScratchGbPerSec,
      containerOrRowHint,
      accentColor,
    });

    sliceIds.forEach((rkId, idxInSlice) => {
      const altId = `C${String(cursor - sliceIds.length + idxInSlice + 1).padStart(2, '0')}`;
      const entry = {
        unitId: `${unitPrefix.toLowerCase()}-${i + 1}`,
        shortLabel,
        accentColor,
        unitIndex: i,
      };
      rackIdToUnitMap[rkId] = entry;
      rackIdToUnitMap[altId] = entry;
    });
  }

  const cliffTriggered = !isDragonflyPlus && ewSuperSpineTotal > 0;
  const excessGpus = Math.max(0, totalGpus - twoTierCeilingGpus);
  const excessRacks = Math.max(0, Math.ceil(excessGpus / Math.max(1, gpusPerRack)));

  const breakout400gL1 = Math.max(
    8,
    Math.ceil(Math.ceil(totalGpus / Math.max(1, physicalCages)) / 8) * 8
  );
  const breakout400gL2 = Math.max(2, Math.ceil((breakout400gL1 * 32) / physicalCages));
  const savingsBreakout400g = Math.max(0, totalEwSwitches - (breakout400gL1 + breakout400gL2));
  const savingsDfPlus = Math.max(0, totalEwSwitches - dfMath.totalSwitches);

  const cliffOptions: ClosCliffOption[] = cliffTriggered
    ? [
        {
          id: 'opt-df-plus',
          title: 'Switch to HPC Dragonfly+ (DF+) Cells',
          switchSavings: savingsDfPlus,
          summary: `Eliminates all ${ewSuperSpineTotal} L3 Super-Spines via All-to-All optical inter-cell trunks (${dfMath.totalSwitches} switches vs. ${totalEwSwitches}).`,
          actionKind: 'switch_dragonfly',
        },
        {
          id: 'opt-400g-breakout',
          title: 'Use 2×400G Y-Breakout (Stays 2-Tier Clos)',
          switchSavings: savingsBreakout400g,
          summary: `Doubles usable leaf ports to ${physicalCages * 2} logical ports/sw, pushing 2-Tier ceiling to ${(twoTierCeilingGpus * 2).toLocaleString()} GPUs (0 L3 switches).`,
          actionKind: 'breakout_400g',
        },
        {
          id: 'opt-keep-3tier',
          title: `Keep 3-Tier Non-Blocking Clos (Full ${totalGpus.toLocaleString()} GPUs)`,
          switchSavings: 0,
          summary: `Retains 100% 800G native links across ${activeUnitCount} Pods with ${ewSuperSpineTotal} L3 Super-Spines (predictable NCCL AllReduce).`,
          actionKind: 'keep_3tier',
        },
      ]
    : [];

  const cliffAdvisory: ClosCliffAdvisory = {
    triggered: cliffTriggered,
    currentGpus: totalGpus,
    twoTierCeilingGpus,
    excessGpus,
    excessRacks,
    l3SwitchesAdded: ewSuperSpineTotal,
    headline: cliffTriggered
      ? `2-Tier Clos Cliff Hit: ${totalGpus.toLocaleString()} GPUs exceeds ${twoTierCeilingGpus.toLocaleString()}-GPU 2-Tier radix by ${excessGpus.toLocaleString()} GPUs (~${excessRacks} racks), triggering ${ewSuperSpineTotal} L3 Super-Spines.`
      : isDragonflyPlus
        ? `Dragonfly+ Active: 0 L3 Super-Spines across ${dfMath.unitCount} Cells (${dfMath.globalOpticalTrunksTotal.toLocaleString()} global optical trunks).`
        : `Clean 2-Tier Fit: ${totalGpus.toLocaleString()} GPUs fits inside the ${twoTierCeilingGpus.toLocaleString()}-GPU 2-Tier ceiling (0 L3 Super-Spines needed).`,
    options: cliffOptions,
  };

  const comparisonRows: TopologyModeComparisonRow[] = [
    {
      mode: 'modular_rail_blocks',
      label: 'Modular Rail Building Blocks',
      tierSummary: `${railMath.tierCount}-Tier Clos`,
      unitCount: railMath.unitCount,
      racksPerUnit: cfg.racksPerUnit,
      totalEwSwitches: railMath.totalSwitches,
      l1Switches: railMath.totalL1,
      l2Switches: railMath.totalL2,
      l3OrGlobalLabel: railMath.totalL3 > 0 ? `${railMath.totalL3} L3 Super-Spines` : '0 L3 (2-Tier)',
      deltaSwitchesVsBaseline: railMath.totalSwitches - baselineClosSwitches,
      hopSummary: railMath.tierCount === 3 ? '5 Switch Hops (L1→L2→L3)' : '3 Switch Hops (L1→L2→L1)',
      note: 'User-defined repeatable rail blocks — scales linearly across Day-1/Day-2 phases.',
    },
    {
      mode: 'silicon_reference_pod',
      label: siliconProfile.podOptionShortLabel,
      tierSummary: `${podMath.tierCount}-Tier Pod Clos`,
      unitCount: podMath.unitCount,
      racksPerUnit: podRacksTarget,
      totalEwSwitches: podMath.totalSwitches,
      l1Switches: podMath.totalL1,
      l2Switches: podMath.totalL2,
      l3OrGlobalLabel: podMath.totalL3 > 0 ? `${podMath.totalL3} L3 Inter-Pod` : '0 L3 (Single/2-Tier)',
      deltaSwitchesVsBaseline: podMath.totalSwitches - baselineClosSwitches,
      hopSummary: podMath.tierCount === 3 ? '5 Hops Inter-Pod' : '3 Hops Intra-Pod',
      note: siliconProfile.isHardRestricted265Kw
        ? '265 kW intra-node blocks NVL72 SU; uses Fabric-Agnostic Scale-Out Pods over any fabric.'
        : siliconProfile.supportsNvidiaSuperPodSu
          ? 'Certified NVIDIA NVL72 SuperPOD SU quantization (72-GPU NVLink rack domain).'
          : siliconProfile.supportsAmdHeliosPod
            ? 'AMD Helios UALoE 72-GPU rack domain + UEC/RoCEv2 scale-out (VPod ready).'
            : 'Fabric-agnostic symmetric scale-out pods.',
    },
    {
      mode: 'hpc_dragonfly_plus_cells',
      label: 'HPC Dragonfly+ (DF+) Cells',
      tierSummary: 'DF+ All-to-All (0 L3)',
      unitCount: dfMath.unitCount,
      racksPerUnit: cfg.racksPerUnit,
      totalEwSwitches: dfMath.totalSwitches,
      l1Switches: dfMath.totalL1,
      l2Switches: dfMath.totalL2,
      l3OrGlobalLabel: `0 L3 · ${dfMath.globalOpticalTrunksTotal.toLocaleString()} Global Trunks`,
      deltaSwitchesVsBaseline: dfMath.totalSwitches - baselineClosSwitches,
      hopSummary: '1 Hop Local / 3 Hops Global (UGAL)',
      note: 'Eliminates L3 Super-Spines using All-to-All optical inter-cell trunks (~20–35% fewer switches at scale).',
    },
  ];

  const effectiveModeLabel = isDragonflyPlus
    ? `HPC Dragonfly+ (${dfMath.unitCount} Cells · 0 L3)`
    : cfg.mode === 'silicon_reference_pod'
      ? `${siliconProfile.podOptionShortLabel} (${activeUnitCount} ${unitPrefix}s · ${effectiveTierCount}-Tier)`
      : `Modular Rail Blocks (${activeUnitCount} Blocks · ${effectiveTierCount}-Tier)`;

  const estimatedAllReduceOrGlobalUs = isDragonflyPlus
    ? Number((2.35 + (net.switchesInSeparateAcZone ? 0.35 : 0)).toFixed(2))
    : net.estimatedAllReduceHopLatencyUs;

  const agentNegotiationNotes = {
    arjun: `${siliconProfile.scaleUpDomainLabel}: ${totalComputeRacks} racks (${totalGpus.toLocaleString()} GPUs) partitioned into ${activeUnitCount} × ${unitPrefix} (~${Math.round(totalGpus / activeUnitCount).toLocaleString()} GPUs/${unitPrefix}).${siliconProfile.isHardRestricted265Kw ? ' NVL72 SU locked out cleanly for 265 kW racks.' : ''}`,
    vikram: isDragonflyPlus
      ? `Dragonfly+ Active: ${ewLeafTotal} Local L1 + ${ewSpineTotal} Local L2 + 0 L3 (${dfGlobalOpticalTrunksTotal.toLocaleString()} All-to-All global SMF trunks), saving ${Math.max(0, baselineClosSwitches - totalEwSwitches)} switches vs. baseline Clos.`
      : `${effectiveTierCount}-Tier ${net.scaleOutTechLabel.split('(')[0].trim()}: ${ewLeafTotal} L1 + ${ewSpineTotal} L2${ewSuperSpineTotal > 0 ? ` + ${ewSuperSpineTotal} L3 Super-Spines` : ' (0 L3)'} across ${activeUnitCount} ${unitPrefix}s (${net.ewBreakoutFactor}x breakout).`,
    meera: `Storage RDMA aligned per ${unitPrefix}: ~${units[0]?.storageRdmaPortsAllocated ?? 8} GPUDirect RDMA ports & ~${(units[0]?.storageScratchGbPerSec ?? 400).toLocaleString()} GB/s localized scratch burst per ${unitPrefix} so checkpointing avoids saturating inter-${unitPrefix} trunks.`,
    siddharth: isMdc
      ? `MDC Alignment: Map each ${unitPrefix} contiguously onto dedicated DLC container bay(s) (${units[0]?.containerOrRowHint || 'DLC-MOD-01'}) so high-count host↔L1 links stay short inside the bay and only lower-count ${isDragonflyPlus ? 'global optical trunks' : 'L2/L3 trunks'} cross IP67 bridges.`
      : `Hall Row Alignment: Group ${unitPrefix}-1..${activeUnitCount} into contiguous hot/cold rows (${units[0]?.containerOrRowHint || 'Row 1'}) to maximize short copper DAC/AEC reach and simplify overhead tray routing.`,
  };

  return {
    config: cfg,
    siliconProfile,
    effectiveModeLabel,
    scaleUpSummary: siliconProfile.scaleUpDomainLabel,
    scaleOutSummary: `${effectiveModeLabel} · ${totalEwSwitches} EW Switches`,
    totalComputeRacks,
    totalGpus,
    gpusPerRack,
    kwPerRack,
    units,
    rackIdToUnitMap,
    ewLeafTotal,
    ewSpineTotal,
    ewSuperSpineTotal,
    dfGlobalOpticalTrunksTotal,
    totalEwSwitches,
    baselineClosSwitches,
    switchDeltaVsBaselineClos: totalEwSwitches - baselineClosSwitches,
    effectiveTierCount,
    isDragonflyPlus,
    estimatedAllReduceOrGlobalUs,
    cliffAdvisory,
    comparisonRows,
    agentNegotiationNotes,
    headlineBadge: `${effectiveModeLabel} · ${units[0]?.gpuCount.toLocaleString() ?? 0} GPUs/${unitPrefix}`,
  };
}

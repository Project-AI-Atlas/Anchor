import type { AiFactoryIntakeLedger } from './calculationLedger';
import type { ClusterTopologyPlan } from './clusterTopologyEngine';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type ParallelFilesystemId =
  | 'weka_neuralmesh'
  | 'vast_data'
  | 'ddn_exascaler_lustre'
  | 'ibm_spectrum_scale'
  | 'ceph_minio_object';

export type StorageProtectionSchemeId = 'ec_8_2' | 'ec_16_2' | 'raid6_8_2' | 'mirror_2x';

export interface StorageDeepEngineeringConfig {
  filesystemId: ParallelFilesystemId;
  protectionScheme: StorageProtectionSchemeId;
  /** Optional explicit override for Hot NVMe Usable PB (0 = auto-size from GPU fleet) */
  hotTierUsablePbOverride: number;
  /** Optional explicit override for Warm Object / Dataset Lake Usable PB (0 = auto-size) */
  warmLakeUsablePbOverride: number;
  checkpointIntervalMin: 15 | 30 | 60;
  targetCheckpointWriteSec: 60 | 120 | 180;
  gpudirectRdmaEnabled: boolean;
  perPodStripingAligned: boolean;
  softwareLicenseTermYears: 1 | 3 | 5;
}

export interface FilesystemProfileMeta {
  id: ParallelFilesystemId;
  label: string;
  shortLabel: string;
  vendor: string;
  nodeReadGbPerSec: number;
  nodeWriteGbPerSec: number;
  nodeUsableTbBase: number;
  nodePowerKw: number;
  nodesPer42uRack: number;
  rdmaPortsPerNode: number;
  rdmaPortSpeedGbps: 400 | 800;
  licenseUnitLabel: string;
  supportsGpudirect: boolean;
  architectureNote: string;
}

export const PARALLEL_FILESYSTEM_CATALOG: Record<ParallelFilesystemId, FilesystemProfileMeta> = {
  weka_neuralmesh: {
    id: 'weka_neuralmesh',
    label: 'WEKA Data Platform (NeuralMesh NVMe-oF)',
    shortLabel: 'WEKA NVMe-oF',
    vendor: 'WEKA',
    nodeReadGbPerSec: 95,
    nodeWriteGbPerSec: 52,
    nodeUsableTbBase: 240,
    nodePowerKw: 1.45,
    nodesPer42uRack: 16,
    rdmaPortsPerNode: 2,
    rdmaPortSpeedGbps: 400,
    licenseUnitLabel: 'Per-TB Usable NVMe Subscription',
    supportsGpudirect: true,
    architectureNote: 'Zero-copy POSIX + S3 + GPUDirect Storage with native NVMe-oF & zero-tuning small-file IOPS.',
  },
  vast_data: {
    id: 'vast_data',
    label: 'VAST Data DASE (Disaggregated All-Flash QLC)',
    shortLabel: 'VAST DASE',
    vendor: 'VAST Data',
    nodeReadGbPerSec: 110,
    nodeWriteGbPerSec: 46,
    nodeUsableTbBase: 540,
    nodePowerKw: 1.7,
    nodesPer42uRack: 12,
    rdmaPortsPerNode: 2,
    rdmaPortSpeedGbps: 400,
    licenseUnitLabel: 'VAST Gemini Capacity License (per-TB)',
    supportsGpudirect: true,
    architectureNote: 'Disaggregated stateless CNode compute + SCM/QLC DBox enclosures eliminating tiering across hot/warm lakes.',
  },
  ddn_exascaler_lustre: {
    id: 'ddn_exascaler_lustre',
    label: 'DDN EXAScaler AI400X2 (Parallel Lustre)',
    shortLabel: 'DDN Lustre',
    vendor: 'DDN',
    nodeReadGbPerSec: 90,
    nodeWriteGbPerSec: 65,
    nodeUsableTbBase: 320,
    nodePowerKw: 2.1,
    nodesPer42uRack: 12,
    rdmaPortsPerNode: 4,
    rdmaPortSpeedGbps: 400,
    licenseUnitLabel: 'DDN EXAScaler Appliance + Lustre Support',
    supportsGpudirect: true,
    architectureNote: 'Ultra-high sequential checkpoint write appliance with native InfiniBand/RoCEv2 GPUDirect Storage.',
  },
  ibm_spectrum_scale: {
    id: 'ibm_spectrum_scale',
    label: 'IBM Storage Scale (GPFS / ESS 3500)',
    shortLabel: 'IBM GPFS',
    vendor: 'IBM',
    nodeReadGbPerSec: 91,
    nodeWriteGbPerSec: 54,
    nodeUsableTbBase: 360,
    nodePowerKw: 2.0,
    nodesPer42uRack: 12,
    rdmaPortsPerNode: 4,
    rdmaPortSpeedGbps: 400,
    licenseUnitLabel: 'IBM Storage Scale Capacity Subscription (per-TB)',
    supportsGpudirect: true,
    architectureNote: 'Enterprise global POSIX namespace with AFM active cache, policy-driven tiering, and sovereign auditability.',
  },
  ceph_minio_object: {
    id: 'ceph_minio_object',
    label: 'Open-Source CephFS + MinIO S3 Object Lake',
    shortLabel: 'Ceph + MinIO',
    vendor: 'Open-Weight / OSS',
    nodeReadGbPerSec: 36,
    nodeWriteGbPerSec: 22,
    nodeUsableTbBase: 280,
    nodePowerKw: 1.25,
    nodesPer42uRack: 16,
    rdmaPortsPerNode: 2,
    rdmaPortSpeedGbps: 400,
    licenseUnitLabel: 'Enterprise Support Subscription (per-Node)',
    supportsGpudirect: false,
    architectureNote: 'Zero vendor lock-in Apache/AGPL software-defined storage for cost-optimized MaaS & S3 dataset lakes.',
  },
};

export interface StorageInconsistencyItem {
  id: string;
  severity: 'critical' | 'advisory';
  title: string;
  detail: string;
  questionForUser: string;
}

export interface StorageDeepEngineeringResult {
  config: StorageDeepEngineeringConfig;
  profile: FilesystemProfileMeta;
  totalGpus: number;
  podOrCellCount: number;
  protectionEfficiencyPct: number;
  protectionLabel: string;
  /** Capacity Sizing */
  hotTierUsablePb: number;
  hotTierRawPb: number;
  warmLakeUsablePb: number;
  warmLakeRawPb: number;
  totalUsablePb: number;
  totalRawPb: number;
  /** Checkpoint & Bandwidth Physics */
  estimatedCheckpointSizeTb: number;
  requiredCheckpointWriteGbPerSec: number;
  deliveredHotReadGbPerSec: number;
  deliveredHotWriteGbPerSec: number;
  actualCheckpointWriteSec: number;
  checkpointOverheadPct: number;
  bandwidthPerGpuGbPerSec: number;
  /** Physical Hardware, Racks, Power & RDMA Ports */
  hotNvmeNodeCount: number;
  warmObjectNodeCount: number;
  totalStorageNodeCount: number;
  hotStorageRackCount: number;
  warmStorageRackCount: number;
  totalStorageRackCount: number;
  totalStorageItKw: number;
  totalStorageRdmaPorts: number;
  rdmaPortSpeedGbps: 400 | 800;
  perPodStripingSummary: string;
  /** Software Licensing BOM */
  licensedHotTb: number;
  licensedWarmTb: number;
  licenseTermYears: number;
  licenseSummary: string;
  inconsistencies: StorageInconsistencyItem[];
  headlineSummary: string;
}

const STORAGE_DEEP_PREFIX = 'anchor_storage_deep_v1:';

export function createDefaultStorageDeepConfig(): StorageDeepEngineeringConfig {
  return {
    filesystemId: 'weka_neuralmesh',
    protectionScheme: 'ec_8_2',
    hotTierUsablePbOverride: 0,
    warmLakeUsablePbOverride: 0,
    checkpointIntervalMin: 30,
    targetCheckpointWriteSec: 120,
    gpudirectRdmaEnabled: true,
    perPodStripingAligned: true,
    softwareLicenseTermYears: 3,
  };
}

export function loadStorageDeepConfig(branchId: string): StorageDeepEngineeringConfig {
  const base = createDefaultStorageDeepConfig();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return base;
    const raw = window.localStorage.getItem(`${STORAGE_DEEP_PREFIX}${branchId}`);
    if (!raw) return base;
    return { ...base, ...(JSON.parse(raw) as Partial<StorageDeepEngineeringConfig>) };
  } catch {
    return base;
  }
}

export function saveStorageDeepConfig(
  branchId: string,
  cfg: StorageDeepEngineeringConfig
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${STORAGE_DEEP_PREFIX}${branchId}`, JSON.stringify(cfg));
    }
  } catch {
    // ignore quota error
  }
}

export function evaluateStorageDeepEngineering(params: {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign?: ComputeStorageDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  topologyPlan?: ClusterTopologyPlan;
  config?: Partial<StorageDeepEngineeringConfig>;
}): StorageDeepEngineeringResult {
  const cfg: StorageDeepEngineeringConfig = {
    ...createDefaultStorageDeepConfig(),
    ...(params.config || {}),
  };
  const profile = PARALLEL_FILESYSTEM_CATALOG[cfg.filesystemId] ?? PARALLEL_FILESYSTEM_CATALOG.weka_neuralmesh;
  const csIn = params.computeDesign ?? createDefaultComputeStorageInput(params.strategyPhysics);
  const cs = evaluateComputeStorageDesign(params.strategyPhysics, csIn, params.intakeLedger);

  const totalGpus = Math.max(
    64,
    params.topologyPlan?.totalGpus ??
      (cs.totalComputeRacks * (params.intakeLedger?.gpusPerRack ?? 80))
  );
  const podOrCellCount = Math.max(1, params.topologyPlan?.units.length ?? Math.ceil(cs.totalComputeRacks / 8));

  const protMap: Record<StorageProtectionSchemeId, { eff: number; label: string }> = {
    ec_8_2: { eff: 0.8, label: 'Erasure Coding 8+2 (80% Efficiency · Dual-Fault Tolerant)' },
    ec_16_2: { eff: 0.889, label: 'Erasure Coding 16+2 (88.9% Efficiency · Large-Cluster Opt)' },
    raid6_8_2: { eff: 0.8, label: 'Hardware RAID-6 8+2 (80% Efficiency)' },
    mirror_2x: { eff: 0.5, label: '2× Synchronous Mirroring (50% Efficiency · Lowest Latency)' },
  };
  const prot = protMap[cfg.protectionScheme] ?? protMap.ec_8_2;

  // Auto-size Hot NVMe tier (~3.2 TB usable per GPU min 1.0 PB) & Warm Object Lake (~3.5x hot tier)
  const autoHotPb = Math.max(1.0, Number(((totalGpus * 3.2) / 1000).toFixed(2)));
  const hotTierUsablePb =
    cfg.hotTierUsablePbOverride > 0 ? Number(cfg.hotTierUsablePbOverride.toFixed(2)) : autoHotPb;
  const autoWarmPb = Math.max(2.0, Number((hotTierUsablePb * 3.2).toFixed(2)));
  const warmLakeUsablePb =
    cfg.warmLakeUsablePbOverride > 0 ? Number(cfg.warmLakeUsablePbOverride.toFixed(2)) : autoWarmPb;

  const hotTierRawPb = Number((hotTierUsablePb / prot.eff).toFixed(2));
  const warmLakeRawPb = Number((warmLakeUsablePb / 0.84).toFixed(2));
  const totalUsablePb = Number((hotTierUsablePb + warmLakeUsablePb).toFixed(2));
  const totalRawPb = Number((hotTierRawPb + warmLakeRawPb).toFixed(2));

  // Checkpoint Burst Sizing: active optimizer + weights state (~16 GB per GPU in FP16/BF16+Adam state)
  const estimatedCheckpointSizeTb = Number(((totalGpus * 16) / 1000).toFixed(1));
  const requiredCheckpointWriteGbPerSec = Math.max(
    120,
    Math.round((estimatedCheckpointSizeTb * 1000) / Math.max(30, cfg.targetCheckpointWriteSec))
  );

  // Size Hot NVMe Nodes by MAX(Capacity Need, Bandwidth Need, Pod Striping Minimum)
  const effectiveNodeWrite =
    profile.nodeWriteGbPerSec * (cfg.gpudirectRdmaEnabled && profile.supportsGpudirect ? 1.0 : 0.78);
  const effectiveNodeRead =
    profile.nodeReadGbPerSec * (cfg.gpudirectRdmaEnabled && profile.supportsGpudirect ? 1.0 : 0.82);

  const nodesForCap = Math.max(4, Math.ceil((hotTierUsablePb * 1000) / profile.nodeUsableTbBase));
  const nodesForBw = Math.max(4, Math.ceil(requiredCheckpointWriteGbPerSec / Math.max(10, effectiveNodeWrite)));
  let hotNvmeNodeCount = Math.max(nodesForCap, nodesForBw);
  if (cfg.perPodStripingAligned && podOrCellCount >= 2) {
    // Round up to clean multiple of Pod/Cell count for symmetric local RDMA striping!
    hotNvmeNodeCount = Math.ceil(hotNvmeNodeCount / podOrCellCount) * podOrCellCount;
  }

  const warmObjectNodeCount = Math.max(4, Math.ceil((warmLakeUsablePb * 1000) / 520));
  const totalStorageNodeCount = hotNvmeNodeCount + warmObjectNodeCount;

  const deliveredHotReadGbPerSec = Math.round(hotNvmeNodeCount * effectiveNodeRead);
  const deliveredHotWriteGbPerSec = Math.round(hotNvmeNodeCount * effectiveNodeWrite);
  const actualCheckpointWriteSec = Math.max(
    12,
    Math.round((estimatedCheckpointSizeTb * 1000) / Math.max(1, deliveredHotWriteGbPerSec))
  );
  const checkpointOverheadPct = Number(
    ((actualCheckpointWriteSec / (cfg.checkpointIntervalMin * 60)) * 100).toFixed(2)
  );
  const bandwidthPerGpuGbPerSec = Number((deliveredHotReadGbPerSec / Math.max(1, totalGpus)).toFixed(2));

  const hotStorageRackCount = Math.max(1, Math.ceil(hotNvmeNodeCount / profile.nodesPer42uRack));
  const warmStorageRackCount = Math.max(1, Math.ceil(warmObjectNodeCount / 14));
  const totalStorageRackCount = hotStorageRackCount + warmStorageRackCount;
  const totalStorageItKw = Math.round(
    hotNvmeNodeCount * profile.nodePowerKw + warmObjectNodeCount * 1.15
  );
  const totalStorageRdmaPorts = hotNvmeNodeCount * profile.rdmaPortsPerNode + warmObjectNodeCount * 2;

  const perPodStripingSummary = cfg.perPodStripingAligned
    ? `Aligned Symmetric Striping: ${Math.round(hotNvmeNodeCount / podOrCellCount)} Hot NVMe Node(s) dedicated per Pod/Cell (${podOrCellCount} Units) on Plane 2 Storage RDMA (${profile.rdmaPortSpeedGbps}G)`
    : `Centralized Shared Pool: ${hotNvmeNodeCount} Hot NVMe Nodes aggregated onto central Plane 2 Storage RDMA Spine`;

  const licensedHotTb = Math.round(hotTierUsablePb * 1000);
  const licensedWarmTb = Math.round(warmLakeUsablePb * 1000);
  const licenseSummary =
    cfg.filesystemId === 'ceph_minio_object'
      ? `${totalStorageNodeCount}× Node Enterprise Support (${cfg.softwareLicenseTermYears}-Yr Term · Zero Per-TB License Lock-In)`
      : `${licensedHotTb.toLocaleString()} TB Hot + ${licensedWarmTb.toLocaleString()} TB Warm ${profile.licenseUnitLabel} (${cfg.softwareLicenseTermYears}-Yr Term)`;

  // Proactive Cross-Domain Storage Inconsistency Checks
  const inconsistencies: StorageInconsistencyItem[] = [];
  if (cfg.gpudirectRdmaEnabled && !profile.supportsGpudirect) {
    inconsistencies.push({
      id: 'sto-inc-gds-unsupported',
      severity: 'advisory',
      title: `${profile.shortLabel} Does Not Natively Support GPUDirect Storage (GDS)`,
      detail:
        'Host CPU bounce-buffers add ~20% write latency and consume PCIe/CPU cycles during large checkpoint bursts compared to WEKA, VAST, DDN Lustre, or IBM GPFS.',
      questionForUser:
        'Keep Open-Source Ceph/MinIO for zero software licensing cost, or switch Hot Tier to WEKA / DDN Lustre / VAST for native GPUDirect RDMA?',
    });
  }
  if (checkpointOverheadPct > 6.0) {
    inconsistencies.push({
      id: 'sto-inc-ckpt-overhead',
      severity: 'critical',
      title: `Checkpoint Stall Overhead (${checkpointOverheadPct}%) Exceeds 6% AI Training Efficiency Ceiling`,
      detail: `Writing ${estimatedCheckpointSizeTb} TB every ${cfg.checkpointIntervalMin} min takes ${actualCheckpointWriteSec}s on ${hotNvmeNodeCount} nodes, idling ${totalGpus.toLocaleString()} GPUs.`,
      questionForUser:
        'Should Meera extend checkpoint interval to 60 min, enable asynchronous in-memory double-buffering, or add NVMe burst nodes?',
    });
  }
  if (!cfg.perPodStripingAligned && podOrCellCount >= 3) {
    inconsistencies.push({
      id: 'sto-inc-pod-striping',
      severity: 'advisory',
      title: 'Storage Pool Not Striped Across Compute Pods/Cells',
      detail: `Centralizing all ${hotNvmeNodeCount} NVMe nodes forces cross-Pod traffic across Plane 2 Storage Spines during simultaneous checkpointing.`,
      questionForUser:
        'Enable Per-Pod Symmetric Storage Striping so Meera & Vikram localize RDMA checkpoint bursts inside each Pod/Cell?',
    });
  }

  return {
    config: cfg,
    profile,
    totalGpus,
    podOrCellCount,
    protectionEfficiencyPct: Number((prot.eff * 100).toFixed(1)),
    protectionLabel: prot.label,
    hotTierUsablePb,
    hotTierRawPb,
    warmLakeUsablePb,
    warmLakeRawPb,
    totalUsablePb,
    totalRawPb,
    estimatedCheckpointSizeTb,
    requiredCheckpointWriteGbPerSec,
    deliveredHotReadGbPerSec,
    deliveredHotWriteGbPerSec,
    actualCheckpointWriteSec,
    checkpointOverheadPct,
    bandwidthPerGpuGbPerSec,
    hotNvmeNodeCount,
    warmObjectNodeCount,
    totalStorageNodeCount,
    hotStorageRackCount,
    warmStorageRackCount,
    totalStorageRackCount,
    totalStorageItKw,
    totalStorageRdmaPorts,
    rdmaPortSpeedGbps: profile.rdmaPortSpeedGbps,
    perPodStripingSummary,
    licensedHotTb,
    licensedWarmTb,
    licenseTermYears: cfg.softwareLicenseTermYears,
    licenseSummary,
    inconsistencies,
    headlineSummary: `${profile.shortLabel} · ${hotTierUsablePb} PB Hot (${hotTierRawPb} PB Raw) + ${warmLakeUsablePb} PB Lake · ${deliveredHotReadGbPerSec.toLocaleString()} GB/s Read / ${deliveredHotWriteGbPerSec.toLocaleString()} GB/s Write (${actualCheckpointWriteSec}s Ckpt) · ${totalStorageRackCount} Racks (${totalStorageItKw} kW) · ${totalStorageRdmaPorts}× ${profile.rdmaPortSpeedGbps}G RDMA`,
  };
}

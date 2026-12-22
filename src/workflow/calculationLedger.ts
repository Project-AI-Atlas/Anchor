export type IntakeFieldProvenance = 'missing' | 'user_locked' | 'assumed_by_request';

export type PueInputMode = 'pue_ratio' | 'deduct_pct' | 'deduct_mw';

export type PursuitSizingRegime = 'ai_factory' | 'sovereign_dc' | 'edge_fleet';

export interface WorkloadBucketItem {
  id: string;
  label: string;
  sharePct: number;
  provenance: 'user_locked' | 'assumed_by_request';
}

export interface AcceleratorRackPreset {
  id: string;
  label: string;
  acceleratorName: string;
  rackFormFactor: string;
  defaultGpusPerRack: number;
  defaultKwPerRack: number;
  coolingClass: 'W40 Warm-Water DLC' | 'W30 Direct Liquid' | 'RDHX Hybrid' | 'Air-Cooled';
  weightKgPerRack: number;
}

export const ACCELERATOR_RACK_PRESETS: AcceleratorRackPreset[] = [
  {
    id: 'vr_nvl4_265kw',
    label: 'VR NVL4 Rack (265 kW Max · Customizable 100–144 GPUs/rack)',
    acceleratorName: 'Vera Rubin NVL4',
    rackFormFactor: '42U Liquid-Cooled Rack (265 kW Envelope)',
    defaultGpusPerRack: 100,
    defaultKwPerRack: 265,
    coolingClass: 'W40 Warm-Water DLC',
    weightKgPerRack: 2150,
  },
  {
    id: 'vr_nvl72_135kw',
    label: 'VR / GB300 NVL72 Liquid Rack (72 GPUs/rack · 135 kW)',
    acceleratorName: 'NVL72 (GB300 / Vera Rubin)',
    rackFormFactor: '42U NVL72 Coherent Liquid Rack',
    defaultGpusPerRack: 72,
    defaultKwPerRack: 135,
    coolingClass: 'W30 Direct Liquid',
    weightKgPerRack: 1480,
  },
  {
    id: 'amd_mi455x_helios',
    label: 'AMD MI455X / Helios Liquid Rack (64 GPUs/rack · 190 kW)',
    acceleratorName: 'AMD Instinct MI455X (Helios)',
    rackFormFactor: '42U Helios Direct-Liquid Rack',
    defaultGpusPerRack: 64,
    defaultKwPerRack: 190,
    coolingClass: 'W40 Warm-Water DLC',
    weightKgPerRack: 1850,
  },
  {
    id: 'amd_mi430x_modular',
    label: 'AMD MI430X Modular RDHX Rack (32 GPUs/rack · 65 kW)',
    acceleratorName: 'AMD Instinct MI430X',
    rackFormFactor: '42U RDHX Hybrid (4× 8-GPU Nodes)',
    defaultGpusPerRack: 32,
    defaultKwPerRack: 65,
    coolingClass: 'RDHX Hybrid',
    weightKgPerRack: 1120,
  },
  {
    id: 'hgx_8gpu_65kw',
    label: 'HGX 8-GPU Modular Rack (H200/B200 · 32 GPUs/rack · 65 kW)',
    acceleratorName: 'NVIDIA HGX B200 / H200',
    rackFormFactor: '42U RDHX Modular (4× 8-GPU Nodes)',
    defaultGpusPerRack: 32,
    defaultKwPerRack: 65,
    coolingClass: 'RDHX Hybrid',
    weightKgPerRack: 1100,
  },
  {
    id: 'pcie_gddr7_34kw',
    label: 'PCIe GDDR7 Inference Rack (48 GPUs/rack · 34 kW)',
    acceleratorName: 'RTX PRO 6000 Blackwell 96 GB PCIe',
    rackFormFactor: '42U Air-Cooled (6× 8-GPU 4U Servers)',
    defaultGpusPerRack: 48,
    defaultKwPerRack: 34,
    coolingClass: 'Air-Cooled',
    weightKgPerRack: 890,
  },
  {
    id: 'custom_form_factor',
    label: 'Custom Accelerator & Rack Form Factor (Enter Exact GPUs & kW/Rack)',
    acceleratorName: 'Custom Accelerator',
    rackFormFactor: 'Custom Rack Form Factor',
    defaultGpusPerRack: 64,
    defaultKwPerRack: 120,
    coolingClass: 'W30 Direct Liquid',
    weightKgPerRack: 1400,
  },
];

export type IntakeFieldKey =
  | 'clientName'
  | 'locationCity'
  | 'contractHorizonYears'
  | 'totalFacilityMw'
  | 'pue'
  | 'slaAllowancePct'
  | 'nonComputeOverheadPct'
  | 'workloadBuckets'
  | 'acceleratorAndRack';

export interface AiFactoryIntakeLedger {
  regime: PursuitSizingRegime;
  /** User must finish inputs or explicitly trigger calculation — zero premature auto-math! */
  userConfirmedCalculation: boolean;
  clientName: string | null;
  locationCity: string | null;
  contractHorizonYears: number | null;
  /** Total Facility Power Budget in MW (e.g. 1.5, 2.0, 10.0) */
  totalFacilityMw: number | null;
  pueMode: PueInputMode;
  /** For pue_ratio: e.g. 1.20; for deduct_pct: e.g. 16.7; for deduct_mw: e.g. 0.25 */
  pueValue: number | null;
  /** Percentage removed for SLA / redundancy / maintenance headroom (e.g. 10) */
  slaAllowancePct: number | null;
  /** Optional explicit % removed for storage/network/control overhead (0 unless user specifies!) */
  nonComputeOverheadPct: number | null;
  /** User-defined workload allocation buckets (Use Cases, MaaS, GPUaaS, Agentic, etc.) */
  workloadBuckets: WorkloadBucketItem[];
  acceleratorPresetId: string | null;
  acceleratorLabel: string | null;
  rackFormFactorLabel: string | null;
  gpusPerRack: number | null;
  kwPerRack: number | null;
  /** Optional per-GPU wattage if user gives kW/GPU instead of kW/rack */
  kwPerGpu: number | null;
  coolingClass: AcceleratorRackPreset['coolingClass'] | null;
  weightKgPerRack: number | null;
  fieldProvenance: Record<IntakeFieldKey, IntakeFieldProvenance>;
  lastUpdatedAt: string;
}

export interface IntakeChecklistItem {
  blockId:
    | 'client_location'
    | 'total_mw'
    | 'pue'
    | 'sla_allowance'
    | 'workload_buckets'
    | 'accelerator_rack';
  label: string;
  status: 'locked' | 'assumed' | 'missing' | 'partial';
  displayValue: string;
  missingPrompt: string;
}

export interface CalculationStepRow {
  stepNumber: number;
  title: string;
  formulaDisplay: string;
  resultDisplay: string;
  provenance: 'USER_LOCKED' | 'CONTAINS_ASSUMPTION';
  note: string;
}

export interface BucketAllocationRow {
  id: string;
  label: string;
  sharePct: number;
  allocatedKw: number;
  allocatedMw: number;
  allocatedRacksExact: number;
  allocatedGpus: number;
  provenance: 'user_locked' | 'assumed_by_request';
}

export interface CalculationLedgerEvaluation {
  gateStatus: 'awaiting_inputs' | 'ready_to_calculate' | 'calculated';
  checklist: IntakeChecklistItem[];
  missingBlocks: IntakeChecklistItem[];
  allRequiredPresent: boolean;
  bucketsTotalPct: number;
  bucketsBalanced: boolean;
  /** Calculated numeric outputs (null until calculation gate is satisfied or confirmed!) */
  computed: {
    totalFacilityKw: number;
    pueDeductionKw: number;
    effectivePueRatio: number;
    grossItKw: number;
    grossItMw: number;
    slaDeductionKw: number;
    netUsableItKw: number;
    netUsableItMw: number;
    nonComputeOverheadKw: number;
    netComputeKw: number;
    exactContinuousRacks: number;
    wholeRacks: number;
    totalGpus: number;
    actualComputeKwConsumed: number;
    unallocatedComputeHeadroomKw: number;
    actualFacilityMwConsumed: number;
    gpusPerRack: number;
    kwPerRack: number;
    coolingClass: AcceleratorRackPreset['coolingClass'];
    weightKgPerRack: number;
    steps: CalculationStepRow[];
    bucketRows: BucketAllocationRow[];
  } | null;
  missingSummaryPrompt: string;
}

export function createEmptyIntakeLedger(
  clientName?: string | null,
  regime: PursuitSizingRegime = 'ai_factory'
): AiFactoryIntakeLedger {
  const cleanClient =
    clientName &&
    clientName.trim() &&
    clientName.trim() !== 'Untitled Pursuit' &&
    clientName.trim() !== 'New Customer Pursuit'
      ? clientName.trim()
      : null;

  return {
    regime,
    userConfirmedCalculation: false,
    clientName: cleanClient,
    locationCity: null,
    contractHorizonYears: null,
    totalFacilityMw: null,
    pueMode: 'pue_ratio',
    pueValue: null,
    slaAllowancePct: null,
    nonComputeOverheadPct: null,
    workloadBuckets: [],
    acceleratorPresetId: null,
    acceleratorLabel: null,
    rackFormFactorLabel: null,
    gpusPerRack: null,
    kwPerRack: null,
    kwPerGpu: null,
    coolingClass: null,
    weightKgPerRack: null,
    fieldProvenance: {
      clientName: cleanClient ? 'user_locked' : 'missing',
      locationCity: 'missing',
      contractHorizonYears: 'missing',
      totalFacilityMw: 'missing',
      pue: 'missing',
      slaAllowancePct: 'missing',
      nonComputeOverheadPct: 'missing',
      workloadBuckets: 'missing',
      acceleratorAndRack: 'missing',
    },
    lastUpdatedAt: new Date().toISOString(),
  };
}

export interface IntakeLedgerPatch {
  regime?: PursuitSizingRegime;
  userConfirmedCalculation?: boolean;
  clientName?: string | null;
  locationCity?: string | null;
  contractHorizonYears?: number | null;
  totalFacilityMw?: number | null;
  pueMode?: PueInputMode;
  pueValue?: number | null;
  slaAllowancePct?: number | null;
  nonComputeOverheadPct?: number | null;
  /** Replaces or merges workload buckets without ever rescaling user percentages silently */
  workloadBuckets?: Array<{ label: string; sharePct: number }>;
  /** Adds or updates a single named workload bucket while keeping all other buckets untouched */
  upsertBucket?: { label: string; sharePct: number };
  removeBucketLabel?: string;
  acceleratorPresetId?: string;
  acceleratorLabel?: string;
  rackFormFactorLabel?: string;
  gpusPerRack?: number | null;
  kwPerRack?: number | null;
  kwPerGpu?: number | null;
  coolingClass?: AcceleratorRackPreset['coolingClass'];
  weightKgPerRack?: number;
}

export function findAcceleratorPresetByText(query: string): AcceleratorRackPreset | null {
  const low = (query || '').toLowerCase();
  if (!low) return null;
  if (low.includes('nvl4') || low.includes('vr_nvl4') || low.includes('265')) {
    return ACCELERATOR_RACK_PRESETS[0];
  }
  if (low.includes('nvl72') || low.includes('gb200') || low.includes('gb300') || low.includes('135')) {
    return ACCELERATOR_RACK_PRESETS[1];
  }
  if (low.includes('mi455') || low.includes('helios')) {
    return ACCELERATOR_RACK_PRESETS[2];
  }
  if (low.includes('mi430')) {
    return ACCELERATOR_RACK_PRESETS[3];
  }
  if (low.includes('hgx') || low.includes('h200') || low.includes('b200') || low.includes('rdhx')) {
    return ACCELERATOR_RACK_PRESETS[4];
  }
  if (low.includes('rtx') || low.includes('gddr7') || low.includes('pcie') || low.includes('6000')) {
    return ACCELERATOR_RACK_PRESETS[5];
  }
  return null;
}

/**
 * Monotonic Merge into Canonical Intake Ledger:
 * ONLY updates fields explicitly present in `patch`. NEVER erases earlier user-locked inputs
 * and NEVER silently rescales workload bucket percentages!
 */
export function mergeIntakeLedgerPatch(
  current: AiFactoryIntakeLedger,
  patch: IntakeLedgerPatch,
  provenance: 'user_locked' | 'assumed_by_request' = 'user_locked'
): AiFactoryIntakeLedger {
  const next: AiFactoryIntakeLedger = {
    ...current,
    workloadBuckets: current.workloadBuckets.map((b) => ({ ...b })),
    fieldProvenance: { ...current.fieldProvenance },
    lastUpdatedAt: new Date().toISOString(),
  };

  if (patch.regime) next.regime = patch.regime;
  if (patch.userConfirmedCalculation !== undefined) {
    next.userConfirmedCalculation = patch.userConfirmedCalculation;
  }

  if (patch.clientName !== undefined) {
    const c = (patch.clientName || '').trim();
    next.clientName = c || null;
    next.fieldProvenance.clientName = c ? provenance : 'missing';
  }
  if (patch.locationCity !== undefined) {
    const loc = (patch.locationCity || '').trim();
    next.locationCity = loc || null;
    next.fieldProvenance.locationCity = loc ? provenance : 'missing';
  }
  if (patch.contractHorizonYears !== undefined) {
    if (patch.contractHorizonYears !== null && Number.isFinite(patch.contractHorizonYears) && patch.contractHorizonYears > 0) {
      next.contractHorizonYears = Math.round(patch.contractHorizonYears);
      next.fieldProvenance.contractHorizonYears = provenance;
    } else {
      next.contractHorizonYears = null;
      next.fieldProvenance.contractHorizonYears = 'missing';
    }
  }
  if (patch.totalFacilityMw !== undefined) {
    if (patch.totalFacilityMw !== null && Number.isFinite(patch.totalFacilityMw) && patch.totalFacilityMw > 0) {
      next.totalFacilityMw = Number(patch.totalFacilityMw.toFixed(4));
      next.fieldProvenance.totalFacilityMw = provenance;
    } else {
      next.totalFacilityMw = null;
      next.fieldProvenance.totalFacilityMw = 'missing';
    }
  }
  if (patch.pueMode) {
    next.pueMode = patch.pueMode;
  }
  if (patch.pueValue !== undefined) {
    if (patch.pueValue !== null && Number.isFinite(patch.pueValue) && patch.pueValue > 0) {
      next.pueValue = Number(patch.pueValue.toFixed(4));
      next.fieldProvenance.pue = provenance;
    } else {
      next.pueValue = null;
      next.fieldProvenance.pue = 'missing';
    }
  }
  if (patch.slaAllowancePct !== undefined) {
    if (patch.slaAllowancePct !== null && Number.isFinite(patch.slaAllowancePct) && patch.slaAllowancePct >= 0 && patch.slaAllowancePct < 90) {
      next.slaAllowancePct = Number(patch.slaAllowancePct.toFixed(2));
      next.fieldProvenance.slaAllowancePct = provenance;
    } else {
      next.slaAllowancePct = null;
      next.fieldProvenance.slaAllowancePct = 'missing';
    }
  }
  if (patch.nonComputeOverheadPct !== undefined) {
    if (patch.nonComputeOverheadPct !== null && Number.isFinite(patch.nonComputeOverheadPct) && patch.nonComputeOverheadPct >= 0 && patch.nonComputeOverheadPct < 80) {
      next.nonComputeOverheadPct = Number(patch.nonComputeOverheadPct.toFixed(2));
      next.fieldProvenance.nonComputeOverheadPct = provenance;
    } else {
      next.nonComputeOverheadPct = null;
      next.fieldProvenance.nonComputeOverheadPct = 'missing';
    }
  }

  if (Array.isArray(patch.workloadBuckets)) {
    next.workloadBuckets = patch.workloadBuckets
      .filter((b) => b.label.trim().length > 0 && Number.isFinite(b.sharePct) && b.sharePct >= 0)
      .map((b, idx) => ({
        id: `bkt-${idx}-${b.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        label: b.label.trim(),
        sharePct: Number(b.sharePct.toFixed(1)),
        provenance,
      }));
    next.fieldProvenance.workloadBuckets =
      next.workloadBuckets.length > 0 ? provenance : 'missing';
  }

  if (patch.upsertBucket && patch.upsertBucket.label.trim()) {
    const cleanLabel = patch.upsertBucket.label.trim();
    const lowTarget = cleanLabel.toLowerCase();
    const idx = next.workloadBuckets.findIndex((b) => b.label.toLowerCase() === lowTarget);
    if (idx >= 0) {
      next.workloadBuckets[idx] = {
        ...next.workloadBuckets[idx],
        label: cleanLabel,
        sharePct: Number(patch.upsertBucket.sharePct.toFixed(1)),
        provenance,
      };
    } else {
      next.workloadBuckets.push({
        id: `bkt-${Date.now().toString(36)}-${next.workloadBuckets.length}`,
        label: cleanLabel,
        sharePct: Number(patch.upsertBucket.sharePct.toFixed(1)),
        provenance,
      });
    }
    next.fieldProvenance.workloadBuckets = provenance;
  }

  if (patch.removeBucketLabel) {
    const lowRem = patch.removeBucketLabel.trim().toLowerCase();
    next.workloadBuckets = next.workloadBuckets.filter((b) => b.label.toLowerCase() !== lowRem);
    if (next.workloadBuckets.length === 0) {
      next.fieldProvenance.workloadBuckets = 'missing';
    }
  }

  // Accelerator & Rack Form Factor resolution
  if (patch.acceleratorPresetId) {
    const preset = ACCELERATOR_RACK_PRESETS.find((p) => p.id === patch.acceleratorPresetId);
    if (preset) {
      next.acceleratorPresetId = preset.id;
      next.acceleratorLabel = patch.acceleratorLabel?.trim() || preset.acceleratorName;
      next.rackFormFactorLabel = patch.rackFormFactorLabel?.trim() || preset.rackFormFactor;
      if (patch.gpusPerRack === undefined && next.gpusPerRack === null) {
        next.gpusPerRack = preset.defaultGpusPerRack;
      } else if (patch.gpusPerRack === undefined && patch.acceleratorPresetId !== current.acceleratorPresetId) {
        next.gpusPerRack = preset.defaultGpusPerRack;
      }
      if (patch.kwPerRack === undefined && (next.kwPerRack === null || patch.acceleratorPresetId !== current.acceleratorPresetId)) {
        next.kwPerRack = preset.defaultKwPerRack;
      }
      next.coolingClass = patch.coolingClass || preset.coolingClass;
      next.weightKgPerRack = patch.weightKgPerRack ?? preset.weightKgPerRack;
      next.fieldProvenance.acceleratorAndRack = provenance;
    }
  }

  if (patch.acceleratorLabel !== undefined && patch.acceleratorLabel.trim()) {
    next.acceleratorLabel = patch.acceleratorLabel.trim();
    const inferred = !next.acceleratorPresetId
      ? findAcceleratorPresetByText(patch.acceleratorLabel)
      : null;
    if (inferred) {
      next.acceleratorPresetId = inferred.id;
      if (!next.rackFormFactorLabel) next.rackFormFactorLabel = inferred.rackFormFactor;
      if (!next.coolingClass) next.coolingClass = inferred.coolingClass;
      if (!next.weightKgPerRack) next.weightKgPerRack = inferred.weightKgPerRack;
      // Only fill default GPUs/kW if user did NOT explicitly pass custom numbers AND none are locked yet
      if (patch.gpusPerRack === undefined && next.gpusPerRack === null) {
        next.gpusPerRack = inferred.defaultGpusPerRack;
      }
      if (patch.kwPerRack === undefined && patch.kwPerGpu === undefined && next.kwPerRack === null) {
        next.kwPerRack = inferred.defaultKwPerRack;
      }
    }
    next.fieldProvenance.acceleratorAndRack = provenance;
  }

  if (patch.rackFormFactorLabel !== undefined && patch.rackFormFactorLabel.trim()) {
    next.rackFormFactorLabel = patch.rackFormFactorLabel.trim();
    next.fieldProvenance.acceleratorAndRack = provenance;
  }

  if (patch.gpusPerRack !== undefined) {
    if (patch.gpusPerRack !== null && Number.isFinite(patch.gpusPerRack) && patch.gpusPerRack > 0) {
      next.gpusPerRack = Math.round(patch.gpusPerRack);
      next.fieldProvenance.acceleratorAndRack = provenance;
      if (next.kwPerGpu !== null && patch.kwPerRack === undefined) {
        next.kwPerRack = Number((next.gpusPerRack * next.kwPerGpu).toFixed(2));
      }
    } else {
      next.gpusPerRack = null;
      next.fieldProvenance.acceleratorAndRack = 'missing';
    }
  }

  if (patch.kwPerGpu !== undefined) {
    if (patch.kwPerGpu !== null && Number.isFinite(patch.kwPerGpu) && patch.kwPerGpu > 0) {
      next.kwPerGpu = Number(patch.kwPerGpu.toFixed(3));
      if (next.gpusPerRack !== null && patch.kwPerRack === undefined) {
        next.kwPerRack = Number((next.gpusPerRack * next.kwPerGpu).toFixed(2));
      }
      next.fieldProvenance.acceleratorAndRack = provenance;
    } else {
      next.kwPerGpu = null;
    }
  }

  if (patch.kwPerRack !== undefined) {
    if (patch.kwPerRack !== null && Number.isFinite(patch.kwPerRack) && patch.kwPerRack > 0) {
      next.kwPerRack = Number(patch.kwPerRack.toFixed(2));
      if (next.gpusPerRack !== null && next.gpusPerRack > 0) {
        next.kwPerGpu = Number((next.kwPerRack / next.gpusPerRack).toFixed(3));
      }
      next.fieldProvenance.acceleratorAndRack = provenance;
    } else {
      next.kwPerRack = null;
      next.fieldProvenance.acceleratorAndRack = 'missing';
    }
  }

  if (patch.coolingClass) next.coolingClass = patch.coolingClass;
  if (patch.weightKgPerRack !== undefined && patch.weightKgPerRack > 0) {
    next.weightKgPerRack = Math.round(patch.weightKgPerRack);
  }

  return next;
}

/**
 * Opt-In Only: Fills ONLY currently missing building blocks with transparent assumed values
 * when the user explicitly says "estimate the missing inputs and show me how".
 */
export function applyExplicitAssumptionsForMissing(
  current: AiFactoryIntakeLedger
): AiFactoryIntakeLedger {
  const patch: IntakeLedgerPatch = { userConfirmedCalculation: true };
  if (!current.locationCity) patch.locationCity = 'Mumbai (Assumed)';
  if (!current.totalFacilityMw) patch.totalFacilityMw = 2.0;
  if (current.pueValue === null) {
    patch.pueMode = 'pue_ratio';
    patch.pueValue = 1.2;
  }
  if (current.slaAllowancePct === null) patch.slaAllowancePct = 10;
  if (current.workloadBuckets.length === 0) {
    patch.workloadBuckets = [
      { label: 'GPUaaS', sharePct: 40 },
      { label: 'MaaS', sharePct: 35 },
      { label: 'Use Cases / Agentic', sharePct: 25 },
    ];
  }
  if (current.gpusPerRack === null || current.kwPerRack === null) {
    patch.acceleratorPresetId = current.acceleratorPresetId || 'vr_nvl4_265kw';
  }
  if (current.contractHorizonYears === null) patch.contractHorizonYears = 5;

  return mergeIntakeLedgerPatch(current, patch, 'assumed_by_request');
}

/**
 * Core Gated, Zero-Assumption Step-by-Step Evaluation Engine.
 */
export function evaluateCalculationLedger(
  ledger: AiFactoryIntakeLedger
): CalculationLedgerEvaluation {
  const bucketsTotalPct = Number(
    ledger.workloadBuckets.reduce((sum, b) => sum + b.sharePct, 0).toFixed(1)
  );
  const bucketsBalanced =
    ledger.workloadBuckets.length > 0 && Math.abs(bucketsTotalPct - 100) <= 0.5;

  const puePresent = ledger.pueValue !== null && ledger.pueValue > 0;
  const pueDisplay = !puePresent
    ? 'Missing'
    : ledger.pueMode === 'pue_ratio'
      ? `PUE ${ledger.pueValue}`
      : ledger.pueMode === 'deduct_pct'
        ? `-${ledger.pueValue}% for PUE`
        : `-${ledger.pueValue} MW for PUE`;

  const accelComplete =
    ledger.gpusPerRack !== null &&
    ledger.gpusPerRack > 0 &&
    ledger.kwPerRack !== null &&
    ledger.kwPerRack > 0;

  const checklist: IntakeChecklistItem[] = [
    {
      blockId: 'client_location',
      label: '1. Client & Location',
      status:
        ledger.locationCity && ledger.clientName
          ? ledger.fieldProvenance.locationCity === 'assumed_by_request'
            ? 'assumed'
            : 'locked'
          : ledger.locationCity || ledger.clientName
            ? 'partial'
            : 'missing',
      displayValue:
        [ledger.clientName, ledger.locationCity].filter(Boolean).join(' · ') || 'Missing',
      missingPrompt: !ledger.locationCity
        ? 'Site location/city (needed for thermal & MDC ambient analysis)'
        : 'Client / deal name',
    },
    {
      blockId: 'total_mw',
      label: '2. Total Facility Power (MW)',
      status:
        ledger.totalFacilityMw !== null
          ? ledger.fieldProvenance.totalFacilityMw === 'assumed_by_request'
            ? 'assumed'
            : 'locked'
          : 'missing',
      displayValue:
        ledger.totalFacilityMw !== null
          ? `${ledger.totalFacilityMw} MW (${Math.round(ledger.totalFacilityMw * 1000).toLocaleString()} kW)`
          : 'Missing',
      missingPrompt: 'Total facility power budget in MW (e.g., 1.5 MW, 2 MW, 10 MW)',
    },
    {
      blockId: 'pue',
      label: '3. PUE Deduction',
      status: puePresent
        ? ledger.fieldProvenance.pue === 'assumed_by_request'
          ? 'assumed'
          : 'locked'
        : 'missing',
      displayValue: pueDisplay,
      missingPrompt: 'PUE ratio (e.g. 1.20) or MW / % to remove for cooling & facility PUE',
    },
    {
      blockId: 'sla_allowance',
      label: '4. SLA / Redundancy Allowance',
      status:
        ledger.slaAllowancePct !== null
          ? ledger.fieldProvenance.slaAllowancePct === 'assumed_by_request'
            ? 'assumed'
            : 'locked'
          : 'missing',
      displayValue:
        ledger.slaAllowancePct !== null ? `${ledger.slaAllowancePct}% removed for SLA` : 'Missing',
      missingPrompt: 'Percentage removed for SLA / maintenance headroom (e.g., 10% or 0%)',
    },
    {
      blockId: 'workload_buckets',
      label: '5. Workload Allocation Buckets',
      status: bucketsBalanced
        ? ledger.fieldProvenance.workloadBuckets === 'assumed_by_request'
          ? 'assumed'
          : 'locked'
        : ledger.workloadBuckets.length > 0
          ? 'partial'
          : 'missing',
      displayValue:
        ledger.workloadBuckets.length > 0
          ? `${ledger.workloadBuckets.map((b) => `${b.label} ${b.sharePct}%`).join(' · ')} (${bucketsTotalPct}%)`
          : 'Missing',
      missingPrompt:
        ledger.workloadBuckets.length > 0 && !bucketsBalanced
          ? `Workload buckets sum to ${bucketsTotalPct}% (${Number((100 - bucketsTotalPct).toFixed(1))}% remaining to reach 100%)`
          : 'Workload bucket split (e.g., Use Cases, MaaS, GPUaaS percentages)',
    },
    {
      blockId: 'accelerator_rack',
      label: '6. Accelerator & Rack Form Factor',
      status: accelComplete
        ? ledger.fieldProvenance.acceleratorAndRack === 'assumed_by_request'
          ? 'assumed'
          : 'locked'
        : ledger.acceleratorLabel
          ? 'partial'
          : 'missing',
      displayValue: accelComplete
        ? `${ledger.acceleratorLabel || 'Accelerator'} · ${ledger.gpusPerRack} GPUs/rack @ ${ledger.kwPerRack} kW/rack`
        : ledger.acceleratorLabel
          ? `${ledger.acceleratorLabel} (need GPUs/rack & kW/rack)`
          : 'Missing',
      missingPrompt: 'Accelerator SKU & rack form factor (GPUs per rack and kW per rack)',
    },
  ];

  const missingBlocks = checklist.filter(
    (c) => c.status === 'missing' || c.status === 'partial'
  );
  const allRequiredPresent = missingBlocks.length === 0;

  // Minimum math prerequisites if user explicitly forces calculation
  const canComputeCoreMath =
    ledger.totalFacilityMw !== null &&
    ledger.totalFacilityMw > 0 &&
    puePresent &&
    ledger.slaAllowancePct !== null &&
    accelComplete;

  const shouldShowComputed =
    canComputeCoreMath && (allRequiredPresent || ledger.userConfirmedCalculation);

  const missingSummaryPrompt =
    missingBlocks.length === 0
      ? 'All 6 building blocks are locked.'
      : `Still needed before running calculation: ${missingBlocks
          .map((m) => `${m.label} (${m.missingPrompt})`)
          .join('; ')}.`;

  if (!shouldShowComputed) {
    return {
      gateStatus: canComputeCoreMath && allRequiredPresent ? 'ready_to_calculate' : 'awaiting_inputs',
      checklist,
      missingBlocks,
      allRequiredPresent,
      bucketsTotalPct,
      bucketsBalanced,
      computed: null,
      missingSummaryPrompt,
    };
  }

  // =========================================================================
  // STRICT DETERMINISTIC STEP-BY-STEP CALCULATION (ZERO HIDDEN ASSUMPTIONS!)
  // =========================================================================
  const totalMw = ledger.totalFacilityMw!;
  const totalKw = Number((totalMw * 1000).toFixed(2));
  const pueVal = ledger.pueValue!;

  let grossItKw = totalKw;
  let pueDeductionKw = 0;
  let effectivePueRatio = 1.0;
  let pueFormula = '';

  if (ledger.pueMode === 'pue_ratio') {
    effectivePueRatio = Math.max(1.0, pueVal);
    grossItKw = Number((totalKw / effectivePueRatio).toFixed(2));
    pueDeductionKw = Number((totalKw - grossItKw).toFixed(2));
    pueFormula = `${totalKw.toLocaleString()} kW ÷ PUE ${effectivePueRatio} = ${grossItKw.toLocaleString()} kW (PUE overhead: ${pueDeductionKw.toLocaleString()} kW)`;
  } else if (ledger.pueMode === 'deduct_pct') {
    const pct = Math.max(0, Math.min(80, pueVal));
    pueDeductionKw = Number(((totalKw * pct) / 100).toFixed(2));
    grossItKw = Number((totalKw - pueDeductionKw).toFixed(2));
    effectivePueRatio = grossItKw > 0 ? Number((totalKw / grossItKw).toFixed(3)) : 1.0;
    pueFormula = `${totalKw.toLocaleString()} kW × (1 - ${pct}%) = ${grossItKw.toLocaleString()} kW (PUE removed: ${pueDeductionKw.toLocaleString()} kW, eq. PUE ${effectivePueRatio})`;
  } else {
    const mwDed = Math.max(0, Math.min(totalMw * 0.9, pueVal));
    pueDeductionKw = Number((mwDed * 1000).toFixed(2));
    grossItKw = Number((totalKw - pueDeductionKw).toFixed(2));
    effectivePueRatio = grossItKw > 0 ? Number((totalKw / grossItKw).toFixed(3)) : 1.0;
    pueFormula = `${totalKw.toLocaleString()} kW - ${pueDeductionKw.toLocaleString()} kW (${mwDed} MW PUE) = ${grossItKw.toLocaleString()} kW (eq. PUE ${effectivePueRatio})`;
  }

  const grossItMw = Number((grossItKw / 1000).toFixed(4));

  const slaPct = ledger.slaAllowancePct ?? 0;
  const slaDeductionKw = Number(((grossItKw * slaPct) / 100).toFixed(2));
  const netUsableItKw = Number((grossItKw - slaDeductionKw).toFixed(2));
  const netUsableItMw = Number((netUsableItKw / 1000).toFixed(4));

  // Non-compute overhead is strictly 0 unless user explicitly entered it!
  const ovhPct = ledger.nonComputeOverheadPct ?? 0;
  const nonComputeOverheadKw = Number(((netUsableItKw * ovhPct) / 100).toFixed(2));
  const netComputeKw = Number((netUsableItKw - nonComputeOverheadKw).toFixed(2));

  const gpusPerRack = ledger.gpusPerRack!;
  const kwPerRack = ledger.kwPerRack!;
  const exactContinuousRacks = Number((netComputeKw / kwPerRack).toFixed(3));
  const wholeRacks = Math.max(0, Math.floor(netComputeKw / kwPerRack));
  const totalGpus = wholeRacks * gpusPerRack;
  const actualComputeKwConsumed = Number((wholeRacks * kwPerRack).toFixed(2));
  const unallocatedComputeHeadroomKw = Number((netComputeKw - actualComputeKwConsumed).toFixed(2));
  const actualFacilityMwConsumed = Number(
    (((actualComputeKwConsumed + nonComputeOverheadKw + slaDeductionKw) * effectivePueRatio) / 1000).toFixed(3)
  );

  const steps: CalculationStepRow[] = [
    {
      stepNumber: 1,
      title: 'Total Facility Power Budget',
      formulaDisplay: `${totalMw} MW × 1,000 kW/MW`,
      resultDisplay: `${totalKw.toLocaleString()} kW (${totalMw} MW)`,
      provenance:
        ledger.fieldProvenance.totalFacilityMw === 'assumed_by_request'
          ? 'CONTAINS_ASSUMPTION'
          : 'USER_LOCKED',
      note: ledger.locationCity ? `Site: ${ledger.locationCity}` : 'Facility incoming power ceiling',
    },
    {
      stepNumber: 2,
      title: 'Deduct Cooling & Facility PUE → Gross IT Power',
      formulaDisplay: pueFormula,
      resultDisplay: `${grossItKw.toLocaleString()} kW (${grossItMw} MW)`,
      provenance:
        ledger.fieldProvenance.pue === 'assumed_by_request'
          ? 'CONTAINS_ASSUMPTION'
          : 'USER_LOCKED',
      note: `Removes ${pueDeductionKw.toLocaleString()} kW for facility MEP & cooling`,
    },
    {
      stepNumber: 3,
      title: 'Deduct SLA / Redundancy Allowance → Net Usable IT Power',
      formulaDisplay: `${grossItKw.toLocaleString()} kW × (1 - ${slaPct}%) = ${grossItKw.toLocaleString()} - ${slaDeductionKw.toLocaleString()} kW`,
      resultDisplay: `${netUsableItKw.toLocaleString()} kW (${netUsableItMw} MW)`,
      provenance:
        ledger.fieldProvenance.slaAllowancePct === 'assumed_by_request'
          ? 'CONTAINS_ASSUMPTION'
          : 'USER_LOCKED',
      note: `Reserves ${slaDeductionKw.toLocaleString()} kW (${slaPct}%) for SLA / maintenance headroom`,
    },
    {
      stepNumber: 4,
      title: 'Optional Network / Storage Power Carve-Out',
      formulaDisplay:
        ovhPct > 0
          ? `${netUsableItKw.toLocaleString()} kW × (1 - ${ovhPct}%)`
          : `0% carved out (no hidden deduction applied)`,
      resultDisplay: `${netComputeKw.toLocaleString()} kW available for Compute Racks`,
      provenance:
        ledger.fieldProvenance.nonComputeOverheadPct === 'assumed_by_request'
          ? 'CONTAINS_ASSUMPTION'
          : 'USER_LOCKED',
      note:
        ovhPct > 0
          ? `User-specified ${nonComputeOverheadKw.toLocaleString()} kW non-compute allowance`
          : 'Unallocated rack remainder below can absorb network/storage, or set an explicit % above',
    },
    {
      stepNumber: 5,
      title: `Rack & Accelerator Count (${ledger.acceleratorLabel || 'Selected SKU'})`,
      formulaDisplay: `${netComputeKw.toLocaleString()} kW ÷ ${kwPerRack} kW/rack = ${exactContinuousRacks} racks → ${wholeRacks} full racks × ${gpusPerRack} GPUs/rack`,
      resultDisplay: `${wholeRacks} Racks · ${totalGpus.toLocaleString()} GPUs (${actualComputeKwConsumed.toLocaleString()} kW)`,
      provenance:
        ledger.fieldProvenance.acceleratorAndRack === 'assumed_by_request'
          ? 'CONTAINS_ASSUMPTION'
          : 'USER_LOCKED',
      note: `Unallocated power headroom: ${unallocatedComputeHeadroomKw.toLocaleString()} kW (${ledger.rackFormFactorLabel || 'Rack Form Factor'})`,
    },
  ];

  const bucketRows: BucketAllocationRow[] = ledger.workloadBuckets.map((b) => {
    const share = b.sharePct / 100;
    const allocKw = Number((actualComputeKwConsumed * share).toFixed(1));
    return {
      id: b.id,
      label: b.label,
      sharePct: b.sharePct,
      allocatedKw: allocKw,
      allocatedMw: Number((allocKw / 1000).toFixed(3)),
      allocatedRacksExact: Number((wholeRacks * share).toFixed(2)),
      allocatedGpus: Math.round(totalGpus * share),
      provenance: b.provenance,
    };
  });

  if (bucketRows.length > 0) {
    steps.push({
      stepNumber: 6,
      title: `Workload Bucket Split (${bucketsTotalPct}% allocated)`,
      formulaDisplay: bucketRows
        .map((r) => `${r.label} ${r.sharePct}% → ${r.allocatedGpus.toLocaleString()} GPUs (${r.allocatedKw} kW)`)
        .join(' | '),
      resultDisplay: `${bucketRows.length} Bucket${bucketRows.length > 1 ? 's' : ''} Allocated`,
      provenance:
        ledger.fieldProvenance.workloadBuckets === 'assumed_by_request'
          ? 'CONTAINS_ASSUMPTION'
          : 'USER_LOCKED',
      note: bucketsBalanced
        ? 'All workload buckets sum cleanly to 100%'
        : `Note: buckets currently total ${bucketsTotalPct}% (unscaled)`,
    });
  }

  return {
    gateStatus: 'calculated',
    checklist,
    missingBlocks,
    allRequiredPresent,
    bucketsTotalPct,
    bucketsBalanced,
    computed: {
      totalFacilityKw: totalKw,
      pueDeductionKw,
      effectivePueRatio,
      grossItKw,
      grossItMw,
      slaDeductionKw,
      netUsableItKw,
      netUsableItMw,
      nonComputeOverheadKw,
      netComputeKw,
      exactContinuousRacks,
      wholeRacks,
      totalGpus,
      actualComputeKwConsumed,
      unallocatedComputeHeadroomKw,
      actualFacilityMwConsumed,
      gpusPerRack,
      kwPerRack,
      coolingClass: ledger.coolingClass || 'W40 Warm-Water DLC',
      weightKgPerRack: ledger.weightKgPerRack || 2150,
      steps,
      bucketRows,
    },
    missingSummaryPrompt,
  };
}

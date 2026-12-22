import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeRackArchitectureId,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import type {
  PursuitBranchPayload,
  SizingDirectionMode,
  SpatialTopologyType,
  WorkloadRegimeType,
} from './pursuitTypes';
import {
  evaluateStrategyWorkloadPhysics,
  type StrategyWorkloadInput,
} from './strategyWorkloadEngine';

/**
 * Normalizes common spoken English numbers ("ten megawatts", "five hundred users",
 * "fifty percent", "one point five ms") into digit strings for reliable extraction.
 */
export function normalizeSpokenNumbers(raw: string): string {
  let text = raw;
  const wordPairs: Array<[RegExp, string]> = [
    [/\bpoint\s+five\b/gi, '.5'],
    [/\bpoint\s+two\b/gi, '.2'],
    [/\bpoint\s+eight\b/gi, '.8'],
    [/\bpercent\b/gi, '%'],
    [/\bper\s+cent\b/gi, '%'],
    [/\bmegawatts?\b/gi, 'MW'],
    [/\bkilowatts?\b/gi, 'kW'],
    [/\bmilliseconds?\b/gi, 'ms'],
    [/\bterabytes?\b/gi, 'TB'],
    [/\bgigabits?\s+per\s+second\b/gi, 'Gbps'],
    [/\bfive\s+hundred\b/gi, '500'],
    [/\bone\s+thousand\b/gi, '1000'],
    [/\btwo\s+thousand\b/gi, '2000'],
    [/\bthree\s+hundred\b/gi, '300'],
    [/\bfour\s+hundred\b/gi, '400'],
    [/\bsix\s+hundred\b/gi, '600'],
    [/\bseven\s+hundred\b/gi, '700'],
    [/\beight\s+hundred\b/gi, '800'],
    [/\bnine\s+hundred\b/gi, '900'],
    [/\btwo\s+hundred\b/gi, '200'],
    [/\bone\s+hundred\b/gi, '100'],
    [/\beighty\b/gi, '80'],
    [/\bseventy\b/gi, '70'],
    [/\bsixty\b/gi, '60'],
    [/\bfifty\b/gi, '50'],
    [/\bforty\b/gi, '40'],
    [/\bthirty\b/gi, '30'],
    [/\btwenty\b/gi, '20'],
    [/\bfifteen\b/gi, '15'],
    [/\btwelve\b/gi, '12'],
    [/\bten\b/gi, '10'],
    [/\bseven\b/gi, '7'],
    [/\bfive\b/gi, '5'],
    [/\bfour\b/gi, '4'],
    [/\bthree\b/gi, '3'],
    [/\btwo\b/gi, '2'],
    [/\bone\b/gi, '1'],
  ];
  for (let i = 0; i < wordPairs.length; i++) {
    text = text.replace(wordPairs[i][0], wordPairs[i][1]);
  }
  return text.replace(/(\d)\s+\.(\d)/g, '$1.$2');
}

/**
 * Single Authoritative Canonical Telemetry Digest:
 * Gives the Voice Advisor ONE unified set of exact on-screen numbers — never conflicting
 * dual sets, and explicitly blocks quoting fake numbers on a brand-new blank deal.
 */
export function buildLiveTelemetryDigest(
  branch: PursuitBranchPayload,
  activeStageLabel = 'stage_1_reqs'
): string {
  if (branch.hasUserConfiguredPhysics === false) {
    return [
      `[AUTHORITATIVE SCREEN STATE — BLANK DEAL, NO SIZING INPUTS YET]`,
      `Deal: "${branch.strategy.clientName}" (${branch.pursuitVersionTag}, UI Stage: ${activeStageLabel}).`,
      `Requirements Captured: ${branch.requirements.length}.`,
      `IMPORTANT: No sizing inputs have been locked yet. Ask the user for client name, sizing path (Demand-Up sessions, Envelope-Down MW AI Factory, or Mobile Classical-ML pods), and horizon, then call set_deal_sizing_inputs BEFORE stating any GPU, rack, kW, or storage numbers.`,
    ].join(' ');
  }

  const csInput =
    branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
  const phys = evaluateStrategyWorkloadPhysics(branch.strategyPhysics);
  const cs = evaluateComputeStorageDesign(branch.strategyPhysics, csInput);

  const agentValues = Object.values(branch.agents);
  const publishedCount = agentValues.filter(
    (a) => (a.status === 'published' || a.status === 'finalized') && a.output !== null
  ).length;
  const outOfSyncIds = agentValues
    .filter(
      (a) =>
        a.status === 'out_of_sync' ||
        a.status === 'rework_requested' ||
        a.status === 'conflict'
    )
    .map((a) => a.memory.wbsCode);

  const ms = phys.normalizedModelSelector;
  const aas = phys.normalizedAasMix;

  const sizingDetail =
    phys.sizingDirection === 'fleet_unit_x_sites'
      ? `Fleet Pods: ${branch.strategyPhysics.edgeFleet.fleetContainerCount} rugged containers, <=${branch.strategyPhysics.edgeFleet.latencyCeilingMs}ms p99.9, ${branch.strategyPhysics.edgeFleet.sensorIngressGbpsPerPod} Gbps/pod, ${branch.strategyPhysics.edgeFleet.offlineRingBufferHours}h offline ring buffer`
      : phys.sizingDirection === 'top_down_envelope'
        ? `AI Factory Envelope: ${branch.strategyPhysics.targetItEnvelopeMw} MW IT | aaS Split: Bare-Metal ${aas.bareMetalGpuAasPct}%, Fine-Tuning ${aas.fineTuningAasPct}%, Serverless MaaS ${aas.serverlessMaasPct}%, Agentic ${aas.agenticRagAasPct}% | Model Selector: Fast ${ms.fastStructuredPct}%, Conv ${ms.conversationalRagPct}%, Audit ${ms.longContextAuditPct}%, Reasoning ${ms.deepReasoningAgenticPct}%`
        : `Mission Sovereign DC: ${branch.strategyPhysics.totalPeakConcurrentSessions} peak sessions | Model Selector: Fast ${ms.fastStructuredPct}%, Conv ${ms.conversationalRagPct}%, Audit ${ms.longContextAuditPct}%, Reasoning ${ms.deepReasoningAgenticPct}% | Coherent SMP: ${branch.strategyPhysics.requiresCoherentSmpMemory ? 'Yes (2x 64TB)' : 'No'}`;

  const canonicalGridMw = Number(((cs.totalCombinedItKw * (cs.isEdgeFleet ? 1.28 : 1.15)) / 1000).toFixed(2));
  const poolBreakdown = phys.pools
    .map((p) => `${p.poolLabel.split('·').pop()?.trim() || p.poolLabel}: ${p.unitCount} ${p.unitLabel}`)
    .join('; ');

  return [
    `[AUTHORITATIVE SCREEN STATE — QUOTE ONLY THESE EXACT CANONICAL NUMBERS]`,
    `Deal: "${branch.strategy.clientName}" (${branch.pursuitVersionTag}, Screen: ${activeStageLabel}, Stage: ${branch.stageStatus}).`,
    `Horizon: ${branch.strategyPhysics.contractHorizonYears} yrs | Reqs: ${branch.requirements.length} | Published Waves: ${publishedCount}/11${outOfSyncIds.length > 0 ? ` | Out-of-Sync: ${outOfSyncIds.join(', ')}` : ''}.`,
    `Locked Inputs: ${sizingDetail}.`,
    `Canonical Provisioned Build: ${cs.finalProvisionedAccelerators} accelerators (${cs.acceleratorsSavedByRuntime} saved via ${cs.effectiveThroughputMultiplier}x runtime ladder, ${cs.spareAcceleratorsAdded} hot-spare reserve) | ${cs.totalComputeRacks} compute racks + ${cs.totalStorageRacks} storage racks = ${cs.totalRacksCombined} total racks | Total IT Power: ${cs.totalCombinedItKw} kW (~${canonicalGridMw} MW est. grid) | Max Rack Weight: ${cs.maxRackPointLoadKg} kg | Throughput/SLA: ${phys.throughputValue} | Storage: ${phys.recommendedG35KvStorageTb} TB G3.5 KV + ${phys.recommendedG4CorpusStorageTb} TB G4 | Fabric Ports: ${cs.totalComputeNicPorts} compute NICs + ${cs.totalStorageRdmaPorts} storage RDMA.`,
    `Pool Split: ${poolBreakdown}.`,
  ].join(' ');
}

function asFiniteNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.trim().replace(/,/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function asBoolean(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === 'yes') return true;
    if (low === 'false' || low === 'no') return false;
  }
  return undefined;
}

export function parseStructuredStrategyToolArgs(
  args: Record<string, unknown>,
  current: PursuitBranchPayload
): {
  strategyMetaPatch: Partial<PursuitBranchPayload['strategy']>;
  physicsPatch: Partial<StrategyWorkloadInput>;
  clientNameUpdated?: string;
} {
  const strategyMetaPatch: Partial<PursuitBranchPayload['strategy']> = {};
  const physicsPatch: Partial<StrategyWorkloadInput> = {};
  let clientNameUpdated: string | undefined;

  if (typeof args.clientName === 'string' && args.clientName.trim()) {
    const clean = args.clientName.trim();
    strategyMetaPatch.clientName = clean;
    clientNameUpdated = clean;
  }
  if (typeof args.mandateTitle === 'string' && args.mandateTitle.trim()) {
    strategyMetaPatch.mandateTitle = args.mandateTitle.trim();
  }
  if (typeof args.narrativeVision === 'string' && args.narrativeVision.trim()) {
    strategyMetaPatch.narrativeVision = args.narrativeVision.trim();
  } else if (typeof args.summaryNote === 'string' && args.summaryNote.trim()) {
    strategyMetaPatch.narrativeVision = args.summaryNote.trim();
  }

  const sdRaw =
    typeof args.sizingDirection === 'string' ? args.sizingDirection.trim().toLowerCase() : '';
  let resolvedDirection: SizingDirectionMode | undefined;
  if (
    sdRaw === 'bottom_up_demand' ||
    sdRaw.includes('demand') ||
    sdRaw.includes('sovereign') ||
    sdRaw.includes('sdc')
  ) {
    resolvedDirection = 'bottom_up_demand';
  } else if (
    sdRaw === 'top_down_envelope' ||
    sdRaw.includes('envelope') ||
    sdRaw.includes('factory') ||
    sdRaw.includes('aas')
  ) {
    resolvedDirection = 'top_down_envelope';
  } else if (
    sdRaw === 'fleet_unit_x_sites' ||
    sdRaw.includes('fleet') ||
    sdRaw.includes('edge') ||
    sdRaw.includes('classical') ||
    sdRaw.includes('mobile')
  ) {
    resolvedDirection = 'fleet_unit_x_sites';
  }

  if (resolvedDirection) {
    physicsPatch.sizingDirection = resolvedDirection;
    strategyMetaPatch.sizingDirection = resolvedDirection;
    if (resolvedDirection === 'top_down_envelope') {
      strategyMetaPatch.pursuitArchetypeLabel = 'Commercial Multi-Tenant AI Factory (Envelope-Down)';
      physicsPatch.workloadRegime = 'multi_tenant_aas';
      strategyMetaPatch.workloadRegime = 'multi_tenant_aas';
    } else if (resolvedDirection === 'fleet_unit_x_sites') {
      strategyMetaPatch.pursuitArchetypeLabel = 'Distributed / Mobile Real-Time Classical-ML Fleet';
      physicsPatch.workloadRegime = 'classical_ml_realtime';
      physicsPatch.spatialTopology = 'mobile_relocatable_fleet';
      strategyMetaPatch.workloadRegime = 'classical_ml_realtime';
      strategyMetaPatch.spatialTopology = 'mobile_relocatable_fleet';
    } else {
      strategyMetaPatch.pursuitArchetypeLabel = 'Sovereign AI Data Center (Demand-Up Mission)';
      physicsPatch.workloadRegime = 'agentic_multistep';
      strategyMetaPatch.workloadRegime = 'agentic_multistep';
    }
  }

  // Compact `scaleValue` shorthand from `set_deal_sizing_inputs`
  const scaleVal = asFiniteNumber(args.scaleValue);
  const effDir = resolvedDirection ?? current.strategyPhysics.sizingDirection;
  if (scaleVal !== undefined && scaleVal > 0) {
    if (effDir === 'top_down_envelope') {
      physicsPatch.targetItEnvelopeMw = Number(scaleVal.toFixed(2));
    } else if (effDir === 'fleet_unit_x_sites') {
      physicsPatch.edgeFleet = {
        ...current.strategyPhysics.edgeFleet,
        fleetContainerCount: Math.max(1, Math.round(scaleVal)),
      };
    } else {
      physicsPatch.totalPeakConcurrentSessions = Math.max(20, Math.round(scaleVal));
    }
  }

  const wrRaw =
    typeof args.workloadRegime === 'string' ? args.workloadRegime.trim().toLowerCase() : '';
  if (
    wrRaw === 'classical_ml_realtime' ||
    wrRaw === 'slm_specialized' ||
    wrRaw === 'llm_moe_frontier' ||
    wrRaw === 'agentic_multistep' ||
    wrRaw === 'multi_tenant_aas' ||
    wrRaw === 'hybrid_mixed'
  ) {
    physicsPatch.workloadRegime = wrRaw as WorkloadRegimeType;
  }

  const stRaw =
    typeof args.spatialTopology === 'string' ? args.spatialTopology.trim().toLowerCase() : '';
  if (
    stRaw === 'single_campus' ||
    stRaw === 'hub_and_spoke' ||
    stRaw === 'distributed_fixed_containers' ||
    stRaw === 'mobile_relocatable_fleet'
  ) {
    physicsPatch.spatialTopology = stRaw as SpatialTopologyType;
  }

  const horizon = asFiniteNumber(args.contractHorizonYears);
  if (horizon !== undefined && horizon >= 1 && horizon <= 15) {
    physicsPatch.contractHorizonYears = Math.round(horizon);
    strategyMetaPatch.contractDurationLabel = `${Math.round(horizon)}-Year Program Horizon`;
  }

  const sessions = asFiniteNumber(args.totalPeakConcurrentSessions);
  if (sessions !== undefined && sessions >= 10) {
    physicsPatch.totalPeakConcurrentSessions = Math.round(sessions);
  }

  const mw = asFiniteNumber(args.targetItEnvelopeMw);
  if (mw !== undefined && mw >= 0.5) {
    physicsPatch.targetItEnvelopeMw = Number(mw.toFixed(2));
  }

  const util = asFiniteNumber(args.targetUtilizationPct);
  if (util !== undefined && util >= 10 && util <= 100) {
    physicsPatch.targetUtilizationPct = Math.round(util);
  }

  const smp = asBoolean(args.requiresCoherentSmpMemory);
  if (smp !== undefined) {
    physicsPatch.requiresCoherentSmpMemory = smp;
  }

  const steps = asFiniteNumber(args.avgAgentStepsPerTask);
  if (steps !== undefined && steps >= 1 && steps <= 60) {
    physicsPatch.avgAgentStepsPerTask = Math.round(steps);
  }

  const dwell = asFiniteNumber(args.toolWaitDwellSec);
  if (dwell !== undefined && dwell >= 0 && dwell <= 60) {
    physicsPatch.toolWaitDwellSec = Math.round(dwell);
  }

  const corpus = asFiniteNumber(args.corpusSizeTb);
  if (corpus !== undefined && corpus >= 1) {
    physicsPatch.corpusSizeTb = Math.round(corpus);
  }

  const nestedMs = (args.modelSelector as Record<string, unknown> | undefined) || {};
  const msPatch: Partial<StrategyWorkloadInput['modelSelector']> = {};
  const msFast = asFiniteNumber(args.fastStructuredPct ?? nestedMs.fastStructuredPct);
  const msConv = asFiniteNumber(args.conversationalRagPct ?? nestedMs.conversationalRagPct);
  const msAudit = asFiniteNumber(args.longContextAuditPct ?? nestedMs.longContextAuditPct);
  const msReason = asFiniteNumber(args.deepReasoningAgenticPct ?? nestedMs.deepReasoningAgenticPct);
  if (msFast !== undefined) msPatch.fastStructuredPct = Math.max(0, Math.min(100, Math.round(msFast)));
  if (msConv !== undefined) msPatch.conversationalRagPct = Math.max(0, Math.min(100, Math.round(msConv)));
  if (msAudit !== undefined) msPatch.longContextAuditPct = Math.max(0, Math.min(100, Math.round(msAudit)));
  if (msReason !== undefined) msPatch.deepReasoningAgenticPct = Math.max(0, Math.min(100, Math.round(msReason)));
  if (Object.keys(msPatch).length > 0) {
    physicsPatch.modelSelector = { ...current.strategyPhysics.modelSelector, ...msPatch };
  }

  const nestedAas = (args.aasMix as Record<string, unknown> | undefined) || {};
  const aasPatch: Partial<StrategyWorkloadInput['aasMix']> = {};
  const bm = asFiniteNumber(args.bareMetalGpuAasPct ?? nestedAas.bareMetalGpuAasPct);
  const ft = asFiniteNumber(args.fineTuningAasPct ?? nestedAas.fineTuningAasPct);
  const maas = asFiniteNumber(args.serverlessMaasPct ?? nestedAas.serverlessMaasPct);
  const ag = asFiniteNumber(args.agenticRagAasPct ?? nestedAas.agenticRagAasPct);
  if (bm !== undefined) aasPatch.bareMetalGpuAasPct = Math.max(0, Math.min(100, Math.round(bm)));
  if (ft !== undefined) aasPatch.fineTuningAasPct = Math.max(0, Math.min(100, Math.round(ft)));
  if (maas !== undefined) aasPatch.serverlessMaasPct = Math.max(0, Math.min(100, Math.round(maas)));
  if (ag !== undefined) aasPatch.agenticRagAasPct = Math.max(0, Math.min(100, Math.round(ag)));
  if (Object.keys(aasPatch).length > 0) {
    physicsPatch.aasMix = { ...current.strategyPhysics.aasMix, ...aasPatch };
  }

  const nestedEdge = (args.edgeFleet as Record<string, unknown> | undefined) || {};
  const edgePatch: Partial<StrategyWorkloadInput['edgeFleet']> = {};
  const pods = asFiniteNumber(args.fleetContainerCount ?? nestedEdge.fleetContainerCount);
  const lat = asFiniteNumber(args.latencyCeilingMs ?? nestedEdge.latencyCeilingMs);
  const gbps = asFiniteNumber(args.sensorIngressGbpsPerPod ?? nestedEdge.sensorIngressGbpsPerPod);
  const hrs = asFiniteNumber(args.offlineRingBufferHours ?? nestedEdge.offlineRingBufferHours);
  const maxKw = asFiniteNumber(args.maxItPowerKwPerPod ?? nestedEdge.maxItPowerKwPerPod);
  if (pods !== undefined && pods >= 1) edgePatch.fleetContainerCount = Math.round(pods);
  if (lat !== undefined && lat > 0) edgePatch.latencyCeilingMs = Number(lat.toFixed(2));
  if (gbps !== undefined && gbps >= 1) edgePatch.sensorIngressGbpsPerPod = Math.round(gbps);
  if (hrs !== undefined && hrs >= 1) edgePatch.offlineRingBufferHours = Math.round(hrs);
  if (maxKw !== undefined && maxKw >= 1) edgePatch.maxItPowerKwPerPod = Number(maxKw.toFixed(1));
  if (Object.keys(edgePatch).length > 0) {
    physicsPatch.edgeFleet = {
      ...(physicsPatch.edgeFleet ?? current.strategyPhysics.edgeFleet),
      ...edgePatch,
    };
  }

  return { strategyMetaPatch, physicsPatch, clientNameUpdated };
}

export function parseStructuredComputeToolArgs(
  args: Record<string, unknown>,
  current: PursuitBranchPayload
): Partial<ComputeStorageDesignInput> {
  const baseCs =
    current.computeStorageDesign ?? createDefaultComputeStorageInput(current.strategyPhysics);
  const patch: Partial<ComputeStorageDesignInput> = {};

  const archRaw =
    typeof args.rackArchitecture === 'string' ? args.rackArchitecture.trim().toLowerCase() : '';
  if (
    archRaw === 'flagship_265kw_w40_cdu' ||
    archRaw === 'nvl72_135kw_liquid' ||
    archRaw === 'rdhx_65kw_modular'
  ) {
    patch.rackArchitecture = archRaw as ComputeRackArchitectureId;
  } else if (archRaw.includes('nvl72') || archRaw.includes('135')) {
    patch.rackArchitecture = 'nvl72_135kw_liquid';
  } else if (archRaw.includes('rdhx') || archRaw.includes('65') || archRaw.includes('modular')) {
    patch.rackArchitecture = 'rdhx_65kw_modular';
  } else if (archRaw.includes('265') || archRaw.includes('w40') || archRaw.includes('flagship')) {
    patch.rackArchitecture = 'flagship_265kw_w40_cdu';
  }

  const spare = asFiniteNumber(args.spareReservePct);
  if (spare !== undefined && spare >= 0 && spare <= 25) {
    patch.spareReservePct = Math.round(spare);
  }

  const bw = asFiniteNumber(args.g4BandwidthGbPerGpu);
  if (bw !== undefined && bw >= 0.5 && bw <= 10) {
    patch.g4BandwidthGbPerGpu = Number(bw.toFixed(1));
  }

  const nestedLadder = (args.runtimeLadder as Record<string, unknown> | undefined) || {};
  const ladderPatch: Partial<ComputeStorageDesignInput['runtimeLadder']> = {};
  const fp8 = asBoolean(args.fp8Fp4Quantization ?? nestedLadder.fp8Fp4Quantization);
  const prefix = asBoolean(args.prefixRadixCaching ?? nestedLadder.prefixRadixCaching);
  const spec = asBoolean(args.speculativeDecoding ?? nestedLadder.speculativeDecoding);
  const disagg = asBoolean(args.disaggregatedPrefillDecode ?? nestedLadder.disaggregatedPrefillDecode);
  const kvOff = asBoolean(args.warmKvRdmaOffload ?? nestedLadder.warmKvRdmaOffload);
  if (fp8 !== undefined) ladderPatch.fp8Fp4Quantization = fp8;
  if (prefix !== undefined) ladderPatch.prefixRadixCaching = prefix;
  if (spec !== undefined) ladderPatch.speculativeDecoding = spec;
  if (disagg !== undefined) ladderPatch.disaggregatedPrefillDecode = disagg;
  if (kvOff !== undefined) ladderPatch.warmKvRdmaOffload = kvOff;
  if (Object.keys(ladderPatch).length > 0) {
    patch.runtimeLadder = { ...baseCs.runtimeLadder, ...ladderPatch };
  }

  return patch;
}

/**
 * Enhanced Deterministic Spoken/Typed Extractor (Layer A):
 * Normalizes spoken words ("ten megawatts", "five hundred users", "bare metal 50%")
 * and extracts strategy, Model Selector, aaS split, edge pods, and compute rack cues.
 */
export function extractPhysicsPatchFromUtterance(
  utterance: string,
  current: PursuitBranchPayload
): {
  strategyMetaPatch: Partial<PursuitBranchPayload['strategy']>;
  physicsPatch: Partial<StrategyWorkloadInput>;
  computePatch: Partial<ComputeStorageDesignInput>;
  hasPhysicsChange: boolean;
} {
  const clean = normalizeSpokenNumbers(utterance.trim());
  const low = clean.toLowerCase();
  const strategyMetaPatch: Partial<PursuitBranchPayload['strategy']> = {};
  const physicsPatch: Partial<StrategyWorkloadInput> = {};
  const computePatch: Partial<ComputeStorageDesignInput> = {};

  const isUntitled =
    current.strategy.clientName === 'Untitled Pursuit' ||
    current.strategy.clientName === 'New Customer Pursuit';
  if (isUntitled) {
    const clientMatch = utterance.trim().match(
      /\b(?:deal|pursuit|project|factory|dc|hub|fleet|system|client|customer)\s+(?:for|called|named|is)\s+([A-Z][A-Za-z0-9&.\- ]{1,34}?)(?=[,.;]|\s+(?:in|with|running|that|which|at|over|\d)\b|$)/i
    );
    if (clientMatch && clientMatch[1]) {
      strategyMetaPatch.clientName = clientMatch[1].trim();
    }
  }

  const durMatch = clean.match(/(\d+)\s*[- ]?\s*year/i);
  if (durMatch) {
    const yrs = Math.max(1, Math.min(15, Number(durMatch[1])));
    physicsPatch.contractHorizonYears = yrs;
    strategyMetaPatch.contractDurationLabel = `${yrs}-Year Program Horizon`;
  }

  const mwMatch = clean.match(/(\d+(?:\.\d+)?)\s*mw\b/i);
  if (mwMatch) {
    physicsPatch.targetItEnvelopeMw = Number(mwMatch[1]);
  }

  const sessMatch = clean.match(/(\d{2,5})\s*(?:peak\s*)?(?:concurrent\s*)?(?:sessions?|users?)\b/i);
  if (sessMatch) {
    physicsPatch.totalPeakConcurrentSessions = Math.max(20, Number(sessMatch[1]));
  }

  const podsMatch = clean.match(
    /(\d{1,4})\s*(?:moving\s*|rugged\s*|single\s*|mobile\s*)?(?:containers?|pods?)\b/i
  );
  const msMatch = clean.match(/(\d+(?:\.\d+)?)\s*ms\b/i);
  const edgePatch: Partial<StrategyWorkloadInput['edgeFleet']> = {};
  if (podsMatch) edgePatch.fleetContainerCount = Math.max(1, Number(podsMatch[1]));
  if (msMatch && Number(msMatch[1]) <= 20) edgePatch.latencyCeilingMs = Number(msMatch[1]);
  if (Object.keys(edgePatch).length > 0) {
    physicsPatch.edgeFleet = { ...current.strategyPhysics.edgeFleet, ...edgePatch };
  }

  // Bidirectional percentage parser: matches BOTH "50% bare metal" AND "bare metal 50%"!
  const pickPct = (labelPattern: string): number | undefined => {
    const m1 = clean.match(new RegExp(`(\\d{1,3})\\s*%\\s*(?:for\\s+|of\\s+)?(?:${labelPattern})`, 'i'));
    if (m1) return Number(m1[1]);
    const m2 = clean.match(new RegExp(`(?:${labelPattern})\\s*(?:at|is|to|:|=)?\\s*(\\d{1,3})\\s*%`, 'i'));
    if (m2) return Number(m2[1]);
    return undefined;
  };

  const aasPatch: Partial<StrategyWorkloadInput['aasMix']> = {};
  const bm = pickPct('bare[\\s-]?metal|gpuaas|training');
  const ft = pickPct('fine[\\s-]?tun(?:ing|e)');
  const maas = pickPct('(?:serverless\\s*)?maas|token\\s*api');
  const ag = pickPct('(?:managed\\s*)?(?:enterprise\\s*)?agentic(?:[\\s-]?aas)?');
  if (bm !== undefined) aasPatch.bareMetalGpuAasPct = bm;
  if (ft !== undefined) aasPatch.fineTuningAasPct = ft;
  if (maas !== undefined) aasPatch.serverlessMaasPct = maas;
  if (ag !== undefined) aasPatch.agenticRagAasPct = ag;
  if (Object.keys(aasPatch).length > 0) {
    physicsPatch.aasMix = { ...current.strategyPhysics.aasMix, ...aasPatch };
  }

  const msPatch: Partial<StrategyWorkloadInput['modelSelector']> = {};
  const msFast = pickPct('fast\\s*structured|slms?|ocr');
  const msConv = pickPct('conversational|chat|standard\\s*rag');
  const msAudit = pickPct('long[\\s-]?context|audit|analytics');
  const msReason = pickPct('deep\\s*reasoning|reasoning');
  if (msFast !== undefined) msPatch.fastStructuredPct = msFast;
  if (msConv !== undefined) msPatch.conversationalRagPct = msConv;
  if (msAudit !== undefined) msPatch.longContextAuditPct = msAudit;
  if (msReason !== undefined) msPatch.deepReasoningAgenticPct = msReason;
  if (Object.keys(msPatch).length > 0) {
    physicsPatch.modelSelector = { ...current.strategyPhysics.modelSelector, ...msPatch };
  }

  if (low.includes('coherent smp') || low.includes('64 tb') || low.includes('16-socket')) {
    physicsPatch.requiresCoherentSmpMemory = true;
  }

  // Rack architecture cues
  if (low.includes('nvl72') || low.includes('135 kw') || low.includes('135kw')) {
    computePatch.rackArchitecture = 'nvl72_135kw_liquid';
  } else if (low.includes('rdhx') || low.includes('65 kw') || low.includes('65kw')) {
    computePatch.rackArchitecture = 'rdhx_65kw_modular';
  } else if (low.includes('265 kw') || low.includes('265kw') || low.includes('w40')) {
    computePatch.rackArchitecture = 'flagship_265kw_w40_cdu';
  }

  if (
    low.includes('classical ml') ||
    low.includes('sub-ms') ||
    low.includes('real-time') ||
    low.includes('moving container') ||
    low.includes('mobile container') ||
    (podsMatch && msMatch && Number(msMatch[1]) <= 5)
  ) {
    physicsPatch.sizingDirection = 'fleet_unit_x_sites';
    physicsPatch.workloadRegime = 'classical_ml_realtime';
    physicsPatch.spatialTopology = 'mobile_relocatable_fleet';
    strategyMetaPatch.sizingDirection = 'fleet_unit_x_sites';
    strategyMetaPatch.workloadRegime = 'classical_ml_realtime';
    strategyMetaPatch.spatialTopology = 'mobile_relocatable_fleet';
    strategyMetaPatch.pursuitArchetypeLabel = 'Distributed / Mobile Real-Time Classical-ML Fleet';
  } else if (
    low.includes('ai factory') ||
    low.includes('aas') ||
    low.includes('maas') ||
    low.includes('gpuaas') ||
    (mwMatch && Object.keys(aasPatch).length > 0)
  ) {
    physicsPatch.sizingDirection = 'top_down_envelope';
    physicsPatch.workloadRegime = 'multi_tenant_aas';
    strategyMetaPatch.sizingDirection = 'top_down_envelope';
    strategyMetaPatch.workloadRegime = 'multi_tenant_aas';
    strategyMetaPatch.pursuitArchetypeLabel = 'Commercial Multi-Tenant AI Factory (Envelope-Down)';
  } else if (low.includes('sovereign') || low.includes('citizen') || low.includes('agentic') || sessMatch) {
    physicsPatch.sizingDirection = 'bottom_up_demand';
    physicsPatch.workloadRegime = low.includes('agentic') ? 'agentic_multistep' : 'llm_moe_frontier';
    strategyMetaPatch.sizingDirection = 'bottom_up_demand';
    strategyMetaPatch.workloadRegime = physicsPatch.workloadRegime;
    strategyMetaPatch.pursuitArchetypeLabel = 'Sovereign AI Data Center (Demand-Up Mission)';
  }

  const hasPhysicsChange =
    Object.keys(physicsPatch).length > 0 ||
    Object.keys(strategyMetaPatch).length > 0 ||
    Object.keys(computePatch).length > 0;
  return { strategyMetaPatch, physicsPatch, computePatch, hasPhysicsChange };
}

/**
 * Safely parses a JSON object returned by the Kosh Fast-JSON State Extractor (Layer B),
 * stripping markdown code fences if present.
 */
export function parseKoshExtractedStateJson(rawText: string): Record<string, unknown> | null {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      return obj as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export const KOSH_STATE_EXTRACTOR_SYSTEM_PROMPT = [
  'You are a strict JSON state extractor for an AI infrastructure architecture studio.',
  'Read the user conversation snippet and extract ONLY fields explicitly stated or changed by the user.',
  'Return ONLY a single raw JSON object (no prose, no markdown). Omit any field the user did not mention.',
  'Allowed keys:',
  '{',
  '  "clientName": string,',
  '  "mandateTitle": string,',
  '  "narrativeVision": string,',
  '  "sizingDirection": "bottom_up_demand" | "top_down_envelope" | "fleet_unit_x_sites",',
  '  "contractHorizonYears": number,',
  '  "totalPeakConcurrentSessions": number,',
  '  "targetItEnvelopeMw": number,',
  '  "requiresCoherentSmpMemory": boolean,',
  '  "fastStructuredPct": number,',
  '  "conversationalRagPct": number,',
  '  "longContextAuditPct": number,',
  '  "deepReasoningAgenticPct": number,',
  '  "bareMetalGpuAasPct": number,',
  '  "fineTuningAasPct": number,',
  '  "serverlessMaasPct": number,',
  '  "agenticRagAasPct": number,',
  '  "fleetContainerCount": number,',
  '  "latencyCeilingMs": number,',
  '  "rackArchitecture": "flagship_265kw_w40_cdu" | "nvl72_135kw_liquid" | "rdhx_65kw_modular",',
  '  "spareReservePct": number,',
  '  "summaryRequirement": string',
  '}',
  'If the user gave no architectural data or changes, return {}.',
].join('\n');

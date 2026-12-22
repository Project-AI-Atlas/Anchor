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
 * Builds the single authoritative, deterministic telemetry digest injected into:
 *  1) Every Live Voice `toolResponse` so the voice advisor quotes exact computed numbers immediately.
 *  2) The Live Voice `systemContext` so reconnections and ongoing turns never hallucinate sizing figures.
 */
export function buildLiveTelemetryDigest(
  branch: PursuitBranchPayload,
  activeStageLabel = 'stage_1_reqs'
): string {
  const csInput =
    branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
  const phys = evaluateStrategyWorkloadPhysics(branch.strategyPhysics);
  const cs = evaluateComputeStorageDesign(branch.strategyPhysics, csInput);

  const agentValues = Object.values(branch.agents);
  const publishedCount = agentValues.filter(
    (a) => (a.status === 'published' || a.status === 'finalized') && a.output !== null
  ).length;
  const outOfSyncIds = agentValues
    .filter((a) => a.status === 'out_of_sync' || a.status === 'rework_requested' || a.status === 'conflict')
    .map((a) => a.memory.wbsCode);

  const ms = phys.normalizedModelSelector;
  const aas = phys.normalizedAasMix;

  const sizingDetail =
    phys.sizingDirection === 'fleet_unit_x_sites'
      ? `Fleet Pods: ${branch.strategyPhysics.edgeFleet.fleetContainerCount} rugged containers, <=${branch.strategyPhysics.edgeFleet.latencyCeilingMs}ms p99.9, ${branch.strategyPhysics.edgeFleet.sensorIngressGbpsPerPod} Gbps/pod, ${branch.strategyPhysics.edgeFleet.offlineRingBufferHours}h offline buffer`
      : phys.sizingDirection === 'top_down_envelope'
        ? `Envelope-Down AI Factory: ${branch.strategyPhysics.targetItEnvelopeMw} MW IT | aaS Mix: BM ${aas.bareMetalGpuAasPct}%, FT ${aas.fineTuningAasPct}%, MaaS ${aas.serverlessMaasPct}%, Agentic ${aas.agenticRagAasPct}% | Model Selector: Fast ${ms.fastStructuredPct}%, Conv ${ms.conversationalRagPct}%, Audit ${ms.longContextAuditPct}%, Reasoning ${ms.deepReasoningAgenticPct}%`
        : `Demand-Up Mission DC: ${branch.strategyPhysics.totalPeakConcurrentSessions} peak sessions | Model Selector: Fast ${ms.fastStructuredPct}%, Conv ${ms.conversationalRagPct}%, Audit ${ms.longContextAuditPct}%, Reasoning ${ms.deepReasoningAgenticPct}% | Coherent SMP: ${branch.strategyPhysics.requiresCoherentSmpMemory ? 'Yes (2x 64TB)' : 'No'}`;

  return [
    `[LIVE DETERMINISTIC TELEMETRY — QUOTE ONLY THESE EXACT FIGURES]`,
    `Deal: "${branch.strategy.clientName}" — ${branch.strategy.mandateTitle} (${branch.pursuitVersionTag}, UI Stage: ${activeStageLabel}, Lifecycle: ${branch.stageStatus}).`,
    `Horizon: ${branch.strategyPhysics.contractHorizonYears} years | Requirements: ${branch.requirements.length} | Published Agents: ${publishedCount}/11${outOfSyncIds.length > 0 ? ` | Out-of-Sync: ${outOfSyncIds.join(', ')}` : ''}.`,
    `Sizing Inputs: ${sizingDetail}.`,
    `Role 4 Multi-Pool Mandate: ${phys.headlineSummary} | Throughput/SLA: ${phys.throughputValue} [${phys.throughputHonestyBadge}] | Resident KV: ${phys.totalResidentKvCacheGb} GB | G3.5 KV Offload: ${phys.recommendedG35KvStorageTb} TB.`,
    `Role 6a & Role 5 Physical Build: ${cs.finalProvisionedAccelerators} provisioned accelerators (${cs.acceleratorsSavedByRuntime} saved via ${cs.effectiveThroughputMultiplier}x 6-rung runtime ladder, +${cs.spareAcceleratorsAdded} spares) | ${cs.totalComputeRacks} compute racks + ${cs.totalStorageRacks} storage racks = ${cs.totalRacksCombined} total racks | Total IT Power: ${cs.totalCombinedItKw} kW (~${phys.totalFacilityGridMwEst} MW est. grid) | Max Rack Load: ${cs.maxRackPointLoadKg} kg | Fabric Ports Injected: ${cs.totalComputeNicPorts} compute NICs + ${cs.totalStorageRdmaPorts} storage RDMA ports.`,
  ].join(' ');
}

function asFiniteNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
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

/**
 * Parses flat tool arguments from `update_strategy_and_model_selector` into clean
 * strategy metadata updates + `Partial<StrategyWorkloadInput>`.
 */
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
  }

  const sdRaw = typeof args.sizingDirection === 'string' ? args.sizingDirection.trim().toLowerCase() : '';
  if (
    sdRaw === 'bottom_up_demand' ||
    sdRaw === 'top_down_envelope' ||
    sdRaw === 'fleet_unit_x_sites'
  ) {
    physicsPatch.sizingDirection = sdRaw as SizingDirectionMode;
    strategyMetaPatch.sizingDirection = sdRaw as SizingDirectionMode;
    if (sdRaw === 'top_down_envelope') {
      strategyMetaPatch.pursuitArchetypeLabel = 'Commercial Multi-Tenant AI Factory (Envelope-Down)';
      physicsPatch.workloadRegime = 'multi_tenant_aas';
    } else if (sdRaw === 'fleet_unit_x_sites') {
      strategyMetaPatch.pursuitArchetypeLabel = 'Distributed / Mobile Real-Time Classical-ML Fleet';
      physicsPatch.workloadRegime = 'classical_ml_realtime';
      physicsPatch.spatialTopology = 'mobile_relocatable_fleet';
    } else {
      strategyMetaPatch.pursuitArchetypeLabel = 'Sovereign AI Data Center (Demand-Up Mission)';
    }
  }

  const wrRaw = typeof args.workloadRegime === 'string' ? args.workloadRegime.trim().toLowerCase() : '';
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

  const stRaw = typeof args.spatialTopology === 'string' ? args.spatialTopology.trim().toLowerCase() : '';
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

  // Model Selector weights (flat or nested)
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

  // aaS mix weights (flat or nested)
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

  // Edge Classical-ML Fleet parameters (flat or nested)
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
    physicsPatch.edgeFleet = { ...current.strategyPhysics.edgeFleet, ...edgePatch };
  }

  return { strategyMetaPatch, physicsPatch, clientNameUpdated };
}

/**
 * Parses flat tool arguments from `update_compute_and_storage` into `Partial<ComputeStorageDesignInput>`.
 */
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
 * Extracts concrete numeric & strategic cues from freeform spoken or typed text so
 * unstructured turns ALSO refresh Model Selector, AI Factory MW, Edge Fleet, and client name!
 */
export function extractPhysicsPatchFromUtterance(
  utterance: string,
  current: PursuitBranchPayload
): {
  strategyMetaPatch: Partial<PursuitBranchPayload['strategy']>;
  physicsPatch: Partial<StrategyWorkloadInput>;
  hasPhysicsChange: boolean;
} {
  const clean = utterance.trim();
  const low = clean.toLowerCase();
  const strategyMetaPatch: Partial<PursuitBranchPayload['strategy']> = {};
  const physicsPatch: Partial<StrategyWorkloadInput> = {};

  // Extract client name if currently untitled/blank and user says "for <ClientName>"
  const isUntitled =
    current.strategy.clientName === 'Untitled Pursuit' ||
    current.strategy.clientName === 'New Customer Pursuit';
  if (isUntitled) {
    const clientMatch = clean.match(
      /\b(?:deal|pursuit|project|factory|dc|hub|fleet|system)\s+for\s+([A-Z][A-Za-z0-9&.\- ]{1,34}?)(?=[,.;]|\s+(?:in|with|running|that|which|at|over|\d)\b|$)/
    );
    if (clientMatch && clientMatch[1]) {
      strategyMetaPatch.clientName = clientMatch[1].trim();
    }
  }

  // Horizon years
  const durMatch = clean.match(/(\d+)\s*[- ]?\s*year/i);
  if (durMatch) {
    const yrs = Math.max(1, Math.min(15, Number(durMatch[1])));
    physicsPatch.contractHorizonYears = yrs;
    strategyMetaPatch.contractDurationLabel = `${yrs}-Year Program Horizon`;
  }

  // MW Envelope
  const mwMatch = clean.match(/(\d+(?:\.\d+)?)\s*mw\b/i);
  if (mwMatch) {
    physicsPatch.targetItEnvelopeMw = Number(mwMatch[1]);
  }

  // Peak concurrent sessions / users
  const sessMatch = clean.match(/(\d{2,5})\s*(?:peak\s*)?(?:concurrent\s*)?(?:sessions?|users?)\b/i);
  if (sessMatch) {
    physicsPatch.totalPeakConcurrentSessions = Math.max(20, Number(sessMatch[1]));
  }

  // Edge containers / pods & ms latency
  const podsMatch = clean.match(/(\d{1,4})\s*(?:moving\s*|rugged\s*|single\s*|mobile\s*)?(?:containers?|pods?)\b/i);
  const msMatch = clean.match(/(\d+(?:\.\d+)?)\s*ms\b/i);
  const edgePatch: Partial<StrategyWorkloadInput['edgeFleet']> = {};
  if (podsMatch) edgePatch.fleetContainerCount = Math.max(1, Number(podsMatch[1]));
  if (msMatch && Number(msMatch[1]) <= 20) edgePatch.latencyCeilingMs = Number(msMatch[1]);
  if (Object.keys(edgePatch).length > 0) {
    physicsPatch.edgeFleet = { ...current.strategyPhysics.edgeFleet, ...edgePatch };
  }

  // aaS splits mentioned explicitly (e.g. "50% bare metal, 30% serverless MaaS, 20% agentic")
  const aasPatch: Partial<StrategyWorkloadInput['aasMix']> = {};
  const bmMatch = clean.match(/(\d{1,3})\s*%\s*(?:bare[\s-]?metal|gpuaas|training)/i);
  const ftMatch = clean.match(/(\d{1,3})\s*%\s*(?:fine[\s-]?tun)/i);
  const maasMatch = clean.match(/(\d{1,3})\s*%\s*(?:serverless\s*)?maas/i);
  const agMatch = clean.match(/(\d{1,3})\s*%\s*(?:managed\s*)?(?:enterprise\s*)?agentic/i);
  if (bmMatch) aasPatch.bareMetalGpuAasPct = Number(bmMatch[1]);
  if (ftMatch) aasPatch.fineTuningAasPct = Number(ftMatch[1]);
  if (maasMatch) aasPatch.serverlessMaasPct = Number(maasMatch[1]);
  if (agMatch) aasPatch.agenticRagAasPct = Number(agMatch[1]);
  if (Object.keys(aasPatch).length > 0) {
    physicsPatch.aasMix = { ...current.strategyPhysics.aasMix, ...aasPatch };
  }

  // Coherent SMP cue
  if (low.includes('coherent smp') || low.includes('64 tb') || low.includes('16-socket')) {
    physicsPatch.requiresCoherentSmpMemory = true;
  }

  // Regime & Sizing Direction detection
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
  } else if (low.includes('sovereign') || low.includes('citizen') || low.includes('agentic')) {
    physicsPatch.sizingDirection = 'bottom_up_demand';
    physicsPatch.workloadRegime = low.includes('agentic') ? 'agentic_multistep' : 'llm_moe_frontier';
    strategyMetaPatch.sizingDirection = 'bottom_up_demand';
    strategyMetaPatch.workloadRegime = physicsPatch.workloadRegime;
    strategyMetaPatch.pursuitArchetypeLabel = 'Sovereign AI Data Center (Demand-Up Mission)';
  }

  const hasPhysicsChange =
    Object.keys(physicsPatch).length > 0 || Object.keys(strategyMetaPatch).length > 0;
  return { strategyMetaPatch, physicsPatch, hasPhysicsChange };
}

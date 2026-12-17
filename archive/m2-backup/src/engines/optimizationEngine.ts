import type {
  CustomerArchetype,
  OptimizationProfile,
  ServingEngineChoice,
  UseCaseInputs,
} from '../types/anchorProject';

export function recommendServingEngine(
  archetype: CustomerArchetype,
  useCase: UseCaseInputs,
  totalGpus: number
): ServingEngineChoice {
  if (archetype === 'commercial_ai_factory' && totalGpus >= 64) {
    return 'dynamo';
  }
  if (useCase.workloadProfile === 'agentic_long_context') {
    return 'sglang';
  }
  if (useCase.targetTpotMs <= 20) {
    return 'tensorrt_llm';
  }
  return 'vllm';
}

/**
 * Pure deterministic Engine 6: Serving Engine & Levers -> Quantified Performance Uplift,
 * Container Blueprint & GPU Downsize Potential (Feedback Loop to Pillar 2).
 */
export function modelOptimization(params: {
  archetype: CustomerArchetype;
  useCase: UseCaseInputs;
  currentGpuCount: number;
  baselineTokensPerSec: number;
  servingEngine: ServingEngineChoice;
  quantization: 'fp16' | 'fp8' | 'fp4';
  prefixCaching: boolean;
  kvCacheOffload: boolean;
  disaggregatedPrefillDecode: boolean;
  downsizeApplied: boolean;
}): OptimizationProfile {
  // Base engine efficiency multipliers over standard FP16 baseline
  const engineMultiplierMap: Record<ServingEngineChoice, number> = {
    vllm: 1.15,
    sglang: 1.28,
    tensorrt_llm: 1.38,
    dynamo: 1.32,
  };

  const quantMultiplier =
    params.quantization === 'fp4' ? 1.85 : params.quantization === 'fp8' ? 1.48 : 1.0;

  const prefixMultiplier = params.prefixCaching ? 1.22 : 1.0;
  const kvOffloadMultiplier = params.kvCacheOffload ? 1.18 : 1.0;
  const disaggMultiplier = params.disaggregatedPrefillDecode ? 1.25 : 1.0;

  // Apply mild diminishing returns cap so multipliers stay grounded in real field benchmarks
  const rawMultiplier =
    engineMultiplierMap[params.servingEngine] *
    quantMultiplier *
    prefixMultiplier *
    kvOffloadMultiplier *
    disaggMultiplier;

  const expectedThroughputMultiplier = Number(Math.min(4.2, rawMultiplier).toFixed(2));
  const baselineTokensPerSec = Math.max(100, Math.round(params.baselineTokensPerSec));
  const optimizedTokensPerSec = Math.round(
    baselineTokensPerSec * expectedThroughputMultiplier
  );

  // Latency modeling (TTFT & TPOT)
  const baselineTtftMs = Math.round(
    450 + (params.useCase.avgContextTokens / 1000) * 42 + params.useCase.concurrentUsers * 1.4
  );
  let ttftFactor = 1.0;
  if (params.prefixCaching) ttftFactor *= 0.68;
  if (params.kvCacheOffload) ttftFactor *= 0.55;
  if (params.disaggregatedPrefillDecode) ttftFactor *= 0.62;
  if (params.quantization !== 'fp16') ttftFactor *= 0.85;
  const optimizedTtftMs = Math.max(95, Math.round(baselineTtftMs * ttftFactor));

  const baselineTpotMs = Math.round(
    28 + (params.useCase.modelParamsB / 70) * 18
  );
  const tpotFactor =
    (params.quantization === 'fp4' ? 0.55 : params.quantization === 'fp8' ? 0.72 : 1.0) *
    (params.servingEngine === 'tensorrt_llm' ? 0.82 : 0.92);
  const optimizedTpotMs = Math.max(8, Math.round(baselineTpotMs * tpotFactor));

  // Back-pressure calculation: how many GPUs could meet the ORIGINAL baseline throughput?
  // Always keep a minimum 25% headroom buffer and align to 8-GPU blocks.
  const rawDownsized = Math.ceil((params.currentGpuCount / expectedThroughputMultiplier) * 1.25);
  const alignedDownsized = Math.max(8, Math.ceil(rawDownsized / 8) * 8);
  const potentialDownsizedGpus = Math.min(params.currentGpuCount, alignedDownsized);

  // Derive Container & Orchestration Blueprint automatically
  const scheduler: OptimizationProfile['containerBlueprint']['scheduler'] =
    params.useCase.workloadProfile === 'multi_node_training'
      ? 'slurm'
      : params.useCase.workloadProfile === 'hybrid_train_infer'
        ? 'hybrid_slurm_on_k8s'
        : 'kubernetes_gpu_operator';

  const multiTenantControlPlane = params.archetype === 'commercial_ai_factory';
  const migSlicingRecommended =
    params.archetype !== 'commercial_ai_factory' && params.useCase.modelParamsB <= 32;
  const kvAwareRouting =
    params.disaggregatedPrefillDecode || params.kvCacheOffload || params.prefixCaching;

  const summaryParts = [
    scheduler === 'kubernetes_gpu_operator'
      ? 'Kubernetes + GPU Operator'
      : scheduler === 'slurm'
        ? 'Slurm HPC Scheduler'
        : 'Hybrid Slurm-on-Kubernetes',
    `Serving: ${params.servingEngine.toUpperCase()} (${params.quantization.toUpperCase()})`,
    params.disaggregatedPrefillDecode
      ? 'Dedicated Prefill & Decode container pools + KV-aware router'
      : 'Unified replica serving pods',
    multiTenantControlPlane
      ? 'Multi-tenant namespace isolation, quotas & token/GPU-hr metering hooks'
      : 'Sovereign RBAC & air-gapped audit governance',
  ];

  return {
    servingEngine: params.servingEngine,
    quantization: params.quantization,
    prefixCaching: params.prefixCaching,
    kvCacheOffload: params.kvCacheOffload,
    disaggregatedPrefillDecode: params.disaggregatedPrefillDecode,
    baselineTokensPerSec,
    optimizedTokensPerSec,
    baselineTtftMs,
    optimizedTtftMs,
    baselineTpotMs,
    optimizedTpotMs,
    expectedThroughputMultiplier,
    potentialDownsizedGpus,
    downsizeApplied: params.downsizeApplied,
    containerBlueprint: {
      scheduler,
      prefillDecodeSplit: params.disaggregatedPrefillDecode,
      kvAwareRouting,
      migSlicingRecommended,
      multiTenantControlPlane,
      summary: summaryParts.join(' | '),
    },
  };
}

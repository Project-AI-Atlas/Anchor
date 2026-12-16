import type {
  CustomerArchetype,
  UseCaseInputs,
  UseCaseSizingResult,
} from '../types/anchorProject';

/**
 * Pure deterministic Engine 1: Workload & SLA -> Baseline GPU floor & Storage tier flags.
 */
export function sizeUseCase(
  archetype: CustomerArchetype,
  inputs: UseCaseInputs
): UseCaseSizingResult {
  const notes: string[] = [];

  // Baseline FP16 model weights (~2 bytes/param) + ~20% activation/overhead
  const modelWeightsGb = inputs.modelParamsB * 2.4;

  // Approximate KV-cache memory per concurrent session at FP16:
  // ~0.32 GB per 1K tokens for a 70B model, scaled linearly by modelParamsB / 70
  const kvGbPer1kTokens = 0.32 * (inputs.modelParamsB / 70);
  const kvPerSessionGb = (inputs.avgContextTokens / 1000) * kvGbPer1kTokens;
  const totalActiveKvGb = kvPerSessionGb * inputs.concurrentUsers;

  // Replicas needed to sustain concurrency + latency targets
  const vramFloorGb = Math.ceil(modelWeightsGb + totalActiveKvGb * 0.65);

  // Assume ~140 GB usable HBM per enterprise GPU as baseline floor
  const gpusByVram = Math.ceil(vramFloorGb / 140);

  // Throughput floor: each concurrent user typically demands ~15-25 tok/s decode
  const targetAggregateTokPerSec =
    inputs.concurrentUsers * Math.max(12, Math.round(1000 / Math.max(inputs.targetTpotMs, 15)));
  // Baseline unoptimized FP16 GPU yields ~220 tok/s for 70B-class (scales inversely with model size)
  const baselineTokPerGpu = Math.max(45, Math.round((220 * 70) / Math.max(inputs.modelParamsB, 7)));
  const gpusByThroughput = Math.ceil(targetAggregateTokPerSec / baselineTokPerGpu);

  let baselineGpuCount = Math.max(8, gpusByVram, gpusByThroughput);

  // Round up cleanly to 8-GPU server boundaries (or 72-GPU rack boundaries at high scale)
  if (inputs.overrideGpuCount && inputs.overrideGpuCount > 0) {
    baselineGpuCount = inputs.overrideGpuCount;
    notes.push(`Using architect-specified GPU target of ${baselineGpuCount} GPUs.`);
  } else {
    if (inputs.workloadProfile === 'multi_node_training') {
      baselineGpuCount = Math.max(baselineGpuCount, 64);
    } else if (archetype === 'commercial_ai_factory') {
      baselineGpuCount = Math.max(baselineGpuCount, 64);
    }
    baselineGpuCount = Math.ceil(baselineGpuCount / 8) * 8;
  }

  const recommendedFormFactor: 'dlc_rack' | 'air_server' =
    baselineGpuCount >= 64 ||
    archetype === 'commercial_ai_factory' ||
    inputs.workloadProfile === 'multi_node_training'
      ? 'dlc_rack'
      : 'air_server';

  if (recommendedFormFactor === 'dlc_rack') {
    notes.push(
      `High cluster density (${baselineGpuCount} GPUs) favors High-Density DLC GPU racks for interconnect bandwidth and lower PUE.`
    );
  } else {
    notes.push(
      `Cluster size (${baselineGpuCount} GPUs) fits cleanly on 8-GPU air-cooled enterprise servers with faster lead time.`
    );
  }

  // Storage tier decisions driven strictly by use case
  const recommendKvCacheTier =
    inputs.avgContextTokens >= 16000 ||
    inputs.workloadProfile === 'agentic_long_context' ||
    inputs.workloadProfile === 'commercial_maas' ||
    totalActiveKvGb > baselineGpuCount * 80;

  const recommendedKvCacheTb = recommendKvCacheTier
    ? Math.max(60, Math.ceil((totalActiveKvGb * 3) / 1024) * 20)
    : 0;

  if (recommendKvCacheTier) {
    notes.push(
      `Active KV-cache demand (${Math.round(totalActiveKvGb)} GB across ${inputs.concurrentUsers} sessions at ${inputs.avgContextTokens} tokens) justifies a G3.5 Shared KV-Cache Offload tier.`
    );
  } else {
    notes.push(
      'Short context / low KV overflow — G3.5 KV-Cache offload tier can be skipped to save CapEx.'
    );
  }

  const recommendParallelTier =
    inputs.datasetTb >= 50 ||
    inputs.workloadProfile === 'multi_node_training' ||
    inputs.workloadProfile === 'hybrid_train_infer' ||
    inputs.workloadProfile === 'sovereign_rag' ||
    archetype === 'commercial_ai_factory';

  const recommendedParallelTb = recommendParallelTier
    ? Math.max(150, Math.ceil(inputs.datasetTb * 1.5))
    : 0;

  return {
    recommendedFormFactor,
    baselineGpuCount,
    vramFloorGb,
    estimatedBaselineTokensPerSec: baselineGpuCount * baselineTokPerGpu,
    recommendKvCacheTier,
    recommendedKvCacheTb,
    recommendParallelTier,
    recommendedParallelTb,
    notes,
  };
}

import type {
  SizingDirectionMode,
  SpatialTopologyType,
  WorkloadRegimeType,
} from './pursuitTypes';

export type ModelProfileId =
  | 'fast_structured'
  | 'conversational_rag'
  | 'long_context_audit'
  | 'deep_reasoning_agentic';

export interface ModelSelectorDistribution {
  fastStructuredPct: number;
  conversationalRagPct: number;
  longContextAuditPct: number;
  deepReasoningAgenticPct: number;
}

export interface AasServiceMix {
  bareMetalGpuAasPct: number;
  fineTuningAasPct: number;
  serverlessMaasPct: number;
  agenticRagAasPct: number;
}

export interface EdgeClassicalMlProfile {
  fleetContainerCount: number;
  sensorIngressGbpsPerPod: number;
  latencyCeilingMs: number;
  offlineRingBufferHours: number;
  maxItPowerKwPerPod: number;
  ambientTempRangeLabel: string;
  hubRetrainNodes: number;
}

export interface NamedUseCaseWorkload {
  id: string;
  name: string;
  profileId: ModelProfileId;
  peakConcurrentSessions: number;
  avgContextTokens: number;
  agentStepsPerTask: number;
  toolWaitDwellSec: number;
  corpusTb: number;
  targetTtftMs: number;
}

export interface StrategyWorkloadInput {
  sizingDirection: SizingDirectionMode;
  workloadRegime: WorkloadRegimeType;
  spatialTopology: SpatialTopologyType;
  contractHorizonYears: number;
  totalPeakConcurrentSessions: number;
  avgAgentStepsPerTask: number;
  toolWaitDwellSec: number;
  corpusSizeTb: number;
  requiresCoherentSmpMemory: boolean;
  targetItEnvelopeMw: number;
  targetUtilizationPct: number;
  aasMix: AasServiceMix;
  modelSelector: ModelSelectorDistribution;
  edgeFleet: EdgeClassicalMlProfile;
  namedWorkloads: NamedUseCaseWorkload[];
}

export interface ComputePoolAllocation {
  poolId:
    | 'pool_rack_scale_liquid_hbm'
    | 'pool_modular_hbm'
    | 'pool_pcie_gddr7_inference'
    | 'pool_rugged_simd_edge'
    | 'pool_smp_and_agentic_cpu';
  poolLabel: string;
  targetHardwareClass: string;
  unitCount: number;
  unitLabel: string;
  estimatedItPowerKw: number;
  estimatedHbmOrRamTb: number;
  recommendedFabricClass: string;
  rationale: string;
}

export interface StrategyWorkloadMandateResult {
  sizingDirection: SizingDirectionMode;
  workloadRegime: WorkloadRegimeType;
  normalizedModelSelector: ModelSelectorDistribution;
  normalizedAasMix: AasServiceMix;
  pools: ComputePoolAllocation[];
  totalAccelerators: number;
  totalEstimatedItKw: number;
  totalFacilityGridMwEst: number;
  totalResidentKvCacheGb: number;
  agenticKvAmplificationFactor: number;
  requiresDisaggregatedPrefillDecode: boolean;
  requiresWarmKvOffloadTier: boolean;
  recommendedG35KvStorageTb: number;
  recommendedG4CorpusStorageTb: number;
  throughputLabel: string;
  throughputValue: string;
  throughputHonestyBadge: 'WORKLOAD_DERIVED' | 'REFERENCE_BENCHMARK' | 'REALTIME_DETERMINISTIC';
  headlineSummary: string;
  primaryTradeOff: string;
  openAssumptions: string[];
  handoffBriefForWaveB1: string;
  deepDiveEquationsText: string;
}

export interface ModelSelectorProfileMeta {
  id: ModelProfileId;
  title: string;
  horizonTag: string;
  regimeTag: string;
  typicalModels: string;
  primaryBottleneck: string;
  optimalHardware: string;
  kvGbPerSession: number;
  gpusPer100Sessions: number;
  kwPerGpu: number;
  hbmGbPerGpu: number;
}

export const MODEL_SELECTOR_PROFILES: ModelSelectorProfileMeta[] = [
  {
    id: 'fast_structured',
    title: 'Fast Structured & Edge SLMs',
    horizonTag: 'Short Horizon (≤8k)',
    regimeTag: 'Deterministic Output',
    typicalModels: '3B–14B SLMs, OCR/ASR encoders, SQL/schema routers',
    primaryBottleneck: 'Cost-per-Watt & throughput efficiency (FP8/BF16)',
    optimalHardware: 'PCIe GDDR7 Inference Servers (e.g. 8× RTX PRO 6000 96 GB)',
    kvGbPerSession: 0.35,
    gpusPer100Sessions: 3,
    kwPerGpu: 0.65,
    hbmGbPerGpu: 96,
  },
  {
    id: 'conversational_rag',
    title: 'Conversational & Standard RAG',
    horizonTag: 'Short Horizon (≤16k)',
    regimeTag: 'Open Generation',
    typicalModels: '32B–70B Dense or 120B MoE (~16B active)',
    primaryBottleneck: 'HBM decode memory bandwidth (<25ms TPOT)',
    optimalHardware: '4-GPU NVL4 / 8-GPU HGX Modular HBM Servers',
    kvGbPerSession: 2.2,
    gpusPer100Sessions: 10,
    kwPerGpu: 1.55,
    hbmGbPerGpu: 192,
  },
  {
    id: 'long_context_audit',
    title: 'Long-Context Audit & Analytics',
    horizonTag: 'Long Horizon (64k–256k)',
    regimeTag: 'Verifiable / Structured',
    typicalModels: '70B–400B Long-Context (BF16/FP8 strict fidelity)',
    primaryBottleneck: 'Prefill FLOPs + resident HBM capacity + G3.5 KV tier',
    optimalHardware: 'High-HBM Blades (288–432 GB) + G3.5 NVMe KV + optional SMP',
    kvGbPerSession: 22.0,
    gpusPer100Sessions: 30,
    kwPerGpu: 1.85,
    hbmGbPerGpu: 288,
  },
  {
    id: 'deep_reasoning_agentic',
    title: 'Deep Reasoning & Multi-Step Agents',
    horizonTag: 'Long Horizon (64k–256k+)',
    regimeTag: 'Reasoning & Tool Loops',
    typicalModels: 'Frontier Reasoning MoE (400B–1T+ total / 32B–64B active)',
    primaryBottleneck: 'Scale-up NVLink Expert Parallelism + KV dwell during tool calls',
    optimalHardware: 'Rack-Scale Liquid Domains (265 kW W40 / NVL72) + Disaggregated P/D',
    kvGbPerSession: 32.0,
    gpusPer100Sessions: 66,
    kwPerGpu: 2.25,
    hbmGbPerGpu: 288,
  },
];

export function normalizeModelSelector(
  dist: ModelSelectorDistribution
): ModelSelectorDistribution {
  const a = Math.max(0, dist.fastStructuredPct);
  const b = Math.max(0, dist.conversationalRagPct);
  const c = Math.max(0, dist.longContextAuditPct);
  const d = Math.max(0, dist.deepReasoningAgenticPct);
  const total = a + b + c + d;
  if (total <= 0) {
    return {
      fastStructuredPct: 20,
      conversationalRagPct: 40,
      longContextAuditPct: 20,
      deepReasoningAgenticPct: 20,
    };
  }
  const p1 = Math.round((a / total) * 100);
  const p2 = Math.round((b / total) * 100);
  const p3 = Math.round((c / total) * 100);
  const p4 = Math.max(0, 100 - p1 - p2 - p3);
  return {
    fastStructuredPct: p1,
    conversationalRagPct: p2,
    longContextAuditPct: p3,
    deepReasoningAgenticPct: p4,
  };
}

export function normalizeAasMix(mix: AasServiceMix): AasServiceMix {
  const a = Math.max(0, mix.bareMetalGpuAasPct);
  const b = Math.max(0, mix.fineTuningAasPct);
  const c = Math.max(0, mix.serverlessMaasPct);
  const d = Math.max(0, mix.agenticRagAasPct);
  const total = a + b + c + d;
  if (total <= 0) {
    return {
      bareMetalGpuAasPct: 40,
      fineTuningAasPct: 15,
      serverlessMaasPct: 25,
      agenticRagAasPct: 20,
    };
  }
  const p1 = Math.round((a / total) * 100);
  const p2 = Math.round((b / total) * 100);
  const p3 = Math.round((c / total) * 100);
  const p4 = Math.max(0, 100 - p1 - p2 - p3);
  return {
    bareMetalGpuAasPct: p1,
    fineTuningAasPct: p2,
    serverlessMaasPct: p3,
    agenticRagAasPct: p4,
  };
}

export function evaluateStrategyWorkloadPhysics(
  input: StrategyWorkloadInput
): StrategyWorkloadMandateResult {
  const ms = normalizeModelSelector(input.modelSelector);
  const aas = normalizeAasMix(input.aasMix);
  const pools: ComputePoolAllocation[] = [];
  const openAssumptions: string[] = [];

  if (
    input.sizingDirection === 'fleet_unit_x_sites' ||
    input.workloadRegime === 'classical_ml_realtime' ||
    input.spatialTopology === 'mobile_relocatable_fleet'
  ) {
    const f = input.edgeFleet;
    const pods = Math.max(1, Math.round(f.fleetContainerCount));
    const subMsStrict = f.latencyCeilingMs <= 1.0;
    const cpuNodesPerPod = subMsStrict ? 4 : 2;
    const accelPerPod = subMsStrict ? 4 : 2;
    const itKwPerPod = Math.min(f.maxItPowerKwPerPod, subMsStrict ? 15.5 : 11.2);
    const totalItKw = Math.round(pods * itKwPerPod);
    const ringBufferTbPerPod = Math.max(
      4,
      Math.ceil((f.sensorIngressGbpsPerPod * 3600 * f.offlineRingBufferHours) / 8000 / 2.5)
    );
    const totalFleetStorageTb = pods * ringBufferTbPerPod;

    pools.push({
      poolId: 'pool_rugged_simd_edge',
      poolLabel: 'Ruggedized Real-Time Edge Compute Pods',
      targetHardwareClass: subMsStrict
        ? 'High-Clock Dual-Socket SIMD + FPGA / Low-Latency PCIe Accelerators (MIL-STD-810H)'
        : 'Rugged High-Clock x86 SIMD + Discrete Low-Power PCIe Accelerators',
      unitCount: pods * accelPerPod,
      unitLabel: `Edge Accelerators (${pods} pods × ${accelPerPod})`,
      estimatedItPowerKw: totalItKw,
      estimatedHbmOrRamTb: Number((pods * cpuNodesPerPod * 0.512).toFixed(1)),
      recommendedFabricClass: `Deterministic ${f.sensorIngressGbpsPerPod} Gbps Local Sensor I/O + IEEE-1588 PTP + Dual 5G/SATCOM`,
      rationale: `Zero LLM HBM overhead — local deterministic inference guarantees <= ${f.latencyCeilingMs} ms p99.9 inside each sealed container.`,
    });

    if (f.hubRetrainNodes > 0 || input.spatialTopology === 'hub_and_spoke') {
      const hubGpus = Math.max(8, f.hubRetrainNodes * 8);
      pools.push({
        poolId: 'pool_modular_hbm',
        poolLabel: 'Regional Retraining & Telemetry Hub Pool',
        targetHardwareClass: '8-GPU Modular HBM Servers (Air / RDHX)',
        unitCount: hubGpus,
        unitLabel: 'Regional Hub GPUs',
        estimatedItPowerKw: Math.round(hubGpus * 1.45),
        estimatedHbmOrRamTb: Number(((hubGpus * 192) / 1024).toFixed(1)),
        recommendedFabricClass: '400G RoCEv2 Intra-Hub + Pull-Based Signed GitOps Sync',
        rationale: 'Ingests field telemetry batches when pods reconnect to retrain classical & compact CV models.',
      });
    }

    const sumItKw = pools.reduce((a, p) => a + p.estimatedItPowerKw, 0);
    const totalAccel = pools.reduce((a, p) => a + p.unitCount, 0);
    const gridMw = Number(((sumItKw * 1.28) / 1000).toFixed(2));

    if (f.latencyCeilingMs <= 1.0) {
      openAssumptions.push(
        `Sub-millisecond target (${f.latencyCeilingMs} ms) triggers deterministic FPGA / pinned-core RTOS path; confirm sensor bus interface (10/25GbE vs optical).`
      );
    }

    return {
      sizingDirection: 'fleet_unit_x_sites',
      workloadRegime: 'classical_ml_realtime',
      normalizedModelSelector: ms,
      normalizedAasMix: aas,
      pools,
      totalAccelerators: totalAccel,
      totalEstimatedItKw: sumItKw,
      totalFacilityGridMwEst: gridMw,
      totalResidentKvCacheGb: 0,
      agenticKvAmplificationFactor: 1.0,
      requiresDisaggregatedPrefillDecode: false,
      requiresWarmKvOffloadTier: false,
      recommendedG35KvStorageTb: 0,
      recommendedG4CorpusStorageTb: totalFleetStorageTb,
      throughputLabel: 'DETERMINISTIC ACTUATION SLA',
      throughputValue: `<= ${f.latencyCeilingMs} ms p99.9 · ${f.sensorIngressGbpsPerPod} Gbps/pod`,
      throughputHonestyBadge: 'REALTIME_DETERMINISTIC',
      headlineSummary: `${pods} × Autonomous Real-Time Classical-ML Pods (${itKwPerPod} kW/pod · ${sumItKw} kW fleet IT)`,
      primaryTradeOff: `Eliminated central liquid-cooled HBM racks in favor of ${pods} sealed DX/conduction edge pods (${ringBufferTbPerPod} TB local NVMe ring buffer each) to hit <= ${f.latencyCeilingMs} ms without WAN dependency.`,
      openAssumptions,
      handoffBriefForWaveB1: `Wave B1 Mandate [Fleet Unit × ${pods}]: ${totalAccel} rugged edge accelerators across ${pods} pods (${itKwPerPod} kW/pod, ${ringBufferTbPerPod} TB offline NVMe buffer/pod, <= ${f.latencyCeilingMs} ms p99.9, ${f.ambientTempRangeLabel}).`,
      deepDiveEquationsText: [
        `// Role 4 — Deterministic Real-Time Classical-ML Fleet Physics`,
        `Fleet_Units           = ${pods} rugged containers (${input.contractHorizonYears}-Yr field sustainment)`,
        `Latency_Ceiling_p99.9 = ${f.latencyCeilingMs} ms -> ${subMsStrict ? 'Pinned-Core SIMD + FPGA Path' : 'High-Clock SIMD + PCIe Path'}`,
        `Per_Pod_IT_Load       = ${itKwPerPod} kW (capped <= ${f.maxItPowerKwPerPod} kW sealed DX envelope)`,
        `Local_Ring_Buffer     = ceil(${f.sensorIngressGbpsPerPod} Gbps * 3600 * ${f.offlineRingBufferHours}h / 8000 / 2.5) = ${ringBufferTbPerPod} TB NVMe/pod`,
        `Total_Fleet_IT_Power  = ${sumItKw} kW (~${gridMw} MW aggregate genset/pad demand @ PUE 1.28)`,
      ].join('\n'),
    };
  }

  if (
    input.sizingDirection === 'top_down_envelope' ||
    input.workloadRegime === 'multi_tenant_aas'
  ) {
    const totalItKw = Math.max(500, Math.round(input.targetItEnvelopeMw * 1000));
    const bmShare = (aas.bareMetalGpuAasPct + aas.fineTuningAasPct) / 100;
    const maasShare = aas.serverlessMaasPct / 100;
    const agentShare = aas.agenticRagAasPct / 100;

    // Reserve storage + fabric + CPU sandboxes STRICTLY INSIDE the sanctioned MW IT envelope
    const managedShare = maasShare + agentShare;
    const cpuSandboxKw = Math.max(44, Math.round(totalItKw * (0.035 + agentShare * 0.065)));
    const reservedStorageAndNetKw = Math.max(60, Math.round(totalItKw * 0.085));
    const computePowerBudgetKw = Math.max(265, totalItKw - cpuSandboxKw - reservedStorageAndNetKw);

    const gddr7PowerKw = Math.round(
      computePowerBudgetKw * managedShare * (ms.fastStructuredPct / 100)
    );
    const modularHbmPowerKw = Math.round(
      computePowerBudgetKw * managedShare * (ms.conversationalRagPct / 100)
    );
    const liquidRackPowerKw = Math.max(
      265,
      computePowerBudgetKw - gddr7PowerKw - modularHbmPowerKw
    );

    // Floor rack count so total compute + storage never breaches the sanctioned MW ceiling
    const liquidRacks = Math.max(1, Math.floor(liquidRackPowerKw / 265));
    const liquidGpus = liquidRacks * 120;
    const modularGpus =
      modularHbmPowerKw >= 12 ? Math.max(8, Math.floor(modularHbmPowerKw / 1.55 / 8) * 8) : 0;
    const gddr7Gpus =
      gddr7PowerKw >= 6 ? Math.max(8, Math.floor(gddr7PowerKw / 0.65 / 8) * 8) : 0;
    const cpuNodes = Math.max(4, Math.round(cpuSandboxKw / 2.2));

    pools.push({
      poolId: 'pool_rack_scale_liquid_hbm',
      poolLabel: 'Pool 1 · Rack-Scale Liquid HBM Pods (BM-GPUaaS + Frontier Reasoning)',
      targetHardwareClass: 'Flagship 265 kW Warm-Water Integrated-CDU Racks (120 GPUs/rack)',
      unitCount: liquidGpus,
      unitLabel: `HBM GPUs (${liquidRacks} racks)`,
      estimatedItPowerKw: liquidRacks * 265,
      estimatedHbmOrRamTb: Number(((liquidGpus * 288) / 1024).toFixed(1)),
      recommendedFabricClass:
        bmShare >= 0.45
          ? '1:1 Non-Blocking 8-Rail 800G XDR / Spectrum-X (Bare-Metal PKey/VRF Isolation)'
          : '4-Rail Balanced 800G RoCEv2 Disaggregated Prefill/Decode',
      rationale: `Absorbs ${aas.bareMetalGpuAasPct + aas.fineTuningAasPct}% bare-metal/training + ${ms.longContextAuditPct + ms.deepReasoningAgenticPct}% long-context/agentic Model Selector share.`,
    });

    if (modularGpus > 0) {
      pools.push({
        poolId: 'pool_modular_hbm',
        poolLabel: 'Pool 2 · Modular HBM Inference Servers (Conversational MaaS)',
        targetHardwareClass: '8-GPU HGX / 4-GPU NVL4 Modular HBM Nodes',
        unitCount: modularGpus,
        unitLabel: `Modular HBM GPUs (${Math.ceil(modularGpus / 8)} nodes)`,
        estimatedItPowerKw: Math.round(modularGpus * 1.55),
        estimatedHbmOrRamTb: Number(((modularGpus * 192) / 1024).toFixed(1)),
        recommendedFabricClass: '4-Rail 400G/800G RoCEv2 Serving Fabric',
        rationale: `Serves ${ms.conversationalRagPct}% conversational & standard RAG token traffic at high decode bandwidth.`,
      });
    }

    if (gddr7Gpus > 0) {
      pools.push({
        poolId: 'pool_pcie_gddr7_inference',
        poolLabel: 'Pool 3 · High-Density PCIe GDDR7 Value Inference (SLM / OCR / Voice)',
        targetHardwareClass: '8× RTX PRO 6000 Blackwell 96 GB PCIe Servers',
        unitCount: gddr7Gpus,
        unitLabel: `GDDR7 GPUs (${Math.ceil(gddr7Gpus / 8)} servers)`,
        estimatedItPowerKw: Math.round(gddr7Gpus * 0.65),
        estimatedHbmOrRamTb: Number(((gddr7Gpus * 96) / 1024).toFixed(1)),
        recommendedFabricClass: '200G/400G North-South Serving + API Metering DPU',
        rationale: `Maximizes tokens/Watt for ${ms.fastStructuredPct}% fast structured SLMs without burning HBM CapEx.`,
      });
    }

    pools.push({
      poolId: 'pool_smp_and_agentic_cpu',
      poolLabel: 'Pool 4 · Agentic Sandbox CPUs, Vector Ingestion & Control Plane',
      targetHardwareClass: 'High-Core Dual-Socket x86 Sandbox & Gateway Nodes (2 TB DDR5)',
      unitCount: cpuNodes,
      unitLabel: 'CPU Sandbox / Control Nodes',
      estimatedItPowerKw: cpuSandboxKw,
      estimatedHbmOrRamTb: Number((cpuNodes * 2.0).toFixed(1)),
      recommendedFabricClass: 'Isolated North-South Tenant VRF + RDMA KV Offload Plane',
      rationale: `Executes untrusted tool/code sandboxes and RAG indexing for ${aas.agenticRagAasPct}% Agentic-aaS mix.`,
    });

    const totalGpus = liquidGpus + modularGpus + gddr7Gpus;
    const sumItKw = pools.reduce((a, p) => a + p.estimatedItPowerKw, 0);
    const kvOffloadTb = Math.max(120, Math.round(managedShare * totalGpus * 0.35 + agentShare * totalGpus * 0.85));
    const corpusStorageTb = Math.max(500, Math.round(input.targetItEnvelopeMw * 380));
    const gridMw = Number(((sumItKw * 1.15) / 1000).toFixed(2));
    const refBillionTokPerMonth = Math.round(
      (liquidGpus * 0.45 + modularGpus * 0.38 + gddr7Gpus * 0.22) * (input.targetUtilizationPct / 100) * 1.6
    );

    openAssumptions.push(
      `Reference yield (${refBillionTokPerMonth.toLocaleString()}B tok/month @ ${input.targetUtilizationPct}% util) depends on tenant Model Selector adoption and FP8/FP4 mix.`
    );

    return {
      sizingDirection: 'top_down_envelope',
      workloadRegime: 'multi_tenant_aas',
      normalizedModelSelector: ms,
      normalizedAasMix: aas,
      pools,
      totalAccelerators: totalGpus,
      totalEstimatedItKw: sumItKw,
      totalFacilityGridMwEst: gridMw,
      totalResidentKvCacheGb: Math.round(kvOffloadTb * 64),
      agenticKvAmplificationFactor: Number((1 + agentShare * 8.5).toFixed(1)),
      requiresDisaggregatedPrefillDecode: managedShare >= 0.35,
      requiresWarmKvOffloadTier: agentShare >= 0.15 || ms.longContextAuditPct + ms.deepReasoningAgenticPct >= 30,
      recommendedG35KvStorageTb: kvOffloadTb,
      recommendedG4CorpusStorageTb: corpusStorageTb,
      throughputLabel: 'REFERENCE FACTORY CAPACITY BENCHMARK',
      throughputValue: `~${refBillionTokPerMonth.toLocaleString()}B tok/mo (${input.targetUtilizationPct}% util)`,
      throughputHonestyBadge: 'REFERENCE_BENCHMARK',
      headlineSummary: `${input.targetItEnvelopeMw} MW IT AI Factory → ${totalGpus.toLocaleString()} Mixed GPUs (${liquidRacks} Liquid Racks + ${Math.ceil((modularGpus + gddr7Gpus) / 8)} Modular/PCIe Servers)`,
      primaryTradeOff: `Allocated ${(bmShare * 100).toFixed(0)}% of ${input.targetItEnvelopeMw} MW to contiguous non-blocking liquid pods for Bare-Metal/Training while shifting ${(ms.fastStructuredPct * managedShare).toFixed(0)}% of serving load onto PCIe GDDR7 to improve ROI payback.`,
      openAssumptions,
      handoffBriefForWaveB1: `Wave B1 Mandate [Top-Down ${input.targetItEnvelopeMw} MW AIF]: ${liquidGpus} rack-scale liquid GPUs (${liquidRacks}×265kW), ${modularGpus} modular HBM GPUs, ${gddr7Gpus} PCIe GDDR7 GPUs, ${cpuNodes} CPU sandbox nodes, ${kvOffloadTb} TB G3.5 KV tier.`,
      deepDiveEquationsText: [
        `// Role 4 — Top-Down Commercial AI Factory Envelope Physics`,
        `Target_IT_Envelope     = ${input.targetItEnvelopeMw} MW (${totalItKw} kW) | Horizon = ${input.contractHorizonYears} Yrs`,
        `aaS_Split              = BM-GPUaaS ${aas.bareMetalGpuAasPct}% | FT-aaS ${aas.fineTuningAasPct}% | MaaS ${aas.serverlessMaasPct}% | Agentic-aaS ${aas.agenticRagAasPct}%`,
        `Model_Selector_Mix     = Fast ${ms.fastStructuredPct}% | Conv ${ms.conversationalRagPct}% | LongAudit ${ms.longContextAuditPct}% | Reasoning ${ms.deepReasoningAgenticPct}%`,
        `Pool_1_Liquid_HBM      = ${liquidRacks} racks × 265 kW = ${liquidGpus} GPUs`,
        `Pool_2_Modular_HBM     = ${modularGpus} GPUs | Pool_3_PCIe_GDDR7 = ${gddr7Gpus} GPUs | CPU_Sandboxes = ${cpuNodes} nodes`,
        `G3.5_KV_Offload_Tier   = ${kvOffloadTb} TB (3-DWPD RDMA NVMe) | Est_Grid_Demand = ${gridMw} MW @ PUE 1.15`,
      ].join('\n'),
    };
  }

  const peakSessions = Math.max(20, Math.round(input.totalPeakConcurrentSessions));
  const sFast = Math.round((peakSessions * ms.fastStructuredPct) / 100);
  const sConv = Math.round((peakSessions * ms.conversationalRagPct) / 100);
  const sAudit = Math.round((peakSessions * ms.longContextAuditPct) / 100);
  const sAgent = Math.max(0, peakSessions - sFast - sConv - sAudit);

  const stepFactor = Math.max(1, Math.min(4.5, 1 + (input.avgAgentStepsPerTask - 1) * 0.085));
  const dwellKvMultiplier = Math.max(1, 1 + input.toolWaitDwellSec * 0.14);
  const agenticAmp = Number((stepFactor * dwellKvMultiplier).toFixed(2));

  const gddr7Gpus = sFast > 0 ? Math.max(4, Math.ceil(((sFast / 100) * 3.5) / 4) * 4) : 0;
  const modularHbmGpus = sConv > 0 ? Math.max(8, Math.ceil(((sConv / 100) * 11) / 8) * 8) : 0;
  const auditHbmGpus = sAudit > 0 ? Math.max(8, Math.ceil(((sAudit / 100) * 32) / 8) * 8) : 0;
  const agenticLiquidGpus =
    sAgent > 0 ? Math.max(16, Math.ceil(((sAgent / 100) * 58 * Math.min(2.2, stepFactor * 0.72)) / 8) * 8) : 0;

  const totalRackScaleGpus = auditHbmGpus + agenticLiquidGpus;
  const rackScaleRacks = totalRackScaleGpus > 0 ? Math.max(1, Math.ceil(totalRackScaleGpus / 120)) : 0;

  const kvFastGb = sFast * 0.35;
  const kvConvGb = sConv * 2.2;
  const kvAuditGb = sAudit * 22.0;
  const kvAgentGb = sAgent * 32.0 * dwellKvMultiplier;
  const totalResidentKvGb = Math.round(kvFastGb + kvConvGb + kvAuditGb + kvAgentGb);
  const needsWarmKv = totalResidentKvGb > 1200 || sAgent + sAudit >= 40;
  const needsDisaggPd = sAgent >= 30 || ms.deepReasoningAgenticPct >= 20;
  const g35KvTb = needsWarmKv ? Math.max(32, Math.ceil((totalResidentKvGb * 4) / 1024 / 16) * 16) : 0;
  const g4CorpusTb = Math.max(100, Math.round(input.corpusSizeTb * 2.4));

  if (totalRackScaleGpus > 0) {
    pools.push({
      poolId: 'pool_rack_scale_liquid_hbm',
      poolLabel: 'Pool 1 · Rack-Scale Liquid HBM (Long-Context Audit + Reasoning Agents)',
      targetHardwareClass: 'Flagship 265 kW Warm-Water Integrated-CDU Blades (288 GB HBM/GPU)',
      unitCount: totalRackScaleGpus,
      unitLabel: `HBM GPUs (${rackScaleRacks} rack${rackScaleRacks > 1 ? 's' : ''})`,
      estimatedItPowerKw: Math.round(totalRackScaleGpus * 2.15),
      estimatedHbmOrRamTb: Number(((totalRackScaleGpus * 288) / 1024).toFixed(1)),
      recommendedFabricClass: needsDisaggPd
        ? '4-Rail 800G RoCEv2 / XDR with Disaggregated Prefill-Decode Pools'
        : '4-Rail 800G Balanced Fabric',
      rationale: `Handles ${sAudit} long-context audit + ${sAgent} multi-step agentic sessions (${input.avgAgentStepsPerTask} steps/task, ${input.toolWaitDwellSec}s tool dwell -> ${Math.round(kvAuditGb + kvAgentGb).toLocaleString()} GB KV pressure).`,
    });
  }

  if (modularHbmGpus > 0) {
    pools.push({
      poolId: 'pool_modular_hbm',
      poolLabel: 'Pool 2 · Modular HBM Serving Nodes (Conversational & Multilingual RAG)',
      targetHardwareClass: '4-GPU NVL4 / 8-GPU HGX Modular HBM Servers',
      unitCount: modularHbmGpus,
      unitLabel: `Modular HBM GPUs (${Math.ceil(modularHbmGpus / 8)} nodes)`,
      estimatedItPowerKw: Math.round(modularHbmGpus * 1.55),
      estimatedHbmOrRamTb: Number(((modularHbmGpus * 192) / 1024).toFixed(1)),
      recommendedFabricClass: '400G RoCEv2 East-West Serving + G4 RAG Storage',
      rationale: `Delivers low-TPOT decode bandwidth for ${sConv} concurrent multilingual citizen & copilot sessions.`,
    });
  }

  if (gddr7Gpus > 0) {
    pools.push({
      poolId: 'pool_pcie_gddr7_inference',
      poolLabel: 'Pool 3 · PCIe GDDR7 Value Inference (Fast Structured, OCR & Voice)',
      targetHardwareClass: '8× RTX PRO 6000 Blackwell 96 GB PCIe Servers',
      unitCount: gddr7Gpus,
      unitLabel: `GDDR7 GPUs (${Math.ceil(gddr7Gpus / 8)} server${gddr7Gpus > 8 ? 's' : ''})`,
      estimatedItPowerKw: Math.round(gddr7Gpus * 0.65),
      estimatedHbmOrRamTb: Number(((gddr7Gpus * 96) / 1024).toFixed(1)),
      recommendedFabricClass: '100G/200G North-South API & ASR/TTS Ingress',
      rationale: `Offloads ${sFast} high-frequency structured SLM/OCR/voice calls away from expensive liquid HBM.`,
    });
  }

  const sandboxCpuCount = Math.max(4, Math.ceil(sAgent / 25) + 4);
  const smpCount = input.requiresCoherentSmpMemory ? 2 : 0;
  pools.push({
    poolId: 'pool_smp_and_agentic_cpu',
    poolLabel:
      smpCount > 0
        ? 'Pool 4 · 16-Socket Coherent SMP Supernodes + Agentic CPU Sandboxes'
        : 'Pool 4 · Agentic Tool Sandboxes, RAG Ingestion & HA Control Plane',
    targetHardwareClass:
      smpCount > 0
        ? `${smpCount}× 16-Socket Coherent SMP (64 TB DDR5 each) + ${sandboxCpuCount} Dual-Socket Sandbox Nodes`
        : `${sandboxCpuCount}× Dual-Socket x86 Sandbox & Ingestion Nodes (2 TB DDR5)`,
    unitCount: sandboxCpuCount + smpCount,
    unitLabel: smpCount > 0 ? `${smpCount} SMP + ${sandboxCpuCount} CPU Nodes` : `${sandboxCpuCount} CPU Nodes`,
    estimatedItPowerKw: Math.round(smpCount * 16 + sandboxCpuCount * 2.2),
    estimatedHbmOrRamTb: Number((smpCount * 64 + sandboxCpuCount * 2).toFixed(1)),
    recommendedFabricClass: 'RDMA Storage + Isolated North-South Enclave Control Plane',
    rationale:
      smpCount > 0
        ? 'Provides single coherent 64 TB RAM image for geospatial/graph fusion plus sandboxed agent execution.'
        : 'Hosts agent tool execution sandboxes, vector ingestion, and sovereign HA control plane.',
  });

  const totalGpus = totalRackScaleGpus + modularHbmGpus + gddr7Gpus;
  const sumItKw = pools.reduce((a, p) => a + p.estimatedItPowerKw, 0);
  const gridMw = Number(((sumItKw * 1.15) / 1000).toFixed(2));
  const derivedInteractiveTokSec = Math.round(
    sFast * 55 + sConv * 38 + sAudit * 26 + sAgent * 44
  );
  const hasNamed = input.namedWorkloads.length > 0;

  if (!hasNamed) {
    openAssumptions.push(
      'Using Model Selector profile weights until named agency use-case rows are finalized.'
    );
  }
  if (input.requiresCoherentSmpMemory) {
    openAssumptions.push(
      'Included 2× 16-Socket Coherent SMP supernodes (64 TB DDR5 each) for in-memory graph/geospatial workloads.'
    );
  }

  return {
    sizingDirection: 'bottom_up_demand',
    workloadRegime: sAgent > 0 ? 'agentic_multistep' : 'llm_moe_frontier',
    normalizedModelSelector: ms,
    normalizedAasMix: aas,
    pools,
    totalAccelerators: totalGpus,
    totalEstimatedItKw: sumItKw,
    totalFacilityGridMwEst: gridMw,
    totalResidentKvCacheGb: totalResidentKvGb,
    agenticKvAmplificationFactor: agenticAmp,
    requiresDisaggregatedPrefillDecode: needsDisaggPd,
    requiresWarmKvOffloadTier: needsWarmKv,
    recommendedG35KvStorageTb: g35KvTb,
    recommendedG4CorpusStorageTb: g4CorpusTb,
    throughputLabel: hasNamed
      ? 'WORKLOAD-DERIVED INTERACTIVE GOODPUT'
      : 'REFERENCE CAPACITY BENCHMARK (PENDING USE CASES)',
    throughputValue: `${derivedInteractiveTokSec.toLocaleString()} tok/s (${peakSessions} peak sessions)`,
    throughputHonestyBadge: hasNamed ? 'WORKLOAD_DERIVED' : 'REFERENCE_BENCHMARK',
    headlineSummary: `${peakSessions} Peak Sessions → ${totalGpus} Heterogeneous GPUs (${sumItKw} kW IT · ~${gridMw} MW Grid)`,
    primaryTradeOff: `Split compute across ${pools.length} specialized pools instead of one monolithic SKU: offloading ${ms.fastStructuredPct}% fast structured traffic to PCIe GDDR7 while reserving liquid HBM + ${g35KvTb} TB G3.5 KV cache for ${ms.longContextAuditPct + ms.deepReasoningAgenticPct}% long-context & agentic sessions.`,
    openAssumptions,
    handoffBriefForWaveB1: `Wave B1 Mandate [${peakSessions} Peak Sessions · ${input.contractHorizonYears}-Yr]: ${totalRackScaleGpus} rack-scale liquid GPUs, ${modularHbmGpus} modular HBM GPUs, ${gddr7Gpus} PCIe GDDR7 GPUs${smpCount > 0 ? `, ${smpCount}× 16-Socket SMP` : ''}, ${g35KvTb} TB G3.5 KV offload, ${g4CorpusTb} TB G4 corpus storage.`,
    deepDiveEquationsText: [
      `// Role 4 — Demand-Up Workload Physics & Model Selector Equations`,
      `Peak_Sessions          = ${peakSessions} (Fast: ${sFast} | Conv: ${sConv} | Audit: ${sAudit} | Agentic: ${sAgent})`,
      `Agentic_Amplification  = StepFactor(${stepFactor.toFixed(2)}x for ${input.avgAgentStepsPerTask} steps) × DwellFactor(${dwellKvMultiplier.toFixed(2)}x for ${input.toolWaitDwellSec}s tool wait) = ${agenticAmp}x`,
      `Resident_KV_Pressure   = ${totalResidentKvGb.toLocaleString()} GB -> ${needsWarmKv ? `Mandatory G3.5 RDMA NVMe Offload (${g35KvTb} TB)` : 'Fits in local HBM/DDR5'}`,
      `Heterogeneous_GPUs     = ${totalRackScaleGpus} Liquid HBM + ${modularHbmGpus} Modular HBM + ${gddr7Gpus} PCIe GDDR7 = ${totalGpus} GPUs`,
      `Disagg_Prefill_Decode  = ${needsDisaggPd ? 'REQUIRED (protects interactive TTFT during long reasoning bursts)' : 'Optional'}`,
      `Workload_Goodput_Est   = ${derivedInteractiveTokSec.toLocaleString()} tok/s [${hasNamed ? 'Derived from Named Use Cases' : 'Provisional Benchmark'}]`,
    ].join('\n'),
  };
}

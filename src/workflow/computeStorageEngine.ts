import { evaluateCalculationLedger, type AiFactoryIntakeLedger } from './calculationLedger';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';
import { evaluateStrategyWorkloadPhysics } from './strategyWorkloadEngine';

export type ComputeRackArchitectureId =
  | 'flagship_265kw_w40_cdu'
  | 'nvl72_135kw_liquid'
  | 'rdhx_65kw_modular';

export interface RuntimeOptimizationLadderConfig {
  /** Rung 1 (always baseline): Continuous Batching + PagedAttention */
  continuousBatching: boolean;
  /** Rung 2: FP8 / FP4 quantization for weights & KV cache */
  fp8Fp4Quantization: boolean;
  /** Rung 3: Prefix / RadixAttention prompt caching */
  prefixRadixCaching: boolean;
  /** Rung 4: Speculative decoding (MTP / Eagle-3) */
  speculativeDecoding: boolean;
  /** Rung 5: Disaggregated Prefill / Decode serving */
  disaggregatedPrefillDecode: boolean;
  /** Rung 6: G3.5 RDMA NVMe warm KV-cache offload */
  warmKvRdmaOffload: boolean;
}

export interface ComputeStorageDesignInput {
  rackArchitecture: ComputeRackArchitectureId;
  /** N+k hardware spare reserve percentage (0, 5, 10) */
  spareReservePct: number;
  /** Storage raw-to-usable erasure / RAID overhead factor */
  storageResiliencyFactor: number;
  /** Target G4 parallel filesystem read/write throughput per GPU (GB/s) */
  g4BandwidthGbPerGpu: number;
  /** Cold/Archive G5 object store multiplier over sovereign corpus */
  g5ArchiveMultiplier: number;
  runtimeLadder: RuntimeOptimizationLadderConfig;
}

export interface RackElevationSlot {
  uRange: string;
  uHeight: number;
  label: string;
  subsystem: 'compute' | 'switch' | 'cdu_power' | 'storage' | 'spare';
  powerKw: number;
}

export interface ComputeRackClusterBlock {
  blockId: string;
  title: string;
  skuName: string;
  coolingClass: 'W40 Warm-Water DLC' | 'W30 Direct Liquid' | 'RDHX Hybrid' | 'Air-Cooled' | 'Sealed DX Rugged';
  rackCount: number;
  fractionalFillPct: number;
  uUsedPerRack: number;
  uTotalPerRack: number;
  acceleratorsTotal: number;
  nodesTotal: number;
  itPowerPerRackKw: number;
  totalItPowerKw: number;
  weightPerRackKg: number;
  nicPortsTotal: number;
  nicSpeedLabel: string;
  elevationTemplate: RackElevationSlot[];
}

export interface StorageTierSpec {
  tierCode: 'G1' | 'G2' | 'G3.5' | 'G4' | 'G5';
  tierName: string;
  mediaTech: string;
  usableTb: number;
  rawTb: number;
  aggregateBandwidthGbs: number;
  enduranceSpec: string;
  rdmaPortsRequired: number;
  powerKw: number;
  rackCount: number;
  roleNote: string;
}

export interface RuntimeLadderRungStatus {
  rung: number;
  key: keyof RuntimeOptimizationLadderConfig;
  title: string;
  enabled: boolean;
  throughputLiftPct: number;
  vramReductionPct: number;
  note: string;
}

export interface ComputeStorageDesignResult {
  isEdgeFleet: boolean;
  runtimeRungs: RuntimeLadderRungStatus[];
  effectiveThroughputMultiplier: number;
  effectiveHbmSavingsPct: number;
  baselineAcceleratorsBeforeOpt: number;
  optimizedAcceleratorsAfterOpt: number;
  acceleratorsSavedByRuntime: number;
  spareAcceleratorsAdded: number;
  finalProvisionedAccelerators: number;
  computeBlocks: ComputeRackClusterBlock[];
  storageTiers: StorageTierSpec[];
  totalComputeRacks: number;
  totalStorageRacks: number;
  totalRacksCombined: number;
  totalComputeItKw: number;
  totalStorageItKw: number;
  totalCombinedItKw: number;
  maxRackPointLoadKg: number;
  totalComputeNicPorts: number;
  totalStorageRdmaPorts: number;
  computeHeadline: string;
  storageHeadline: string;
  computeTradeOff: string;
  storageTradeOff: string;
  networkHandoffContract: string;
  mdcHandoffContract: string;
  computeEquationsText: string;
  storageEquationsText: string;
  computeBomRows: Array<{
    slotCode: string;
    subsystem: string;
    spec: string;
    qty: string;
    tier: 'Catalog Tier-1' | 'Advisory Tier-2' | 'Custom ROM Tier-3';
    note: string;
  }>;
  storageBomRows: Array<{
    slotCode: string;
    subsystem: string;
    spec: string;
    qty: string;
    tier: 'Catalog Tier-1' | 'Advisory Tier-2' | 'Custom ROM Tier-3';
    note: string;
  }>;
}

export function createDefaultComputeStorageInput(
  physics?: StrategyWorkloadInput
): ComputeStorageDesignInput {
  const isEdge =
    physics?.sizingDirection === 'fleet_unit_x_sites' ||
    physics?.workloadRegime === 'classical_ml_realtime';
  return {
    rackArchitecture: isEdge ? 'rdhx_65kw_modular' : 'flagship_265kw_w40_cdu',
    spareReservePct: 5,
    storageResiliencyFactor: 1.25,
    g4BandwidthGbPerGpu: 1.8,
    g5ArchiveMultiplier: 3.0,
    runtimeLadder: {
      continuousBatching: true,
      fp8Fp4Quantization: !isEdge,
      prefixRadixCaching: !isEdge,
      speculativeDecoding: !isEdge,
      disaggregatedPrefillDecode:
        !isEdge && (physics?.modelSelector.deepReasoningAgenticPct ?? 15) >= 15,
      warmKvRdmaOffload:
        !isEdge &&
        ((physics?.modelSelector.longContextAuditPct ?? 20) +
          (physics?.modelSelector.deepReasoningAgenticPct ?? 15)) >= 25,
    },
  };
}

export const RACK_ARCHITECTURE_SPECS: Record<
  ComputeRackArchitectureId,
  {
    label: string;
    shortBadge: string;
    gpusPerRack: number;
    kwPerRack: number;
    weightKg: number;
    coolingClass: ComputeRackClusterBlock['coolingClass'];
    skuName: string;
    nicSpeed: string;
    nicsPerGpu: number;
  }
> = {
  flagship_265kw_w40_cdu: {
    label: '265 kW Warm-Water W40 Integrated-CDU Rack (120 GPUs)',
    shortBadge: '265 kW W40 Liquid',
    gpusPerRack: 120,
    kwPerRack: 265,
    weightKg: 2150,
    coolingClass: 'W40 Warm-Water DLC',
    skuName: 'Flagship 265 kW W40 Direct-Liquid Rack (Integrated CDU + NVLink Domain)',
    nicSpeed: '800G XDR / RoCEv2',
    nicsPerGpu: 1,
  },
  nvl72_135kw_liquid: {
    label: '135 kW NVL72 / Helios Liquid Rack (72 GPUs)',
    shortBadge: '135 kW NVL72',
    gpusPerRack: 72,
    kwPerRack: 135,
    weightKg: 1480,
    coolingClass: 'W30 Direct Liquid',
    skuName: 'NVL72 / Helios 72-GPU Coherent Liquid Rack (135 kW Manifold)',
    nicSpeed: '800G InfiniBand / Spectrum-X',
    nicsPerGpu: 1,
  },
  rdhx_65kw_modular: {
    label: '65 kW RDHX Hybrid Modular Rack (32 GPUs · 4× 8-GPU Nodes)',
    shortBadge: '65 kW RDHX Modular',
    gpusPerRack: 32,
    kwPerRack: 65,
    weightKg: 1120,
    coolingClass: 'RDHX Hybrid',
    skuName: '4× 8-GPU HGX Modular Nodes in 42U Rear-Door Heat Exchanger Rack',
    nicSpeed: '400G/800G RoCEv2',
    nicsPerGpu: 1,
  },
};

export function evaluateComputeStorageDesign(
  strategyInput: StrategyWorkloadInput,
  designInput: ComputeStorageDesignInput,
  intakeLedger?: AiFactoryIntakeLedger
): ComputeStorageDesignResult {
  const mandate = evaluateStrategyWorkloadPhysics(strategyInput);
  const isEdgeFleet = mandate.sizingDirection === 'fleet_unit_x_sites';
  const ladder = designInput.runtimeLadder;

  // 1. Evaluate 6-Rung Runtime Optimization Ladder
  const runtimeRungs: RuntimeLadderRungStatus[] = [
    {
      rung: 1,
      key: 'continuousBatching',
      title: 'Continuous Batching + PagedAttention',
      enabled: true,
      throughputLiftPct: 0,
      vramReductionPct: 0,
      note: isEdgeFleet
        ? 'Deterministic RTOS pinned-core execution baseline'
        : 'vLLM / SGLang / TensorRT-LLM baseline scheduler',
    },
    {
      rung: 2,
      key: 'fp8Fp4Quantization',
      title: 'FP8 / FP4 Weight & KV Quantization',
      enabled: !isEdgeFleet && ladder.fp8Fp4Quantization,
      throughputLiftPct: !isEdgeFleet && ladder.fp8Fp4Quantization ? 28 : 0,
      vramReductionPct: !isEdgeFleet && ladder.fp8Fp4Quantization ? 35 : 0,
      note: 'Cuts HBM footprint ~35% while keeping BF16/FP8 fidelity on strict audit pools',
    },
    {
      rung: 3,
      key: 'prefixRadixCaching',
      title: 'Prefix / RadixAttention Prompt Caching',
      enabled: !isEdgeFleet && ladder.prefixRadixCaching,
      throughputLiftPct: !isEdgeFleet && ladder.prefixRadixCaching ? 16 : 0,
      vramReductionPct: !isEdgeFleet && ladder.prefixRadixCaching ? 8 : 0,
      note: 'Reuses shared system prompts & RAG document prefixes across turns',
    },
    {
      rung: 4,
      key: 'speculativeDecoding',
      title: 'Speculative Decoding (MTP / Eagle-3)',
      enabled: !isEdgeFleet && ladder.speculativeDecoding,
      throughputLiftPct: !isEdgeFleet && ladder.speculativeDecoding ? 20 : 0,
      vramReductionPct: 0,
      note: 'Accelerates token decode velocity on reasoning and coding bursts',
    },
    {
      rung: 5,
      key: 'disaggregatedPrefillDecode',
      title: 'Disaggregated Prefill / Decode Serving',
      enabled: !isEdgeFleet && ladder.disaggregatedPrefillDecode,
      throughputLiftPct: !isEdgeFleet && ladder.disaggregatedPrefillDecode ? 12 : 0,
      vramReductionPct: 0,
      note: 'Isolates long-prompt prefill spikes from interactive user TPOT latency',
    },
    {
      rung: 6,
      key: 'warmKvRdmaOffload',
      title: 'G3.5 RDMA NVMe Warm KV-Cache Offload',
      enabled: !isEdgeFleet && ladder.warmKvRdmaOffload,
      throughputLiftPct: !isEdgeFleet && ladder.warmKvRdmaOffload ? 10 : 0,
      vramReductionPct: !isEdgeFleet && ladder.warmKvRdmaOffload ? 22 : 0,
      note: 'Evicts idle agent tool-wait KV blocks off HBM onto 3-DWPD RDMA NVMe',
    },
  ];

  const totalLiftPct = runtimeRungs.reduce((a, r) => a + r.throughputLiftPct, 0);
  const effectiveThroughputMultiplier = Number((1 + totalLiftPct / 100).toFixed(2));
  const effectiveHbmSavingsPct = Math.min(
    55,
    runtimeRungs.reduce((a, r) => a + r.vramReductionPct, 0)
  );

  // In Envelope-Down (AI Factory), runtime optimization increases tok/W yield rather than shrinking MW!
  // In Demand-Up (Sovereign DC), runtime optimization directly reduces required GPU count (up to 38% CapEx reduction)!
  const baselineAccels = mandate.totalAccelerators;
  const demandSavingsRatio =
    mandate.sizingDirection === 'bottom_up_demand'
      ? Math.max(0.62, 1 / Math.sqrt(effectiveThroughputMultiplier))
      : 1.0;

  const computeBlocks: ComputeRackClusterBlock[] = [];
  const storageTiers: StorageTierSpec[] = [];
  const rackArch = RACK_ARCHITECTURE_SPECS[designInput.rackArchitecture];
  const spareFactor = 1 + Math.max(0, designInput.spareReservePct) / 100;

  // 2. Translate Multi-Pool Mandate into Physical Rack Blocks & U-Elevations
  if (isEdgeFleet) {
    const pods = Math.max(1, Math.round(strategyInput.edgeFleet.fleetContainerCount));
    const subMs = strategyInput.edgeFleet.latencyCeilingMs <= 1.0;
    const accelPerPod = subMs ? 4 : 2;
    const totalAccelsBase = pods * accelPerPod;
    const sparePods = Math.ceil((pods * designInput.spareReservePct) / 100);
    const totalPodsProvisioned = pods + sparePods;
    const kwPerPod = Math.min(strategyInput.edgeFleet.maxItPowerKwPerPod, subMs ? 15.5 : 11.2);

    computeBlocks.push({
      blockId: 'blk-edge-pods',
      title: `Rugged Mobile Edge Micro-Racks (${pods} Active + ${sparePods} Depot Spares)`,
      skuName: subMs
        ? '18U Shock-Isolated MIL-STD-810H Micro-Rack (2× Dual-SIMD + FPGA/PCIe)'
        : '16U Shock-Isolated MIL-STD-810H Micro-Rack (2× High-Clock SIMD + PCIe)',
      coolingClass: 'Sealed DX Rugged',
      rackCount: totalPodsProvisioned,
      fractionalFillPct: 84,
      uUsedPerRack: subMs ? 16 : 14,
      uTotalPerRack: 18,
      acceleratorsTotal: totalPodsProvisioned * accelPerPod,
      nodesTotal: totalPodsProvisioned * 2,
      itPowerPerRackKw: kwPerPod,
      totalItPowerKw: Math.round(pods * kwPerPod),
      weightPerRackKg: 420,
      nicPortsTotal: pods * 4,
      nicSpeedLabel: `${strategyInput.edgeFleet.sensorIngressGbpsPerPod}G Deterministic Sensor + PTP + Dual 5G/SATCOM`,
      elevationTemplate: [
        { uRange: 'U17-U18', uHeight: 2, label: 'Dual-Path 5G / LEO SATCOM + PTP Grandmaster', subsystem: 'switch', powerKw: 0.6 },
        { uRange: 'U13-U16', uHeight: 4, label: 'Deterministic Sensor Switch & Optical Tap', subsystem: 'switch', powerKw: 1.2 },
        { uRange: 'U07-U12', uHeight: 6, label: subMs ? '2× Pinned-Core SIMD + FPGA Compute Nodes' : '2× Rugged SIMD + PCIe Inference Nodes', subsystem: 'compute', powerKw: Number((kwPerPod - 4.0).toFixed(1)) },
        { uRange: 'U04-U06', uHeight: 3, label: 'FIPS Anti-Tamper NVMe Ring-Buffer Array', subsystem: 'storage', powerKw: 1.2 },
        { uRange: 'U01-U03', uHeight: 3, label: 'LiFePO4 Rugged Ride-Through UPS + PDU', subsystem: 'cdu_power', powerKw: 1.0 },
      ],
    });

    const ringTbPerPod = Math.max(
      4,
      Math.ceil(
        (strategyInput.edgeFleet.sensorIngressGbpsPerPod *
          3600 *
          strategyInput.edgeFleet.offlineRingBufferHours) /
          8000 /
          2.5
      )
    );
    const totalFleetRingUsable = pods * ringTbPerPod;

    storageTiers.push(
      {
        tierCode: 'G1',
        tierName: 'Pinned DDR5 + Accelerator SRAM/VRAM',
        mediaTech: 'ECC DDR5-6400 + Low-Latency FPGA/PCIe Memory',
        usableTb: Number((pods * 1.024).toFixed(1)),
        rawTb: Number((pods * 1.024).toFixed(1)),
        aggregateBandwidthGbs: pods * 320,
        enduranceSpec: 'Zero-GC Deterministic RAM',
        rdmaPortsRequired: 0,
        powerKw: 0,
        rackCount: 0,
        roleNote: 'Holds classical ML feature vectors & signal frames in-memory for sub-ms execution.',
      },
      {
        tierCode: 'G2',
        tierName: 'In-Pod Rugged NVMe Offline Ring Buffer',
        mediaTech: 'FIPS-140-3 Self-Encrypting Industrial Gen5 NVMe (3-DWPD)',
        usableTb: totalFleetRingUsable,
        rawTb: Math.round(totalFleetRingUsable * 1.3),
        aggregateBandwidthGbs: pods * 24,
        enduranceSpec: '3-DWPD Continuous Sensor Ingest',
        rdmaPortsRequired: 0,
        powerKw: Math.round(pods * 1.1),
        rackCount: 0,
        roleNote: `${ringTbPerPod} TB per container supporting ${strategyInput.edgeFleet.offlineRingBufferHours}h fully disconnected field autonomy.`,
      },
      {
        tierCode: 'G5',
        tierName: 'Central Fleet Telemetry & Signed Model Registry',
        mediaTech: 'Sovereign Erasure-Coded Object Store (Pull GitOps)',
        usableTb: Math.max(250, Math.round(totalFleetRingUsable * 0.6)),
        rawTb: Math.max(320, Math.round(totalFleetRingUsable * 0.6 * designInput.storageResiliencyFactor)),
        aggregateBandwidthGbs: 120,
        enduranceSpec: 'Immutable Signed Model Artifacts',
        rdmaPortsRequired: 8,
        powerKw: 18,
        rackCount: 1,
        roleNote: 'Synchronizes compressed telemetry & signed classical ML model weights when pods hit 5G/SATCOM.',
      }
    );

    const optAccels = totalAccelsBase;
    const finalAccels = totalPodsProvisioned * accelPerPod;
    const totalCompKw = Math.round(pods * kwPerPod);
    const totalStoKw = 18;

    return {
      isEdgeFleet: true,
      runtimeRungs,
      effectiveThroughputMultiplier: 1.0,
      effectiveHbmSavingsPct: 0,
      baselineAcceleratorsBeforeOpt: totalAccelsBase,
      optimizedAcceleratorsAfterOpt: optAccels,
      acceleratorsSavedByRuntime: 0,
      spareAcceleratorsAdded: finalAccels - optAccels,
      finalProvisionedAccelerators: finalAccels,
      computeBlocks,
      storageTiers,
      totalComputeRacks: totalPodsProvisioned,
      totalStorageRacks: 1,
      totalRacksCombined: totalPodsProvisioned + 1,
      totalComputeItKw: totalCompKw,
      totalStorageItKw: totalStoKw,
      totalCombinedItKw: totalCompKw + totalStoKw,
      maxRackPointLoadKg: 420,
      totalComputeNicPorts: pods * 4,
      totalStorageRdmaPorts: 8,
      computeHeadline: `${totalPodsProvisioned} Shock-Isolated 18U Edge Pods (${pods} Active + ${sparePods} Depot Spares · ${kwPerPod} kW/pod)`,
      storageHeadline: `${ringTbPerPod} TB FIPS NVMe Ring Buffer/Pod (${totalFleetRingUsable.toLocaleString()} TB Fleet) + Central Signed Registry`,
      computeTradeOff: `Replaced central liquid-cooled HBM racks with 18U MIL-STD-810H sealed DX micro-racks (${kwPerPod} kW/pod) to sustain <= ${strategyInput.edgeFleet.latencyCeilingMs} ms locally across mobile routes.`,
      storageTradeOff: `Sized 3-DWPD industrial SED NVMe inside each container for ${strategyInput.edgeFleet.offlineRingBufferHours}h disconnected autonomy rather than depending on continuous WAN backhaul.`,
      networkHandoffContract: `Wave B2 Handoff [Edge Fleet]: ${pods * 4} deterministic sensor/PTP/WAN uplinks (${strategyInput.edgeFleet.sensorIngressGbpsPerPod}G local ingest + dual 5G/SATCOM per pod, 8 central registry ports).`,
      mdcHandoffContract: `Wave C Handoff [Edge Shelter]: ${totalPodsProvisioned}× 18U sealed DX shelters @ ${kwPerPod} kW IT / 420 kg each (${strategyInput.edgeFleet.ambientTempRangeLabel}).`,
      computeEquationsText: [
        `// Role 6a — Rugged Edge Compute Micro-Rack Sizing`,
        `Active_Pods        = ${pods} | Depot_Spares (${designInput.spareReservePct}%) = ${sparePods} -> Total = ${totalPodsProvisioned} pods`,
        `Per_Pod_Envelope   = 18U rack (16U used, 84% fill) | ${kwPerPod} kW IT | 420 kg shock-isolated`,
        `Total_Accelerators = ${totalPodsProvisioned} pods × ${accelPerPod} = ${finalAccels} rugged edge accelerators`,
      ].join('\n'),
      storageEquationsText: [
        `// Role 5 — Disconnected Edge Ring-Buffer Storage Physics`,
        `Per_Pod_Buffer = ceil(${strategyInput.edgeFleet.sensorIngressGbpsPerPod} Gbps × 3600 × ${strategyInput.edgeFleet.offlineRingBufferHours}h / 8000 / 2.5) = ${ringTbPerPod} TB NVMe (3-DWPD FIPS SED)`,
        `Fleet_Aggregate = ${pods} × ${ringTbPerPod} TB = ${totalFleetRingUsable.toLocaleString()} TB Usable NVMe`,
      ].join('\n'),
      computeBomRows: [
        {
          slotCode: 'WBS-2.1-EDGE-01',
          subsystem: 'Ruggedized 18U Mobile Compute Micro-Rack',
          spec: computeBlocks[0].skuName,
          qty: `${totalPodsProvisioned} Pods (${pods} Active + ${sparePods} Spares)`,
          tier: 'Custom ROM Tier-3',
          note: `${kwPerPod} kW IT/pod, MIL-STD-810H shock mounts, zero-water sealed DX`,
        },
      ],
      storageBomRows: [
        {
          slotCode: 'WBS-2.2-RING-01',
          subsystem: 'In-Pod FIPS SED Gen5 NVMe Ring Buffer',
          spec: `${ringTbPerPod} TB Usable 3-DWPD Industrial NVMe per Pod`,
          qty: `${totalPodsProvisioned} Arrays (${(totalPodsProvisioned * ringTbPerPod).toLocaleString()} TB)`,
          tier: 'Catalog Tier-1',
          note: `${strategyInput.edgeFleet.offlineRingBufferHours}h offline ring buffer + cryptographic zeroization`,
        },
      ],
    };
  }

  // 2B. User-Driven Step-by-Step Calculation Ledger Override (ZERO Hidden Rescaling!)
  if (intakeLedger && !isEdgeFleet) {
    const ledgerEval = evaluateCalculationLedger(intakeLedger);
    if (ledgerEval.gateStatus === 'calculated' && ledgerEval.computed) {
      const c = ledgerEval.computed;
      const racks = Math.max(1, c.wholeRacks);
      const totalGpus = c.totalGpus;
      const computeKw = Math.round(c.actualComputeKwConsumed);
      const nodesTotal = Math.max(racks, Math.ceil(totalGpus / 8));
      const nicPorts = totalGpus;
      const skuTitle = `${intakeLedger.acceleratorLabel || 'Selected Accelerator'} (${c.gpusPerRack} GPUs/rack @ ${c.kwPerRack} kW)`;

      computeBlocks.push({
        blockId: 'blk-user-locked-primary',
        title: `Block 1 · ${intakeLedger.acceleratorLabel || 'Primary Compute'} (${racks} Full Racks · User-Locked Form Factor)`,
        skuName: `${skuTitle} · ${intakeLedger.rackFormFactorLabel || '42U Liquid Rack'}`,
        coolingClass: c.coolingClass,
        rackCount: racks,
        fractionalFillPct: 100,
        uUsedPerRack: 40,
        uTotalPerRack: 42,
        acceleratorsTotal: totalGpus,
        nodesTotal,
        itPowerPerRackKw: Math.round(c.kwPerRack),
        totalItPowerKw: computeKw,
        weightPerRackKg: c.weightKgPerRack,
        nicPortsTotal: nicPorts,
        nicSpeedLabel: '800G XDR / RoCEv2',
        elevationTemplate: [
          { uRange: 'U40-U42', uHeight: 3, label: 'In-Row Scale-Out Leaf / OOB Mgmt Switches', subsystem: 'switch', powerKw: 6.0 },
          { uRange: 'U23-U39', uHeight: 17, label: `Upper Compute Tray (${Math.ceil(c.gpusPerRack / 2)} GPUs · ${intakeLedger.acceleratorLabel || 'GPU'})`, subsystem: 'compute', powerKw: Number((c.kwPerRack * 0.46).toFixed(1)) },
          { uRange: 'U18-U22', uHeight: 5, label: 'Scale-Up Switch / Manifold Spine', subsystem: 'switch', powerKw: Number((c.kwPerRack * 0.08).toFixed(1)) },
          { uRange: 'U05-U17', uHeight: 13, label: `Lower Compute Tray (${Math.floor(c.gpusPerRack / 2)} GPUs · ${intakeLedger.acceleratorLabel || 'GPU'})`, subsystem: 'compute', powerKw: Number((c.kwPerRack * 0.42).toFixed(1)) },
          { uRange: 'U01-U04', uHeight: 4, label: 'CDU / Power Shelf & Busbar Distribution', subsystem: 'cdu_power', powerKw: Number((c.kwPerRack * 0.04).toFixed(1)) },
        ],
      });

      const g4UsableTb = Math.max(120, Math.round(strategyInput.corpusSizeTb * 2.4));
      const g4RawTb = Math.round(g4UsableTb * designInput.storageResiliencyFactor);
      const g4BwGbs = Math.max(120, Math.round(totalGpus * designInput.g4BandwidthGbPerGpu));
      const g4Nodes = Math.max(4, Math.max(Math.ceil(g4UsableTb / 120), Math.ceil(g4BwGbs / 90)));
      const g4RdmaPorts = g4Nodes * 2;
      const g4Kw = Math.round(g4Nodes * 1.4);
      const g4Racks = Math.max(1, Math.ceil(g4Nodes / 14));
      const g35UsableTb = designInput.runtimeLadder.warmKvRdmaOffload
        ? Math.max(32, Math.ceil((totalGpus * 0.25) / 16) * 16)
        : 0;
      const g35Nodes = g35UsableTb > 0 ? Math.max(2, Math.ceil(g35UsableTb / 64)) : 0;
      const g35RdmaPorts = g35Nodes * 4;
      const g35Kw = Math.round(g35Nodes * 1.8);
      const g35Racks = g35Nodes > 0 ? Math.max(1, Math.ceil(g35Nodes / 12)) : 0;
      const g5UsableTb = Math.max(300, Math.round(strategyInput.corpusSizeTb * designInput.g5ArchiveMultiplier));
      const g5RawTb = Math.round(g5UsableTb * 1.3);
      const g5Racks = Math.max(1, Math.ceil(g5RawTb / 1800));
      const g5Kw = Math.round(g5Racks * 9.5);
      const g5Ports = g5Racks * 4;

      storageTiers.push(
        {
          tierCode: 'G1',
          tierName: 'On-Package Accelerator HBM Active Memory',
          mediaTech: `${intakeLedger.acceleratorLabel || 'Accelerator'} HBM`,
          usableTb: Number(((totalGpus * 288) / 1024).toFixed(1)),
          rawTb: Number(((totalGpus * 288) / 1024).toFixed(1)),
          aggregateBandwidthGbs: Math.round(totalGpus * 6800),
          enduranceSpec: 'In-Package Volatile',
          rdmaPortsRequired: 0,
          powerKw: 0,
          rackCount: 0,
          roleNote: `Exact memory footprint across ${totalGpus.toLocaleString()} user-sized accelerators.`,
        },
        {
          tierCode: 'G2',
          tierName: 'Local Node NVMe Scratch',
          mediaTech: 'In-Server Gen5 NVMe',
          usableTb: Math.max(32, Math.round(nodesTotal * 15.36)),
          rawTb: Math.max(40, Math.round(nodesTotal * 17.6)),
          aggregateBandwidthGbs: Math.round(nodesTotal * 28),
          enduranceSpec: '1-DWPD Local Scratch',
          rdmaPortsRequired: 0,
          powerKw: 0,
          rackCount: 0,
          roleNote: 'Local ephemeral checkpoint & staging tier.',
        },
        {
          tierCode: 'G3.5',
          tierName: 'Warm KV-Cache RDMA Offload Tier',
          mediaTech: g35UsableTb > 0 ? '3-DWPD RDMA NVMe KV Tier' : 'Disabled',
          usableTb: g35UsableTb,
          rawTb: Math.round(g35UsableTb * designInput.storageResiliencyFactor),
          aggregateBandwidthGbs: g35Nodes * 160,
          enduranceSpec: g35UsableTb > 0 ? '3-DWPD High-Churn KV' : 'N/A',
          rdmaPortsRequired: g35RdmaPorts,
          powerKw: g35Kw,
          rackCount: g35Racks,
          roleNote: 'Warm KV offload sized cleanly from locked GPU count.',
        },
        {
          tierCode: 'G4',
          tierName: 'Parallel All-NVMe AI Filesystem',
          mediaTech: 'Shared NVMe-oF Parallel Fabric',
          usableTb: g4UsableTb,
          rawTb: g4RawTb,
          aggregateBandwidthGbs: g4BwGbs,
          enduranceSpec: '1-DWPD Corpus & Checkpoints',
          rdmaPortsRequired: g4RdmaPorts,
          powerKw: g4Kw,
          rackCount: g4Racks,
          roleNote: `${designInput.g4BandwidthGbPerGpu} GB/s per GPU aggregate parallel throughput.`,
        },
        {
          tierCode: 'G5',
          tierName: 'Sovereign Object Archive',
          mediaTech: 'Erasure-Coded S3 Object Store',
          usableTb: g5UsableTb,
          rawTb: g5RawTb,
          aggregateBandwidthGbs: g5Racks * 40,
          enduranceSpec: 'Immutable Retention',
          rdmaPortsRequired: g5Ports,
          powerKw: g5Kw,
          rackCount: g5Racks,
          roleNote: 'Long-term dataset, model & audit archive.',
        }
      );

      const totalStorageRacks = g35Racks + g4Racks + g5Racks;
      const totalStorageKw = g35Kw + g4Kw + g5Kw;
      const totalStorageRdmaPorts = g35RdmaPorts + g4RdmaPorts + g5Ports;

      return {
        isEdgeFleet: false,
        runtimeRungs,
        effectiveThroughputMultiplier,
        effectiveHbmSavingsPct,
        baselineAcceleratorsBeforeOpt: totalGpus,
        optimizedAcceleratorsAfterOpt: totalGpus,
        acceleratorsSavedByRuntime: 0,
        spareAcceleratorsAdded: 0,
        finalProvisionedAccelerators: totalGpus,
        computeBlocks,
        storageTiers,
        totalComputeRacks: racks,
        totalStorageRacks,
        totalRacksCombined: racks + totalStorageRacks,
        totalComputeItKw: computeKw,
        totalStorageItKw: totalStorageKw,
        totalCombinedItKw: computeKw + totalStorageKw,
        maxRackPointLoadKg: c.weightKgPerRack,
        totalComputeNicPorts: nicPorts,
        totalStorageRdmaPorts,
        computeHeadline: `${racks} Racks · ${totalGpus.toLocaleString()} ${intakeLedger.acceleratorLabel || 'GPUs'} (${computeKw.toLocaleString()} kW Compute IT · ${c.unallocatedComputeHeadroomKw} kW Headroom)`,
        storageHeadline: `5-Tier Storage (${g35UsableTb} TB G3.5 + ${g4UsableTb} TB G4) · ${totalStorageRdmaPorts} RDMA Ports`,
        computeTradeOff: `Derived strictly from your locked inputs (${intakeLedger.totalFacilityMw} MW total → ${c.grossItMw} MW Gross IT @ PUE ${c.effectivePueRatio} → ${c.netUsableItMw} MW after ${intakeLedger.slaAllowancePct ?? 0}% SLA → ${racks} racks × ${c.gpusPerRack} GPUs @ ${c.kwPerRack} kW/rack).`,
        storageTradeOff: `Storage power (${totalStorageKw} kW across ${totalStorageRacks} racks) reported transparently alongside your ${c.unallocatedComputeHeadroomKw} kW compute headroom.`,
        networkHandoffContract: `Wave B2 Handoff [Locked Ledger]: ${nicPorts.toLocaleString()} compute NICs + ${totalStorageRdmaPorts} storage RDMA ports.`,
        mdcHandoffContract: `Wave C Handoff [Site ${intakeLedger.locationCity || 'TBD'}]: ${racks} compute racks (${c.coolingClass}, ${c.weightKgPerRack} kg/rack) + ${totalStorageRacks} storage racks within ${intakeLedger.totalFacilityMw} MW @ PUE ${c.effectivePueRatio}.`,
        computeEquationsText: c.steps.map((s) => `Step ${s.stepNumber} (${s.title}): ${s.formulaDisplay} => ${s.resultDisplay}`).join('\n'),
        storageEquationsText: `G3.5=${g35UsableTb} TB (${g35RdmaPorts} ports) | G4=${g4UsableTb} TB @ ${g4BwGbs} GB/s (${g4RdmaPorts} ports) | G5=${g5UsableTb} TB`,
        computeBomRows: [
          {
            slotCode: 'WBS-2.1-LOCKED-01',
            subsystem: `${intakeLedger.acceleratorLabel || 'Primary Compute'} Racks`,
            spec: `${skuTitle} · ${c.coolingClass}`,
            qty: `${racks} Racks · ${totalGpus.toLocaleString()} GPUs (${computeKw.toLocaleString()} kW)`,
            tier: 'Catalog Tier-1',
            note: `Exact user-locked ledger math (${c.unallocatedComputeHeadroomKw} kW headroom)`,
          },
        ],
        storageBomRows: storageTiers
          .filter((t) => t.usableTb > 0 && t.tierCode !== 'G1')
          .map((t, idx) => ({
            slotCode: `WBS-2.2-STO-0${idx + 1}`,
            subsystem: `${t.tierCode} · ${t.tierName}`,
            spec: `${t.mediaTech} (${t.enduranceSpec})`,
            qty: `${t.usableTb.toLocaleString()} TB Usable / ${t.rawTb.toLocaleString()} TB Raw`,
            tier: t.tierCode === 'G3.5' ? 'Advisory Tier-2' : 'Catalog Tier-1',
            note: `${t.aggregateBandwidthGbs.toLocaleString()} GB/s · ${t.rdmaPortsRequired} RDMA ports`,
          })),
      };
    }
  }

  // 3. Datacenter Path (Sovereign DC Demand-Up OR Commercial AI Factory Envelope-Down)
  const pool1 = mandate.pools.find((p) => p.poolId === 'pool_rack_scale_liquid_hbm');
  const pool2 = mandate.pools.find((p) => p.poolId === 'pool_modular_hbm');
  const pool3 = mandate.pools.find((p) => p.poolId === 'pool_pcie_gddr7_inference');
  const pool4 = mandate.pools.find((p) => p.poolId === 'pool_smp_and_agentic_cpu');

  const p1OptGpus = pool1 ? Math.max(8, Math.ceil((pool1.unitCount * demandSavingsRatio) / 8) * 8) : 0;
  const p2OptGpus = pool2 ? Math.max(8, Math.ceil((pool2.unitCount * demandSavingsRatio) / 8) * 8) : 0;
  const p3OptGpus = pool3 ? Math.max(4, Math.ceil((pool3.unitCount * demandSavingsRatio) / 4) * 4) : 0;

  const optimizedAccels = p1OptGpus + p2OptGpus + p3OptGpus;
  const accelsSaved = Math.max(0, baselineAccels - optimizedAccels);

  const isEnvelopeCapped = mandate.sizingDirection === 'top_down_envelope';
  const p1ProvisionedGpus = isEnvelopeCapped
    ? p1OptGpus
    : p1OptGpus > 0
      ? Math.ceil((p1OptGpus * spareFactor) / 8) * 8
      : 0;
  const p2ProvisionedGpus = isEnvelopeCapped
    ? p2OptGpus
    : p2OptGpus > 0
      ? Math.ceil((p2OptGpus * spareFactor) / 8) * 8
      : 0;
  const p3ProvisionedGpus = isEnvelopeCapped
    ? p3OptGpus
    : p3OptGpus > 0
      ? Math.ceil((p3OptGpus * spareFactor) / 8) * 8
      : 0;
  const finalProvisionedAccels = p1ProvisionedGpus + p2ProvisionedGpus + p3ProvisionedGpus;
  const spareAdded = isEnvelopeCapped
    ? Math.round((finalProvisionedAccels * Math.max(0, designInput.spareReservePct)) / 100)
    : Math.max(0, finalProvisionedAccels - optimizedAccels);

  if (p1ProvisionedGpus > 0) {
    const rackCount = Math.max(1, Math.ceil(p1ProvisionedGpus / rackArch.gpusPerRack));
    const fillPct = Math.min(100, Math.round((p1ProvisionedGpus / (rackCount * rackArch.gpusPerRack)) * 100));
    const kwAvg = Math.round((rackArch.kwPerRack * Math.max(35, fillPct)) / 100);
    const totalKw = Math.round((p1ProvisionedGpus / rackArch.gpusPerRack) * rackArch.kwPerRack);
    const nodes = Math.ceil(p1ProvisionedGpus / 8);
    computeBlocks.push({
      blockId: 'blk-liquid-hbm',
      title: 'Block 1 · Primary High-Density Liquid HBM Compute',
      skuName: rackArch.skuName,
      coolingClass: rackArch.coolingClass,
      rackCount,
      fractionalFillPct: fillPct,
      uUsedPerRack: Math.min(42, Math.max(24, Math.round((40 * fillPct) / 100) + 4)),
      uTotalPerRack: 42,
      acceleratorsTotal: p1ProvisionedGpus,
      nodesTotal: nodes,
      itPowerPerRackKw: kwAvg,
      totalItPowerKw: totalKw,
      weightPerRackKg: rackArch.weightKg,
      nicPortsTotal: p1ProvisionedGpus * rackArch.nicsPerGpu,
      nicSpeedLabel: rackArch.nicSpeed,
      elevationTemplate: [
        { uRange: 'U40-U42', uHeight: 3, label: 'In-Row 800G Scale-Out Leaf / OOB Mgmt Switches', subsystem: 'switch', powerKw: 6.5 },
        { uRange: 'U24-U39', uHeight: 16, label: `Upper Compute Blades (${Math.round(rackArch.gpusPerRack / 2)} GPUs · Liquid Cold-Plates)`, subsystem: 'compute', powerKw: Math.round(rackArch.kwPerRack * 0.45) },
        { uRange: 'U18-U23', uHeight: 6, label: 'NVLink Switch Trays + Blind-Mate Manifold Spine', subsystem: 'switch', powerKw: Math.round(rackArch.kwPerRack * 0.08) },
        { uRange: 'U05-U17', uHeight: 13, label: `Lower Compute Blades (${Math.round(rackArch.gpusPerRack / 2)} GPUs · HBM3e)`, subsystem: 'compute', powerKw: Math.round(rackArch.kwPerRack * 0.41) },
        { uRange: 'U01-U04', uHeight: 4, label: 'Integrated Bottom CDU + 54V DC Busbar Rectifier Shelf', subsystem: 'cdu_power', powerKw: 6.0 },
      ],
    });
  }

  if (p2ProvisionedGpus > 0) {
    const nodes = Math.ceil(p2ProvisionedGpus / 8);
    const racks = Math.max(1, Math.ceil(nodes / 4));
    const fillPct = Math.min(100, Math.round((nodes / (racks * 4)) * 100));
    const totalKw = Math.round(p2ProvisionedGpus * 1.55);
    computeBlocks.push({
      blockId: 'blk-modular-hbm',
      title: 'Block 2 · Modular HBM Serving Nodes (Conversational & RAG)',
      skuName: '8-GPU HGX / 4-GPU NVL4 Modular HBM Servers (6U Chassis)',
      coolingClass: 'RDHX Hybrid',
      rackCount: racks,
      fractionalFillPct: fillPct,
      uUsedPerRack: Math.min(42, Math.max(18, Math.round((32 * fillPct) / 100) + 6)),
      uTotalPerRack: 42,
      acceleratorsTotal: p2ProvisionedGpus,
      nodesTotal: nodes,
      itPowerPerRackKw: Math.round(totalKw / racks),
      totalItPowerKw: totalKw,
      weightPerRackKg: 1080,
      nicPortsTotal: nodes * 8,
      nicSpeedLabel: '400G/800G RoCEv2',
      elevationTemplate: [
        { uRange: 'U39-U42', uHeight: 4, label: 'Dual ToR 400G/800G Leaf + BMC OOB Switch', subsystem: 'switch', powerKw: 3.6 },
        { uRange: 'U15-U38', uHeight: 24, label: '4× 6U 8-GPU Modular HBM Servers', subsystem: 'compute', powerKw: 50.0 },
        { uRange: 'U05-U14', uHeight: 10, label: 'Thermal Airflow Blankers / Future Scale-Out Bay', subsystem: 'spare', powerKw: 0 },
        { uRange: 'U01-U04', uHeight: 4, label: 'Dual-Feed 3-Phase Vertical rPDUs + Rear RDHX Coil', subsystem: 'cdu_power', powerKw: 1.8 },
      ],
    });
  }

  if (p3ProvisionedGpus > 0) {
    const servers = Math.ceil(p3ProvisionedGpus / 8);
    const racks = Math.max(1, Math.ceil(servers / 6));
    const fillPct = Math.min(100, Math.round((servers / (racks * 6)) * 100));
    const totalKw = Math.round(p3ProvisionedGpus * 0.65);
    computeBlocks.push({
      blockId: 'blk-pcie-gddr7',
      title: 'Block 3 · High-Density PCIe GDDR7 Value Inference (SLM / OCR / Voice)',
      skuName: '4U 8× RTX PRO 6000 Blackwell 96 GB PCIe Servers',
      coolingClass: 'Air-Cooled',
      rackCount: racks,
      fractionalFillPct: fillPct,
      uUsedPerRack: Math.min(42, Math.max(14, Math.round((28 * fillPct) / 100) + 4)),
      uTotalPerRack: 42,
      acceleratorsTotal: p3ProvisionedGpus,
      nodesTotal: servers,
      itPowerPerRackKw: Math.round(totalKw / racks),
      totalItPowerKw: totalKw,
      weightPerRackKg: 890,
      nicPortsTotal: servers * 4,
      nicSpeedLabel: '200G/400G RoCEv2 + North-South API',
      elevationTemplate: [
        { uRange: 'U40-U42', uHeight: 3, label: 'Dual 200G/400G North-South Serving Switches', subsystem: 'switch', powerKw: 2.2 },
        { uRange: 'U12-U35', uHeight: 24, label: '6× 4U 8-GPU PCIe GDDR7 Inference Servers', subsystem: 'compute', powerKw: 31.2 },
        { uRange: 'U01-U11', uHeight: 11, label: 'Airflow Plenums & Dual 3-Phase rPDUs', subsystem: 'cdu_power', powerKw: 0.6 },
      ],
    });
  }

  // Block 4: Coherent SMP + Agentic CPU Sandboxes & Control Plane
  const smpCount = strategyInput.requiresCoherentSmpMemory ? 2 : 0;
  const cpuNodes = Math.max(4, (pool4?.unitCount ?? 6) - smpCount);
  const cpuRacks = Math.max(1, Math.ceil((cpuNodes * 2 + smpCount * 12) / 36));
  const cpuKw = Math.round(smpCount * 16 + cpuNodes * 2.2);
  computeBlocks.push({
    blockId: 'blk-cpu-smp',
    title:
      smpCount > 0
        ? `Block 4 · ${smpCount}× 16-Socket Coherent SMP + ${cpuNodes} Agentic Sandbox Nodes`
        : `Block 4 · ${cpuNodes} Agentic Tool Sandboxes & HA Control Plane`,
    skuName:
      smpCount > 0
        ? '16-Socket Coherent SMP (64 TB DDR5) + 2U Dual-Socket x86 Control/Sandbox Nodes'
        : '2U High-Core Dual-Socket x86 Sandbox, Vector Ingestion & Control Plane Nodes',
    coolingClass: 'Air-Cooled',
    rackCount: cpuRacks,
    fractionalFillPct: Math.min(100, Math.round(((cpuNodes * 2 + smpCount * 12) / (cpuRacks * 36)) * 100)),
    uUsedPerRack: Math.min(40, Math.max(16, Math.round((cpuNodes * 2 + smpCount * 12) / cpuRacks) + 4)),
    uTotalPerRack: 42,
    acceleratorsTotal: 0,
    nodesTotal: cpuNodes + smpCount,
    itPowerPerRackKw: Math.round(cpuKw / cpuRacks),
    totalItPowerKw: cpuKw,
    weightPerRackKg: smpCount > 0 ? 1180 : 780,
    nicPortsTotal: (cpuNodes + smpCount) * 4,
    nicSpeedLabel: '100G/200G Control + Storage + DPU Enclave',
    elevationTemplate: [
      { uRange: 'U40-U42', uHeight: 3, label: 'Management / HSM / Enclave Firewall Switches', subsystem: 'switch', powerKw: 1.8 },
      { uRange: 'U18-U39', uHeight: 22, label: smpCount > 0 ? '16-Socket Coherent SMP Supernode (64 TB DDR5)' : 'HA Kubernetes/Slurm + Agent Sandbox Nodes', subsystem: 'compute', powerKw: Math.round(cpuKw / cpuRacks) - 3 },
      { uRange: 'U04-U17', uHeight: 14, label: 'Vector Ingestion & Observability Nodes', subsystem: 'compute', powerKw: 6.0 },
      { uRange: 'U01-U03', uHeight: 3, label: 'Dual-Feed rPDU + Out-of-Band Console', subsystem: 'cdu_power', powerKw: 0.5 },
    ],
  });

  // 4. Role 5 — 5-Tier Storage Physics & RDMA Port Injection
  const totalHbmTb = Number(
    (
      (p1ProvisionedGpus * 288 + p2ProvisionedGpus * 192 + p3ProvisionedGpus * 96) /
      1024
    ).toFixed(1)
  );
  const g2LocalNvmeTb = Math.max(32, Math.round(computeBlocks.reduce((a, b) => a + b.nodesTotal, 0) * 15.36));

  const kvReductionFactor = ladder.fp8Fp4Quantization ? 0.65 : 1.0;
  const g35UsableTb = ladder.warmKvRdmaOffload
    ? Math.max(
        32,
        Math.ceil((Math.max(mandate.recommendedG35KvStorageTb, 48) * kvReductionFactor) / 16) * 16
      )
    : 0;
  const g35RawTb = Math.round(g35UsableTb * designInput.storageResiliencyFactor);
  const g35Nodes = g35UsableTb > 0 ? Math.max(2, Math.ceil(g35UsableTb / 64)) : 0;
  const g35RdmaPorts = g35Nodes * 4; // 4× 400G NDR/RoCEv2 ports per high-IOPS KV node
  const g35Kw = Math.round(g35Nodes * 1.8);
  const g35Racks = g35Nodes > 0 ? Math.max(1, Math.ceil(g35Nodes / 12)) : 0;

  const g4UsableTb = Math.max(120, Math.round(mandate.recommendedG4CorpusStorageTb));
  const g4RawTb = Math.round(g4UsableTb * designInput.storageResiliencyFactor);
  const g4BwGbs = Math.max(120, Math.round(finalProvisionedAccels * designInput.g4BandwidthGbPerGpu));
  const g4Nodes = Math.max(4, Math.max(Math.ceil(g4UsableTb / 120), Math.ceil(g4BwGbs / 90)));
  const g4RdmaPorts = g4Nodes * 2; // 2× 400G RDMA storage fabric ports per parallel node
  const g4Kw = Math.round(g4Nodes * 1.4);
  const g4Racks = Math.max(1, Math.ceil(g4Nodes / 14));

  const g5UsableTb = Math.max(300, Math.round(strategyInput.corpusSizeTb * designInput.g5ArchiveMultiplier));
  const g5RawTb = Math.round(g5UsableTb * 1.3);
  const g5Racks = Math.max(1, Math.ceil(g5RawTb / 1800));
  const g5Kw = Math.round(g5Racks * 9.5);
  const g5Ports = g5Racks * 4;

  storageTiers.push(
    {
      tierCode: 'G1',
      tierName: 'On-Package HBM3e / GDDR7 Active Memory',
      mediaTech: 'GPU HBM3e (288 GB/GPU) + GDDR7 PCIe Pool',
      usableTb: totalHbmTb,
      rawTb: totalHbmTb,
      aggregateBandwidthGbs: Math.round(finalProvisionedAccels * 6800),
      enduranceSpec: 'In-Package Volatile (Active Weights + Hot KV)',
      rdmaPortsRequired: 0,
      powerKw: 0,
      rackCount: 0,
      roleNote: `Holds active model weights & hot decode KV tensors (${effectiveHbmSavingsPct}% HBM savings via Runtime Ladder).`,
    },
    {
      tierCode: 'G2',
      tierName: 'Local Node NVMe Scratch & Checkpoint Burst',
      mediaTech: 'In-Server PCIe Gen5 Enterprise NVMe',
      usableTb: g2LocalNvmeTb,
      rawTb: Math.round(g2LocalNvmeTb * 1.15),
      aggregateBandwidthGbs: Math.round(computeBlocks.reduce((a, b) => a + b.nodesTotal, 0) * 28),
      enduranceSpec: '1-DWPD Local Ephemeral Scratch',
      rdmaPortsRequired: 0,
      powerKw: 0,
      rackCount: 0,
      roleNote: 'Eliminates network stalls during local dataset staging and fast tensor cache warm-up.',
    },
    {
      tierCode: 'G3.5',
      tierName: 'Warm KV-Cache RDMA Offload Tier',
      mediaTech: g35UsableTb > 0 ? 'All-NVMe 3-DWPD High-Endurance RDMA KV Appliances' : 'Disabled (KV Pinned in HBM)',
      usableTb: g35UsableTb,
      rawTb: g35RawTb,
      aggregateBandwidthGbs: g35Nodes * 160,
      enduranceSpec: g35UsableTb > 0 ? '3-DWPD Mandatory (High-Churn KV Eviction)' : 'N/A',
      rdmaPortsRequired: g35RdmaPorts,
      powerKw: g35Kw,
      rackCount: g35Racks,
      roleNote:
        g35UsableTb > 0
          ? `Absorbs ${mandate.totalResidentKvCacheGb.toLocaleString()} GB agentic/long-context KV dwell across ${g35Nodes} RDMA nodes.`
          : 'Enable Rung 6 in the Runtime Optimization Ladder to offload agentic tool-wait KV cache.',
    },
    {
      tierCode: 'G4',
      tierName: 'Parallel All-NVMe AI Filesystem (WEKA / VAST / Lustre)',
      mediaTech: 'Shared High-Throughput QLC/TLC NVMe-oF Parallel Fabric',
      usableTb: g4UsableTb,
      rawTb: g4RawTb,
      aggregateBandwidthGbs: g4BwGbs,
      enduranceSpec: '1-DWPD Read-Heavy Training & RAG Corpus',
      rdmaPortsRequired: g4RdmaPorts,
      powerKw: g4Kw,
      rackCount: g4Racks,
      roleNote: `Sustains ${designInput.g4BandwidthGbPerGpu} GB/s per GPU (${g4BwGbs.toLocaleString()} GB/s aggregate) for checkpoints & vector indices.`,
    },
    {
      tierCode: 'G5',
      tierName: 'Sovereign Object Archive & Immutable Audit Vault',
      mediaTech: 'High-Density Erasure-Coded S3 Object Storage',
      usableTb: g5UsableTb,
      rawTb: g5RawTb,
      aggregateBandwidthGbs: g5Racks * 40,
      enduranceSpec: 'WORM Compliance / Air-Gapped Model & Audit Retention',
      rdmaPortsRequired: g5Ports,
      powerKw: g5Kw,
      rackCount: g5Racks,
      roleNote: `${designInput.g5ArchiveMultiplier}× corpus retention for raw datasets, model versions, and immutable audit logs.`,
    }
  );

  const totalComputeRacks = computeBlocks.reduce((a, b) => a + b.rackCount, 0);
  const totalStorageRacks = storageTiers.reduce((a, t) => a + t.rackCount, 0);
  const totalComputeItKw = computeBlocks.reduce((a, b) => a + b.totalItPowerKw, 0);
  const totalStorageItKw = storageTiers.reduce((a, t) => a + t.powerKw, 0);
  const maxRackPointLoadKg = computeBlocks.reduce((m, b) => Math.max(m, b.weightPerRackKg), 0);
  const totalComputeNicPorts = computeBlocks.reduce((a, b) => a + b.nicPortsTotal, 0);
  const totalStorageRdmaPorts = storageTiers.reduce((a, t) => a + t.rdmaPortsRequired, 0);

  return {
    isEdgeFleet: false,
    runtimeRungs,
    effectiveThroughputMultiplier,
    effectiveHbmSavingsPct,
    baselineAcceleratorsBeforeOpt: baselineAccels,
    optimizedAcceleratorsAfterOpt: optimizedAccels,
    acceleratorsSavedByRuntime: accelsSaved,
    spareAcceleratorsAdded: spareAdded,
    finalProvisionedAccelerators: finalProvisionedAccels,
    computeBlocks,
    storageTiers,
    totalComputeRacks,
    totalStorageRacks,
    totalRacksCombined: totalComputeRacks + totalStorageRacks,
    totalComputeItKw,
    totalStorageItKw,
    totalCombinedItKw: totalComputeItKw + totalStorageItKw,
    maxRackPointLoadKg,
    totalComputeNicPorts,
    totalStorageRdmaPorts,
    computeHeadline: `${finalProvisionedAccels.toLocaleString()} Provisioned GPUs Across ${totalComputeRacks} Compute Racks (${totalComputeItKw.toLocaleString()} kW IT · ${rackArch.shortBadge})`,
    storageHeadline: `5-Tier Storage (${g35UsableTb} TB G3.5 KV + ${g4UsableTb} TB G4 @ ${g4BwGbs.toLocaleString()} GB/s) · ${totalStorageRdmaPorts} RDMA Ports`,
    computeTradeOff:
      accelsSaved > 0
        ? `6-Rung Runtime Stack (${effectiveThroughputMultiplier}x lift) avoided ${accelsSaved} GPUs before adding ${spareAdded} N+${designInput.spareReservePct}% spares; primary racks use ${rackArch.coolingClass} (${maxRackPointLoadKg} kg max point load).`
        : `Provisioned ${finalProvisionedAccels.toLocaleString()} heterogeneous GPUs in ${rackArch.coolingClass} (${maxRackPointLoadKg} kg/rack) while ${effectiveThroughputMultiplier}x runtime optimization boosts commercial token yield per MW.`,
    storageTradeOff: `Separated 3-DWPD G3.5 RDMA KV offload (${g35UsableTb} TB) from 1-DWPD G4 parallel storage (${g4UsableTb} TB) to prevent agentic KV churn from burning out corpus SSD endurance.`,
    networkHandoffContract: `Wave B2 Handoff [Fabric Ports]: ${totalComputeNicPorts.toLocaleString()} compute NIC ports (${rackArch.nicSpeed}) + ${totalStorageRdmaPorts} storage RDMA ports injected into Leaf/Spine sizing.`,
    mdcHandoffContract: `Wave C Handoff [Facility Envelope]: ${totalComputeRacks + totalStorageRacks} total racks (${totalComputeItKw + totalStorageItKw} kW IT, max ${maxRackPointLoadKg} kg/rack, primary cooling ${rackArch.coolingClass}).`,
    computeEquationsText: [
      `// Role 6a — Core Compute & Rack Packing Equations`,
      `Mandate_Baseline_GPUs  = ${baselineAccels} | Runtime_Lift = ${effectiveThroughputMultiplier}x -> Saved = ${accelsSaved} GPUs`,
      `Spare_Reserve (${designInput.spareReservePct}%)   = +${spareAdded} GPUs -> Provisioned = ${finalProvisionedAccels} GPUs`,
      `Primary_Rack_Class     = ${rackArch.shortBadge} (${rackArch.gpusPerRack} GPUs/rack, ${rackArch.kwPerRack} kW, ${rackArch.weightKg} kg)`,
      `Rack_Footprint         = ${totalComputeRacks} Compute Racks (${totalComputeItKw} kW IT) | Compute_NICs = ${totalComputeNicPorts} ports`,
    ].join('\n'),
    storageEquationsText: [
      `// Role 5 — 6-Rung Runtime & 5-Tier Storage Equations`,
      `Runtime_Multiplier     = ${effectiveThroughputMultiplier}x throughput | ${effectiveHbmSavingsPct}% HBM savings`,
      `G3.5_Warm_KV_Tier      = ${g35UsableTb} TB Usable (${g35RawTb} TB Raw, 3-DWPD) -> ${g35Nodes} nodes, ${g35RdmaPorts} RDMA ports`,
      `G4_Parallel_Storage    = ${g4UsableTb} TB Usable (${g4RawTb} TB Raw) @ ${g4BwGbs} GB/s (${designInput.g4BandwidthGbPerGpu} GB/s/GPU) -> ${g4RdmaPorts} RDMA ports`,
      `G5_Sovereign_Archive   = ${g5UsableTb} TB Usable (${g5RawTb} TB Raw) | Storage_Power = ${totalStorageItKw} kW (${totalStorageRacks} racks)`,
    ].join('\n'),
    computeBomRows: computeBlocks.map((b, idx) => ({
      slotCode: `WBS-2.1-CMP-0${idx + 1}`,
      subsystem: b.title,
      spec: `${b.skuName} (${b.coolingClass}, ${b.weightPerRackKg} kg/rack)`,
      qty: `${b.rackCount} Racks · ${b.acceleratorsTotal > 0 ? `${b.acceleratorsTotal} GPUs` : `${b.nodesTotal} Nodes`} (${b.totalItPowerKw} kW)`,
      tier: 'Catalog Tier-1',
      note: `Fractional fill ${b.fractionalFillPct}% · ${b.nicPortsTotal} × ${b.nicSpeedLabel}`,
    })),
    storageBomRows: storageTiers
      .filter((t) => t.usableTb > 0 && t.tierCode !== 'G1')
      .map((t, idx) => ({
        slotCode: `WBS-2.2-STO-0${idx + 1}`,
        subsystem: `${t.tierCode} · ${t.tierName}`,
        spec: `${t.mediaTech} (${t.enduranceSpec})`,
        qty: `${t.usableTb.toLocaleString()} TB Usable / ${t.rawTb.toLocaleString()} TB Raw${t.rackCount > 0 ? ` (${t.rackCount} Racks)` : ''}`,
        tier: t.tierCode === 'G3.5' ? 'Advisory Tier-2' : 'Catalog Tier-1',
        note: `${t.aggregateBandwidthGbs.toLocaleString()} GB/s · ${t.rdmaPortsRequired} RDMA ports`,
      })),
  };
}

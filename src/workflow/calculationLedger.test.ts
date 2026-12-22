import { describe, expect, it } from 'vitest';
import {
  applyExplicitAssumptionsForMissing,
  createEmptyIntakeLedger,
  evaluateCalculationLedger,
  mergeIntakeLedgerPatch,
} from './calculationLedger';
import { evaluateComputeStorageDesign } from './computeStorageEngine';
import { evaluateSystemSyncRag, finalizeProposalWithCoS, recalculateAllQueuedWaves, runAllPendingAgentWaves, updateIntakeLedgerAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import {
  buildCanonicalDealMemoryPacket,
  buildLiveTelemetryDigest,
  extractIntakeLedgerPatchFromUtterance,
} from './voiceTelemetryDigest';

describe('Phase B2.4 — Gated Zero-Assumption Step-by-Step Calculation Ledger & Memory Continuity', () => {
  it('blocks premature calculation when building blocks are missing and prompts for exact missing inputs', () => {
    let ledger = createEmptyIntakeLedger('GridCo', 'ai_factory');
    ledger = mergeIntakeLedgerPatch(ledger, {
      locationCity: 'Mumbai',
      totalFacilityMw: 1.5,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
    });

    const evalRes = evaluateCalculationLedger(ledger);
    expect(evalRes.gateStatus).toBe('awaiting_inputs');
    expect(evalRes.computed).toBeNull();
    expect(evalRes.missingBlocks.map((m) => m.blockId)).toContain('sla_allowance');
    expect(evalRes.missingBlocks.map((m) => m.blockId)).toContain('workload_buckets');
    expect(evalRes.missingBlocks.map((m) => m.blockId)).toContain('accelerator_rack');
  });

  it('computes exact user-locked step-by-step math (1.5 MW, PUE 1.2, 10% SLA, 100 GPUs/rack @ 265 kW) with zero hidden deductions', () => {
    const ws = createBlankDealWorkspace('Mumbai AI Factory');
    let branch = ws.branches[0];

    // Turn 1: Location + Total MW + PUE
    branch = updateIntakeLedgerAndSync(branch, {
      locationCity: 'Mumbai',
      totalFacilityMw: 1.5,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
    });
    expect(evaluateCalculationLedger(branch.intakeLedger!).gateStatus).toBe('awaiting_inputs');

    // Turn 2: SLA 10% + Workload Buckets (never silently rescaled!)
    branch = updateIntakeLedgerAndSync(branch, {
      slaAllowancePct: 10,
      workloadBuckets: [
        { label: 'Use Cases', sharePct: 40 },
        { label: 'MaaS', sharePct: 30 },
        { label: 'GPUaaS', sharePct: 30 },
      ],
    });
    // Turn 1 inputs MUST remain preserved monotonically!
    expect(branch.intakeLedger?.locationCity).toBe('Mumbai');
    expect(branch.intakeLedger?.totalFacilityMw).toBe(1.5);
    expect(branch.intakeLedger?.pueValue).toBe(1.2);

    // Turn 3: VR NVL4, 100 GPUs/rack @ 265 kW/rack -> Gate opens automatically!
    branch = updateIntakeLedgerAndSync(branch, {
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 100,
      kwPerRack: 265,
    });

    const evalRes = evaluateCalculationLedger(branch.intakeLedger!);
    expect(evalRes.gateStatus).toBe('calculated');
    expect(evalRes.computed).not.toBeNull();
    // Exact manual verification:
    // 1.5 MW = 1,500 kW -> ÷ 1.2 PUE = 1,250 kW Gross IT -> -10% SLA = 1,125 kW Net Usable IT
    // 1,125 kW ÷ 265 kW/rack = 4.245 racks -> 4 full racks -> 400 GPUs -> 1,060 kW consumed + 65 kW headroom!
    expect(evalRes.computed!.grossItKw).toBe(1250);
    expect(evalRes.computed!.netUsableItKw).toBe(1125);
    expect(evalRes.computed!.wholeRacks).toBe(4);
    expect(evalRes.computed!.totalGpus).toBe(400);
    expect(evalRes.computed!.actualComputeKwConsumed).toBe(1060);
    expect(evalRes.computed!.unallocatedComputeHeadroomKw).toBe(65);
    expect(evalRes.computed!.bucketRows.find((r) => r.label === 'Use Cases')?.allocatedGpus).toBe(160);
    expect(evalRes.computed!.bucketRows.find((r) => r.label === 'MaaS')?.allocatedGpus).toBe(120);

    // Wave B1 Compute Engine MUST respect the exact 4 racks & 400 GPUs!
    const cs = evaluateComputeStorageDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      branch.intakeLedger
    );
    expect(cs.totalComputeRacks).toBe(4);
    expect(cs.finalProvisionedAccelerators).toBe(400);
    expect(cs.totalComputeItKw).toBe(1060);
  });

  it('never silently rescales partial buckets and supports explicit opt-in assumptions & spoken extraction', () => {
    const empty = createEmptyIntakeLedger('OptInTest', 'ai_factory');
    const ext = extractIntakeLedgerPatchFromUtterance(
      'Location is Chennai, total 2 MW, PUE 1.2, remove 10% for SLA, 50% MaaS, 30% GPUaaS, using VR NVL4 with 100 GPUs per rack at 265 kW per rack.',
      empty
    );
    const merged = mergeIntakeLedgerPatch(empty, ext.ledgerPatch);
    const evalPartial = evaluateCalculationLedger(merged);
    // Buckets sum to 80%, NOT silently rescaled to 62.5% / 37.5%!
    expect(evalPartial.bucketsTotalPct).toBe(80);
    expect(evalPartial.bucketsBalanced).toBe(false);
    expect(merged.workloadBuckets.find((b) => b.label === 'MaaS')?.sharePct).toBe(50);

    // Opt-in explicit assumption fills only missing blocks and tags them ASSUMED
    const assumed = applyExplicitAssumptionsForMissing(createEmptyIntakeLedger('QuickTest', 'ai_factory'));
    const evalAssumed = evaluateCalculationLedger(assumed);
    expect(evalAssumed.gateStatus).toBe('calculated');
    expect(evalAssumed.computed!.steps[0].provenance).toBe('CONTAINS_ASSUMPTION');

    // Canonical memory packet preserves locked values across sessions
    const ws = createBlankDealWorkspace('MemoryTest');
    ws.branches[0] = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Pune',
      totalFacilityMw: 5,
    });
    const packet = buildCanonicalDealMemoryPacket({
      branch: ws.branches[0],
      activeStageLabel: 'stage_1_reqs',
      globalRules: [],
      dealNotes: [],
      savedTranscript: [{ id: 't1', speaker: 'user', text: 'Site is Pune with 5 MW total.' }],
    });
    expect(packet).toContain('Pune');
    expect(packet).toContain('5 MW');
    expect(buildLiveTelemetryDigest(ws.branches[0], 'stage_1_reqs')).toContain('CALCULATION GATE: LOCKED');
  });

  it('waterfalls refined parameters automatically across ALL published waves and wipes outputs when a required input is cleared', () => {
    const ws = createBlankDealWorkspace('Dharamshala AI Factory');
    let branch = ws.branches[0];

    // 1. Lock initial 10 MW parameters & run ALL waves A -> D + compile proposal
    branch = updateIntakeLedgerAndSync(branch, {
      locationCity: 'Dharamshala, Himachal',
      totalFacilityMw: 10,
      pueMode: 'deduct_pct',
      pueValue: 20,
      slaAllowancePct: 10,
      workloadBuckets: [
        { label: 'MaaS', sharePct: 85 },
        { label: 'Use Cases', sharePct: 15 },
      ],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });
    branch = runAllPendingAgentWaves(branch);
    branch = finalizeProposalWithCoS(branch, 'internal');

    expect(branch.agents.role_4_workload.output?.macro.headline).toContain('27 Racks');
    expect(branch.agents.role_6a_compute.output?.macro.headline).toContain('27 Racks');
    expect(branch.agents.role_6a_compute.output?.macro.headline).toContain('2,160');
    expect(branch.designDocument.cosCompiledMarkdown).not.toBeNull();

    // 2. Refine Total MW from 10 MW -> 5 MW in default Manual Queue mode:
    //    Wave A updates immediately, downstream marks out_of_sync (RAG RED), then Recalculate All Waves cascades cleanly!
    branch = updateIntakeLedgerAndSync(branch, { totalFacilityMw: 5 });
    const eval5 = evaluateCalculationLedger(branch.intakeLedger!);
    expect(eval5.computed!.wholeRacks).toBe(13);
    expect(eval5.computed!.totalGpus).toBe(1040);
    expect(branch.agents.role_4_workload.output?.macro.headline).toContain('13 Racks');
    expect(evaluateSystemSyncRag(branch).level).toBe('red');
    expect(branch.designDocument.cosCompiledMarkdown).toBeNull();

    branch = recalculateAllQueuedWaves(branch);
    expect(branch.agents.role_6a_compute.output?.macro.headline).toContain('13 Racks');
    expect(branch.agents.role_6a_compute.output?.macro.headline).toContain('1,040');
    expect(branch.agents.role_6b_network.status).toBe('published');
    expect(branch.agents.role_7_mdc.status).toBe('published');
    expect(branch.agents.role_10_finance.status).toBe('published');

    // 3. Clear Total MW (null): Gate drops back to awaiting_inputs & ALL old calculated outputs are wiped!
    branch = updateIntakeLedgerAndSync(branch, { totalFacilityMw: null });
    expect(evaluateCalculationLedger(branch.intakeLedger!).gateStatus).toBe('awaiting_inputs');
    expect(branch.hasUserConfiguredPhysics).toBe(false);
    expect(branch.agents.role_4_workload.output).toBeNull();
    expect(branch.agents.role_6a_compute.output).toBeNull();
    expect(branch.agents.role_6b_network.output).toBeNull();
    expect(branch.agents.role_7_mdc.output).toBeNull();
    expect(branch.agents.role_10_finance.output).toBeNull();
  });
});

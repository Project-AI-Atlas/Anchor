import { describe, expect, it } from 'vitest';
import { createEmptyIntakeLedger, evaluateCalculationLedger } from './calculationLedger';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import {
  analyzeTurnDeletionImpact,
  applyPueReconciliationChoice,
  deleteCommentaryTurnWithImpact,
  evaluateSystemSyncRag,
  isMeaningfulRequirementUtterance,
  processUnstructuredCommentaryTurn,
  pruneNonDesignChatter,
  recalculateAllQueuedWaves,
  runAllPendingAgentWaves,
  updateIntakeLedgerAndSync,
  updateSiteMdcDesignAndSync,
} from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import { evaluateSiteThermalAndPue } from './siteGeographyAshraeEngine';
import {
  extractIntakeLedgerPatchFromUtterance,
  parseStructuredIntakeToolArgs,
} from './voiceTelemetryDigest';

describe('Phase B4A — PUE 1.2 Ratio Fidelity, Site ASHRAE & Evolving PUE, Summary/Deletion Impact & System RAG', () => {
  it('enforces PUE 1.20 as exact ÷1.20 ratio (never -20% => 1.25) across voice tool & regex extractor', () => {
    const ext = extractIntakeLedgerPatchFromUtterance(
      '10 MW total facility in Dharamshala with PUE 1.2 and 10% SLA allowance',
      createEmptyIntakeLedger('', 'ai_factory')
    );
    expect(ext.ledgerPatch.pueMode).toBe('pue_ratio');
    expect(ext.ledgerPatch.pueValue).toBe(1.2);
    expect(ext.ledgerPatch.locationCity).toBe('Dharamshala');

    const guarded = parseStructuredIntakeToolArgs({ pueDeductionPct: 1.2 });
    expect(guarded.ledgerPatch.pueMode).toBe('pue_ratio');
    expect(guarded.ledgerPatch.pueValue).toBe(1.2);

    const ws = createBlankDealWorkspace('Dharamshala AI Factory');
    const branch = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Dharamshala, Himachal',
      totalFacilityMw: 10,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
      slaAllowancePct: 10,
      workloadBuckets: [
        { label: 'MaaS', sharePct: 85 },
        { label: 'Use Cases', sharePct: 15 },
      ],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });
    const evalRes = evaluateCalculationLedger(branch.intakeLedger!);
    expect(evalRes.computed!.effectivePueRatio).toBe(1.2);
    expect(evalRes.computed!.grossItKw).toBeCloseTo(8333.3, 0);
    expect(evalRes.computed!.netUsableItKw).toBe(7500);
    expect(evalRes.computed!.wholeRacks).toBe(28);
    expect(evalRes.computed!.totalGpus).toBe(2240);
  });

  it('computes real site ASHRAE climate & evolving bottom-up PUE (Dharamshala cool vs 2N/AC switches) and reconciles cleanly', () => {
    const ws = createBlankDealWorkspace('Dharamshala Site');
    let branch = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Dharamshala, Himachal',
      totalFacilityMw: 10,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
      slaAllowancePct: 10,
      workloadBuckets: [{ label: 'MaaS', sharePct: 100 }],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });

    const dharamEval = evaluateSiteThermalAndPue({
      locationCity: 'Dharamshala',
      intakeLedger: branch.intakeLedger,
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: branch.networkFabricDesign,
      siteMdcInput: branch.siteMdcDesign,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    expect(dharamEval.isMatchedSiteDb).toBe(true);
    expect(dharamEval.siteProfile.seismicZone).toBe('Zone V');
    expect(dharamEval.engineeredAnnualPue).toBeLessThan(1.2);
    expect(dharamEval.freeCoolingHoursPct).toBeGreaterThanOrEqual(75);

    branch = updateSiteMdcDesignAndSync(branch, {
      electricalRedundancy: 'two_n',
      switchesAirCooled: true,
    });
    const dharam2n = evaluateSiteThermalAndPue({
      locationCity: 'Dharamshala',
      intakeLedger: branch.intakeLedger,
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: branch.networkFabricDesign,
      siteMdcInput: branch.siteMdcDesign,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    expect(dharam2n.engineeredAnnualPue).toBeGreaterThan(dharamEval.engineeredAnnualPue);

    branch = applyPueReconciliationChoice(branch, 'adopt_engineered', STARTER_ANCHOR_PLAYBOOK);
    expect(branch.intakeLedger?.pueValue).toBe(dharam2n.engineeredAnnualPue);
    expect(branch.siteMdcDesign?.pueDecisionStatus).toBe('adopted_engineered');
  });

  it('blocks casual chat filler from REQ-* register, checks provenance on turn deletion & drives System RAG states', () => {
    expect(isMeaningfulRequirementUtterance('Understood.')).toBe(false);
    expect(isMeaningfulRequirementUtterance("What's next?")).toBe(false);
    expect(isMeaningfulRequirementUtterance('सिद्ध')).toBe(false);
    expect(isMeaningfulRequirementUtterance('10 MW facility in Mumbai with PUE 1.2')).toBe(true);

    const ws = createBlankDealWorkspace('Clean Chat Test');
    let branch = ws.branches[0];
    branch = processUnstructuredCommentaryTurn(branch, 'Understood.');
    branch = processUnstructuredCommentaryTurn(branch, "What's next?");
    expect(branch.requirements.length).toBe(0);

    branch = processUnstructuredCommentaryTurn(
      branch,
      '10 MW facility in Mumbai with PUE 1.2 and 10% SLA allowance'
    );
    expect(branch.requirements.length).toBe(1);

    const pruned = pruneNonDesignChatter(branch);
    expect(pruned.prunedCount).toBeGreaterThanOrEqual(2);
    branch = pruned.nextBranch;
    expect(branch.intakeLedger?.totalFacilityMw).toBe(10);

    const meaningfulTurn = branch.commentary.find(
      (c) => c.kind === 'user_turn' && c.message.includes('10 MW')
    )!;
    const impact = analyzeTurnDeletionImpact(branch, meaningfulTurn.id);
    expect(impact.hasDesignImpact).toBe(true);
    expect(impact.impactedFields).toContain('totalFacilityMw');

    const reverted = deleteCommentaryTurnWithImpact(branch, meaningfulTurn.id, true);
    expect(reverted.intakeLedger?.totalFacilityMw).toBeNull();
    expect(evaluateSystemSyncRag(reverted).level).toBe('red');

    let full = runAllPendingAgentWaves(branch);
    full = applyPueReconciliationChoice(full, 'keep_contractual', STARTER_ANCHOR_PLAYBOOK);
    full = recalculateAllQueuedWaves(full);
    expect(evaluateSystemSyncRag(full, STARTER_ANCHOR_PLAYBOOK).level).toBe('green');
  });
});

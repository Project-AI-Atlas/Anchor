import { describe, expect, it } from 'vitest';
import { evaluateComputeStorageDesign } from './computeStorageEngine';
import {
  processUnstructuredCommentaryTurn,
  runAllPendingAgentWaves,
  updateComputeStorageAndRipple,
  updateStrategyPhysicsAndRipple,
} from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import {
  buildLiveTelemetryDigest,
  normalizeSpokenNumbers,
  parseKoshExtractedStateJson,
  parseStructuredComputeToolArgs,
  parseStructuredStrategyToolArgs,
} from './voiceTelemetryDigest';

describe('Phase B2.3 — Clean Blank Deals, Single-Source Math, Spoken Normalization & Voice Telemetry Sync', () => {
  it('blocks fake hardware figures on a brand-new blank deal until user gives sizing inputs', () => {
    const ws = createBlankDealWorkspace('FreshClient');
    const blankBranch = ws.branches[0];
    expect(blankBranch.hasUserConfiguredPhysics).toBe(false);

    const blankDigest = buildLiveTelemetryDigest(blankBranch, 'stage_1_reqs');
    expect(blankDigest).toContain('BLANK DEAL, NO SIZING INPUTS YET');
    expect(blankDigest).not.toContain('provisioned accelerators');
  });

  it('strictly caps Envelope-Down AI Factory IT power within sanctioned MW even with +5% hot spares', () => {
    const ws = createBlankDealWorkspace('GridCo');
    let branch = ws.branches[0];

    const parsed = parseStructuredStrategyToolArgs(
      {
        clientName: 'GridCo Chennai',
        sizingDirection: 'top_down_envelope',
        scaleValue: 10,
        contractHorizonYears: 5,
        bareMetalGpuAasPct: 50,
        serverlessMaasPct: 30,
        agenticRagAasPct: 20,
      },
      branch
    );
    branch = { ...branch, strategy: { ...branch.strategy, ...parsed.strategyMetaPatch } };
    branch = updateStrategyPhysicsAndRipple(branch, parsed.physicsPatch);
    expect(branch.hasUserConfiguredPhysics).toBe(true);

    const cs = evaluateComputeStorageDesign(branch.strategyPhysics, branch.computeStorageDesign);
    expect(cs.totalCombinedItKw).toBeLessThanOrEqual(10150);
    expect(cs.totalCombinedItKw).toBeGreaterThan(8000);

    const digest = buildLiveTelemetryDigest(branch, 'stage_2_wave_a');
    expect(digest).toContain('[AUTHORITATIVE SCREEN STATE');
    expect(digest).toContain('GridCo Chennai');
    expect(digest).toContain('10 MW IT');
    expect(digest).toContain(`${cs.finalProvisionedAccelerators} accelerators`);
    expect(digest).toContain(`${cs.totalCombinedItKw} kW`);
  });

  it('normalizes spoken English numbers, bidirectional % phrases, and Kosh Fast-JSON extractor outputs', () => {
    expect(
      normalizeSpokenNumbers('ten megawatts with fifty percent bare metal and one point five milliseconds')
    ).toContain('10 MW');

    const ws = createBlankDealWorkspace();
    let branch = ws.branches[0];
    branch = processUnstructuredCommentaryTurn(
      branch,
      'Create an AI factory for BharatCloud with ten megawatts over five years, bare metal fifty percent, serverless MaaS thirty percent, agentic twenty percent, using NVL72 racks.'
    );

    expect(branch.hasUserConfiguredPhysics).toBe(true);
    expect(branch.strategy.clientName).toBe('BharatCloud');
    expect(branch.strategyPhysics.sizingDirection).toBe('top_down_envelope');
    expect(branch.strategyPhysics.targetItEnvelopeMw).toBe(10);
    expect(branch.strategyPhysics.aasMix.bareMetalGpuAasPct).toBe(50);
    expect(branch.strategyPhysics.aasMix.serverlessMaasPct).toBe(30);
    expect(branch.strategyPhysics.aasMix.agenticRagAasPct).toBe(20);
    expect(branch.computeStorageDesign.rackArchitecture).toBe('nvl72_135kw_liquid');

    const extractedJson = parseKoshExtractedStateJson(
      '```json\n{"clientName":"Kaveri AI","sizingDirection":"bottom_up_demand","totalPeakConcurrentSessions":1200}\n```'
    );
    expect(extractedJson?.clientName).toBe('Kaveri AI');
    expect(extractedJson?.totalPeakConcurrentSessions).toBe(1200);
  });

  it('ripples Wave B1 compute edits and updates canonical telemetry cleanly', () => {
    const ws = createBlankDealWorkspace('Apex Sovereign Cloud');
    let branch = ws.branches[0];
    const stratArgs = parseStructuredStrategyToolArgs(
      { sizingDirection: 'bottom_up_demand', scaleValue: 900, contractHorizonYears: 5 },
      branch
    );
    branch = updateStrategyPhysicsAndRipple(branch, stratArgs.physicsPatch);
    branch = runAllPendingAgentWaves(branch);
    const csPatch = parseStructuredComputeToolArgs(
      { rackArchitecture: 'nvl72_135kw_liquid', spareReservePct: 10 },
      branch
    );
    branch = updateComputeStorageAndRipple(branch, csPatch);
    expect(branch.agents.role_6b_network.status).toBe('out_of_sync');
    const digest = buildLiveTelemetryDigest(branch, 'stage_3_wave_b1');
    expect(digest).toContain('Out-of-Sync:');
  });
});

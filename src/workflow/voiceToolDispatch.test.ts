import { describe, expect, it } from 'vitest';
import { sanitizeToolDeclarationsForGeminiLive } from '../platform/models/liveVoiceAdapter';
import {
  processUnstructuredCommentaryTurn,
  runAllPendingAgentWaves,
  updateComputeStorageAndRipple,
  updateIntakeLedgerAndSync,
  updateStrategyPhysicsAndRipple,
} from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import {
  buildLiveTelemetryDigest,
  normalizeSpokenNumbers,
  parseKoshExtractedStateJson,
  parseStructuredComputeToolArgs,
  parseStructuredIntakeToolArgs,
} from './voiceTelemetryDigest';

describe('Phase B2.4 — Voice Tool Dispatch, Spoken Normalization & Gated Telemetry Digest', () => {
  it('holds calculation gate locked on a fresh blank deal until all 6 building blocks are provided', () => {
    const ws = createBlankDealWorkspace('FreshClient');
    const blankDigest = buildLiveTelemetryDigest(ws.branches[0], 'stage_1_reqs');
    expect(blankDigest).toContain('CALCULATION GATE: LOCKED');
    expect(blankDigest).toContain('MISSING BUILDING BLOCKS');
  });

  it('unlocks verified step-by-step telemetry when structured AI Factory inputs are recorded', () => {
    const ws = createBlankDealWorkspace('GridCo Chennai');
    let branch = ws.branches[0];

    const parsed = parseStructuredIntakeToolArgs({
      clientName: 'GridCo Chennai',
      locationCity: 'Chennai',
      totalFacilityMw: 10,
      pueRatio: 1.2,
      slaAllowancePct: 10,
      workloadBucketsSpec: 'GPUaaS:50, MaaS:30, Use Cases:20',
      acceleratorLabel: 'VR NVL4',
      gpusPerRack: 100,
      kwPerRack: 265,
    });
    branch = updateIntakeLedgerAndSync(branch, parsed.ledgerPatch);

    const digest = buildLiveTelemetryDigest(branch, 'stage_1_reqs');
    expect(digest).toContain('[AUTHORITATIVE VERIFIED STEP-BY-STEP CALCULATION LEDGER');
    expect(digest).toContain('Chennai');
    expect(digest).toContain('10 MW');
    expect(digest).toContain('28 Full Racks');
    expect(digest).toContain('2,800');
  });

  it('normalizes spoken English numbers, bidirectional % phrases, and Kosh JSON outputs', () => {
    expect(
      normalizeSpokenNumbers('one point five megawatts with ten percent SLA and one hundred GPUs')
    ).toContain('1.5 MW');

    const ws = createBlankDealWorkspace();
    let branch = ws.branches[0];
    branch = processUnstructuredCommentaryTurn(
      branch,
      'Deal for BharatCloud in Mumbai, total two megawatts, PUE 1.2, remove ten percent for SLA, 50% MaaS, 50% GPUaaS, VR NVL4 100 GPUs per rack at 265 kW per rack.'
    );

    expect(branch.intakeLedger?.locationCity).toBe('Mumbai');
    expect(branch.intakeLedger?.totalFacilityMw).toBe(2);
    expect(branch.intakeLedger?.pueValue).toBe(1.2);
    expect(branch.intakeLedger?.slaAllowancePct).toBe(10);
    expect(branch.intakeLedger?.gpusPerRack).toBe(100);
    expect(branch.intakeLedger?.kwPerRack).toBe(265);

    const extractedJson = parseKoshExtractedStateJson(
      '```json\n{"locationCity":"Hyderabad","totalFacilityMw":3.5,"pueRatio":1.2}\n```'
    );
    expect(extractedJson?.locationCity).toBe('Hyderabad');
    expect(extractedJson?.totalFacilityMw).toBe(3.5);
  });

  it('ripples Wave B1 compute edits downstream cleanly', () => {
    const ws = createBlankDealWorkspace('Apex Sovereign Cloud');
    let branch = ws.branches[0];
    branch = updateStrategyPhysicsAndRipple(branch, {
      sizingDirection: 'bottom_up_demand',
      totalPeakConcurrentSessions: 900,
      contractHorizonYears: 5,
    });
    branch = runAllPendingAgentWaves(branch);
    const csPatch = parseStructuredComputeToolArgs(
      { rackArchitecture: 'nvl72_135kw_liquid', spareReservePct: 10 },
      branch
    );
    branch = updateComputeStorageAndRipple(branch, csPatch);
    expect(branch.agents.role_6b_network.status).toBe('out_of_sync');
  });

  it('strips empty OBJECT properties from tool declarations so Gemini Live never rejects setup with WS 1007', () => {
    const sanitized = sanitizeToolDeclarationsForGeminiLive([
      {
        name: 'empty_obj_tool',
        description: 'No args',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'valid_tool',
        description: 'With args',
        parameters: {
          type: 'OBJECT',
          properties: { scope: { type: 'STRING', description: 'full' } },
          required: ['scope'],
        },
      },
    ]);
    expect(sanitized[0]).not.toHaveProperty('parameters');
    expect(sanitized[1]).toHaveProperty('parameters');
  });
});

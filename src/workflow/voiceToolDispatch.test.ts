import { describe, expect, it } from 'vitest';
import {
  processUnstructuredCommentaryTurn,
  runAllPendingAgentWaves,
  updateComputeStorageAndRipple,
  updateStrategyPhysicsAndRipple,
} from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import {
  buildLiveTelemetryDigest,
  parseStructuredComputeToolArgs,
  parseStructuredStrategyToolArgs,
} from './voiceTelemetryDigest';

describe('Phase B2.2 — Live Voice Tool Dispatch & Authoritative Deterministic Telemetry Grounding', () => {
  it('starts a blank deal, applies structured AI Factory 10 MW inputs, and emits exact non-hallucinated telemetry', () => {
    const ws = createBlankDealWorkspace('GridCo');
    let branch = ws.branches[0];
    expect(branch.strategy.clientName).toBe('GridCo');
    expect(branch.requirements.length).toBe(0);

    const parsed = parseStructuredStrategyToolArgs(
      {
        clientName: 'GridCo Chennai',
        sizingDirection: 'top_down_envelope',
        targetItEnvelopeMw: 10,
        contractHorizonYears: 5,
        bareMetalGpuAasPct: 50,
        fineTuningAasPct: 0,
        serverlessMaasPct: 30,
        agenticRagAasPct: 20,
      },
      branch
    );

    branch = { ...branch, strategy: { ...branch.strategy, ...parsed.strategyMetaPatch } };
    branch = updateStrategyPhysicsAndRipple(branch, parsed.physicsPatch);

    const digest = buildLiveTelemetryDigest(branch, 'stage_2_wave_a');
    expect(digest).toContain('[LIVE DETERMINISTIC TELEMETRY');
    expect(digest).toContain('GridCo Chennai');
    expect(digest).toContain('10 MW IT');
    expect(digest).toContain('BM 50%');
    expect(digest).toContain('MaaS 30%');
    expect(digest).toContain('Agentic 20%');
    expect(digest).toContain('provisioned accelerators');
    expect(digest.toLowerCase()).not.toContain('2x2');
  });

  it('applies Wave B1 compute/storage tool updates, ripples downstream tracks OUT_OF_SYNC, and updates telemetry', () => {
    const ws = createBlankDealWorkspace('Apex Sovereign Cloud');
    let branch = ws.branches[0];

    const stratArgs = parseStructuredStrategyToolArgs(
      {
        sizingDirection: 'bottom_up_demand',
        totalPeakConcurrentSessions: 900,
        contractHorizonYears: 5,
        requiresCoherentSmpMemory: true,
        avgAgentStepsPerTask: 16,
        toolWaitDwellSec: 5,
      },
      branch
    );
    branch = updateStrategyPhysicsAndRipple(branch, stratArgs.physicsPatch);
    branch = runAllPendingAgentWaves(branch);
    expect(branch.agents.role_6b_network.status).toBe('published');

    const beforeDigest = buildLiveTelemetryDigest(branch, 'stage_3_wave_b1');
    const csPatch = parseStructuredComputeToolArgs(
      {
        rackArchitecture: 'nvl72_135kw_liquid',
        spareReservePct: 10,
        fp8Fp4Quantization: true,
        warmKvRdmaOffload: true,
      },
      branch
    );
    branch = updateComputeStorageAndRipple(branch, csPatch);

    expect(branch.agents.role_6a_compute.status).toBe('published');
    expect(branch.agents.role_6b_network.status).toBe('out_of_sync');

    const afterDigest = buildLiveTelemetryDigest(branch, 'stage_3_wave_b1');
    expect(afterDigest).toContain('Out-of-Sync:');
    expect(afterDigest).toContain('Coherent SMP: Yes');
    expect(afterDigest).not.toBe(beforeDigest);
  });

  it('extracts client name, container count, latency, and horizon from unstructured commentary on a blank deal', () => {
    const ws = createBlankDealWorkspace();
    let branch = ws.branches[0];
    expect(branch.strategy.clientName).toBe('Untitled Pursuit');

    branch = processUnstructuredCommentaryTurn(
      branch,
      'Start a fleet for RailNet with 80 moving containers running classical ML under 1.5 ms latency for a 7-year horizon.'
    );

    expect(branch.strategy.clientName).toBe('RailNet');
    expect(branch.strategyPhysics.sizingDirection).toBe('fleet_unit_x_sites');
    expect(branch.strategyPhysics.edgeFleet.fleetContainerCount).toBe(80);
    expect(branch.strategyPhysics.edgeFleet.latencyCeilingMs).toBe(1.5);
    expect(branch.strategyPhysics.contractHorizonYears).toBe(7);

    const digest = buildLiveTelemetryDigest(branch, 'stage_1_reqs');
    expect(digest).toContain('RailNet');
    expect(digest).toContain('80 rugged containers');
    expect(digest).toContain('<=1.5ms p99.9');
  });
});

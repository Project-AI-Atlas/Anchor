import { describe, expect, it } from 'vitest';
import { runAllPendingAgentWaves, updateStrategyPhysicsAndRipple } from './pursuitEngine';
import { buildCheckpointRangeStoryline, buildStageRangeStoryline } from './pursuitNarrator';
import { PURSUIT_SCENARIOS } from './pursuitScenarios';
import { evaluateStrategyWorkloadPhysics } from './strategyWorkloadEngine';

describe('Phase B1 — Strategy, Model Selector Physics, Multi-Pool Mandate & From-To Storyline', () => {
  it('computes heterogeneous multi-pool compute & G3.5 KV offload for Sovereign DC Model Selector mix', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'sovereign_dc_mission')!.buildWorkspace();
    const res = evaluateStrategyWorkloadPhysics(ws.branches[0].strategyPhysics);

    expect(res.sizingDirection).toBe('bottom_up_demand');
    expect(res.pools.length).toBeGreaterThanOrEqual(3);
    expect(res.totalAccelerators).toBeGreaterThan(50);
    expect(res.requiresWarmKvOffloadTier).toBe(true);
    expect(res.recommendedG35KvStorageTb).toBeGreaterThanOrEqual(32);
    expect(res.throughputHonestyBadge).toBe('WORKLOAD_DERIVED');
  });

  it('scales Top-Down 10 MW AI Factory across Bare-Metal, MaaS & Agentic-aaS heterogeneous pods', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'commercial_aif_10mw')!.buildWorkspace();
    const res = evaluateStrategyWorkloadPhysics(ws.branches[0].strategyPhysics);

    expect(res.sizingDirection).toBe('top_down_envelope');
    expect(res.totalEstimatedItKw).toBeGreaterThan(7500);
    expect(res.throughputHonestyBadge).toBe('REFERENCE_BENCHMARK');
    expect(res.pools.some((p) => p.poolId === 'pool_rack_scale_liquid_hbm')).toBe(true);
    expect(res.pools.some((p) => p.poolId === 'pool_pcie_gddr7_inference')).toBe(true);
  });

  it('models 80 moving real-time classical-ML containers without LLM HBM bloat', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'mobile_classical_ml_fleet')!.buildWorkspace();
    const res = evaluateStrategyWorkloadPhysics(ws.branches[0].strategyPhysics);

    expect(res.sizingDirection).toBe('fleet_unit_x_sites');
    expect(res.totalResidentKvCacheGb).toBe(0);
    expect(res.recommendedG35KvStorageTb).toBe(0);
    expect(res.throughputHonestyBadge).toBe('REALTIME_DETERMINISTIC');
    expect(res.pools[0].poolId).toBe('pool_rugged_simd_edge');
  });

  it('ripples live Model Selector edits downstream and generates From-To voice storylines', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'sovereign_dc_mission')!.buildWorkspace();
    let branch = runAllPendingAgentWaves(ws.branches[0]);
    expect(branch.agents.role_6a_compute.status).toBe('published');

    branch = updateStrategyPhysicsAndRipple(branch, {
      totalPeakConcurrentSessions: 1400,
      modelSelector: {
        fastStructuredPct: 10,
        conversationalRagPct: 25,
        longContextAuditPct: 25,
        deepReasoningAgenticPct: 40,
      },
    });
    expect(branch.agents.role_4_workload.status).toBe('published');
    expect(branch.agents.role_6a_compute.status).toBe('out_of_sync');

    const plan = buildStageRangeStoryline(branch, 'stage_1_reqs', 'stage_7_dossier');
    expect(plan.beats.length).toBe(7);
    expect(plan.combinedScript.toLowerCase()).not.toContain('2x2');
    expect(plan.combinedScript).toContain('Model Selector');

    const chkDiff = buildCheckpointRangeStoryline(ws.checkpoints[0], ws.checkpoints[0]);
    expect(chkDiff.beats.length).toBe(1);
  });
});

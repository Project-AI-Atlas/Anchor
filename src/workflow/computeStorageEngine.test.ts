import { describe, expect, it } from 'vitest';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
} from './computeStorageEngine';
import {
  runAllPendingAgentWaves,
  updateComputeStorageAndRipple,
} from './pursuitEngine';
import { PURSUIT_SCENARIOS } from './pursuitScenarios';

describe('Phase B2 — Role 6a Core Compute, 6-Rung Runtime Ladder & Role 5 5-Tier Storage', () => {
  it('reduces Demand-Up GPU count via 6-rung runtime optimization and injects storage RDMA ports', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'sovereign_dc_mission')!.buildWorkspace();
    const branch = ws.branches[0];

    const baselineNoOpt = evaluateComputeStorageDesign(branch.strategyPhysics, {
      ...createDefaultComputeStorageInput(branch.strategyPhysics),
      spareReservePct: 0,
      runtimeLadder: {
        continuousBatching: true,
        fp8Fp4Quantization: false,
        prefixRadixCaching: false,
        speculativeDecoding: false,
        disaggregatedPrefillDecode: false,
        warmKvRdmaOffload: false,
      },
    });

    const fullOpt = evaluateComputeStorageDesign(branch.strategyPhysics, {
      ...createDefaultComputeStorageInput(branch.strategyPhysics),
      spareReservePct: 0,
      runtimeLadder: {
        continuousBatching: true,
        fp8Fp4Quantization: true,
        prefixRadixCaching: true,
        speculativeDecoding: true,
        disaggregatedPrefillDecode: true,
        warmKvRdmaOffload: true,
      },
    });

    expect(fullOpt.effectiveThroughputMultiplier).toBeGreaterThan(1.7);
    expect(fullOpt.acceleratorsSavedByRuntime).toBeGreaterThan(0);
    expect(fullOpt.finalProvisionedAccelerators).toBeLessThan(baselineNoOpt.finalProvisionedAccelerators);
    expect(fullOpt.totalStorageRdmaPorts).toBeGreaterThan(0);
    expect(fullOpt.computeBlocks[0].elevationTemplate.length).toBeGreaterThanOrEqual(4);
  });

  it('produces rugged 18U sealed-DX edge pods and FIPS ring buffers for Mobile Classical-ML Fleet', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'mobile_classical_ml_fleet')!.buildWorkspace();
    const res = evaluateComputeStorageDesign(
      ws.branches[0].strategyPhysics,
      ws.branches[0].computeStorageDesign
    );

    expect(res.isEdgeFleet).toBe(true);
    expect(res.computeBlocks[0].coolingClass).toBe('Sealed DX Rugged');
    expect(res.storageTiers.some((t) => t.tierCode === 'G2' && t.usableTb > 500)).toBe(true);
    expect(res.maxRackPointLoadKg).toBeLessThan(600);
  });

  it('publishes live Role 6a/5 outputs in DAG and ripples Wave B1 edits downstream to Network/MDC/Finance', () => {
    const ws = PURSUIT_SCENARIOS.find((s) => s.id === 'commercial_aif_10mw')!.buildWorkspace();
    let branch = runAllPendingAgentWaves(ws.branches[0]);

    expect(branch.agents.role_6a_compute.output?.deepDive.bomStubs.length).toBeGreaterThan(0);
    expect(branch.agents.role_5_runtime_storage.output?.deepDive.bomStubs.length).toBeGreaterThan(0);
    expect(branch.agents.role_6b_network.status).toBe('published');

    branch = updateComputeStorageAndRipple(branch, {
      rackArchitecture: 'nvl72_135kw_liquid',
      spareReservePct: 10,
    });
    expect(branch.agents.role_6a_compute.status).toBe('published');
    expect(branch.agents.role_5_runtime_storage.status).toBe('published');
    expect(branch.agents.role_6b_network.status).toBe('out_of_sync');
    expect(branch.agents.role_7_mdc.status).toBe('out_of_sync');
    expect(branch.agents.role_10_finance.status).toBe('out_of_sync');
  });
});

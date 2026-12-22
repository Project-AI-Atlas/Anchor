import { describe, expect, it } from 'vitest';
import { GLOBAL_PERSONA_REGISTRY } from '../platform/personas/agentPersonas';
import {
  buildSpecialistVoicePersona,
  resolveSpecialistAgentIdFromQuery,
} from '../platform/personas/specialistVoicePersonas';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
} from './networkFabricEngine';
import {
  runAllPendingAgentWaves,
  toggleOptionalSpecialist,
  updateIntakeLedgerAndSync,
  updateNetworkFabricAndRipple,
} from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import {
  buildLiveTelemetryDigest,
  parseStructuredNetworkToolArgs,
} from './voiceTelemetryDigest';

describe('Phase B3 — 4-Plane Network Fabric, Rack Cable Diagram, Copper vs Fiber Lengths & Specialist Handoff', () => {
  it('calculates 4-plane switches, Manhattan rack-to-rack EW/NS/OOB cable lengths, copper vs fiber split, and BOM from locked 10 MW ledger', () => {
    const ws = createBlankDealWorkspace('Dharamshala AI Factory');
    let branch = ws.branches[0];

    expect(branch.agents.role_12_research.status).toBe('dormant_opt_in');
    expect(branch.agents.role_3_sovereignty.status).toBe('dormant_opt_in');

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

    expect(branch.agents.role_12_research.status).toBe('dormant_opt_in');
    expect(branch.agents.role_3_sovereignty.status).toBe('dormant_opt_in');
    expect(branch.agents.role_6b_network.status).toBe('published');
    expect(branch.agents.role_6b_network.output?.deepDive.calculationSteps?.length).toBe(5);

    const morInput = {
      ...createDefaultNetworkFabricInput(branch.strategyPhysics),
      spinePlacement: 'middle_of_row' as const,
      interconnectMedia: 'auto_reach_hybrid' as const,
    };
    const eorInput = {
      ...morInput,
      spinePlacement: 'end_of_row' as const,
    };

    const morRes = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      morInput,
      branch.intakeLedger
    );
    const eorRes = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      eorInput,
      branch.intakeLedger
    );

    expect(morRes.physicalRacks.length).toBeGreaterThanOrEqual(29);
    expect(morRes.cableRuns.some((r) => r.plane === 'EW')).toBe(true);
    expect(morRes.cableRuns.some((r) => r.plane === 'NS')).toBe(true);
    expect(morRes.cableRuns.some((r) => r.plane === 'OOB')).toBe(true);
    expect(morRes.totalCableLinearMeters).toBeLessThan(eorRes.totalCableLinearMeters);
    expect(morRes.bomRows.some((b) => b.slotCode.startsWith('WBS-2.3-CBL-'))).toBe(true);

    const voicePatch = parseStructuredNetworkToolArgs({
      scaleOutTech: 'spectrum_x_roce_800g',
      oversubscriptionRatio: 2,
      interconnectMedia: 'osfp_dr8_optical',
      spinePlacement: 'end_of_row',
    });
    branch = updateNetworkFabricAndRipple(branch, voicePatch);
    const digest = buildLiveTelemetryDigest(branch, 'stage_4_wave_b2');
    expect(digest).toContain('800G RoCEv2');
    expect(digest).toContain('2:1 Oversubscribed');
    expect(digest).toContain('Total Linear Cable:');
  });

  it('activates optional Bespoke Research or Sovereignty strictly on explicit opt-in and guarantees distinct specialist voice IDs', () => {
    const ws = createBlankDealWorkspace('Commercial Factory');
    let branch = ws.branches[0];
    expect(branch.agents.role_3_sovereignty.status).toBe('dormant_opt_in');

    branch = toggleOptionalSpecialist(
      branch,
      'role_3_sovereignty',
      true,
      'Customer requested air-gapped FIPS HSM sovereign enclave.'
    );
    expect(branch.agents.role_3_sovereignty.status).toBe('published');
    expect(branch.agents.role_3_sovereignty.output?.macro.headline).toContain('Sovereign Enclave');

    const principal = GLOBAL_PERSONA_REGISTRY[0];
    const netPersona = buildSpecialistVoicePersona('role_6b_network', principal);
    expect(netPersona.voiceId).not.toBe(principal.voiceId);
    expect(resolveSpecialistAgentIdFromQuery('bring in the network cable architect')).toBe('role_6b_network');
    expect(resolveSpecialistAgentIdFromQuery('MDC thermal climate lead')).toBe('role_7_mdc');
  });
});

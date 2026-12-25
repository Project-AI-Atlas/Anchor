import { describe, expect, it } from 'vitest';
import {
  buildSessionResumePromptFromCheckpoint,
  buildSpecialistContinuationPrompt,
  loadConversationCheckpoint,
  serializeCheckpointIntoSummary,
  updateConversationCheckpointTurn,
} from './conversationCheckpointStore';
import {
  createDefaultMdcDeepConfig,
  evaluateMdcDeepEngineering,
} from './mdcDeepEngineeringEngine';
import { createDefaultNetworkFabricInput } from './networkFabricEngine';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import { updateIntakeLedgerAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import { resolveViewportIntentFromAgentNarrative, resolveViewportIntentFromUtterance } from './viewportContextRouter';
import { formatMdcDeepSpecsForTool } from './voiceTelemetryDigest';

describe('Phase B4 Drop B — Universal Screen Router, Deep UPS/VESDA/IBMS & Last-Touch Conversation Checkpoint', () => {
  it('routes every spoken MDC, Network, Compute & 3D Camera query deterministically to the exact screen', () => {
    expect(resolveViewportIntentFromUtterance('Show me the UPS and battery bank SLD')?.viewKey).toBe('electrical_sld');
    expect(resolveViewportIntentFromUtterance('Tell me about U.P.S. details')?.viewKey).toBe('electrical_sld');
    expect(resolveViewportIntentFromUtterance('Show U P S battery backup')?.viewKey).toBe('electrical_sld');
    expect(resolveViewportIntentFromAgentNarrative('We are deploying 10x 1200 kVA modular UPS frames with UL 9540A Li-Ion battery cabinets')?.viewKey).toBe('electrical_sld');
    expect(resolveViewportIntentFromAgentNarrative('For fire safety we have VESDA-E aspirating detectors and Novec 1230 cylinders')?.viewKey).toBe('fire_vesda_ibms');
    expect(resolveViewportIntentFromAgentNarrative('The primary water pumps circulate 420 m3/hr through the buffer tank and adiabatic coolers')?.viewKey).toBe('thermal_water_loop');
    expect(resolveViewportIntentFromUtterance('Walk me through the water loop pumps and makeup tanks')?.viewKey).toBe('thermal_water_loop');
    expect(resolveViewportIntentFromUtterance('What is our VESDA fire suppression and IBMS design?')?.viewKey).toBe('fire_vesda_ibms');
    expect(resolveViewportIntentFromUtterance('Show me underneath the false floor of container 2')?.viewKey).toBe('container_underfloor');
    expect(resolveViewportIntentFromUtterance('Show me the deep dive of the calculation of PUE of 1.14')?.viewKey).toBe('pue_ashrae_calc');
    expect(resolveViewportIntentFromUtterance('Take me out to the 3D electrical diesel yard')?.viewKey).toBe('hall_3d_electrical_yard');
    expect(resolveViewportIntentFromUtterance('Zoom in closer on container 3 in 3D')?.viewKey).toBe('hall_3d_zoom_in');
    const c3 = resolveViewportIntentFromUtterance('Do a 3D walkthrough of container 3');
    expect(c3?.viewKey).toBe('hall_3d_single_container');
    expect(c3?.containerIndex).toBe(3);
  });

  it('persists last-touch conversation checkpoints inside deal JSON summary and builds warm resume-from-checkpoint prompts without re-introducing agents', () => {
    const cp = updateConversationCheckpointTurn({
      dealId: 'deal-test-1',
      existing: null,
      activeAgentId: 'role_7_mdc',
      activeAgentName: 'Siddharth',
      stageId: 'stage_5_wave_c',
      viewportSummary: 'Electrical SLD, Switchgear, UPS & Diesel Stock (DWG-05)',
      userTopic: 'Reviewing 1200 kVA modular UPS and 48h diesel stock',
      agentTakeaway: '4-to-3 modular UPS with UL 9540A Li-Ion batteries saves +0.015 PUE',
    });
    const serialized = serializeCheckpointIntoSummary('10 MW Dharamshala AI Factory', cp);
    const reloaded = loadConversationCheckpoint('deal-other-device', serialized);
    expect(reloaded).not.toBeNull();
    expect(reloaded!.lastUserTopic).toContain('1200 kVA modular UPS');
    expect(reloaded!.alreadyIntroducedAgents).toContain('role_7_mdc');

    const prompt = buildSessionResumePromptFromCheckpoint({
      checkpoint: reloaded!,
      activeAgentName: 'Maitreyi',
    });
    expect(prompt).toContain('do NOT re-introduce yourself');
    expect(prompt).toContain('would you like to continue from this point');
    expect(prompt).toContain('1200 kVA modular UPS');

    const spPrompt = buildSpecialistContinuationPrompt({
      humanName: 'Siddharth',
      roleTitle: 'MDC & Site Architect',
      wbsCode: 'WBS-3.1',
      alreadyMet: true,
      checkpoint: reloaded,
      principalName: 'Maitreyi',
      telemetryDigest: '10 MW Dharamshala',
    });
    expect(spPrompt).toContain('STRICT ANTI-PREAMBLE RULE');
    expect(spPrompt).toContain('1200 kVA modular UPS');
  });

  it('computes deep UPS internals (IGBT frames, UL 9540A Li-Ion, UPS CRACs) and full VESDA-E / Novec 1230 / IBMS / CCTV specs', () => {
    const ws = createBlankDealWorkspace('Dharamshala Drop B');
    const branch = updateIntakeLedgerAndSync(ws.branches[0], {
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

    const res = evaluateMdcDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: createDefaultNetworkFabricInput(branch.strategyPhysics),
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      config: createDefaultMdcDeepConfig(),
    });

    expect(res.electrical.upsInternalModulesPerFrame).toContain('IGBT');
    expect(res.electrical.batterySafetyAndVentilation).toContain('UL 9540A');
    expect(res.fireAndIbms.vesdaDetectorCount).toBeGreaterThanOrEqual(2);
    expect(res.fireAndIbms.cleanAgentMassKg).toBeGreaterThan(200);
    expect(res.fireAndIbms.ibmsTotalIoPoints).toBeGreaterThan(200);
    expect(formatMdcDeepSpecsForTool(branch, 'ups')).toContain('DWG-05');
    expect(formatMdcDeepSpecsForTool(branch, 'vesda')).toContain('DWG-08');
  });
});

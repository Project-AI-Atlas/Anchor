import { describe, expect, it } from 'vitest';
import {
  AGENT_DAG_SPECS,
  applyStagedChangeToBranch,
  createCheckpointSnapshot,
  diffPursuitCheckpoints,
  finalizeProposalWithCoS,
  forkBranchWithStagedChange,
  freezeRequirementsAndInjectMemory,
  issuePrincipalReworkDirective,
  previewMidPursuitChange,
  processUnstructuredCommentaryTurn,
  runAllPendingAgentWaves,
  stepNextAgentWave,
} from './pursuitEngine';
import { createDefaultDealAdvisorProfile } from '../platform/locale/geoVoiceLocale';
import { createBlankDealWorkspace, PURSUIT_SCENARIOS, SAMPLE_TEMPLATE_SCENARIOS } from './pursuitScenarios';

describe('Phase A — Pursuit Coordination Spine, Prerequisite DAG, Versioning & Blast-Radius Engine', () => {
  it('captures unstructured classical-ML mobile container inputs without LLM form rigidity', () => {
    const blankWs = PURSUIT_SCENARIOS.find((s) => s.id === 'blank_open_discovery')!.buildWorkspace();
    let branch = blankWs.branches[0];
    expect(branch.requirements.length).toBe(0);

    branch = processUnstructuredCommentaryTurn(
      branch,
      'Customer wants 120 moving containers across the country running real-time classical ML under 1.5 ms latency for a 7-year contract.'
    );

    expect(branch.strategy.workloadRegime).toBe('classical_ml_realtime');
    expect(branch.strategy.spatialTopology).toBe('mobile_relocatable_fleet');
    expect(branch.strategy.sizingDirection).toBe('fleet_unit_x_sites');
    expect(branch.strategy.contractDurationLabel).toContain('7-Year');
    expect(branch.requirements.length).toBe(1);
  });

  it('enforces Wave A immediate start vs Wave B1 -> B2 -> C -> D waiting on prerequisites', () => {
    const mobileWs = PURSUIT_SCENARIOS.find((s) => s.id === 'mobile_classical_ml_fleet')!.buildWorkspace();
    let branch = freezeRequirementsAndInjectMemory(mobileWs.branches[0], true);

    // Wave A has 0 prereqs -> assumed/running immediately; Wave B1..D hold on waiting_prereq
    expect(branch.agents.role_4_workload.status).toBe('assumed');
    expect(branch.agents.role_6a_compute.status).toBe('waiting_prereq');
    expect(branch.agents.role_6b_network.status).toBe('waiting_prereq');
    expect(branch.agents.role_7_mdc.status).toBe('waiting_prereq');
    expect(branch.agents.role_10_finance.status).toBe('waiting_prereq');

    // Step 1 executes ONLY active Wave A tracks (Bespoke Research & Sovereignty stay dormant unless opted in!)
    const step1 = stepNextAgentWave(branch);
    branch = step1.nextBranch;
    expect(step1.executedAgents).toEqual(['role_4_workload']);
    expect(branch.agents.role_12_research.status).toBe('dormant_opt_in');
    expect(branch.agents.role_3_sovereignty.status).toBe('dormant_opt_in');
    expect(branch.agents.role_6a_compute.status).toBe('waiting_prereq');

    // Step 2 executes ONLY Wave B1 (Compute + Runtime/Storage)
    const step2 = stepNextAgentWave(branch);
    branch = step2.nextBranch;
    expect(step2.executedAgents).toEqual(['role_6a_compute', 'role_5_runtime_storage']);
    expect(branch.agents.role_6a_compute.memory.upstreamInputsReceived.length).toBe(1);

    // Step 3 executes ONLY Wave B2 (Network / Edge Interconnect)
    const step3 = stepNextAgentWave(branch);
    branch = step3.nextBranch;
    expect(step3.executedAgents).toEqual(['role_6b_network']);

    // Step 4 executes Wave C (Parallel MDC, Cloud/Fleet, Benchmark, Ops)
    const step4 = stepNextAgentWave(branch);
    branch = step4.nextBranch;
    expect(step4.executedAgents).toEqual([
      'role_7_mdc',
      'role_8_cloud_fleet',
      'role_9_benchmark',
      'role_2_ops',
    ]);

    // Step 5 executes Wave D (Commercials) and triggers Principal Architect Coherence Audit
    const step5 = stepNextAgentWave(branch);
    branch = step5.nextBranch;
    expect(step5.executedAgents).toEqual(['role_10_finance']);
    expect(branch.stageStatus).toBe('principal_review');
    expect(branch.designDocument.principalCoherenceStatus).toBe('coherent_ready');
  });

  it('runs selective mid-pursuit blast-radius analysis preserving untouched tracks & invalidating dependents', () => {
    const sdcWs = PURSUIT_SCENARIOS.find((s) => s.id === 'sovereign_dc_mission')!.buildWorkspace();
    let branch = runAllPendingAgentWaves(sdcWs.branches[0]);
    const chkBefore = createCheckpointSnapshot(branch, 'Pre-Corrigendum');

    // Preview mid-pursuit network design change (Role 6b)
    branch = previewMidPursuitChange(branch, {
      layer: 'design',
      title: 'Switch to Adjacent Liquid Busbar XDR Switches',
      description: 'Cut optical transceiver watts via <=4m copper ACC cables.',
      designAgentId: 'role_6b_network',
    });

    const report = branch.stagedImpactReport!;
    expect(report).not.toBeNull();
    // Wave A and Wave B1 must remain UNTOUCHED!
    expect(report.untouchedAgents).toContain('role_4_workload');
    expect(report.untouchedAgents).toContain('role_6a_compute');
    expect(report.untouchedAgents).toContain('role_5_runtime_storage');
    // Network + downstream MDC, Cloud, Benchmark, Finance must be invalidated in DAG order
    expect(report.invalidatedAgentsInOrder).toEqual([
      'role_6b_network',
      'role_7_mdc',
      'role_8_cloud_fleet',
      'role_9_benchmark',
      'role_10_finance',
    ]);

    branch = applyStagedChangeToBranch(branch, false);
    expect(branch.agents.role_6a_compute.status).toBe('published');
    expect(branch.agents.role_6b_network.status).toBe('out_of_sync');
    expect(branch.agents.role_7_mdc.status).toBe('out_of_sync');

    const chkAfter = createCheckpointSnapshot(branch, 'Post-Change');
    const diff = diffPursuitCheckpoints(chkBefore, chkAfter);
    expect(diff.componentChanges.find((c) => c.agentId === 'role_6b_network')?.rightStatus).toBe('out_of_sync');
    expect(diff.componentChanges.find((c) => c.agentId === 'role_6a_compute')?.rightStatus).toBe('published');
  });

  it('flags upward requirement deviation conflicts, supports Option B branch forking, rework & CoS external masking', () => {
    let ws = PURSUIT_SCENARIOS.find((s) => s.id === 'sovereign_dc_mission')!.buildWorkspace();
    ws.branches[0] = runAllPendingAgentWaves(ws.branches[0]);

    const deviationPreset = PURSUIT_SCENARIOS[0].midPursuitPresets.find(
      (p) => p.id === 'sdc_design_air_hall_deviation'
    )!;
    ws.branches[0] = previewMidPursuitChange(ws.branches[0], deviationPreset.proposal);
    expect(ws.branches[0].stagedImpactReport?.upwardConflicts.length).toBe(1);
    expect(ws.branches[0].stagedImpactReport?.recommendedAction).toBe('fork_option_branch');

    // Fork as Alternate Option B while preserving Baseline untouched
    ws = forkBranchWithStagedChange(ws, 'Alt-B Segregated Hall');
    expect(ws.branches.length).toBe(2);
    const baseline = ws.branches[0];
    let forked = ws.branches[1];
    expect(baseline.designDocument.principalCoherenceStatus).toBe('coherent_ready');
    expect(forked.agents.role_6b_network.status).toBe('conflict');

    // Principal Architect issues Rework Directive to resolve conflict on forked branch
    forked = issuePrincipalReworkDirective(
      forked,
      'role_6b_network',
      'Revert to adjacent in-row liquid switch placement (<=4m copper) to fit 2.2 MW ceiling.'
    );
    expect(forked.agents.role_6b_network.status).toBe('rework_requested');
    forked = runAllPendingAgentWaves(forked);

    // CoS compiles External client-safe proposal dossier masking internal margins/MCR
    forked = finalizeProposalWithCoS(forked, 'external');
    expect(forked.stageStatus).toBe('proposal_finalized');
    expect(AGENT_DAG_SPECS.every((s) => forked.agents[s.agentId].status === 'finalized' || forked.agents[s.agentId].status === 'dormant_opt_in')).toBe(true);
    expect(forked.designDocument.cosCompiledMarkdown).toContain('EXTERNAL CLIENT-SAFE MASK');
  });

  it('creates a 100% clean blank deal with zero pre-populated requirements and preserves per-deal Principal Agent', () => {
    const customAgent = {
      ...createDefaultDealAdvisorProfile('Mumbai'),
      presetId: 'in-f-ananya',
      customName: 'Ananya',
      voiceId: 'Aoede',
    };
    const blank = createBlankDealWorkspace('Acme Grid AI', customAgent);
    expect(blank.branches[0].strategy.clientName).toBe('Acme Grid AI');
    expect(blank.branches[0].requirements.length).toBe(0);
    expect(blank.advisorProfile?.customName).toBe('Ananya');
    expect(blank.advisorProfile?.voiceId).toBe('Aoede');
    expect(SAMPLE_TEMPLATE_SCENARIOS.length).toBe(3);
  });
});

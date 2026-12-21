import { AGENT_DAG_SPECS, diffPursuitCheckpoints, getAgentSpec } from './pursuitEngine';
import type {
  PursuitBranchPayload,
  PursuitCheckpointSnapshot,
} from './pursuitTypes';
import { createDefaultComputeStorageInput, evaluateComputeStorageDesign } from './computeStorageEngine';
import { evaluateStrategyWorkloadPhysics } from './strategyWorkloadEngine';

export type StorylineAnchorId =
  | 'stage_1_reqs'
  | 'stage_2_wave_a'
  | 'stage_3_wave_b1'
  | 'stage_4_wave_b2'
  | 'stage_5_wave_c'
  | 'stage_6_wave_d'
  | 'stage_7_dossier';

export interface StorylineBeat {
  id: string;
  stageId: StorylineAnchorId;
  title: string;
  spokenText: string;
  visualBullet: string;
}

export interface PursuitStorylinePlan {
  fromLabel: string;
  toLabel: string;
  beats: StorylineBeat[];
  combinedScript: string;
}

const ORDERED_ANCHORS: Array<{ id: StorylineAnchorId; label: string }> = [
  { id: 'stage_1_reqs', label: '1. Brief & Reqs' },
  { id: 'stage_2_wave_a', label: '2. Wave A (Strategy & Model Selector)' },
  { id: 'stage_3_wave_b1', label: '3. Wave B1 (Compute & Storage)' },
  { id: 'stage_4_wave_b2', label: '4. Wave B2 (Network Fabric)' },
  { id: 'stage_5_wave_c', label: '5. Wave C (MDC, Cloud & Ops)' },
  { id: 'stage_6_wave_d', label: '6. Wave D (Commercials)' },
  { id: 'stage_7_dossier', label: '7. Sync & Proposal Dossier' },
];

export function listStorylineAnchors(): Array<{ id: StorylineAnchorId; label: string }> {
  return ORDERED_ANCHORS;
}

export function buildStageRangeStoryline(
  branch: PursuitBranchPayload,
  fromAnchor: StorylineAnchorId,
  toAnchor: StorylineAnchorId
): PursuitStorylinePlan {
  const fromIdx = Math.max(0, ORDERED_ANCHORS.findIndex((a) => a.id === fromAnchor));
  const toIdx = Math.max(fromIdx, ORDERED_ANCHORS.findIndex((a) => a.id === toAnchor));
  const slice = ORDERED_ANCHORS.slice(fromIdx, toIdx + 1);

  const physics = evaluateStrategyWorkloadPhysics(branch.strategyPhysics);
  const cs = evaluateComputeStorageDesign(branch.strategyPhysics, branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics));
  const openReqs = branch.requirements.filter(
    (r) => r.provenance === 'open_clarification' || r.provenance === 'provisional_assumed'
  );
  const staleAgents = AGENT_DAG_SPECS.filter((s) => {
    const st = branch.agents[s.agentId].status;
    return st === 'out_of_sync' || st === 'rework_requested' || st === 'conflict';
  });

  const beats: StorylineBeat[] = [];

  for (let i = 0; i < slice.length; i++) {
    const anchor = slice[i];
    if (anchor.id === 'stage_1_reqs') {
      const text = `Starting with the ${branch.strategy.clientName} mandate: we are framing a ${branch.strategy.pursuitArchetypeLabel} over a ${branch.strategy.contractDurationLabel}. We have captured ${branch.requirements.length} itemized requirements${
        openReqs.length > 0
          ? `, with ${openReqs.length} item still flagged as ${openReqs[0].provenance.replace(/_/g, ' ')} on ${openReqs[0].title}`
          : ', all confirmed'
      }.`;
      beats.push({
        id: 'beat-1',
        stageId: 'stage_1_reqs',
        title: 'Mandate & Requirements',
        spokenText: text,
        visualBullet: `${branch.strategy.clientName} · ${branch.requirements.length} Reqs (${openReqs.length} open/assumed)`,
      });
    } else if (anchor.id === 'stage_2_wave_a') {
      const done = ['role_12_research', 'role_4_workload', 'role_3_sovereignty'].filter(
        (id) => branch.agents[id as keyof typeof branch.agents].output !== null
      ).length;
      const text = `In Wave A Strategy and Model Selector physics, ${done} of 3 tracks are published. ${physics.headlineSummary}. ${physics.primaryTradeOff}`;
      beats.push({
        id: 'beat-2',
        stageId: 'stage_2_wave_a',
        title: 'Model Selector & Multi-Pool Mandate',
        spokenText: text,
        visualBullet: `${physics.headlineSummary} (${done}/3 Wave A published)`,
      });
    } else if (anchor.id === 'stage_3_wave_b1') {
      const stCmp = branch.agents.role_6a_compute.status;
      const stSto = branch.agents.role_5_runtime_storage.status;
      const text = `Wave B1 Core Compute is ${stCmp.replace(/_/g, ' ')} and Storage is ${stSto.replace(/_/g, ' ')}. ${cs.computeHeadline}. With a ${cs.effectiveThroughputMultiplier}x runtime ladder lift, tiered storage injects ${cs.totalStorageRdmaPorts} RDMA ports into Wave B2 fabric.`;
      beats.push({
        id: 'beat-3',
        stageId: 'stage_3_wave_b1',
        title: 'Compute, Runtime Ladder & Storage',
        spokenText: text,
        visualBullet: `${cs.totalRacksCombined} Racks · ${cs.totalCombinedItKw} kW IT · ${cs.effectiveThroughputMultiplier}x Runtime`,
      });
    } else if (anchor.id === 'stage_4_wave_b2') {
      const stNet = branch.agents.role_6b_network.status;
      const text = `Wave B2 Network Fabric is ${stNet.replace(/_/g, ' ')}, gated behind Wave B1 compute NICs and storage ports. Primary interconnect target: ${physics.pools[0]?.recommendedFabricClass || 'multi-plane fabric'}.`;
      beats.push({
        id: 'beat-4',
        stageId: 'stage_4_wave_b2',
        title: 'Network & Interconnect',
        spokenText: text,
        visualBullet: `Fabric: ${stNet} · ${physics.pools[0]?.recommendedFabricClass || 'Multi-Plane'}`,
      });
    } else if (anchor.id === 'stage_5_wave_c') {
      const waveCIds = ['role_7_mdc', 'role_8_cloud_fleet', 'role_9_benchmark', 'role_2_ops'] as const;
      const doneC = waveCIds.filter((id) => branch.agents[id].output !== null).length;
      const text = `Wave C runs MDC Facility, Control Plane, Acceptance Benchmarking, and Rollout in parallel once Compute and Network lock. Currently ${doneC} of 4 tracks are published against an estimated ${physics.totalFacilityGridMwEst} megawatt grid envelope.`;
      beats.push({
        id: 'beat-5',
        stageId: 'stage_5_wave_c',
        title: 'MDC, Cloud, FAT/SAT & Rollout',
        spokenText: text,
        visualBullet: `Wave C: ${doneC}/4 Published · Est. ${physics.totalFacilityGridMwEst} MW Grid`,
      });
    } else if (anchor.id === 'stage_6_wave_d') {
      const stFin = branch.agents.role_10_finance.status;
      const text = `Wave D Commercials and Cash-Flow is ${stFin.replace(/_/g, ' ')}, consolidating the hardware, facility, and ${branch.strategy.contractDurationLabel} sustainment BOM.`;
      beats.push({
        id: 'beat-6',
        stageId: 'stage_6_wave_d',
        title: 'Commercials & Risk',
        spokenText: text,
        visualBullet: `Commercials: ${stFin}`,
      });
    } else if (anchor.id === 'stage_7_dossier') {
      const nextStep =
        staleAgents.length > 0
          ? `Next decision needed: re-sync ${staleAgents.length} impacted track${staleAgents.length > 1 ? 's' : ''} (${staleAgents.map((a) => a.shortTitle).slice(0, 2).join(', ')}) after recent changes.`
          : branch.stageStatus === 'proposal_finalized'
            ? `All 11 tracks are coherent and signed off for Chief of Staff export.`
            : `Next step: complete remaining pending waves and run Principal Architect coherence sign-off.`;
      const text = `At Stage 7 Proposal Sync (${branch.pursuitVersionTag}), Principal Architect status is ${branch.designDocument.principalCoherenceStatus.replace(/_/g, ' ')}. ${nextStep}`;
      beats.push({
        id: 'beat-7',
        stageId: 'stage_7_dossier',
        title: 'Principal Sync & Next Decision',
        spokenText: text,
        visualBullet: nextStep,
      });
    }
  }

  return {
    fromLabel: ORDERED_ANCHORS[fromIdx].label,
    toLabel: ORDERED_ANCHORS[toIdx].label,
    beats,
    combinedScript: beats.map((b) => b.spokenText).join(' '),
  };
}

export function buildCheckpointRangeStoryline(
  earlier: PursuitCheckpointSnapshot,
  later: PursuitCheckpointSnapshot
): PursuitStorylinePlan {
  const diff = diffPursuitCheckpoints(earlier, later);
  const reqDeltas = diff.requirementChanges.filter((r) => r.changeType !== 'unchanged');
  const compDeltas = diff.componentChanges.filter(
    (c) => c.leftStatus !== c.rightStatus || !c.versionDelta.startsWith('none -> none')
  );

  const scriptParts: string[] = [
    `Comparing pursuit checkpoint ${earlier.label} (${earlier.pursuitVersionTag}) through ${later.label} (${later.pursuitVersionTag}).`,
    diff.strategyChanges.length > 0
      ? `Strategy shifted: ${diff.strategyChanges.join('; ')}.`
      : 'Core pursuit strategy remained steady.',
    reqDeltas.length > 0
      ? `${reqDeltas.length} requirement update${reqDeltas.length > 1 ? 's' : ''}: ${reqDeltas.map((r) => `${r.reqId} ${r.detail}`).slice(0, 3).join('; ')}.`
      : 'No requirement items were altered between these checkpoints.',
    compDeltas.length > 0
      ? `${compDeltas.length} specialist component track${compDeltas.length > 1 ? 's' : ''} changed status, including ${compDeltas.slice(0, 3).map((c) => `${getAgentSpec(c.agentId).shortTitle} moving from ${c.leftStatus} to ${c.rightStatus}`).join(', ')}.`
      : 'All specialist tracks remained in identical status.',
  ];

  const combinedScript = scriptParts.join(' ');
  return {
    fromLabel: `${earlier.label} (${earlier.pursuitVersionTag})`,
    toLabel: `${later.label} (${later.pursuitVersionTag})`,
    beats: [
      {
        id: 'beat-chk-diff',
        stageId: 'stage_7_dossier',
        title: `Delta: ${earlier.pursuitVersionTag} → ${later.pursuitVersionTag}`,
        spokenText: combinedScript,
        visualBullet: `${reqDeltas.length} req delta(s) · ${compDeltas.length} component shift(s)`,
      },
    ],
    combinedScript,
  };
}

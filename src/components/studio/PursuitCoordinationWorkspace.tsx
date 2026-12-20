import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DealViewMode } from '../../types/anchorProject';
import {
  AGENT_DAG_SPECS,
  diffPursuitCheckpoints,
  getAgentSpec,
} from '../../workflow/pursuitEngine';
import type {
  AgentTrackStatus,
  AgentWaveId,
  ChangeEntryLayer,
  MidPursuitChangePreset,
  PursuitBranchPayload,
  PursuitCheckpointSnapshot,
  RequirementProvenance,
  SpecialistAgentId,
  StagedChangeProposal,
} from '../../workflow/pursuitTypes';
import { ViewportPopover } from '../shell/ViewportPopover';

export type WorkspacePrimaryTab = 'macro_grid' | 'deep_dive' | 'design_doc';
export type DeepDiveSubTab = 'memory' | 'architecture' | 'contract_calc' | 'tradeoffs_rework' | 'bom';

export interface PursuitCoordinationWorkspaceProps {
  branch: PursuitBranchPayload;
  branches: PursuitBranchPayload[];
  checkpoints: PursuitCheckpointSnapshot[];
  midPursuitPresets: MidPursuitChangePreset[];
  dealViewMode: DealViewMode;
  liveLlmMode: boolean;
  onToggleLiveLlmMode: (live: boolean) => void;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onSwitchBranch: (branchId: string) => void;
  onRestoreCheckpoint: (chk: PursuitCheckpointSnapshot) => void;
  onFreezeRequirements: (allowProvisional: boolean) => void;
  onStepNextWave: () => void;
  onRunAllWaves: () => void;
  onPreviewMidPursuitChange: (proposal: StagedChangeProposal) => void;
  onCommitStagedChange: (allowDeviationConflict: boolean) => void;
  onForkWithStagedChange: () => void;
  onDiscardStagedChange: () => void;
  onConfirmRequirement: (reqId: string) => void;
  onAddCustomRequirement: (title: string, metric: string, statement: string) => void;
  onIssuePrincipalRework: (agentId: SpecialistAgentId, directive: string) => void;
  onCompileCoSProposal: () => void;
  onDownloadProposalMd: () => void;
  onDownloadPursuitJson: () => void;
  onVoiceNarrate: (textToSpeak: string) => void;
}

const STATUS_STYLE: Record<
  AgentTrackStatus,
  { label: string; bg: string; border: string; ink: string }
> = {
  listening: { label: '⚪ LISTENING', bg: '#F1F5F9', border: '#CBD5E1', ink: '#334155' },
  clarify: { label: '🟡 CLARIFY', bg: '#FEF3C7', border: '#F59E0B', ink: '#92400E' },
  assumed: { label: '🟠 ASSUMED (READY)', bg: '#FFEDD5', border: '#F97316', ink: '#9A3412' },
  waiting_prereq: { label: '⏳ WAITING PREREQ', bg: '#F8FAFC', border: '#94A3B8', ink: '#475569' },
  running: { label: '🔵 READY / RUNNING', bg: '#DBEAFE', border: '#3B82F6', ink: '#1E40AF' },
  published: { label: '🟢 PUBLISHED', bg: '#DCFCE7', border: '#22C55E', ink: '#166534' },
  out_of_sync: { label: '🟣 OUT OF SYNC', bg: '#F3E8FF', border: '#A855F7', ink: '#6B21A8' },
  rework_requested: { label: '🔴 REWORK ORDERED', bg: '#FEE2E2', border: '#EF4444', ink: '#991B1B' },
  conflict: { label: '🔴 CONFLICT', bg: '#FEE2E2', border: '#DC2626', ink: '#991B1B' },
  finalized: { label: '✅ FINALIZED', bg: '#D1FAE5', border: '#059669', ink: '#065F46' },
};

const REQ_PROV_BADGE: Record<
  RequirementProvenance,
  { label: string; color: string; bg: string }
> = {
  confirmed_user: { label: '✓ CONFIRMED', color: '#166534', bg: '#DCFCE7' },
  open_clarification: { label: '? CLARIFY', color: '#92400E', bg: '#FEF3C7' },
  provisional_assumed: { label: '🟠 ASSUMED', color: '#9A3412', bg: '#FFEDD5' },
  deviation_flagged: { label: '⚠ DEVIATION', color: '#991B1B', bg: '#FEE2E2' },
};

const WAVE_ORDER: Array<{ id: AgentWaveId; title: string; subtitle: string }> = [
  {
    id: 'wave_a',
    title: 'Wave A — Immediate Intake & Strategy Physics (0 Hardware Prereqs)',
    subtitle: 'Starts immediately once requirements freeze',
  },
  {
    id: 'wave_b1',
    title: 'Wave B1 — Core Compute & Tiered Storage Foundation',
    subtitle: 'Waits on Wave A -> publishes rack/node & storage port envelope',
  },
  {
    id: 'wave_b2',
    title: 'Wave B2 — Network Fabric / Edge Interconnect & Backhaul',
    subtitle: 'Waits on Wave B1 (Compute NICs + Storage ports) -> publishes topology & heat',
  },
  {
    id: 'wave_c',
    title: 'Wave C — Parallel Facility/MDC, Control Plane/MMR, FAT/SAT & Ops Fan-Out',
    subtitle: '4 specialist tracks execute in parallel once Compute + Network baseline publishes',
  },
  {
    id: 'wave_d',
    title: 'Wave D — Consolidated Commercials, Cash-Flow (MCR) & Risk',
    subtitle: 'Waits on complete BOM & rollout inputs from Waves B1, B2, and C',
  },
];

export const PursuitCoordinationWorkspace: React.FC<PursuitCoordinationWorkspaceProps> = ({
  branch,
  branches,
  checkpoints,
  midPursuitPresets,
  dealViewMode,
  liveLlmMode,
  onToggleLiveLlmMode,
  dockCollapsed,
  onToggleDock,
  onSwitchBranch,
  onRestoreCheckpoint,
  onFreezeRequirements,
  onStepNextWave,
  onRunAllWaves,
  onPreviewMidPursuitChange,
  onCommitStagedChange,
  onForkWithStagedChange,
  onDiscardStagedChange,
  onConfirmRequirement,
  onAddCustomRequirement,
  onIssuePrincipalRework,
  onCompileCoSProposal,
  onDownloadProposalMd,
  onDownloadPursuitJson,
  onVoiceNarrate,
}) => {
  const [primaryTab, setPrimaryTab] = useState<WorkspacePrimaryTab>('macro_grid');
  const [selectedAgentId, setSelectedAgentId] = useState<SpecialistAgentId>('role_6a_compute');
  const [deepDiveTab, setDeepDiveTab] = useState<DeepDiveSubTab>('memory');

  // Auto-collapse requirements once frozen so Wave A..D Agent Matrix stays right above the fold!
  const isDiscoveryOrClarify =
    branch.stageStatus === 'discovery' || branch.stageStatus === 'clarifying';
  const [reqsExpanded, setReqsExpanded] = useState<boolean>(isDiscoveryOrClarify);
  useEffect(() => {
    setReqsExpanded(
      branch.stageStatus === 'discovery' || branch.stageStatus === 'clarifying'
    );
  }, [branch.stageStatus, branch.branchId]);

  const [changeMenuOpen, setChangeMenuOpen] = useState<boolean>(false);
  const changeBtnRef = useRef<HTMLButtonElement>(null);
  const [customLayer, setCustomLayer] = useState<ChangeEntryLayer>('requirement');
  const [customTargetReqId, setCustomTargetReqId] = useState<string>('REQ-001');
  const [customDesignAgent, setCustomDesignAgent] = useState<SpecialistAgentId>('role_7_mdc');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customMetric, setCustomMetric] = useState<string>('');
  const [customDeviation, setCustomDeviation] = useState<boolean>(false);

  const [addingReq, setAddingReq] = useState<boolean>(false);
  const [newReqTitle, setNewReqTitle] = useState<string>('');
  const [newReqMetric, setNewReqMetric] = useState<string>('');
  const [newReqStmt, setNewReqStmt] = useState<string>('');
  const [reworkDraft, setReworkDraft] = useState<string>('');

  const [diffLeftIdx, setDiffLeftIdx] = useState<number>(Math.max(0, checkpoints.length - 1));
  const [diffRightIdx, setDiffRightIdx] = useState<number>(0);

  const selectedSpec = useMemo(() => getAgentSpec(selectedAgentId), [selectedAgentId]);
  const selectedRuntime = branch.agents[selectedAgentId];

  const isAgentPublished = (id: SpecialistAgentId): boolean => {
    const st = branch.agents[id].status;
    return (st === 'published' || st === 'finalized') && branch.agents[id].output !== null;
  };

  const waveADone = ['role_12_research', 'role_4_workload', 'role_3_sovereignty'].every((id) =>
    isAgentPublished(id as SpecialistAgentId)
  );
  const waveBDone = ['role_6a_compute', 'role_5_runtime_storage', 'role_6b_network'].every((id) =>
    isAgentPublished(id as SpecialistAgentId)
  );
  const waveCDDone = [
    'role_7_mdc',
    'role_8_cloud_fleet',
    'role_9_benchmark',
    'role_2_ops',
    'role_10_finance',
  ].every((id) => isAgentPublished(id as SpecialistAgentId));

  const publishedCount = useMemo(
    () => AGENT_DAG_SPECS.filter((s) => isAgentPublished(s.agentId)).length,
    [branch.agents]
  );

  const staleOrConflictCount = useMemo(
    () =>
      AGENT_DAG_SPECS.filter((s) => {
        const st = branch.agents[s.agentId].status;
        return st === 'out_of_sync' || st === 'rework_requested' || st === 'conflict';
      }).length,
    [branch.agents]
  );

  const confirmedReqCount = useMemo(
    () => branch.requirements.filter((r) => r.provenance === 'confirmed_user').length,
    [branch.requirements]
  );
  const openClarifyCount = useMemo(
    () => branch.requirements.filter((r) => r.provenance === 'open_clarification').length,
    [branch.requirements]
  );

  // Compute Pinned 7-Stage Lifecycle Progress Bar & Recommended Next Action!
  const lifecycleTracker = useMemo(() => {
    const reqsFrozen = !isDiscoveryOrClarify;
    const isFinal = branch.stageStatus === 'proposal_finalized';
    const principalReady =
      waveADone &&
      waveBDone &&
      waveCDDone &&
      staleOrConflictCount === 0;

    const steps: Array<{
      num: number;
      label: string;
      detail: string;
      state: 'done' | 'active' | 'todo' | 'warn';
    }> = [
      {
        num: 1,
        label: 'Intake & Clarify',
        detail: `${branch.requirements.length} Reqs`,
        state: reqsFrozen ? 'done' : 'active',
      },
      {
        num: 2,
        label: 'Reqs Frozen',
        detail: branch.reqSetVersionTag.replace('REQ-Set-', ''),
        state: reqsFrozen ? (publishedCount === 0 ? 'active' : 'done') : 'todo',
      },
      {
        num: 3,
        label: 'Wave A (Strategy)',
        detail: waveADone ? '3/3 Done' : '3 Agents',
        state: waveADone ? 'done' : reqsFrozen ? 'active' : 'todo',
      },
      {
        num: 4,
        label: 'Wave B (Compute+Net)',
        detail: waveBDone ? '3/3 Done' : '3 Agents',
        state: waveBDone ? 'done' : waveADone ? 'active' : 'todo',
      },
      {
        num: 5,
        label: 'Wave C/D (MDC+Fin)',
        detail: waveCDDone ? '5/5 Done' : '5 Agents',
        state: waveCDDone ? 'done' : waveBDone ? 'active' : 'todo',
      },
      {
        num: 6,
        label: 'Principal Sync',
        detail: staleOrConflictCount > 0 ? `${staleOrConflictCount} Re-Sync` : principalReady ? 'Coherent' : 'Audit',
        state:
          staleOrConflictCount > 0
            ? 'warn'
            : isFinal
              ? 'done'
              : principalReady
                ? 'active'
                : 'todo',
      },
      {
        num: 7,
        label: 'Proposal Final',
        detail: isFinal ? 'Signed Off' : 'CoS Export',
        state: isFinal ? 'done' : 'todo',
      },
    ];

    let ctaLabel = 'Freeze Reqs & Inject Memory →';
    let ctaAction = () => onFreezeRequirements(true);
    if (!isDiscoveryOrClarify) {
      if (staleOrConflictCount > 0) {
        ctaLabel = `⚡ Re-Sync ${staleOrConflictCount} Impacted Track(s)`;
        ctaAction = onRunAllWaves;
      } else if (!waveADone) {
        ctaLabel = '▶ Run Wave A (3 Strategy Agents)';
        ctaAction = onStepNextWave;
      } else if (!waveBDone) {
        ctaLabel = '▶ Run Wave B (Compute, Storage & Net)';
        ctaAction = onStepNextWave;
      } else if (!waveCDDone) {
        ctaLabel = '▶ Run Wave C/D (MDC, Ops & Finance)';
        ctaAction = onStepNextWave;
      } else if (!isFinal) {
        ctaLabel = '✓ CoS Finalize & Compile Proposal →';
        ctaAction = () => {
          onCompileCoSProposal();
          setPrimaryTab('design_doc');
        };
      } else {
        ctaLabel = '⬇ Download Final Proposal (.md)';
        ctaAction = onDownloadProposalMd;
      }
    }

    return { steps, ctaLabel, ctaAction };
  }, [
    branch.reqSetVersionTag,
    branch.requirements.length,
    branch.stageStatus,
    isDiscoveryOrClarify,
    onCompileCoSProposal,
    onDownloadProposalMd,
    onFreezeRequirements,
    onRunAllWaves,
    onStepNextWave,
    publishedCount,
    staleOrConflictCount,
    waveADone,
    waveBDone,
    waveCDDone,
  ]);

  const activeDiff = useMemo(() => {
    if (checkpoints.length < 2) return null;
    const left = checkpoints[Math.min(checkpoints.length - 1, Math.max(0, diffLeftIdx))];
    const right = checkpoints[Math.min(checkpoints.length - 1, Math.max(0, diffRightIdx))];
    return diffPursuitCheckpoints(left, right);
  }, [checkpoints, diffLeftIdx, diffRightIdx]);

  function openAgentDeepDive(agentId: SpecialistAgentId, initialSubTab: DeepDiveSubTab = 'memory'): void {
    setSelectedAgentId(agentId);
    setDeepDiveTab(initialSubTab);
    setPrimaryTab('deep_dive');
  }

  return (
    <section className="pursuit-workspace">
      {/* 1. PINNED LIFECYCLE PROGRESS STEPPER & PRIMARY NEXT-STEP CTA */}
      <div className="lifecycle-stepper-bar">
        <div className="lifecycle-steps-track">
          {lifecycleTracker.steps.map((st, idx) => (
            <React.Fragment key={st.num}>
              <div className={`lifecycle-step-chip state-${st.state}`}>
                <span className="lifecycle-step-icon">
                  {st.state === 'done'
                    ? '✓'
                    : st.state === 'warn'
                      ? '!'
                      : st.state === 'active'
                        ? '●'
                        : st.num}
                </span>
                <div className="lifecycle-step-text">
                  <strong>{st.label}</strong>
                  <span>{st.detail}</span>
                </div>
              </div>
              {idx < lifecycleTracker.steps.length - 1 && (
                <span className="lifecycle-step-arrow">→</span>
              )}
            </React.Fragment>
          ))}
        </div>

        <button
          type="button"
          className="shell-btn accent"
          style={{ padding: '6px 11px', fontSize: 11.5, flexShrink: 0 }}
          onClick={lifecycleTracker.ctaAction}
        >
          {lifecycleTracker.ctaLabel}
        </button>
      </div>

      {/* 2. PINNED WORKSPACE MODE & REVIEW-MODE TOOLBAR */}
      <div className="pursuit-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={'shell-btn ' + (dockCollapsed ? 'accent' : '')}
            style={{ padding: '4px 9px', fontSize: 11 }}
            title={
              dockCollapsed
                ? 'Reopen Voice & Running Commentary Dock'
                : 'Hide Speaker Dock for Full-Width Read / Review Mode'
            }
            onClick={onToggleDock}
          >
            {dockCollapsed ? '▶ Open Speaker & Stream' : '◀ Full-Width Review'}
          </button>

          <div style={{ display: 'inline-flex', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--anvaya-border)' }}>
            <button
              type="button"
              className={'shell-btn ' + (primaryTab === 'macro_grid' ? 'primary' : '')}
              style={{ border: 'none', borderRadius: 0, padding: '4px 10px', fontSize: 11.3 }}
              onClick={() => setPrimaryTab('macro_grid')}
            >
              ⊞ Macro DAG ({publishedCount}/11)
            </button>
            <button
              type="button"
              className={'shell-btn ' + (primaryTab === 'deep_dive' ? 'primary' : '')}
              style={{ border: 'none', borderRadius: 0, padding: '4px 10px', fontSize: 11.3 }}
              onClick={() => setPrimaryTab('deep_dive')}
            >
              🔍 Deep-Dive ({selectedSpec.wbsCode})
            </button>
            <button
              type="button"
              className={'shell-btn ' + (primaryTab === 'design_doc' ? 'primary' : '')}
              style={{ border: 'none', borderRadius: 0, padding: '4px 10px', fontSize: 11.3 }}
              onClick={() => setPrimaryTab('design_doc')}
            >
              📄 Design Doc &amp; Diff ({checkpoints.length})
            </button>
          </div>

          {branches.map((b) => (
            <button
              key={b.branchId}
              type="button"
              className={'shell-btn ' + (b.branchId === branch.branchId ? 'accent' : '')}
              style={{ padding: '3px 8px', fontSize: 10.8 }}
              onClick={() => onSwitchBranch(b.branchId)}
            >
              {b.branchLabel}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 8px', fontSize: 10.8 }}
            title="Step one unblocked wave at a time"
            onClick={onStepNextWave}
          >
            Step Wave ▶
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 8px', fontSize: 10.8 }}
            title="Cascade all pending waves A -> D"
            onClick={onRunAllWaves}
          >
            ⚡ Run All (A→D)
          </button>
          <button
            ref={changeBtnRef}
            type="button"
            className="shell-btn"
            style={{ padding: '4px 8px', fontSize: 10.8, borderColor: 'var(--anvaya-accent)', color: 'var(--anvaya-accent)' }}
            onClick={() => setChangeMenuOpen((o) => !o)}
          >
            Mid-Pursuit Change ▾
          </button>
          <label
            className="mono-tag"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, cursor: 'pointer' }}
          >
            <input
              type="checkbox"
              checked={liveLlmMode}
              onChange={(e) => onToggleLiveLlmMode(e.target.checked)}
            />
            <span>{liveLlmMode ? 'Live LLM' : 'Sim'}</span>
          </label>
        </div>
      </div>

      {/* VIEWPORT-CLAMPED MID-PURSUIT CHANGE POPOVER */}
      <ViewportPopover
        isOpen={changeMenuOpen}
        onClose={() => setChangeMenuOpen(false)}
        triggerRef={changeBtnRef}
        preferredAlign="right"
        width={370}
      >
        <div className="mono-tag" style={{ padding: '4px 6px', opacity: 0.78 }}>
          INJECT MID-PURSUIT CHANGE (PRE-PROPOSAL TIMELINE)
        </div>
        {midPursuitPresets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="popover-item-btn"
            onClick={() => {
              setChangeMenuOpen(false);
              onPreviewMidPursuitChange(preset.proposal);
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                <strong style={{ fontSize: 12 }}>{preset.proposal.title}</strong>
                <span className="mono-tag" style={{ color: 'var(--anvaya-accent)', fontSize: 9.5 }}>
                  {preset.badge}
                </span>
              </div>
              <div style={{ fontSize: 11, opacity: 0.76, marginTop: 2 }}>
                {preset.proposal.description}
              </div>
            </div>
          </button>
        ))}

        <div style={{ borderTop: '1px solid var(--anvaya-border)', margin: '6px 0', paddingTop: 6, display: 'grid', gap: 6 }}>
          <div className="mono-tag" style={{ fontSize: 10 }}>
            OR STAGE CUSTOM CHANGE AT ANY LAYER:
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            <select
              className="shell-input"
              style={{ fontSize: 11.5, padding: '5px 7px' }}
              value={customLayer}
              onChange={(e) => setCustomLayer(e.target.value as ChangeEntryLayer)}
            >
              <option value="strategy">1. Strategy Change</option>
              <option value="requirement">2. Requirement Change</option>
              <option value="design">3. Specialist Design Change</option>
            </select>

            {customLayer === 'requirement' && branch.requirements.length > 0 && (
              <select
                className="shell-input"
                style={{ fontSize: 11.5, padding: '5px 7px' }}
                value={customTargetReqId}
                onChange={(e) => setCustomTargetReqId(e.target.value)}
              >
                {branch.requirements.map((r) => (
                  <option key={r.reqId} value={r.reqId}>
                    {r.reqId}
                  </option>
                ))}
              </select>
            )}

            {customLayer === 'design' && (
              <select
                className="shell-input"
                style={{ fontSize: 11.5, padding: '5px 7px' }}
                value={customDesignAgent}
                onChange={(e) => setCustomDesignAgent(e.target.value as SpecialistAgentId)}
              >
                {AGENT_DAG_SPECS.map((s) => (
                  <option key={s.agentId} value={s.agentId}>
                    {s.wbsCode} · {s.shortTitle}
                  </option>
                ))}
              </select>
            )}
          </div>

          <input
            className="shell-input"
            style={{ fontSize: 12, padding: '5px 8px' }}
            placeholder="Change headline..."
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
          />
          <input
            className="shell-input"
            style={{ fontSize: 12, padding: '5px 8px' }}
            placeholder="Updated metric or constraint..."
            value={customMetric}
            onChange={(e) => setCustomMetric(e.target.value)}
          />

          {customLayer === 'design' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
              <input
                type="checkbox"
                checked={customDeviation}
                onChange={(e) => setCustomDeviation(e.target.checked)}
              />
              <span>Simulates Upward Requirement Deviation Conflict</span>
            </label>
          )}

          <button
            type="button"
            className="shell-btn accent"
            disabled={!customTitle.trim()}
            onClick={() => {
              onPreviewMidPursuitChange({
                layer: customLayer,
                title: customTitle.trim(),
                description: customMetric.trim() || customTitle.trim(),
                targetReqId: customTargetReqId,
                designAgentId: customDesignAgent,
                newMetricOrValue: customMetric.trim() || undefined,
                newStatement: customMetric.trim() || customTitle.trim(),
                createsUpwardDeviation: customLayer === 'design' ? customDeviation : false,
              });
              setCustomTitle('');
              setCustomMetric('');
              setChangeMenuOpen(false);
            }}
          >
            Preview Blast Radius →
          </button>
        </div>
      </ViewportPopover>

      {/* 3. INDEPENDENT VIEWPORT-BOUNDED SCROLL BODY (ELIMINATES LONG PAGE SCROLL!) */}
      <div className="pursuit-scroll-pane">
        {/* PRE-COMMIT BLAST-RADIUS BANNER */}
        {branch.stagedImpactReport && (
          <div
            className="card-calm"
            style={{
              marginBottom: 10,
              border: '2px solid var(--anvaya-accent)',
              background: 'rgba(216, 82, 43, 0.06)',
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <span className="mono-tag" style={{ color: 'var(--anvaya-accent)', fontWeight: 700 }}>
                  PRINCIPAL SYSTEM ARCHITECT · BLAST-RADIUS PREVIEW (
                  {branch.stagedImpactReport.basePursuitVersion} →{' '}
                  {branch.stagedImpactReport.candidatePursuitVersion})
                </span>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 2 }}>
                  [{branch.stagedImpactReport.proposal.layer.toUpperCase()}] {branch.stagedImpactReport.proposal.title}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="shell-btn primary"
                  style={{ padding: '4px 9px', fontSize: 11 }}
                  onClick={() => onCommitStagedChange(true)}
                >
                  Commit &amp; Flag Dependents
                </button>
                <button
                  type="button"
                  className="shell-btn accent"
                  style={{ padding: '4px 9px', fontSize: 11 }}
                  onClick={onForkWithStagedChange}
                >
                  ⑂ Fork Option B
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onClick={onDiscardStagedChange}
                >
                  Discard
                </button>
              </div>
            </div>

            <div style={{ fontSize: 12, lineHeight: 1.45 }}>
              {branch.stagedImpactReport.principalAssessment}
            </div>

            <div className="form-grid-2" style={{ fontSize: 11 }}>
              <div style={{ padding: '6px 9px', borderRadius: 7, background: '#DCFCE7', color: '#166534' }}>
                <strong>✓ Preserved ({branch.stagedImpactReport.untouchedAgents.length}):</strong>{' '}
                {branch.stagedImpactReport.untouchedAgents.length > 0
                  ? branch.stagedImpactReport.untouchedAgents.map((id) => getAgentSpec(id).wbsCode).join(', ')
                  : 'None'}
              </div>
              <div style={{ padding: '6px 9px', borderRadius: 7, background: '#F3E8FF', color: '#6B21A8' }}>
                <strong>🟣 Invalidated ({branch.stagedImpactReport.invalidatedAgentsInOrder.length}):</strong>{' '}
                {branch.stagedImpactReport.invalidatedAgentsInOrder.map((id) => getAgentSpec(id).wbsCode).join(' → ')}
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1: MACRO COORDINATION GRID (COMPACT REQS + ABOVE-THE-FOLD WAVES) */}
        {/* =================================================================== */}
        {primaryTab === 'macro_grid' && (
          <div style={{ display: 'grid', gap: 10 }}>
            {/* Slim Collapsible Requirements Strip (Auto-collapses once frozen!) */}
            <div className="card-calm" style={{ marginBottom: 0, padding: '9px 12px', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
                  <strong style={{ fontSize: 13.5 }}>
                    {branch.strategy.pursuitArchetypeLabel}
                  </strong>
                  <span className="mono-tag" style={{ padding: '2px 7px', borderRadius: 99, background: 'var(--anvaya-surface)', border: '1px solid var(--anvaya-border)' }}>
                    {branch.reqSetVersionTag}: {confirmedReqCount} Confirmed
                    {openClarifyCount > 0 ? ` · ${openClarifyCount} Open` : ''} ({branch.requirements.length} Total)
                  </span>
                  <span className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
                    {branch.strategy.contractDurationLabel}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 5 }}>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '3px 8px', fontSize: 10.8 }}
                    onClick={() => {
                      setReqsExpanded(true);
                      setAddingReq((a) => !a);
                    }}
                  >
                    + Add REQ
                  </button>
                  <button
                    type="button"
                    className={'shell-btn ' + (reqsExpanded ? 'primary' : '')}
                    style={{ padding: '3px 9px', fontSize: 10.8 }}
                    onClick={() => setReqsExpanded((c) => !c)}
                  >
                    {reqsExpanded
                      ? '▴ Collapse Reqs'
                      : `▾ Review / Edit Reqs (${branch.requirements.length})`}
                  </button>
                </div>
              </div>

              {addingReq && (
                <div style={{ display: 'grid', gap: 6, padding: 8, borderRadius: 8, background: 'var(--anvaya-surface)', border: '1px solid var(--anvaya-border)' }}>
                  <div className="form-grid-2">
                    <input
                      className="shell-input"
                      style={{ padding: '5px 8px', fontSize: 12 }}
                      placeholder="Requirement Title (e.g. Sub-ms Jitter / Grid Cap)"
                      value={newReqTitle}
                      onChange={(e) => setNewReqTitle(e.target.value)}
                    />
                    <input
                      className="shell-input"
                      style={{ padding: '5px 8px', fontSize: 12 }}
                      placeholder="Target Metric (e.g. <= 1.2 ms p99.9 / 80 Pods)"
                      value={newReqMetric}
                      onChange={(e) => setNewReqMetric(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="shell-input"
                      style={{ padding: '5px 8px', fontSize: 12 }}
                      placeholder="Requirement statement..."
                      value={newReqStmt}
                      onChange={(e) => setNewReqStmt(e.target.value)}
                    />
                    <button
                      type="button"
                      className="shell-btn accent"
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      disabled={!newReqTitle.trim()}
                      onClick={() => {
                        onAddCustomRequirement(
                          newReqTitle.trim(),
                          newReqMetric.trim() || 'Confirmed Target',
                          newReqStmt.trim() || newReqTitle.trim()
                        );
                        setNewReqTitle('');
                        setNewReqMetric('');
                        setNewReqStmt('');
                        setAddingReq(false);
                      }}
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {reqsExpanded && (
                <div className="reqs-compact-grid">
                  {branch.requirements.length === 0 ? (
                    <div className="mono-tag" style={{ padding: 6, opacity: 0.78 }}>
                      Speak or type in Running Commentary on the left to synthesize itemized REQ-* records from scratch.
                    </div>
                  ) : (
                    branch.requirements.map((r) => {
                      const pBadge = REQ_PROV_BADGE[r.provenance];
                      return (
                        <div key={r.reqId} className="req-compact-tile">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                              <span className="mono-tag" style={{ fontWeight: 700, fontSize: 10 }}>
                                {r.reqId} (v{r.version})
                              </span>
                              <span
                                className="mono-tag"
                                style={{
                                  fontSize: 9,
                                  padding: '1px 5px',
                                  borderRadius: 99,
                                  fontWeight: 700,
                                  color: pBadge.color,
                                  background: pBadge.bg,
                                }}
                              >
                                {pBadge.label}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: 4 }}>
                              {r.provenance !== 'confirmed_user' && (
                                <button
                                  type="button"
                                  className="shell-btn"
                                  style={{ padding: '2px 6px', fontSize: 9.8 }}
                                  onClick={() => onConfirmRequirement(r.reqId)}
                                >
                                  ✓ Confirm
                                </button>
                              )}
                              <button
                                type="button"
                                className="shell-btn"
                                style={{ padding: '2px 6px', fontSize: 9.8 }}
                                onClick={() => {
                                  setCustomLayer('requirement');
                                  setCustomTargetReqId(r.reqId);
                                  setCustomTitle(`Revise ${r.reqId}: ${r.title}`);
                                  setCustomMetric(r.targetMetric);
                                  setChangeMenuOpen(true);
                                }}
                              >
                                ✎ Ripple
                              </button>
                            </div>
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 12, marginTop: 2 }}>{r.title}</div>
                          <div className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)', marginTop: 1 }}>
                            {r.targetMetric}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Wave-Grouped Specialist Agent Macro Cards (Sits Right Above the Fold!) */}
            {WAVE_ORDER.map((wave) => {
              const waveSpecs = AGENT_DAG_SPECS.filter((s) => s.wave === wave.id);
              const waveDoneCount = waveSpecs.filter((s) => isAgentPublished(s.agentId)).length;
              return (
                <div key={wave.id} className="wave-band">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>{wave.title}</strong>
                      <span
                        className="mono-tag"
                        style={{
                          fontSize: 9.8,
                          padding: '1px 7px',
                          borderRadius: 99,
                          background: waveDoneCount === waveSpecs.length ? '#DCFCE7' : 'var(--anvaya-surface)',
                          color: waveDoneCount === waveSpecs.length ? '#166534' : 'var(--anvaya-ink)',
                          fontWeight: 700,
                        }}
                      >
                        {waveDoneCount}/{waveSpecs.length} Published
                      </span>
                    </div>
                    <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.74 }}>
                      {wave.subtitle}
                    </span>
                  </div>

                  <div className="agent-macro-grid">
                    {waveSpecs.map((spec) => {
                      const st = branch.agents[spec.agentId];
                      const badge = STATUS_STYLE[st.status];
                      const out = st.output;

                      return (
                        <article
                          key={spec.agentId}
                          className="agent-macro-card"
                          onClick={() => openAgentDeepDive(spec.agentId, 'memory')}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                            <div>
                              <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.75 }}>
                                {spec.wbsCode} &middot; {spec.roleLabel}
                              </div>
                              <strong style={{ fontSize: 13.8 }}>{spec.shortTitle}</strong>
                            </div>
                            <span
                              className="mono-tag"
                              style={{
                                padding: '2px 7px',
                                borderRadius: 999,
                                fontSize: 9.5,
                                fontWeight: 700,
                                background: badge.bg,
                                border: `1px solid ${badge.border}`,
                                color: badge.ink,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {spec.dependsOn.length === 0 ? (
                              <span className="mono-tag" style={{ fontSize: 9.5, padding: '1px 6px', borderRadius: 4, background: 'var(--anvaya-surface-muted)' }}>
                                0 Prereqs (Immediate)
                              </span>
                            ) : (
                              spec.dependsOn.map((depId) => {
                                const depSpec = getAgentSpec(depId);
                                const depReady = isAgentPublished(depId);
                                return (
                                  <span
                                    key={depId}
                                    className="mono-tag"
                                    style={{
                                      fontSize: 9.3,
                                      padding: '1px 5px',
                                      borderRadius: 4,
                                      background: depReady ? '#DCFCE7' : '#FEF3C7',
                                      color: depReady ? '#166534' : '#92400E',
                                    }}
                                  >
                                    {depReady ? '✓' : '⏳'} {depSpec.wbsCode}
                                  </span>
                                );
                              })
                            )}
                            <span className="mono-tag" style={{ fontSize: 9.3, padding: '1px 5px', borderRadius: 4, background: 'var(--anvaya-surface-muted)' }}>
                              {st.memory.injectedRequirements.length} REQ(s)
                            </span>
                          </div>

                          {(st.staleReason || st.conflictDetail) && (
                            <div
                              className="mono-tag"
                              style={{
                                fontSize: 10,
                                padding: '4px 7px',
                                borderRadius: 6,
                                background: '#FEE2E2',
                                color: '#991B1B',
                              }}
                            >
                              {st.conflictDetail || st.staleReason}
                            </div>
                          )}

                          {out ? (
                            <div style={{ display: 'grid', gap: 5 }}>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}>
                                {out.macro.kpis.map((k) => (
                                  <div
                                    key={k.label}
                                    style={{
                                      padding: '4px 6px',
                                      borderRadius: 6,
                                      background: 'var(--anvaya-surface)',
                                      border: '1px solid var(--anvaya-border)',
                                    }}
                                  >
                                    <div className="mono-tag" style={{ fontSize: 8.8, opacity: 0.7 }}>
                                      {k.label}
                                    </div>
                                    <div style={{ fontSize: 10.6, fontWeight: 700, marginTop: 1 }}>
                                      {k.value}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: 11.4, opacity: 0.75, lineHeight: 1.4 }}>
                              {spec.responsibilitySummary}
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              paddingTop: 5,
                              borderTop: '1px dashed var(--anvaya-border)',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.75 }}>
                              {out ? out.outputVersionTag : 'Pending Wave'}
                            </span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                className="shell-btn"
                                style={{ padding: '2px 7px', fontSize: 10 }}
                                onClick={() =>
                                  onVoiceNarrate(
                                    `${spec.roleLabel} status is ${st.status.replace(/_/g, ' ')}. ${
                                      out
                                        ? `${out.macro.headline}. ${out.macro.downstreamInterfaceSummary}`
                                        : `Waiting on ${spec.dependsOn.length} upstream prerequisite tracks.`
                                    }`
                                  )
                                }
                              >
                                🔊 Voice
                              </button>
                              <button
                                type="button"
                                className="shell-btn primary"
                                style={{ padding: '2px 8px', fontSize: 10 }}
                                onClick={() => openAgentDeepDive(spec.agentId, 'memory')}
                              >
                                Deep-Dive →
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: 5-TAB SPECIALIST DEEP-DIVE WORKBENCH                         */}
        {/* =================================================================== */}
        {primaryTab === 'deep_dive' && (
          <div className="deep-dive-shell">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="shell-btn"
                  onClick={() => setPrimaryTab('macro_grid')}
                >
                  ← Macro DAG
                </button>
                <div>
                  <div className="mono-tag" style={{ fontSize: 10.2, opacity: 0.78 }}>
                    {selectedSpec.wbsCode} &middot; {selectedSpec.waveLabel}
                  </div>
                  <h3 className="editorial-title" style={{ fontSize: 21 }}>
                    {selectedSpec.roleLabel}
                  </h3>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span
                  className="mono-tag"
                  style={{
                    padding: '4px 9px',
                    borderRadius: 999,
                    fontWeight: 700,
                    background: STATUS_STYLE[selectedRuntime.status].bg,
                    border: `1px solid ${STATUS_STYLE[selectedRuntime.status].border}`,
                    color: STATUS_STYLE[selectedRuntime.status].ink,
                  }}
                >
                  {STATUS_STYLE[selectedRuntime.status].label}
                </span>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() =>
                    onVoiceNarrate(
                      `Deep-dive for ${selectedSpec.roleLabel}. Injected ${selectedRuntime.memory.injectedRequirements.length} requirements and ${selectedRuntime.memory.upstreamInputsReceived.length} upstream agent handoffs. Phase B target engine: ${selectedSpec.phaseBTargetBrief}`
                    )
                  }
                >
                  🔊 Voice Over
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 3 }}>
              {AGENT_DAG_SPECS.map((s) => {
                const isSel = s.agentId === selectedAgentId;
                const st = branch.agents[s.agentId].status;
                return (
                  <button
                    key={s.agentId}
                    type="button"
                    className={'shell-btn ' + (isSel ? 'primary' : '')}
                    style={{ padding: '4px 8px', fontSize: 10.8 }}
                    onClick={() => setSelectedAgentId(s.agentId)}
                  >
                    {s.wbsCode} · {s.shortTitle} ({st === 'published' || st === 'finalized' ? '✓' : st === 'out_of_sync' ? '🟣' : '⏳'})
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', borderBottom: '1px solid var(--anvaya-border)', paddingBottom: 8 }}>
              {(
                [
                  { id: 'memory', label: '1. Memory & Upstream Handoffs' },
                  { id: 'architecture', label: '2. Visual Slot (Lorem Ipsum)' },
                  { id: 'contract_calc', label: '3. Input → Process → Output & Math' },
                  { id: 'tradeoffs_rework', label: '4. Trade-Offs & Rework' },
                  { id: 'bom', label: '5. Component BOM Slot' },
                ] as Array<{ id: DeepDiveSubTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={'shell-btn ' + (deepDiveTab === t.id ? 'accent' : '')}
                  style={{ padding: '4px 9px', fontSize: 11.2 }}
                  onClick={() => setDeepDiveTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {deepDiveTab === 'memory' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                  <strong>
                    Injected Itemized Requirements in {selectedSpec.wbsCode} Scoped Memory (
                    {selectedRuntime.memory.injectedRequirements.length})
                  </strong>
                  {selectedRuntime.memory.injectedRequirements.length === 0 ? (
                    <div className="mono-tag" style={{ opacity: 0.78 }}>
                      No requirements routed to this specialist yet.
                    </div>
                  ) : (
                    selectedRuntime.memory.injectedRequirements.map((r) => (
                      <div
                        key={r.reqId}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: 'var(--anvaya-surface)',
                          border: '1px solid var(--anvaya-border)',
                        }}
                      >
                        <div className="mono-tag" style={{ fontWeight: 700 }}>
                          {r.reqId} (v{r.version}) · {r.title} · Target: {r.targetMetric} [{r.provenance}]
                        </div>
                        <div style={{ fontSize: 12, marginTop: 2 }}>{r.statement}</div>
                      </div>
                    ))
                  )}
                </div>

                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                  <strong>
                    Upstream Prerequisite Agent Handoffs ({selectedSpec.dependsOn.length} Prerequisite Track(s))
                  </strong>
                  {selectedSpec.dependsOn.length === 0 ? (
                    <div className="mono-tag" style={{ color: 'var(--status-ok)' }}>
                      ✓ Zero upstream hardware prerequisites — starts immediately in Wave A.
                    </div>
                  ) : selectedRuntime.memory.upstreamInputsReceived.length === 0 ? (
                    <div className="mono-tag" style={{ color: '#92400E' }}>
                      ⏳ Waiting on:{' '}
                      {selectedSpec.dependsOn.map((d) => `${getAgentSpec(d).wbsCode} (${getAgentSpec(d).shortTitle})`).join(', ')}.
                    </div>
                  ) : (
                    selectedRuntime.memory.upstreamInputsReceived.map((up) => (
                      <div
                        key={up.fromAgentId}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: 'var(--anvaya-surface)',
                          border: '1px solid var(--anvaya-border)',
                        }}
                      >
                        <div className="mono-tag" style={{ fontWeight: 700, color: 'var(--status-ok)' }}>
                          ✓ Received from {up.fromRoleLabel} ({up.fromOutputVersion})
                        </div>
                        <div style={{ fontSize: 12, marginTop: 2 }}>{up.interfaceContractNote}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {deepDiveTab === 'architecture' && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>
                  {selectedRuntime.output?.deepDive.architectureVisualSlotTitle ||
                    `${selectedSpec.wbsCode} Architecture & Visual Blueprint Slot`}
                </strong>
                <div
                  style={{
                    padding: 16,
                    borderRadius: 10,
                    border: '1.5px dashed var(--anvaya-border)',
                    background: 'var(--anvaya-surface)',
                    whiteSpace: 'pre-wrap',
                    fontSize: 12.8,
                    lineHeight: 1.58,
                  }}
                >
                  {selectedRuntime.output?.deepDive.architectureLoremPlaceholder ||
                    `Lorem ipsum placeholder: Run ${selectedSpec.waveLabel} to populate this agent's Phase A blueprint contract.\n\nPhase B Target Deliverable: ${selectedSpec.phaseBTargetBrief}`}
                </div>
              </div>
            )}

            {deepDiveTab === 'contract_calc' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
                  <strong>Phase B Specialist Modeling Contract (Input → Process → Output)</strong>
                  <div style={{ fontSize: 12.3, lineHeight: 1.52 }}>
                    <div>
                      <strong>1. Inputs Consumed:</strong>{' '}
                      {selectedRuntime.output?.deepDive.inputProcessOutputContract.inputsConsumed.join(' | ') ||
                        selectedRuntime.memory.assignedReqIds.join(', ') ||
                        'Assigned REQ-* slice + upstream packets'}
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <strong>2. Phase B Deterministic Process Engine:</strong>{' '}
                      {selectedSpec.phaseBTargetBrief}
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <strong>3. Outputs Emitted:</strong>{' '}
                      {selectedRuntime.output?.deepDive.inputProcessOutputContract.outputsEmitted.join(' | ') ||
                        `${selectedSpec.wbsCode} Macro + 5-Tab Deep-Dive + BOM`}
                    </div>
                  </div>
                </div>

                <pre
                  style={{
                    margin: 0,
                    padding: 14,
                    borderRadius: 10,
                    background: '#0F172A',
                    color: '#E2E8F0',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.5,
                    lineHeight: 1.6,
                    overflowX: 'auto',
                  }}
                >
                  {selectedRuntime.output?.deepDive.calculationsLoremPlaceholder ||
                    `// Awaiting ${selectedSpec.wbsCode} execution in DAG\n// Phase B Engine Target: ${selectedSpec.phaseBTargetBrief}`}
                </pre>
              </div>
            )}

            {deepDiveTab === 'tradeoffs_rework' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
                  <strong>Trade-Off Ledger (Phase A Lorem Ipsum Structure)</strong>
                  {(selectedRuntime.output?.deepDive.tradeOffsPlaceholder || []).map((t, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--anvaya-surface)',
                        border: '1px solid var(--anvaya-border)',
                        fontSize: 12.2,
                      }}
                    >
                      <strong>{t.decisionArea}:</strong> Chosen <em>{t.chosenStub}</em> over{' '}
                      <em>{t.alternativeStub}</em> — {t.rationalePlaceholder}
                    </div>
                  ))}
                </div>

                <div className="card-calm" style={{ marginBottom: 0, borderColor: 'var(--anvaya-accent)', display: 'grid', gap: 8 }}>
                  <strong>Principal System Architect — Order Rework on {selectedSpec.wbsCode}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="shell-input"
                      placeholder={`Directive for ${selectedSpec.shortTitle}...`}
                      value={reworkDraft}
                      onChange={(e) => setReworkDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="shell-btn accent"
                      onClick={() => {
                        const msg =
                          reworkDraft.trim() ||
                          `Re-align ${selectedSpec.wbsCode} output with updated pursuit constraints.`;
                        onIssuePrincipalRework(selectedAgentId, msg);
                        setReworkDraft('');
                      }}
                    >
                      Order Rework →
                    </button>
                  </div>
                </div>
              </div>
            )}

            {deepDiveTab === 'bom' && (
              <div className="card-calm" style={{ marginBottom: 0, overflowX: 'auto' }}>
                <strong>{selectedSpec.wbsCode} Component Bill of Materials Slot (Phase A Stub)</strong>
                <table className="data-table" style={{ marginTop: 8 }}>
                  <thead>
                    <tr>
                      <th>Slot Code</th>
                      <th>Subsystem</th>
                      <th>Placeholder Specification</th>
                      <th>Qty</th>
                      <th>Sourcing Tier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedRuntime.output?.deepDive.bomStubs || []).map((b) => (
                      <tr key={b.slotCode}>
                        <td className="mono-tag">{b.slotCode}</td>
                        <td><strong>{b.subsystem}</strong></td>
                        <td>{b.placeholderSpec}</td>
                        <td className="mono-tag">{b.qtyPlaceholder}</td>
                        <td className="mono-tag">{b.sourcingTier}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 3: DEAL DESIGN DOCUMENT, CHECKPOINT DIFF & CoS EXPORT           */}
        {/* =================================================================== */}
        {primaryTab === 'design_doc' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="card-calm" style={{ marginBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>
                  Deal Design Document ({branch.designDocument.documentVersionTag}) &middot; View:{' '}
                  {dealViewMode.toUpperCase()}
                </strong>
                <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                  Principal Coherence: {branch.designDocument.principalCoherenceStatus.toUpperCase()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="shell-btn primary" onClick={onCompileCoSProposal}>
                  ↻ Compile / Refresh CoS Proposal
                </button>
                <button type="button" className="shell-btn accent" onClick={onDownloadProposalMd}>
                  ⬇ Download Proposal (.md)
                </button>
                <button type="button" className="shell-btn" onClick={onDownloadPursuitJson}>
                  ⬇ Bundle (.json)
                </button>
              </div>
            </div>

            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
              <strong>Pursuit Timeline Checkpoints &amp; Version Diff ({checkpoints.length} Saved)</strong>
              {checkpoints.length < 2 ? (
                <div className="mono-tag" style={{ opacity: 0.78 }}>
                  Stamp a second checkpoint (via &ldquo;Save ▾&rdquo; in the top bar or by forking Option B) to compare pursuit versions.
                </div>
              ) : (
                <>
                  <div className="form-grid-2">
                    <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                      <span>Earlier Checkpoint</span>
                      <select
                        className="shell-input"
                        value={diffLeftIdx}
                        onChange={(e) => setDiffLeftIdx(Number(e.target.value))}
                      >
                        {checkpoints.map((c, idx) => (
                          <option key={c.checkpointId} value={idx}>
                            {c.label} [{c.pursuitVersionTag}]
                          </option>
                        ))}
                      </select>
                    </label>
                    <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                      <span>Later Checkpoint</span>
                      <select
                        className="shell-input"
                        value={diffRightIdx}
                        onChange={(e) => setDiffRightIdx(Number(e.target.value))}
                      >
                        {checkpoints.map((c, idx) => (
                          <option key={c.checkpointId} value={idx}>
                            {c.label} [{c.pursuitVersionTag}]
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {activeDiff && (
                    <div style={{ padding: 10, borderRadius: 8, background: 'var(--anvaya-surface)', border: '1px solid var(--anvaya-border)', fontSize: 12, display: 'grid', gap: 6 }}>
                      <div>
                        <strong>Strategy Delta:</strong>{' '}
                        {activeDiff.strategyChanges.length > 0
                          ? activeDiff.strategyChanges.join(' · ')
                          : 'No strategy shift.'}
                      </div>
                      <div>
                        <strong>Modified / Added Requirements:</strong>{' '}
                        {activeDiff.requirementChanges.filter((r) => r.changeType !== 'unchanged').length > 0
                          ? activeDiff.requirementChanges
                              .filter((r) => r.changeType !== 'unchanged')
                              .map((r) => `${r.reqId}: ${r.detail}`)
                              .join(' | ')
                          : 'No requirement edits.'}
                      </div>
                      <div className="mono-tag" style={{ fontSize: 10.5 }}>
                        Component Shifts:{' '}
                        {activeDiff.componentChanges
                          .filter((c) => c.leftStatus !== c.rightStatus || !c.versionDelta.startsWith('none -> none'))
                          .map((c) => `${c.roleLabel} [${c.leftStatus} -> ${c.rightStatus}]`)
                          .join(' · ') || 'Identical'}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {checkpoints.slice(0, 6).map((chk) => (
                  <button
                    key={chk.checkpointId}
                    type="button"
                    className="shell-btn"
                    style={{ padding: '3px 8px', fontSize: 10.8 }}
                    onClick={() => onRestoreCheckpoint(chk)}
                  >
                    ↺ Rollback &ldquo;{chk.label}&rdquo;
                  </button>
                ))}
              </div>
            </div>

            <div className="card-calm" style={{ marginBottom: 0 }}>
              <strong>Chief of Staff (Role 11 CoS) Polished Proposal Output</strong>
              <pre
                style={{
                  marginTop: 8,
                  padding: 14,
                  borderRadius: 8,
                  background: 'var(--anvaya-surface)',
                  border: '1px solid var(--anvaya-border)',
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'var(--anvaya-font-body)',
                  fontSize: 12.5,
                  lineHeight: 1.58,
                }}
              >
                {branch.designDocument.cosCompiledMarkdown ||
                  'Click "Compile / Refresh CoS Proposal" above to assemble the Deal Design Document.'}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

import type { DealAdvisorProfileConfig } from '../platform/locale/geoVoiceLocale';
import type { LiveTranscriptTurn } from '../platform/models/liveVoiceAdapter';
import type { AiFactoryIntakeLedger, CalculationStepRow, IntakeFieldKey } from './calculationLedger';
import type { NetworkFabricDesignInput } from './networkFabricEngine';
import type { PhysicalFacilityModel } from './physicalFacilityModel';
import type { SiteMdcDesignInput } from './siteGeographyAshraeEngine';
import type { DealViewMode } from '../types/anchorProject';
import type { ComputeStorageDesignInput } from './computeStorageEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type PursuitStageStatus =
  | 'discovery'
  | 'clarifying'
  | 'req_frozen'
  | 'agents_running'
  | 'principal_review'
  | 'rework_in_progress'
  | 'proposal_finalized';

export type AgentTrackStatus =
  | 'listening'
  | 'clarify'
  | 'assumed'
  | 'waiting_prereq'
  | 'running'
  | 'published'
  | 'out_of_sync'
  | 'rework_requested'
  | 'conflict'
  | 'finalized'
  | 'dormant_opt_in';

export type AgentWaveId = 'wave_a' | 'wave_b1' | 'wave_b2' | 'wave_c' | 'wave_d';

export type SpecialistAgentId =
  | 'role_12_research'
  | 'role_4_workload'
  | 'role_3_sovereignty'
  | 'role_6a_compute'
  | 'role_5_runtime_storage'
  | 'role_6b_network'
  | 'role_7_mdc'
  | 'role_8_cloud_fleet'
  | 'role_9_benchmark'
  | 'role_2_ops'
  | 'role_10_finance';

export type ChangeEntryLayer = 'strategy' | 'requirement' | 'design';

export type SizingDirectionMode =
  | 'bottom_up_demand'
  | 'top_down_envelope'
  | 'fleet_unit_x_sites';

export type WorkloadRegimeType =
  | 'classical_ml_realtime'
  | 'slm_specialized'
  | 'llm_moe_frontier'
  | 'agentic_multistep'
  | 'multi_tenant_aas'
  | 'hybrid_mixed';

export type SpatialTopologyType =
  | 'single_campus'
  | 'hub_and_spoke'
  | 'distributed_fixed_containers'
  | 'mobile_relocatable_fleet';

export interface VisionStrategyBrief {
  mandateTitle: string;
  clientName: string;
  pursuitArchetypeLabel: string;
  narrativeVision: string;
  sizingDirection: SizingDirectionMode;
  workloadRegime: WorkloadRegimeType;
  spatialTopology: SpatialTopologyType;
  deploymentFootprintLabel: string;
  contractDurationLabel: string;
  versionTag: string;
}

export type RequirementCategory =
  | 'strategy'
  | 'workload_latency'
  | 'scale_topology'
  | 'environment_site'
  | 'sovereignty_security'
  | 'commercial_sla';

export type RequirementProvenance =
  | 'confirmed_user'
  | 'open_clarification'
  | 'provisional_assumed'
  | 'deviation_flagged';

export interface PursuitRequirementItem {
  reqId: string;
  category: RequirementCategory;
  title: string;
  statement: string;
  targetMetric: string;
  provenance: RequirementProvenance;
  clarificationQuestion?: string;
  assignedAgentIds: SpecialistAgentId[];
  version: number;
  updatedAt: string;
  lastChangeNote?: string;
}

export interface AgentSpecDefinition {
  agentId: SpecialistAgentId;
  roleLabel: string;
  shortTitle: string;
  wbsCode: string;
  wave: AgentWaveId;
  waveLabel: string;
  dependsOn: SpecialistAgentId[];
  responsibilitySummary: string;
  phaseBTargetBrief: string;
  optionalSpecialist?: boolean;
  optInHint?: string;
}

export interface UpstreamHandoffDigest {
  fromAgentId: SpecialistAgentId;
  fromRoleLabel: string;
  fromOutputVersion: string;
  interfaceContractNote: string;
}

export interface AgentMemoryPacket {
  agentId: SpecialistAgentId;
  wbsCode: string;
  componentName: string;
  dependsOn: SpecialistAgentId[];
  assignedReqIds: string[];
  injectedRequirements: Array<{
    reqId: string;
    version: number;
    title: string;
    targetMetric: string;
    statement: string;
    provenance: RequirementProvenance;
  }>;
  upstreamInputsReceived: UpstreamHandoffDigest[];
  reworkDirective: string | null;
  lastInjectedAt: string | null;
}

export interface PlaceholderBomLineStub {
  slotCode: string;
  subsystem: string;
  placeholderSpec: string;
  qtyPlaceholder: string;
  sourcingTier: 'Catalog Tier-1' | 'Advisory Tier-2' | 'Custom ROM Tier-3';
  phaseBModelingNote: string;
}

export interface AgentComponentOutput {
  agentId: SpecialistAgentId;
  outputVersionTag: string;
  basedOnStrategyVersion: string;
  basedOnReqSetVersion: string;
  basedOnReqVersions: Record<string, number>;
  basedOnUpstreamVersions: Record<string, string>;
  publishedAt: string;
  macro: {
    headline: string;
    kpis: Array<{
      label: string;
      value: string;
      tag: 'CONFIRMED' | 'ASSUMED' | 'LOREM_STUB';
    }>;
    primaryTradeOffPlaceholder: string;
    openCustomerInput: string;
    downstreamInterfaceSummary: string;
  };
  deepDive: {
    architectureVisualSlotTitle: string;
    architectureLoremPlaceholder: string;
    inputProcessOutputContract: {
      inputsConsumed: string[];
      processEnginePhaseB: string;
      outputsEmitted: string[];
    };
    calculationsLoremPlaceholder: string;
    calculationSteps?: CalculationStepRow[];
    tradeOffsPlaceholder: Array<{
      decisionArea: string;
      chosenStub: string;
      alternativeStub: string;
      rationalePlaceholder: string;
    }>;
    bomStubs: PlaceholderBomLineStub[];
  };
}

export interface AgentRuntimeState {
  agentId: SpecialistAgentId;
  status: AgentTrackStatus;
  staleReason?: string | null;
  conflictDetail?: string | null;
  memory: AgentMemoryPacket;
  output: AgentComponentOutput | null;
}

export type CommentaryEntryKind =
  | 'user_turn'
  | 'agent_consultative'
  | 'agent_handoff'
  | 'principal_impact'
  | 'cos_milestone';

export interface CommentaryEntry {
  id: string;
  timestamp: string;
  pursuitVersionTag: string;
  kind: CommentaryEntryKind;
  fromActor: string;
  toActor?: string;
  message: string;
  relatedReqIds?: string[];
  linkedFieldKeys?: IntakeFieldKey[];
  linkedReqIds?: string[];
  isDecisionSummary?: boolean;
  quickReplies?: string[];
}

export interface PendingDesignMutation {
  id: string;
  timestamp: string;
  summary: string;
  severity: 'minor' | 'high_impact';
  impactedWaves: AgentWaveId[];
}

export type DesignSyncMode = 'manual_queue' | 'auto_cascade';

export interface SystemSyncRagStatus {
  level: 'green' | 'amber' | 'red';
  label: string;
  reasons: string[];
  queuedCount: number;
  needsPueDecision: boolean;
  canExportCleanly: boolean;
}

export interface StagedChangeProposal {
  layer: ChangeEntryLayer;
  title: string;
  description: string;
  targetReqId?: string;
  newMetricOrValue?: string;
  newStatement?: string;
  strategyPatch?: Partial<VisionStrategyBrief>;
  designAgentId?: SpecialistAgentId;
  createsUpwardDeviation?: boolean;
  upwardDeviationReason?: string;
}

export interface ImpactBlastRadiusReport {
  id: string;
  createdAt: string;
  proposal: StagedChangeProposal;
  basePursuitVersion: string;
  candidatePursuitVersion: string;
  affectedReqIds: string[];
  upwardConflicts: string[];
  invalidatedAgentsInOrder: SpecialistAgentId[];
  untouchedAgents: SpecialistAgentId[];
  principalAssessment: string;
  recommendedAction: 'commit_and_resync' | 'fork_option_branch' | 'resolve_deviation_first';
}

export interface PursuitChangeLogEntry {
  id: string;
  versionTag: string;
  timestamp: string;
  layer: ChangeEntryLayer | 'lifecycle';
  summary: string;
  impactedAgents: SpecialistAgentId[];
  author: string;
}

export interface DealDesignDocumentState {
  documentVersionTag: string;
  principalCoherenceStatus:
    | 'pending_waves'
    | 'coherent_ready'
    | 'rework_required'
    | 'conflict_blocked'
    | 'signed_off';
  principalAuditNotes: string[];
  openCustomerDependencies: string[];
  cosCompiledMarkdown: string | null;
  cosCompiledForView: DealViewMode | null;
  finalizedAt: string | null;
}

export interface PursuitBranchPayload {
  branchId: string;
  branchLabel: string;
  pursuitVersionTag: string;
  reqSetVersionTag: string;
  stageStatus: PursuitStageStatus;
  provisionalMomentumMode: boolean;
  strategy: VisionStrategyBrief;
  /** False on a fresh blank deal until user speaks, types, or edits sizing inputs */
  hasUserConfiguredPhysics?: boolean;
  /** Canonical gated, zero-assumption Step-by-Step Intake & Calculation Ledger */
  intakeLedger?: AiFactoryIntakeLedger;
  strategyPhysics: StrategyWorkloadInput;
  computeStorageDesign: ComputeStorageDesignInput;
  networkFabricDesign?: NetworkFabricDesignInput;
  siteMdcDesign?: SiteMdcDesignInput;
  physicalFacility?: PhysicalFacilityModel;
  enabledOptionalSpecialists?: SpecialistAgentId[];
  syncMode?: DesignSyncMode;
  pendingSyncQueue?: PendingDesignMutation[];
  requirements: PursuitRequirementItem[];
  agents: Record<SpecialistAgentId, AgentRuntimeState>;
  commentary: CommentaryEntry[];
  stagedImpactReport: ImpactBlastRadiusReport | null;
  designDocument: DealDesignDocumentState;
  changeLog: PursuitChangeLogEntry[];
}

export interface PursuitCheckpointSnapshot {
  checkpointId: string;
  label: string;
  pursuitVersionTag: string;
  branchId: string;
  createdAt: string;
  payloadSnapshot: PursuitBranchPayload;
}

export interface PursuitCheckpointDiff {
  leftLabel: string;
  rightLabel: string;
  strategyChanges: string[];
  requirementChanges: Array<{
    reqId: string;
    changeType: 'added' | 'modified' | 'unchanged';
    detail: string;
  }>;
  componentChanges: Array<{
    agentId: SpecialistAgentId;
    roleLabel: string;
    leftStatus: string;
    rightStatus: string;
    versionDelta: string;
  }>;
}

export interface MidPursuitChangePreset {
  id: string;
  badge: string;
  proposal: StagedChangeProposal;
}

export interface PursuitWorkspaceState {
  scenarioId: string;
  activeBranchId: string;
  branches: PursuitBranchPayload[];
  checkpoints: PursuitCheckpointSnapshot[];
  /** Per-deal Principal Agent persona, voice & locale persisted with the deal */
  advisorProfile?: DealAdvisorProfileConfig;
  /** Per-deal persisted voice transcript for inter- and intra-session continuity */
  savedVoiceTranscript?: LiveTranscriptTurn[];
  /** Cumulative rolling summary of prior session decisions for long multi-session memory */
  cumulativeMemorySummary?: string;
}

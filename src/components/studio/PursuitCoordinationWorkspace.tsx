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
  DesignSyncMode,
  ChangeEntryLayer,
  MidPursuitChangePreset,
  PursuitBranchPayload,
  PursuitCheckpointSnapshot,
  RequirementProvenance,
  SpecialistAgentId,
  StagedChangeProposal,
  SystemSyncRagStatus,
} from '../../workflow/pursuitTypes';
import {
  buildCheckpointRangeStoryline,
  buildStageRangeStoryline,
  listStorylineAnchors,
  type PursuitStorylinePlan,
  type StorylineAnchorId,
} from '../../workflow/pursuitNarrator';
import type { IntakeLedgerPatch } from '../../workflow/calculationLedger';
import type { ComputeStorageDesignInput } from '../../workflow/computeStorageEngine';
import type { NetworkFabricDesignInput } from '../../workflow/networkFabricEngine';
import {
  detectSiliconScaleUpProfile,
  evaluateClusterTopologyPlan,
  loadClusterTopologyConfig,
  saveClusterTopologyConfig,
  type ClusterTopologyConfig,
} from '../../workflow/clusterTopologyEngine';
import {
  createDefaultPhysicalFacilityModel,
  getInRackSwitchCascadeImpact,
  type InRackSwitchMountingMode,
  type PhysicalFacilityModel,
} from '../../workflow/physicalFacilityModel';
import {
  resolveSpecialistHumanName,
  type SpecialistRosterOverrideMap,
} from '../../platform/personas/specialistVoicePersonas';
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import {
  createDefaultSiteMdcInput,
  evaluateSiteThermalAndPue,
  type SiteMdcDesignInput,
} from '../../workflow/siteGeographyAshraeEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';
import { ViewportPopover } from '../shell/ViewportPopover';
import {
  loadDealBrandingAndIdentity,
  saveDealBrandingAndIdentity,
  type DealBrandingAndIdentity,
} from '../../workflow/dealBrandingAndRosterStore';
import { CalculationLedgerStudio } from './CalculationLedgerStudio';
import {
  evaluateMdcDeepEngineering,
  loadMdcDeepConfig,
  saveMdcDeepConfig,
  type MdcDeepEngineeringConfig,
} from '../../workflow/mdcDeepEngineeringEngine';
import { DealBrandingAndIdentityModal } from './DealBrandingAndIdentityModal';
import {
  evaluateStorageDeepEngineering,
  loadStorageDeepConfig,
  saveStorageDeepConfig,
  type StorageDeepEngineeringConfig,
} from '../../workflow/storageDeepEngineeringEngine';
import type { BigDomainPillarId, InfraSubPillarId } from '../../workflow/viewportContextRouter';
import { MdcDeepEngineeringStudio } from './MdcDeepEngineeringStudio';
import { StorageDeepEngineeringStudio } from './StorageDeepEngineeringStudio';
import { ComputeStorageStudio } from './ComputeStorageStudio';
import { FacilityLayoutStudio } from './FacilityLayoutStudio';
import { NetworkFabricStudio } from './NetworkFabricStudio';
import { NetworkLogical3DTwinStudio } from './NetworkLogical3DTwinStudio';
import { PhysicalFacility3DWalkthroughStudio } from './PhysicalFacility3DWalkthroughStudio';
import { SiteAshraeStudio } from './SiteAshraeStudio';
import { StrategyWorkloadStudio } from './StrategyWorkloadStudio';

export type StageViewId =
  | 'stage_1_reqs'
  | 'stage_2_wave_a'
  | 'stage_3_wave_b1'
  | 'stage_4_wave_b2'
  | 'stage_5_wave_c'
  | 'stage_6_wave_d'
  | 'stage_7_dossier';

export type DeepDiveSubTab = 'memory' | 'architecture' | 'contract_calc' | 'tradeoffs_rework' | 'bom';

export interface PursuitCoordinationWorkspaceProps {
  branch: PursuitBranchPayload;
  branches: PursuitBranchPayload[];
  checkpoints: PursuitCheckpointSnapshot[];
  midPursuitPresets: MidPursuitChangePreset[];
  dealViewMode: DealViewMode;
  liveLlmMode: boolean;
  onToggleLiveLlmMode: (live: boolean) => void;
  agentSpeaking: boolean;
  activeStageId: StageViewId;
  inspectingAgentId: SpecialistAgentId | null;
  activeViewRequest?: { viewKey: string; containerIndex?: number; nonce: number } | null;
  onActiveViewportChanged?: (summary: string) => void;
  onNavigateView: (nextStageId: StageViewId, nextInspectingAgentId: SpecialistAgentId | null) => void;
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
  onUpdateIntakeLedger: (patch: IntakeLedgerPatch) => void;
  onApplyExplicitAssumptions: () => void;
  onUpdateStrategyPhysics: (patch: Partial<StrategyWorkloadInput>) => void;
  onUpdateComputeStorage: (patch: Partial<ComputeStorageDesignInput>) => void;
  onUpdateNetworkFabric: (patch: Partial<NetworkFabricDesignInput>) => void;
  onToggleOptionalSpecialist: (agentId: SpecialistAgentId, enabled: boolean, prompt?: string) => void;
  activeVoiceSpecialistId: SpecialistAgentId | null;
  onHandoffToSpecialistVoice: (agentId: SpecialistAgentId) => void;
  playbook: AnchorPlaybookSet;
  systemRag: SystemSyncRagStatus;
  onOpenPlaybooksModal: () => void;
  onOpenTeamRosterModal: () => void;
  specialistOverrides: SpecialistRosterOverrideMap;
  principalAdvisorName: string;
  principalCountryCode: string;
  onRecalculateAllQueuedWaves: () => void;
  onChangeSyncMode: (mode: DesignSyncMode) => void;
  onUpdateSiteMdc: (patch: Partial<SiteMdcDesignInput>) => void;
  onUpdatePhysicalFacility: (
    patchOrUpdater:
      | Partial<PhysicalFacilityModel>
      | ((prev: PhysicalFacilityModel) => PhysicalFacilityModel),
    changeNote?: string
  ) => void;
  onApplyPueChoice: (choice: 'keep_contractual' | 'adopt_engineered') => void;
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
  listening: { label: 'Listening', bg: '#F1F5F9', border: '#CBD5E1', ink: '#334155' },
  clarify: { label: 'Clarify', bg: '#FEF3C7', border: '#F59E0B', ink: '#92400E' },
  assumed: { label: 'Ready (Assumed)', bg: '#FFEDD5', border: '#F97316', ink: '#9A3412' },
  waiting_prereq: { label: 'Waiting Prereq', bg: '#F8FAFC', border: '#CBD5E1', ink: '#475569' },
  running: { label: 'Ready to Run', bg: '#DBEAFE', border: '#3B82F6', ink: '#1E40AF' },
  published: { label: 'Published', bg: '#DCFCE7', border: '#22C55E', ink: '#166534' },
  out_of_sync: { label: 'Out of Sync', bg: '#F3E8FF', border: '#A855F7', ink: '#6B21A8' },
  rework_requested: { label: 'Rework Ordered', bg: '#FEE2E2', border: '#EF4444', ink: '#991B1B' },
  conflict: { label: 'Conflict', bg: '#FEE2E2', border: '#DC2626', ink: '#991B1B' },
  finalized: { label: 'Finalized', bg: '#D1FAE5', border: '#059669', ink: '#065F46' },
  dormant_opt_in: { label: 'Opt-In · Dormant', bg: '#F8FAFC', border: '#CBD5E1', ink: '#64748B' },
};

const REQ_PROV_BADGE: Record<
  RequirementProvenance,
  { label: string; color: string; bg: string }
> = {
  confirmed_user: { label: 'Confirmed', color: '#166534', bg: '#DCFCE7' },
  open_clarification: { label: 'Clarify', color: '#92400E', bg: '#FEF3C7' },
  provisional_assumed: { label: 'Assumed', color: '#9A3412', bg: '#FFEDD5' },
  deviation_flagged: { label: 'Deviation', color: '#991B1B', bg: '#FEE2E2' },
};

interface StageCatalogEntry {
  id: StageViewId;
  stepNum: number;
  shortLabel: string;
  fullTitle: string;
  subtitle: string;
  waveId?: AgentWaveId;
}

const STAGE_CATALOG: StageCatalogEntry[] = [
  {
    id: 'stage_1_reqs',
    stepNum: 1,
    shortLabel: 'Brief & Reqs',
    fullTitle: 'Stage 1 — Vision Brief & Itemized Requirements',
    subtitle: 'Capture unstructured discussion into itemized REQ-* items, then freeze to inject WBS memory packets.',
  },
  {
    id: 'stage_2_wave_a',
    stepNum: 2,
    shortLabel: 'Wave A · Strategy',
    fullTitle: 'Stage 2 — Wave A: AI Factory Sizing Ledger & Optional Intake',
    subtitle: 'Locked 6-block AI Factory calculation ledger; Bespoke Research & Sovereignty stay dormant unless explicitly activated.',
    waveId: 'wave_a',
  },
  {
    id: 'stage_3_wave_b1',
    stepNum: 3,
    shortLabel: 'Wave B1 · Compute',
    fullTitle: 'Stage 3 — Wave B1: Core Compute, 6-Rung Runtime Ladder & 5-Tier Storage',
    subtitle: 'Live Phase B2 Rack Packing, U-Elevation Blueprint, Runtime Optimization & Storage RDMA Port Injection.',
    waveId: 'wave_b1',
  },
  {
    id: 'stage_4_wave_b2',
    stepNum: 4,
    shortLabel: 'Wave B2 · Network',
    fullTitle: 'Stage 4 — Wave B2: Interconnect Fabric, Edge I/O & Backhaul',
    subtitle: 'Live Phase B3 4-Plane Fabric, Full Rack-to-Rack Cable Diagram (EW/NS/OOB), Copper vs. Fiber Lengths & Pricing-Ready BOM.',
    waveId: 'wave_b2',
  },
  {
    id: 'stage_5_wave_c',
    stepNum: 5,
    shortLabel: 'Wave C · MDC & Ops',
    fullTitle: 'Stage 5 — Wave C: Parallel MDC/Thermal, Control Plane/MMR, FAT/SAT & Rollout',
    subtitle: '4 parallel specialist tracks engineered against the locked Compute + Network physical baseline.',
    waveId: 'wave_c',
  },
  {
    id: 'stage_6_wave_d',
    stepNum: 6,
    shortLabel: 'Wave D · Finance',
    fullTitle: 'Stage 6 — Wave D: Consolidated Commercials, Cash-Flow (MCR) & Risk',
    subtitle: 'Consolidates hardware, MEP, and sustainment BOMs across Waves B1, B2, and C.',
    waveId: 'wave_d',
  },
  {
    id: 'stage_7_dossier',
    stepNum: 7,
    shortLabel: 'Sync & Dossier',
    fullTitle: 'Stage 7 — Principal Architect Coherence Sync, Version Diff & CoS Dossier',
    subtitle: 'Audit cross-track coherence, compare pursuit checkpoints, and export the view-governed proposal.',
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
  agentSpeaking,
  activeStageId,
  inspectingAgentId,
  activeViewRequest,
  onActiveViewportChanged,
  onNavigateView,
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
  onUpdateIntakeLedger,
  onApplyExplicitAssumptions,
  onUpdateStrategyPhysics,
  onUpdateComputeStorage,
  onUpdateNetworkFabric,
  onToggleOptionalSpecialist,
  activeVoiceSpecialistId,
  onHandoffToSpecialistVoice,
  playbook,
  systemRag,
  onOpenPlaybooksModal,
  onOpenTeamRosterModal,
  specialistOverrides,
  principalAdvisorName,
  principalCountryCode,
  onRecalculateAllQueuedWaves,
  onChangeSyncMode,
  onUpdateSiteMdc,
  onUpdatePhysicalFacility,
  onApplyPueChoice,
  onIssuePrincipalRework,
  onCompileCoSProposal,
  onDownloadProposalMd,
  onDownloadPursuitJson,
  onVoiceNarrate,
}) => {
  const setActiveStageId = (nextStage: StageViewId) => onNavigateView(nextStage, null);
  const setInspectingAgentId = (nextAgent: SpecialistAgentId | null) =>
    onNavigateView(activeStageId, nextAgent);
  const [deepDiveTab, setDeepDiveTab] = useState<DeepDiveSubTab>('contract_calc');
  const [ragPopoverOpen, setRagPopoverOpen] = useState<boolean>(false);
  const [siteModalOpen, setSiteModalOpen] = useState<boolean>(false);
  const [facilityModalOpen, setFacilityModalOpen] = useState<boolean>(false);
  const [networkTwinModalOpen, setNetworkTwinModalOpen] = useState<boolean>(false);
  const [physical3dModalOpen, setPhysical3dModalOpen] = useState<boolean>(false);
  const [waveCStudioTab, setWaveCStudioTab] = useState<
    'facility_layout' | 'container_spec' | 'electrical_sld' | 'thermal_water_pue' | 'fire_vesda_ibms' | 'site_ashrae'
  >('facility_layout');
  const [facility2dSubView, setFacility2dSubView] = useState<'rack_floor' | 'mdc_land'>('rack_floor');
  const [waveCViewDropdownOpen, setWaveCViewDropdownOpen] = useState<boolean>(false);
  const [physical3dCameraCmd, setPhysical3dCameraCmd] = useState<{ action: string; containerIndex?: number; nonce: number } | null>(null);
  const [activePillarOverride, setActivePillarOverride] = useState<
    'none' | 'software' | 'use_cases' | 'optimization' | 'benchmarks' | 'services'
  >('none');
  const [infraB1SubTab, setInfraB1SubTab] = useState<'compute' | 'storage'>('compute');
  const [storageDeepConfig, setStorageDeepConfig] = useState<StorageDeepEngineeringConfig>(() =>
    loadStorageDeepConfig(branch.branchId)
  );
  const [headerCollapsed, setHeaderCollapsed] = useState<boolean>(true);
  const [physical3dFocusPreset, setPhysical3dFocusPreset] = useState<
    'hall_fit' | 'single_container' | 'under_floor' | 'yard_electrical' | 'yard_cooling' | 'campus_fit' | 'dlc' | 'ac'
  >('single_container');
  const [brandingModalOpen, setBrandingModalOpen] = useState<boolean>(false);
  const [dealBranding, setDealBranding] = useState<DealBrandingAndIdentity>(() =>
    loadDealBrandingAndIdentity(branch.branchId, {
      clientName: branch.strategy.clientName,
      principalAdvisorName,
    })
  );

  useEffect(() => {
    setDealBranding(
      loadDealBrandingAndIdentity(branch.branchId, {
        clientName: branch.strategy.clientName,
        principalAdvisorName,
      })
    );
  }, [branch.branchId, branch.strategy.clientName, principalAdvisorName]);

  const handleSaveDealBranding = (next: DealBrandingAndIdentity) => {
    setDealBranding(next);
    saveDealBrandingAndIdentity(branch.branchId, next);
  };

  const initialSiliconProfile = useMemo(
    () =>
      detectSiliconScaleUpProfile({
        intakeLedger: branch.intakeLedger,
        gpusPerRack: branch.intakeLedger?.gpusPerRack || 80,
        kwPerRack: branch.intakeLedger?.kwPerRack || 265,
      }),
    [branch.intakeLedger]
  );

  const [topologyConfig, setTopologyConfig] = useState<ClusterTopologyConfig>(() =>
    loadClusterTopologyConfig(branch.branchId, initialSiliconProfile)
  );

  useEffect(() => {
    setTopologyConfig(loadClusterTopologyConfig(branch.branchId, initialSiliconProfile));
  }, [branch.branchId]);

  const liveTopologyPlan = useMemo(
    () =>
      evaluateClusterTopologyPlan({
        strategyPhysics: branch.strategyPhysics,
        computeDesign: branch.computeStorageDesign,
        networkDesign: branch.networkFabricDesign,
        intakeLedger: branch.intakeLedger,
        physicalFacility: branch.physicalFacility,
        playbook,
        topologyConfig,
      }),
    [
      branch.strategyPhysics,
      branch.computeStorageDesign,
      branch.networkFabricDesign,
      branch.intakeLedger,
      branch.physicalFacility,
      playbook,
      topologyConfig,
    ]
  );

  const handleUpdateTopologyConfig = (
    patch: Partial<ClusterTopologyConfig>,
    _changeReason?: string
  ) => {
    setTopologyConfig((prev) => {
      const next: ClusterTopologyConfig = { ...prev, ...patch };
      saveClusterTopologyConfig(branch.branchId, next);
      return next;
    });
    // Trigger downstream network/RAG waterfall sync on topology mode or building-block edits
    if (patch.mode !== undefined || patch.racksPerUnit !== undefined || patch.locked !== undefined) {
      onUpdateNetworkFabric({});
    }
  };

  const [mdcDeepConfig, setMdcDeepConfig] = useState<MdcDeepEngineeringConfig>(() =>
    loadMdcDeepConfig(branch.branchId)
  );

  useEffect(() => {
    setMdcDeepConfig(loadMdcDeepConfig(branch.branchId));
  }, [branch.branchId]);

  const handleUpdateMdcDeepConfig = (patch: Partial<MdcDeepEngineeringConfig>) => {
    setMdcDeepConfig((prev) => {
      const next = { ...prev, ...patch };
      saveMdcDeepConfig(branch.branchId, next);
      return next;
    });
  };

  const liveMdcDeepResult = useMemo(
    () =>
      evaluateMdcDeepEngineering({
        strategyPhysics: branch.strategyPhysics,
        computeDesign: branch.computeStorageDesign,
        networkDesign: branch.networkFabricDesign,
        intakeLedger: branch.intakeLedger,
        physicalFacility: branch.physicalFacility,
        siteMdcInput: branch.siteMdcDesign,
        playbook,
        topologyPlan: liveTopologyPlan,
        config: mdcDeepConfig,
      }),
    [
      branch.strategyPhysics,
      branch.computeStorageDesign,
      branch.networkFabricDesign,
      branch.intakeLedger,
      branch.physicalFacility,
      branch.siteMdcDesign,
      playbook,
      liveTopologyPlan,
      mdcDeepConfig,
    ]
  );

  useEffect(() => {
    setStorageDeepConfig(loadStorageDeepConfig(branch.branchId));
  }, [branch.branchId]);

  const handleUpdateStorageDeepConfig = (patch: Partial<StorageDeepEngineeringConfig>) => {
    setStorageDeepConfig((prev) => {
      const next = { ...prev, ...patch };
      saveStorageDeepConfig(branch.branchId, next);
      return next;
    });
  };

  const liveStorageDeepResult = useMemo(
    () =>
      evaluateStorageDeepEngineering({
        strategyPhysics: branch.strategyPhysics,
        computeDesign: branch.computeStorageDesign,
        intakeLedger: branch.intakeLedger,
        topologyPlan: liveTopologyPlan,
        config: storageDeepConfig,
      }),
    [branch.strategyPhysics, branch.computeStorageDesign, branch.intakeLedger, liveTopologyPlan, storageDeepConfig]
  );

  const currentBigPillar: BigDomainPillarId =
    activePillarOverride !== 'none'
      ? activePillarOverride
      : activeStageId === 'stage_1_reqs' || activeStageId === 'stage_2_wave_a'
        ? 'vision_strategy'
        : activeStageId === 'stage_3_wave_b1' || activeStageId === 'stage_4_wave_b2' || activeStageId === 'stage_5_wave_c'
          ? 'infrastructure'
          : activeStageId === 'stage_6_wave_d'
            ? 'finance'
            : 'workbench_dossier';

  const currentInfraSubPillar: InfraSubPillarId =
    activeStageId === 'stage_3_wave_b1'
      ? infraB1SubTab
      : activeStageId === 'stage_4_wave_b2'
        ? 'network'
        : 'mdc';

  const selectBigPillar = (pillar: BigDomainPillarId) => {
    if (pillar === 'vision_strategy') {
      setActivePillarOverride('none');
      onNavigateView(activeStageId === 'stage_2_wave_a' ? 'stage_2_wave_a' : 'stage_1_reqs', null);
    } else if (pillar === 'infrastructure') {
      setActivePillarOverride('none');
      if (activeStageId !== 'stage_3_wave_b1' && activeStageId !== 'stage_4_wave_b2' && activeStageId !== 'stage_5_wave_c') {
        onNavigateView('stage_3_wave_b1', null);
      }
    } else if (pillar === 'finance') {
      setActivePillarOverride('none');
      onNavigateView('stage_6_wave_d', null);
    } else if (pillar === 'workbench_dossier') {
      setActivePillarOverride('none');
      onNavigateView('stage_7_dossier', null);
    } else {
      setActivePillarOverride(pillar);
    }
  };

  const selectInfraSubPillar = (sub: InfraSubPillarId) => {
    setActivePillarOverride('none');
    if (sub === 'compute') {
      setInfraB1SubTab('compute');
      onNavigateView('stage_3_wave_b1', null);
    } else if (sub === 'storage') {
      setInfraB1SubTab('storage');
      onNavigateView('stage_3_wave_b1', null);
    } else if (sub === 'network') {
      onNavigateView('stage_4_wave_b2', null);
    } else {
      onNavigateView('stage_5_wave_c', null);
    }
  };

  useEffect(() => {
    if (!activeViewRequest) return;
    const vk = activeViewRequest.viewKey;
    const cIdx = activeViewRequest.containerIndex;
    setWaveCViewDropdownOpen(false);

    if (vk === 'storage_deep') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setInfraB1SubTab('storage');
    } else if (vk === 'compute_racks') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setInfraB1SubTab('compute');
    } else if (vk === 'mdc_acoustic') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setWaveCStudioTab('container_spec');
    } else if (vk === 'optimization_hub') {
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setActivePillarOverride('optimization');
    } else if (vk === 'software_pillar') {
      setPhysical3dModalOpen(false);
      setActivePillarOverride('software');
    } else if (vk === 'use_cases_pillar') {
      setPhysical3dModalOpen(false);
      setActivePillarOverride('use_cases');
    } else if (vk === 'benchmarks_pillar') {
      setPhysical3dModalOpen(false);
      setActivePillarOverride('benchmarks');
    } else if (vk === 'services_pillar') {
      setPhysical3dModalOpen(false);
      setActivePillarOverride('services');
    } else if (vk === 'electrical_sld') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setWaveCStudioTab('electrical_sld');
    } else if (vk === 'container_underfloor') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setWaveCStudioTab('container_spec');
      handleUpdateMdcDeepConfig({ underFloorCutaway: true, inspectionScope: 'single_container' });
    } else if (vk === 'thermal_water_loop') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setWaveCStudioTab('thermal_water_pue');
    } else if (vk === 'fire_vesda_ibms') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setWaveCStudioTab('fire_vesda_ibms');
    } else if (vk === 'pue_ashrae_calc') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(false);
      setWaveCStudioTab('site_ashrae');
    } else if (vk === 'mdc_land_plan') {
      setPhysical3dModalOpen(false);
      setNetworkTwinModalOpen(false);
      setFacility2dSubView('mdc_land');
      setWaveCStudioTab('facility_layout');
    } else if (vk === 'hall_2d') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setNetworkTwinModalOpen(false);
      setFacility2dSubView('rack_floor');
      setWaveCStudioTab('facility_layout');
    } else if (
      vk === 'hall_3d_single_container' ||
      vk === 'hall_3d_underfloor' ||
      vk === 'hall_3d_electrical_yard' ||
      vk === 'hall_3d_water_yard' ||
      vk === 'hall_3d_dlc_hall' ||
      vk === 'hall_3d_ac_hall' ||
      vk === 'hall_3d_campus' ||
      vk === 'hall_3d_zoom_in' ||
      vk === 'hall_3d_zoom_out'
    ) {
      setNetworkTwinModalOpen(false);
      setFacilityModalOpen(false);
      setPhysical3dModalOpen(true);
      setPhysical3dCameraCmd({ action: vk, containerIndex: cIdx, nonce: activeViewRequest.nonce });
    } else if (vk === 'network_3d') {
      setPhysical3dModalOpen(false);
      setFacilityModalOpen(false);
      setNetworkTwinModalOpen(true);
    } else if (vk === 'network_2d' || vk === 'network_pod_cell_qa') {
      setActivePillarOverride('none');
      setPhysical3dModalOpen(false);
      setNetworkTwinModalOpen(false);
    } else if (vk === 'specialist_math') {
      setPhysical3dModalOpen(false);
      setNetworkTwinModalOpen(false);
      setDeepDiveTab('contract_calc');
    }
  }, [activeViewRequest]);

  useEffect(() => {
    if (!onActiveViewportChanged) return;
    const waveCLabelMap: Record<typeof waveCStudioTab, string> = {
      facility_layout: facility2dSubView === 'mdc_land' ? 'MDC Campus Land Optimizer (DWG-01B)' : '2D Hall & Container Blueprint (DWG-01A)',
      container_spec: 'Container Structure & Under-False-Floor Cutaway (DWG-06)',
      electrical_sld: `Electrical SLD, Switchgear, UPS & Diesel Stock (DWG-05 · ${liveMdcDeepResult.electrical.upsCountTotal}×${liveMdcDeepResult.electrical.upsUnitRatingKva}kVA UPS)`,
      thermal_water_pue: `Water Loop, Pumps, Buffer/Makeup Tanks & Closed-Loop PUE ${liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue} (DWG-07)`,
      fire_vesda_ibms: `VESDA-E Fire, Novec 1230 & IBMS/EPMS Security (DWG-08 · ${liveMdcDeepResult.fireAndIbms.ibmsTotalIoPoints} I/O)`,
      site_ashrae: `Site Geography, ASHRAE Climate & Bottom-Up PUE (${liveMdcDeepResult.siteDisplayName})`,
    };
    const summary = physical3dModalOpen
      ? `Full-Screen 3D Physical Hall/MDC Walkthrough (Focus: ${physical3dCameraCmd?.action || physical3dFocusPreset})`
      : networkTwinModalOpen
        ? `Full-Screen 3D Logical Network Twin (${liveTopologyPlan.effectiveModeLabel})`
        : facilityModalOpen
          ? 'Full-Screen 2D Hall Blueprint & MDC Land Planner'
          : inspectingAgentId
            ? `Specialist Deep-Dive (${inspectingAgentId} · Tab: ${deepDiveTab})`
            : activeStageId === 'stage_5_wave_c'
              ? `Wave C MDC & Facility Studio → ${waveCLabelMap[waveCStudioTab]}`
              : activeStageId === 'stage_4_wave_b2'
                ? `Wave B2 Network Studio → ${liveTopologyPlan.effectiveModeLabel} (${liveTopologyPlan.totalEwSwitches} EW Switches)`
                : activePillarOverride !== 'none'
                ? `Domain Pillar → ${activePillarOverride.replace(/_/g, ' ').toUpperCase()}`
                : activeStageId === 'stage_3_wave_b1'
                  ? infraB1SubTab === 'storage'
                    ? `Infrastructure → Deep Storage (${liveStorageDeepResult.profile.shortLabel} · ${liveStorageDeepResult.totalUsablePb} PB · ${liveStorageDeepResult.deliveredHotWriteGbPerSec} GB/s W)`
                    : 'Infrastructure → Compute Racks & 42U Elevation (WBS-2.1)'
                  : activeStageId === 'stage_2_wave_a'
                    ? 'Wave A Strategy & Workload Physics Studio'
                    : activeStageId === 'stage_6_wave_d'
                      ? 'Wave D Commercials & Cashflow Studio'
                      : activeStageId === 'stage_7_dossier'
                        ? 'Chief of Staff Living Proposal Dossier'
                        : 'Stage 1 Brief & 6-Block Intake Checklist';
    onActiveViewportChanged(summary);
  }, [
    activeStageId,
    deepDiveTab,
    facilityModalOpen,
    inspectingAgentId,
    liveTopologyPlan.effectiveModeLabel,
    networkTwinModalOpen,
    onActiveViewportChanged,
    physical3dFocusPreset,
    facility2dSubView,
    liveMdcDeepResult.electrical.upsCountTotal,
    liveMdcDeepResult.electrical.upsUnitRatingKva,
    liveMdcDeepResult.fireAndIbms.ibmsTotalIoPoints,
    liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue,
    liveMdcDeepResult.siteDisplayName,
    physical3dCameraCmd,
    activePillarOverride,
    infraB1SubTab,
    liveStorageDeepResult.deliveredHotWriteGbPerSec,
    liveStorageDeepResult.profile.shortLabel,
    liveStorageDeepResult.totalUsablePb,
    physical3dModalOpen,
    waveCStudioTab,
  ]);
  const [showReqsDrawer, setShowReqsDrawer] = useState<boolean>(false);

  const [storyMenuOpen, setStoryMenuOpen] = useState<boolean>(false);
  const storyBtnRef = useRef<HTMLButtonElement>(null);
  const [storyFromAnchor, setStoryFromAnchor] = useState<StorylineAnchorId>('stage_1_reqs');
  const [storyToAnchor, setStoryToAnchor] = useState<StorylineAnchorId>('stage_7_dossier');
  const [activeStoryPlan, setActiveStoryPlan] = useState<PursuitStorylinePlan | null>(null);
  const [activeStoryBeatIdx, setActiveStoryBeatIdx] = useState<number>(0);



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

  const isDiscoveryOrClarify =
    branch.stageStatus === 'discovery' || branch.stageStatus === 'clarifying';

  const isAgentPublished = (id: SpecialistAgentId): boolean => {
    const st = branch.agents[id].status;
    return (st === 'published' || st === 'finalized') && branch.agents[id].output !== null;
  };

  const getWaveProgress = (waveId: AgentWaveId) => {
    const specs = AGENT_DAG_SPECS.filter((s) => s.wave === waveId);
    const done = specs.filter((s) => isAgentPublished(s.agentId)).length;
    const stale = specs.filter((s) => {
      const st = branch.agents[s.agentId].status;
      return st === 'out_of_sync' || st === 'rework_requested' || st === 'conflict';
    }).length;
    const prereqsMet = specs.every((sp) =>
      sp.dependsOn.every((dep) => isAgentPublished(dep))
    );
    return { specs, total: specs.length, done, stale, allDone: done === specs.length, prereqsMet };
  };

  const staleOrConflictTotal = useMemo(
    () =>
      AGENT_DAG_SPECS.filter((s) => {
        const st = branch.agents[s.agentId].status;
        return st === 'out_of_sync' || st === 'rework_requested' || st === 'conflict';
      }).length,
    [branch.agents]
  );

  const activeStageIndex = STAGE_CATALOG.findIndex((s) => s.id === activeStageId);
  const liveSiteSummary = useMemo(
    () =>
      evaluateSiteThermalAndPue({
        locationCity: branch.intakeLedger?.locationCity,
        intakeLedger: branch.intakeLedger,
        strategyPhysics: branch.strategyPhysics,
        computeDesign: branch.computeStorageDesign,
        networkDesign: branch.networkFabricDesign,
        siteMdcInput: branch.siteMdcDesign ?? createDefaultSiteMdcInput(),
        physicalFacility: branch.physicalFacility,
        playbook,
      }),
    [branch, playbook]
  );

  const activeStageEntry = STAGE_CATALOG[activeStageIndex] ?? STAGE_CATALOG[0];
  const prevStageEntry = activeStageIndex > 0 ? STAGE_CATALOG[activeStageIndex - 1] : null;
  const nextStageEntry =
    activeStageIndex < STAGE_CATALOG.length - 1 ? STAGE_CATALOG[activeStageIndex + 1] : null;

  const inspectingSpec = useMemo(
    () => (inspectingAgentId ? getAgentSpec(inspectingAgentId) : null),
    [inspectingAgentId]
  );
  const inspectingRuntime = inspectingAgentId ? branch.agents[inspectingAgentId] : null;

  const activeDiff = useMemo(() => {
    if (checkpoints.length < 2) return null;
    const left = checkpoints[Math.min(checkpoints.length - 1, Math.max(0, diffLeftIdx))];
    const right = checkpoints[Math.min(checkpoints.length - 1, Math.max(0, diffRightIdx))];
    return diffPursuitCheckpoints(left, right);
  }, [checkpoints, diffLeftIdx, diffRightIdx]);

  function getPrimaryFooterAction(): { label: string; run: () => void } {
    if (activeStageEntry.id === 'stage_1_reqs') {
      if (isDiscoveryOrClarify) {
        return {
          label: 'Freeze Reqs & Advance to Wave A →',
          run: () => {
            onFreezeRequirements(true);
            onNavigateView('stage_2_wave_a', null);
          },
        };
      }
      return {
        label: 'Next: Wave A · Strategy →',
        run: () => {
          setInspectingAgentId(null);
          setActiveStageId('stage_2_wave_a');
        },
      };
    }

    if (activeStageEntry.waveId) {
      const wp = getWaveProgress(activeStageEntry.waveId);
      if (isDiscoveryOrClarify) {
        return {
          label: 'Freeze Reqs & Run Wave A →',
          run: () => {
            onFreezeRequirements(true);
            onStepNextWave();
          },
        };
      }
      if (!wp.prereqsMet) {
        const firstUnmetStage = STAGE_CATALOG.find(
          (s) => s.waveId && !getWaveProgress(s.waveId).allDone
        );
        return {
          label: `Go Run Prerequisite (${firstUnmetStage?.shortLabel || 'Upstream Wave'}) →`,
          run: () => {
            setInspectingAgentId(null);
            if (firstUnmetStage) setActiveStageId(firstUnmetStage.id);
          },
        };
      }
      if (!wp.allDone || wp.stale > 0) {
        return {
          label: nextStageEntry
            ? `▶ Run ${activeStageEntry.shortLabel} & Advance →`
            : `▶ Run ${activeStageEntry.shortLabel}`,
          run: () => {
            onStepNextWave();
            setInspectingAgentId(null);
            if (nextStageEntry) {
              setActiveStageId(nextStageEntry.id);
            }
          },
        };
      }
      return {
        label: nextStageEntry ? `Next: ${nextStageEntry.shortLabel} →` : 'Open Sync & Dossier →',
        run: () => {
          setInspectingAgentId(null);
          if (nextStageEntry) setActiveStageId(nextStageEntry.id);
        },
      };
    }

    if (staleOrConflictTotal > 0) {
      return {
        label: `⚡ Re-Sync ${staleOrConflictTotal} Impacted Track(s)`,
        run: onRunAllWaves,
      };
    }
    if (branch.stageStatus !== 'proposal_finalized') {
      return {
        label: '✓ CoS Compile & Finalize Proposal',
        run: onCompileCoSProposal,
      };
    }
    return {
      label: '⬇ Download Final Proposal (.md)',
      run: onDownloadProposalMd,
    };
  }

  const primaryFooter = getPrimaryFooterAction();

  function buildStageNarrationText(): string {
    if (inspectingSpec && inspectingRuntime) {
      const out = inspectingRuntime.output;
      return `${inspectingSpec.roleLabel}, status ${inspectingRuntime.status.replace(/_/g, ' ')}. ${
        out
          ? `${out.macro.headline}. ${out.macro.primaryTradeOffPlaceholder}`
          : `Holding ${inspectingRuntime.memory.injectedRequirements.length} requirements in memory and waiting on ${inspectingSpec.dependsOn.length} upstream prerequisite tracks.`
      }`;
    }
    if (activeStageEntry.id === 'stage_1_reqs') {
      return `${branch.strategy.clientName} mandate: ${branch.strategy.pursuitArchetypeLabel} over ${branch.strategy.contractDurationLabel}. ${branch.requirements.length} itemized requirements captured.`;
    }
    if (activeStageEntry.waveId) {
      const wp = getWaveProgress(activeStageEntry.waveId);
      return `${activeStageEntry.fullTitle}. ${wp.done} of ${wp.total} specialist tracks published. ${activeStageEntry.subtitle}`;
    }
    return `Deal Design Document ${branch.designDocument.documentVersionTag}. Principal Architect status is ${branch.designDocument.principalCoherenceStatus.replace(/_/g, ' ')}.`;
  }

  function launchStorylinePlan(plan: PursuitStorylinePlan): void {
    setActiveStoryPlan(plan);
    setActiveStoryBeatIdx(0);
    setInspectingAgentId(null);
    if (plan.beats[0]) {
      setActiveStageId(plan.beats[0].stageId);
    }
    onVoiceNarrate(plan.combinedScript);
  }

  function stepStoryBeat(nextIdx: number): void {
    if (!activeStoryPlan) return;
    const bounded = Math.max(0, Math.min(activeStoryPlan.beats.length - 1, nextIdx));
    setActiveStoryBeatIdx(bounded);
    const beat = activeStoryPlan.beats[bounded];
    if (beat) {
      onNavigateView(beat.stageId, null);
      onVoiceNarrate(beat.spokenText);
    }
  }

  return (
    <section className="pursuit-workspace">
      {/* TWO-LEVEL EXECUTIVE PILLAR NAVIGATION (VISION & STRATEGY ON TOP -> BIG DOMAIN BLOCKS -> DRILL-DOWN!) */}
      <nav className="stage-navigator-bar" aria-label="Solution Domain Pillars" style={{ display: 'grid', gap: 5 }}>
        <div className="stage-tabs-scroll">
          {(
            [
              { id: 'vision_strategy', icon: '🧭', label: 'Vision & Strategy', badge: `${branch.requirements.length}` },
              { id: 'infrastructure', icon: '🏗', label: 'Infrastructure', badge: '4 Pillars' },
              { id: 'optimization', icon: '⚡', label: 'Optimization', badge: `${liveMdcDeepResult.inconsistencies.length + liveStorageDeepResult.inconsistencies.length}` },
              { id: 'software', icon: '💿', label: 'Software', badge: '3.2' },
              { id: 'use_cases', icon: '🎯', label: 'Use Cases', badge: 'MaaS' },
              { id: 'benchmarks', icon: '📊', label: 'Benchmarks', badge: '3.3' },
              { id: 'services', icon: '🛠', label: 'Services', badge: '3.4' },
              { id: 'finance', icon: '💰', label: 'Finance', badge: '4.1' },
              { id: 'workbench_dossier', icon: '📄', label: 'Workbench & Dossier', badge: 'CoS' },
            ] as Array<{ id: BigDomainPillarId; icon: string; label: string; badge: string }>
          ).map((pil) => {
            const isCur = currentBigPillar === pil.id;
            return (
              <button
                key={pil.id}
                type="button"
                className={'stage-nav-tab ' + (isCur ? 'is-current ' : '') + (pil.id === 'infrastructure' || pil.id === 'vision_strategy' ? 'badge-done' : '')}
                style={{ padding: '4px 10px', fontSize: 11.2 }}
                onClick={() => selectBigPillar(pil.id)}
              >
                <span>{pil.icon}</span>
                <span className="stage-nav-label">{pil.label}</span>
                <span className="stage-nav-count">{pil.badge}</span>
              </button>
            );
          })}
        </div>

        {currentBigPillar === 'vision_strategy' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', paddingTop: 2 }}>
            <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.7 }}>VISION &amp; STRATEGY ▸</span>
            <button
              type="button"
              className={'shell-btn ' + (activeStageId === 'stage_1_reqs' ? 'primary' : '')}
              style={{ padding: '2px 9px', fontSize: 10.5 }}
              onClick={() => onNavigateView('stage_1_reqs', null)}
            >
              1. Brief &amp; 6-Block Intake
            </button>
            <button
              type="button"
              className={'shell-btn ' + (activeStageId === 'stage_2_wave_a' ? 'primary' : '')}
              style={{ padding: '2px 9px', fontSize: 10.5 }}
              onClick={() => onNavigateView('stage_2_wave_a', null)}
            >
              2. Mandate, Workload &amp; Opt-In Specialists
            </button>
          </div>
        )}

        {currentBigPillar === 'infrastructure' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', paddingTop: 2 }}>
            <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.7 }}>INFRASTRUCTURE ▸</span>
            {(
              [
                { id: 'compute', lbl: '🖥 Compute (WBS-2.1 · Arjun)' },
                { id: 'storage', lbl: `💾 Storage (WBS-2.2 · Meera · ${liveStorageDeepResult.profile.shortLabel})` },
                { id: 'network', lbl: `🌐 Network (WBS-2.3 · Vikram · ${liveTopologyPlan.totalEwSwitches} Sw)` },
                { id: 'mdc', lbl: `🏢 MDC / DC (WBS-3.1 · Siddharth · PUE ${liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue})` },
              ] as Array<{ id: InfraSubPillarId; lbl: string }>
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                className={'shell-btn ' + (currentInfraSubPillar === sub.id ? 'primary' : '')}
                style={{ padding: '2px 9px', fontSize: 10.5 }}
                onClick={() => selectInfraSubPillar(sub.id)}
              >
                {sub.lbl}
              </button>
            ))}
          </div>
        )}
      </nav>

      <ViewportPopover
        isOpen={storyMenuOpen}
        onClose={() => setStoryMenuOpen(false)}
        triggerRef={storyBtnRef}
        preferredAlign="right"
        width={340}
      >
        <div className="mono-tag" style={{ padding: '4px 6px', opacity: 0.78 }}>
          VOICE FLOW SUMMARIZER (FROM ANY POINT → TO ANY POINT)
        </div>
        <div style={{ display: 'grid', gap: 7, padding: '4px 4px' }}>
          <label style={{ display: 'grid', gap: 3, fontSize: 11.5 }}>
            <strong>From Stage</strong>
            <select
              className="shell-input"
              style={{ fontSize: 11.5, padding: '5px 7px' }}
              value={storyFromAnchor}
              onChange={(e) => setStoryFromAnchor(e.target.value as StorylineAnchorId)}
            >
              {listStorylineAnchors().map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'grid', gap: 3, fontSize: 11.5 }}>
            <strong>To Stage</strong>
            <select
              className="shell-input"
              style={{ fontSize: 11.5, padding: '5px 7px' }}
              value={storyToAnchor}
              onChange={(e) => setStoryToAnchor(e.target.value as StorylineAnchorId)}
            >
              {listStorylineAnchors().map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="shell-btn accent"
            onClick={() => {
              const plan = buildStageRangeStoryline(branch, storyFromAnchor, storyToAnchor);
              setStoryMenuOpen(false);
              launchStorylinePlan(plan);
            }}
          >
            🔊 Narrate Selected Range →
          </button>

          {checkpoints.length >= 2 && (
            <button
              type="button"
              className="shell-btn"
              onClick={() => {
                const earlier = checkpoints[checkpoints.length - 1];
                const later = checkpoints[0];
                const plan = buildCheckpointRangeStoryline(earlier, later);
                setStoryMenuOpen(false);
                launchStorylinePlan(plan);
              }}
            >
              🔊 Narrate Checkpoint Delta ({checkpoints[checkpoints.length - 1].pursuitVersionTag} → {checkpoints[0].pursuitVersionTag})
            </button>
          )}
        </div>
      </ViewportPopover>

      <ViewportPopover
        isOpen={changeMenuOpen}
        onClose={() => setChangeMenuOpen(false)}
        triggerRef={changeBtnRef}
        preferredAlign="right"
        width={365}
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
            STAGE CUSTOM CHANGE:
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
              <span>Flag Upward Requirement Deviation</span>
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

      <div className="pursuit-scroll-pane" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      {/* COMPACT EXPAND / COLLAPSE CONTROL BAR FOR RIGHT-SIDE WAVE REAL ESTATE */}
      {headerCollapsed ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '5px 10px',
            marginBottom: 8,
            borderRadius: 9,
            background: '#FFFFFF',
            border: '1px solid var(--anvaya-border)',
            fontSize: 11.2,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.2 }}>
              {inspectingSpec ? `${inspectingSpec.wbsCode} · ${inspectingSpec.roleLabel}` : activeStageEntry.fullTitle}
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
              {systemRag.label} · {dealBranding.principalAdvisorNameOverride} / CoS: {dealBranding.cosAgentNameOverride}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              onClick={() => setBrandingModalOpen(true)}
            >
              🏷 Logos &amp; Identity
            </button>
            <button
              type="button"
              className="shell-btn primary"
              style={{ padding: '2px 9px', fontSize: 10.4 }}
              onClick={() => setHeaderCollapsed(false)}
            >
              ▾ Show Controls &amp; Sync
            </button>
          </div>
        </div>
      ) : (
      <>
      {/* SYSTEM RAG SYNC BAR + SITE ASHRAE CHIP + PLAYBOOKS + BRANDING */}
      <div className="system-governance-strip">
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={'rag-sync-pill rag-' + systemRag.level}
            onClick={() => setRagPopoverOpen((o) => !o)}
            title="System-level sync status across Waves A–D, PUE reconciliation & Playbooks"
          >
            <span className="rag-dot" />
            <strong>{systemRag.label}</strong>
          </button>

          {ragPopoverOpen && (
            <div className="rag-popover-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 12.6 }}>System Sync &amp; Change Queue</strong>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '2px 7px', fontSize: 10 }}
                  onClick={() => setRagPopoverOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div style={{ display: 'grid', gap: 4, fontSize: 11.4 }}>
                {systemRag.reasons.map((r, i) => (
                  <div key={i}>• {r}</div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', paddingTop: 6, borderTop: '1px dashed var(--anvaya-border)' }}>
                <span className="mono-tag" style={{ fontSize: 10, fontWeight: 700 }}>Cascade Mode:</span>
                <button
                  type="button"
                  className={'shell-btn ' + ((branch.syncMode ?? 'manual_queue') === 'manual_queue' ? 'primary' : '')}
                  style={{ padding: '2px 8px', fontSize: 10.2 }}
                  onClick={() => onChangeSyncMode('manual_queue')}
                >
                  Manual Queue
                </button>
                <button
                  type="button"
                  className={'shell-btn ' + (branch.syncMode === 'auto_cascade' ? 'primary' : '')}
                  style={{ padding: '2px 8px', fontSize: 10.2 }}
                  onClick={() => onChangeSyncMode('auto_cascade')}
                >
                  Auto-Cascade
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {systemRag.level !== 'green' && (
                  <button
                    type="button"
                    className="shell-btn accent"
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => {
                      onRecalculateAllQueuedWaves();
                      setRagPopoverOpen(false);
                    }}
                  >
                    ⚡ Recalculate All Waves Now
                  </button>
                )}
                {systemRag.needsPueDecision && (
                  <button
                    type="button"
                    className="shell-btn primary"
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => {
                      setRagPopoverOpen(false);
                      setSiteModalOpen(true);
                    }}
                  >
                    Review Site PUE Choice →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {systemRag.level === 'red' && (
          <button
            type="button"
            className="shell-btn accent"
            style={{ padding: '3px 9px', fontSize: 10.8 }}
            onClick={onRecalculateAllQueuedWaves}
          >
            ⚡ Recalculate All Waves
          </button>
        )}

        <button
          type="button"
          className="shell-btn"
          style={{
            padding: '3px 9px',
            fontSize: 10.8,
            borderColor: liveSiteSummary.pueDriftExceedsThreshold ? '#F59E0B' : 'var(--anvaya-border)',
          }}
          onClick={() => setSiteModalOpen(true)}
          title="Open Site Geography, ASHRAE 12-Month Climate Charts & Bottom-Up PUE Reconciliation"
        >
          📍 {liveSiteSummary.siteProfile.displayName.split(',')[0]} · ASHRAE {liveSiteSummary.effectiveDesignDryBulbC}°C · Eng. PUE {liveSiteSummary.engineeredAnnualPue}
        </button>



        <button
          type="button"
          className="shell-btn"
          style={{ padding: '3px 9px', fontSize: 10.8 }}
          onClick={onOpenPlaybooksModal}
          title="View & edit Engineering Playbook rules (DAC/AEC reach, AC/DLC thermal separation, PUE governance)"
        >
          📘 Playbooks ({playbook.rules.filter((r) => r.enabled).length})
        </button>

        <button
          type="button"
          className="shell-btn"
          style={{ padding: '3px 9px', fontSize: 10.8 }}
          onClick={onOpenTeamRosterModal}
          title="Configure Specialist Team Names, 4-Part Voice Fingerprints & Sarvam Bulbul v3 Hybrid Voices"
        >
          👥 Team Roster
        </button>

        <button
          type="button"
          className="shell-btn"
          style={{ padding: '3px 9px', fontSize: 10.8 }}
          onClick={() => setBrandingModalOpen(true)}
          title="Upload Our Logo & Per-Deal Client Logo, Title Block Metadata & Editable Principal / CoS Names"
        >
          🏷 {dealBranding.clientLogoDataUrl ? 'Logos ✓' : 'Logos & Identity'}
        </button>

        <button
          type="button"
          className="shell-btn"
          style={{ padding: '3px 8px', fontSize: 10.4, marginLeft: 'auto' }}
          title="Collapse top governance & stage action bars to maximize workspace height"
          onClick={() => setHeaderCollapsed(true)}
        >
          ▴ Hide Header
        </button>
      </div>

      <div className="stage-context-header">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5 }}>
            {inspectingSpec
              ? `${inspectingSpec.wbsCode} · ${inspectingSpec.roleLabel}`
              : activeStageEntry.fullTitle}
          </div>
          <div style={{ fontSize: 11.8, opacity: 0.78, marginTop: 1 }}>
            {inspectingSpec ? inspectingSpec.responsibilitySummary : activeStageEntry.subtitle}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: '1 1 auto', minWidth: 0, maxWidth: '100%' }}>
          {branches.length > 1 &&
            branches.map((b) => (
              <button
                key={b.branchId}
                type="button"
                className={'shell-btn ' + (b.branchId === branch.branchId ? 'accent' : '')}
                style={{ padding: '4px 8px', fontSize: 10.8 }}
                onClick={() => onSwitchBranch(b.branchId)}
              >
                {b.branchLabel}
              </button>
            ))}

          <button
            type="button"
            className={'shell-btn ' + (agentSpeaking ? 'accent' : 'primary')}
            style={{ padding: '4px 10px', fontSize: 11 }}
            title="Play a coherent voice catch-up from Start to Current Stage (click again to stop)"
            onClick={() => {
              if (agentSpeaking) {
                onVoiceNarrate('');
                return;
              }
              const plan = buildStageRangeStoryline(branch, 'stage_1_reqs', activeStageId);
              launchStorylinePlan(plan);
            }}
          >
            {agentSpeaking ? '⏹ Stop Voice' : '▶ Catch-Up'}
          </button>

          <button
            ref={storyBtnRef}
            type="button"
            className="shell-btn"
            style={{ padding: '4px 9px', fontSize: 11 }}
            title="Summarize pursuit flow by voice from any stage or checkpoint to any point"
            onClick={() => setStoryMenuOpen((o) => !o)}
          >
            From → To ▾
          </button>

          <button
            ref={changeBtnRef}
            type="button"
            className="shell-btn"
            style={{ padding: '4px 9px', fontSize: 11 }}
            onClick={() => setChangeMenuOpen((o) => !o)}
          >
            Mid-Pursuit Change ▾
          </button>

          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 9px', fontSize: 11 }}
            title="Execute all unblocked waves A through D automatically"
            onClick={() => {
              onRunAllWaves();
              setInspectingAgentId(null);
            }}
          >
            ⚡ Run All Waves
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
      </>
      )}

        {activeStoryPlan && (
          <div className="storyline-strip-banner">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="mono-tag" style={{ color: 'var(--anvaya-accent)', fontWeight: 700 }}>
                  STORYLINE CATCH-UP ({activeStoryPlan.fromLabel} → {activeStoryPlan.toLabel})
                </span>
                <span className="mono-tag" style={{ fontSize: 10 }}>
                  Beat {activeStoryBeatIdx + 1} / {activeStoryPlan.beats.length}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  disabled={activeStoryBeatIdx <= 0}
                  onClick={() => stepStoryBeat(activeStoryBeatIdx - 1)}
                >
                  ‹ Prev Beat
                </button>
                <button
                  type="button"
                  className="shell-btn primary"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  disabled={activeStoryBeatIdx >= activeStoryPlan.beats.length - 1}
                  onClick={() => stepStoryBeat(activeStoryBeatIdx + 1)}
                >
                  Next Beat ›
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => setActiveStoryPlan(null)}
                >
                  ✕
                </button>
              </div>
            </div>
            <div style={{ fontSize: 12.2, lineHeight: 1.45, marginTop: 4 }}>
              <strong>{activeStoryPlan.beats[activeStoryBeatIdx]?.title}:</strong>{' '}
              {activeStoryPlan.beats[activeStoryBeatIdx]?.spokenText}
            </div>
          </div>
        )}
        {branch.stagedImpactReport && (
          <div
            className="card-calm"
            style={{
              marginBottom: 12,
              border: '1.5px solid var(--anvaya-accent)',
              background: 'rgba(216, 82, 43, 0.05)',
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <span className="mono-tag" style={{ color: 'var(--anvaya-accent)', fontWeight: 700 }}>
                  PRINCIPAL ARCHITECT · BLAST-RADIUS PREVIEW (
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

        {activePillarOverride !== 'none' ? (
        <div style={{ display: 'grid', gap: 10 }}>
          {activePillarOverride === 'optimization' ? (
            <div className="visual-panel-card" style={{ gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 15 }}>⚡ Cross-Infrastructure Optimization Hub</strong>
                  <div style={{ fontSize: 11.4, opacity: 0.8 }}>
                    Live trade-offs across MDC PUE Reinvestment, Network Clos vs. Dragonfly+, Acoustic Shield Compliance &amp; Storage Checkpoint Efficiency.
                  </div>
                </div>
                <button type="button" className="shell-btn primary" style={{ padding: '4px 10px', fontSize: 10.6 }} onClick={() => selectBigPillar('infrastructure')}>
                  ← Back to Infrastructure
                </button>
              </div>

              <div className="studio-kpi-strip">
                <div className="studio-kpi-box">
                  <span className="mono-tag">CLOSED-LOOP PUE REINVEST</span>
                  <strong>{liveMdcDeepResult.pueFeedback.assumedContractualPue} → {liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue}</strong>
                  <span className="mono-tag" style={{ fontSize: 9.5 }}>
                    {liveMdcDeepResult.pueFeedback.savedItPowerKw >= 0 ? `+${liveMdcDeepResult.pueFeedback.savedItPowerKw} kW IT (+${liveMdcDeepResult.pueFeedback.potentialExtraGpus} GPUs)` : `${liveMdcDeepResult.pueFeedback.savedItPowerKw} kW IT`}
                  </span>
                </div>
                <div className="studio-kpi-box">
                  <span className="mono-tag">TOPOLOGY MODE</span>
                  <strong>{liveTopologyPlan.totalEwSwitches} EW Sw</strong>
                  <span className="mono-tag" style={{ fontSize: 9.5 }}>{liveTopologyPlan.effectiveModeLabel}</span>
                </div>
                <div className="studio-kpi-box">
                  <span className="mono-tag">ACOUSTIC SHIELD @ 10M</span>
                  <strong style={{ color: liveMdcDeepResult.acoustic.compliant ? '#15803D' : '#DC2626' }}>
                    {liveMdcDeepResult.acoustic.boundaryDbaAt10m} dBA
                  </strong>
                  <span className="mono-tag" style={{ fontSize: 9.5 }}>
                    Limit {liveMdcDeepResult.acoustic.boundaryLimitDba} dBA · +{liveMdcDeepResult.acoustic.acousticPuePenalty} PUE
                  </span>
                </div>
                <div className="studio-kpi-box">
                  <span className="mono-tag">STORAGE CKPT OVERHEAD</span>
                  <strong>{liveStorageDeepResult.checkpointOverheadPct}% Stall</strong>
                  <span className="mono-tag" style={{ fontSize: 9.5 }}>
                    {liveStorageDeepResult.actualCheckpointWriteSec}s write · {liveStorageDeepResult.profile.shortLabel}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="shell-btn primary" style={{ fontSize: 10.8 }} onClick={() => onApplyPueChoice('adopt_engineered')}>
                  ⚡ Adopt Engineered PUE ({liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue})
                </button>
                <button type="button" className="shell-btn" style={{ fontSize: 10.8 }} onClick={() => { setActivePillarOverride('none'); onNavigateView('stage_4_wave_b2', null); }}>
                  🌐 Open Clos vs. Dragonfly+ Q&amp;A
                </button>
                <button type="button" className="shell-btn" style={{ fontSize: 10.8 }} onClick={() => { setActivePillarOverride('none'); setWaveCStudioTab('container_spec'); onNavigateView('stage_5_wave_c', null); }}>
                  🔇 Tune Acoustic Shield &amp; Container
                </button>
                <button type="button" className="shell-btn" style={{ fontSize: 10.8 }} onClick={() => selectInfraSubPillar('storage')}>
                  💾 Tune Parallel Storage &amp; Checkpoints
                </button>
              </div>
            </div>
          ) : (
            <div className="visual-panel-card" style={{ gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15 }}>
                  {activePillarOverride === 'software'
                    ? '💿 Software & Cloud Platform Stack (WBS-3.2 · Devika)'
                    : activePillarOverride === 'use_cases'
                      ? '🎯 Use Cases, MaaS & GPUaaS Sizing Studio'
                      : activePillarOverride === 'benchmarks'
                        ? '📊 Performance, Benchmarking & FAT/SAT Studio (WBS-3.3 · Kabir)'
                        : '🛠 Implementation, Commissioning & Managed Services (WBS-3.4 · Nandini)'}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="shell-btn accent"
                    style={{ padding: '4px 10px', fontSize: 10.6 }}
                    onClick={() => {
                      const targetWbs =
                        activePillarOverride === 'software'
                          ? 'WBS-3.2'
                          : activePillarOverride === 'use_cases'
                            ? 'WBS-1.2'
                            : activePillarOverride === 'benchmarks'
                              ? 'WBS-3.3'
                              : 'WBS-3.4';
                      const matched = AGENT_DAG_SPECS.find((s) => s.wbsCode === targetWbs);
                      onHandoffToSpecialistVoice(matched ? matched.agentId : 'role_4_workload');
                    }}
                  >
                    🎙 Talk to Pillar Specialist
                  </button>
                  <button type="button" className="shell-btn" style={{ padding: '4px 10px', fontSize: 10.6 }} onClick={() => selectBigPillar('infrastructure')}>
                    ← Infrastructure
                  </button>
                </div>
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.5, opacity: 0.85 }}>
                {activePillarOverride === 'software'
                  ? 'Anchored on your locked Infrastructure baseline (Compute, Deep Storage, Network & MDC). Step 2 adds full interactive OS, Slurm/Kubernetes/Run:ai, Fabric Manager, NIM vs. Open-Weight vLLM/SGLang, MaaS/GPUaaS multi-tenant metering, and 1–5 yr software licensing BOM.'
                  : activePillarOverride === 'use_cases'
                    ? 'Connects your locked GPU fleet to explicit Enterprise Use-Case sizing (RAG, Agentic, Fine-Tuning), Serverless MaaS token/s & TTFT/TPOT budgets, and Bare-Metal/MIG GPUaaS pools. Scheduled immediately after Infrastructure completion.'
                    : activePillarOverride === 'benchmarks'
                      ? 'Models Theoretical Peak vs. Delivered Goodput (HPL, HPL-MxP, MLPerf Training/Inference, NCCL AllReduce bus bandwidth, checkpoint stall overhead) and formal FAT / SAT / Burn-In acceptance pass/fail gates.'
                      : 'Models turnkey SI delivery scope (site survey, factory staging/burn-in, rigging, cabling labor, DLC hydronic commissioning, SAT), T0 → Go-Live Gantt milestones, spares/RMA pool, and 24×7 L1–L3 Managed Ops FTE staffing & AMC BOM.'}
              </div>
            </div>
          )}
        </div>
        ) : inspectingSpec && inspectingRuntime ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="deepdive-sticky-bar">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn"
                onClick={() => setInspectingAgentId(null)}
              >
                ← Back to {activeStageEntry.shortLabel}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className="mono-tag"
                  style={{
                    padding: '3px 9px',
                    borderRadius: 999,
                    fontWeight: 700,
                    background: STATUS_STYLE[inspectingRuntime.status].bg,
                    border: `1px solid ${STATUS_STYLE[inspectingRuntime.status].border}`,
                    color: STATUS_STYLE[inspectingRuntime.status].ink,
                  }}
                >
                  {STATUS_STYLE[inspectingRuntime.status].label}
                </span>
                <button
                  type="button"
                  className={'shell-btn ' + (activeVoiceSpecialistId === inspectingSpec.agentId ? 'primary' : 'accent')}
                  onClick={() => onHandoffToSpecialistVoice(inspectingSpec.agentId)}
                >
                  {activeVoiceSpecialistId === inspectingSpec.agentId
                    ? `🎙 Live w/ ${resolveSpecialistHumanName(inspectingSpec.agentId, principalCountryCode, principalAdvisorName, specialistOverrides)}`
                    : `🎙 Talk to ${resolveSpecialistHumanName(inspectingSpec.agentId, principalCountryCode, principalAdvisorName, specialistOverrides)}`}
                </button>
                <button
                  type="button"
                  className={'shell-btn ' + (agentSpeaking ? 'primary' : '')}
                  onClick={() => onVoiceNarrate(buildStageNarrationText())}
                >
                  {agentSpeaking ? '⏹ Stop Voice' : '🔊 API Voice Over'}
                </button>
              </div>
            </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--anvaya-border)' }}>
                {(
                  [
                    { id: 'contract_calc', label: '1. Step-by-Step Math & Formulas' },
                    { id: 'architecture', label: '2. Visual Blueprint' },
                    { id: 'bom', label: '3. Pricing-Ready BOM' },
                    { id: 'tradeoffs_rework', label: '4. Trade-Offs & Rework' },
                    { id: 'memory', label: `5. Memory & Reqs (${inspectingRuntime.memory.injectedRequirements.length})` },
                  ] as Array<{ id: DeepDiveSubTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={'shell-btn ' + (deepDiveTab === t.id ? 'accent' : '')}
                    style={{ padding: '5px 10px', fontSize: 11.2 }}
                    onClick={() => setDeepDiveTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {deepDiveTab === 'memory' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                  <strong>
                    Injected Requirements in {inspectingSpec.wbsCode} Memory (
                    {inspectingRuntime.memory.injectedRequirements.length})
                  </strong>
                  {inspectingRuntime.memory.injectedRequirements.length === 0 ? (
                    <div className="mono-tag" style={{ opacity: 0.78 }}>
                      No requirements routed to this specialist yet.
                    </div>
                  ) : (
                    inspectingRuntime.memory.injectedRequirements.map((r) => (
                      <div
                        key={r.reqId}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: 'var(--anvaya-surface)',
                          border: '1px solid var(--anvaya-border)',
                        }}
                      >
                        <div className="mono-tag" style={{ fontWeight: 700 }}>
                          {r.reqId} (v{r.version}) · {r.title} · {r.targetMetric}
                        </div>
                        <div style={{ fontSize: 12, marginTop: 2 }}>{r.statement}</div>
                      </div>
                    ))
                  )}
                </div>

                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                  <strong>
                    Upstream Prerequisite Handoffs ({inspectingSpec.dependsOn.length})
                  </strong>
                  {inspectingSpec.dependsOn.length === 0 ? (
                    <div className="mono-tag" style={{ color: 'var(--status-ok)' }}>
                      ✓ Zero hardware prerequisites — starts immediately in Wave A.
                    </div>
                  ) : inspectingRuntime.memory.upstreamInputsReceived.length === 0 ? (
                    <div className="mono-tag" style={{ color: '#92400E' }}>
                      ⏳ Waiting on upstream tracks:{' '}
                      {inspectingSpec.dependsOn.map((d) => `${getAgentSpec(d).wbsCode} (${getAgentSpec(d).shortTitle})`).join(', ')}.
                    </div>
                  ) : (
                    inspectingRuntime.memory.upstreamInputsReceived.map((up) => (
                      <div
                        key={up.fromAgentId}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: 'var(--anvaya-surface)',
                          border: '1px solid var(--anvaya-border)',
                        }}
                      >
                        <div className="mono-tag" style={{ fontWeight: 700, color: 'var(--status-ok)' }}>
                          ✓ {up.fromRoleLabel} ({up.fromOutputVersion})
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong>
                    {inspectingRuntime.output?.deepDive.architectureVisualSlotTitle ||
                      `${inspectingSpec.wbsCode} Visual Blueprint Slot`}
                  </strong>
                  {inspectingSpec.agentId === 'role_6b_network' && (
                    <button
                      type="button"
                      className="shell-btn primary"
                      style={{ padding: '5px 12px', fontSize: 11.4 }}
                      onClick={() => setNetworkTwinModalOpen(true)}
                    >
                      🧊 Open Full-Screen 3D Logical Network Twin
                    </button>
                  )}
                  {inspectingSpec.agentId === 'role_7_mdc' && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ padding: '5px 11px', fontSize: 11.2 }}
                        onClick={() => setFacilityModalOpen(true)}
                      >
                        📐 2D Hall / Land Studio
                      </button>
                      <button
                        type="button"
                        className="shell-btn primary"
                        style={{ padding: '5px 12px', fontSize: 11.2 }}
                        onClick={() => setPhysical3dModalOpen(true)}
                      >
                        🏢 3D Hall &amp; MDC Walkthrough (6ft Human)
                      </button>
                    </div>
                  )}
                </div>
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
                  {inspectingRuntime.output?.deepDive.architectureLoremPlaceholder ||
                    `Run ${inspectingSpec.waveLabel} to populate this agent's Phase A blueprint contract.\n\nPhase B Engine Deliverable: ${inspectingSpec.phaseBTargetBrief}`}
                </div>
              </div>
            )}

            {deepDiveTab === 'contract_calc' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
                  <strong>Phase B Modeling Contract (Input → Process → Output)</strong>
                  <div style={{ fontSize: 12.3, lineHeight: 1.52 }}>
                    <div>
                      <strong>Inputs:</strong>{' '}
                      {inspectingRuntime.output?.deepDive.inputProcessOutputContract.inputsConsumed.join(' | ') ||
                        inspectingRuntime.memory.assignedReqIds.join(', ') ||
                        'Assigned REQ-* slice'}
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <strong>Phase B Engine:</strong> {inspectingSpec.phaseBTargetBrief}
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <strong>Outputs:</strong>{' '}
                      {inspectingRuntime.output?.deepDive.inputProcessOutputContract.outputsEmitted.join(' | ') ||
                        `${inspectingSpec.wbsCode} Macro + 5-Tab Deep-Dive + BOM`}
                    </div>
                  </div>
                </div>

                {inspectingRuntime.output?.deepDive.calculationSteps &&
                inspectingRuntime.output.deepDive.calculationSteps.length > 0 ? (
                  <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
                    <strong style={{ fontSize: 13.2 }}>
                      Auditable Step-by-Step Calculation Table ({inspectingSpec.wbsCode})
                    </strong>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Step</th>
                          <th>Derivation</th>
                          <th>Exact Formula</th>
                          <th>Result</th>
                          <th>Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectingRuntime.output.deepDive.calculationSteps.map((s) => (
                          <tr key={s.stepNumber}>
                            <td className="mono-tag" style={{ fontWeight: 700 }}>#{s.stepNumber}</td>
                            <td>
                              <strong>{s.title}</strong>
                              <div style={{ fontSize: 10.5, opacity: 0.75 }}>{s.note}</div>
                            </td>
                            <td className="mono-tag" style={{ fontSize: 10.5 }}>{s.formulaDisplay}</td>
                            <td className="mono-tag" style={{ fontWeight: 700, color: 'var(--anvaya-accent)' }}>
                              {s.resultDisplay}
                            </td>
                            <td>
                              <span
                                className="mono-tag"
                                style={{
                                  fontSize: 9,
                                  padding: '1px 6px',
                                  borderRadius: 99,
                                  fontWeight: 700,
                                  background: s.provenance === 'USER_LOCKED' ? '#DCFCE7' : '#FFEDD5',
                                  color: s.provenance === 'USER_LOCKED' ? '#166534' : '#9A3412',
                                }}
                              >
                                {s.provenance === 'USER_LOCKED' ? 'LOCKED' : 'STANDARD'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <pre
                    style={{
                      margin: 0,
                      padding: 14,
                      borderRadius: 10,
                      background: '#1C1E21',
                      color: '#FAF8F3',
                      fontFamily: 'var(--anvaya-font-mono)',
                      fontSize: 11.5,
                      lineHeight: 1.6,
                      overflowX: 'auto',
                    }}
                  >
                    {inspectingRuntime.output?.deepDive.calculationsLoremPlaceholder ||
                      `// Awaiting ${inspectingSpec.wbsCode} execution\n// Phase B Target: ${inspectingSpec.phaseBTargetBrief}`}
                  </pre>
                )}
              </div>
            )}

            {deepDiveTab === 'tradeoffs_rework' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
                  <strong>Trade-Off Ledger</strong>
                  {(inspectingRuntime.output?.deepDive.tradeOffsPlaceholder || []).map((t, idx) => (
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
                  <strong>Principal System Architect — Order Rework on {inspectingSpec.wbsCode}</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="shell-input"
                      placeholder={`Directive for ${inspectingSpec.shortTitle}...`}
                      value={reworkDraft}
                      onChange={(e) => setReworkDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="shell-btn accent"
                      onClick={() => {
                        const msg =
                          reworkDraft.trim() ||
                          `Re-align ${inspectingSpec.wbsCode} output with updated pursuit constraints.`;
                        onIssuePrincipalRework(inspectingSpec.agentId, msg);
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
                <strong>{inspectingSpec.wbsCode} Component Bill of Materials Slot</strong>
                <table className="data-table" style={{ marginTop: 8 }}>
                  <thead>
                    <tr>
                      <th>Slot Code</th>
                      <th>Subsystem</th>
                      <th>Specification</th>
                      <th>Qty</th>
                      <th>Tier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(inspectingRuntime.output?.deepDive.bomStubs || []).map((b) => (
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
        ) : activeStageId === 'stage_1_reqs' ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="visual-panel-card" style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <span className="mono-tag" style={{ fontSize: 10, opacity: 0.72 }}>
                    {branch.strategy.clientName} &middot; {branch.strategy.versionTag} &middot; {branch.strategy.contractDurationLabel}
                  </span>
                  <div style={{ fontSize: 15.5, fontWeight: 700, marginTop: 1 }}>
                    {branch.strategy.pursuitArchetypeLabel}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={'shell-btn ' + (showReqsDrawer ? 'primary' : '')}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => setShowReqsDrawer((s) => !s)}
                  >
                    {showReqsDrawer
                      ? `▴ Hide Requirements (${branch.requirements.length})`
                      : `▾ Requirements Register (${branch.requirements.length})`}
                  </button>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => {
                      setShowReqsDrawer(true);
                      setAddingReq((a) => !a);
                    }}
                  >
                    + Add REQ
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 12.4, lineHeight: 1.48, opacity: 0.86 }}>
                {branch.strategy.narrativeVision}
              </div>

              {addingReq && (
                <div style={{ display: 'grid', gap: 7, paddingTop: 8, borderTop: '1px dashed var(--anvaya-border)' }}>
                  <div className="form-grid-2">
                    <input
                      className="shell-input"
                      placeholder="Requirement Title (e.g. Sub-ms Jitter / Grid Cap)"
                      value={newReqTitle}
                      onChange={(e) => setNewReqTitle(e.target.value)}
                    />
                    <input
                      className="shell-input"
                      placeholder="Target Metric (e.g. <= 1.2 ms p99.9 / 80 Pods)"
                      value={newReqMetric}
                      onChange={(e) => setNewReqMetric(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="shell-input"
                      placeholder="Requirement statement..."
                      value={newReqStmt}
                      onChange={(e) => setNewReqStmt(e.target.value)}
                    />
                    <button
                      type="button"
                      className="shell-btn accent"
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
                      Add &amp; Route
                    </button>
                  </div>
                </div>
              )}

              {showReqsDrawer && (
                <div style={{ overflowX: 'auto', paddingTop: 6, borderTop: '1px solid var(--anvaya-border)' }}>
                  {branch.requirements.length === 0 ? (
                    <div className="mono-tag" style={{ opacity: 0.78 }}>
                      No requirements yet — speak or post in Running Commentary to synthesize them dynamically.
                    </div>
                  ) : (
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Requirement</th>
                          <th>Target Metric</th>
                          <th>State</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {branch.requirements.map((r) => {
                          const pBadge = REQ_PROV_BADGE[r.provenance];
                          return (
                            <tr key={r.reqId}>
                              <td className="mono-tag" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {r.reqId} v{r.version}
                              </td>
                              <td>
                                <strong>{r.title}</strong>
                                <div style={{ fontSize: 11.2, opacity: 0.78 }}>{r.statement}</div>
                              </td>
                              <td className="mono-tag" style={{ color: 'var(--anvaya-accent)' }}>
                                {r.targetMetric}
                              </td>
                              <td>
                                <span
                                  className="mono-tag"
                                  style={{
                                    fontSize: 9.5,
                                    padding: '1px 6px',
                                    borderRadius: 99,
                                    fontWeight: 700,
                                    color: pBadge.color,
                                    background: pBadge.bg,
                                  }}
                                >
                                  {pBadge.label}
                                </span>
                              </td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                {r.provenance !== 'confirmed_user' && (
                                  <button
                                    type="button"
                                    className="shell-btn"
                                    style={{ padding: '2px 6px', fontSize: 10, marginRight: 4 }}
                                    onClick={() => onConfirmRequirement(r.reqId)}
                                  >
                                    ✓ Confirm
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="shell-btn"
                                  style={{ padding: '2px 6px', fontSize: 10 }}
                                  onClick={() => {
                                    setCustomLayer('requirement');
                                    setCustomTargetReqId(r.reqId);
                                    setCustomTitle(`Revise ${r.reqId}: ${r.title}`);
                                    setCustomMetric(r.targetMetric);
                                    setChangeMenuOpen(true);
                                  }}
                                >
                                  ✎ Revise
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>

            <CalculationLedgerStudio
              ledger={branch.intakeLedger}
              fallbackClientName={branch.strategy.clientName}
              onUpdateLedger={onUpdateIntakeLedger}
              onApplyExplicitAssumptions={onApplyExplicitAssumptions}
            />
          </div>
        ) : activeStageEntry.waveId ? (
          <div style={{ display: 'grid', gap: 12 }}>
            {activeStageEntry.waveId === 'wave_a' && (
              <div style={{ display: 'grid', gap: 12 }}>
                {branch.strategyPhysics.sizingDirection === 'fleet_unit_x_sites' ? (
                  <StrategyWorkloadStudio
                    physics={branch.strategyPhysics}
                    onUpdatePhysics={onUpdateStrategyPhysics}
                    isBlankUnconfigured={branch.hasUserConfiguredPhysics === false}
                  />
                ) : (
                  <CalculationLedgerStudio
                    ledger={branch.intakeLedger}
                    fallbackClientName={branch.strategy.clientName}
                    onUpdateLedger={onUpdateIntakeLedger}
                    onApplyExplicitAssumptions={onApplyExplicitAssumptions}
                  />
                )}
              </div>
            )}
            {activeStageEntry.waveId === 'wave_b1' && infraB1SubTab === 'storage' && (
              <StorageDeepEngineeringStudio
                strategyPhysics={branch.strategyPhysics}
                computeDesign={branch.computeStorageDesign}
                intakeLedger={branch.intakeLedger}
                topologyPlan={liveTopologyPlan}
                dealBranding={dealBranding}
                storageConfig={storageDeepConfig}
                onUpdateStorageConfig={handleUpdateStorageDeepConfig}
                onHandoffToStorageSpecialist={() => onHandoffToSpecialistVoice('role_5_runtime_storage')}
              />
            )}
            {activeStageEntry.waveId === 'wave_b1' && infraB1SubTab === 'compute' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="visual-panel-card" style={{ gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ fontSize: 13 }}>
                        Compute Rack Switch Integration (WBS-2.1 → Cascades to Network &amp; PUE)
                      </strong>
                      <div style={{ fontSize: 11.2, opacity: 0.8 }}>
                        {getInRackSwitchCascadeImpact(
                          (branch.physicalFacility ?? createDefaultPhysicalFacilityModel(playbook)).inRackSwitchMode,
                          playbook
                        ).summaryNote}
                      </div>
                    </div>
                    <select
                      className="shell-input"
                      style={{ minWidth: 260 }}
                      value={(branch.physicalFacility ?? createDefaultPhysicalFacilityModel(playbook)).inRackSwitchMode}
                      onChange={(e) =>
                        onUpdatePhysicalFacility(
                          { inRackSwitchMode: e.target.value as InRackSwitchMountingMode },
                          `Changed Compute in-rack switch mounting to ${e.target.value}`
                        )
                      }
                    >
                      <option value="dedicated_network_racks">Pure Compute Rack (0U External Switches Inside)</option>
                      <option value="in_rack_oob_ns_tor">In-Rack OOB + NS ToR (2U Reserved · 1–2m Copper)</option>
                      <option value="in_rack_dlc_l1_leaf">In-Rack Liquid-Cooled L1 Leaf + OOB/NS (4U · DLC CDU Loop)</option>
                    </select>
                  </div>
                </div>

                <div
                  className="visual-panel-card"
                  style={{
                    gap: 6,
                    padding: '9px 12px',
                    borderColor: liveTopologyPlan.config.locked ? '#15803D' : '#F59E0B',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ fontSize: 11.4 }}>
                      <strong>🧩 Compute ↔ Network Building Block (Arjun ↔ Vikram):</strong>{' '}
                      <span>{liveTopologyPlan.scaleUpSummary}</span> →{' '}
                      <strong>{liveTopologyPlan.effectiveModeLabel}</strong>{' '}
                      <span className="mono-tag" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 99, background: liveTopologyPlan.config.locked ? '#DCFCE7' : '#FEF3C7', color: liveTopologyPlan.config.locked ? '#166534' : '#92400E', fontWeight: 700 }}>
                        {liveTopologyPlan.config.locked ? '🔒 LOCKED' : '✎ OPEN Q&A'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="shell-btn primary"
                        style={{ padding: '3px 9px', fontSize: 10.6 }}
                        onClick={() => onNavigateView('stage_4_wave_b2', null)}
                      >
                        Configure Pod / Cell Q&amp;A →
                      </button>
                      <button
                        type="button"
                        className="shell-btn accent"
                        style={{ padding: '3px 9px', fontSize: 10.6 }}
                        onClick={() => onHandoffToSpecialistVoice('role_6a_compute')}
                      >
                        🎙 Arjun
                      </button>
                    </div>
                  </div>
                  {liveTopologyPlan.siliconProfile.isHardRestricted265Kw && (
                    <div style={{ fontSize: 10.6, color: '#B45309', fontWeight: 600 }}>
                      {liveTopologyPlan.siliconProfile.guardrailBanner}
                    </div>
                  )}
                </div>

                <ComputeStorageStudio
                  strategyPhysics={branch.strategyPhysics}
                  designInput={branch.computeStorageDesign}
                  intakeLedger={branch.intakeLedger}
                  onUpdateDesign={onUpdateComputeStorage}
                />
              </div>
            )}
            {activeStageEntry.waveId === 'wave_b2' && (
              <NetworkFabricStudio
                strategyPhysics={branch.strategyPhysics}
                computeDesign={branch.computeStorageDesign}
                networkDesign={branch.networkFabricDesign}
                intakeLedger={branch.intakeLedger}
                physicalFacility={branch.physicalFacility}
                playbook={playbook}
                topologyConfig={topologyConfig}
                topologyPlan={liveTopologyPlan}
                dealBranding={dealBranding}
                onUpdateTopologyConfig={handleUpdateTopologyConfig}
                onUpdateNetworkDesign={onUpdateNetworkFabric}
                onHandoffToNetworkSpecialist={() => onHandoffToSpecialistVoice('role_6b_network')}
                onHandoffToSpecialist={(agentId) => onHandoffToSpecialistVoice(agentId)}
                onLaunch3dLogicalTwin={() => setNetworkTwinModalOpen(true)}
              />
            )}
            {activeStageEntry.waveId === 'wave_c' && (
              <div style={{ display: 'grid', gap: 9 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    padding: '5px 10px',
                    borderRadius: 9,
                    background: '#FFFFFF',
                    border: '1px solid var(--anvaya-border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, position: 'relative' }}>
                    <button
                      type="button"
                      className="shell-btn primary"
                      style={{ padding: '4px 11px', fontSize: 11 }}
                      onClick={() => setWaveCViewDropdownOpen((o) => !o)}
                    >
                      📐 View:{' '}
                      {waveCStudioTab === 'facility_layout'
                        ? facility2dSubView === 'mdc_land'
                          ? 'MDC Land Plan'
                          : '2D Hall & Containers'
                        : waveCStudioTab === 'container_spec'
                          ? 'Container & Under-Floor'
                          : waveCStudioTab === 'electrical_sld'
                            ? 'Electrical SLD, UPS & Diesel'
                            : waveCStudioTab === 'thermal_water_pue'
                              ? `Water Loop & PUE (${liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue})`
                              : waveCStudioTab === 'fire_vesda_ibms'
                                ? 'VESDA Fire & IBMS / Security'
                                : 'Site ASHRAE & PUE'}{' '}
                      ▾
                    </button>

                    {waveCViewDropdownOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 'calc(100% + 5px)',
                          zIndex: 65,
                          minWidth: 270,
                          background: '#FFFFFF',
                          border: '1px solid var(--anvaya-border)',
                          borderRadius: 10,
                          padding: 6,
                          boxShadow: '0 12px 28px rgba(0,0,0,0.16)',
                          display: 'grid',
                          gap: 3,
                        }}
                      >
                        {(
                          [
                            { id: 'facility_layout', sub: 'rack_floor', lbl: '📐 2D Hall & Container Blueprint (DWG-01A)' },
                            { id: 'facility_layout', sub: 'mdc_land', lbl: '🗺 MDC Campus Land Optimizer (DWG-01B)' },
                            { id: 'container_spec', sub: 'rack_floor', lbl: '📦 Container Structure & Under-Floor (DWG-06)' },
                            { id: 'electrical_sld', sub: 'rack_floor', lbl: '⚡ Electrical SLD, UPS & Diesel Stock (DWG-05)' },
                            { id: 'thermal_water_pue', sub: 'rack_floor', lbl: `💧 Water Loop, Pumps & PUE ${liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue} (DWG-07)` },
                            { id: 'fire_vesda_ibms', sub: 'rack_floor', lbl: '🔥 VESDA Fire, Novec 1230 & IBMS/Security (DWG-08)' },
                            { id: 'site_ashrae', sub: 'rack_floor', lbl: '🌡 Site Geography & ASHRAE Climate PUE' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={`${opt.id}-${opt.sub}`}
                            type="button"
                            className="popover-item-btn"
                            style={{
                              background:
                                waveCStudioTab === opt.id &&
                                (opt.id !== 'facility_layout' || facility2dSubView === opt.sub)
                                  ? '#FFF7ED'
                                  : 'transparent',
                            }}
                            onClick={() => {
                              setWaveCStudioTab(opt.id);
                              if (opt.id === 'facility_layout') setFacility2dSubView(opt.sub);
                              setWaveCViewDropdownOpen(false);
                            }}
                          >
                            <span>{opt.lbl}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <span className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
                      Eng. PUE {liveMdcDeepResult.pueFeedback.bottomUpEngineeredPue} · {liveMdcDeepResult.inconsistencies.length} check(s)
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '4px 10px', fontSize: 10.6 }}
                      onClick={() => {
                        setPhysical3dFocusPreset('single_container');
                        setPhysical3dModalOpen(true);
                      }}
                    >
                      🏢 3D Hall &amp; Yard
                    </button>
                    <button
                      type="button"
                      className="shell-btn accent"
                      style={{ padding: '4px 10px', fontSize: 10.6 }}
                      onClick={() => onHandoffToSpecialistVoice('role_7_mdc')}
                    >
                      🎙 {resolveSpecialistHumanName('role_7_mdc', principalCountryCode, principalAdvisorName, specialistOverrides)}
                    </button>
                  </div>
                </div>

                {waveCStudioTab === 'facility_layout' ? (
                  <FacilityLayoutStudio
                    strategyPhysics={branch.strategyPhysics}
                    computeDesign={branch.computeStorageDesign}
                    networkDesign={branch.networkFabricDesign}
                    intakeLedger={branch.intakeLedger}
                    physicalFacility={branch.physicalFacility}
                    playbook={playbook}
                    topologyPlan={liveTopologyPlan}
                    dealBranding={dealBranding}
                    externalSubView={facility2dSubView}
                    onOpenFullScreen2d={() => setFacilityModalOpen(true)}
                    onLaunch3dWalkthrough={() => {
                      setPhysical3dFocusPreset('hall_fit');
                      setPhysical3dModalOpen(true);
                    }}
                    onUpdateFacility={onUpdatePhysicalFacility}
                    onSyncNetworkSwitchCooling={(cooling) =>
                      onUpdateNetworkFabric({ switchCoolingClass: cooling })
                    }
                    onHandoffToMdcSpecialist={() => onHandoffToSpecialistVoice('role_7_mdc')}
                  />
                ) : waveCStudioTab === 'site_ashrae' ? (
                  <SiteAshraeStudio
                    locationCity={branch.intakeLedger?.locationCity}
                    intakeLedger={branch.intakeLedger}
                    strategyPhysics={branch.strategyPhysics}
                    computeDesign={branch.computeStorageDesign}
                    networkDesign={branch.networkFabricDesign}
                    siteMdcDesign={branch.siteMdcDesign}
                    physicalFacility={branch.physicalFacility}
                    playbook={playbook}
                    onUpdateLocationCity={(city) => onUpdateIntakeLedger({ locationCity: city })}
                    onUpdateSiteMdc={onUpdateSiteMdc}
                    onApplyPueChoice={onApplyPueChoice}
                    onHandoffToMdcSpecialist={() => onHandoffToSpecialistVoice('role_7_mdc')}
                  />
                ) : (
                  <MdcDeepEngineeringStudio
                    activeSubView={waveCStudioTab}
                    strategyPhysics={branch.strategyPhysics}
                    computeDesign={branch.computeStorageDesign}
                    networkDesign={branch.networkFabricDesign}
                    intakeLedger={branch.intakeLedger}
                    physicalFacility={branch.physicalFacility}
                    siteMdcInput={branch.siteMdcDesign}
                    playbook={playbook}
                    topologyPlan={liveTopologyPlan}
                    dealBranding={dealBranding}
                    mdcConfig={mdcDeepConfig}
                    onUpdateMdcConfig={handleUpdateMdcDeepConfig}
                    onAdoptEngineeredPue={onApplyPueChoice}
                    onLaunch3dPreset={(preset) => {
                      setPhysical3dFocusPreset(preset);
                      setPhysical3dModalOpen(true);
                    }}
                    onHandoffToSpecialist={(agentId) => onHandoffToSpecialistVoice(agentId)}
                  />
                )}
              </div>
            )}
            <div className="stage-cards-grid">
            {AGENT_DAG_SPECS.filter((s) => s.wave === activeStageEntry.waveId).map((spec) => {
              const st = branch.agents[spec.agentId];
              const badge = STATUS_STYLE[st.status];
              const out = st.output;
              const unmetPrereqs = spec.dependsOn.filter((d) => !isAgentPublished(d));

              if (st.status === 'dormant_opt_in') {
                return (
                  <article
                    key={spec.agentId}
                    className="calm-stage-card"
                    style={{ borderStyle: 'dashed', opacity: 0.88 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div className="mono-tag" style={{ fontSize: 10, opacity: 0.72 }}>
                          {spec.wbsCode} &middot; {spec.roleLabel}
                        </div>
                        <strong style={{ fontSize: 14.5, display: 'block', marginTop: 2 }}>
                          {spec.shortTitle}
                        </strong>
                      </div>
                      <span
                        className="mono-tag"
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 9.8,
                          fontWeight: 700,
                          background: badge.bg,
                          border: `1px solid ${badge.border}`,
                          color: badge.ink,
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.8, lineHeight: 1.45, opacity: 0.82 }}>
                      {spec.optInHint || spec.responsibilitySummary}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="shell-btn primary"
                        style={{ padding: '4px 10px', fontSize: 11 }}
                        onClick={() => onToggleOptionalSpecialist(spec.agentId, true)}
                      >
                        + Activate {spec.wbsCode} on This Deal
                      </button>
                    </div>
                  </article>
                );
              }

              return (
                <article
                  key={spec.agentId}
                  className="calm-stage-card clickable-card"
                  onClick={() => {
                    setDeepDiveTab('contract_calc');
                    setInspectingAgentId(spec.agentId);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div className="mono-tag" style={{ fontSize: 10, opacity: 0.72 }}>
                        {spec.wbsCode} &middot; {spec.roleLabel}
                      </div>
                      <strong style={{ fontSize: 15, display: 'block', marginTop: 2 }}>
                        {spec.shortTitle}
                      </strong>
                    </div>
                    <span
                      className="mono-tag"
                      style={{
                        padding: '3px 8px',
                        borderRadius: 999,
                        fontSize: 10,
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

                  <div className="mono-tag" style={{ fontSize: 10.3, opacity: 0.8 }}>
                    {spec.dependsOn.length === 0
                      ? `Prerequisites: None (Immediate) · ${st.memory.injectedRequirements.length} REQ(s) in memory`
                      : unmetPrereqs.length === 0
                        ? `✓ All ${spec.dependsOn.length} Prerequisite(s) Ready · ${st.memory.injectedRequirements.length} REQ(s) in memory`
                        : `⏳ Waiting on ${unmetPrereqs.map((u) => getAgentSpec(u).wbsCode).join(', ')} · ${st.memory.injectedRequirements.length} REQ(s)`}
                  </div>

                  {(st.staleReason || st.conflictDetail) && (
                    <div
                      className="mono-tag"
                      style={{
                        fontSize: 10.5,
                        padding: '6px 8px',
                        borderRadius: 7,
                        background: '#FEE2E2',
                        color: '#991B1B',
                      }}
                    >
                      {st.conflictDetail || st.staleReason}
                    </div>
                  )}

                  {out ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                        {out.macro.kpis.map((k) => (
                          <div
                            key={k.label}
                            style={{
                              padding: '6px 8px',
                              borderRadius: 7,
                              background: 'var(--anvaya-bg)',
                              border: '1px solid var(--anvaya-border)',
                            }}
                          >
                            <div className="mono-tag" style={{ fontSize: 9, opacity: 0.7 }}>
                              {k.label}
                            </div>
                            <div style={{ fontSize: 11.4, fontWeight: 700, marginTop: 2 }}>
                              {k.value}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.84, lineHeight: 1.45 }}>
                        {out.macro.primaryTradeOffPlaceholder}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12.3, opacity: 0.8, lineHeight: 1.48 }}>
                      {spec.responsibilitySummary}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingTop: 8,
                      borderTop: '1px solid var(--anvaya-border)',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className={'shell-btn ' + (agentSpeaking ? 'accent' : '')}
                      style={{ padding: '4px 9px', fontSize: 10.8 }}
                      onClick={() =>
                        onVoiceNarrate(
                          `${spec.roleLabel}. ${
                            out
                              ? `${out.macro.headline}. ${out.macro.primaryTradeOffPlaceholder}`
                              : `${spec.responsibilitySummary}`
                          }`
                        )
                      }
                    >
                      {agentSpeaking ? '⏹ Stop Voice' : '🔊 API Voice Over'}
                    </button>

                    <button
                      type="button"
                      className={'shell-btn ' + (activeVoiceSpecialistId === spec.agentId ? 'primary' : 'accent')}
                      style={{ padding: '4px 9px', fontSize: 10.6 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onHandoffToSpecialistVoice(spec.agentId);
                      }}
                    >
                      {activeVoiceSpecialistId === spec.agentId
                        ? `🎙 Live (${resolveSpecialistHumanName(spec.agentId, principalCountryCode, principalAdvisorName, specialistOverrides)})`
                        : `🎙 Talk to ${resolveSpecialistHumanName(spec.agentId, principalCountryCode, principalAdvisorName, specialistOverrides)}`}
                    </button>
                    {spec.optionalSpecialist && (
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ padding: '4px 8px', fontSize: 10.4 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleOptionalSpecialist(spec.agentId, false);
                        }}
                      >
                        Deactivate
                      </button>
                    )}
                    <button
                      type="button"
                      className="shell-btn primary"
                      style={{ padding: '4px 10px', fontSize: 10.8 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeepDiveTab('contract_calc');
                        setInspectingAgentId(spec.agentId);
                      }}
                    >
                      Inspect 5-Tab Deep-Dive →
                    </button>
                  </div>
                </article>
              );
            })}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="card-calm" style={{ marginBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>
                  Deal Design Document ({branch.designDocument.documentVersionTag}) &middot; View:{' '}
                  {dealViewMode.toUpperCase()}
                </strong>
                <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                  Principal Coherence: {branch.designDocument.principalCoherenceStatus.replace(/_/g, ' ').toUpperCase()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="shell-btn primary" onClick={onCompileCoSProposal}>
                  ↻ Compile CoS Proposal
                </button>
                <button type="button" className="shell-btn accent" onClick={onDownloadProposalMd}>
                  ⬇ Proposal (.md)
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
                  Stamp a second checkpoint via &ldquo;Save ▾&rdquo; in the top bar (or fork Option B) to compare versions.
                </div>
              ) : (
                <>
                  <div className="form-grid-2">
                    <select
                      className="shell-input"
                      value={diffLeftIdx}
                      onChange={(e) => setDiffLeftIdx(Number(e.target.value))}
                    >
                      {checkpoints.map((c, idx) => (
                        <option key={c.checkpointId} value={idx}>
                          Earlier: {c.label} [{c.pursuitVersionTag}]
                        </option>
                      ))}
                    </select>
                    <select
                      className="shell-input"
                      value={diffRightIdx}
                      onChange={(e) => setDiffRightIdx(Number(e.target.value))}
                    >
                      {checkpoints.map((c, idx) => (
                        <option key={c.checkpointId} value={idx}>
                          Later: {c.label} [{c.pursuitVersionTag}]
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeDiff && (
                    <div style={{ padding: 10, borderRadius: 8, background: 'var(--anvaya-surface)', border: '1px solid var(--anvaya-border)', fontSize: 12, display: 'grid', gap: 5 }}>
                      <div>
                        <strong>Strategy Delta:</strong>{' '}
                        {activeDiff.strategyChanges.length > 0
                          ? activeDiff.strategyChanges.join(' · ')
                          : 'No strategy shift.'}
                      </div>
                      <div>
                        <strong>Requirement Edits:</strong>{' '}
                        {activeDiff.requirementChanges.filter((r) => r.changeType !== 'unchanged').length > 0
                          ? activeDiff.requirementChanges
                              .filter((r) => r.changeType !== 'unchanged')
                              .map((r) => `${r.reqId}: ${r.detail}`)
                              .join(' | ')
                          : 'Unchanged.'}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {checkpoints.slice(0, 5).map((chk) => (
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
              <strong>Chief of Staff (Role 11 CoS) Compiled Proposal</strong>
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
                  'Click "Compile CoS Proposal" above (or the bottom-right footer button) to assemble the Deal Design Document.'}
              </pre>
            </div>
          </div>
        )}
      </div>

      <footer className="stage-footer-nav">
        <button
          type="button"
          className="shell-btn"
          style={{ padding: '6px 12px', fontSize: 11.8 }}
          disabled={!prevStageEntry}
          onClick={() => {
            if (prevStageEntry) {
              onNavigateView(prevStageEntry.id, null);
            }
          }}
        >
          {prevStageEntry ? `← Previous: ${prevStageEntry.shortLabel}` : 'Stage 1 of 7'}
        </button>

        <span className="mono-tag" style={{ fontSize: 10.5, opacity: 0.78 }}>
          Stage {activeStageEntry.stepNum} of 7 &middot; {branch.pursuitVersionTag}
        </span>

        <button
          type="button"
          className="shell-btn accent"
          style={{ padding: '6px 14px', fontSize: 11.8 }}
          onClick={primaryFooter.run}
        >
          {primaryFooter.label}
        </button>
      </footer>

      {siteModalOpen && (
        <div
          className="drawer-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSiteModalOpen(false);
          }}
        >
          <div className="drawer-panel" style={{ width: 'min(920px, 96vw)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 15.5 }}>
                📍 Site Geography, ASHRAE Climate Charts &amp; Evolving PUE Dossier
              </strong>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() => setSiteModalOpen(false)}
              >
                Done
              </button>
            </div>
            <div style={{ overflowY: 'auto', paddingRight: 2 }}>
              <SiteAshraeStudio
                locationCity={branch.intakeLedger?.locationCity}
                intakeLedger={branch.intakeLedger}
                strategyPhysics={branch.strategyPhysics}
                computeDesign={branch.computeStorageDesign}
                networkDesign={branch.networkFabricDesign}
                siteMdcDesign={branch.siteMdcDesign}
                physicalFacility={branch.physicalFacility}
                playbook={playbook}
                onUpdateLocationCity={(city) => onUpdateIntakeLedger({ locationCity: city })}
                onUpdateSiteMdc={onUpdateSiteMdc}
                onApplyPueChoice={onApplyPueChoice}
                onHandoffToMdcSpecialist={() => {
                  setSiteModalOpen(false);
                  onHandoffToSpecialistVoice('role_7_mdc');
                }}
              />
            </div>
          </div>
        </div>
      )}

      {facilityModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 90,
            background: '#FAF8F3',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <FacilityLayoutStudio
            strategyPhysics={branch.strategyPhysics}
            computeDesign={branch.computeStorageDesign}
            networkDesign={branch.networkFabricDesign}
            intakeLedger={branch.intakeLedger}
            physicalFacility={branch.physicalFacility}
            playbook={playbook}
            topologyPlan={liveTopologyPlan}
            dealBranding={dealBranding}
            isFullScreen={true}
            onCloseFullScreen={() => setFacilityModalOpen(false)}
            onLaunch3dWalkthrough={() => {
              setFacilityModalOpen(false);
              setPhysical3dModalOpen(true);
            }}
            onUpdateFacility={onUpdatePhysicalFacility}
            onSyncNetworkSwitchCooling={(cooling) =>
              onUpdateNetworkFabric({ switchCoolingClass: cooling })
            }
            onHandoffToMdcSpecialist={() => {
              setFacilityModalOpen(false);
              onHandoffToSpecialistVoice('role_7_mdc');
            }}
          />
        </div>
      )}

      {networkTwinModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 92,
            background: '#FAF8F3',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <NetworkLogical3DTwinStudio
            strategyPhysics={branch.strategyPhysics}
            computeDesign={branch.computeStorageDesign}
            networkDesign={branch.networkFabricDesign}
            intakeLedger={branch.intakeLedger}
            physicalFacility={branch.physicalFacility}
            playbook={playbook}
            topologyConfig={topologyConfig}
            topologyPlan={liveTopologyPlan}
            dealBranding={dealBranding}
            onUpdateTopologyConfig={handleUpdateTopologyConfig}
            isFullScreen={true}
            onCloseFullScreen={() => setNetworkTwinModalOpen(false)}
            onUpdateNetworkDesign={onUpdateNetworkFabric}
            onHandoffToNetworkSpecialist={() => {
              setNetworkTwinModalOpen(false);
              onHandoffToSpecialistVoice('role_6b_network');
            }}
          />
        </div>
      )}

      {physical3dModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 93,
            background: '#FAF8F3',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <PhysicalFacility3DWalkthroughStudio
            strategyPhysics={branch.strategyPhysics}
            computeDesign={branch.computeStorageDesign}
            networkDesign={branch.networkFabricDesign}
            intakeLedger={branch.intakeLedger}
            physicalFacility={branch.physicalFacility}
            playbook={playbook}
            topologyPlan={liveTopologyPlan}
            dealBranding={dealBranding}
            mdcDeepResult={liveMdcDeepResult}
            initialFocusPreset={physical3dFocusPreset}
            cameraCommand={physical3dCameraCmd}
            isFullScreen={true}
            onCloseFullScreen={() => setPhysical3dModalOpen(false)}
            onSwitchTo2dLayout={() => {
              setPhysical3dModalOpen(false);
              setFacilityModalOpen(true);
            }}
            onSummonSpecialistVoice={(agentId) => {
              setPhysical3dModalOpen(false);
              onHandoffToSpecialistVoice(agentId);
            }}
          />
        </div>
      )}
      <DealBrandingAndIdentityModal
        isOpen={brandingModalOpen}
        branding={dealBranding}
        onSaveBranding={handleSaveDealBranding}
        onOpenSpecialistRoster={onOpenTeamRosterModal}
        onClose={() => setBrandingModalOpen(false)}
      />
    </section>
  );
};

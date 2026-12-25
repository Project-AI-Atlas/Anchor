import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvisorConfigModal } from './components/AdvisorConfigModal';
import { BrandMark } from './components/BrandMark';
import {
  KoshVaultDrawer,
  type KoshDrawerTabId,
} from './components/KoshVaultDrawer';
import { MasterCatalogModal } from './components/MasterCatalogModal';
import { PlaybooksModal } from './components/studio/PlaybooksModal';
import { TeamRosterModal } from './components/studio/TeamRosterModal';
import { TopShellBar } from './components/shell/TopShellBar';
import { DealManagerDrawer, type SavedLocalDealEntry } from './components/studio/DealManagerDrawer';
import {
  PursuitCoordinationWorkspace,
  type StageViewId,
} from './components/studio/PursuitCoordinationWorkspace';
import { RunningCommentaryDock } from './components/studio/RunningCommentaryDock';
import { STARTER_MASTER_CATALOG } from './data/starterCatalog';
import {
  countTotalCatalogSkus,
  upgradeAndMergeCatalog,
} from './infra/catalogManager';
import {
  fetchRestrictedCatalog,
  listDealsInVault,
  saveRestrictedCatalogToDrive,
  trashDealInVault,
} from './infra/driveVault';
import {
  ensureGoogleDriveAccess,
  getActiveShellSession,
  hasValidDriveAccess,
  signInWithShellProvider,
  signOutShellSession,
  type ShellAuthSession,
} from './platform/auth/gmaAuth';
import {
  applyMultiCanvasThemeToDom,
  loadBrandLogos,
  type BrandLogoSlot,
  type CanvasSurfaceThemeId,
  type StoredBrandLogo,
} from './platform/canvas/multiCanvasEngine';
import {
  buildGeoDictionSystemInstruction,
  createDefaultDealAdvisorProfile,
  findPersonaInGlobalRegistry,
  GLOBAL_PERSONA_REGISTRY,
  resolveEffectivePersonaAndLocale,
  type DealAdvisorProfileConfig,
} from './platform/locale/geoVoiceLocale';
import {
  buildSpecialistAccentDirective,
  buildSpecialistVoicePersona,
  formatSpecialistRosterForPrompt,
  loadSavedSpecialistOverrides,
  resolveSpecialistAgentIdFromQuery,
  resolveSpecialistHumanName,
  resolveSpecialistSarvamSpeaker,
  saveSpecialistOverrides,
  SPECIALIST_VOICE_PROFILES,
  type SpecialistRosterOverrideMap,
} from './platform/personas/specialistVoicePersonas';
import { ScopedMemoryManager, type MemoryEntry } from './platform/memory/scopedMemory';
import { Decision2Adapter } from './platform/models/decision2Adapter';
import type {
  LiveSessionSnapshot,
  LiveToolDeclaration,
} from './platform/models/liveVoiceAdapter';
import { VoiceAgentRuntime } from './platform/voice/voiceAgentRuntime';
import type { RoomAcousticsMode } from './platform/voice/voiceAgentApiTypes';
import { createPersistenceDriver } from './platform/persistence/persistenceDriver';
import { KoshVaultBridge } from './platform/vault/koshVaultBridge';
import type {
  DealViewMode,
  DriveDealSummary,
  MasterCatalog,
} from './types/anchorProject';
import {
  AGENT_DAG_SPECS,
  analyzeTurnDeletionImpact,
  applyPueReconciliationChoice,
  applyStagedChangeToBranch,
  deleteCommentaryTurnWithImpact,
  evaluateSystemSyncRag,
  createCheckpointSnapshot,
  finalizeProposalWithCoS,
  forkBranchWithStagedChange,
  freezeRequirementsAndInjectMemory,
  issuePrincipalReworkDirective,
  previewMidPursuitChange,
  processUnstructuredCommentaryTurn,
  pruneNonDesignChatter,
  recalculateAllQueuedWaves,
  runAllPendingAgentWaves,
  setDesignSyncMode,
  stepNextAgentWave,
  syncRequirementsIntoAgentMemory,
  toggleOptionalSpecialist,
  updateComputeStorageAndRipple,
  updateIntakeLedgerAndSync,
  updateNetworkFabricAndRipple,
  updatePhysicalFacilityAndSync,
  updateSiteMdcDesignAndSync,
  updateStrategyPhysicsAndRipple,
} from './workflow/pursuitEngine';
import { createDefaultComputeStorageInput } from './workflow/computeStorageEngine';
import {
  loadSavedPlaybookSet,
  savePlaybookSet,
  type AnchorPlaybookSet,
} from './workflow/playbooksEngine';
import {
  createDefaultSiteMdcInput,
  type SiteMdcDesignInput,
} from './workflow/siteGeographyAshraeEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  formatCableLengthMatrixText,
  type NetworkFabricDesignInput,
} from './workflow/networkFabricEngine';
import { createDefaultPhysicalFacilityModel } from './workflow/physicalFacilityModel';
import {
  createEmptyIntakeLedger,
  evaluateCalculationLedger,
  type IntakeLedgerPatch,
} from './workflow/calculationLedger';
import {
  buildSessionResumePromptFromCheckpoint,
  buildSpecialistContinuationPrompt,
  loadConversationCheckpoint,
  serializeCheckpointIntoSummary,
  updateConversationCheckpointTurn,
} from './workflow/conversationCheckpointStore';
import {
  resolveCanonicalViewportTarget,
  resolveViewportIntentFromAgentNarrative,
  resolveViewportIntentFromUtterance,
  VIEWPORT_REGISTRY_SUMMARY,
} from './workflow/viewportContextRouter';
import {
  buildCanonicalDealMemoryPacket,
  buildLiveTelemetryDigest,
  formatInfraSpecsForTool,
  formatMdcDeepSpecsForTool,
  KOSH_STATE_EXTRACTOR_SYSTEM_PROMPT,
  parseKoshExtractedStateJson,
  parseStructuredFacilityToolArgs,
  parseStructuredIntakeToolArgs,
  parseStructuredNetworkToolArgs,
} from './workflow/voiceTelemetryDigest';
import {
  createBlankDealWorkspace,
  PURSUIT_SCENARIOS,
} from './workflow/pursuitScenarios';
import type {
  PursuitBranchPayload,
  PursuitCheckpointSnapshot,
  PursuitWorkspaceState,
  SpecialistAgentId,
  StagedChangeProposal,
} from './workflow/pursuitTypes';

interface SavedShellPreferences {
  canvasTheme: CanvasSurfaceThemeId;
  dealViewMode: DealViewMode;
  dockCollapsed: boolean;
  liveLlmMode: boolean;
  roomAcousticsMode?: RoomAcousticsMode;
}

interface ExternalAppConfig {
  auth?: { googleClientId?: string; microsoftClientId?: string; appleClientId?: string };
  oauth?: { googleClientId?: string; microsoftClientId?: string; appleClientId?: string };
  drive?: { catalogFileId?: string; playbooksFolderId?: string; dealsFolderId?: string };
}

const SHELL_PREFS_KEY = 'anchor_phase_a_shell_prefs_v1';
const LAST_ADVISOR_PROFILE_KEY = 'anchor_last_advisor_profile_v1';
const PURSUIT_STORE_COLLECTION = 'pursuit_workspaces_v1';
const ACTIVE_PURSUIT_RECORD_ID = 'active_phase_a_workspace';
const LOCAL_DEAL_REGISTRY_ID = 'local_deal_registry_v1';

interface InAppViewPoint {
  stageId: StageViewId;
  inspectingAgentId: SpecialistAgentId | null;
}

function loadSavedLastAdvisorProfile(): DealAdvisorProfileConfig {
  const fallback = createDefaultDealAdvisorProfile('Guwahati');
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LAST_ADVISOR_PROFILE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DealAdvisorProfileConfig>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

function saveLastAdvisorProfile(profile: DealAdvisorProfileConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_ADVISOR_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

interface LocalDealRegistryRecord {
  activeDealId: string;
  entries: Array<{
    meta: SavedLocalDealEntry;
    workspace: PursuitWorkspaceState;
  }>;
}

function isUntouchedBlankDealEntry(entry: LocalDealRegistryRecord['entries'][number]): boolean {
  if (entry.workspace.scenarioId !== 'blank_open_discovery') return false;
  if (entry.workspace.branches.length > 1) return false;
  const b = entry.workspace.branches[0];
  if (!b) return true;
  const noReqs = b.requirements.length === 0;
  const noUserTurns = !b.commentary.some((c) => c.kind === 'user_turn');
  const noLockedInputs =
    !b.intakeLedger ||
    (b.intakeLedger.totalFacilityMw === null &&
      b.intakeLedger.locationCity === null &&
      b.intakeLedger.pueValue === null &&
      b.intakeLedger.workloadBuckets.length === 0 &&
      b.intakeLedger.gpusPerRack === null);
  return noReqs && noUserTurns && noLockedInputs && !b.hasUserConfiguredPhysics;
}

function hydrateWorkspaceBackwardCompat(ws: PursuitWorkspaceState): PursuitWorkspaceState {
  const fallbackDef =
    PURSUIT_SCENARIOS.find((s) => s.id === ws.scenarioId) ?? PURSUIT_SCENARIOS[0];
  const defaultPhysics = fallbackDef.buildWorkspace().branches[0].strategyPhysics;
  return {
    ...ws,
    branches: ws.branches.map((b) => {
      const phys = b.strategyPhysics ?? JSON.parse(JSON.stringify(defaultPhysics));
      return {
        ...b,
        hasUserConfiguredPhysics:
          b.hasUserConfiguredPhysics !== undefined
            ? b.hasUserConfiguredPhysics
            : ws.scenarioId !== 'blank_open_discovery' || b.requirements.length > 0,
        intakeLedger:
          b.intakeLedger ?? createEmptyIntakeLedger(b.strategy.clientName, 'ai_factory'),
        strategyPhysics: phys,
        computeStorageDesign:
          b.computeStorageDesign ?? createDefaultComputeStorageInput(phys),
        networkFabricDesign:
          b.networkFabricDesign ?? createDefaultNetworkFabricInput(phys),
        siteMdcDesign: b.siteMdcDesign ?? createDefaultSiteMdcInput(),
        physicalFacility: b.physicalFacility ?? createDefaultPhysicalFacilityModel(),
        syncMode: b.syncMode ?? 'manual_queue',
        pendingSyncQueue: b.pendingSyncQueue ?? [],
        enabledOptionalSpecialists: b.enabledOptionalSpecialists ?? [],
      };
    }),
  };
}
const GLOBAL_ARCHITECT_MEMORY_SCOPE = '__global_architect_rules__';

function loadShellPreferences(): SavedShellPreferences {
  if (typeof window === 'undefined') {
    return { canvasTheme: 'manuscript', dealViewMode: 'internal', dockCollapsed: false, liveLlmMode: false };
  }
  try {
    const raw = window.localStorage.getItem(SHELL_PREFS_KEY);
    if (!raw) {
      return { canvasTheme: 'manuscript', dealViewMode: 'internal', dockCollapsed: false, liveLlmMode: false };
    }
    const parsed = JSON.parse(raw) as Partial<SavedShellPreferences>;
    return {
      canvasTheme:
        parsed.canvasTheme === 'corporate' ||
        parsed.canvasTheme === 'crucible' ||
        parsed.canvasTheme === 'manuscript'
          ? parsed.canvasTheme
          : 'manuscript',
      dealViewMode:
        parsed.dealViewMode === 'external' ||
        parsed.dealViewMode === 'internal' ||
        parsed.dealViewMode === 'executive'
          ? parsed.dealViewMode
          : 'internal',
      dockCollapsed: Boolean(parsed.dockCollapsed),
      liveLlmMode: Boolean(parsed.liveLlmMode),
    };
  } catch {
    return { canvasTheme: 'manuscript', dealViewMode: 'internal', dockCollapsed: false, liveLlmMode: false };
  }
}

const ANCHOR_LIVE_TOOLS: LiveToolDeclaration[] = [
  {
    name: 'start_new_blank_deal',
    description:
      'Starts a brand-new clean blank deal with zero pre-filled assumptions and opens the 6-block Intake Checklist.',
    parameters: {
      type: 'OBJECT',
      properties: {
        clientName: { type: 'STRING', description: 'Customer or deal name.' },
        locationCity: { type: 'STRING', description: 'Optional site city/location for thermal analysis.' },
      },
      required: ['clientName'],
    },
  },
  {
    name: 'record_deal_inputs',
    description:
      'Records one or more user-stated AI Factory building blocks monotonically WITHOUT overwriting earlier locked inputs and WITHOUT assuming missing fields. Returns the updated [CALCULATION GATE] showing locked vs missing items (or verified Step 1..Step 6 math once all 6 blocks are locked).',
    parameters: {
      type: 'OBJECT',
      properties: {
        clientName: { type: 'STRING', description: 'Client or deal name.' },
        locationCity: { type: 'STRING', description: 'Site city / region (needed for thermal & MDC analysis).' },
        contractHorizonYears: { type: 'NUMBER', description: 'Contract duration in years.' },
        totalFacilityMw: { type: 'NUMBER', description: 'Total facility power budget in MW (e.g. 1.5, 2.0, 10).' },
        pueRatio: { type: 'NUMBER', description: 'PUE ratio (e.g. 1.2) if user gave a PUE ratio.' },
        pueDeductionPct: { type: 'NUMBER', description: 'Percentage removed for PUE if user gave a %.' },
        pueDeductionMw: { type: 'NUMBER', description: 'MW removed for PUE if user gave MW.' },
        slaAllowancePct: { type: 'NUMBER', description: 'Percentage removed for SLA / redundancy headroom (e.g. 10).' },
        nonComputeOverheadPct: { type: 'NUMBER', description: 'Optional explicit % removed for storage/network overhead (omit if user did not specify).' },
        workloadBucketsSpec: {
          type: 'STRING',
          description: 'Comma-separated workload bucket percentages exactly as user stated (e.g. "Use Cases:40, MaaS:30, GPUaaS:30"). Never rescale silently.',
        },
        acceleratorLabel: { type: 'STRING', description: 'Accelerator name (e.g. VR NVL4, NVL72, AMD MI455X, HGX B200).' },
        rackFormFactorLabel: { type: 'STRING', description: 'Rack form factor description.' },
        gpusPerRack: { type: 'NUMBER', description: 'Exact GPUs per rack specified by user (e.g. 100, 128, 72).' },
        kwPerRack: { type: 'NUMBER', description: 'Exact power per rack in kW specified by user (e.g. 265, 135, 65).' },
        kwPerGpu: { type: 'NUMBER', description: 'Optional exact kW per GPU if user gave per-GPU power instead of rack kW.' },
        summaryNote: { type: 'STRING', description: 'Optional concise note captured from user.' },
      },
    },
  },
  {
    name: 'run_step_by_step_calculation',
    description:
      'Executes and returns the exact Step 1..Step 6 Calculation Ledger once the user confirms inputs are complete OR explicitly asks to estimate missing defaults.',
    parameters: {
      type: 'OBJECT',
      properties: {
        applyExplicitAssumptions: {
          type: 'BOOLEAN',
          description: 'Set true ONLY if the user explicitly asked the system to fill/assume missing inputs.',
        },
      },
    },
  },
  {
    name: 'get_current_deal_state',
    description:
      'Reads the canonical on-screen deal memory, locked inputs, missing building blocks, and verified step-by-step calculation ledger. Call this anytime to recall earlier facts accurately.',
    parameters: {
      type: 'OBJECT',
      properties: {
        scope: {
          type: 'STRING',
          description: 'Use "full" to retrieve all locked building blocks, missing inputs, and step-by-step math.',
        },
      },
      required: ['scope'],
    },
  },
  {
    name: 'advance_or_refresh_screen',
    description:
      'Refreshes the screen from conversation, freezes requirements, steps or runs waves A through D, compiles CoS proposal, or switches stages.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          description: 'One of: refresh_screen, freeze_requirements, step_next_wave, run_all_waves, compile_cos_proposal, jump_to_stage.',
        },
        targetStage: {
          type: 'STRING',
          description: 'Optional stage when jumping: stage_1_reqs, stage_2_wave_a, stage_3_wave_b1, stage_4_wave_b2, stage_5_wave_c, stage_6_wave_d, stage_7_dossier.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'stage_mid_pursuit_change',
    description:
      'Stages a mid-pursuit Strategy, Requirement, or Design change with Principal Architect blast-radius preview.',
    parameters: {
      type: 'OBJECT',
      properties: {
        layer: { type: 'STRING', description: 'strategy, requirement, or design.' },
        title: { type: 'STRING', description: 'Short headline of the change.' },
        metricOrDetail: { type: 'STRING', description: 'Updated target metric or design detail.' },
      },
      required: ['layer', 'title'],
    },
  },
  {
    name: 'configure_network_fabric',
    description:
      'Configures Wave B2 (WBS-2.3) 4-plane network fabric, physical rack-to-rack cabling geometry, Copper (DAC/AEC) vs SMF Fiber policy, and North-South MMR bandwidth, immediately refreshing the cable diagram and returning exact switch, cable meter, copper/fiber split, optics, and kW telemetry.',
    parameters: {
      type: 'OBJECT',
      properties: {
        scaleOutTech: {
          type: 'STRING',
          description: 'infiniband_xdr_800g, spectrum_x_roce_800g, or roce_400g.',
        },
        oversubscriptionRatio: {
          type: 'NUMBER',
          description: '1 (1:1 non-blocking), 1.5, or 2 (2:1 oversubscribed).',
        },
        interconnectMedia: {
          type: 'STRING',
          description: 'auto_reach_hybrid, dac_copper_short, aec_active_copper, or osfp_dr8_optical.',
        },
        spinePlacement: {
          type: 'STRING',
          description: 'middle_of_row (shorter copper) or end_of_row.',
        },
        hostPortSpeedGbps: {
          type: 'NUMBER',
          description: 'Host NIC port speed in Gbps: 800 (1:1 native), 400 (2x400G breakout), or 200 (4x200G quad breakout).',
        },
        ewBreakoutMode: {
          type: 'STRING',
          description: 'auto_by_host_speed, 1_to_1_native, 2x400g_breakout, or 4x200g_breakout.',
        },
        switchCoolingClass: {
          type: 'STRING',
          description: 'dlc_liquid (inline inside DLC hall) or ac_air (places switch racks into separate AC Hall / CRAH per Playbook NET-02).',
        },
        rackPitchMeters: { type: 'NUMBER', description: 'Rack pitch width in meters (e.g. 0.9).' },
        overheadTrayDropMeters: { type: 'NUMBER', description: 'Overhead tray vertical rise+drop in meters (e.g. 3.6).' },
        racksPerRow: { type: 'NUMBER', description: 'Number of racks per row (e.g. 12).' },
        dedicatedStorageFabric: { type: 'BOOLEAN', description: 'True for dedicated Plane 2 Storage RDMA fabric.' },
        northSouthUplinkGbps: { type: 'NUMBER', description: 'North-South MMR uplink capacity in Gbps (e.g. 800, 1600).' },
      },
    },
  },
  {
    name: 'handoff_to_specialist',
    description:
      'Warm-transfers the live microphone and persona to a domain specialist (e.g. Network Architect, Compute Architect, Storage Architect, MDC & Site Architect) carrying full canonical deal memory.',
    parameters: {
      type: 'OBJECT',
      properties: {
        specialistQuery: {
          type: 'STRING',
          description: 'Specialist name or WBS code (e.g. "network", "compute", "storage", "mdc", "sovereignty", "research").',
        },
        briefNote: {
          type: 'STRING',
          description: 'Optional 1-sentence handoff context for the specialist.',
        },
      },
      required: ['specialistQuery'],
    },
  },
  {
    name: 'return_to_principal_advisor',
    description:
      'Hands the voice floor back from a specialist to the deal Principal Advisor while preserving all decisions made.',
    parameters: {
      type: 'OBJECT',
      properties: {
        handbackSummary: {
          type: 'STRING',
          description: '1-sentence summary of what was agreed with the specialist.',
        },
      },
      required: ['handbackSummary'],
    },
  },
  {
    name: 'enable_optional_specialist',
    description:
      'Explicitly activates or deactivates an on-demand optional specialist: Bespoke Research (WBS-1.1) or Sovereignty & Security Enclave (WBS-1.3). Call ONLY when the user asks for sovereign enclaves or bespoke research.',
    parameters: {
      type: 'OBJECT',
      properties: {
        specialistType: {
          type: 'STRING',
          description: 'sovereignty or research.',
        },
        enabled: { type: 'BOOLEAN', description: 'True to activate, false to return to dormant.' },
        bespokePrompt: {
          type: 'STRING',
          description: 'Specific research ask or sovereign enclave requirement stated by the user.',
        },
      },
      required: ['specialistType', 'enabled'],
    },
  },
  {
    name: 'reconcile_pue_choice',
    description:
      'Applies the user explicit PUE reconciliation decision when Site-Engineered Annual PUE differs from Expected/Contractual PUE: either keep_contractual or adopt_engineered.',
    parameters: {
      type: 'OBJECT',
      properties: {
        choice: {
          type: 'STRING',
          description: 'keep_contractual or adopt_engineered.',
        },
      },
      required: ['choice'],
    },
  },
  {
    name: 'recalculate_all_waves',
    description:
      'Flushes the pending System RAG change queue and recalculates all published specialist waves (A -> B1 -> B2 -> C -> D) in topological order back to GREEN Synced.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reason: {
          type: 'STRING',
          description: 'Brief reason for triggering cross-wave recalculation (e.g. "user requested sync").',
        },
      },
      required: ['reason'],
    },
  },
  {
    name: 'get_cable_and_transceiver_bom',
    description:
      'Returns the exact pricing-grade OEM cable length breakdown (1m, 2m, 3m, 5m, 7m, 10m, 15m, 20m, 30m, 50m) for Copper vs SMF Fiber, plus split Switch-Side (Finned) vs Host-Side (Flat-Top) optical transceivers, breakouts, and spares.',
    parameters: {
      type: 'OBJECT',
      properties: {
        planeFilter: {
          type: 'STRING',
          description: 'ALL, EW, STORAGE_RDMA, NS, or OOB.',
        },
      },
      required: ['planeFilter'],
    },
  },
  {
    name: 'configure_facility_layout',
    description:
      'Updates the shared PhysicalFacilityModel: enclosure mode (bnm_single_hall, bnm_separate_dlc_ac, mdc_isolated_containers, mdc_mated_multi_module), in-rack switch mounting (dedicated_network_racks, in_rack_oob_ns_tor, in_rack_dlc_l1_leaf), inter-hall corridor distance, hall length/width, or front/rear clearance.',
    parameters: {
      type: 'OBJECT',
      properties: {
        enclosureMode: {
          type: 'STRING',
          description: 'bnm_single_hall, bnm_separate_dlc_ac, mdc_isolated_containers, or mdc_mated_multi_module.',
        },
        inRackSwitchMode: {
          type: 'STRING',
          description: 'dedicated_network_racks, in_rack_oob_ns_tor, or in_rack_dlc_l1_leaf.',
        },
        interZoneCorridorMeters: {
          type: 'NUMBER',
          description: 'Inter-hall corridor or outdoor fiber bridge distance in meters (e.g. 25).',
        },
        hallLengthM: {
          type: 'NUMBER',
          description: 'DLC data hall length in meters.',
        },
        hallWidthM: {
          type: 'NUMBER',
          description: 'DLC data hall width in meters.',
        },
        frontRearClearanceM: {
          type: 'NUMBER',
          description: 'Front and rear service clearance per rack in meters (default 1.0).',
        },
        cduTopology: {
          type: 'STRING',
          description: 'integrated_in_rack (0 floor CDU racks), in_row_floor_cdu, or centralized_plant_skid.',
        },
        maxTrailerClass: {
          type: 'NUMBER',
          description: 'Max highway trailer class 1..4 capping shipped MDC container length/width (1=<=6.5m, 2=<=12.2x2.6m, 3=<=12.2x3.8m default, 4=<=15.0x4.5m).',
        },
      },
      required: ['enclosureMode'],
    },
  },
  {
    name: 'focus_engineering_view',
    description:
      'Immediately switches the user screen to the exact engineering view, diagram, SLD, UPS, container cutaway, water loop, VESDA fire/IBMS, PUE breakdown, 3D hall/container/yard, or specialist deep-dive being discussed. ALWAYS call proactively whenever the user mentions UPS, battery, switchgear, substation, transformer, SLD, diesel, water loop, pumps, tanks, piping, adiabatic, VESDA, Novec fire, IBMS, BMS, EPMS, CCTV, false floor, container, PUE, ASHRAE, 3D yard, zoom, or network topology.',
    parameters: {
      type: 'OBJECT',
      properties: {
        viewKey: {
          type: 'STRING',
          description:
            'One of: intake_brief, strategy_workload, compute_racks, network_2d, network_pod_cell_qa, network_3d, hall_2d, mdc_land_plan, container_underfloor, electrical_sld, thermal_water_loop, fire_vesda_ibms, pue_ashrae_calc, hall_3d_single_container, hall_3d_underfloor, hall_3d_electrical_yard, hall_3d_water_yard, hall_3d_dlc_hall, hall_3d_ac_hall, hall_3d_campus, hall_3d_zoom_in, hall_3d_zoom_out, commercials_stage, dossier_stage, specialist_math.',
        },
        containerIndex: {
          type: 'NUMBER',
          description: 'Optional 1-based container/module number (e.g. 1, 2, 3) when focusing an individual container.',
        },
        specialistId: {
          type: 'STRING',
          description: 'Optional specialist WBS/name if opening specialist_math deep dive (e.g. mdc, network, compute).',
        },
      },
      required: ['viewKey'],
    },
  },
  {
    name: 'get_infra_engineering_specs',
    description:
      'Universal on-demand deterministic spec reader across ALL 4 Infrastructure pillars: compute (WBS-2.1), storage (WBS-2.2 WEKA/VAST/Lustre/GPFS/Ceph, checkpoint burst GB/s, RDMA ports, licensing), network (WBS-2.3 switches, Pod/DF+, cable BOM), and mdc (WBS-3.1 SLD/UPS/diesel, water loop/pumps/tanks, VESDA/IBMS, acoustic shield dBA, container under-floor). Auto-switches screen to the exact view.',
    parameters: {
      type: 'OBJECT',
      properties: {
        domain: {
          type: 'STRING',
          description: 'One of: compute, storage, network, mdc.',
        },
        topic: {
          type: 'STRING',
          description: 'Optional sub-topic (e.g. ups_sld_diesel, water_loop_pue, vesda_fire_ibms, acoustic_shield, container_underfloor, all).',
        },
      },
      required: ['domain'],
    },
  },
  {
    name: 'get_mdc_engineering_specs',
    description:
      'Reads exact deterministic MDC/DC engineering specifications on demand for UPS/Battery/Switchgear/SLD/Diesel, Water Loop/Pumps/Tanks/Piping, VESDA Fire/Novec 1230/IBMS/EPMS/Security, or Container Structure/Under-False-Floor. Call before answering deep MDC technical probes.',
    parameters: {
      type: 'OBJECT',
      properties: {
        topic: {
          type: 'STRING',
          description: 'One of: ups_sld_diesel, water_loop_pue, vesda_fire_ibms, container_underfloor, all.',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'control_3d_camera',
    description:
      'Guides the 3D Data Center / MDC camera interactively based on user demand: zoom_in, zoom_out, single_container (with containerIndex), under_floor, dlc, ac, yard_electrical, yard_cooling, or campus_fit.',
    parameters: {
      type: 'OBJECT',
      properties: {
        action: {
          type: 'STRING',
          description: 'One of: zoom_in, zoom_out, single_container, under_floor, dlc, ac, yard_electrical, yard_cooling, campus_fit.',
        },
        containerIndex: {
          type: 'NUMBER',
          description: 'Optional 1-based container number when inspecting an individual container.',
        },
      },
      required: ['action'],
    },
  },
];

export default function App() {
  const initialPrefs = useMemo(() => loadShellPreferences(), []);

  const [session, setSession] = useState<ShellAuthSession | null>(() => getActiveShellSession());
  const [extConfig, setExtConfig] = useState<ExternalAppConfig | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Shell & Theme State (Strictly isolated from Workspace logic!)
  const [canvasTheme, setCanvasTheme] = useState<CanvasSurfaceThemeId>(initialPrefs.canvasTheme);
  const [dealViewMode, setDealViewMode] = useState<DealViewMode>(initialPrefs.dealViewMode);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(initialPrefs.dockCollapsed);
  const [liveLlmMode, setLiveLlmMode] = useState<boolean>(initialPrefs.liveLlmMode);
  const [roomAcousticsMode, setRoomAcousticsMode] = useState<RoomAcousticsMode>(
    initialPrefs.roomAcousticsMode || 'speakerphone_guarded'
  );
  const [logos, setLogos] = useState<Partial<Record<BrandLogoSlot, StoredBrandLogo>>>(() =>
    loadBrandLogos('anchor')
  );

  // Modals & Drawers
  const [openDrawer, setOpenDrawer] = useState<'none' | 'vault' | 'deals' | 'memory' | 'gate3'>('none');
  const [vaultInitialTab, setVaultInitialTab] = useState<KoshDrawerTabId>('vault');
  const [advisorModalOpen, setAdvisorModalOpen] = useState<boolean>(false);
  const [catalogModalOpen, setCatalogModalOpen] = useState<boolean>(false);
  const [playbooksModalOpen, setPlaybooksModalOpen] = useState<boolean>(false);
  const [teamRosterModalOpen, setTeamRosterModalOpen] = useState<boolean>(false);
  const [playbook, setPlaybook] = useState<AnchorPlaybookSet>(() => loadSavedPlaybookSet());
  const [specialistOverrides, setSpecialistOverrides] = useState<SpecialistRosterOverrideMap>(() =>
    loadSavedSpecialistOverrides()
  );
  const [vaultKeyPromptVisible, setVaultKeyPromptVisible] = useState<boolean>(false);
  const [vaultTick, setVaultTick] = useState<number>(0);

  // Platform Singletons
  const driver = useMemo(
    () => createPersistenceDriver('indexeddb', { indexedDbName: 'anchor_gate4_store' }),
    []
  );
  const vault = useMemo(() => new KoshVaultBridge({ walletCapUsd: 10 }), []);
  const decision2 = useMemo(
    () => new Decision2Adapter({ vaultManager: vault, appId: 'anchor' }),
    [vault]
  );
  const memory = useMemo(() => new ScopedMemoryManager(driver), [driver]);

  // Live Duplex Voice Adapter Setup
  const [liveSnap, setLiveSnap] = useState<LiveSessionSnapshot | null>(null);
  const liveSnapRef = useRef<LiveSessionSnapshot | null>(null);
  liveSnapRef.current = liveSnap;
  const micBarDomRef = useRef<HTMLDivElement>(null);

  const voiceRuntime = useMemo(
    () =>
      new VoiceAgentRuntime({
        vaultManager: vault,
        appId: 'anchor',
        initialPersona: GLOBAL_PERSONA_REGISTRY[0],
        toolDeclarations: ANCHOR_LIVE_TOOLS,
        initialAcousticsMode: roomAcousticsMode,
        transcriptNormalizer: (raw, spk) =>
          vault.normalizeTranscriptTurnToEnglish(raw, spk),
      }),
    [vault]
  );
  const liveVoice = useMemo(() => voiceRuntime.getUnderlyingAdapter(), [voiceRuntime]);

  // Catalog & Memory Ledgers (Retained for Phase B integration!)
  const [catalog, setCatalog] = useState<MasterCatalog>(STARTER_MASTER_CATALOG);
  const catalogRef = useRef<MasterCatalog>(STARTER_MASTER_CATALOG);
  catalogRef.current = catalog;
  const [catalogHistory, setCatalogHistory] = useState<MasterCatalog[]>([]);
  const [globalMemoryEntries, setGlobalMemoryEntries] = useState<MemoryEntry[]>([]);
  const [dealMemoryEntries, setDealMemoryEntries] = useState<MemoryEntry[]>([]);
  const [manualRuleDraft, setManualRuleDraft] = useState<string>('');
  const [driveDeals, setDriveDeals] = useState<DriveDealSummary[]>([]);
  const [driveStatus, setDriveStatus] = useState<string>('');
  const [gate3Results, setGate3Results] = useState<Array<{ name: string; ok: boolean; detail: string }>>([]);

  // Per-Deal Principal Agent Profile (persisted per deal + cached as default for new blank deals)
  const initialAdvisorProfile = useMemo(() => loadSavedLastAdvisorProfile(), []);
  const [advisorProfile, setAdvisorProfile] = useState<DealAdvisorProfileConfig>(
    initialAdvisorProfile
  );
  const advisorProfileRef = useRef<DealAdvisorProfileConfig>(advisorProfile);
  advisorProfileRef.current = advisorProfile;

  // Clean Blank Deal as Default Fresh Session (zero pre-baked archetype distortion!)
  const initialDefaultWs = useMemo(
    () => createBlankDealWorkspace('Untitled Pursuit', initialAdvisorProfile),
    [initialAdvisorProfile]
  );
  const [activeDealId, setActiveDealId] = useState<string>('deal-blank-1');
  const activeDealIdRef = useRef<string>('deal-blank-1');
  activeDealIdRef.current = activeDealId;

  const [localDealRegistry, setLocalDealRegistry] = useState<LocalDealRegistryRecord>(() => ({
    activeDealId: 'deal-blank-1',
    entries: [
      {
        meta: {
          dealId: 'deal-blank-1',
          dealName: initialDefaultWs.branches[0].strategy.clientName,
          scenarioId: initialDefaultWs.scenarioId,
          advisorName: resolveEffectivePersonaAndLocale(initialAdvisorProfile, 'Guwahati').persona.name,
          updatedAt: new Date().toISOString(),
          pursuitVersionTag: initialDefaultWs.branches[0].pursuitVersionTag,
          branchCount: initialDefaultWs.branches.length,
        },
        workspace: initialDefaultWs,
      },
    ],
  }));

  // Safe In-App Navigation Stack + Graceful Exit Confirmation Modal State
  const [activeStageId, setActiveStageId] = useState<StageViewId>('stage_1_reqs');
  const [activeViewRequest, setActiveViewRequest] = useState<{ viewKey: string; containerIndex?: number; nonce: number } | null>(null);
  const [activeViewportSummary, setActiveViewportSummary] = useState<string>('Stage 1 Brief & Reqs');
  const activeViewportSummaryRef = useRef<string>('Stage 1 Brief & Reqs');
  activeViewportSummaryRef.current = activeViewportSummary;
  const introducedAgentsRef = useRef<Set<string>>(new Set());
  const lastAutoRoutedKeyRef = useRef<{ key: string; atMs: number }>({ key: '', atMs: 0 });
  const [inspectingAgentId, setInspectingAgentId] = useState<SpecialistAgentId | null>(null);
  const [navStack, setNavStack] = useState<InAppViewPoint[]>([]);
  const [exitConfirmOpen, setExitConfirmOpen] = useState<boolean>(false);
  const allowBrowserExitRef = useRef<boolean>(false);
  const localDealRegistryRef = useRef<LocalDealRegistryRecord>(localDealRegistry);
  localDealRegistryRef.current = localDealRegistry;

  const [workspace, setWorkspace] = useState<PursuitWorkspaceState>(initialDefaultWs);
  const workspaceRef = useRef<PursuitWorkspaceState>(workspace);
  workspaceRef.current = workspace;
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [busyTurn, setBusyTurn] = useState<boolean>(false);
  const [screenSyncStatus, setScreenSyncStatus] = useState<string | null>(null);
  const [syncingScreen, setSyncingScreen] = useState<boolean>(false);

  const activeBranch = useMemo(
    () =>
      workspace.branches.find((b) => b.branchId === workspace.activeBranchId) ??
      workspace.branches[0],
    [workspace]
  );

  const activeScenarioDef = useMemo(
    () =>
      PURSUIT_SCENARIOS.find((s) => s.id === workspace.scenarioId) ??
      PURSUIT_SCENARIOS[0],
    [workspace.scenarioId]
  );

  const systemRag = useMemo(
    () => evaluateSystemSyncRag(activeBranch, playbook),
    [activeBranch, playbook]
  );

  const resolvedAdvisor = useMemo(
    () => resolveEffectivePersonaAndLocale(advisorProfile, 'Guwahati'),
    [advisorProfile]
  );
  const [activeVoiceSpecialistId, setActiveVoiceSpecialistId] =
    useState<SpecialistAgentId | null>(null);
  const activeGeo = resolvedAdvisor.geo;
  const advisorCfg = resolvedAdvisor.profile;
  const activeCountryCode = advisorCfg.countryCode || activeGeo.shortTag || 'IN';
  const principalPersona = resolvedAdvisor.persona;
  const persona = useMemo(
    () =>
      activeVoiceSpecialistId
        ? buildSpecialistVoicePersona(
            activeVoiceSpecialistId,
            principalPersona,
            specialistOverrides,
            activeCountryCode
          )
        : principalPersona,
    [activeCountryCode, activeVoiceSpecialistId, principalPersona, specialistOverrides]
  );
  const activeSpecialistMeta = activeVoiceSpecialistId
    ? SPECIALIST_VOICE_PROFILES[activeVoiceSpecialistId]
    : null;

  const vaultSnap = useMemo(() => {
    void vaultTick;
    return vault.getSnapshot();
  }, [vault, vaultTick]);

  // Persist shell UI preferences
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const prefs: SavedShellPreferences = {
        canvasTheme,
        dealViewMode,
        dockCollapsed,
        liveLlmMode,
        roomAcousticsMode,
      };
      window.localStorage.setItem(SHELL_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [canvasTheme, dealViewMode, dockCollapsed, liveLlmMode, roomAcousticsMode]);

  useEffect(() => {
    applyMultiCanvasThemeToDom(canvasTheme, dealViewMode === 'external');
  }, [canvasTheme, dealViewMode]);

  useEffect(() => {
    fetch('./anchor-config.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) setExtConfig(cfg as ExternalAppConfig);
      })
      .catch(() => {});
  }, []);

  // Hydrate Multi-Deal Local Registry (with backward-compatible single-workspace migration)
  useEffect(() => {
    Promise.all([
      driver.get<LocalDealRegistryRecord>(PURSUIT_STORE_COLLECTION, LOCAL_DEAL_REGISTRY_ID).catch(() => null),
      driver.get<PursuitWorkspaceState>(PURSUIT_STORE_COLLECTION, ACTIVE_PURSUIT_RECORD_ID).catch(() => null),
    ])
      .then(([regRec, legacyRec]) => {
        if (regRec?.data && Array.isArray(regRec.data.entries) && regRec.data.entries.length > 0) {
          const hydratedEntries = regRec.data.entries.map((entry) => ({
            meta: entry.meta,
            workspace: hydrateWorkspaceBackwardCompat(entry.workspace),
          }));
          const activeEntry =
            hydratedEntries.find((e) => e.meta.dealId === regRec.data.activeDealId) ??
            hydratedEntries[0];
          const nextReg: LocalDealRegistryRecord = {
            activeDealId: activeEntry.meta.dealId,
            entries: hydratedEntries,
          };
          localDealRegistryRef.current = nextReg;
          setLocalDealRegistry(nextReg);
          activeDealIdRef.current = activeEntry.meta.dealId;
          setActiveDealId(activeEntry.meta.dealId);
          workspaceRef.current = activeEntry.workspace;
          setWorkspace(activeEntry.workspace);
          if (activeEntry.workspace.advisorProfile) {
            advisorProfileRef.current = activeEntry.workspace.advisorProfile;
            setAdvisorProfile(activeEntry.workspace.advisorProfile);
          }
          if (Array.isArray(activeEntry.workspace.savedVoiceTranscript)) {
            voiceRuntime.restoreDealSessionHistory(activeEntry.workspace.savedVoiceTranscript, false);
          }
          const initialCp = loadConversationCheckpoint(
            activeEntry.meta.dealId,
            activeEntry.workspace.cumulativeMemorySummary,
            activeEntry.workspace.savedVoiceTranscript,
            activeEntry.workspace.branches[0]?.commentary
          );
          if (initialCp) {
            introducedAgentsRef.current = new Set(initialCp.alreadyIntroducedAgents);
          }
        } else if (legacyRec?.data && Array.isArray(legacyRec.data.branches) && legacyRec.data.branches.length > 0) {
          const hydrated = hydrateWorkspaceBackwardCompat(legacyRec.data);
          const migratedReg: LocalDealRegistryRecord = {
            activeDealId: 'deal-default-1',
            entries: [
              {
                meta: {
                  dealId: 'deal-default-1',
                  dealName: hydrated.branches[0].strategy.clientName,
                  scenarioId: hydrated.scenarioId,
                  updatedAt: new Date().toISOString(),
                  pursuitVersionTag: hydrated.branches[0].pursuitVersionTag,
                  branchCount: hydrated.branches.length,
                },
                workspace: hydrated,
              },
            ],
          };
          localDealRegistryRef.current = migratedReg;
          setLocalDealRegistry(migratedReg);
          workspaceRef.current = hydrated;
          setWorkspace(hydrated);
          if (hydrated.advisorProfile) {
            advisorProfileRef.current = hydrated.advisorProfile;
            setAdvisorProfile(hydrated.advisorProfile);
          }
        }
      })
      .finally(() => setIsHydrated(true));

    driver
      .get<MasterCatalog>('catalogs', 'active_master_catalog_v3')
      .then((rec) => {
        if (rec?.data) {
          const merged = upgradeAndMergeCatalog(rec.data);
          catalogRef.current = merged;
          setCatalog(merged);
        }
      })
      .catch(() => {});
  }, [driver]);

  const persistRegistryAndWorkspace = useCallback(
    (nextReg: LocalDealRegistryRecord, nextWs: PursuitWorkspaceState, markClean = false) => {
      localDealRegistryRef.current = nextReg;
      setLocalDealRegistry(nextReg);
      activeDealIdRef.current = nextReg.activeDealId;
      setActiveDealId(nextReg.activeDealId);
      workspaceRef.current = nextWs;
      setWorkspace(nextWs);
      setIsDirty(!markClean);
      if (markClean) {
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
      void driver
        .upsert<LocalDealRegistryRecord>(PURSUIT_STORE_COLLECTION, LOCAL_DEAL_REGISTRY_ID, nextReg)
        .catch(() => {});
      void driver
        .upsert<PursuitWorkspaceState>(PURSUIT_STORE_COLLECTION, ACTIVE_PURSUIT_RECORD_ID, nextWs)
        .catch(() => {});
    },
    [driver]
  );

  const persistWorkspace = useCallback(
    (nextWs: PursuitWorkspaceState, markClean = false) => {
      const curReg = localDealRegistryRef.current;
      const curId = activeDealIdRef.current;
      const activeB =
        nextWs.branches.find((b) => b.branchId === nextWs.activeBranchId) ?? nextWs.branches[0];
      const effectiveProfile = nextWs.advisorProfile ?? advisorProfileRef.current;
      const stampedWs: PursuitWorkspaceState = {
        ...nextWs,
        advisorProfile: effectiveProfile,
      };
      const resolvedName = resolveEffectivePersonaAndLocale(effectiveProfile, 'Guwahati').persona.name;
      const nowIso = new Date().toISOString();
      const exists = curReg.entries.some((e) => e.meta.dealId === curId);
      const updatedEntries = exists
        ? curReg.entries.map((e) =>
            e.meta.dealId === curId
              ? {
                  meta: {
                    ...e.meta,
                    dealName: (!e.meta.dealName || e.meta.dealName === 'Untitled Pursuit' || e.meta.dealName === 'New Customer Pursuit') ? activeB.strategy.clientName : e.meta.dealName,
                    scenarioId: stampedWs.scenarioId,
                    advisorName: resolvedName,
                    updatedAt: nowIso,
                    pursuitVersionTag: activeB.pursuitVersionTag,
                    branchCount: stampedWs.branches.length,
                  },
                  workspace: stampedWs,
                }
              : e
          )
        : [
            {
              meta: {
                dealId: curId,
                dealName: activeB.strategy.clientName,
                scenarioId: stampedWs.scenarioId,
                advisorName: resolvedName,
                updatedAt: nowIso,
                pursuitVersionTag: activeB.pursuitVersionTag,
                branchCount: stampedWs.branches.length,
              },
              workspace: stampedWs,
            },
            ...curReg.entries,
          ];
      persistRegistryAndWorkspace(
        { activeDealId: curId, entries: updatedEntries },
        stampedWs,
        markClean
      );
    },
    [persistRegistryAndWorkspace]
  );

  const mutateActiveBranch = useCallback(
    (updater: (current: PursuitBranchPayload) => PursuitBranchPayload) => {
      const curWs = workspaceRef.current;
      const nextBranches = curWs.branches.map((b) =>
        b.branchId === curWs.activeBranchId ? updater(b) : b
      );
      persistWorkspace({ ...curWs, branches: nextBranches }, false);
    },
    [persistWorkspace]
  );


  const updateDealAdvisorProfile = useCallback(
    (updater: (prev: DealAdvisorProfileConfig) => DealAdvisorProfileConfig) => {
      const nextProfile = updater(advisorProfileRef.current);
      advisorProfileRef.current = nextProfile;
      setAdvisorProfile(nextProfile);
      saveLastAdvisorProfile(nextProfile);
      const curWs = workspaceRef.current;
      persistWorkspace({ ...curWs, advisorProfile: nextProfile }, false);
    },
    [persistWorkspace]
  );

  const openDealById = useCallback(
    (dealId: string) => {
      const entry = localDealRegistryRef.current.entries.find((e) => e.meta.dealId === dealId);
      if (!entry) return;
      const hydratedWs = hydrateWorkspaceBackwardCompat(entry.workspace);
      if (hydratedWs.advisorProfile) {
        advisorProfileRef.current = hydratedWs.advisorProfile;
        setAdvisorProfile(hydratedWs.advisorProfile);
      }
      setActiveVoiceSpecialistId(null);
      const savedCp = loadConversationCheckpoint(activeDealIdRef.current, workspaceRef.current.cumulativeMemorySummary);
      introducedAgentsRef.current = new Set(savedCp?.alreadyIntroducedAgents || []);
      setScreenSyncStatus(null);
      setDriveStatus('');
      setDealMemoryEntries([]);
      persistRegistryAndWorkspace(
        { ...localDealRegistryRef.current, activeDealId: dealId },
        hydratedWs,
        true
      );
      const targetBranch =
        hydratedWs.branches.find((b) => b.branchId === hydratedWs.activeBranchId) ??
        hydratedWs.branches[0];
      const targetDigest = buildLiveTelemetryDigest(targetBranch, 'stage_1_reqs');
      const targetMemory = buildCanonicalDealMemoryPacket({
        branch: targetBranch,
        activeStageLabel: 'stage_1_reqs',
        globalRules: globalMemoryEntries,
        dealNotes: [],
        savedTranscript: hydratedWs.savedVoiceTranscript,
        cumulativeSummary: hydratedWs.cumulativeMemorySummary,
      });
      voiceRuntime.restoreDealSessionHistory(
        hydratedWs.savedVoiceTranscript || [],
        true,
        targetDigest,
        targetMemory
      );
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
      setNavStack([]);
      setOpenDrawer('none');
    },
    [globalMemoryEntries, persistRegistryAndWorkspace, voiceRuntime]
  );

  const createNewBlankDeal = useCallback(
    (customName?: string, customMandateTitle?: string): PursuitWorkspaceState => {
      const currentProfile = advisorProfileRef.current;
      const freshWs = createBlankDealWorkspace(customName, currentProfile);
      if (customMandateTitle && customMandateTitle.trim()) {
        freshWs.branches[0].strategy.mandateTitle = customMandateTitle.trim();
      }
      const newId = `deal-${Date.now().toString(36)}`;
      const nowIso = new Date().toISOString();
      const agentName = resolveEffectivePersonaAndLocale(currentProfile, 'Guwahati').persona.name;
      // Prune untouched empty blank deals so ghost duplicate sessions never pile up!
      const keptPrevious = localDealRegistryRef.current.entries.filter(
        (e) => !isUntouchedBlankDealEntry(e)
      );
      const nextReg: LocalDealRegistryRecord = {
        activeDealId: newId,
        entries: [
          {
            meta: {
              dealId: newId,
              dealName: freshWs.branches[0].strategy.clientName,
              scenarioId: freshWs.scenarioId,
              advisorName: agentName,
              updatedAt: nowIso,
              pursuitVersionTag: freshWs.branches[0].pursuitVersionTag,
              branchCount: freshWs.branches.length,
            },
            workspace: freshWs,
          },
          ...keptPrevious,
        ],
      };
      setActiveVoiceSpecialistId(null);
      introducedAgentsRef.current = new Set();
      setScreenSyncStatus(null);
      setDriveStatus('');
      setDealMemoryEntries([]);
      persistRegistryAndWorkspace(nextReg, freshWs, true);
      const freshDigest = buildLiveTelemetryDigest(freshWs.branches[0], 'stage_1_reqs');
      const freshMemory = buildCanonicalDealMemoryPacket({
        branch: freshWs.branches[0],
        activeStageLabel: 'stage_1_reqs',
        globalRules: globalMemoryEntries,
        dealNotes: [],
        savedTranscript: [],
      });
      voiceRuntime.restoreDealSessionHistory([], true, freshDigest, freshMemory);
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
      setNavStack([]);
      setOpenDrawer('none');
      return freshWs;
    },
    [globalMemoryEntries, persistRegistryAndWorkspace, voiceRuntime]
  );

  const createDealFromSampleTemplate = useCallback(
    (scenarioId: string, customName?: string) => {
      const def = PURSUIT_SCENARIOS.find((s) => s.id === scenarioId) ?? PURSUIT_SCENARIOS[0];
      const currentProfile = advisorProfileRef.current;
      const freshWs = def.buildWorkspace();
      freshWs.advisorProfile = JSON.parse(JSON.stringify(currentProfile)) as DealAdvisorProfileConfig;
      if (customName) {
        freshWs.branches[0].strategy.clientName = customName;
      }
      const newId = `deal-${Date.now().toString(36)}`;
      const nowIso = new Date().toISOString();
      const agentName = resolveEffectivePersonaAndLocale(currentProfile, 'Guwahati').persona.name;
      const keptPrevious = localDealRegistryRef.current.entries.filter(
        (e) => !isUntouchedBlankDealEntry(e)
      );
      const nextReg: LocalDealRegistryRecord = {
        activeDealId: newId,
        entries: [
          {
            meta: {
              dealId: newId,
              dealName: freshWs.branches[0].strategy.clientName,
              scenarioId: freshWs.scenarioId,
              advisorName: agentName,
              updatedAt: nowIso,
              pursuitVersionTag: freshWs.branches[0].pursuitVersionTag,
              branchCount: freshWs.branches.length,
            },
            workspace: freshWs,
          },
          ...keptPrevious,
        ],
      };
      setActiveVoiceSpecialistId(null);
      introducedAgentsRef.current = new Set();
      setScreenSyncStatus(null);
      setDriveStatus('');
      setDealMemoryEntries([]);
      persistRegistryAndWorkspace(nextReg, freshWs, true);
      const freshDigest = buildLiveTelemetryDigest(freshWs.branches[0], 'stage_1_reqs');
      const freshMemory = buildCanonicalDealMemoryPacket({
        branch: freshWs.branches[0],
        activeStageLabel: 'stage_1_reqs',
        globalRules: globalMemoryEntries,
        dealNotes: [],
        savedTranscript: [],
      });
      voiceRuntime.restoreDealSessionHistory([], true, freshDigest, freshMemory);
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
      setNavStack([]);
      setOpenDrawer('none');
    },
    [globalMemoryEntries, persistRegistryAndWorkspace, voiceRuntime]
  );

  const handleNavigateView = useCallback(
    (nextStageId: StageViewId, nextInspectingAgentId: SpecialistAgentId | null) => {
      if (nextStageId === activeStageId && nextInspectingAgentId === inspectingAgentId) return;
      setNavStack((prev) => [
        ...prev.slice(-19),
        { stageId: activeStageId, inspectingAgentId },
      ]);
      setActiveStageId(nextStageId);
      setInspectingAgentId(nextInspectingAgentId);
      if (typeof window !== 'undefined') {
        try {
          window.history.pushState(
            { anchorInApp: true, stageId: nextStageId, inspectingAgentId: nextInspectingAgentId },
            ''
          );
        } catch {
          // ignore
        }
      }
    },
    [activeStageId, inspectingAgentId]
  );

  const handleNavigateHome = useCallback(() => {
    setOpenDrawer('none');
    setCatalogModalOpen(false);
    setAdvisorModalOpen(false);
    setExitConfirmOpen(false);
    if (activeStageId !== 'stage_1_reqs' || inspectingAgentId !== null) {
      setNavStack([]);
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
    }
  }, [activeStageId, inspectingAgentId]);

  const handleNavigateBack = useCallback((): boolean => {
    if (advisorModalOpen) {
      setAdvisorModalOpen(false);
      return true;
    }
    if (catalogModalOpen) {
      setCatalogModalOpen(false);
      return true;
    }
    if (openDrawer !== 'none') {
      setOpenDrawer('none');
      return true;
    }
    if (inspectingAgentId !== null) {
      setInspectingAgentId(null);
      return true;
    }
    if (navStack.length > 0) {
      const prev = navStack[navStack.length - 1];
      setNavStack((s) => s.slice(0, -1));
      setActiveStageId(prev.stageId);
      setInspectingAgentId(prev.inspectingAgentId);
      return true;
    }
    if (activeStageId !== 'stage_1_reqs') {
      setActiveStageId('stage_1_reqs');
      return true;
    }
    return false;
  }, [activeStageId, advisorModalOpen, catalogModalOpen, inspectingAgentId, navStack, openDrawer, playbooksModalOpen, teamRosterModalOpen]);

  const handleNavigateBackRef = useRef(handleNavigateBack);
  handleNavigateBackRef.current = handleNavigateBack;

  // Browser / OS Back Button Guard: steps backward inside Anchor; prompts gracefully at root instead of killing app!
  useEffect(() => {
    if (typeof window === 'undefined' || !session) return;
    try {
      window.history.replaceState({ anchorRoot: true }, '');
      window.history.pushState({ anchorSentinel: true }, '');
    } catch {
      // ignore
    }

    const onPopState = () => {
      if (allowBrowserExitRef.current) return;
      const handledInside = handleNavigateBackRef.current();
      if (!handledInside) {
        setExitConfirmOpen(true);
      }
      // Re-arm root guard asynchronously so Chrome/PWA history stack never corrupts
      setTimeout(() => {
        if (!allowBrowserExitRef.current) {
          try {
            window.history.pushState({ anchorSentinel: true }, '');
          } catch {
            // ignore
          }
        }
      }, 0);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [session]);

  // Tab Close / Reload Graceful Exit Guard whenever unsaved changes or live voice are active
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (allowBrowserExitRef.current) return;
      if (isDirty || liveSnapRef.current?.connected) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const refreshMemoryLedgers = useCallback(
    async (scopeId: string) => {
      const [dealItems, globalItems] = await Promise.all([
        memory.listLedger(scopeId, { includeSuperseded: true, visibility: 'all' }),
        memory.listLedger(GLOBAL_ARCHITECT_MEMORY_SCOPE, { includeSuperseded: false, visibility: 'all' }),
      ]);
      setDealMemoryEntries(dealItems);
      setGlobalMemoryEntries(globalItems);
    },
    [memory]
  );

  useEffect(() => {
    void refreshMemoryLedgers(activeDealId);
  }, [activeDealId, refreshMemoryLedgers]);


  useEffect(() => {
    return liveVoice.subscribe((s) => setLiveSnap(s));
  }, [liveVoice]);

  useEffect(() => {
    return liveVoice.subscribeMicLevel((lvl) => {
      if (micBarDomRef.current) {
        micBarDomRef.current.style.width = `${Math.max(6, Math.round(lvl * 100))}%`;
      }
    });
  }, [liveVoice]);

  useEffect(() => {
    if (!isHydrated) return;
    voiceRuntime.updateSettings({
      persona,
      driverId: vaultSnap.activeVoiceDriver,
      roomAcousticsMode,
    });
  }, [voiceRuntime, persona, vaultSnap.activeVoiceDriver, roomAcousticsMode, isHydrated]);

  const getLatestActiveBranch = (): PursuitBranchPayload => {
    const ws = workspaceRef.current;
    return ws.branches.find((b) => b.branchId === ws.activeBranchId) ?? ws.branches[0];
  };

  const syncDealNameInRegistry = useCallback(
    (clientName?: string) => {
      if (!clientName || !clientName.trim()) return;
      const cleanName = clientName.trim();
      const curReg = localDealRegistryRef.current;
      const curId = activeDealIdRef.current;
      const syncedReg: LocalDealRegistryRecord = {
        ...curReg,
        entries: curReg.entries.map((e) =>
          e.meta.dealId === curId
            ? { ...e, meta: { ...e.meta, dealName: cleanName }, workspace: workspaceRef.current }
            : e
        ),
      };
      persistRegistryAndWorkspace(syncedReg, workspaceRef.current, false);
    },
    [persistRegistryAndWorkspace]
  );

  const flashScreenSyncBadge = useCallback((msg: string) => {
    setScreenSyncStatus(msg);
  }, []);

  const persistVoiceTranscriptForActiveDeal = useCallback(() => {
    const turns = (liveSnapRef.current?.recentTranscript || []).filter((t) => !t.silent).slice(-50);
    if (turns.length === 0) return;
    const curWs = workspaceRef.current;
    const curBranch =
      curWs.branches.find((b) => b.branchId === curWs.activeBranchId) ?? curWs.branches[0];
    const ledgerEval = curBranch.intakeLedger
      ? evaluateCalculationLedger(curBranch.intakeLedger)
      : null;
    const summaryText =
      ledgerEval && ledgerEval.gateStatus === 'calculated' && ledgerEval.computed
        ? `Locked ${curBranch.intakeLedger?.totalFacilityMw} MW @ ${curBranch.intakeLedger?.locationCity || 'Site'} -> ${ledgerEval.computed.wholeRacks} racks, ${ledgerEval.computed.totalGpus} GPUs.`
        : ledgerEval
          ? `Intake in progress (${6 - ledgerEval.missingBlocks.length}/6 building blocks locked).`
          : curBranch.strategy.narrativeVision;

    persistWorkspace(
      {
        ...curWs,
        savedVoiceTranscript: turns,
        cumulativeMemorySummary: summaryText,
      },
      false
    );
  }, [persistWorkspace]);

  const syncScreenFromConversation = useCallback(
    async (utteranceOverride?: string) => {
      if (syncingScreen) return;
      setSyncingScreen(true);
      try {
        const curBranch = getLatestActiveBranch();
        const latestUserText =
          (utteranceOverride || '').trim() ||
          (liveSnapRef.current?.recentTranscript || [])
            .filter((t) => !t.silent && t.speaker === 'user')
            .slice(-2)
            .map((t) => t.text)
            .join('\n') ||
          curBranch.commentary
            .filter((c) => c.kind === 'user_turn')
            .slice(-2)
            .map((c) => c.message)
            .join('\n');

        if (!latestUserText.trim()) {
          flashScreenSyncBadge('Intake checklist is up to date.');
          return;
        }

        // Layer B: Fast Kosh Slot-2 Monotonic JSON Extractor (fed current locked state so it NEVER wipes earlier facts!)
        if (vault.isVaultUnlocked()) {
          const curDigest = buildLiveTelemetryDigest(curBranch, activeStageId);
          const rawJson = await vault.runDeepSynthesis({
            appId: 'anchor',
            dealId: activeDealIdRef.current,
            agentRole: 'Intake Ledger Extractor',
            slot: 'decision_triage',
            temperature: 0.0,
            maxOutputTokens: 340,
            systemPrompt: KOSH_STATE_EXTRACTOR_SYSTEM_PROMPT,
            userPrompt: `Already Locked State:\n${curDigest}\n\nLatest User Turn:\n${latestUserText}`,
          });

          if (rawJson) {
            setVaultTick((t) => t + 1);
            const parsedObj = parseKoshExtractedStateJson(rawJson);
            if (parsedObj && Object.keys(parsedObj).length > 0) {
              const { ledgerPatch, shouldApplyAssumptions, requirementNote } =
                parseStructuredIntakeToolArgs(parsedObj);
              const fieldCount =
                Object.keys(ledgerPatch).length + (shouldApplyAssumptions ? 1 : 0);

              if (fieldCount > 0 || requirementNote) {
                mutateActiveBranch((b) => {
                  let next = updateIntakeLedgerAndSync(b, ledgerPatch, {
                    provenance: 'user_locked',
                    applyExplicitAssumptions: shouldApplyAssumptions,
                  });
                  if (
                    requirementNote &&
                    !next.requirements.some(
                      (r) => r.statement.toLowerCase() === requirementNote.toLowerCase()
                    )
                  ) {
                    next.requirements = next.requirements.concat([
                      {
                        reqId: `REQ-00${next.requirements.length + 1}`,
                        category: 'strategy',
                        title: 'Captured AI Factory Constraint',
                        statement: requirementNote,
                        targetMetric: requirementNote.slice(0, 42),
                        provenance: 'confirmed_user',
                        assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_7_mdc'],
                        version: 1,
                        updatedAt: new Date().toISOString(),
                      },
                    ]);
                    next = syncRequirementsIntoAgentMemory(next);
                  }
                  return next;
                });

                const afterB = getLatestActiveBranch();
                if (afterB.intakeLedger?.clientName) {
                  syncDealNameInRegistry(afterB.intakeLedger.clientName);
                }
                persistVoiceTranscriptForActiveDeal();
                const afterEval = afterB.intakeLedger
                  ? evaluateCalculationLedger(afterB.intakeLedger)
                  : null;
                flashScreenSyncBadge(
                  afterEval?.gateStatus === 'calculated' && afterEval.computed
                    ? `✓ Calculated: ${afterEval.computed.wholeRacks} Racks · ${afterEval.computed.totalGpus.toLocaleString()} GPUs`
                    : `✓ Locked ${fieldCount} input(s) · ${afterEval?.missingBlocks.length ?? 0} building block(s) remaining`
                );
                return;
              }
            }
          }
        }

        // Layer A Fallback: Deterministic 6-block extractor
        mutateActiveBranch((b) => processUnstructuredCommentaryTurn(b, latestUserText));
        const afterB = getLatestActiveBranch();
        syncDealNameInRegistry(afterB.strategy.clientName);
        persistVoiceTranscriptForActiveDeal();
        const afterEval = afterB.intakeLedger ? evaluateCalculationLedger(afterB.intakeLedger) : null;
        flashScreenSyncBadge(
          afterEval?.gateStatus === 'calculated' && afterEval.computed
            ? `✓ Calculated: ${afterEval.computed.wholeRacks} Racks · ${afterEval.computed.totalGpus.toLocaleString()} GPUs`
            : `✓ Captured inputs (${afterEval ? 6 - afterEval.missingBlocks.length : 0}/6 building blocks locked)`
        );
      } finally {
        setSyncingScreen(false);
      }
    },
    [
      activeStageId,
      flashScreenSyncBadge,
      mutateActiveBranch,
      persistVoiceTranscriptForActiveDeal,
      syncDealNameInRegistry,
      syncingScreen,
      vault,
    ]
  );

  const applyViewportIntentToScreen = useCallback(
    (intent: ReturnType<typeof resolveCanonicalViewportTarget>) => {
      handleNavigateView(intent.targetStageId, intent.inspectingAgentId);
      setActiveViewRequest({
        viewKey: intent.viewKey,
        containerIndex: intent.containerIndex,
        nonce: Date.now(),
      });
      flashScreenSyncBadge(`🖥 ${intent.humanLabel}`);
    },
    [flashScreenSyncBadge, handleNavigateView]
  );

  const recordLastTouchCheckpoint = useCallback(
    (opts: { userTopic?: string; agentTakeaway?: string }) => {
      const dealId = activeDealIdRef.current;
      const curWs = workspaceRef.current;
      const existing = loadConversationCheckpoint(dealId, curWs.cumulativeMemorySummary);
      const nextCp = updateConversationCheckpointTurn({
        dealId,
        existing,
        activeAgentId: activeVoiceSpecialistId ?? 'principal',
        activeAgentName: persona.name,
        stageId: activeStageId,
        viewportSummary: activeViewportSummaryRef.current,
        userTopic: opts.userTopic,
        agentTakeaway: opts.agentTakeaway,
      });
      nextCp.alreadyIntroducedAgents.forEach((id) => introducedAgentsRef.current.add(id));
      const nextSummary = serializeCheckpointIntoSummary(
        curWs.cumulativeMemorySummary || '',
        nextCp
      );
      if (nextSummary !== curWs.cumulativeMemorySummary) {
        persistWorkspace({ ...curWs, cumulativeMemorySummary: nextSummary }, false);
      }
    },
    [activeStageId, activeVoiceSpecialistId, persistWorkspace, persona.name]
  );

  const stageForSpecialist = (agentId: SpecialistAgentId): StageViewId => {
    if (agentId === 'role_4_workload' || agentId === 'role_12_research' || agentId === 'role_3_sovereignty') {
      return 'stage_2_wave_a';
    }
    if (agentId === 'role_6a_compute' || agentId === 'role_5_runtime_storage') {
      return 'stage_3_wave_b1';
    }
    if (agentId === 'role_6b_network') return 'stage_4_wave_b2';
    if (agentId === 'role_10_finance') return 'stage_6_wave_d';
    return 'stage_5_wave_c';
  };

  const handleHandoffToSpecialistVoice = useCallback(
    (agentId: SpecialistAgentId, briefNote?: string, deferForVerbalIntro = false) => {
      const sp = SPECIALIST_VOICE_PROFILES[agentId];
      if (!sp) return;
      const humanName = resolveSpecialistHumanName(
        agentId,
        activeCountryCode,
        principalPersona.name,
        specialistOverrides
      );
      const curBranch = getLatestActiveBranch();
      if (curBranch.agents[agentId]?.status === 'dormant_opt_in') {
        mutateActiveBranch((b) => toggleOptionalSpecialist(b, agentId, true, briefNote));
      }
      const targetStage = stageForSpecialist(agentId);
      handleNavigateView(targetStage, null);

      // Pre-build target Specialist Persona, 4-Part Voice Fingerprint & Memory Packet
      const targetPersona = buildSpecialistVoicePersona(
        agentId,
        principalPersona,
        specialistOverrides,
        activeCountryCode
      );
      const targetSarvamSpeaker = resolveSpecialistSarvamSpeaker(agentId, specialistOverrides);
      const latestBranch = getLatestActiveBranch();
      const freshDigest = buildLiveTelemetryDigest(latestBranch, targetStage);
      const canonicalMem = buildCanonicalDealMemoryPacket({
        branch: latestBranch,
        activeStageLabel: targetStage,
        globalRules: globalMemoryEntries,
        dealNotes: dealMemoryEntries,
        savedTranscript: workspaceRef.current.savedVoiceTranscript,
        cumulativeSummary: workspaceRef.current.cumulativeMemorySummary,
      });
      const baseGeo = buildGeoDictionSystemInstruction({
        profile: advisorCfg,
        geo: activeGeo,
        persona: targetPersona,
        financialsUnlocked: dealViewMode !== 'external',
        financialAudienceMode: dealViewMode === 'external' ? 'client_indicative' : 'internal_deal_desk',
        displayCurrency: activeGeo.defaultCurrency,
      });
      const specialistPrompt = `${buildSpecialistAccentDirective(
        agentId,
        activeCountryCode,
        principalPersona.name,
        resolvedAdvisor.effectiveBcp47,
        specialistOverrides
      )} When the user asks to return to ${principalPersona.name}, call return_to_principal_advisor. ${baseGeo}`;

      const executeSwap = () => {
        const curB = getLatestActiveBranch();
        const latestDigest = buildLiveTelemetryDigest(curB, targetStage);
        const cp = loadConversationCheckpoint(
          activeDealIdRef.current,
          workspaceRef.current.cumulativeMemorySummary,
          workspaceRef.current.savedVoiceTranscript,
          curB.commentary
        );
        if (cp) {
          cp.alreadyIntroducedAgents.forEach((id) => introducedAgentsRef.current.add(id));
        }
        const alreadyMet = introducedAgentsRef.current.has(agentId);
        introducedAgentsRef.current.add(agentId);
        const promptText = buildSpecialistContinuationPrompt({
          humanName,
          roleTitle: sp.title,
          wbsCode: sp.wbsCode,
          alreadyMet,
          checkpoint: cp,
          briefNote,
          principalName: principalPersona.name,
          telemetryDigest: latestDigest,
        });
        voiceRuntime.queueHandoffGreeting(promptText);
        setActiveVoiceSpecialistId(agentId);
        recordLastTouchCheckpoint({
          userTopic: briefNote?.trim() || `Switched to ${humanName} (${sp.shortName})`,
        });
        flashScreenSyncBadge(
          alreadyMet || cp
            ? `↩ Continuing with ${humanName} · ${sp.shortName}`
            : `🎙 Live with ${humanName} · ${sp.shortName} (${sp.wbsCode})`
        );
      };

      mutateActiveBranch((b) => ({
        ...b,
        commentary: b.commentary.concat([
          {
            id: `cm-handoff-${Date.now()}`,
            timestamp: new Date().toISOString(),
            pursuitVersionTag: b.pursuitVersionTag,
            kind: 'agent_handoff',
            fromActor: principalPersona.name,
            toActor: `${humanName} · ${sp.title} (${sp.wbsCode})`,
            isDecisionSummary: true,
            message: briefNote?.trim()
              ? `Warm voice handoff to ${humanName} (${sp.title}, ${sp.wbsCode}): ${briefNote.trim()}`
              : `Warm voice handoff to ${humanName} (${sp.title}, ${sp.wbsCode}) with full canonical deal memory.`,
          },
        ]),
      }));

      if (deferForVerbalIntro) {
        // DUAL-SOCKET BATON PASS: Silently pre-connect Socket B (Specialist) in parallel
        // while Socket A (Principal Architect) speaks her warm introduction by first name!
        const fullBatonContext = [
          `[CURRENT USER SCREEN: ${activeViewportSummaryRef.current}]`,
          `CONVERSATION & SCREEN SYNC RULE: ${VIEWPORT_REGISTRY_SUMMARY} ALWAYS call focus_engineering_view and get_mdc_engineering_specs whenever discussing UPS/SLD/switchgear/diesel, water loop/pumps/tanks, VESDA/Novec/IBMS, container/false-floor, or PUE. When opening 3D, NEVER leave the user in a cramped full view — ask which individual container, hall, under-floor cutaway, or yard section they want to zoom into and call control_3d_camera on their cue.`,
          freshDigest,
        ].join(' ');
        voiceRuntime.prewarmBatonSocket({
          persona: targetPersona,
          geoDictionInstruction: specialistPrompt,
          sarvamSpeaker: targetSarvamSpeaker,
          systemContext: fullBatonContext,
          persistentMemory: canonicalMem,
        });
        flashScreenSyncBadge(`🎙 ${principalPersona.name} introducing ${humanName} (${sp.shortName})...`);
        voiceRuntime.scheduleDeferredPersonaSwap(executeSwap, 6500);
      } else {
        executeSwap();
      }
    },
    [
      activeCountryCode,
      activeGeo,
      advisorCfg,
      dealMemoryEntries,
      dealViewMode,
      flashScreenSyncBadge,
      globalMemoryEntries,
      handleNavigateView,
      mutateActiveBranch,
      principalPersona,
      recordLastTouchCheckpoint,
      resolvedAdvisor.effectiveBcp47,
      specialistOverrides,
      voiceRuntime,
    ]
  );

  const handleReturnToPrincipalAdvisor = useCallback(
    (handbackSummary?: string, deferForVerbalClosing = false) => {
      const prevId = activeVoiceSpecialistId;
      const prevMeta = prevId ? SPECIALIST_VOICE_PROFILES[prevId] : null;
      const prevHumanName = prevId
        ? resolveSpecialistHumanName(
            prevId,
            activeCountryCode,
            principalPersona.name,
            specialistOverrides
          )
        : null;

      const executeReturn = () => {
        if (prevMeta && prevHumanName) {
          const freshDigest = buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId);
          voiceRuntime.queueHandoffGreeting(
            `[SYSTEM HANDBACK — CONTINUING SESSION AS ${principalPersona.name.toUpperCase()}]: ${prevHumanName} (${prevMeta.title}) has handed the floor back to you. Do NOT re-introduce yourself or repeat any opening preamble — acknowledge in 1 brief natural sentence${handbackSummary?.trim() ? ` ("${handbackSummary.trim()}")` : ''} and continue directly. Telemetry: ${freshDigest}`
          );
        }
        setActiveVoiceSpecialistId(null);
        flashScreenSyncBadge(`↩ Returned to ${principalPersona.name}`);
      };

      if (prevMeta && prevHumanName) {
        mutateActiveBranch((b) => ({
          ...b,
          commentary: b.commentary.concat([
            {
              id: `cm-handback-${Date.now()}`,
              timestamp: new Date().toISOString(),
              pursuitVersionTag: b.pursuitVersionTag,
              kind: 'agent_handoff',
              fromActor: `${prevHumanName} · ${prevMeta.title} (${prevMeta.wbsCode})`,
              toActor: principalPersona.name,
              isDecisionSummary: true,
              message: handbackSummary?.trim()
                ? `Returned floor to ${principalPersona.name}: ${handbackSummary.trim()}`
                : `Returned voice floor to ${principalPersona.name}.`,
            },
          ]),
        }));
      }

      if (deferForVerbalClosing && prevMeta) {
        // Pre-warm Principal Advisor's fresh socket while specialist finishes wrap-up sentence!
        const latestB = getLatestActiveBranch();
        const freshDigest = buildLiveTelemetryDigest(latestB, activeStageId);
        const canonicalMem = buildCanonicalDealMemoryPacket({
          branch: latestB,
          activeStageLabel: activeStageId,
          globalRules: globalMemoryEntries,
          dealNotes: dealMemoryEntries,
          savedTranscript: workspaceRef.current.savedVoiceTranscript,
          cumulativeSummary: workspaceRef.current.cumulativeMemorySummary,
        });
        const baseGeo = buildGeoDictionSystemInstruction({
          profile: advisorCfg,
          geo: activeGeo,
          persona: principalPersona,
          financialsUnlocked: dealViewMode !== 'external',
          financialAudienceMode: dealViewMode === 'external' ? 'client_indicative' : 'internal_deal_desk',
          displayCurrency: activeGeo.defaultCurrency,
        });
        const roster = formatSpecialistRosterForPrompt(
          activeCountryCode,
          principalPersona.name,
          specialistOverrides
        );
        voiceRuntime.prewarmBatonSocket({
          persona: principalPersona,
          geoDictionInstruction: `You are ${principalPersona.name}, Principal Architect & Vision Partner. Your named specialist team is: ${roster}. ${baseGeo}`,
          sarvamSpeaker: activeVoiceSpecialistId ? resolveSpecialistSarvamSpeaker(activeVoiceSpecialistId, specialistOverrides) : advisorCfg.sarvamSpeaker,
          systemContext: freshDigest,
          persistentMemory: canonicalMem,
        });
        voiceRuntime.scheduleDeferredPersonaSwap(executeReturn, 5000);
      } else {
        executeReturn();
      }
    },
    [
      activeCountryCode,
      activeGeo,
      activeStageId,
      activeVoiceSpecialistId,
      advisorCfg,
      dealMemoryEntries,
      dealViewMode,
      flashScreenSyncBadge,
      globalMemoryEntries,
      mutateActiveBranch,
      principalPersona,
      specialistOverrides,
      voiceRuntime,
    ]
  );

  // Live Voice Tool Dispatcher — Strictly Gated, Zero-Assumption Calculation Ledger
  const voiceToolHandlerRef = useRef<(name: string, args: Record<string, unknown>) => Promise<string>>(
    async () => 'OK'
  );
  voiceToolHandlerRef.current = async (toolName, args) => {
    if (toolName === 'start_new_blank_deal') {
      const cName =
        typeof args.clientName === 'string' && args.clientName.trim()
          ? args.clientName.trim()
          : 'Untitled Pursuit';
      const loc = typeof args.locationCity === 'string' ? args.locationCity.trim() : '';
      createNewBlankDeal(cName);
      if (loc) {
        mutateActiveBranch((b) => updateIntakeLedgerAndSync(b, { locationCity: loc }));
      }
      const curB = getLatestActiveBranch();
      const digest = buildLiveTelemetryDigest(curB, 'stage_1_reqs');
      flashScreenSyncBadge(`⚡ New Blank Deal: ${curB.strategy.clientName}`);
      return `Started clean blank deal "${curB.strategy.clientName}". ${digest}`;
    }

    if (toolName === 'record_deal_inputs') {
      const { ledgerPatch, shouldApplyAssumptions, requirementNote } =
        parseStructuredIntakeToolArgs(args);

      mutateActiveBranch((b) => {
        let next = updateIntakeLedgerAndSync(b, ledgerPatch, {
          provenance: 'user_locked',
          applyExplicitAssumptions: shouldApplyAssumptions,
        });
        if (requirementNote) {
          next.requirements = next.requirements.concat([
            {
              reqId: `REQ-00${next.requirements.length + 1}`,
              category: 'strategy',
              title: 'Voice-Locked Input Note',
              statement: requirementNote,
              targetMetric: requirementNote.slice(0, 42),
              provenance: 'confirmed_user',
              assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_7_mdc'],
              version: 1,
              updatedAt: new Date().toISOString(),
            },
          ]);
          next = syncRequirementsIntoAgentMemory(next);
        }
        return next;
      });

      const afterB = getLatestActiveBranch();
      if (afterB.intakeLedger?.clientName) {
        syncDealNameInRegistry(afterB.intakeLedger.clientName);
      }
      persistVoiceTranscriptForActiveDeal();
      const digest = buildLiveTelemetryDigest(afterB, activeStageId);
      const evalRes = afterB.intakeLedger ? evaluateCalculationLedger(afterB.intakeLedger) : null;
      flashScreenSyncBadge(
        evalRes?.gateStatus === 'calculated' && evalRes.computed
          ? `⚡ Verified Math: ${evalRes.computed.wholeRacks} Racks · ${evalRes.computed.totalGpus.toLocaleString()} GPUs`
          : `⚡ Locked Inputs (${evalRes ? 6 - evalRes.missingBlocks.length : 0}/6 blocks ready)`
      );
      return `Inputs locked on screen. ${digest}`;
    }

    if (toolName === 'run_step_by_step_calculation') {
      const applyAssumptions = Boolean(args.applyExplicitAssumptions);
      mutateActiveBranch((b) =>
        updateIntakeLedgerAndSync(
          b,
          { userConfirmedCalculation: true },
          { provenance: 'user_locked', applyExplicitAssumptions: applyAssumptions }
        )
      );
      const afterB = getLatestActiveBranch();
      persistVoiceTranscriptForActiveDeal();
      const evalRes = afterB.intakeLedger ? evaluateCalculationLedger(afterB.intakeLedger) : null;
      const digest = buildLiveTelemetryDigest(afterB, activeStageId);
      if (evalRes?.gateStatus === 'calculated' && evalRes.computed) {
        flashScreenSyncBadge(
          `✓ Calculated: ${evalRes.computed.wholeRacks} Racks · ${evalRes.computed.totalGpus.toLocaleString()} GPUs`
        );
      } else {
        flashScreenSyncBadge('⏳ Still missing required power or rack inputs');
      }
      return digest;
    }

    if (toolName === 'get_current_deal_state') {
      const curB = getLatestActiveBranch();
      return buildCanonicalDealMemoryPacket({
        branch: curB,
        activeStageLabel: activeStageId,
        globalRules: globalMemoryEntries,
        dealNotes: dealMemoryEntries,
        savedTranscript: workspaceRef.current.savedVoiceTranscript,
        cumulativeSummary: workspaceRef.current.cumulativeMemorySummary,
      });
    }

    if (toolName === 'advance_or_refresh_screen') {
      const act = String(args.action || 'refresh_screen').toLowerCase();
      let nextStage: StageViewId = activeStageId;
      let summary = 'Screen synchronized.';

      if (act === 'refresh_screen') {
        await syncScreenFromConversation();
        return buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId);
      } else if (act === 'jump_to_stage' && typeof args.targetStage === 'string') {
        const candidate = args.targetStage.trim() as StageViewId;
        if (
          candidate === 'stage_1_reqs' ||
          candidate === 'stage_2_wave_a' ||
          candidate === 'stage_3_wave_b1' ||
          candidate === 'stage_4_wave_b2' ||
          candidate === 'stage_5_wave_c' ||
          candidate === 'stage_6_wave_d' ||
          candidate === 'stage_7_dossier'
        ) {
          nextStage = candidate;
          summary = `Opened ${candidate}.`;
        }
      } else if (act === 'freeze_requirements') {
        mutateActiveBranch((b) => freezeRequirementsAndInjectMemory(b, true));
        nextStage = 'stage_2_wave_a';
        summary = 'Requirements frozen; switched to Wave A.';
      } else if (act === 'step_next_wave') {
        let executedList: SpecialistAgentId[] = [];
        mutateActiveBranch((b) => {
          const stepRes = stepNextAgentWave(b);
          executedList = stepRes.executedAgents;
          return stepRes.nextBranch;
        });
        if (executedList.includes('role_4_workload')) nextStage = 'stage_2_wave_a';
        else if (executedList.includes('role_6a_compute')) nextStage = 'stage_3_wave_b1';
        else if (executedList.includes('role_6b_network')) nextStage = 'stage_4_wave_b2';
        else if (executedList.includes('role_7_mdc')) nextStage = 'stage_5_wave_c';
        else if (executedList.includes('role_10_finance')) nextStage = 'stage_6_wave_d';
        summary =
          executedList.length > 0
            ? `Executed ${executedList.length} agent(s) and opened ${nextStage}.`
            : 'All unblocked waves are published.';
      } else if (act === 'run_all_waves') {
        mutateActiveBranch((b) => runAllPendingAgentWaves(b));
        nextStage = 'stage_7_dossier';
        summary = 'Executed Waves A through D.';
      } else if (act === 'compile_cos_proposal') {
        mutateActiveBranch((b) => finalizeProposalWithCoS(b, dealViewMode));
        nextStage = 'stage_7_dossier';
        summary = 'Chief of Staff compiled Deal Design Document.';
      }

      handleNavigateView(nextStage, null);
      const freshB = getLatestActiveBranch();
      flashScreenSyncBadge(`⚡ ${summary}`);
      return `${summary} ${buildLiveTelemetryDigest(freshB, nextStage)}`;
    }

    if (toolName === 'stage_mid_pursuit_change') {
      const layerRaw = String(args.layer || 'requirement').toLowerCase();
      const layer =
        layerRaw === 'strategy' || layerRaw === 'design' ? layerRaw : 'requirement';
      const title = String(args.title || 'Voice Mid-Pursuit Update');
      const detail = String(args.metricOrDetail || title);
      mutateActiveBranch((b) =>
        previewMidPursuitChange(b, {
          layer,
          title,
          description: detail,
          targetReqId: b.requirements[0]?.reqId,
          newMetricOrValue: detail.slice(0, 40),
          newStatement: detail,
        })
      );
      const freshB = getLatestActiveBranch();
      flashScreenSyncBadge(`⚡ Staged ${layer} change: ${title}`);
      return `Staged ${layer} change "${title}". ${buildLiveTelemetryDigest(freshB, activeStageId)}`;
    }

    if (toolName === 'configure_network_fabric') {
      const netPatch = parseStructuredNetworkToolArgs(args);
      mutateActiveBranch((b) => updateNetworkFabricAndRipple(b, netPatch));
      handleNavigateView('stage_4_wave_b2', null);
      const freshB = getLatestActiveBranch();
      const digest = buildLiveTelemetryDigest(freshB, 'stage_4_wave_b2');
      flashScreenSyncBadge('⚡ Updated Wave B2 Network Fabric & Rack Cable Diagram');
      return `Updated 4-Plane Network Fabric, cable lengths, and Copper/Fiber BOM on screen. ${digest}`;
    }

    if (toolName === 'handoff_to_specialist') {
      const query = String(args.specialistQuery || '').trim();
      const brief = typeof args.briefNote === 'string' ? args.briefNote.trim() : undefined;
      const targetId = resolveSpecialistAgentIdFromQuery(query, specialistOverrides);
      if (!targetId) {
        return `Could not resolve specialist "${query}". Named team roster: ${formatSpecialistRosterForPrompt(activeCountryCode, principalPersona.name, specialistOverrides)}.`;
      }
      const sp = SPECIALIST_VOICE_PROFILES[targetId];
      const humanName = resolveSpecialistHumanName(
        targetId,
        activeCountryCode,
        principalPersona.name,
        specialistOverrides
      );
      handleHandoffToSpecialistVoice(targetId, brief, true);
      return `Handoff scheduled for ${humanName}, your ${sp.title} (${sp.wbsCode}). Right now, warmly introduce ${humanName} by first name in 1 crisp natural sentence and tell the user ${humanName} is stepping in to review their ${sp.shortName.toLowerCase()} details. The microphone will automatically hand over to ${humanName} the moment you finish speaking.`;
    }

    if (toolName === 'return_to_principal_advisor') {
      const summary = typeof args.handbackSummary === 'string' ? args.handbackSummary.trim() : undefined;
      handleReturnToPrincipalAdvisor(summary, true);
      return `Handback scheduled to ${principalPersona.name}. Say a quick 1-sentence sign-off handing the floor back to ${principalPersona.name}; the microphone will transfer the moment you finish speaking.`;
    }

    if (toolName === 'enable_optional_specialist') {
      const sType = String(args.specialistType || '').toLowerCase();
      const targetId: SpecialistAgentId =
        sType.includes('sovereign') || sType.includes('enclave') || sType.includes('1.3')
          ? 'role_3_sovereignty'
          : 'role_12_research';
      const enabled = args.enabled !== false;
      const prompt = typeof args.bespokePrompt === 'string' ? args.bespokePrompt.trim() : undefined;
      mutateActiveBranch((b) => toggleOptionalSpecialist(b, targetId, enabled, prompt));
      const sp = SPECIALIST_VOICE_PROFILES[targetId];
      flashScreenSyncBadge(
        enabled ? `⚡ Activated ${sp.title} (${sp.wbsCode})` : `Deactivated ${sp.wbsCode}`
      );
      return `${enabled ? 'Activated' : 'Deactivated'} ${sp.title} (${sp.wbsCode}). ${buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId)}`;
    }

    if (toolName === 'reconcile_pue_choice') {
      const choiceRaw = String(args.choice || '').toLowerCase();
      const choice =
        choiceRaw.includes('adopt') || choiceRaw.includes('engineer') || choiceRaw.includes('site')
          ? 'adopt_engineered'
          : 'keep_contractual';
      mutateActiveBranch((b) => applyPueReconciliationChoice(b, choice, playbook));
      flashScreenSyncBadge(
        choice === 'adopt_engineered'
          ? '⚡ Adopted Site-Engineered PUE & Re-Synced'
          : '✓ Kept Expected Contractual PUE'
      );
      return `Applied PUE reconciliation choice (${choice}). ${buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId)}`;
    }

    if (toolName === 'recalculate_all_waves') {
      mutateActiveBranch((b) => recalculateAllQueuedWaves(b));
      flashScreenSyncBadge('🟢 Recalculated All Waves — System Synced');
      return `Recalculated all published waves cleanly back to GREEN Synced. ${buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId)}`;
    }

    if (toolName === 'get_cable_and_transceiver_bom') {
      const b = getLatestActiveBranch();
      const fac = b.physicalFacility ?? createDefaultPhysicalFacilityModel(playbook);
      const netRes = evaluateNetworkFabricDesign(
        b.strategyPhysics,
        b.computeStorageDesign,
        b.networkFabricDesign,
        b.intakeLedger,
        fac,
        playbook
      );
      const matrix = formatCableLengthMatrixText(netRes);
      return `[EXACT OEM CABLE & TRANSCEIVER BOM]: Length Matrix => ${matrix} | Totals: ${netRes.totalCopperCables.toLocaleString()} Copper (${netRes.copperSharePct}%) + ${netRes.totalFiberCables.toLocaleString()} SMF Fiber (${netRes.fiberSharePct}%) = ${netRes.totalCableLinearMeters.toLocaleString()} linear m | Transceivers: ${netRes.switchSideOpticalTransceivers.toLocaleString()} Switch-Side Finned + ${netRes.hostSideOpticalTransceivers.toLocaleString()} Host-Side Flat-Top + ${netRes.sparesOpticalTransceivers.toLocaleString()} Spares (${netRes.sparesReservePct}%) | Breakout Cables: ${netRes.breakoutCableCount.toLocaleString()} (${netRes.ewBreakoutFactor}x) | Outdoor Armoured Trunks: ${netRes.outdoorArmoredTrunkCount.toLocaleString()} | Switch Placement: ${netRes.inRackL1Active ? 'In-Rack DLC L1 inside compute racks' : netRes.switchesInSeparateAcZone ? `Separate AC Hall/Container (${netRes.effectiveInterZoneCorridorM}m corridor)` : 'Inline DLC hall'}.`;
    }

    if (toolName === 'configure_facility_layout') {
      const curB = getLatestActiveBranch();
      const prevFac = curB.physicalFacility ?? createDefaultPhysicalFacilityModel(playbook);
      const facPatch = parseStructuredFacilityToolArgs(args, prevFac);
      mutateActiveBranch((b) => {
        let next = updatePhysicalFacilityAndSync(
          b,
          facPatch,
          'Updated physical facility layout via voice'
        );
        if (
          facPatch.enclosureMode === 'bnm_separate_dlc_ac' ||
          facPatch.enclosureMode === 'mdc_isolated_containers'
        ) {
          next = updateNetworkFabricAndRipple(next, { switchCoolingClass: 'ac_air' });
        }
        return next;
      });
      flashScreenSyncBadge('📐 Updated 2D Physical Facility Layout & Cabling');
      return `Updated PhysicalFacilityModel and recalculated rack cabling & PUE impact. ${buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId)}`;
    }

    if (toolName === 'focus_engineering_view') {
      const vk = String(args.viewKey || 'hall_2d').trim().toLowerCase();
      const cIdx = typeof args.containerIndex === 'number' && Number.isFinite(args.containerIndex)
        ? Math.max(1, Math.round(args.containerIndex))
        : undefined;
      const spQ = typeof args.specialistId === 'string' ? args.specialistId : '';
      const resolvedSp = spQ
        ? resolveSpecialistAgentIdFromQuery(spQ, specialistOverrides)
        : activeVoiceSpecialistId;
      const intent = resolveCanonicalViewportTarget(vk, {
        containerIndex: cIdx,
        fallbackSpecialist: resolvedSp,
      });
      applyViewportIntentToScreen(intent);
      const curB = getLatestActiveBranch();
      const specDetail =
        vk === 'storage_deep'
          ? formatInfraSpecsForTool(curB, 'storage', 'all')
          : vk === 'compute_racks'
            ? formatInfraSpecsForTool(curB, 'compute', 'all')
            : vk === 'network_2d' || vk === 'network_pod_cell_qa'
              ? formatInfraSpecsForTool(curB, 'network', 'all')
              : vk === 'mdc_acoustic'
                ? formatInfraSpecsForTool(curB, 'mdc', 'acoustic')
                : vk === 'electrical_sld' || vk === 'thermal_water_loop' || vk === 'fire_vesda_ibms' || vk === 'container_underfloor'
                  ? formatMdcDeepSpecsForTool(curB, vk)
          : buildLiveTelemetryDigest(curB, intent.targetStageId);
      return `Switched user screen immediately to "${intent.humanLabel}". Walk through the exact specs visible on screen now without repeating an introduction. ${specDetail}`;
    }

    if (toolName === 'get_infra_engineering_specs') {
      const dom = String(args.domain || 'mdc').toLowerCase();
      const topic = String(args.topic || 'all').toLowerCase();
      const curB = getLatestActiveBranch();
      const autoKey = dom.includes('stor')
        ? 'storage_deep'
        : dom.includes('comp')
          ? 'compute_racks'
          : dom.includes('net')
            ? 'network_2d'
            : topic.includes('acoust') || topic.includes('noise')
              ? 'mdc_acoustic'
              : topic.includes('ups') || topic.includes('sld') || topic.includes('diesel')
                ? 'electrical_sld'
                : topic.includes('water') || topic.includes('pue') || topic.includes('cool')
                  ? 'thermal_water_loop'
                  : topic.includes('vesda') || topic.includes('fire') || topic.includes('ibms')
                    ? 'fire_vesda_ibms'
                    : topic.includes('container') || topic.includes('floor')
                      ? 'container_underfloor'
                      : 'hall_2d';
      applyViewportIntentToScreen(resolveCanonicalViewportTarget(autoKey));
      return formatInfraSpecsForTool(curB, dom, topic);
    }

    if (toolName === 'get_mdc_engineering_specs') {
      const topic = String(args.topic || 'all');
      const curB = getLatestActiveBranch();
      const autoKey =
        topic.includes('ups') || topic.includes('sld') || topic.includes('diesel')
          ? 'electrical_sld'
          : topic.includes('water') || topic.includes('pue') || topic.includes('cool')
            ? 'thermal_water_loop'
            : topic.includes('vesda') || topic.includes('fire') || topic.includes('ibms')
              ? 'fire_vesda_ibms'
              : topic.includes('container') || topic.includes('floor')
                ? 'container_underfloor'
                : null;
      if (autoKey) {
        applyViewportIntentToScreen(resolveCanonicalViewportTarget(autoKey));
      }
      return formatMdcDeepSpecsForTool(curB, topic);
    }

    if (toolName === 'control_3d_camera') {
      const rawAct = String(args.action || 'single_container').trim().toLowerCase();
      const cIdx = typeof args.containerIndex === 'number' && Number.isFinite(args.containerIndex)
        ? Math.max(1, Math.round(args.containerIndex))
        : 1;
      const mapKey =
        rawAct === 'zoom_in'
          ? 'hall_3d_zoom_in'
          : rawAct === 'zoom_out'
            ? 'hall_3d_zoom_out'
            : rawAct === 'under_floor'
              ? 'hall_3d_underfloor'
              : rawAct === 'yard_electrical'
                ? 'hall_3d_electrical_yard'
                : rawAct === 'yard_cooling'
                  ? 'hall_3d_water_yard'
                  : rawAct === 'dlc'
                    ? 'hall_3d_dlc_hall'
                    : rawAct === 'ac'
                      ? 'hall_3d_ac_hall'
                      : rawAct === 'campus_fit'
                        ? 'hall_3d_campus'
                        : 'hall_3d_single_container';
      const intent = resolveCanonicalViewportTarget(mapKey, { containerIndex: cIdx });
      applyViewportIntentToScreen(intent);
      return `Updated 3D camera immediately to "${intent.humanLabel}". Describe what is visible now and ask if the architect wants to zoom closer, inspect another container, check under the false floor, or step out to the electrical/water yard.`;
    }

    return buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId);
  };

  const handleCommentarySubmit = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const typedViewIntent = resolveViewportIntentFromUtterance(clean, activeVoiceSpecialistId);
      if (typedViewIntent) {
        applyViewportIntentToScreen(typedViewIntent);
      }
      recordLastTouchCheckpoint({ userTopic: clean });

      const curSnap = liveSnapRef.current;
      if (
        curSnap?.connected &&
        !curSnap.paused &&
        (curSnap.transportMode === 'live_socket' || curSnap.transportMode === 'sarvam_hybrid')
      ) {
        liveVoice.sendLiveTextTurn(clean);
      }

      setBusyTurn(true);
      try {
        let updatedBranch: PursuitBranchPayload | null = null;
        mutateActiveBranch((b) => {
          updatedBranch = processUnstructuredCommentaryTurn(b, clean);
          return updatedBranch;
        });

        await memory.proposeEntries(activeDealIdRef.current, [
          {
            category: 'stakeholder_note',
            topicKey: `commentary_${Date.now()}`,
            statement: clean,
            visibility: 'shared',
          },
        ]);
        await refreshMemoryLedgers(activeDealIdRef.current);

        if (liveLlmMode && vault.isVaultUnlocked() && updatedBranch) {
          const bSnap = updatedBranch as PursuitBranchPayload;
          const llmNote = await vault.runDeepSynthesis({
            appId: 'anchor',
            dealId: activeDealIdRef.current,
            agentRole: 'Principal System Architect',
            systemPrompt: `You are ${persona.name} acting with the Principal System Architect in an interactive AI & critical-infrastructure design studio. Pursuit: ${bSnap.strategy.clientName} (${bSnap.strategy.pursuitArchetypeLabel}, ${bSnap.strategy.contractDurationLabel}). Reply in 2 crisp consultative sentences reflecting architectural implications and any high-leverage trade-off or swing clarification.`,
            userPrompt: clean,
          });
          if (llmNote) {
            mutateActiveBranch((b) => ({
              ...b,
              commentary: b.commentary.concat([
                {
                  id: `cm-llm-${Date.now()}`,
                  timestamp: new Date().toISOString(),
                  pursuitVersionTag: b.pursuitVersionTag,
                  kind: 'agent_consultative',
                  fromActor: `${persona.name} (Live Kosh Synthesis)`,
                  toActor: 'User',
                  message: llmNote,
                },
              ]),
            }));
            setVaultTick((t) => t + 1);
          }
        }
      } finally {
        setBusyTurn(false);
      }
    },
    [liveLlmMode, liveVoice, memory, mutateActiveBranch, persona.name, refreshMemoryLedgers, vault]
  );

  useEffect(() => {
    if (!isHydrated) return;
    const baseGeoPrompt = buildGeoDictionSystemInstruction({
      profile: advisorCfg,
      geo: activeGeo,
      persona,
      financialsUnlocked: dealViewMode !== 'external',
      financialAudienceMode: dealViewMode === 'external' ? 'client_indicative' : 'internal_deal_desk',
      displayCurrency: activeGeo.defaultCurrency,
    });
    const specialistRosterPrompt = formatSpecialistRosterForPrompt(
      activeCountryCode,
      principalPersona.name,
      specialistOverrides
    );
    const geoPrompt =
      activeVoiceSpecialistId && activeSpecialistMeta
        ? `${buildSpecialistAccentDirective(
            activeVoiceSpecialistId,
            activeCountryCode,
            principalPersona.name,
            resolvedAdvisor.effectiveBcp47,
            specialistOverrides
          )} When the user asks to return to ${principalPersona.name}, call return_to_principal_advisor. ${baseGeoPrompt}`
        : `You are ${principalPersona.name}, Principal Architect & Vision Partner. Your named specialist team is: ${specialistRosterPrompt}. When the user asks to speak with or be introduced to a specialist, ALWAYS call handoff_to_specialist and then warmly introduce that specialist by their first name in 1 crisp sentence. Only activate Bespoke Research (Kavya) or Sovereignty (Rajesh) via enable_optional_specialist when explicitly requested. ${baseGeoPrompt}`;

    const agentSummary = AGENT_DAG_SPECS.map(
      (s) => `${s.wbsCode} ${s.shortTitle}=${activeBranch.agents[s.agentId].status}`
    ).join(', ');

    const liveTelemetry = buildLiveTelemetryDigest(activeBranch, activeStageId);
    const canonicalMemory = buildCanonicalDealMemoryPacket({
      branch: activeBranch,
      activeStageLabel: activeStageId,
      globalRules: globalMemoryEntries,
      dealNotes: dealMemoryEntries,
      savedTranscript: workspace.savedVoiceTranscript,
      cumulativeSummary: workspace.cumulativeMemorySummary,
    });
    const contextSummary = [
      `[CURRENT USER SCREEN: ${activeViewportSummary}]`,
      `CONVERSATION & SCREEN SYNC RULE: ${VIEWPORT_REGISTRY_SUMMARY} Whenever the user asks about UPS, battery, switchgear, SLD, substation, diesel, water loop, pumps, tanks, VESDA fire, Novec, IBMS/EPMS/CCTV, container/false floor, PUE/ASHRAE, 3D walkthrough/yard, or network topology, ALWAYS call focus_engineering_view (and get_mdc_engineering_specs for MDC probes) immediately. When presenting a 3D view, NEVER dump a cramped full-campus shot silently — ask whether they want to zoom in/out, inspect a specific container or hall, check under the false floor, or visit the electrical/water yard, and drive the view via control_3d_camera. Never restart your introduction mid-session; proactively surface [ACTIVE INCONSISTENCIES].`,
      liveTelemetry,
      `11-Agent DAG States: ${agentSummary}.`,
    ].join(' ');

    liveVoice.setHandlers({
      toolHandler: (name, args) => voiceToolHandlerRef.current(name, args),
      fallbackHandler: async (spoken) => {
        await handleCommentarySubmit(spoken);
        const latestB = getLatestActiveBranch();
        return `${persona.name}: ${buildLiveTelemetryDigest(latestB, activeStageId)}`;
      },
      transcriptChunkHandler: ({ speaker, fullText }) => {
        if (!fullText || fullText.length < 3) return;
        const intent =
          speaker === 'user'
            ? resolveViewportIntentFromUtterance(fullText, activeVoiceSpecialistId)
            : resolveViewportIntentFromAgentNarrative(fullText);
        if (intent) {
          const now = Date.now();
          const last = lastAutoRoutedKeyRef.current;
          const sig = `${intent.viewKey}:${intent.containerIndex ?? ''}`;
          if (last.key !== sig || now - last.atMs > 3200) {
            lastAutoRoutedKeyRef.current = { key: sig, atMs: now };
            applyViewportIntentToScreen(intent);
          }
        }
      },
      spokenTurnCompletedHandler: ({ userText, agentText, hadToolCall }) => {
        persistVoiceTranscriptForActiveDeal();
        if (userText || agentText) {
          recordLastTouchCheckpoint({ userTopic: userText, agentTakeaway: agentText });
        }
        const matchedFromUser =
          userText && userText.trim().length >= 3
            ? resolveViewportIntentFromUtterance(userText.trim(), activeVoiceSpecialistId)
            : null;
        const matchedFromAgent =
          !matchedFromUser && agentText && agentText.trim().length >= 18
            ? resolveViewportIntentFromAgentNarrative(agentText.trim())
            : null;
        const finalMatched = matchedFromUser ?? matchedFromAgent;
        if (finalMatched) {
          const sig = `${finalMatched.viewKey}:${finalMatched.containerIndex ?? ''}`;
          const now = Date.now();
          if (lastAutoRoutedKeyRef.current.key !== sig || now - lastAutoRoutedKeyRef.current.atMs > 1800) {
            lastAutoRoutedKeyRef.current = { key: sig, atMs: now };
            applyViewportIntentToScreen(finalMatched);
          }
        }
        if (!hadToolCall && userText && userText.trim().length >= 5) {
          void syncScreenFromConversation(userText.trim());
        }
      },
      transcriptNormalizer: (raw, spk) => vault.normalizeTranscriptTurnToEnglish(raw, spk),
      toolDeclarations: ANCHOR_LIVE_TOOLS,
      systemContext: contextSummary,
      persistentMemory: canonicalMemory,
      localeConfig: {
        bcp47LanguageCode: resolvedAdvisor.effectiveBcp47,
        voiceEngine: advisorCfg.voiceEngine,
        sarvamSpeaker: advisorCfg.sarvamSpeaker,
        multilingualRoomAutoDetect: advisorCfg.multilingualRoomAutoDetect,
        geoDictionInstruction: geoPrompt,
      },
    });
    voiceRuntime.pushAuthoritativeStateUpdate(liveTelemetry);
  }, [
    activeBranch,
    activeGeo,
    activeStageId,
    activeViewportSummary,
    advisorCfg,
    dealViewMode,
    handleCommentarySubmit,
    isHydrated,
    liveVoice,
    mutateActiveBranch,
    persona,
    dealMemoryEntries,
    activeSpecialistMeta,
    activeVoiceSpecialistId,
    globalMemoryEntries,
    persistVoiceTranscriptForActiveDeal,
    activeCountryCode,
    principalPersona.name,
    specialistOverrides,
    resolvedAdvisor.effectiveBcp47,
    syncScreenFromConversation,
    vault,
    voiceRuntime,
    workspace.cumulativeMemorySummary,
    workspace.savedVoiceTranscript,
  ]);

  // Save & Cmd+S Shortcut
  const handleSaveCheckpoint = useCallback(
    (customLabel?: string) => {
      const curWs = workspaceRef.current;
      const curBranch =
        curWs.branches.find((b) => b.branchId === curWs.activeBranchId) ?? curWs.branches[0];
      let nextCheckpoints = curWs.checkpoints;
      if (customLabel && customLabel.trim()) {
        nextCheckpoints = [
          createCheckpointSnapshot(curBranch, customLabel.trim()),
          ...curWs.checkpoints,
        ].slice(0, 24);
      }
      persistWorkspace({ ...curWs, checkpoints: nextCheckpoints }, true);
    },
    [persistWorkspace]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveCheckpoint();
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setDockCollapsed((d) => !d);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSaveCheckpoint]);

  // Auth & Google Drive Helpers
  async function handleLogin(provider: 'google' | 'microsoft' | 'apple' | 'sandbox'): Promise<void> {
    setAuthError(null);
    try {
      const googleClientId =
        extConfig?.auth?.googleClientId || extConfig?.oauth?.googleClientId || '';
      const microsoftClientId =
        extConfig?.auth?.microsoftClientId || extConfig?.oauth?.microsoftClientId || '';
      const appleClientId =
        extConfig?.auth?.appleClientId || extConfig?.oauth?.appleClientId || '';
      const s = await signInWithShellProvider(provider, {
        googleClientId,
        microsoftClientId,
        appleClientId,
        requestDriveImmediately: false,
      });
      setSession(s);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  }

  function handleLogout(): void {
    liveVoice.disconnect();
    setVaultKeyPromptVisible(false);
    signOutShellSession(() => {
      vault.lockAndWipe();
    });
    setSession(null);
  }

  async function ensureDriveToken(): Promise<string> {
    if (!session || session.provider !== 'google') {
      throw new Error('Sign in with Google first to connect Google Drive.');
    }
    const googleClientId =
      extConfig?.auth?.googleClientId || extConfig?.oauth?.googleClientId || '';
    const elevated = await ensureGoogleDriveAccess({ googleClientId }, session);
    setSession(elevated);
    if (extConfig?.drive?.catalogFileId) {
      fetchRestrictedCatalog(elevated.accessToken, extConfig.drive.catalogFileId)
        .then((remoteCat) => {
          const merged = upgradeAndMergeCatalog(remoteCat);
          catalogRef.current = merged;
          setCatalog(merged);
        })
        .catch(() => {});
    }
    void vault.discoverDriveVaults(elevated.accessToken).then(() => setVaultTick((t) => t + 1)).catch(() => {});
    return elevated.accessToken;
  }

  async function handleConnectVoice(startListening: boolean, allowBrowserFallback = false): Promise<void> {
    const snap = vault.getSnapshot();
    const needsGoogle = snap.activeVoiceDriver === 'kosh_native_duplex' && !snap.hasGoogleKey;
    if (needsGoogle && !allowBrowserFallback) {
      setVaultKeyPromptVisible(true);
      return;
    }
    setVaultKeyPromptVisible(false);
    const curBranchForCp = getLatestActiveBranch();
    const existingCp = loadConversationCheckpoint(
      activeDealIdRef.current,
      workspaceRef.current.cumulativeMemorySummary,
      workspaceRef.current.savedVoiceTranscript,
      curBranchForCp.commentary
    );
    if (existingCp) {
      existingCp.alreadyIntroducedAgents.forEach((id) => introducedAgentsRef.current.add(id));
      voiceRuntime.queueHandoffGreeting(
        buildSessionResumePromptFromCheckpoint({
          checkpoint: existingCp,
          activeAgentName: persona.name,
        })
      );
      flashScreenSyncBadge(`↩ Resuming from: ${existingCp.lastUserTopic.slice(0, 44)}`);
    }
    await voiceRuntime.startSession({ startListening });
  }

  function handleVoiceNarrate(textToSpeak: string): void {
    void voiceRuntime.narrateThroughApi(textToSpeak).then(() => {
      setVaultTick((t) => t + 1);
    });
  }

  async function runDiagnostics(): Promise<void> {
    const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
    const ping = await driver.upsert('gate3_ping', 'phase_a', { ok: true });
    checks.push({
      name: '1. Modular Top Shell & IndexedDB Pursuit Persistence',
      ok: Boolean(ping.etag),
      detail: `Scenario=${workspace.scenarioId} | Version=${activeBranch.pursuitVersionTag} | Checkpoints=${workspace.checkpoints.length}`,
    });
    checks.push({
      name: '2. Kosh Vault Local Ciphertext Cache & 6+1 Router',
      ok: vaultSnap.catalogModels.length >= 6,
      detail: `Unlocked=${vaultSnap.isKeyed} | LocalCachedVault=${vaultSnap.hasLocalEncryptedVault} | Models=${vaultSnap.catalogModels.length}`,
    });
    const triage = await decision2.evaluateBatch({
      sharedContext: activeBranch.strategy.narrativeVision,
      questions: [{ id: 'q1', type: 'choice', prompt: 'Mode?', options: ['open_vision', 'co_architect'] }],
      preferLiveApi: vaultSnap.hasGoogleKey,
    });
    checks.push({
      name: '3. Decision 2 Triage & 11-Agent Prerequisite DAG',
      ok: triage.answers.length === 1 && AGENT_DAG_SPECS.length === 11,
      detail: `Stage=${activeBranch.stageStatus} | Agents=${AGENT_DAG_SPECS.length}`,
    });
    const vSnap = voiceRuntime.getSnapshot();
    checks.push({
      name: '4. Kosh Voice Agents API, Barge-In Guard & VAQI Telemetry',
      ok: voiceRuntime.listAvailableDrivers().length >= 2 && vSnap.vaqi.vaqiScore >= 40,
      detail: `Driver=${vaultSnap.activeVoiceDriver} | Guard=${vSnap.roomAcousticsMode} | VAQI=${vSnap.vaqi.vaqiScore} (L_p50=${vSnap.vaqi.p50TurnLatencyMs ?? 'n/a'}ms, Suppressed=${vSnap.vaqi.suppressedFalseBargeIns})`,
    });
    setGate3Results(checks);
  }

  const visibleVoiceTurns = useMemo(
    () => (liveSnap?.recentTranscript || []).filter((t) => !t.silent),
    [liveSnap?.recentTranscript]
  );

  // AUTH GATE SCREEN
  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-box">
          <BrandMark
            title="ANCHOR"
            subtitle="Voice-Led Agentic Infrastructure Studio"
            size="lg"
            inverted={canvasTheme === 'crucible'}
            logoDataUrl={logos.corporate?.dataUrl}
          />
          <p style={{ color: 'var(--anvaya-ink-muted)', fontSize: 13.5, lineHeight: 1.55, marginTop: 14 }}>
            Sign in to launch your multi-agent architecture pursuit studio, encrypted Kosh Key Vault, and pursuit-timeline versioning workspace.
          </p>
          {authError && (
            <div className="card-calm" style={{ borderColor: 'var(--anvaya-accent)', color: 'var(--anvaya-accent)' }}>
              {authError}
            </div>
          )}
          <div className="gma-grid">
            <button className="shell-btn primary" onClick={() => void handleLogin('google')}>
              Continue with Google
            </button>
            <button className="shell-btn" onClick={() => void handleLogin('microsoft')}>
              Continue with Microsoft
            </button>
            <button className="shell-btn" onClick={() => void handleLogin('apple')}>
              Continue with Apple
            </button>
            <button className="shell-btn accent" onClick={() => void handleLogin('sandbox')}>
              Open Local Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }

  const walletPct = Math.min(
    100,
    Math.round((vaultSnap.spentUsd / Math.max(0.01, vaultSnap.walletCapUsd)) * 100)
  );
  const driveConnected = hasValidDriveAccess(session);

  return (
    <div className="shell-root">
      {/* ZONE 1: ISOLATED NON-WRAPPING TOP SHELL BAR (ZERO MENU CLIPPING!) */}
      <TopShellBar
        session={session}
        canvasTheme={canvasTheme}
        driveConnected={driveConnected}
        logos={logos}
        activeDealId={activeDealId}
        localDeals={localDealRegistry.entries.map((e) => e.meta)}
        clientName={activeBranch.strategy.clientName}
        mandateTitle={activeBranch.strategy.mandateTitle}
        pursuitVersionTag={activeBranch.pursuitVersionTag}
        stageStatus={activeBranch.stageStatus}
        canNavigateBack={
          openDrawer !== 'none' ||
          inspectingAgentId !== null ||
          activeStageId !== 'stage_1_reqs' ||
          navStack.length > 0
        }
        backLabel={
          openDrawer !== 'none'
            ? 'Close Drawer'
            : inspectingAgentId !== null
              ? 'Back to Wave Overview'
              : 'Back to Previous Stage'
        }
        onNavigateHome={handleNavigateHome}
        onNavigateBack={() => {
          void handleNavigateBack();
        }}
        dealViewMode={dealViewMode}
        onChangeDealViewMode={setDealViewMode}
        isDirty={isDirty}
        lastSavedAt={lastSavedAt}
        onSaveCheckpoint={handleSaveCheckpoint}
        onSelectLocalDeal={openDealById}
        onCreateBlankDeal={() => createNewBlankDeal()}
        onLoadSampleTemplate={(scenarioId) => createDealFromSampleTemplate(scenarioId)}
        walletDisplaySpent={vault.formatUsdInWalletCurrency(vaultSnap.spentUsd, 2)}
        walletDisplayCap={vault.formatUsdInWalletCurrency(vaultSnap.walletCapUsd, 0)}
        walletPct={walletPct}
        onOpenWallet={() => {
          setVaultInitialTab('wallet');
          setOpenDrawer('vault');
        }}
        vaultUnlocked={vaultSnap.isKeyed}
        vaultProviderCount={vaultSnap.configuredProviders.length}
        hasSavedVaultEnvelope={
          vaultSnap.hasLocalEncryptedVault || vault.getCachedDriveVaults().length > 0
        }
        onOpenVault={() => {
          setVaultInitialTab('vault');
          setOpenDrawer('vault');
        }}
        onOpenRouting={() => {
          setVaultInitialTab('routing');
          setOpenDrawer('vault');
        }}
        catalogSkuCount={countTotalCatalogSkus(catalog)}
        onOpenCatalog={() => setCatalogModalOpen(true)}
        activeMemoryCount={
          globalMemoryEntries.length + dealMemoryEntries.filter((m) => m.status === 'active').length
        }
        onOpenMemory={() => setOpenDrawer('memory')}
        onOpenDealsDrawer={() => {
          setOpenDrawer('deals');
          if (session.provider === 'google' && extConfig?.drive?.dealsFolderId) {
            void ensureDriveToken()
              .then((tok) => listDealsInVault(tok, extConfig.drive!.dealsFolderId!))
              .then(setDriveDeals)
              .catch((e: unknown) =>
                setDriveStatus(e instanceof Error ? e.message : 'Drive listing failed.')
              );
          }
        }}
        onOpenDiagnostics={() => {
          setOpenDrawer('gate3');
          void runDiagnostics();
        }}
        onConnectDrive={() => {
          void ensureDriveToken().catch((e: unknown) =>
            setDriveStatus(e instanceof Error ? e.message : 'Drive authorization cancelled.')
          );
        }}
        onSignOut={handleLogout}
      />

      {/* ZONES 2 & 3: SPLIT-SEAM SPEAKER PANE + FOCUSED SINGLE-STAGE WORKSPACE */}
      <main className="studio-split-shell">
        {!dockCollapsed && (
          <div className="speaker-pane-wrap">
            <RunningCommentaryDock
              key={activeDealId}
              persona={persona}
              activeGeo={activeGeo}
              advisorCfg={advisorCfg}
              onOpenAdvisorModal={() => setAdvisorModalOpen(true)}
              activeVoiceDriver={vaultSnap.activeVoiceDriver}
              onOpenVoiceDriverRouter={() => {
                setVaultInitialTab('routing');
                setOpenDrawer('vault');
              }}
              roomAcousticsMode={roomAcousticsMode}
              onChangeRoomAcousticsMode={(m) => {
                setRoomAcousticsMode(m);
                voiceRuntime.updateSettings({ roomAcousticsMode: m });
              }}
              onManualInterrupt={() => voiceRuntime.interruptNow()}
              vaultHasGoogleKey={vaultSnap.hasGoogleKey}
              hasSavedVaultEnvelope={vaultSnap.hasLocalEncryptedVault}
            vaultKeyPromptVisible={vaultKeyPromptVisible}
            onDismissVaultPromptAndOpenVault={() => {
              setVaultKeyPromptVisible(false);
              setVaultInitialTab('vault');
              setOpenDrawer('vault');
            }}
            liveSnap={liveSnap}
            micBarDomRef={micBarDomRef}
            onConnectVoice={(listen, fallback) => void handleConnectVoice(listen, fallback)}
            onPauseOrResumeVoice={() => {
              if (liveSnap?.paused) void liveVoice.resumeConversation();
              else liveVoice.pauseConversation();
            }}
            onToggleMic={() => void liveVoice.setListeningEnabled(!liveSnap?.listeningEnabled)}
            onDisconnectVoice={() => liveVoice.disconnect()}
            onToggleAutoPause={(v) => liveVoice.setAutoPauseAfterTurn(v)}
            onToggleSpeakerMute={() => liveVoice.setSpeakerMuted(!liveSnap?.speakerMuted)}
            visibleVoiceTurns={visibleVoiceTurns}
            commentary={activeBranch.commentary}
              busyTurn={busyTurn}
              activeSpecialistBadge={
                activeVoiceSpecialistId && activeSpecialistMeta
                  ? {
                      wbsCode: activeSpecialistMeta.wbsCode,
                      title: `${resolveSpecialistHumanName(
                        activeVoiceSpecialistId,
                        activeCountryCode,
                        principalPersona.name,
                        specialistOverrides
                      )} · ${activeSpecialistMeta.title}`,
                    }
                  : null
              }
              principalAdvisorName={principalPersona.name}
              onReturnToPrincipalAdvisor={() => handleReturnToPrincipalAdvisor()}
              screenSyncStatus={screenSyncStatus}
              syncingScreen={syncingScreen}
              onForceSyncScreenFromConversation={() => void syncScreenFromConversation()}
              onInspectTurnDeleteImpact={(turnId) =>
                analyzeTurnDeletionImpact(getLatestActiveBranch(), turnId)
              }
              onConfirmDeleteTurn={(turnId, updateDesign) => {
                mutateActiveBranch((b) => deleteCommentaryTurnWithImpact(b, turnId, updateDesign));
                flashScreenSyncBadge(
                  updateDesign
                    ? '🗑 Deleted turn & reverted linked design inputs'
                    : '🗑 Deleted chat entry (kept locked design)'
                );
              }}
              onPruneNonDesignChatter={() => {
                let pruned = 0;
                mutateActiveBranch((b) => {
                  const res = pruneNonDesignChatter(b);
                  pruned = res.prunedCount;
                  return res.nextBranch;
                });
                flashScreenSyncBadge(
                  pruned > 0
                    ? `🧹 Pruned ${pruned} non-design chatter turn(s)`
                    : '✓ No non-design chatter to prune'
                );
              }}
              onSubmitCommentaryTurn={(txt) => void handleCommentarySubmit(txt)}
            />
          </div>
        )}

        <div className="seam-divider-rail">
          <button
            type="button"
            className={'seam-toggle-handle ' + (dockCollapsed ? 'collapsed-mode' : '')}
            title={
              dockCollapsed
                ? 'Show Speaker & Running Commentary (Cmd/Ctrl + \\)'
                : 'Hide Speaker for Full-Width Read / Review (Cmd/Ctrl + \\)'
            }
            onClick={() => setDockCollapsed((d) => !d)}
          >
            {dockCollapsed ? '› Show Speaker' : '‹ Hide Speaker'}
          </button>
        </div>

        <div className="workspace-pane-wrap">
          <PursuitCoordinationWorkspace
            key={activeDealId}
            branch={activeBranch}
            branches={workspace.branches}
            checkpoints={workspace.checkpoints}
            midPursuitPresets={activeScenarioDef.midPursuitPresets}
            dealViewMode={dealViewMode}
            liveLlmMode={liveLlmMode}
            onToggleLiveLlmMode={setLiveLlmMode}
            agentSpeaking={Boolean(liveSnap?.agentSpeaking)}
            activeStageId={activeStageId}
            inspectingAgentId={inspectingAgentId}
            activeViewRequest={activeViewRequest}
            onActiveViewportChanged={setActiveViewportSummary}
            onNavigateView={handleNavigateView}
            onSwitchBranch={(branchId) => {
            persistWorkspace({ ...workspaceRef.current, activeBranchId: branchId }, false);
          }}
          onRestoreCheckpoint={(chk: PursuitCheckpointSnapshot) => {
            const curWs = workspaceRef.current;
            const restored = JSON.parse(JSON.stringify(chk.payloadSnapshot)) as PursuitBranchPayload;
            const exists = curWs.branches.some((b) => b.branchId === restored.branchId);
            const nextBranches = exists
              ? curWs.branches.map((b) => (b.branchId === restored.branchId ? restored : b))
              : curWs.branches.concat([restored]);
            persistWorkspace(
              { ...curWs, activeBranchId: restored.branchId, branches: nextBranches },
              false
            );
          }}
          onFreezeRequirements={(allowProvisional) => {
            mutateActiveBranch((b) => freezeRequirementsAndInjectMemory(b, allowProvisional));
          }}
          onStepNextWave={() => {
            mutateActiveBranch((b) => stepNextAgentWave(b).nextBranch);
          }}
          onRunAllWaves={() => {
            mutateActiveBranch((b) => runAllPendingAgentWaves(b));
          }}
          onPreviewMidPursuitChange={(proposal: StagedChangeProposal) => {
            mutateActiveBranch((b) => previewMidPursuitChange(b, proposal));
          }}
          onCommitStagedChange={(allowConflict) => {
            mutateActiveBranch((b) => applyStagedChangeToBranch(b, allowConflict));
            handleSaveCheckpoint(`Committed ${activeBranch.stagedImpactReport?.candidatePursuitVersion || 'Update'}`);
          }}
          onForkWithStagedChange={() => {
            const forkedWs = forkBranchWithStagedChange(workspaceRef.current);
            persistWorkspace(forkedWs, true);
          }}
          onDiscardStagedChange={() => {
            mutateActiveBranch((b) => ({ ...b, stagedImpactReport: null }));
          }}
          onConfirmRequirement={(reqId) => {
            mutateActiveBranch((b) => {
              const next: PursuitBranchPayload = {
                ...b,
                requirements: b.requirements.map((r) =>
                  r.reqId === reqId
                    ? { ...r, provenance: 'confirmed_user', version: r.version + 1, updatedAt: new Date().toISOString() }
                    : r
                ),
              };
              return syncRequirementsIntoAgentMemory(next);
            });
          }}
          onAddCustomRequirement={(title, metric, statement) => {
            mutateActiveBranch((b) => {
              const newId = `REQ-00${b.requirements.length + 1}`;
              const next: PursuitBranchPayload = {
                ...b,
                requirements: b.requirements.concat([
                  {
                    reqId: newId,
                    category: 'workload_latency',
                    title,
                    statement,
                    targetMetric: metric,
                    provenance: 'confirmed_user',
                    assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage', 'role_6b_network', 'role_7_mdc'],
                    version: 1,
                    updatedAt: new Date().toISOString(),
                  },
                ]),
              };
              return syncRequirementsIntoAgentMemory(next);
            });
          }}
          onUpdateIntakeLedger={(patch: IntakeLedgerPatch) => {
            mutateActiveBranch((b) => updateIntakeLedgerAndSync(b, patch, { provenance: 'user_locked' }));
            if (patch.clientName) syncDealNameInRegistry(patch.clientName);
          }}
          onApplyExplicitAssumptions={() => {
            mutateActiveBranch((b) => updateIntakeLedgerAndSync(b, {}, { applyExplicitAssumptions: true }));
          }}
          onUpdateStrategyPhysics={(patch) => {
            mutateActiveBranch((b) => updateStrategyPhysicsAndRipple(b, patch));
          }}
          onUpdateComputeStorage={(patch) => {
            mutateActiveBranch((b) => updateComputeStorageAndRipple(b, patch));
          }}
          onUpdateNetworkFabric={(patch: Partial<NetworkFabricDesignInput>) => {
            mutateActiveBranch((b) => updateNetworkFabricAndRipple(b, patch));
          }}
          onToggleOptionalSpecialist={(agentId, enabled, prompt) => {
            mutateActiveBranch((b) => toggleOptionalSpecialist(b, agentId, enabled, prompt));
          }}
          activeVoiceSpecialistId={activeVoiceSpecialistId}
          onHandoffToSpecialistVoice={(agentId) => handleHandoffToSpecialistVoice(agentId)}
          playbook={playbook}
          systemRag={systemRag}
          onOpenPlaybooksModal={() => setPlaybooksModalOpen(true)}
          onOpenTeamRosterModal={() => setTeamRosterModalOpen(true)}
          specialistOverrides={specialistOverrides}
          principalAdvisorName={principalPersona.name}
          principalCountryCode={activeCountryCode}
          onRecalculateAllQueuedWaves={() => {
            mutateActiveBranch((b) => recalculateAllQueuedWaves(b));
            flashScreenSyncBadge('🟢 Recalculated All Queued Waves — System Synced');
          }}
          onChangeSyncMode={(mode) => {
            mutateActiveBranch((b) => setDesignSyncMode(b, mode));
            flashScreenSyncBadge(
              mode === 'auto_cascade'
                ? '⚡ Switched to Auto-Cascade Mode'
                : '📋 Switched to Manual Queue Mode'
            );
          }}
          onUpdateSiteMdc={(patch: Partial<SiteMdcDesignInput>) => {
            mutateActiveBranch((b) => updateSiteMdcDesignAndSync(b, patch));
          }}
          onUpdatePhysicalFacility={(patchOrUpdater, changeNote) => {
            mutateActiveBranch((b) =>
              updatePhysicalFacilityAndSync(b, patchOrUpdater, changeNote)
            );
          }}
          onApplyPueChoice={(choice) => {
            mutateActiveBranch((b) => applyPueReconciliationChoice(b, choice, playbook));
            flashScreenSyncBadge(
              choice === 'adopt_engineered'
                ? '⚡ Adopted Site-Engineered PUE & Re-Synced'
                : '✓ Kept Expected Contractual PUE'
            );
          }}
          onIssuePrincipalRework={(agentId: SpecialistAgentId, directive: string) => {
            mutateActiveBranch((b) => issuePrincipalReworkDirective(b, agentId, directive));
          }}
          onCompileCoSProposal={() => {
            mutateActiveBranch((b) => finalizeProposalWithCoS(b, dealViewMode));
          }}
          onDownloadProposalMd={() => {
            const compiled =
              activeBranch.designDocument.cosCompiledMarkdown ||
              finalizeProposalWithCoS(activeBranch, dealViewMode).designDocument.cosCompiledMarkdown ||
              '';
            const blob = new Blob([compiled], { type: 'text/markdown' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${workspace.scenarioId}-${activeBranch.pursuitVersionTag}-${dealViewMode}.md`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          }}
          onDownloadPursuitJson={() => {
            const exportPayload = {
              ...workspace,
              lastTouchCheckpoint: loadConversationCheckpoint(
                activeDealIdRef.current,
                workspace.cumulativeMemorySummary
              ),
            };
            const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${workspace.scenarioId}-${activeBranch.pursuitVersionTag}.pursuit.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          }}
            onVoiceNarrate={handleVoiceNarrate}
          />
        </div>
      </main>

      {/* ADVISOR & MULTILINGUAL ROOM MODAL */}
      <AdvisorConfigModal
        isOpen={advisorModalOpen}
        onClose={() => setAdvisorModalOpen(false)}
        advisorCfg={advisorCfg}
        activeGeo={activeGeo}
        persona={principalPersona}
        siteCity={activeBranch.intakeLedger?.locationCity || 'Mumbai'}
        onUpdateProfile={(patch) => updateDealAdvisorProfile((prev) => ({ ...prev, ...patch }))}
      />

      {/* ENGINEERING PLAYBOOKS & RULES STUDIO (PHASE B4A) */}
      <PlaybooksModal
        isOpen={playbooksModalOpen}
        playbook={playbook}
        onUpdatePlaybook={(nextPb) => {
          setPlaybook(nextPb);
          savePlaybookSet(nextPb);
        }}
        onClose={() => setPlaybooksModalOpen(false)}
      />

      {/* SPECIALIST TEAM ROSTER & 4-PART VOICE FINGERPRINTS (PHASE B4 STEP 1) */}
      <TeamRosterModal
        isOpen={teamRosterModalOpen}
        principalName={principalPersona.name}
        principalVoiceId={principalPersona.voiceId}
        countryCode={activeCountryCode}
        voiceEngine={advisorCfg.voiceEngine}
        hasSarvamKey={vaultSnap.configuredProviders.includes('sarvam')}
        overrides={specialistOverrides}
        activeVoiceSpecialistId={activeVoiceSpecialistId}
        onChangeVoiceEngine={(engine) => {
          const updatedProfile: DealAdvisorProfileConfig = {
            ...advisorProfileRef.current,
            voiceEngine: engine,
          };
          advisorProfileRef.current = updatedProfile;
          setAdvisorProfile(updatedProfile);
          persistWorkspace({ ...workspaceRef.current, advisorProfile: updatedProfile }, true);
          flashScreenSyncBadge(
            engine === 'sarvam_bulbul'
              ? '🎙 Switched deal to Sarvam Bulbul v3 Indian Voices'
              : '🎙 Switched deal to Gemini Live Native (en-IN)'
          );
        }}
        onUpdateOverride={(agentId, patch) => {
          setSpecialistOverrides((prev) => {
            const next = {
              ...prev,
              [agentId]: { ...(prev[agentId] || {}), ...patch },
            };
            saveSpecialistOverrides(next);
            return next;
          });
        }}
        onResetAllOverrides={() => {
          setSpecialistOverrides({});
          saveSpecialistOverrides({});
          flashScreenSyncBadge('↺ Reset Specialist Team Roster to OEM defaults');
        }}
        onHandoffToSpecialist={(agentId) => handleHandoffToSpecialistVoice(agentId)}
        onClose={() => setTeamRosterModalOpen(false)}
      />

      {/* MASTER CATALOG STUDIO MODAL (PHASE B HARDWARE REFERENCE) */}
      <MasterCatalogModal
        isOpen={catalogModalOpen}
        onClose={() => setCatalogModalOpen(false)}
        catalog={catalog}
        canUndoCatalog={catalogHistory.length > 0}
        onCommitCatalog={(nextCat) => {
          setCatalogHistory((h) => [catalogRef.current, ...h].slice(0, 8));
          catalogRef.current = nextCat;
          setCatalog(nextCat);
          void driver.upsert('catalogs', 'active_master_catalog_v3', nextCat).catch(() => {});
        }}
        onUndoCatalog={() => {
          if (catalogHistory.length === 0) return;
          const prev = catalogHistory[0];
          setCatalogHistory((h) => h.slice(1));
          catalogRef.current = prev;
          setCatalog(prev);
        }}
        onSyncCatalogToDrive={async () => {
          if (!extConfig?.drive?.catalogFileId) throw new Error('catalogFileId missing.');
          const tok = await ensureDriveToken();
          await saveRestrictedCatalogToDrive(tok, extConfig.drive.catalogFileId, catalogRef.current);
        }}
        canSyncToDrive={Boolean(session.provider === 'google' && extConfig?.drive?.catalogFileId)}
        activeComputeSkuId="CMP-DLC-265KW-WARM"
        activeContainerSkuId="MDC-2MW-HEAVY-BAY"
        onSelectComputeSkuForDeal={() => {}}
        onSelectContainerSkuForDeal={() => {}}
        showUnitCosts={dealViewMode !== 'external'}
        currency="INR"
        fxRate={1}
      />

      {/* SLIDE-OVER DRAWERS (100dvh FLEX-COLUMN — ZERO CLIPPING) */}
      {openDrawer !== 'none' && (
        <div className="drawer-overlay" onClick={() => setOpenDrawer('none')}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <h3 className="editorial-title" style={{ fontSize: 21 }}>
                {openDrawer === 'vault'
                  ? 'Key Vault, Kosh 6+1 Router & Wallet'
                  : openDrawer === 'deals'
                    ? 'Deals & Branches Manager (Local + Cloud)'
                    : openDrawer === 'memory'
                      ? 'Global & Pursuit Memory Rules'
                      : 'System Diagnostics'}
              </h3>
              <button type="button" className="shell-btn" onClick={() => setOpenDrawer('none')}>
                Close
              </button>
            </div>

            <div className="drawer-body">
              {openDrawer === 'vault' && (
                <KoshVaultDrawer
                  appSlug="anchor"
                  vault={vault}
                  googleAccessToken={driveConnected ? session.accessToken : undefined}
                  userEmail={session.email}
                  activeDealId={activeDealId}
                  initialTab={vaultInitialTab}
                  onRequestDriveConnect={async () => {
                    try {
                      return await ensureDriveToken();
                    } catch {
                      return undefined;
                    }
                  }}
                  personaId={advisorCfg.presetId}
                  onSelectPersona={(pid) => {
                    const found = findPersonaInGlobalRegistry(pid);
                    if (found) {
                      updateDealAdvisorProfile((prev) => ({
                        ...prev,
                        countryCode: found.countryCode,
                        countryAutoFromCity: false,
                        countryManualOverride: true,
                        presetId: found.id,
                        customName: found.name,
                        gender: found.gender,
                        voiceId: found.voiceId,
                      }));
                    }
                  }}
                  canvasTheme={canvasTheme}
                  onSelectCanvasTheme={setCanvasTheme}
                  whiteLabel={dealViewMode === 'external'}
                  onToggleWhiteLabel={(val) => setDealViewMode(val ? 'external' : 'internal')}
                  logos={logos}
                  onLogosChanged={() => setLogos(loadBrandLogos('anchor'))}
                  onVaultUpdated={() => setVaultTick((t) => t + 1)}
                />
              )}

              {openDrawer === 'deals' && (
                <DealManagerDrawer
                  activeDealId={activeDealId}
                  localDeals={localDealRegistry.entries.map((e) => e.meta)}
                  activeBranches={workspace.branches}
                  activeBranchId={workspace.activeBranchId}
                  driveConnected={driveConnected}
                  driveDeals={driveDeals}
                  driveStatus={driveStatus}
                  onSelectLocalDeal={openDealById}
                  onCreateBlankDeal={createNewBlankDeal}
                  onCreateDealFromTemplate={createDealFromSampleTemplate}
                  onRenameLocalDeal={(dealId, newName) => {
                    const curReg = localDealRegistryRef.current;
                    const updated = curReg.entries.map((e) => {
                      if (e.meta.dealId !== dealId) return e;
                      const renamedWs: PursuitWorkspaceState = {
                        ...e.workspace,
                        branches: e.workspace.branches.map((b) => ({
                          ...b,
                          strategy: { ...b.strategy, clientName: newName },
                        })),
                      };
                      return {
                        meta: { ...e.meta, dealName: newName, updatedAt: new Date().toISOString() },
                        workspace: renamedWs,
                      };
                    });
                    const activeEnt =
                      updated.find((e) => e.meta.dealId === curReg.activeDealId) ?? updated[0];
                    persistRegistryAndWorkspace(
                      { ...curReg, entries: updated },
                      activeEnt.workspace,
                      true
                    );
                  }}
                  onDeleteLocalDeal={(dealId) => {
                    const curReg = localDealRegistryRef.current;
                    const remaining = curReg.entries.filter((e) => e.meta.dealId !== dealId);
                    if (remaining.length === 0) {
                      const curProf = advisorProfileRef.current;
                      const freshWs = createBlankDealWorkspace('Untitled Pursuit', curProf);
                      const fallbackId = `deal-${Date.now().toString(36)}`;
                      const agentName = resolveEffectivePersonaAndLocale(curProf, 'Guwahati').persona.name;
                      persistRegistryAndWorkspace(
                        {
                          activeDealId: fallbackId,
                          entries: [
                            {
                              meta: {
                                dealId: fallbackId,
                                dealName: freshWs.branches[0].strategy.clientName,
                                scenarioId: freshWs.scenarioId,
                                advisorName: agentName,
                                updatedAt: new Date().toISOString(),
                                pursuitVersionTag: freshWs.branches[0].pursuitVersionTag,
                                branchCount: freshWs.branches.length,
                              },
                              workspace: freshWs,
                            },
                          ],
                        },
                        freshWs,
                        true
                      );
                      setScreenSyncStatus(null);
                      setDealMemoryEntries([]);
                      voiceRuntime.restoreDealSessionHistory(
                        [],
                        true,
                        buildLiveTelemetryDigest(freshWs.branches[0], 'stage_1_reqs')
                      );
                      setActiveStageId('stage_1_reqs');
                      setInspectingAgentId(null);
                      setNavStack([]);
                      return;
                    }
                    const nextActive =
                      curReg.activeDealId === dealId
                        ? remaining[0]
                        : remaining.find((e) => e.meta.dealId === curReg.activeDealId) ?? remaining[0];
                    if (nextActive.workspace.advisorProfile) {
                      advisorProfileRef.current = nextActive.workspace.advisorProfile;
                      setAdvisorProfile(nextActive.workspace.advisorProfile);
                    }
                    setScreenSyncStatus(null);
                    setDealMemoryEntries([]);
                    persistRegistryAndWorkspace(
                      { activeDealId: nextActive.meta.dealId, entries: remaining },
                      nextActive.workspace,
                      true
                    );
                    if (curReg.activeDealId === dealId) {
                      const nextBranch =
                        nextActive.workspace.branches.find(
                          (b) => b.branchId === nextActive.workspace.activeBranchId
                        ) ?? nextActive.workspace.branches[0];
                      voiceRuntime.restoreDealSessionHistory(
                        nextActive.workspace.savedVoiceTranscript || [],
                        true,
                        buildLiveTelemetryDigest(nextBranch, 'stage_1_reqs')
                      );
                    }
                  }}
                  onPurgeOtherLocalDeals={() => {
                    const curReg = localDealRegistryRef.current;
                    const activeOnly = curReg.entries.filter(
                      (e) => e.meta.dealId === curReg.activeDealId
                    );
                    if (activeOnly.length > 0) {
                      persistRegistryAndWorkspace(
                        { activeDealId: activeOnly[0].meta.dealId, entries: activeOnly },
                        activeOnly[0].workspace,
                        true
                      );
                    }
                  }}
                  onSwitchBranch={(branchId) => {
                    persistWorkspace({ ...workspaceRef.current, activeBranchId: branchId }, false);
                  }}
                  onDeleteBranch={(branchId) => {
                    const curWs = workspaceRef.current;
                    if (curWs.branches.length <= 1) return;
                    const remaining = curWs.branches.filter((b) => b.branchId !== branchId);
                    const nextActiveId =
                      curWs.activeBranchId === branchId
                        ? remaining[0].branchId
                        : curWs.activeBranchId;
                    persistWorkspace(
                      { ...curWs, activeBranchId: nextActiveId, branches: remaining },
                      false
                    );
                  }}
                  onRefreshDriveDeals={() => {
                    if (session.provider === 'google' && extConfig?.drive?.dealsFolderId) {
                      void ensureDriveToken()
                        .then((tok) => listDealsInVault(tok, extConfig.drive!.dealsFolderId!))
                        .then((list) => {
                          setDriveDeals(list);
                          setDriveStatus(`Synced ${list.length} cloud deal(s).`);
                        })
                        .catch((e: unknown) =>
                          setDriveStatus(e instanceof Error ? e.message : 'Drive listing failed.')
                        );
                    } else {
                      setDriveStatus('Sign in with Google and configure dealsFolderId to sync Drive deals.');
                    }
                  }}
                  onTrashDriveDeal={(fileId) => {
                    void ensureDriveToken()
                      .then((tok) =>
                        trashDealInVault(tok, fileId).then(() => {
                          setDriveDeals((prev) => prev.filter((x) => x.fileId !== fileId));
                          setDriveStatus('Moved cloud deal to Google Drive Trash.');
                        })
                      )
                      .catch((e: unknown) =>
                        setDriveStatus(e instanceof Error ? e.message : 'Trash failed.')
                      );
                  }}
                />
              )}

              {openDrawer === 'memory' && (
                <div className="drawer-scroll-region" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
                  <div className="card-calm" style={{ marginBottom: 0, display: 'flex', gap: 6 }}>
                    <input
                      className="shell-input"
                      placeholder="Pin global standing architectural rule..."
                      value={manualRuleDraft}
                      onChange={(e) => setManualRuleDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="shell-btn accent"
                      onClick={() => {
                        if (!manualRuleDraft.trim()) return;
                        void memory
                          .proposeEntries(GLOBAL_ARCHITECT_MEMORY_SCOPE, [
                            {
                              category: 'constraint',
                              topicKey: `pin_${Date.now()}`,
                              statement: manualRuleDraft.trim(),
                              visibility: 'shared',
                            },
                          ])
                          .then(() => {
                            setManualRuleDraft('');
                            return refreshMemoryLedgers(activeDealIdRef.current);
                          });
                      }}
                    >
                      Save
                    </button>
                  </div>
                  <strong>Global Standing Rules ({globalMemoryEntries.length})</strong>
                  {globalMemoryEntries.map((m) => (
                    <div key={m.id} className="card-calm" style={{ marginBottom: 0 }}>
                      {m.statement}
                    </div>
                  ))}
                  <strong>Pursuit Commentary Ledger ({dealMemoryEntries.length})</strong>
                  {dealMemoryEntries.map((m) => (
                    <div key={m.id} className="card-calm" style={{ marginBottom: 0 }}>
                      {m.statement}
                    </div>
                  ))}
                </div>
              )}

              {openDrawer === 'gate3' && (
                <div className="drawer-scroll-region" style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
                  {gate3Results.map((r) => (
                    <div key={r.name} className="card-calm" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{r.name}</strong>
                        <span className="mono-tag" style={{ color: r.ok ? 'var(--status-ok)' : 'var(--anvaya-accent)' }}>
                          {r.ok ? 'PASS' : 'CHECK'}
                        </span>
                      </div>
                      <div className="mono-tag" style={{ marginTop: 4 }}>{r.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GRACEFUL EXIT CONFIRMATION MODAL (NEVER KILLS APP SILENTLY ON BACK) */}
      {exitConfirmOpen && (
        <div className="exit-modal-overlay" onClick={() => setExitConfirmOpen(false)}>
          <div className="exit-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="editorial-title" style={{ fontSize: 22, margin: 0 }}>
              Leave ANCHOR Studio?
            </h3>
            <p style={{ fontSize: 13, lineHeight: 1.5, opacity: 0.85, margin: '8px 0 14px 0' }}>
              You are at the main screen of <strong>{activeBranch.strategy.clientName}</strong>.
              {liveSnap?.connected
                ? ' Your live voice session is still active.'
                : ' All recent pursuit updates can be saved cleanly before leaving.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() => setExitConfirmOpen(false)}
              >
                Stay in Studio
              </button>
              <button
                type="button"
                className="shell-btn accent"
                onClick={() => {
                  handleSaveCheckpoint();
                  liveVoice.disconnect(true);
                  allowBrowserExitRef.current = true;
                  setExitConfirmOpen(false);
                  if (typeof window !== 'undefined') {
                    window.history.go(-2);
                  }
                }}
              >
                Save &amp; Exit Gracefully
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

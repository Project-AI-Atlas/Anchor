import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvisorConfigModal } from './components/AdvisorConfigModal';
import { BrandMark } from './components/BrandMark';
import {
  KoshVaultDrawer,
  type KoshDrawerTabId,
} from './components/KoshVaultDrawer';
import { MasterCatalogModal } from './components/MasterCatalogModal';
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
  applyStagedChangeToBranch,
  createCheckpointSnapshot,
  finalizeProposalWithCoS,
  forkBranchWithStagedChange,
  freezeRequirementsAndInjectMemory,
  issuePrincipalReworkDirective,
  previewMidPursuitChange,
  processUnstructuredCommentaryTurn,
  runAllPendingAgentWaves,
  stepNextAgentWave,
  syncRequirementsIntoAgentMemory,
  updateComputeStorageAndRipple,
  updateStrategyPhysicsAndRipple,
} from './workflow/pursuitEngine';
import { createDefaultComputeStorageInput } from './workflow/computeStorageEngine';
import {
  buildLiveTelemetryDigest,
  KOSH_STATE_EXTRACTOR_SYSTEM_PROMPT,
  parseKoshExtractedStateJson,
  parseStructuredComputeToolArgs,
  parseStructuredStrategyToolArgs,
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
        strategyPhysics: phys,
        computeStorageDesign:
          b.computeStorageDesign ?? createDefaultComputeStorageInput(phys),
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
      'Creates a clean blank deal with zero pre-filled assumptions and opens Stage 1.',
    parameters: {
      type: 'OBJECT',
      properties: {
        clientName: { type: 'STRING', description: 'Customer or deal name.' },
        mandateTitle: { type: 'STRING', description: 'Optional short mandate title.' },
      },
      required: ['clientName'],
    },
  },
  {
    name: 'set_deal_sizing_inputs',
    description:
      'Locks primary sizing inputs on screen (Demand-Up sessions, Envelope-Down MW AI Factory, or Mobile Classical-ML container count), recalculates hardware immediately, and returns exact canonical telemetry.',
    parameters: {
      type: 'OBJECT',
      properties: {
        clientName: { type: 'STRING', description: 'Customer or deal name if newly given.' },
        sizingDirection: {
          type: 'STRING',
          description: 'bottom_up_demand, top_down_envelope, or fleet_unit_x_sites.',
        },
        scaleValue: {
          type: 'NUMBER',
          description: 'Numeric scale: MW for top_down_envelope, peak sessions for bottom_up_demand, or container count for fleet_unit_x_sites.',
        },
        contractHorizonYears: { type: 'NUMBER', description: 'Contract duration in years (e.g. 5).' },
        summaryNote: { type: 'STRING', description: '1-sentence summary of the user mandate or requirement.' },
      },
      required: ['sizingDirection', 'scaleValue', 'summaryNote'],
    },
  },
  {
    name: 'set_workload_and_hardware_mix',
    description:
      'Updates Model Selector %, AI Factory aaS %, latency ceiling ms, Coherent SMP, or Wave B1 rack/spare settings and returns exact recalculated telemetry.',
    parameters: {
      type: 'OBJECT',
      properties: {
        fastStructuredPct: { type: 'NUMBER', description: 'Model Selector % Fast Structured SLMs.' },
        conversationalRagPct: { type: 'NUMBER', description: 'Model Selector % Conversational & RAG.' },
        longContextAuditPct: { type: 'NUMBER', description: 'Model Selector % Long-Context Audit.' },
        deepReasoningAgenticPct: { type: 'NUMBER', description: 'Model Selector % Deep Reasoning & Agents.' },
        bareMetalGpuAasPct: { type: 'NUMBER', description: 'AI Factory % Bare-Metal GPUaaS.' },
        serverlessMaasPct: { type: 'NUMBER', description: 'AI Factory % Serverless MaaS.' },
        agenticRagAasPct: { type: 'NUMBER', description: 'AI Factory % Agentic & RAG-aaS.' },
        latencyCeilingMs: { type: 'NUMBER', description: 'Edge Classical-ML latency ceiling in ms.' },
        rackArchitecture: {
          type: 'STRING',
          description: 'flagship_265kw_w40_cdu, nvl72_135kw_liquid, or rdhx_65kw_modular.',
        },
        spareReservePct: { type: 'NUMBER', description: 'Spare reserve % (0, 5, or 10).' },
        requiresCoherentSmpMemory: { type: 'BOOLEAN', description: 'True for 64 TB Coherent SMP nodes.' },
      },
    },
  },
  {
    name: 'advance_or_refresh_screen',
    description:
      'Refreshes screen telemetry, freezes requirements, steps or runs waves A through D, compiles CoS proposal, or jumps to a stage.',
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
      'Stages a mid-pursuit Strategy, Requirement, or Design change and displays the Principal Architect blast-radius preview on screen.',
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

  const resolvedAdvisor = useMemo(
    () => resolveEffectivePersonaAndLocale(advisorProfile, 'Guwahati'),
    [advisorProfile]
  );
  const persona = resolvedAdvisor.persona;
  const activeGeo = resolvedAdvisor.geo;
  const advisorCfg = resolvedAdvisor.profile;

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
      persistRegistryAndWorkspace(
        { ...localDealRegistryRef.current, activeDealId: dealId },
        hydratedWs,
        true
      );
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
      setNavStack([]);
      setOpenDrawer('none');
    },
    [persistRegistryAndWorkspace]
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
          ...localDealRegistryRef.current.entries,
        ],
      };
      persistRegistryAndWorkspace(nextReg, freshWs, true);
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
      setNavStack([]);
      setOpenDrawer('none');
      return freshWs;
    },
    [persistRegistryAndWorkspace]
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
          ...localDealRegistryRef.current.entries,
        ],
      };
      persistRegistryAndWorkspace(nextReg, freshWs, true);
      setActiveStageId('stage_1_reqs');
      setInspectingAgentId(null);
      setNavStack([]);
      setOpenDrawer('none');
    },
    [persistRegistryAndWorkspace]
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
  }, [activeStageId, advisorModalOpen, catalogModalOpen, inspectingAgentId, navStack, openDrawer]);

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
    void refreshMemoryLedgers(workspace.scenarioId);
  }, [workspace.scenarioId, refreshMemoryLedgers]);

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

  const syncScreenFromConversation = useCallback(
    async (utteranceOverride?: string) => {
      if (syncingScreen) return;
      setSyncingScreen(true);
      try {
        const curBranch = getLatestActiveBranch();
        const recentTranscriptLines = (liveSnapRef.current?.recentTranscript || [])
          .filter((t) => !t.silent && t.speaker === 'user')
          .slice(-4)
          .map((t) => t.text);
        const recentCommentaryLines = curBranch.commentary
          .filter((c) => c.kind === 'user_turn')
          .slice(-4)
          .map((c) => c.message);

        const combinedSnippet = [
          ...(utteranceOverride ? [utteranceOverride] : []),
          ...recentTranscriptLines,
          ...recentCommentaryLines,
        ]
          .filter(Boolean)
          .slice(-5)
          .join('\n');

        if (!combinedSnippet.trim()) {
          flashScreenSyncBadge('Screen is already up to date.');
          return;
        }

        if (vault.isVaultUnlocked()) {
          const rawJson = await vault.runDeepSynthesis({
            appId: 'anchor',
            dealId: activeDealIdRef.current,
            agentRole: 'Screen State Extractor',
            slot: 'decision_triage',
            temperature: 0.0,
            maxOutputTokens: 320,
            systemPrompt: KOSH_STATE_EXTRACTOR_SYSTEM_PROMPT,
            userPrompt: `Current Deal: "${curBranch.strategy.clientName}" (Sizing: ${curBranch.strategyPhysics.sizingDirection}, Blank=${curBranch.hasUserConfiguredPhysics === false}).\nRecent User Inputs:\n${combinedSnippet}`,
          });
          if (rawJson) {
            setVaultTick((t) => t + 1);
            const parsedObj = parseKoshExtractedStateJson(rawJson);
            if (parsedObj && Object.keys(parsedObj).length > 0) {
              const latestB = getLatestActiveBranch();
              const { strategyMetaPatch, physicsPatch, clientNameUpdated } =
                parseStructuredStrategyToolArgs(parsedObj, latestB);
              const csPatch = parseStructuredComputeToolArgs(parsedObj, latestB);
              const reqSummary =
                typeof parsedObj.summaryRequirement === 'string'
                  ? parsedObj.summaryRequirement.trim()
                  : '';

              const appliedFields =
                Object.keys(strategyMetaPatch).length +
                Object.keys(physicsPatch).length +
                Object.keys(csPatch).length +
                (reqSummary ? 1 : 0);

              if (appliedFields > 0) {
                mutateActiveBranch((b) => {
                  let next: PursuitBranchPayload = {
                    ...b,
                    hasUserConfiguredPhysics: true,
                    strategy: { ...b.strategy, ...strategyMetaPatch },
                  };
                  if (Object.keys(physicsPatch).length > 0) {
                    next = updateStrategyPhysicsAndRipple(next, physicsPatch);
                  }
                  if (Object.keys(csPatch).length > 0) {
                    next = updateComputeStorageAndRipple(next, csPatch);
                  }
                  if (
                    reqSummary &&
                    !next.requirements.some(
                      (r) => r.statement.toLowerCase() === reqSummary.toLowerCase()
                    )
                  ) {
                    const newReqId = `REQ-00${next.requirements.length + 1}`;
                    next.requirements = next.requirements.concat([
                      {
                        reqId: newReqId,
                        category: 'workload_latency',
                        title: 'Voice-Captured Mandate Constraint',
                        statement: reqSummary,
                        targetMetric: reqSummary.slice(0, 42),
                        provenance: 'confirmed_user',
                        assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage'],
                        version: 1,
                        updatedAt: new Date().toISOString(),
                      },
                    ]);
                    next = syncRequirementsIntoAgentMemory(next);
                  }
                  return next;
                });

                if (clientNameUpdated) {
                  syncDealNameInRegistry(clientNameUpdated);
                }
                const afterBranch = getLatestActiveBranch();
                const freshDigest = buildLiveTelemetryDigest(afterBranch, activeStageId);
                voiceRuntime.pushAuthoritativeStateUpdate(freshDigest);
                flashScreenSyncBadge(
                  `✓ Screen Synced (${appliedFields} field${appliedFields > 1 ? 's' : ''} updated · ${afterBranch.strategy.clientName})`
                );
                return;
              }
            }
          }
        }

        mutateActiveBranch((b) =>
          processUnstructuredCommentaryTurn(b, utteranceOverride || combinedSnippet)
        );
        const afterBranch = getLatestActiveBranch();
        syncDealNameInRegistry(afterBranch.strategy.clientName);
        const freshDigest = buildLiveTelemetryDigest(afterBranch, activeStageId);
        voiceRuntime.pushAuthoritativeStateUpdate(freshDigest);
        flashScreenSyncBadge(`✓ Screen Synced (${afterBranch.strategy.clientName})`);
      } finally {
        setSyncingScreen(false);
      }
    },
    [
      activeStageId,
      flashScreenSyncBadge,
      mutateActiveBranch,
      syncDealNameInRegistry,
      syncingScreen,
      vault,
      voiceRuntime,
    ]
  );

  const voiceToolHandlerRef = useRef<(name: string, args: Record<string, unknown>) => Promise<string>>(
    async () => 'OK'
  );
  voiceToolHandlerRef.current = async (toolName, args) => {
    if (toolName === 'start_new_blank_deal') {
      const cName =
        typeof args.clientName === 'string' && args.clientName.trim()
          ? args.clientName.trim()
          : 'Untitled Pursuit';
      const mTitle = typeof args.mandateTitle === 'string' ? args.mandateTitle.trim() : undefined;
      const freshWs = createNewBlankDeal(cName, mTitle);
      const digest = buildLiveTelemetryDigest(freshWs.branches[0], 'stage_1_reqs');
      voiceRuntime.pushAuthoritativeStateUpdate(digest);
      flashScreenSyncBadge(`⚡ New Blank Deal: ${freshWs.branches[0].strategy.clientName}`);
      return `Created blank deal "${freshWs.branches[0].strategy.clientName}" on screen. ${digest}`;
    }

    if (toolName === 'set_deal_sizing_inputs') {
      const beforeBranch = getLatestActiveBranch();
      const { strategyMetaPatch, physicsPatch, clientNameUpdated } =
        parseStructuredStrategyToolArgs(args, beforeBranch);
      const note = typeof args.summaryNote === 'string' ? args.summaryNote.trim() : '';

      mutateActiveBranch((b) => {
        let updated: PursuitBranchPayload = {
          ...b,
          hasUserConfiguredPhysics: true,
          strategy: { ...b.strategy, ...strategyMetaPatch },
        };
        if (Object.keys(physicsPatch).length > 0) {
          updated = updateStrategyPhysicsAndRipple(updated, physicsPatch);
        }
        if (note) {
          const newReqId = `REQ-00${updated.requirements.length + 1}`;
          updated.requirements = updated.requirements.concat([
            {
              reqId: newReqId,
              category: 'strategy',
              title: 'Primary Mandate & Sizing Input',
              statement: note,
              targetMetric: note.slice(0, 42),
              provenance: 'confirmed_user',
              assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage', 'role_6b_network'],
              version: 1,
              updatedAt: new Date().toISOString(),
            },
          ]);
          updated = syncRequirementsIntoAgentMemory(updated);
        }
        return updated;
      });

      if (clientNameUpdated) {
        syncDealNameInRegistry(clientNameUpdated);
      }

      const targetStage: StageViewId =
        activeStageId === 'stage_1_reqs' ? 'stage_1_reqs' : 'stage_2_wave_a';
      handleNavigateView(targetStage, null);
      const freshBranch = getLatestActiveBranch();
      const digest = buildLiveTelemetryDigest(freshBranch, targetStage);
      voiceRuntime.pushAuthoritativeStateUpdate(digest);
      flashScreenSyncBadge(
        `⚡ Screen Updated: ${freshBranch.strategy.clientName} (${freshBranch.strategyPhysics.sizingDirection.replace(/_/g, ' ')})`
      );
      return `Screen refreshed with live calculations. ${digest}`;
    }

    if (toolName === 'set_workload_and_hardware_mix') {
      const beforeBranch = getLatestActiveBranch();
      const { strategyMetaPatch, physicsPatch } = parseStructuredStrategyToolArgs(args, beforeBranch);
      const csPatch = parseStructuredComputeToolArgs(args, beforeBranch);

      mutateActiveBranch((b) => {
        let updated: PursuitBranchPayload = {
          ...b,
          hasUserConfiguredPhysics: true,
          strategy: { ...b.strategy, ...strategyMetaPatch },
        };
        if (Object.keys(physicsPatch).length > 0) {
          updated = updateStrategyPhysicsAndRipple(updated, physicsPatch);
        }
        if (Object.keys(csPatch).length > 0) {
          updated = updateComputeStorageAndRipple(updated, csPatch);
        }
        return updated;
      });

      const targetStage: StageViewId =
        Object.keys(csPatch).length > 0 ? 'stage_3_wave_b1' : 'stage_2_wave_a';
      handleNavigateView(targetStage, null);
      const freshBranch = getLatestActiveBranch();
      const digest = buildLiveTelemetryDigest(freshBranch, targetStage);
      voiceRuntime.pushAuthoritativeStateUpdate(digest);
      flashScreenSyncBadge(`⚡ Updated Model Selector / Hardware Mix on ${targetStage}`);
      return `Recalculated workload and hardware mix on screen. ${digest}`;
    }

    if (toolName === 'advance_or_refresh_screen') {
      const act = String(args.action || 'refresh_screen').toLowerCase();
      let nextStage: StageViewId = activeStageId;
      let summary = 'Screen telemetry refreshed.';

      if (act === 'refresh_screen') {
        await syncScreenFromConversation();
        const freshB = getLatestActiveBranch();
        const digest = buildLiveTelemetryDigest(freshB, activeStageId);
        return `Screen synchronized with latest inputs. ${digest}`;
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
          summary = `Switched screen to ${candidate}.`;
        }
      } else if (act === 'freeze_requirements') {
        mutateActiveBranch((b) => freezeRequirementsAndInjectMemory(b, true));
        nextStage = 'stage_2_wave_a';
        summary = 'Requirements frozen & WBS memory injected; switched to Wave A.';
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
            : 'All unblocked waves are already published.';
      } else if (act === 'run_all_waves') {
        mutateActiveBranch((b) => runAllPendingAgentWaves(b));
        nextStage = 'stage_7_dossier';
        summary = 'Executed Waves A through D across all 11 tracks.';
      } else if (act === 'compile_cos_proposal') {
        mutateActiveBranch((b) => finalizeProposalWithCoS(b, dealViewMode));
        nextStage = 'stage_7_dossier';
        summary = 'Chief of Staff compiled the Deal Design Document.';
      }

      handleNavigateView(nextStage, null);
      const freshBranch = getLatestActiveBranch();
      const digest = buildLiveTelemetryDigest(freshBranch, nextStage);
      voiceRuntime.pushAuthoritativeStateUpdate(digest);
      flashScreenSyncBadge(`⚡ ${summary}`);
      return `${summary} ${digest}`;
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
      const freshBranch = getLatestActiveBranch();
      const digest = buildLiveTelemetryDigest(freshBranch, activeStageId);
      voiceRuntime.pushAuthoritativeStateUpdate(digest);
      flashScreenSyncBadge(`⚡ Staged ${layer} change: ${title}`);
      return `Staged ${layer} change "${title}" with blast-radius preview on screen. ${digest}`;
    }

    return buildLiveTelemetryDigest(getLatestActiveBranch(), activeStageId);
  };

  const handleCommentarySubmit = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;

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

        await memory.proposeEntries(workspaceRef.current.scenarioId, [
          {
            category: 'stakeholder_note',
            topicKey: `commentary_${Date.now()}`,
            statement: clean,
            visibility: 'shared',
          },
        ]);
        await refreshMemoryLedgers(workspaceRef.current.scenarioId);

        if (liveLlmMode && vault.isVaultUnlocked() && updatedBranch) {
          const bSnap = updatedBranch as PursuitBranchPayload;
          const llmNote = await vault.runDeepSynthesis({
            appId: 'anchor',
            dealId: workspaceRef.current.scenarioId,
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
    const geoPrompt = buildGeoDictionSystemInstruction({
      profile: advisorCfg,
      geo: activeGeo,
      persona,
      financialsUnlocked: dealViewMode !== 'external',
      financialAudienceMode: dealViewMode === 'external' ? 'client_indicative' : 'internal_deal_desk',
      displayCurrency: activeGeo.defaultCurrency,
    });

    const agentSummary = AGENT_DAG_SPECS.map(
      (s) => `${s.wbsCode} ${s.shortTitle}=${activeBranch.agents[s.agentId].status}`
    ).join(', ');

    const liveTelemetry = buildLiveTelemetryDigest(activeBranch, activeStageId);
    const contextSummary = [
      liveTelemetry,
      `Requirements (${activeBranch.requirements.length}): ${activeBranch.requirements.map((r) => `${r.reqId} ${r.title} [${r.targetMetric}, ${r.provenance}]`).join(' ; ')}.`,
      `11-Agent DAG States: ${agentSummary}.`,
    ].join(' ');

    liveVoice.setHandlers({
      toolHandler: (name, args) => voiceToolHandlerRef.current(name, args),
      fallbackHandler: async (spoken) => {
        await handleCommentarySubmit(spoken);
        const latestB = getLatestActiveBranch();
        return `${persona.name}: Updated the workspace. ${buildLiveTelemetryDigest(latestB, activeStageId)}`;
      },
      spokenTurnCompletedHandler: ({ userText, hadToolCall }) => {
        if (!hadToolCall && userText && userText.trim().length >= 5) {
          void syncScreenFromConversation(userText.trim());
        }
      },
      transcriptNormalizer: (raw, spk) => vault.normalizeTranscriptTurnToEnglish(raw, spk),
      toolDeclarations: ANCHOR_LIVE_TOOLS,
      systemContext: contextSummary,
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
    advisorCfg,
    dealViewMode,
    handleCommentarySubmit,
    isHydrated,
    liveVoice,
    mutateActiveBranch,
    persona,
    resolvedAdvisor.effectiveBcp47,
    syncScreenFromConversation,
    vault,
    voiceRuntime,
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
              screenSyncStatus={screenSyncStatus}
              syncingScreen={syncingScreen}
              onForceSyncScreenFromConversation={() => void syncScreenFromConversation()}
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
          onUpdateStrategyPhysics={(patch) => {
            mutateActiveBranch((b) => updateStrategyPhysicsAndRipple(b, patch));
          }}
          onUpdateComputeStorage={(patch) => {
            mutateActiveBranch((b) => updateComputeStorageAndRipple(b, patch));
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
            const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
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
        persona={persona}
        siteCity="Guwahati"
        onUpdateProfile={(patch) => updateDealAdvisorProfile((prev) => ({ ...prev, ...patch }))}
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
                  activeDealId={workspace.scenarioId}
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
                    persistRegistryAndWorkspace(
                      { activeDealId: nextActive.meta.dealId, entries: remaining },
                      nextActive.workspace,
                      true
                    );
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
                            return refreshMemoryLedgers(workspace.scenarioId);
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

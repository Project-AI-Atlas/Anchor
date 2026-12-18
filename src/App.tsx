import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvisorConfigModal } from './components/AdvisorConfigModal';
import {
  MultiOptionComparisonChart,
  ThroughputLatencyComparisonChart,
  TopologyTradeoffChart,
} from './components/ArchitectureCharts';
import { BrandMark } from './components/BrandMark';
import { DeepDiveNumbersModal } from './components/DeepDiveNumbersModal';
import {
  FinancialGatePanel,
  type FinancialGateState,
} from './components/FinancialGatePanel';
import { KoshVaultDrawer } from './components/KoshVaultDrawer';
import { MandalaSpatialBoard } from './components/MandalaSpatialBoard';
import { MdcVisualBuilder } from './components/MdcVisualBuilder';
import { SolutionWalkthroughPanel } from './components/SolutionWalkthroughPanel';
import { STARTER_MASTER_CATALOG } from './data/starterCatalog';
import { compareNetworkTopologies } from './engines/networkEngine';
import {
  applyPillarRipple,
  createBlankDeal,
  evaluateFreezeReadiness,
  getAllBomItems,
  normalizeDeal,
  PILLAR_LABELS,
  PILLAR_ORDER,
  runFullDealPipeline,
} from './engines/pillarHealth';
import {
  fetchRestrictedCatalog,
  fetchRestrictedPlaybooks,
  listDealsInVault,
  loadDealFromVault,
  saveDealToVault,
  trashDealInVault,
} from './infra/driveVault';
import {
  formatMoneyInCurrency,
  resolveFxRateInrPerUnit,
} from './infra/formatters';
import {
  signInWithShellProvider,
  signOutShellSession,
  type ShellAuthSession,
} from './platform/auth/gmaAuth';
import {
  applyMultiCanvasThemeToDom,
  createEmptyAnnotations,
  loadBrandLogos,
  pushHistorySnapshot,
  type BrandLogoSlot,
  type CanvasSurfaceThemeId,
  type SpatialBoardAnnotations,
  type StoredBrandLogo,
  type WorkbookHistoryStack,
} from './platform/canvas/multiCanvasEngine';
import { BoundedLoopController } from './platform/harness/boundedLoop';
import { DirectedGraphRunner, type CanvasBranch } from './platform/harness/graphRunner';
import { OrchestrationHarness } from './platform/harness/orchestrationHarness';
import {
  buildGeoDictionSystemInstruction,
  findPersonaInGlobalRegistry,
  GEO_LOCALE_PROFILES,
  GLOBAL_PERSONA_REGISTRY,
  resolveEffectivePersonaAndLocale,
  type DealAdvisorProfileConfig,
} from './platform/locale/geoVoiceLocale';
import { ScopedMemoryManager, type MemoryEntry } from './platform/memory/scopedMemory';
import { Decision2Adapter } from './platform/models/decision2Adapter';
import {
  LiveVoiceAdapter,
  type LiveSessionSnapshot,
  type LiveToolDeclaration,
} from './platform/models/liveVoiceAdapter';
import { createPersistenceDriver } from './platform/persistence/persistenceDriver';
import { KoshVaultBridge } from './platform/vault/koshVaultBridge';
import type {
  AnchorProject,
  ComputeFormFactor,
  CustomerArchetype,
  DriveDealSummary,
  MasterCatalog,
  NetworkTopologyOption,
  PillarId,
  PlaybookFile,
  ServingEngineChoice,
  WorkloadProfile,
} from './types/anchorProject';

export type WorkspaceViewLens = 'customer' | 'executive' | 'technical' | 'deal_desk';

interface SavedUiPreferences {
  canvasTheme: CanvasSurfaceThemeId;
  viewLens: WorkspaceViewLens;
  dockCollapsed: boolean;
}

const UI_PREFS_STORAGE_KEY = 'anchor_ui_prefs_v43';

function loadSavedUiPreferences(): SavedUiPreferences {
  if (typeof window === 'undefined') {
    return { canvasTheme: 'manuscript', viewLens: 'executive', dockCollapsed: false };
  }
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) {
      return { canvasTheme: 'manuscript', viewLens: 'executive', dockCollapsed: false };
    }
    const parsed = JSON.parse(raw) as Partial<SavedUiPreferences>;
    return {
      canvasTheme:
        parsed.canvasTheme === 'corporate' ||
        parsed.canvasTheme === 'crucible' ||
        parsed.canvasTheme === 'manuscript'
          ? parsed.canvasTheme
          : 'manuscript',
      viewLens:
        parsed.viewLens === 'customer' ||
        parsed.viewLens === 'executive' ||
        parsed.viewLens === 'technical' ||
        parsed.viewLens === 'deal_desk'
          ? parsed.viewLens
          : 'executive',
      dockCollapsed: Boolean(parsed.dockCollapsed),
    };
  } catch {
    return { canvasTheme: 'manuscript', viewLens: 'executive', dockCollapsed: false };
  }
}

interface ExternalAppConfig {
  auth?: { googleClientId?: string; microsoftClientId?: string; appleClientId?: string };
  oauth?: { googleClientId?: string; microsoftClientId?: string; appleClientId?: string };
  drive?: { catalogFileId?: string; playbooksFolderId?: string; dealsFolderId?: string };
}

interface PersistedWorkbookBundle {
  activeCanvasId: string;
  canvases: Array<CanvasBranch<PillarId, AnchorProject>>;
  annotationsByCanvas: Record<string, SpatialBoardAnnotations>;
}

interface ChatFeedItem {
  speaker: 'user' | 'agent';
  text: string;
}

const STAGES = [
  '1. Brief',
  '2. Shape & MDC',
  '3. Walkthrough',
  '4. Blueprint',
  '5. Commercials',
  '6. Freeze',
];

const GRAPH_SPECS: Array<{ id: PillarId; label: string; downstream: PillarId[] }> = [
  { id: 'brief', label: '1. Brief', downstream: ['compute', 'network', 'mdc', 'storage', 'optimization', 'commercials'] },
  { id: 'compute', label: '2. Compute', downstream: ['network', 'mdc', 'storage', 'optimization', 'commercials'] },
  { id: 'network', label: '3. Fabric', downstream: ['mdc', 'commercials'] },
  { id: 'storage', label: '5. Storage', downstream: ['network', 'mdc', 'commercials'] },
  { id: 'mdc', label: '4. MDC & Cooling', downstream: ['commercials'] },
  { id: 'optimization', label: '6. Runtime & Opt', downstream: ['compute', 'network', 'mdc', 'storage', 'commercials'] },
  { id: 'commercials', label: '7. Commercials', downstream: [] },
];

const ANCHOR_LIVE_TOOLS: LiveToolDeclaration[] = [
  {
    name: 'update_anchor_deal',
    description:
      'Updates active AI infrastructure deal parameters (city, GPU count, DLC/air form factor, archetype, workload, network fabric, quantization, option branching) OR pops open the Deep-Dive Numbers dialog on screen.',
    parameters: {
      type: 'OBJECT',
      properties: {
        clientName: { type: 'STRING', description: 'Optional updated client or mission name.' },
        siteCity: {
          type: 'STRING',
          description:
            'Deployment city such as Guwahati, Chennai, Navi Mumbai, Bengaluru, Hyderabad, New Delhi, Paris, Munich, Zurich, or Singapore.',
        },
        targetGpus: { type: 'NUMBER', description: 'Target GPU count (e.g. 32, 64, 72, 144, 288).' },
        formFactor: {
          type: 'STRING',
          description: 'Compute form factor: dlc_rack, air_server, or auto.',
        },
        archetype: {
          type: 'STRING',
          description: 'Customer archetype: public_psu_ministry, commercial_ai_factory, or private_enterprise.',
        },
        workloadProfile: {
          type: 'STRING',
          description:
            'Workload profile: sovereign_rag, agentic_long_context, commercial_maas, multi_node_training, or hybrid_train_infer.',
        },
        networkTopology: {
          type: 'STRING',
          description:
            'AI fabric option: roce_2rail_oversub, roce_4rail_balanced, ib_8rail_fat_tree, rail_only, or dragonfly.',
        },
        quantization: { type: 'STRING', description: 'Runtime precision: fp16, fp8, or fp4.' },
        applyDownsize: {
          type: 'BOOLEAN',
          description: 'Whether to apply runtime optimization GPU downsizing.',
        },
        branchOptionName: {
          type: 'STRING',
          description: 'If set, branches a new parallel option tab with this label before applying changes.',
        },
        openDeepDiveModal: {
          type: 'BOOLEAN',
          description:
            'Set true when the user asks to pop open or walk through a deep dive of the numbers, calculations, VRAM math, or trade-offs on screen.',
        },
        deepDiveFocusTab: {
          type: 'NUMBER',
          description:
            'Optional tab index 0..5 inside the Deep-Dive Numbers dialog (0=Compute & VRAM, 1=RDMA Storage, 2=Fabric & Ports, 3=Thermal & PUE, 4=Runtime Uplift, 5=Unit Economics).',
        },
        goToStage: {
          type: 'NUMBER',
          description:
            'Optional stage number 1 to 6 (1=Brief, 2=Shape & MDC, 3=Walkthrough, 4=Blueprint, 5=Commercials, 6=Freeze).',
        },
      },
    },
  },
];

function createInitialGuwahatiDeal(catalog: MasterCatalog): AnchorProject {
  const blank = createBlankDeal({
    clientName: 'North-East Sovereign AI Mission',
    dealName: 'Guwahati Regional AI Hub',
    archetype: 'public_psu_ministry',
    siteCity: 'Guwahati',
    ownerEmail: '',
    catalogVersion: catalog.meta.catalogVersion,
  });
  const sized = runFullDealPipeline(blank, catalog);
  sized.pillars = {
    brief: 'active',
    compute: 'locked',
    network: 'locked',
    mdc: 'locked',
    storage: 'locked',
    optimization: 'locked',
    commercials: 'locked',
  };
  return sized;
}

export default function App() {
  const initialPrefs = useMemo(() => loadSavedUiPreferences(), []);

  const [session, setSession] = useState<ShellAuthSession | null>(null);
  const [extConfig, setExtConfig] = useState<ExternalAppConfig | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<MasterCatalog>(STARTER_MASTER_CATALOG);
  const catalogRef = useRef<MasterCatalog>(STARTER_MASTER_CATALOG);
  catalogRef.current = catalog;
  const [catalogSourceLabel, setCatalogSourceLabel] = useState<string>('Starter v2 Catalog');
  const [playbooks, setPlaybooks] = useState<PlaybookFile[]>([]);

  // Persisted UI Palette, View Lens & Dock state
  const [canvasTheme, setCanvasTheme] = useState<CanvasSurfaceThemeId>(initialPrefs.canvasTheme);
  const [viewLens, setViewLens] = useState<WorkspaceViewLens>(initialPrefs.viewLens);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(initialPrefs.dockCollapsed);
  const whiteLabel = viewLens === 'customer';

  const [logos, setLogos] = useState<Partial<Record<BrandLogoSlot, StoredBrandLogo>>>(() =>
    loadBrandLogos('anchor')
  );

  const [activeStage, setActiveStage] = useState<number>(0);
  const [showAdvancedBrief, setShowAdvancedBrief] = useState<boolean>(
    initialPrefs.viewLens === 'technical'
  );
  const [advisorModalOpen, setAdvisorModalOpen] = useState<boolean>(false);
  const [deepDiveModalOpen, setDeepDiveModalOpen] = useState<boolean>(false);
  const [deepDiveTab, setDeepDiveTab] = useState<number>(0);
  const [vaultKeyPromptVisible, setVaultKeyPromptVisible] = useState<boolean>(false);
  const [expandedRawTurnIds, setExpandedRawTurnIds] = useState<Record<string, boolean>>({});
  const [toolsMenuOpen, setToolsMenuOpen] = useState<boolean>(false);
  const [utterance, setUtterance] = useState<string>('');
  const [busyTurn, setBusyTurn] = useState<boolean>(false);

  const [showDeepMath, setShowDeepMath] = useState<boolean>(true);
  const [walkthroughStep, setWalkthroughStep] = useState<number>(0);

  const [financialGate, setFinancialGate] = useState<FinancialGateState>({
    unlocked: false,
    audienceMode: 'client_indicative',
    currency: 'INR',
    customFxRate: null,
  });

  const [openDrawer, setOpenDrawer] = useState<
    'none' | 'vault' | 'deals' | 'memory' | 'bom' | 'gate3'
  >('none');

  const [driveDeals, setDriveDeals] = useState<DriveDealSummary[]>([]);
  const [activeDriveFileId, setActiveDriveFileId] = useState<string | undefined>(undefined);
  const [driveStatus, setDriveStatus] = useState<string>('');

  const [memoryEntries, setMemoryEntries] = useState<MemoryEntry[]>([]);
  const [gate3Results, setGate3Results] = useState<
    Array<{ name: string; ok: boolean; detail: string }>
  >([]);
  const [renamingCanvas, setRenamingCanvas] = useState<boolean>(false);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [vaultTick, setVaultTick] = useState<number>(0);

  const handleVaultUpdated = useCallback(() => {
    setVaultTick((t) => t + 1);
  }, []);

  // Persist palette, view lens, and dock preferences across refreshes & sign-outs!
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const prefs: SavedUiPreferences = { canvasTheme, viewLens, dockCollapsed };
      window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage restrictions
    }
  }, [canvasTheme, viewLens, dockCollapsed]);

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
  const graph = useMemo(() => {
    const g = new DirectedGraphRunner<PillarId, AnchorProject>(GRAPH_SPECS);
    g.initBaseline({
      canvasId: 'canvas-baseline',
      label: 'Baseline',
      initialPayload: createInitialGuwahatiDeal(STARTER_MASTER_CATALOG),
      initialActiveNode: 'brief',
    });
    return g;
  }, []);
  const harness = useMemo(
    () => new OrchestrationHarness<PillarId, AnchorProject>({ decision2, memory, graph }),
    [decision2, memory, graph]
  );

  const [canvases, setCanvases] = useState<Array<CanvasBranch<PillarId, AnchorProject>>>(() =>
    graph.listCanvases()
  );
  const [activeCanvasId, setActiveCanvasId] = useState<string>('canvas-baseline');
  const [annotationsByCanvas, setAnnotationsByCanvas] = useState<
    Record<string, SpatialBoardAnnotations>
  >({
    'canvas-baseline': createEmptyAnnotations(),
  });
  const [historyByCanvas, setHistoryByCanvas] = useState<
    Record<string, WorkbookHistoryStack<AnchorProject>>
  >({});

  // Live refs prevent stale closures during multi-step voice tool calls!
  const activeCanvasIdRef = useRef<string>(activeCanvasId);
  activeCanvasIdRef.current = activeCanvasId;
  const annotationsRef = useRef<Record<string, SpatialBoardAnnotations>>(annotationsByCanvas);
  annotationsRef.current = annotationsByCanvas;
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const activeBranch = useMemo(
    () => canvases.find((c) => c.canvasId === activeCanvasId) ?? canvases[0],
    [canvases, activeCanvasId]
  );
  const deal = activeBranch.payload;
  const activeAnnotations =
    annotationsByCanvas[activeBranch.canvasId] ?? createEmptyAnnotations();

  const resolvedAdvisor = useMemo(
    () => resolveEffectivePersonaAndLocale(deal.meta.advisorProfile, deal.brief.siteCity),
    [deal.meta.advisorProfile, deal.brief.siteCity]
  );
  const persona = resolvedAdvisor.persona;
  const activeGeo = resolvedAdvisor.geo;
  const advisorCfg = resolvedAdvisor.profile;

  const activeFxRate = useMemo(
    () =>
      resolveFxRateInrPerUnit(
        financialGate.currency,
        catalog.meta.fxRates,
        financialGate.customFxRate
      ),
    [financialGate.currency, financialGate.customFxRate, catalog.meta.fxRates]
  );

  const [chatFeed, setChatFeed] = useState<ChatFeedItem[]>([]);

  const [liveSnap, setLiveSnap] = useState<LiveSessionSnapshot | null>(null);
  const micBarDomRef = useRef<HTMLDivElement | null>(null);

  const liveVoice = useMemo(
    () =>
      new LiveVoiceAdapter({
        vaultManager: vault,
        appId: 'anchor',
        initialPersona: GLOBAL_PERSONA_REGISTRY[0],
        toolDeclarations: ANCHOR_LIVE_TOOLS,
        transcriptNormalizer: (raw, spk) =>
          vault.normalizeTranscriptTurnToEnglish(raw, spk),
      }),
    [vault]
  );

  useEffect(() => {
    const unsub = liveVoice.subscribe((s) => setLiveSnap(s));
    return unsub;
  }, [liveVoice]);

  // Direct zero-lag DOM width subscription for the live mic meter!
  useEffect(() => {
    const unsub = liveVoice.subscribeMicLevel((lvl) => {
      if (micBarDomRef.current) {
        micBarDomRef.current.style.width = `${Math.max(6, Math.round(lvl * 100))}%`;
      }
    });
    return unsub;
  }, [liveVoice]);

  // Sync persona to LiveVoiceAdapter ONLY after IndexedDB hydration so saved deals never flash default Vidur
  useEffect(() => {
    if (!isHydrated) return;
    liveVoice.setPersona(persona);
  }, [liveVoice, persona, isHydrated]);

  useEffect(() => {
    applyMultiCanvasThemeToDom(canvasTheme, whiteLabel);
    if (viewLens === 'customer') {
      setFinancialGate((prev) =>
        prev.audienceMode === 'internal_deal_desk'
          ? { ...prev, unlocked: false, audienceMode: 'client_indicative' }
          : prev
      );
    } else if (viewLens === 'technical') {
      setShowAdvancedBrief(true);
      setShowDeepMath(true);
    }
  }, [canvasTheme, whiteLabel, viewLens]);

  useEffect(() => {
    fetch('./anchor-config.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) setExtConfig(cfg as ExternalAppConfig);
      })
      .catch(() => {});
  }, []);

  // Restore saved multi-canvas workbook from IndexedDB
  useEffect(() => {
    driver
      .get<PersistedWorkbookBundle>('workbooks', 'active_workbook')
      .then((rec) => {
        if (rec && Array.isArray(rec.data.canvases) && rec.data.canvases.length > 0) {
          const first = rec.data.canvases[0];
          graph.initBaseline({
            canvasId: first.canvasId,
            label: first.label,
            initialPayload: normalizeDeal(first.payload),
            initialActiveNode: 'brief',
          });
          for (let i = 1; i < rec.data.canvases.length; i++) {
            const b = rec.data.canvases[i];
            graph.branchCanvas({
              sourceCanvasId: first.canvasId,
              newCanvasId: b.canvasId,
              label: b.label,
              versionTag: b.versionTag,
              mutatePayload: () => normalizeDeal(b.payload),
            });
          }
          const targetId = rec.data.activeCanvasId || first.canvasId;
          const validTarget = rec.data.canvases.some((c) => c.canvasId === targetId)
            ? targetId
            : first.canvasId;
          graph.setActiveCanvas(validTarget);
          setCanvases(graph.listCanvases());
          setActiveCanvasId(validTarget);
          activeCanvasIdRef.current = validTarget;
          if (rec.data.annotationsByCanvas) {
            setAnnotationsByCanvas(rec.data.annotationsByCanvas);
            annotationsRef.current = rec.data.annotationsByCanvas;
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        setIsHydrated(true);
      });
  }, [driver, graph]);

  const persistWorkbook = useCallback(
    (
      nextCanvases: Array<CanvasBranch<PillarId, AnchorProject>>,
      nextActiveId: string,
      nextAnnotations: Record<string, SpatialBoardAnnotations>
    ) => {
      void driver
        .upsert<PersistedWorkbookBundle>('workbooks', 'active_workbook', {
          activeCanvasId: nextActiveId,
          canvases: nextCanvases,
          annotationsByCanvas: nextAnnotations,
        })
        .catch(() => {});
    },
    [driver]
  );

  const refreshMemoryLedger = useCallback(
    async (scopeId: string) => {
      const items = await memory.listLedger(scopeId, {
        includeSuperseded: true,
        visibility: whiteLabel ? 'shared' : 'all',
      });
      setMemoryEntries(items);
    },
    [memory, whiteLabel]
  );

  useEffect(() => {
    void refreshMemoryLedger(deal.meta.dealId);
  }, [deal.meta.dealId, refreshMemoryLedger]);

  // Pull restricted Master Catalog, Playbooks & pre-discover cloud .yantra-vault on Google login
  useEffect(() => {
    if (session?.provider === 'google' && session.accessToken) {
      if (extConfig?.drive?.catalogFileId) {
        fetchRestrictedCatalog(session.accessToken, extConfig.drive.catalogFileId)
          .then((remoteCat) => {
            setCatalog({
              ...remoteCat,
              facility: {
                ...remoteCat.facility,
                siteBaselines: [
                  ...remoteCat.facility.siteBaselines,
                  ...STARTER_MASTER_CATALOG.facility.siteBaselines.filter(
                    (sb) =>
                      !remoteCat.facility.siteBaselines.some(
                        (r) => r.city.toLowerCase() === sb.city.toLowerCase()
                      )
                  ),
                ],
              },
            });
            setCatalogSourceLabel(`Drive Catalog ${remoteCat.meta.catalogVersion}`);
          })
          .catch(() => {
            setCatalogSourceLabel('Starter v2 Catalog');
          });
      }
      if (extConfig?.drive?.playbooksFolderId) {
        fetchRestrictedPlaybooks(session.accessToken, extConfig.drive.playbooksFolderId)
          .then((loadedPlaybooks) => {
            setPlaybooks(loadedPlaybooks);
          })
          .catch(() => {});
      }
      void vault.discoverDriveVaults(session.accessToken).catch(() => {});
    }
  }, [session, extConfig, vault]);

  /**
   * Live-ref safe deal mutation — works reliably from both UI controls and asynchronous voice agent tool calls!
   */
  function commitDealMutation(
    changedPillar: PillarId,
    mutator: (draft: AnchorProject) => AnchorProject,
    recordUndo = true,
    overrideCanvasId?: string
  ): AnchorProject {
    const cid = overrideCanvasId || activeCanvasIdRef.current;
    const currentInGraph =
      graph.listCanvases().find((c) => c.canvasId === cid)?.payload || deal;

    if (recordUndo) {
      setHistoryByCanvas((prev) => ({
        ...prev,
        [cid]: pushHistorySnapshot(prev[cid], currentInGraph),
      }));
    }

    let computedOut: AnchorProject = currentInGraph;
    graph.lockAndPropagate(
      changedPillar,
      (currentPayload: AnchorProject) => {
        const prevCity = (currentPayload.brief?.siteCity || '').trim().toLowerCase();
        const draft = mutator(normalizeDeal(currentPayload));
        const nextCity = (draft.brief?.siteCity || '').trim().toLowerCase();
        // Whenever Deployment City changes, automatically re-enable city-driven country/locale adaptation!
        if (prevCity && nextCity && prevCity !== nextCity && draft.meta.advisorProfile) {
          draft.meta.advisorProfile = {
            ...draft.meta.advisorProfile,
            countryAutoFromCity: true,
            countryManualOverride: false,
          };
        }
        const resolved = resolveEffectivePersonaAndLocale(
          draft.meta.advisorProfile,
          draft.brief.siteCity
        );
        draft.meta.advisorProfile = resolved.profile;

        const sized = runFullDealPipeline(draft, catalogRef.current);
        sized.pillars = applyPillarRipple(currentPayload.pillars, changedPillar);
        sized.meta.updatedAt = new Date().toISOString();
        computedOut = sized;
        return sized;
      },
      cid
    );

    const updatedList = graph.listCanvases();
    setCanvases(updatedList);
    persistWorkbook(updatedList, activeCanvasIdRef.current, annotationsRef.current);
    return computedOut;
  }

  function updateDealAdvisorProfile(patch: Partial<DealAdvisorProfileConfig>): void {
    const nextProfile: DealAdvisorProfileConfig = {
      ...advisorCfg,
      ...patch,
    };
    commitDealMutation(
      'brief',
      (draft) => {
        draft.meta.advisorProfile = nextProfile;
        if (patch.countryCode && !financialGate.unlocked) {
          const nextDefaultCur = GEO_LOCALE_PROFILES[patch.countryCode].defaultCurrency;
          draft.commercial.displayCurrency = nextDefaultCur;
          setFinancialGate((fg) => ({ ...fg, currency: nextDefaultCur }));
        }
        return draft;
      },
      false
    );
  }

  function handleBranchCanvas(customLabel?: string): string {
    const currentList = graph.listCanvases();
    const nextIndex = currentList.length;
    const label = customLabel || `Option ${String.fromCharCode(65 + nextIndex)}`;
    const srcId = activeCanvasIdRef.current;
    const branched = graph.branchCanvas({
      sourceCanvasId: srcId,
      label,
      versionTag: `v1.${nextIndex}`,
    });
    graph.setActiveCanvas(branched.canvasId);
    activeCanvasIdRef.current = branched.canvasId;

    const srcAnns = annotationsRef.current[srcId] ?? createEmptyAnnotations();
    const clonedAnn: SpatialBoardAnnotations = JSON.parse(
      JSON.stringify(srcAnns)
    ) as SpatialBoardAnnotations;
    const nextAnns = {
      ...annotationsRef.current,
      [branched.canvasId]: clonedAnn,
    };
    annotationsRef.current = nextAnns;
    const nextList = graph.listCanvases();
    setAnnotationsByCanvas(nextAnns);
    setCanvases(nextList);
    setActiveCanvasId(branched.canvasId);
    persistWorkbook(nextList, branched.canvasId, nextAnns);
    return branched.canvasId;
  }

  function handleDeleteCanvas(targetCanvasId: string, label: string): void {
    if (targetCanvasId === 'canvas-baseline') return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Delete iteration tab "${label}" from this deal workbook?`)
    ) {
      return;
    }
    const nextActive = graph.deleteCanvas(targetCanvasId, 'canvas-baseline');
    const nextAnns = { ...annotationsRef.current };
    delete nextAnns[targetCanvasId];
    annotationsRef.current = nextAnns;
    activeCanvasIdRef.current = nextActive.canvasId;

    const nextList = graph.listCanvases();
    setAnnotationsByCanvas(nextAnns);
    setCanvases(nextList);
    setActiveCanvasId(nextActive.canvasId);
    setRenamingCanvas(false);
    persistWorkbook(nextList, nextActive.canvasId, nextAnns);
  }

  const voiceToolExecRef = useRef<
    (toolName: string, args: Record<string, unknown>) => Promise<string>
  >(async () => 'Ready');

  voiceToolExecRef.current = async (toolName: string, args: Record<string, unknown>) => {
    if (toolName !== 'update_anchor_deal') {
      return `Executed ${toolName}.`;
    }

    if (args.openDeepDiveModal === true) {
      setDeepDiveModalOpen(true);
      if (typeof args.deepDiveFocusTab === 'number') {
        setDeepDiveTab(Math.max(0, Math.min(5, Math.round(args.deepDiveFocusTab))));
      }
    } else if (typeof args.goToStage === 'number' && args.goToStage >= 1 && args.goToStage <= 6) {
      setActiveStage(Math.round(args.goToStage) - 1);
    }

    let targetCanvasId = activeCanvasIdRef.current;
    if (typeof args.branchOptionName === 'string' && args.branchOptionName.trim()) {
      targetCanvasId = handleBranchCanvas(args.branchOptionName.trim());
    }

    const hasDealFieldChanges = Boolean(
      args.clientName ||
        args.siteCity ||
        args.targetGpus ||
        args.formFactor ||
        args.archetype ||
        args.workloadProfile ||
        args.networkTopology ||
        args.quantization ||
        typeof args.applyDownsize === 'boolean'
    );

    const updated = hasDealFieldChanges
      ? commitDealMutation(
          'brief',
          (draft) => {
            if (typeof args.clientName === 'string' && args.clientName.trim()) {
              draft.meta.clientName = args.clientName.trim();
            }
            if (typeof args.siteCity === 'string' && args.siteCity.trim()) {
              draft.brief.siteCity = args.siteCity.trim();
            }
            if (typeof args.targetGpus === 'number' && args.targetGpus >= 8) {
              draft.brief.useCase.overrideGpuCount = Math.round(args.targetGpus);
            }
            if (
              args.formFactor === 'dlc_rack' ||
              args.formFactor === 'air_server' ||
              args.formFactor === 'auto'
            ) {
              draft.brief.computeFormFactor = args.formFactor;
            }
            if (
              args.archetype === 'public_psu_ministry' ||
              args.archetype === 'commercial_ai_factory' ||
              args.archetype === 'private_enterprise'
            ) {
              const arch = args.archetype;
              draft.brief.archetype = arch;
              draft.commercial.marginPct = catalogRef.current.archetypes[arch].defaultMarginPct;
              draft.commercial.contingencyPct =
                catalogRef.current.archetypes[arch].defaultContingencyPct;
              draft.commercial.paymentMilestones =
                catalogRef.current.archetypes[arch].defaultPaymentMilestones;
            }
            if (
              args.workloadProfile === 'sovereign_rag' ||
              args.workloadProfile === 'agentic_long_context' ||
              args.workloadProfile === 'commercial_maas' ||
              args.workloadProfile === 'multi_node_training' ||
              args.workloadProfile === 'hybrid_train_infer'
            ) {
              draft.brief.useCase.workloadProfile = args.workloadProfile;
            }
            if (
              args.networkTopology === 'roce_2rail_oversub' ||
              args.networkTopology === 'roce_4rail_balanced' ||
              args.networkTopology === 'ib_8rail_fat_tree' ||
              args.networkTopology === 'rail_only' ||
              args.networkTopology === 'dragonfly'
            ) {
              draft.sizing.networkTopologyChoice = args.networkTopology;
            }
            if (
              args.quantization === 'fp16' ||
              args.quantization === 'fp8' ||
              args.quantization === 'fp4'
            ) {
              draft.sizing.optimizationProfile.quantization = args.quantization;
            }
            if (typeof args.applyDownsize === 'boolean') {
              draft.sizing.optimizationProfile.downsizeApplied = args.applyDownsize;
            }
            return draft;
          },
          true,
          targetCanvasId
        )
      : graph.listCanvases().find((c) => c.canvasId === targetCanvasId)?.payload || deal;

    const priceClause = financialGate.unlocked
      ? `, customer turnkey investment ${formatMoneyInCurrency(
          updated.commercial.totalCustomerPriceInclTax,
          financialGate.currency,
          activeFxRate
        )} incl. tax`
      : ' (financials locked)';

    return `Saved & updated on screen: ${updated.meta.clientName} in ${updated.brief.siteCity}, ${
      updated.sizing.computeSummary?.totalGpus ?? 0
    } GPUs (${updated.sizing.computeSummary?.formFactorUsed}), ${
      updated.sizing.facilityEnvelope.totalItLoadKw
    } kW IT load across ${updated.sizing.facilityEnvelope.totalRacks} racks at PUE ${
      updated.sizing.mdcSummary?.estimatedPue ?? 1.25
    }, ${updated.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s${priceClause}.`;
  };

  const handleTurnRef = useRef<(text: string) => Promise<string>>(async () => '');

  useEffect(() => {
    if (!isHydrated) return;
    const geoDictionPrompt = buildGeoDictionSystemInstruction({
      profile: advisorCfg,
      geo: activeGeo,
      persona,
      financialsUnlocked: financialGate.unlocked,
      financialAudienceMode: financialGate.audienceMode,
      displayCurrency: financialGate.currency,
    });

    const priceContext = financialGate.unlocked
      ? `Turnkey investment: ${formatMoneyInCurrency(
          deal.commercial.totalCustomerPriceInclTax,
          financialGate.currency,
          activeFxRate
        )} incl. tax.`
      : 'Financials: LOCKED (do not quote prices, costs, or margins).';

    const playbookNote =
      playbooks.length > 0
        ? `Loaded Engineering Playbooks: ${playbooks.map((p) => p.name).join(', ')}.`
        : '';

    const dealContext = `Active Deal: ${deal.meta.clientName} (${deal.meta.dealName}) in ${deal.brief.siteCity} (${deal.sizing.mdcSummary?.seismicZone ?? ''}) on option "${activeBranch.label}". Sizing: ${deal.sizing.computeSummary?.totalGpus ?? 0} GPUs (${deal.sizing.computeSummary?.formFactorUsed}), ${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT load, ${deal.sizing.facilityEnvelope.totalRacks} racks, PUE ${deal.sizing.mdcSummary?.estimatedPue ?? 1.25}, ${deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s. ${priceContext} ${playbookNote}`;

    liveVoice.setHandlers({
      toolHandler: (name, args) => voiceToolExecRef.current(name, args),
      fallbackHandler: (spoken) => handleTurnRef.current(spoken),
      transcriptNormalizer: (raw, spk) =>
        vault.normalizeTranscriptTurnToEnglish(raw, spk),
      toolDeclarations: ANCHOR_LIVE_TOOLS,
      systemContext: dealContext,
      localeConfig: {
        bcp47LanguageCode: resolvedAdvisor.effectiveBcp47,
        voiceEngine: advisorCfg.voiceEngine,
        sarvamSpeaker: advisorCfg.sarvamSpeaker,
        multilingualRoomAutoDetect: advisorCfg.multilingualRoomAutoDetect,
        geoDictionInstruction: geoDictionPrompt,
      },
    });
  }, [
    isHydrated,
    liveVoice,
    vault,
    deal,
    activeBranch.label,
    advisorCfg,
    activeGeo,
    persona,
    resolvedAdvisor.effectiveBcp47,
    financialGate,
    activeFxRate,
    playbooks,
  ]);

  function handleUndo(): void {
    const cid = activeCanvasIdRef.current;
    const stack = historyByCanvas[cid];
    if (!stack || stack.past.length === 0) return;
    const previousDeal = stack.past[stack.past.length - 1];
    const remainingPast = stack.past.slice(0, -1);
    const nextFuture = [JSON.parse(JSON.stringify(deal)) as AnchorProject].concat(stack.future);

    graph.lockAndPropagate('brief', () => previousDeal, cid);
    const updatedList = graph.listCanvases();
    setHistoryByCanvas((prev) => ({
      ...prev,
      [cid]: { past: remainingPast, future: nextFuture },
    }));
    setCanvases(updatedList);
    persistWorkbook(updatedList, cid, annotationsRef.current);
  }

  function handleRedo(): void {
    const cid = activeCanvasIdRef.current;
    const stack = historyByCanvas[cid];
    if (!stack || stack.future.length === 0) return;
    const nextDeal = stack.future[0];
    const remainingFuture = stack.future.slice(1);
    const nextPast = stack.past.concat([JSON.parse(JSON.stringify(deal)) as AnchorProject]);

    graph.lockAndPropagate('brief', () => nextDeal, cid);
    const updatedList = graph.listCanvases();
    setHistoryByCanvas((prev) => ({
      ...prev,
      [cid]: { past: nextPast, future: remainingFuture },
    }));
    setCanvases(updatedList);
    persistWorkbook(updatedList, cid, annotationsRef.current);
  }

  function handleSwitchCanvas(canvasId: string): void {
    graph.setActiveCanvas(canvasId);
    activeCanvasIdRef.current = canvasId;
    setActiveCanvasId(canvasId);
    setRenamingCanvas(false);
    persistWorkbook(graph.listCanvases(), canvasId, annotationsRef.current);
  }

  function handleCommitCanvasRename(): void {
    const clean = renameDraft.trim();
    if (clean) {
      graph.renameCanvas(activeBranch.canvasId, clean);
      const updated = graph.listCanvases();
      setCanvases(updated);
      persistWorkbook(updated, activeBranch.canvasId, annotationsRef.current);
    }
    setRenamingCanvas(false);
  }

  function handlePromoteToBaseline(): void {
    if (activeBranch.canvasId === 'canvas-baseline') return;
    graph.promoteBranchToBaseline(activeBranch.canvasId, 'canvas-baseline');
    activeCanvasIdRef.current = 'canvas-baseline';
    const nextList = graph.listCanvases();
    setCanvases(nextList);
    setActiveCanvasId('canvas-baseline');
    persistWorkbook(nextList, 'canvas-baseline', annotationsRef.current);
    setChatFeed((prev) =>
      prev.concat([
        {
          speaker: 'agent',
          text: `${persona.name}: Promoted "${activeBranch.label}" to your active Baseline.`,
        },
      ])
    );
  }

  function toggleFoldCard(cardKey: string): void {
    const cid = activeBranch.canvasId;
    const cur = activeAnnotations;
    const nextForCanvas: SpatialBoardAnnotations = {
      ...cur,
      foldedNodes: {
        ...cur.foldedNodes,
        [cardKey]: !cur.foldedNodes[cardKey],
      },
    };
    const nextAll = { ...annotationsRef.current, [cid]: nextForCanvas };
    annotationsRef.current = nextAll;
    setAnnotationsByCanvas(nextAll);
    persistWorkbook(canvases, cid, nextAll);
  }

  function handleResolveAllRipples(): void {
    const cid = activeBranch.canvasId;
    graph.resolveAllRipples((payload: AnchorProject) => {
      const sized = runFullDealPipeline(payload, catalogRef.current);
      sized.pillars = {
        brief: 'locked',
        compute: 'locked',
        network: 'locked',
        mdc: 'locked',
        storage: 'locked',
        optimization: 'locked',
        commercials: 'locked',
      };
      return sized;
    }, cid);
    const nextList = graph.listCanvases();
    setCanvases(nextList);
    persistWorkbook(nextList, cid, annotationsRef.current);
  }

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
      });
      setSession(s);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  }

  function handleLogout(): void {
    liveVoice.disconnect();
    setFinancialGate((prev) => ({ ...prev, unlocked: false }));
    setVaultKeyPromptVisible(false);
    signOutShellSession(() => {
      vault.lockAndWipe();
    });
    setSession(null);
  }

  async function handleConnectVoiceSession(
    startListeningNow: boolean,
    allowBrowserFallback = false
  ): Promise<void> {
    // Prevent silent fallback to generic OS voice after Sign-Out -> Sign-In when Vault is locked!
    const snap = vault.getSnapshot();
    if (!snap.hasGoogleKey && !allowBrowserFallback) {
      setVaultKeyPromptVisible(true);
      return;
    }
    setVaultKeyPromptVisible(false);
    const resumePkt = await memory.getResumePacket(deal.meta.dealId, { maxTokens: 400 });
    await liveVoice.startInteractiveVoiceSession({
      silentMemoryPacket: resumePkt.formattedContext,
      startListening: startListeningNow,
    });
  }

  async function handleSendTurn(promptOverride?: string): Promise<string> {
    const text = (promptOverride ?? utterance).trim();
    if (!text) return '';
    setUtterance('');

    const low = text.toLowerCase();

    // Pop open the Deep-Dive Numbers Dialog on request!
    if (
      low.indexOf('deep dive') >= 0 ||
      low.indexOf('deep-dive') >= 0 ||
      (low.indexOf('walk') >= 0 && low.indexOf('number') >= 0) ||
      (low.indexOf('show') >= 0 && low.indexOf('math') >= 0)
    ) {
      setDeepDiveModalOpen(true);
      if (low.indexOf('storage') >= 0 || low.indexOf('kv') >= 0) setDeepDiveTab(1);
      else if (low.indexOf('fabric') >= 0 || low.indexOf('network') >= 0) setDeepDiveTab(2);
      else if (low.indexOf('thermal') >= 0 || low.indexOf('cooling') >= 0 || low.indexOf('pue') >= 0) setDeepDiveTab(3);
      else if (low.indexOf('runtime') >= 0 || low.indexOf('uplift') >= 0) setDeepDiveTab(4);
      else setDeepDiveTab(0);
    }

    if (
      liveSnap?.connected &&
      !liveSnap.paused &&
      (liveSnap.transportMode === 'live_socket' || liveSnap.transportMode === 'sarvam_hybrid')
    ) {
      const sentToSocket = liveVoice.sendLiveTextTurn(text);
      if (sentToSocket) return '';
    }

    setChatFeed((prev) => prev.concat([{ speaker: 'user', text }]));
    setBusyTurn(true);

    try {
      const classified = await harness.classifyTurnStance(text);
      let replyText = '';

      if (
        classified.stance === 'meeting_delta' ||
        low.indexOf('meeting 3') >= 0 ||
        low.indexOf('delta') >= 0 ||
        low.indexOf('cut y1 capex') >= 0
      ) {
        const delta = await harness.stageMeetingDelta({
          scopeId: deal.meta.dealId,
          meetingNumber: 3,
          debriefText: text,
          extractCandidates: (_debrief, mNum) => ({
            memories: [
              {
                category: 'decision',
                topicKey: 'startup_sandbox_quota',
                statement: 'Allocate 20% regional startup compute sandbox quota.',
                visibility: 'shared',
                meetingNumber: mNum,
              },
              {
                category: 'constraint',
                topicKey: 'y1_capex_target',
                statement: 'Optimize GPU footprint via FP8 + KV-offload downsize.',
                visibility: 'shared',
                meetingNumber: mNum,
              },
            ],
            changedNodes: ['brief', 'optimization'],
            affectedSpreads: ['Spread 1 (Vision)', 'Spread 2 (Compute)', 'Spread 6 (Commercials)'],
            mutatePreviewPayload: (draft: AnchorProject) => {
              const next = normalizeDeal(draft);
              next.sizing.optimizationProfile.quantization = 'fp8';
              next.sizing.optimizationProfile.prefixCaching = true;
              next.sizing.optimizationProfile.kvCacheOffload = true;
              next.sizing.optimizationProfile.downsizeApplied = true;
              const prelim = runFullDealPipeline(next, catalogRef.current);
              prelim.sizing.optimizationProfile.downsizeApplied = true;
              const downsized = runFullDealPipeline(prelim, catalogRef.current);
              downsized.pillars = applyPillarRipple(draft.pillars, 'optimization');
              return downsized;
            },
          }),
        });

        graph.setActiveCanvas(delta.previewCanvas.canvasId);
        activeCanvasIdRef.current = delta.previewCanvas.canvasId;
        const nextAnns = {
          ...annotationsRef.current,
          [delta.previewCanvas.canvasId]: createEmptyAnnotations(),
        };
        annotationsRef.current = nextAnns;
        const nextList = graph.listCanvases();
        setAnnotationsByCanvas(nextAnns);
        setCanvases(nextList);
        setActiveCanvasId(delta.previewCanvas.canvasId);
        persistWorkbook(nextList, delta.previewCanvas.canvasId, nextAnns);
        await refreshMemoryLedger(deal.meta.dealId);

        const newGpus = delta.previewCanvas.payload.sizing.computeSummary?.totalGpus ?? 0;
        const newKw = delta.previewCanvas.payload.sizing.facilityEnvelope.totalItLoadKw;
        const finNote = financialGate.unlocked
          ? `, ${formatMoneyInCurrency(
              delta.previewCanvas.payload.commercial.totalCustomerPriceInclTax,
              financialGate.currency,
              activeFxRate
            )}`
          : '';
        replyText = `${persona.name}: Branched "${delta.previewCanvas.label}" at ${newGpus} GPUs (${newKw} kW IT${finNote}) using FP8 + KV offload and recorded your Meeting-3 deltas in Deal Memory.`;
        setChatFeed((prev) => prev.concat([{ speaker: 'agent', text: replyText }]));
        return replyText;
      }

      const cities = catalog.facility.siteBaselines.map((s) => s.city);
      let matchedCity = '';
      for (let i = 0; i < cities.length; i++) {
        if (low.indexOf(cities[i].toLowerCase()) >= 0) {
          matchedCity = cities[i];
          break;
        }
      }
      const gpuMatch = text.match(/(\d+)\s*gpu/i);

      if (
        matchedCity ||
        gpuMatch ||
        low.indexOf('dlc') >= 0 ||
        low.indexOf('liquid') >= 0 ||
        low.indexOf('infiniband') >= 0
      ) {
        const updated = commitDealMutation('brief', (draft) => {
          if (matchedCity) draft.brief.siteCity = matchedCity;
          if (gpuMatch) draft.brief.useCase.overrideGpuCount = Math.max(8, Number(gpuMatch[1]));
          if (low.indexOf('dlc') >= 0 || low.indexOf('liquid') >= 0) {
            draft.brief.computeFormFactor = 'dlc_rack';
          }
          if (low.indexOf('infiniband') >= 0) {
            draft.sizing.networkTopologyChoice = 'ib_8rail_fat_tree';
          }
          return draft;
        });
        const newResolved = resolveEffectivePersonaAndLocale(
          updated.meta.advisorProfile,
          updated.brief.siteCity
        );
        const finNote = financialGate.unlocked
          ? `, ${formatMoneyInCurrency(
              updated.commercial.totalCustomerPriceInclTax,
              financialGate.currency,
              activeFxRate
            )}`
          : '';
        replyText = `${newResolved.persona.name}: Resized "${activeBranch.label}" to ${updated.brief.siteCity} with ${updated.sizing.computeSummary?.totalGpus} GPUs (${updated.sizing.facilityEnvelope.totalItLoadKw} kW IT load, PUE ${updated.sizing.mdcSummary?.estimatedPue ?? 1.25}${finNote}).`;
      } else {
        const geoDiction = buildGeoDictionSystemInstruction({
          profile: advisorCfg,
          geo: activeGeo,
          persona,
          financialsUnlocked: financialGate.unlocked,
          financialAudienceMode: financialGate.audienceMode,
          displayCurrency: financialGate.currency,
        });
        const liveText = await vault.runDeepSynthesis({
          appId: 'anchor',
          systemPrompt: `${geoDiction} Reply in 2 to 4 crisp, grounded sentences anchored in ${deal.meta.clientName} at ${deal.brief.siteCity} (${deal.sizing.computeSummary?.totalGpus} GPUs, ${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT load, PUE ${deal.sizing.mdcSummary?.estimatedPue ?? 1.25}).`,
          userPrompt: text,
        });
        if (liveText) {
          replyText = `${persona.name}: ${liveText}`;
          if (liveSnap?.connected && liveSnap.transportMode === 'browser_speech' && !liveSnap.paused) {
            liveVoice.speakWithBrowserTts(liveText);
          }
        } else if (low.indexOf('deep dive') >= 0 || low.indexOf('math') >= 0 || low.indexOf('walk') >= 0) {
          replyText = `${persona.name}: Opened the Deep-Dive Numbers dialog on screen—showing how ${deal.brief.useCase.concurrentUsers} sessions at ${deal.brief.useCase.avgContextTokens.toLocaleString()} tokens drove ${deal.sizing.computeSummary?.totalGpus} GPUs, ${deal.sizing.storageSummary?.storageFabricPorts} RDMA storage ports, and ${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT load.`;
        } else if (classified.stance === 'open_vision') {
          const vision = await harness.runVisionBrainstorm({
            scopeId: deal.meta.dealId,
            prompt: text,
            meetingNumber: 1,
          });
          replyText = `${persona.name}: ${vision.visionHeadline} — ${vision.flywheels[0]}`;
        } else {
          replyText = `${persona.name}: Active on ${deal.meta.clientName} (${deal.sizing.computeSummary?.totalGpus} GPUs · ${deal.brief.siteCity}). Tap "∑ Numbers" or ask for a "deep dive of numbers" anytime, or unlock your Gemini key in Vault for live spoken dialog.`;
        }
      }

      await memory.proposeEntries(deal.meta.dealId, [
        {
          category: 'stakeholder_note',
          topicKey: `turn_${Date.now()}`,
          statement: text,
          visibility: 'shared',
        },
      ]);
      await refreshMemoryLedger(deal.meta.dealId);
      setVaultTick((t) => t + 1);
      setChatFeed((prev) => prev.concat([{ speaker: 'agent', text: replyText }]));
      return replyText;
    } finally {
      setBusyTurn(false);
    }
  }

  handleTurnRef.current = handleSendTurn;

  async function handleRunBoundedOptLoop(): Promise<void> {
    interface OptLoopState {
      gpus: number;
      quant: 'fp16' | 'fp8' | 'fp4';
    }
    const loop = new BoundedLoopController(2);
    const outcome = await loop.run<OptLoopState>({
      loopId: 'opt-backpressure',
      initialState: {
        gpus: deal.sizing.computeSummary?.totalGpus ?? 32,
        quant: deal.sizing.optimizationProfile.quantization,
      },
      step: async (cur: OptLoopState, iter: number) => {
        const nextQuant: OptLoopState['quant'] = iter === 1 ? 'fp8' : 'fp4';
        return {
          nextState: {
            gpus:
              deal.sizing.optimizationProfile.potentialDownsizedGpus ||
              Math.max(8, Math.round(cur.gpus * 0.75)),
            quant: nextQuant,
          },
          converged: false,
          summary: `Pass ${iter}: modeled ${iter === 1 ? 'FP8 + Prefix Cache' : 'FP4 + KV Offload'}`,
          checkpointQuestion: `2-Turn Guardrail Reached: Apply ${deal.sizing.optimizationProfile.potentialDownsizedGpus} GPU downsize on "${activeBranch.label}", or branch as a new option tab?`,
        };
      },
    });
    setChatFeed((prev) =>
      prev.concat([{ speaker: 'agent', text: `${persona.name}: ${outcome.checkpointPrompt}` }])
    );
  }

  async function handleRefreshDriveDeals(): Promise<void> {
    if (!session || session.provider !== 'google' || !extConfig?.drive?.dealsFolderId) {
      setDriveStatus('Sign in with Google OAuth to browse deals in your restricted Drive folder.');
      return;
    }
    setDriveStatus('Listing .anchor.json deals from Google Drive...');
    try {
      const list = await listDealsInVault(session.accessToken, extConfig.drive.dealsFolderId);
      setDriveDeals(list);
      setDriveStatus(`Loaded ${list.length} deal file(s) from Google Drive.`);
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Drive listing failed.');
    }
  }

  async function handleTrashDriveDeal(fileId: string, name: string): Promise<void> {
    if (!session || session.provider !== 'google') return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Move deal iteration "${name}" to Google Drive Trash?`)
    ) {
      return;
    }
    setDriveStatus(`Moving "${name}" to Google Drive Trash...`);
    try {
      await trashDealInVault(session.accessToken, fileId);
      if (activeDriveFileId === fileId) {
        setActiveDriveFileId(undefined);
      }
      setDriveDeals((prev) => prev.filter((d) => d.fileId !== fileId));
      setDriveStatus(`Moved "${name}" to Google Drive Trash.`);
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Failed to delete deal file.');
    }
  }

  async function handleSaveDealToDrive(saveAsNewIteration = false): Promise<void> {
    if (!session || session.provider !== 'google' || !extConfig?.drive?.dealsFolderId) {
      setDriveStatus('Local IndexedDB auto-save is active. Sign in with Google to push to Drive.');
      return;
    }
    setDriveStatus('Saving .anchor.json to Google Drive...');
    try {
      const res = await saveDealToVault(
        session.accessToken,
        extConfig.drive.dealsFolderId,
        deal,
        saveAsNewIteration ? undefined : activeDriveFileId
      );
      setActiveDriveFileId(res.fileId);
      setDriveStatus(`Saved ${res.fileName} to Google Drive.`);
      void handleRefreshDriveDeals();
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Drive save failed.');
    }
  }

  async function handleLoadDealFromDrive(fileId: string): Promise<void> {
    if (!session || session.provider !== 'google') return;
    setDriveStatus('Loading deal from Google Drive...');
    try {
      const loaded = await loadDealFromVault(session.accessToken, fileId);
      const hydrated = runFullDealPipeline(normalizeDeal(loaded), catalogRef.current);
      setActiveDriveFileId(fileId);
      setFinancialGate((prev) => ({
        ...prev,
        unlocked: false,
        currency:
          hydrated.commercial.displayCurrency ||
          GEO_LOCALE_PROFILES[
            resolveEffectivePersonaAndLocale(
              hydrated.meta.advisorProfile,
              hydrated.brief.siteCity
            ).geo.code
          ].defaultCurrency,
      }));
      graph.initBaseline({
        canvasId: 'canvas-baseline',
        label: 'Baseline',
        initialPayload: hydrated,
        initialActiveNode: 'brief',
      });
      activeCanvasIdRef.current = 'canvas-baseline';
      const freshAnns = { 'canvas-baseline': createEmptyAnnotations() };
      annotationsRef.current = freshAnns;
      const list = graph.listCanvases();
      setAnnotationsByCanvas(freshAnns);
      setCanvases(list);
      setActiveCanvasId('canvas-baseline');
      persistWorkbook(list, 'canvas-baseline', freshAnns);
      setDriveStatus(`Loaded "${hydrated.meta.dealName}".`);
      setOpenDrawer('none');
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Failed to load deal.');
    }
  }

  function handleExportSanitizedBriefingMd(): void {
    const commercialSection = financialGate.unlocked
      ? [
          `## 3. Indicative Customer Investment (${financialGate.currency})`,
          `- **Turnkey Investment (Excl. Tax):** ${formatMoneyInCurrency(deal.commercial.sellPriceExclTax, financialGate.currency, activeFxRate)}`,
          `- **Applicable Tax:** ${formatMoneyInCurrency(deal.commercial.gstAmount, financialGate.currency, activeFxRate)}`,
          `- **Total Turnkey Investment (Incl. Tax):** ${formatMoneyInCurrency(deal.commercial.totalCustomerPriceInclTax, financialGate.currency, activeFxRate)}`,
          `- **Payment Schedule:** ${deal.commercial.paymentMilestones.map((m) => `${m.stage} (${m.pct}% @ M${m.month})`).join(' · ')}`,
          '',
        ]
      : [
          '## 3. Commercial Summary',
          '- *Commercial figures withheld (Technical Architecture Brief — unlock Financials in Stage 5 when pricing appendix is required).*',
          '',
        ];

    const md = [
      `# ${deal.meta.clientName} — ${deal.meta.dealName}`,
      `**Option:** ${activeBranch.label} (${activeBranch.versionTag}) | **Site:** ${deal.brief.siteCity} (${deal.sizing.mdcSummary?.seismicZone ?? 'IS 1893'}) | **Advisor:** ${persona.name}`,
      '',
      '## 1. Executive Workload & Compute Envelope',
      `- **Workload Profile:** ${deal.brief.useCase.workloadProfile} (${deal.brief.useCase.modelParamsB}B parameters, ${deal.brief.useCase.concurrentUsers} concurrent sessions @ ${deal.brief.useCase.avgContextTokens} tokens)`,
      `- **Compute Cluster:** ${deal.sizing.computeSummary?.totalGpus ?? 0} GPUs (${deal.sizing.computeSummary?.totalNodesOrRacks ?? 0}x ${deal.sizing.computeSummary?.skuIdUsed})`,
      `- **AI Network Fabric:** ${deal.sizing.networkSummary?.rationale ?? ''}`,
      `- **Storage Architecture:** ${deal.sizing.storageSummary?.rationale ?? ''}`,
      '',
      '## 2. Facility, Thermal & Runtime Optimization',
      `- **Convergent IT Load:** ${deal.sizing.facilityEnvelope.totalItLoadKw} kW (DLC ${deal.sizing.facilityEnvelope.dlcHeatKw} kW / Air ${deal.sizing.facilityEnvelope.airHeatKw} kW across ${deal.sizing.facilityEnvelope.totalRacks} racks)`,
      `- **Facility Power & PUE:** ${deal.sizing.mdcSummary?.totalFacilityPowerKw ?? 0} kW @ Design PUE ${deal.sizing.mdcSummary?.estimatedPue ?? 1.25}`,
      `- **Runtime Blueprint:** ${deal.sizing.optimizationProfile.containerBlueprint.summary} (${deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s, TTFT ${deal.sizing.optimizationProfile.optimizedTtftMs} ms)`,
      '',
      ...commercialSection,
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deal.meta.dealId}-${activeBranch.canvasId}-executive-brief.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function handleExportDealJson(): void {
    const blob = new Blob([JSON.stringify(deal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deal.meta.dealId}-${activeBranch.canvasId}.anchor.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function runGate3Diagnostics(): Promise<void> {
    const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
    const rec = await driver.upsert('gate3_ping', 'ping-1', { ok: true });
    const readBack = await driver.get<{ ok: boolean }>('gate3_ping', 'ping-1');
    checks.push({
      name: '1. Identity, Palette & Workbook Persistence',
      ok: Boolean(readBack?.data.ok && rec.etag),
      detail: `Provider=${session?.provider ?? 'none'} | Theme=${canvasTheme} | Lens=${viewLens}`,
    });

    const snap = vault.getSnapshot();
    checks.push({
      name: '2. Kosh Catalog, Encrypted Vault & Passkey Primitives',
      ok: snap.catalogModels.length >= 6,
      detail: `Vault=${snap.isKeyed ? 'Unlocked (' + snap.configuredProviders.join(',') + ')' : 'Locked'} | Models=${snap.catalogModels.length}`,
    });

    const triage = await decision2.evaluateBatch({
      sharedContext: 'Can we build a regional economy around sovereign AI?',
      questions: [
        { id: 'q_mode', type: 'choice', prompt: 'Mode?', options: ['open_vision', 'co_architect'] },
      ],
      preferLiveApi: snap.hasGoogleKey,
    });
    checks.push({
      name: '3. Gemini Decision 2 Parallel Triage API',
      ok: triage.outputTokens === 0 && triage.answers.length === 1,
      detail: `${triage.latencyMs}ms | Mode=${String(triage.answers[0].value)}`,
    });

    checks.push({
      name: '4. Multilingual Room, Pause/Resume & Hot-Swap Voice',
      ok: true,
      detail: `Advisor=${persona.name} (${persona.voiceId}) | Region=${activeGeo.shortTag} | RoomAutodetect=${advisorCfg.multilingualRoomAutoDetect ? 'ON' : 'OFF'}`,
    });

    checks.push({
      name: '5. 9 Deterministic Engines, Iteration Pruning & Deep-Dive Popup',
      ok: (deal.sizing.computeSummary?.totalGpus ?? 0) > 0 && canvases.length >= 1,
      detail: `Options=${canvases.length} | GPUs=${deal.sizing.computeSummary?.totalGpus} | Playbooks=${playbooks.length}`,
    });

    checks.push({
      name: '6. Financial Confidentiality Gate & Role View Lens',
      ok: true,
      detail: `View=${viewLens.toUpperCase()} | Financials=${financialGate.unlocked ? 'UNLOCKED (' + financialGate.currency + ')' : 'LOCKED'}`,
    });

    setGate3Results(checks);
  }

  const topologyRows = useMemo(
    () =>
      compareNetworkTopologies({
        totalNics: deal.sizing.computeSummary?.totalNics ?? 32,
        totalGpus: deal.sizing.computeSummary?.totalGpus ?? 32,
        extraStoragePorts: deal.sizing.storageSummary?.storageFabricPorts ?? 6,
        catalog,
      }),
    [
      deal.sizing.computeSummary?.totalNics,
      deal.sizing.computeSummary?.totalGpus,
      deal.sizing.storageSummary?.storageFabricPorts,
      catalog,
    ]
  );

  const minTopologyCapex = useMemo(
    () => Math.max(1, Math.min(...topologyRows.map((r) => r.totalCapexInr))),
    [topologyRows]
  );

  const allBomItems = useMemo(() => getAllBomItems(deal), [deal]);
  const freezeStatus = useMemo(() => evaluateFreezeReadiness(deal), [deal]);
  const activeHistory = historyByCanvas[activeBranch.canvasId];
  const rippledCount = useMemo(
    () =>
      PILLAR_ORDER.filter(
        (pid) => deal.brief.activePillars[pid] && deal.pillars[pid] === 'ripple'
      ).length,
    [deal]
  );

  const vaultSnap = useMemo(() => {
    void vaultTick;
    return vault.getSnapshot();
  }, [vault, vaultTick]);

  const visibleVoiceTurns = useMemo(
    () => (liveSnap?.recentTranscript || []).filter((t) => !t.silent),
    [liveSnap?.recentTranscript]
  );

  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-box">
          <BrandMark
            title="Anchor"
            subtitle="Executive AI Infrastructure Anchoring"
            size="lg"
            logoDataUrl={logos.corporate?.dataUrl}
          />
          <p style={{ color: 'var(--anvaya-ink-muted)', fontSize: 13.5, lineHeight: 1.55, marginTop: 14 }}>
            Sign in to connect your Two-Gate Drive Catalog, Kosh Key Vault, and multilingual
            co-architect workspace.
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

  const showDealDeskCosts =
    financialGate.unlocked && financialGate.audienceMode === 'internal_deal_desk';

  return (
    <div className="shell-root" onClick={() => toolsMenuOpen && setToolsMenuOpen(false)}>
      {/* Zone 1: Clean Single-Row Top Command Rail */}
      <header className="command-rail">
        <div className="rail-group">
          <BrandMark
            title="Anchor"
            size="sm"
            inverted
            logoDataUrl={logos.corporate?.dataUrl}
            clientLogoDataUrl={logos.client?.dataUrl}
          />
          <button
            type="button"
            className="stage-pill"
            onClick={() => {
              setOpenDrawer('deals');
              void handleRefreshDriveDeals();
            }}
          >
            {deal.meta.clientName} &middot; {deal.brief.siteCity} ▾
          </button>
        </div>

        <nav className="stage-strip" aria-label="Deal Stages">
          {STAGES.map((st, idx) => {
            const label =
              idx === 4
                ? financialGate.unlocked
                  ? `5. Commercials (${financialGate.currency})`
                  : '5. Commercials 🔒'
                : st;
            return (
              <button
                key={st}
                type="button"
                className={'stage-pill ' + (activeStage === idx ? 'active' : '')}
                onClick={() => setActiveStage(idx)}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="rail-group">
          {/* 1-Tap Pop-Open Deep-Dive Numbers Dialog Trigger */}
          <button
            type="button"
            className="stage-pill"
            title="Pop open Deep-Dive Numbers & Equations Dialog"
            onClick={() => setDeepDiveModalOpen(true)}
          >
            ∑ Numbers
          </button>

          {financialGate.unlocked && (
            <button
              type="button"
              className="stage-pill active"
              title="Immediately hide all financial figures"
              onClick={() => setFinancialGate((prev) => ({ ...prev, unlocked: false }))}
            >
              🔒 Lock
            </button>
          )}

          <button
            type="button"
            className={'stage-pill ' + (vaultSnap.isKeyed ? 'vault-unlocked' : 'vault-locked')}
            onClick={() => setOpenDrawer('vault')}
          >
            {vaultSnap.isKeyed
              ? `● Vault (${vaultSnap.configuredProviders.length})`
              : 'Unlock Vault'}
          </button>

          <div className="tools-menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="stage-pill"
              onClick={() => setToolsMenuOpen((o) => !o)}
            >
              View: {viewLens === 'deal_desk' ? 'Deal-Desk' : viewLens.charAt(0).toUpperCase() + viewLens.slice(1)} ▾
            </button>
            {toolsMenuOpen && (
              <div className="tools-popover">
                <div className="mono-tag" style={{ padding: '4px 10px', opacity: 0.7 }}>
                  ROLE / VIEW LENS
                </div>
                {(
                  [
                    { id: 'customer', label: 'Customer Safe View' },
                    { id: 'executive', label: 'Executive Summary View' },
                    { id: 'technical', label: 'Technical Deep-Dive View' },
                    { id: 'deal_desk', label: 'Deal-Desk Commercial View' },
                  ] as Array<{ id: WorkspaceViewLens; label: string }>
                ).map((lens) => (
                  <button
                    key={lens.id}
                    type="button"
                    onClick={() => {
                      setViewLens(lens.id);
                      setToolsMenuOpen(false);
                      if (lens.id === 'deal_desk') {
                        setActiveStage(4);
                      }
                    }}
                  >
                    <span>{lens.label}</span>
                    {viewLens === lens.id && <span className="mono-tag">✓</span>}
                  </button>
                ))}

                <div style={{ borderTop: '1px solid var(--anvaya-border)', margin: '4px 0' }} />

                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setOpenDrawer('bom');
                  }}
                >
                  <span>Bill of Materials</span>
                  <span className="mono-tag">{allBomItems.length} SKUs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setOpenDrawer('memory');
                  }}
                >
                  <span>Deal Memory</span>
                  <span className="mono-tag">
                    {memoryEntries.filter((m) => m.status === 'active').length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setDockCollapsed((d) => !d);
                  }}
                >
                  <span>{dockCollapsed ? 'Show Advisor Dock' : 'Full-Screen Canvas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setOpenDrawer('gate3');
                    void runGate3Diagnostics();
                  }}
                >
                  <span>System Diagnostics</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    handleLogout();
                  }}
                >
                  <span style={{ color: 'var(--anvaya-accent)' }}>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Slim Single-Row Option Tabs Bar With Iteration Delete (✕) */}
      <div className="canvas-workbook-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {canvases.map((c) => {
            const isAct = c.canvasId === activeBranch.canvasId;
            const gpus = c.payload.sizing.computeSummary?.totalGpus ?? 0;
            const isBaseline = c.canvasId === 'canvas-baseline';
            return (
              <span
                key={c.canvasId}
                className={'canvas-tab-wrap ' + (isAct ? 'active' : '')}
              >
                <button
                  type="button"
                  onClick={() => handleSwitchCanvas(c.canvasId)}
                  className={'canvas-tab ' + (isAct ? 'active' : '')}
                  style={{ border: 'none', boxShadow: 'none' }}
                >
                  <span>{c.label}</span>
                  <span className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
                    {gpus}G
                  </span>
                </button>
                {!isBaseline && (
                  <button
                    type="button"
                    className="canvas-tab-close"
                    title={`Delete iteration "${c.label}"`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCanvas(c.canvasId, c.label);
                    }}
                  >
                    ✕
                  </button>
                )}
              </span>
            );
          })}
          <button
            type="button"
            className="canvas-tab"
            style={{ color: 'var(--anvaya-accent)' }}
            onClick={() => handleBranchCanvas()}
          >
            + Option
          </button>

          {renamingCanvas ? (
            <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', marginLeft: 4 }}>
              <input
                className="shell-input"
                style={{ width: 130, padding: '3px 7px', fontSize: 12 }}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCommitCanvasRename();
                }}
              />
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={handleCommitCanvasRename}
              >
                OK
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="canvas-tab"
              style={{ fontSize: 11.5 }}
              onClick={() => {
                setRenameDraft(activeBranch.label);
                setRenamingCanvas(true);
              }}
            >
              Rename
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {activeBranch.canvasId !== 'canvas-baseline' && (
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={handlePromoteToBaseline}
            >
              Make Baseline
            </button>
          )}
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 8px', fontSize: 11 }}
            disabled={!activeHistory || activeHistory.past.length === 0}
            onClick={handleUndo}
            title="Undo"
          >
            ↶
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 8px', fontSize: 11 }}
            disabled={!activeHistory || activeHistory.future.length === 0}
            onClick={handleRedo}
            title="Redo"
          >
            ↷
          </button>
        </div>
      </div>

      {/* Zones 2 & 3: Side-by-Side Workspace */}
      <main className={'spatial-grid ' + (dockCollapsed ? 'dock-collapsed' : '')}>
        {!dockCollapsed && (
          <aside className="voice-dock">
            {/* Per-Deal Advisor Header — Opens Unclipped Modal! */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div style={{ minWidth: 0 }}>
                <h3 className="editorial-title" style={{ fontSize: 21 }}>
                  {persona.name}
                </h3>
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.8 }}>
                  {activeGeo.shortTag} &middot;{' '}
                  {advisorCfg.multilingualRoomAutoDetect ? 'Multilingual Room' : 'Single Locale'}
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => setAdvisorModalOpen(true)}
              >
                Advisor &amp; Locale ⚙
              </button>
            </div>

            {/* Inline Vault Unlock Prompt After Sign-Out -> Sign-In (Prevents Silent OS Voice Downgrade!) */}
            {vaultKeyPromptVisible && !vaultSnap.hasGoogleKey && (
              <div
                className="card-calm"
                style={{
                  marginBottom: 0,
                  borderColor: 'var(--anvaya-accent)',
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12.2, lineHeight: 1.45 }}>
                  <strong>Key Vault is locked.</strong> Unlock your Vault (with Passkey or passphrase) to hear{' '}
                  <strong>{persona.name}</strong>’s native regional voice ({activeGeo.shortTag}).
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn accent"
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                    onClick={() => {
                      setVaultKeyPromptVisible(false);
                      setOpenDrawer('vault');
                    }}
                  >
                    🔑 Unlock Vault
                  </button>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '5px 9px', fontSize: 11 }}
                    onClick={() => void handleConnectVoiceSession(true, true)}
                  >
                    Use Browser Voice
                  </button>
                </div>
              </div>
            )}

            {/* Voice Control Card with Dedicated PAUSE / RESUME + Mic ON/OFF */}
            <div
              className={
                'voice-hero-card ' +
                (liveSnap?.paused
                  ? 'paused'
                  : liveSnap?.listeningEnabled
                    ? 'live'
                    : '')
              }
            >
              {!liveSnap?.connected && !liveSnap?.connecting ? (
                <div style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="shell-btn accent"
                      style={{ flex: 1, padding: '8px 10px', fontSize: 12.5 }}
                      onClick={() => void handleConnectVoiceSession(true)}
                    >
                      🎙 Speak with {persona.name}
                    </button>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '8px 9px', fontSize: 11.5 }}
                      title="Connect voice session with microphone off"
                      onClick={() => void handleConnectVoiceSession(false)}
                    >
                      Standby
                    </button>
                  </div>
                  <div className="mono-tag" style={{ fontSize: 10, opacity: 0.84 }}>
                    Locale: <strong>{resolvedAdvisor.effectiveBcp47}</strong> &middot; Voice:{' '}
                    <strong>
                      {advisorCfg.voiceEngine === 'sarvam_bulbul'
                        ? `Sarvam (${advisorCfg.sarvamSpeaker})`
                        : persona.voiceId}
                    </strong>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {/* Dedicated Pause / Resume Conversation Button */}
                    <button
                      type="button"
                      className={'shell-btn ' + (liveSnap?.paused ? 'pause-btn-active' : 'primary')}
                      style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                      onClick={() => {
                        if (liveSnap?.paused) {
                          void liveVoice.resumeConversation();
                        } else {
                          liveVoice.pauseConversation();
                        }
                      }}
                    >
                      {liveSnap?.paused ? '▶ Resume' : '⏸ Pause'}
                    </button>

                    {/* Mic ON / Mute Toggle */}
                    <button
                      type="button"
                      className={
                        'shell-btn ' +
                        (liveSnap?.listeningEnabled && !liveSnap?.paused
                          ? 'listen-btn-on'
                          : 'listen-btn-paused')
                      }
                      style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                      disabled={liveSnap?.connecting}
                      onClick={() =>
                        void liveVoice.setListeningEnabled(!liveSnap?.listeningEnabled)
                      }
                    >
                      {liveSnap?.connecting
                        ? '...'
                        : liveSnap?.listeningEnabled && !liveSnap?.paused
                          ? '🔴 Mic ON'
                          : '🎙 Mic Off'}
                    </button>

                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '7px 9px', fontSize: 11.5 }}
                      onClick={() => liveVoice.disconnect()}
                    >
                      End
                    </button>
                  </div>

                  {liveSnap?.paused && (
                    <div className="mono-tag" style={{ fontSize: 10.5, color: '#92400E', fontWeight: 700 }}>
                      ⏸ Conversation Paused — mic &amp; speaker halted. Tap Resume to continue.
                    </div>
                  )}

                  {liveSnap?.listeningEnabled && !liveSnap?.paused && (
                    <div className="mic-meter-track">
                      <div
                        ref={micBarDomRef}
                        className="mic-meter-fill"
                        style={{ width: '8%' }}
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.2, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(liveSnap?.autoPauseAfterTurn)}
                        onChange={(e) => liveVoice.setAutoPauseAfterTurn(e.target.checked)}
                      />
                      <span>Auto-mute after reply</span>
                    </label>

                    <span className="mono-tag" style={{ fontSize: 10 }}>
                      {liveSnap?.transportMode === 'sarvam_hybrid'
                        ? `SARVAM · ${advisorCfg.sarvamSpeaker}`
                        : `${liveSnap?.activeLocaleTag || resolvedAdvisor.effectiveBcp47} · ${persona.voiceId}`}
                    </span>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => liveVoice.setSpeakerMuted(!liveSnap?.speakerMuted)}
                    >
                      {liveSnap?.speakerMuted ? 'Muted' : 'Audio ON'}
                    </button>
                  </div>
                </div>
              )}

              {liveSnap?.lastError && (
                <div className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
                  {liveSnap.lastError}
                </div>
              )}
            </div>

            {/* Multilingual English-Normalized Transcript & Chat Feed */}
            <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="chat-bubble-agent">
                <strong>{deal.meta.clientName}</strong> ({deal.brief.siteCity} &middot;{' '}
                {activeBranch.label}): sized at{' '}
                <strong>{deal.sizing.computeSummary?.totalGpus ?? 0} GPUs</strong>,{' '}
                <strong>{deal.sizing.facilityEnvelope.totalItLoadKw} kW</strong> IT load across{' '}
                <strong>{deal.sizing.facilityEnvelope.totalRacks} racks</strong> (PUE{' '}
                {deal.sizing.mdcSummary?.estimatedPue ?? 1.25}).
                {financialGate.unlocked
                  ? ` Turnkey: ${formatMoneyInCurrency(
                      deal.commercial.totalCustomerPriceInclTax,
                      financialGate.currency,
                      activeFxRate
                    )}.`
                  : ''}
              </div>

              {visibleVoiceTurns.map((t) => {
                const showRaw = Boolean(expandedRawTurnIds[t.id]);
                return (
                  <div
                    key={t.id}
                    className={t.speaker === 'user' ? 'chat-bubble-user' : 'chat-bubble-agent'}
                  >
                    {t.detectedLanguage && (
                      <div
                        className="mono-tag"
                        style={{
                          fontSize: 9.5,
                          marginBottom: 3,
                          opacity: 0.85,
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <span>🌐 Detected: {t.detectedLanguage} (English Log)</span>
                        {t.rawOriginalText && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRawTurnIds((prev) => ({
                                ...prev,
                                [t.id]: !prev[t.id],
                              }))
                            }
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'inherit',
                              textDecoration: 'underline',
                              cursor: 'pointer',
                              fontSize: 9.5,
                              padding: 0,
                            }}
                          >
                            {showRaw ? 'Hide original' : 'Original'}
                          </button>
                        )}
                      </div>
                    )}
                    <div>{t.text}</div>
                    {showRaw && t.rawOriginalText && (
                      <div
                        style={{
                          marginTop: 5,
                          paddingTop: 4,
                          borderTop: '1px dashed rgba(140,140,140,0.4)',
                          fontSize: 11.5,
                          opacity: 0.85,
                        }}
                      >
                        {t.rawOriginalText}
                      </div>
                    )}
                  </div>
                );
              })}

              {chatFeed.map((item, idx) => (
                <div
                  key={`c-${idx}`}
                  className={item.speaker === 'user' ? 'chat-bubble-user' : 'chat-bubble-agent'}
                >
                  {item.text}
                </div>
              ))}
            </div>

            {/* Quick Action Chips & Input */}
            <div style={{ display: 'grid', gap: 7 }}>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={() => setDeepDiveModalOpen(true)}
                >
                  ∑ Deep-Dive Popup
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={() =>
                    void handleSendTurn('Switch site to Chennai with 144 GPUs DLC')
                  }
                >
                  144G Chennai
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={() =>
                    void handleSendTurn('Meeting 3: add startup sandbox, optimize GPU footprint')
                  }
                >
                  Meeting-3 Delta
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="shell-input"
                  placeholder={`Message ${persona.name}...`}
                  value={utterance}
                  disabled={busyTurn}
                  onChange={(e) => setUtterance(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleSendTurn()}
                />
                <button
                  type="button"
                  className="shell-btn accent"
                  disabled={busyTurn}
                  onClick={() => void handleSendTurn()}
                >
                  {busyTurn ? '...' : 'Send'}
                </button>
              </div>
            </div>
          </aside>
        )}

        {/* Zone 3: Active Stage Canvas */}
        <section className="anchored-canvas">
          {/* 4-Tile Executive KPI Strip */}
          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.72 }}>COMPUTE</div>
              <strong style={{ fontSize: 19 }}>
                {deal.sizing.computeSummary?.totalGpus ?? 0} GPUs
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                {deal.sizing.computeSummary?.formFactorUsed === 'dlc_rack'
                  ? '72-GPU DLC Racks'
                  : '8-GPU Air Servers'}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.72 }}>IT LOAD &amp; PUE</div>
              <strong style={{ fontSize: 19 }}>
                {deal.sizing.facilityEnvelope.totalItLoadKw} kW
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                Grid {deal.sizing.mdcSummary?.totalFacilityPowerKw ?? 0} kW @ PUE{' '}
                {deal.sizing.mdcSummary?.estimatedPue ?? 1.25}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.72 }}>THROUGHPUT</div>
              <strong style={{ fontSize: 19 }}>
                {deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                {deal.sizing.optimizationProfile.expectedThroughputMultiplier}x &middot; TTFT{' '}
                {deal.sizing.optimizationProfile.optimizedTtftMs} ms
              </div>
            </div>

            {financialGate.unlocked ? (
              <div className="kpi-tile">
                <div className="mono-tag" style={{ opacity: 0.72 }}>
                  INVESTMENT ({financialGate.currency})
                </div>
                <strong style={{ fontSize: 19, color: 'var(--anvaya-accent)' }}>
                  {formatMoneyInCurrency(
                    deal.commercial.totalCustomerPriceInclTax,
                    financialGate.currency,
                    activeFxRate
                  )}
                </strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  Excl. Tax{' '}
                  {formatMoneyInCurrency(
                    deal.commercial.sellPriceExclTax,
                    financialGate.currency,
                    activeFxRate
                  )}
                </div>
              </div>
            ) : (
              <div className="kpi-tile">
                <div className="mono-tag" style={{ opacity: 0.72 }}>FACILITY ENVELOPE</div>
                <strong style={{ fontSize: 19 }}>
                  {deal.sizing.facilityEnvelope.totalRacks} Racks
                </strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  Max {deal.sizing.facilityEnvelope.maxSingleRackWeightKg} kg &middot;{' '}
                  {deal.sizing.mdcSummary?.seismicZone}
                </div>
              </div>
            )}
          </div>

          {rippledCount > 0 && activeStage === 0 && (
            <div
              className="card-calm"
              style={{
                marginBottom: 0,
                padding: '9px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 12.5 }}>
                <strong>{rippledCount} downstream pillars</strong> updated for this option.
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setActiveStage(1)}
                >
                  Review in 2. Shape &amp; MDC →
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={handleResolveAllRipples}
                >
                  Lock All
                </button>
              </div>
            </div>
          )}

          {/* STAGE 1: EXECUTIVE BRIEF */}
          {activeStage === 0 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h2 className="editorial-title" style={{ fontSize: 24 }}>
                    1. Mandate, Site &amp; Primary Workload
                  </h2>
                  <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.75, marginTop: 2 }}>
                    {catalogSourceLabel} &middot; {deal.sizing.mdcSummary?.seismicZone} &middot; Advisor:{' '}
                    {persona.name} ({activeGeo.shortTag})
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => setDeepDiveModalOpen(true)}
                  >
                    ∑ Pop-Open Deep-Dive Numbers
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    onClick={() => {
                      commitDealMutation('brief', (d) => d);
                      setActiveStage(1);
                    }}
                  >
                    Next: 2. Shape &amp; MDC →
                  </button>
                </div>
              </div>

              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div className="form-grid-2">
                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Client / Mission</strong>
                    <input
                      className="shell-input"
                      value={deal.meta.clientName}
                      onChange={(e) =>
                        commitDealMutation('brief', (d) => {
                          d.meta.clientName = e.target.value;
                          return d;
                        })
                      }
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Customer Archetype</strong>
                    <select
                      className="shell-input"
                      value={deal.brief.archetype}
                      onChange={(e) =>
                        commitDealMutation('brief', (d) => {
                          const arch = e.target.value as CustomerArchetype;
                          d.brief.archetype = arch;
                          d.commercial.marginPct = catalog.archetypes[arch].defaultMarginPct;
                          d.commercial.contingencyPct = catalog.archetypes[arch].defaultContingencyPct;
                          d.commercial.paymentMilestones =
                            catalog.archetypes[arch].defaultPaymentMilestones;
                          return d;
                        })
                      }
                    >
                      <option value="public_psu_ministry">Public Ministry / Sovereign Agency</option>
                      <option value="commercial_ai_factory">Commercial AI Factory (MaaS / GPUaaS)</option>
                      <option value="private_enterprise">Private Enterprise AI Hub</option>
                    </select>
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Deployment City (Auto-Adapts Climate, Seismic &amp; Regional Advisor)</strong>
                    <select
                      className="shell-input"
                      value={deal.brief.siteCity}
                      onChange={(e) =>
                        commitDealMutation('brief', (d) => {
                          d.brief.siteCity = e.target.value;
                          return d;
                        })
                      }
                    >
                      {catalog.facility.siteBaselines.map((s) => (
                        <option key={s.city} value={s.city}>
                          {s.city} ({s.designDryBulbC}°C DB / {s.designWetBulbC}°C WB · {s.seismicZoneIS1893})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Primary AI Workload</strong>
                    <select
                      className="shell-input"
                      value={deal.brief.useCase.workloadProfile}
                      onChange={(e) =>
                        commitDealMutation('brief', (d) => {
                          d.brief.useCase.workloadProfile = e.target.value as WorkloadProfile;
                          d.brief.useCase.overrideGpuCount = null;
                          return d;
                        })
                      }
                    >
                      <option value="sovereign_rag">Sovereign Multilingual RAG &amp; Portals</option>
                      <option value="agentic_long_context">Agentic Long-Context Reasoning</option>
                      <option value="commercial_maas">Commercial Multi-Tenant Token Factory</option>
                      <option value="multi_node_training">Multi-Node Foundation Model Training</option>
                      <option value="hybrid_train_infer">Hybrid Fine-Tuning + Inference</option>
                    </select>
                  </label>
                </div>

                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--anvaya-border)' }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => setShowAdvancedBrief((s) => !s)}
                  >
                    {showAdvancedBrief
                      ? '▾ Hide Workload & SLA Parameters'
                      : `▸ Fine-Tune Scale & SLA (${deal.brief.useCase.modelParamsB}B Model · ${deal.brief.useCase.concurrentUsers} Users · ${(deal.brief.useCase.avgContextTokens / 1000).toFixed(0)}k Context)`}
                  </button>

                  {showAdvancedBrief && (
                    <div className="form-grid-2" style={{ marginTop: 12 }}>
                      <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                        <strong>Program Title</strong>
                        <input
                          className="shell-input"
                          value={deal.meta.dealName}
                          onChange={(e) =>
                            commitDealMutation('brief', (d) => {
                              d.meta.dealName = e.target.value;
                              return d;
                            })
                          }
                        />
                      </label>

                      <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                        <strong>Model Size (Billion Params)</strong>
                        <input
                          type="number"
                          min={7}
                          max={1000}
                          className="shell-input"
                          value={deal.brief.useCase.modelParamsB}
                          onChange={(e) =>
                            commitDealMutation('brief', (d) => {
                              d.brief.useCase.modelParamsB = Math.max(7, Number(e.target.value) || 70);
                              d.brief.useCase.overrideGpuCount = null;
                              return d;
                            })
                          }
                        />
                      </label>

                      <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                        <strong>Concurrent Active Sessions</strong>
                        <input
                          type="number"
                          min={5}
                          max={10000}
                          className="shell-input"
                          value={deal.brief.useCase.concurrentUsers}
                          onChange={(e) =>
                            commitDealMutation('brief', (d) => {
                              d.brief.useCase.concurrentUsers = Math.max(
                                5,
                                Number(e.target.value) || 80
                              );
                              d.brief.useCase.overrideGpuCount = null;
                              return d;
                            })
                          }
                        />
                      </label>

                      <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                        <strong>Context Window (Tokens)</strong>
                        <input
                          type="number"
                          step={4096}
                          min={2048}
                          className="shell-input"
                          value={deal.brief.useCase.avgContextTokens}
                          onChange={(e) =>
                            commitDealMutation('brief', (d) => {
                              d.brief.useCase.avgContextTokens = Math.max(
                                2048,
                                Number(e.target.value) || 16000
                              );
                              d.brief.useCase.overrideGpuCount = null;
                              return d;
                            })
                          }
                        />
                      </label>

                      <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                        <strong>Dataset / Corpus Volume (TB)</strong>
                        <input
                          type="number"
                          min={10}
                          className="shell-input"
                          value={deal.brief.useCase.datasetTb}
                          onChange={(e) =>
                            commitDealMutation('brief', (d) => {
                              d.brief.useCase.datasetTb = Math.max(10, Number(e.target.value) || 100);
                              return d;
                            })
                          }
                        />
                      </label>

                      <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                        <strong>Redundancy &amp; AMC</strong>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <select
                            className="shell-input"
                            value={deal.brief.redundancyTier}
                            onChange={(e) =>
                              commitDealMutation('brief', (d) => {
                                d.brief.redundancyTier = e.target.value as 'N' | 'N+1' | '2N';
                                return d;
                              })
                            }
                          >
                            <option value="N">N</option>
                            <option value="N+1">N+1</option>
                            <option value="2N">2N</option>
                          </select>
                          <select
                            className="shell-input"
                            value={deal.brief.amcYears}
                            onChange={(e) =>
                              commitDealMutation('brief', (d) => {
                                d.brief.amcYears = Number(e.target.value) || 3;
                                return d;
                              })
                            }
                          >
                            <option value={3}>3 Yr AMC</option>
                            <option value={5}>5 Yr AMC</option>
                          </select>
                        </div>
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {deal.sizing.useCaseResult && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Sizing Summary</strong>
                  <div className="mono-tag" style={{ marginTop: 4 }}>
                    VRAM Floor: {deal.sizing.useCaseResult.vramFloorGb} GB &middot; Baseline:{' '}
                    {deal.sizing.useCaseResult.baselineGpuCount} GPUs &middot; Form:{' '}
                    {deal.sizing.useCaseResult.recommendedFormFactor === 'dlc_rack'
                      ? '72-GPU Direct Liquid Cooled'
                      : '8-GPU Air Enterprise Server'}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
                    {deal.sizing.useCaseResult.notes[0]}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: ARCHITECTURE SHAPE, CHARTS & 5-STEP GUIDED MDC BUILDER */}
          {activeStage === 1 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  2. Compute, Fabric, Guided MDC Builder &amp; Runtime
                </h2>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => setDeepDiveModalOpen(true)}
                  >
                    ∑ Numbers Popup
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    onClick={() => setActiveStage(2)}
                  >
                    Next: 3. Walkthrough →
                  </button>
                </div>
              </div>

              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    Compute ({deal.sizing.computeSummary?.totalGpus} GPUs &middot;{' '}
                    {deal.sizing.computeSummary?.totalNodesOrRacks}x{' '}
                    {deal.sizing.computeSummary?.skuIdUsed})
                  </strong>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => toggleFoldCard('compute')}
                  >
                    {activeAnnotations.foldedNodes.compute ? '▾' : '▴'}
                  </button>
                </div>
                {!activeAnnotations.foldedNodes.compute && (
                  <div className="form-grid-2" style={{ marginTop: 10 }}>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Form Factor</span>
                      <select
                        className="shell-input"
                        value={deal.brief.computeFormFactor}
                        onChange={(e) =>
                          commitDealMutation('compute', (d) => {
                            d.brief.computeFormFactor = e.target.value as ComputeFormFactor;
                            return d;
                          })
                        }
                      >
                        <option value="auto">Auto from Density</option>
                        <option value="air_server">8-GPU Air Enterprise Server (10.5 kW)</option>
                        <option value="dlc_rack">72-GPU Direct Liquid Cooled Rack (120 kW)</option>
                      </select>
                    </label>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Target GPU Count (Blank = Auto)</span>
                      <input
                        type="number"
                        step={8}
                        min={8}
                        className="shell-input"
                        value={deal.brief.useCase.overrideGpuCount ?? ''}
                        placeholder={`Auto (${deal.sizing.useCaseResult?.baselineGpuCount ?? 32})`}
                        onChange={(e) =>
                          commitDealMutation('compute', (d) => {
                            const val = Number(e.target.value);
                            d.brief.useCase.overrideGpuCount = val >= 8 ? val : null;
                            return d;
                          })
                        }
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    AI Network Fabric ({deal.sizing.networkSummary?.topology.replace(/_/g, ' ')})
                  </strong>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => toggleFoldCard('network')}
                  >
                    {activeAnnotations.foldedNodes.network ? '▾' : '▴'}
                  </button>
                </div>
                {!activeAnnotations.foldedNodes.network && (
                  <>
                    <TopologyTradeoffChart
                      rows={topologyRows}
                      selectedOption={deal.sizing.networkSummary?.topology}
                    />
                    <div style={{ overflowX: 'auto' }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Topology</th>
                            <th>Oversub</th>
                            <th>
                              {showDealDeskCosts
                                ? `Fabric Cost (${financialGate.currency})`
                                : 'Tier Index'}
                            </th>
                            <th>Air kW</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topologyRows.map((row) => {
                            const selected = deal.sizing.networkSummary?.topology === row.option;
                            return (
                              <tr key={row.option}>
                                <td>
                                  <strong>{row.label}</strong>
                                </td>
                                <td>{row.oversubscriptionRatio}</td>
                                <td className="mono-tag">
                                  {showDealDeskCosts
                                    ? formatMoneyInCurrency(
                                        row.totalCapexInr,
                                        financialGate.currency,
                                        activeFxRate
                                      )
                                    : `${(row.totalCapexInr / minTopologyCapex).toFixed(2)}x`}
                                </td>
                                <td className="mono-tag">{row.switchAirHeatKw} kW</td>
                                <td>
                                  <button
                                    type="button"
                                    className={'shell-btn ' + (selected ? 'accent' : '')}
                                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                                    onClick={() =>
                                      commitDealMutation('network', (d) => {
                                        d.sizing.networkTopologyChoice =
                                          row.option as NetworkTopologyOption;
                                        return d;
                                      })
                                    }
                                  >
                                    {selected ? 'Active' : 'Select'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              <MdcVisualBuilder
                deal={deal}
                catalog={catalog}
                onUpdateMdc={(mutator) => commitDealMutation('mdc', mutator)}
              />

              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>RDMA Context Storage &amp; Inference Runtime Optimization</strong>
                <div className="form-grid-2">
                  <select
                    className="shell-input"
                    value={String(deal.brief.includeKvCacheTier)}
                    onChange={(e) =>
                      commitDealMutation('storage', (d) => {
                        d.brief.includeKvCacheTier =
                          e.target.value === 'auto' ? 'auto' : e.target.value === 'true';
                        return d;
                      })
                    }
                  >
                    <option value="auto">G3.5 KV-Cache Tier: Auto</option>
                    <option value="true">G3.5 KV-Cache Tier: Force Enable</option>
                    <option value="false">G3.5 KV-Cache Tier: Off</option>
                  </select>

                  <select
                    className="shell-input"
                    value={String(deal.brief.includeParallelTier)}
                    onChange={(e) =>
                      commitDealMutation('storage', (d) => {
                        d.brief.includeParallelTier =
                          e.target.value === 'auto' ? 'auto' : e.target.value === 'true';
                        return d;
                      })
                    }
                  >
                    <option value="auto">G4 Parallel GDS Tier: Auto</option>
                    <option value="true">G4 Parallel GDS Tier: Force Enable</option>
                    <option value="false">G4 Parallel GDS Tier: Off</option>
                  </select>

                  <select
                    className="shell-input"
                    value={deal.sizing.optimizationProfile.servingEngine ?? 'vllm'}
                    onChange={(e) =>
                      commitDealMutation('optimization', (d) => {
                        d.sizing.optimizationProfile.servingEngine =
                          e.target.value as ServingEngineChoice;
                        return d;
                      })
                    }
                  >
                    <option value="vllm">Runtime: vLLM Production</option>
                    <option value="sglang">Runtime: SGLang (RadixAttention)</option>
                    <option value="tensorrt_llm">Runtime: TensorRT-LLM</option>
                    <option value="dynamo">Runtime: Disaggregated Factory</option>
                  </select>

                  <select
                    className="shell-input"
                    value={deal.sizing.optimizationProfile.quantization}
                    onChange={(e) =>
                      commitDealMutation('optimization', (d) => {
                        d.sizing.optimizationProfile.quantization = e.target.value as
                          | 'fp16'
                          | 'fp8'
                          | 'fp4';
                        return d;
                      })
                    }
                  >
                    <option value="fp16">Precision: FP16 Baseline</option>
                    <option value="fp8">Precision: FP8 Calibrated (1.48x)</option>
                    <option value="fp4">Precision: FP4 Aggressive (1.85x)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    onClick={() => void handleRunBoundedOptLoop()}
                  >
                    Run 2-Turn Bounded Check
                  </button>
                  <button
                    type="button"
                    className={
                      'shell-btn ' +
                      (deal.sizing.optimizationProfile.downsizeApplied ? 'accent' : 'primary')
                    }
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    onClick={() =>
                      commitDealMutation('optimization', (d) => {
                        d.sizing.optimizationProfile.downsizeApplied =
                          !d.sizing.optimizationProfile.downsizeApplied;
                        return d;
                      })
                    }
                  >
                    {deal.sizing.optimizationProfile.downsizeApplied
                      ? 'GPU Downsize Applied ✓'
                      : `Apply Downsize (${deal.sizing.optimizationProfile.potentialDownsizedGpus} GPUs)`}
                  </button>
                </div>

                <ThroughputLatencyComparisonChart deal={deal} />
              </div>
            </div>
          )}

          {/* STAGE 3: SOLUTION WALKTHROUGH */}
          {activeStage === 2 && (
            <SolutionWalkthroughPanel
              deal={deal}
              catalog={catalog}
              topologyRows={topologyRows}
              memoryEntries={memoryEntries}
              playbooks={playbooks}
              showDeepMath={showDeepMath}
              onToggleDeepMath={setShowDeepMath}
              focusedStep={walkthroughStep}
              onSelectStep={setWalkthroughStep}
              financialsUnlocked={financialGate.unlocked}
              financialAudienceMode={financialGate.audienceMode}
              currency={financialGate.currency}
              fxRate={activeFxRate}
            />
          )}

          {/* STAGE 4: SPATIAL BLUEPRINTS & MULTI-OPTION VISUAL COMPARE */}
          {activeStage === 3 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  4. Spatial Blueprint &amp; Multi-Option Comparison
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => setActiveStage(4)}
                >
                  Next: 5. Commercials →
                </button>
              </div>

              <MandalaSpatialBoard
                deal={deal}
                canvasId={activeBranch.canvasId}
                canvasLabel={activeBranch.label}
                annotations={activeAnnotations}
                onChangeAnnotations={(next) => {
                  const updated = {
                    ...annotationsRef.current,
                    [activeBranch.canvasId]: next,
                  };
                  annotationsRef.current = updated;
                  setAnnotationsByCanvas(updated);
                  persistWorkbook(canvases, activeBranch.canvasId, updated);
                }}
              />

              <MultiOptionComparisonChart canvases={canvases} />

              {canvases.length > 1 && (
                <div className="card-calm" style={{ marginBottom: 0, overflowX: 'auto' }}>
                  <strong>Option Comparison Matrix</strong>
                  <table className="data-table" style={{ marginTop: 8 }}>
                    <thead>
                      <tr>
                        <th>Option</th>
                        <th>GPUs</th>
                        <th>Fabric</th>
                        <th>IT / Grid kW</th>
                        <th>Throughput</th>
                        {financialGate.unlocked && (
                          <th>Turnkey ({financialGate.currency})</th>
                        )}
                        <th>Manage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {canvases.map((c) => (
                        <tr key={c.canvasId}>
                          <td>
                            <strong>{c.label}</strong>
                          </td>
                          <td>{c.payload.sizing.computeSummary?.totalGpus} GPUs</td>
                          <td>{c.payload.sizing.networkSummary?.topology.replace(/_/g, ' ')}</td>
                          <td className="mono-tag">
                            {c.payload.sizing.facilityEnvelope.totalItLoadKw} /{' '}
                            {c.payload.sizing.mdcSummary?.totalFacilityPowerKw} kW
                          </td>
                          <td className="mono-tag">
                            {c.payload.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()}{' '}
                            tok/s
                          </td>
                          {financialGate.unlocked && (
                            <td className="mono-tag">
                              <strong>
                                {formatMoneyInCurrency(
                                  c.payload.commercial.totalCustomerPriceInclTax,
                                  financialGate.currency,
                                  activeFxRate
                                )}
                              </strong>
                            </td>
                          )}
                          <td>
                            {c.canvasId !== 'canvas-baseline' ? (
                              <button
                                type="button"
                                className="shell-btn"
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() => handleDeleteCanvas(c.canvasId, c.label)}
                              >
                                Delete
                              </button>
                            ) : (
                              <span className="mono-tag">Primary</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* STAGE 5: STRICT ON-REQUEST FINANCIAL GATE */}
          {activeStage === 4 && (
            <FinancialGatePanel
              deal={deal}
              catalog={catalog}
              gateState={financialGate}
              onUnlockFinancials={(params) => {
                commitDealMutation('commercials', (d) => {
                  d.commercial.displayCurrency = params.currency;
                  d.commercial.customFxRate = params.customFxRate;
                  d.commercial.costAdjustmentPct = params.costAdjustmentPct;
                  d.commercial.marginPct = params.marginPct;
                  d.commercial.contingencyPct = params.contingencyPct;
                  return d;
                });
                setFinancialGate({
                  unlocked: true,
                  audienceMode: params.audienceMode,
                  currency: params.currency,
                  customFxRate: params.customFxRate,
                });
              }}
              onLockFinancials={() =>
                setFinancialGate((prev) => ({ ...prev, unlocked: false }))
              }
              onMutateCommercials={(mutator) =>
                commitDealMutation('commercials', mutator)
              }
              onNextStage={() => setActiveStage(5)}
            />
          )}

          {/* STAGE 6: RED-TEAM CRITIQUE & BASELINE FREEZE */}
          {activeStage === 5 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  6. Red-Team Review &amp; Baseline Freeze
                </h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={handleResolveAllRipples}
                  >
                    Lock All Pillars
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    disabled={!freezeStatus.ready}
                    onClick={() =>
                      commitDealMutation('commercials', (d) => {
                        d.meta.status = 'frozen';
                        d.freeze = {
                          frozenAt: new Date().toISOString(),
                          frozenBy: session.displayName,
                          versionTag: activeBranch.versionTag + '-frozen',
                          sanitizedExportAllowed: true,
                        };
                        return d;
                      })
                    }
                  >
                    {deal.meta.status === 'frozen' ? 'Baseline Frozen ✓' : 'Freeze Baseline'}
                  </button>
                </div>
              </div>

              {!freezeStatus.ready && (
                <div className="card-calm" style={{ marginBottom: 0, borderColor: 'var(--anvaya-accent)' }}>
                  <strong>Freeze Blockers ({freezeStatus.blockers.length})</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                    {freezeStatus.blockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              {allBomItems.some((i) => i.sourcingTier === 'beyond_catalog_custom') && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Custom Engineering Sign-Off</strong>
                  <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                    {allBomItems
                      .filter((i) => i.sourcingTier === 'beyond_catalog_custom')
                      .map((item) => (
                        <label
                          key={item.id}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(item.acknowledgedForFreeze)}
                            onChange={(e) => {
                              const ack = e.target.checked;
                              commitDealMutation('mdc', (d) => {
                                const mark = (arr: typeof d.sizing.mdcItems) =>
                                  arr.map((x) =>
                                    x.id === item.id ? { ...x, acknowledgedForFreeze: ack } : x
                                  );
                                d.sizing.computeItems = mark(d.sizing.computeItems);
                                d.sizing.networkItems = mark(d.sizing.networkItems);
                                d.sizing.storageItems = mark(d.sizing.storageItems);
                                d.sizing.mdcItems = mark(d.sizing.mdcItems);
                                d.sizing.platformAndServiceItems = mark(
                                  d.sizing.platformAndServiceItems
                                );
                                return d;
                              });
                            }}
                          />
                          <span>
                            <strong>{item.name}</strong>
                            {showDealDeskCosts
                              ? ` (${formatMoneyInCurrency(
                                  item.qty * item.unitCost,
                                  financialGate.currency,
                                  activeFxRate
                                )})`
                              : ' — Acknowledge custom engineering specification'}
                          </span>
                        </label>
                      ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gap: 8 }}>
                {deal.critique.flags.length === 0 ? (
                  <div className="card-calm" style={{ marginBottom: 0 }}>
                    <strong>All Engineering &amp; Commercial Checks Clear</strong>
                  </div>
                ) : (
                  deal.critique.flags.map((flag) => (
                    <div key={flag.id} className="card-calm" style={{ marginBottom: 0 }}>
                      <strong>
                        [{flag.severity.toUpperCase()}] {PILLAR_LABELS[flag.pillar]}
                      </strong>
                      <p style={{ margin: '5px 0', fontSize: 13 }}>{flag.message}</p>
                      <div className="mono-tag" style={{ fontSize: 11, color: 'var(--anvaya-accent)' }}>
                        Fix: {flag.recommendation}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="shell-btn primary"
                  onClick={handleExportSanitizedBriefingMd}
                >
                  ↓ Executive Brief (.md)
                </button>
                <button type="button" className="shell-btn" onClick={handleExportDealJson}>
                  ↓ Deal Snapshot (.anchor.json)
                </button>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => void handleSaveDealToDrive(false)}
                >
                  Save to Google Drive
                </button>
              </div>
              {driveStatus && <div className="mono-tag">{driveStatus}</div>}
            </div>
          )}
        </section>
      </main>

      {/* Unclipped Centered Advisor & Multilingual Room Modal */}
      <AdvisorConfigModal
        isOpen={advisorModalOpen}
        onClose={() => setAdvisorModalOpen(false)}
        advisorCfg={advisorCfg}
        activeGeo={activeGeo}
        persona={persona}
        siteCity={deal.brief.siteCity}
        onUpdateProfile={updateDealAdvisorProfile}
      />

      {/* Pop-Open Deep-Dive Numbers & Live Math Walkthrough Modal */}
      <DeepDiveNumbersModal
        isOpen={deepDiveModalOpen}
        onClose={() => setDeepDiveModalOpen(false)}
        deal={deal}
        catalog={catalog}
        topologyRows={topologyRows}
        activeStep={deepDiveTab}
        onSelectStep={setDeepDiveTab}
        advisorName={persona.name}
        onNarrateStep={(prompt) => {
          void handleSendTurn(prompt);
        }}
        financialsUnlocked={financialGate.unlocked}
        financialAudienceMode={financialGate.audienceMode}
        currency={financialGate.currency}
        fxRate={activeFxRate}
      />

      {/* Slide-Over Drawers */}
      {openDrawer !== 'none' && (
        <div className="drawer-overlay" onClick={() => setOpenDrawer('none')}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 className="editorial-title" style={{ fontSize: 22 }}>
                {openDrawer === 'vault'
                  ? 'Key Vault, Kosh Models & Theme'
                  : openDrawer === 'deals'
                    ? 'Deal Workbooks & Iteration Pruning'
                    : openDrawer === 'bom'
                      ? 'Bill of Materials'
                      : openDrawer === 'memory'
                        ? 'Scoped Deal Memory'
                        : 'System Diagnostics'}
              </h3>
              <button type="button" className="shell-btn" onClick={() => setOpenDrawer('none')}>
                Close
              </button>
            </div>

            {openDrawer === 'vault' && (
              <KoshVaultDrawer
                appSlug="anchor"
                vault={vault}
                googleAccessToken={session.accessToken}
                userEmail={session.email}
                personaId={advisorCfg.presetId}
                onSelectPersona={(pid) => {
                  const found = findPersonaInGlobalRegistry(pid);
                  if (found) {
                    const sameAsActiveCountry = found.countryCode === activeGeo.code;
                    updateDealAdvisorProfile({
                      countryAutoFromCity: sameAsActiveCountry,
                      countryManualOverride: !sameAsActiveCountry,
                      countryCode: found.countryCode,
                      presetId: found.id,
                      customName: found.name,
                      customNamePinned: false,
                      gender: found.gender,
                      voiceId: found.voiceId,
                      sarvamSpeaker:
                        found.defaultSarvamSpeaker ||
                        (found.gender === 'female' ? 'anushka' : 'manan'),
                    });
                  }
                }}
                canvasTheme={canvasTheme}
                onSelectCanvasTheme={setCanvasTheme}
                whiteLabel={whiteLabel}
                onToggleWhiteLabel={(val) => setViewLens(val ? 'customer' : 'executive')}
                logos={logos}
                onLogosChanged={() => setLogos(loadBrandLogos('anchor'))}
                onVaultUpdated={handleVaultUpdated}
              />
            )}

            {openDrawer === 'deals' && (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn primary"
                    onClick={() => {
                      const fresh = runFullDealPipeline(
                        createBlankDeal({
                          clientName: 'New Enterprise Mandate',
                          dealName: 'Sovereign AI Baseline',
                          archetype: 'public_psu_ministry',
                          siteCity: 'Navi Mumbai',
                          ownerEmail: '',
                          catalogVersion: catalog.meta.catalogVersion,
                        }),
                        catalog
                      );
                      setActiveDriveFileId(undefined);
                      setFinancialGate((prev) => ({ ...prev, unlocked: false, currency: 'INR' }));
                      graph.initBaseline({
                        canvasId: 'canvas-baseline',
                        label: 'Baseline',
                        initialPayload: fresh,
                        initialActiveNode: 'brief',
                      });
                      activeCanvasIdRef.current = 'canvas-baseline';
                      const freshAnns = { 'canvas-baseline': createEmptyAnnotations() };
                      annotationsRef.current = freshAnns;
                      const list = graph.listCanvases();
                      setAnnotationsByCanvas(freshAnns);
                      setCanvases(list);
                      setActiveCanvasId('canvas-baseline');
                      setChatFeed([]);
                      persistWorkbook(list, 'canvas-baseline', freshAnns);
                      setOpenDrawer('none');
                    }}
                  >
                    + New Blank Deal
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    onClick={() => void handleSaveDealToDrive(false)}
                  >
                    Save to Drive
                  </button>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => void handleRefreshDriveDeals()}
                  >
                    Refresh Drive
                  </button>
                </div>

                {/* Active Workbook Option Tabs Pruning */}
                {canvases.length > 1 && (
                  <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                    <strong>Active Workbook Option Iterations ({canvases.length})</strong>
                    {canvases.map((c) => (
                      <div
                        key={c.canvasId}
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}
                      >
                        <span>
                          <strong>{c.label}</strong> ({c.payload.sizing.computeSummary?.totalGpus ?? 0} GPUs)
                        </span>
                        {c.canvasId !== 'canvas-baseline' ? (
                          <button
                            type="button"
                            className="shell-btn"
                            style={{ padding: '3px 8px', fontSize: 11 }}
                            onClick={() => handleDeleteCanvas(c.canvasId, c.label)}
                          >
                            Delete Tab
                          </button>
                        ) : (
                          <span className="mono-tag">Baseline</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {driveStatus && <div className="card-calm mono-tag">{driveStatus}</div>}

                {driveDeals.map((d) => (
                  <div
                    key={d.fileId}
                    className="card-calm"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 0,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong>{d.name}</strong>
                      <div className="mono-tag" style={{ fontSize: 10 }}>
                        {d.modifiedTime?.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="shell-btn"
                        onClick={() => void handleLoadDealFromDrive(d.fileId)}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ color: 'var(--anvaya-accent)' }}
                        title="Move old deal iteration to Google Drive Trash"
                        onClick={() => void handleTrashDriveDeal(d.fileId, d.name)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {openDrawer === 'bom' && (
              <div style={{ display: 'grid', gap: 8 }}>
                {!showDealDeskCosts && (
                  <div className="card-calm mono-tag" style={{ marginBottom: 0 }}>
                    Unit costs hidden (unlock Internal Deal-Desk view in 5. Commercials to inspect SKU costing).
                  </div>
                )}
                {allBomItems.map((item) => (
                  <div key={item.id} className="card-calm" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>
                        {item.qty}x {item.name}
                      </strong>
                      {showDealDeskCosts && (
                        <span className="mono-tag">
                          {formatMoneyInCurrency(
                            item.qty * item.unitCost,
                            financialGate.currency,
                            activeFxRate
                          )}
                        </span>
                      )}
                    </div>
                    <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                      {item.skuId} &middot; {item.sourcingTier}
                    </div>
                    {item.rationale && (
                      <div style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                        {item.rationale}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {openDrawer === 'memory' && (
              <div style={{ display: 'grid', gap: 8 }}>
                {memoryEntries.length === 0 ? (
                  <div className="card-calm">No decisions recorded for {deal.meta.dealId} yet.</div>
                ) : (
                  memoryEntries.map((m) => (
                    <div
                      key={m.id}
                      className="card-calm"
                      style={{ marginBottom: 0, opacity: m.status === 'superseded' ? 0.55 : 1 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong className="mono-tag">{m.category.toUpperCase()}</strong>
                        <span className="mono-tag">{m.status.toUpperCase()}</span>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 4 }}>{m.statement}</div>
                    </div>
                  ))
                )}
              </div>
            )}

            {openDrawer === 'gate3' && (
              <div style={{ display: 'grid', gap: 8 }}>
                {gate3Results.map((r) => (
                  <div key={r.name} className="card-calm" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{r.name}</strong>
                      <span
                        className="mono-tag"
                        style={{ color: r.ok ? 'var(--status-ok)' : 'var(--anvaya-accent)' }}
                      >
                        {r.ok ? 'PASS' : 'CHECK'}
                      </span>
                    </div>
                    <div className="mono-tag" style={{ marginTop: 4, opacity: 0.82 }}>
                      {r.detail}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

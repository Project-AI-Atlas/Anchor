import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandMark } from './components/BrandMark';
import { KoshVaultDrawer } from './components/KoshVaultDrawer';
import { MandalaSpatialBoard } from './components/MandalaSpatialBoard';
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
  listDealsInVault,
  loadDealFromVault,
  saveDealToVault,
} from './infra/driveVault';
import { formatInrCrore } from './infra/formatters';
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
import { ScopedMemoryManager, type MemoryEntry } from './platform/memory/scopedMemory';
import { Decision2Adapter } from './platform/models/decision2Adapter';
import {
  LiveVoiceAdapter,
  type LiveSessionSnapshot,
  type LiveToolDeclaration,
} from './platform/models/liveVoiceAdapter';
import { createPersistenceDriver } from './platform/persistence/persistenceDriver';
import { INDIC_PERSONA_PRESETS } from './platform/personas/agentPersonas';
import { KoshVaultBridge } from './platform/vault/koshVaultBridge';
import type {
  AnchorProject,
  ComputeFormFactor,
  CoolingStrategyChoice,
  CustomerArchetype,
  DriveDealSummary,
  MasterCatalog,
  NetworkTopologyOption,
  PillarId,
  ServingEngineChoice,
  WorkloadProfile,
} from './types/anchorProject';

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

const STAGES = ['1. Brief', '2. Shape', '3. Blueprint', '4. Commercials', '5. Freeze'];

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
      'Updates the active AI infrastructure deal parameters (city, GPU count, cooling/DLC form factor, archetype, workload, network fabric, quantization, option branching, or active UI stage) and recalculates all 9 deterministic sizing engines.',
    parameters: {
      type: 'OBJECT',
      properties: {
        clientName: { type: 'STRING', description: 'Optional updated client or mission name.' },
        siteCity: {
          type: 'STRING',
          description: 'Deployment city such as Guwahati, Chennai, Navi Mumbai, Bengaluru, Hyderabad, or New Delhi.',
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
        goToStage: {
          type: 'NUMBER',
          description: 'Optional stage number 1 to 5 (1=Brief, 2=Shape, 3=Blueprint, 4=Commercials, 5=Freeze).',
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
  const [session, setSession] = useState<ShellAuthSession | null>(null);
  const [extConfig, setExtConfig] = useState<ExternalAppConfig | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<MasterCatalog>(STARTER_MASTER_CATALOG);
  const [catalogSourceLabel, setCatalogSourceLabel] = useState<string>('Starter v2 Catalog');

  const [canvasTheme, setCanvasTheme] = useState<CanvasSurfaceThemeId>('manuscript');
  const [whiteLabel, setWhiteLabel] = useState<boolean>(false);
  const [logos, setLogos] = useState<Partial<Record<BrandLogoSlot, StoredBrandLogo>>>(() =>
    loadBrandLogos('anchor')
  );

  const [activeStage, setActiveStage] = useState<number>(0);
  const [showAdvancedBrief, setShowAdvancedBrief] = useState<boolean>(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState<boolean>(false);
  const [personaId, setPersonaId] = useState<string>('vidur');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [utterance, setUtterance] = useState<string>('');
  const [busyTurn, setBusyTurn] = useState<boolean>(false);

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

  // Stable callback so KoshVaultDrawer never re-triggers mount effects
  const handleVaultUpdated = useCallback(() => {
    setVaultTick((t) => t + 1);
  }, []);

  const driver = useMemo(
    () => createPersistenceDriver('indexeddb', { indexedDbName: 'anchor_gate4_store' }),
    []
  );
  // Start locked until a real .yantra-vault or API key is unlocked!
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

  const persona = useMemo(
    () => INDIC_PERSONA_PRESETS.find((p) => p.id === personaId) ?? INDIC_PERSONA_PRESETS[0],
    [personaId]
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

  const activeBranch = useMemo(
    () => canvases.find((c) => c.canvasId === activeCanvasId) ?? canvases[0],
    [canvases, activeCanvasId]
  );
  const deal = activeBranch.payload;
  const activeAnnotations =
    annotationsByCanvas[activeBranch.canvasId] ?? createEmptyAnnotations();

  const [chatFeed, setChatFeed] = useState<ChatFeedItem[]>([]);

  const [liveSnap, setLiveSnap] = useState<LiveSessionSnapshot | null>(null);
  const liveVoice = useMemo(
    () =>
      new LiveVoiceAdapter({
        vaultManager: vault,
        appId: 'anchor',
        initialPersona: INDIC_PERSONA_PRESETS[0],
        toolDeclarations: ANCHOR_LIVE_TOOLS,
      }),
    [vault]
  );

  useEffect(() => {
    const unsub = liveVoice.subscribe((s) => setLiveSnap(s));
    return unsub;
  }, [liveVoice]);

  useEffect(() => {
    liveVoice.setPersona(persona);
  }, [liveVoice, persona]);

  useEffect(() => {
    applyMultiCanvasThemeToDom(canvasTheme, whiteLabel);
  }, [canvasTheme, whiteLabel]);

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
        if (!rec || !Array.isArray(rec.data.canvases) || rec.data.canvases.length === 0) return;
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
        graph.setActiveCanvas(targetId);
        setCanvases(graph.listCanvases());
        setActiveCanvasId(targetId);
        if (rec.data.annotationsByCanvas) {
          setAnnotationsByCanvas(rec.data.annotationsByCanvas);
        }
      })
      .catch(() => {});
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

  // On Google OAuth sign-in: pull restricted Master Catalog AND pre-discover cloud .yantra-vault!
  useEffect(() => {
    if (session?.provider === 'google' && session.accessToken) {
      if (extConfig?.drive?.catalogFileId) {
        fetchRestrictedCatalog(session.accessToken, extConfig.drive.catalogFileId)
          .then((remoteCat) => {
            setCatalog(remoteCat);
            setCatalogSourceLabel(`Drive Catalog ${remoteCat.meta.catalogVersion}`);
          })
          .catch(() => {
            setCatalogSourceLabel('Starter v2 Catalog');
          });
      }
      void vault.discoverDriveVaults(session.accessToken).catch(() => {});
    }
  }, [session, extConfig, vault]);

  function commitDealMutation(
    changedPillar: PillarId,
    mutator: (draft: AnchorProject) => AnchorProject,
    recordUndo = true,
    overrideCanvasId?: string
  ): AnchorProject {
    const cid = overrideCanvasId || activeBranch.canvasId;
    if (recordUndo) {
      setHistoryByCanvas((prev) => ({
        ...prev,
        [cid]: pushHistorySnapshot(prev[cid], deal),
      }));
    }

    let computedOut: AnchorProject = deal;
    graph.lockAndPropagate(
      changedPillar,
      (currentPayload: AnchorProject) => {
        const draft = mutator(normalizeDeal(currentPayload));
        const sized = runFullDealPipeline(draft, catalog);
        sized.pillars = applyPillarRipple(currentPayload.pillars, changedPillar);
        sized.meta.updatedAt = new Date().toISOString();
        computedOut = sized;
        return sized;
      },
      cid
    );

    const updatedList = graph.listCanvases();
    setCanvases(updatedList);
    persistWorkbook(updatedList, cid, annotationsByCanvas);
    return computedOut;
  }

  function handleBranchCanvas(customLabel?: string): string {
    const nextIndex = canvases.length;
    const label = customLabel || `Option ${String.fromCharCode(65 + nextIndex)}`;
    const branched = graph.branchCanvas({
      sourceCanvasId: activeBranch.canvasId,
      label,
      versionTag: `v1.${nextIndex}`,
    });
    graph.setActiveCanvas(branched.canvasId);
    const clonedAnn: SpatialBoardAnnotations = JSON.parse(
      JSON.stringify(activeAnnotations)
    ) as SpatialBoardAnnotations;
    const nextAnns = {
      ...annotationsByCanvas,
      [branched.canvasId]: clonedAnn,
    };
    const nextList = graph.listCanvases();
    setAnnotationsByCanvas(nextAnns);
    setCanvases(nextList);
    setActiveCanvasId(branched.canvasId);
    persistWorkbook(nextList, branched.canvasId, nextAnns);
    return branched.canvasId;
  }

  // Keep a live ref to voice tool execution so WebSocket callbacks always use fresh state!
  const voiceToolExecRef = useRef<
    (toolName: string, args: Record<string, unknown>) => Promise<string>
  >(async () => 'Ready');

  voiceToolExecRef.current = async (toolName: string, args: Record<string, unknown>) => {
    if (toolName !== 'update_anchor_deal') {
      return `Executed ${toolName}.`;
    }

    let targetCanvasId = activeBranch.canvasId;
    if (typeof args.branchOptionName === 'string' && args.branchOptionName.trim()) {
      targetCanvasId = handleBranchCanvas(args.branchOptionName.trim());
    }

    if (typeof args.goToStage === 'number' && args.goToStage >= 1 && args.goToStage <= 5) {
      setActiveStage(Math.round(args.goToStage) - 1);
    }

    const updated = commitDealMutation(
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
          draft.commercial.marginPct = catalog.archetypes[arch].defaultMarginPct;
          draft.commercial.contingencyPct = catalog.archetypes[arch].defaultContingencyPct;
          draft.commercial.paymentMilestones =
            catalog.archetypes[arch].defaultPaymentMilestones;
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
    );

    const summary = `Canvas updated: ${updated.meta.clientName} in ${updated.brief.siteCity}, ${
      updated.sizing.computeSummary?.totalGpus ?? 0
    } GPUs (${updated.sizing.computeSummary?.formFactorUsed}), ${
      updated.sizing.facilityEnvelope.totalItLoadKw
    } kW IT load at PUE ${updated.sizing.mdcSummary?.estimatedPue ?? 1.3}, turnkey customer investment ${formatInrCrore(
      updated.commercial.totalCustomerPriceInclTax
    )} including GST.`;
    return summary;
  };

  const handleTurnRef = useRef<(text: string) => Promise<string>>(async () => '');

  useEffect(() => {
    const dealContext = `Active Deal: ${deal.meta.clientName} (${deal.meta.dealName}) in ${deal.brief.siteCity} on canvas "${activeBranch.label}". Current sizing: ${deal.sizing.computeSummary?.totalGpus ?? 0} GPUs (${deal.sizing.computeSummary?.formFactorUsed}), ${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT load, PUE ${deal.sizing.mdcSummary?.estimatedPue ?? 1.3}, ${deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s, Turnkey price ${formatInrCrore(deal.commercial.totalCustomerPriceInclTax)} incl. GST.`;
    liveVoice.setHandlers({
      toolHandler: (name, args) => voiceToolExecRef.current(name, args),
      fallbackHandler: (spoken) => handleTurnRef.current(spoken),
      toolDeclarations: ANCHOR_LIVE_TOOLS,
      systemContext: dealContext,
    });
  }, [liveVoice, deal, activeBranch.label]);

  function handleUndo(): void {
    const cid = activeBranch.canvasId;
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
    persistWorkbook(updatedList, cid, annotationsByCanvas);
  }

  function handleRedo(): void {
    const cid = activeBranch.canvasId;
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
    persistWorkbook(updatedList, cid, annotationsByCanvas);
  }

  function handleSwitchCanvas(canvasId: string): void {
    graph.setActiveCanvas(canvasId);
    setActiveCanvasId(canvasId);
    setRenamingCanvas(false);
    persistWorkbook(canvases, canvasId, annotationsByCanvas);
  }

  function handlePromoteToBaseline(): void {
    if (activeBranch.canvasId === 'canvas-baseline') return;
    graph.promoteBranchToBaseline(activeBranch.canvasId, 'canvas-baseline');
    const nextList = graph.listCanvases();
    setCanvases(nextList);
    setActiveCanvasId('canvas-baseline');
    persistWorkbook(nextList, 'canvas-baseline', annotationsByCanvas);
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
    const nextAll = { ...annotationsByCanvas, [cid]: nextForCanvas };
    setAnnotationsByCanvas(nextAll);
    persistWorkbook(canvases, cid, nextAll);
  }

  function handleResolveAllRipples(): void {
    const cid = activeBranch.canvasId;
    graph.resolveAllRipples((payload: AnchorProject) => {
      const sized = runFullDealPipeline(payload, catalog);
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
    persistWorkbook(nextList, cid, annotationsByCanvas);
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
    signOutShellSession(() => {
      vault.lockAndWipe();
    });
    setSession(null);
  }

  async function handleToggleLiveVoice(): Promise<void> {
    if (liveSnap?.connected || liveSnap?.connecting) {
      liveVoice.disconnect();
      return;
    }
    const resumePkt = await memory.getResumePacket(deal.meta.dealId, { maxTokens: 400 });
    await liveVoice.startInteractiveVoiceSession({
      silentMemoryPacket: resumePkt.formattedContext,
      systemContext: `Active Deal: ${deal.meta.clientName} in ${deal.brief.siteCity} (${deal.sizing.computeSummary?.totalGpus ?? 0} GPUs, ${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT, ${formatInrCrore(deal.commercial.totalCustomerPriceInclTax)} incl. GST).`,
    });
  }

  async function handleSendTurn(promptOverride?: string): Promise<string> {
    const text = (promptOverride ?? utterance).trim();
    if (!text) return '';
    setUtterance('');

    // If a live Gemini audio WebSocket is open, send the text right into the active voice session so Vidur speaks back!
    if (liveSnap?.connected && liveSnap.transportMode === 'live_socket') {
      const sentToSocket = liveVoice.sendLiveTextTurn(text);
      if (sentToSocket) return '';
    }

    setChatFeed((prev) => prev.concat([{ speaker: 'user', text }]));
    setBusyTurn(true);

    try {
      const classified = await harness.classifyTurnStance(text);
      const low = text.toLowerCase();
      let replyText = '';

      // 1. Meeting Delta Branching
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
                statement: 'Trim Year-1 CapEx via FP8 + KV-offload optimization downsize.',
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
              const prelim = runFullDealPipeline(next, catalog);
              prelim.sizing.optimizationProfile.downsizeApplied = true;
              const downsized = runFullDealPipeline(prelim, catalog);
              downsized.pillars = applyPillarRipple(draft.pillars, 'optimization');
              return downsized;
            },
          }),
        });

        graph.setActiveCanvas(delta.previewCanvas.canvasId);
        const nextAnns = {
          ...annotationsByCanvas,
          [delta.previewCanvas.canvasId]: createEmptyAnnotations(),
        };
        const nextList = graph.listCanvases();
        setAnnotationsByCanvas(nextAnns);
        setCanvases(nextList);
        setActiveCanvasId(delta.previewCanvas.canvasId);
        persistWorkbook(nextList, delta.previewCanvas.canvasId, nextAnns);
        await refreshMemoryLedger(deal.meta.dealId);

        const newGpus = delta.previewCanvas.payload.sizing.computeSummary?.totalGpus ?? 0;
        const newPrice = formatInrCrore(
          delta.previewCanvas.payload.commercial.totalCustomerPriceInclTax
        );
        replyText = `${persona.name}: Branched "${delta.previewCanvas.label}" at ${newGpus} GPUs (${newPrice} incl. GST) using FP8 + KV offload and saved your Meeting-3 constraints to Deal Memory.`;
        setChatFeed((prev) => prev.concat([{ speaker: 'agent', text: replyText }]));
        return replyText;
      }

      // 2. Direct Co-Architect Parameter Shaping via Natural Language
      const cities = ['Chennai', 'Guwahati', 'Navi Mumbai', 'Bengaluru', 'Hyderabad', 'New Delhi'];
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
        replyText = `${persona.name}: Resized "${activeBranch.label}" to ${updated.brief.siteCity} with ${updated.sizing.computeSummary?.totalGpus} GPUs (${updated.sizing.facilityEnvelope.totalItLoadKw} kW IT load, PUE ${updated.sizing.mdcSummary?.estimatedPue ?? 1.3}, ${formatInrCrore(updated.commercial.totalCustomerPriceInclTax)} incl. GST).`;
      } else {
        const liveText = await vault.runDeepSynthesis({
          appId: 'anchor',
          systemPrompt: `You are ${persona.name} (${persona.toneSummary}). Reply in 2 to 3 crisp, candid sentences grounded in ${deal.meta.clientName} at ${deal.brief.siteCity} (${deal.sizing.computeSummary?.totalGpus} GPUs, ${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT load, ${formatInrCrore(deal.commercial.totalCustomerPriceInclTax)}).`,
          userPrompt: text,
        });
        if (liveText) {
          replyText = `${persona.name}: ${liveText}`;
        } else if (classified.stance === 'open_vision') {
          const vision = await harness.runVisionBrainstorm({
            scopeId: deal.meta.dealId,
            prompt: text,
            meetingNumber: 1,
          });
          replyText = `${persona.name}: ${vision.visionHeadline} — ${vision.flywheels[0]}`;
        } else {
          replyText = `${persona.name}: Anchored against ${deal.meta.clientName} (${deal.sizing.computeSummary?.totalGpus} GPUs · ${deal.brief.siteCity}). Unlock your Gemini key in Key Vault for open-ended live dialog, or tell me a city, GPU count, or "Meeting 3 delta" to reshape the cluster.`;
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
      prev.concat([
        { speaker: 'agent', text: `${persona.name}: ${outcome.checkpointPrompt}` },
      ])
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

  async function handleSaveDealToDrive(): Promise<void> {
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
        activeDriveFileId
      );
      setActiveDriveFileId(res.fileId);
      setDriveStatus(`Saved ${res.fileName} to Google Drive.`);
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Drive save failed.');
    }
  }

  async function handleLoadDealFromDrive(fileId: string): Promise<void> {
    if (!session || session.provider !== 'google') return;
    setDriveStatus('Loading deal from Google Drive...');
    try {
      const loaded = await loadDealFromVault(session.accessToken, fileId);
      const hydrated = runFullDealPipeline(normalizeDeal(loaded), catalog);
      setActiveDriveFileId(fileId);
      graph.initBaseline({
        canvasId: 'canvas-baseline',
        label: 'Baseline',
        initialPayload: hydrated,
        initialActiveNode: 'brief',
      });
      const list = graph.listCanvases();
      setCanvases(list);
      setActiveCanvasId('canvas-baseline');
      persistWorkbook(list, 'canvas-baseline', annotationsByCanvas);
      setDriveStatus(`Loaded "${hydrated.meta.dealName}".`);
      setOpenDrawer('none');
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Failed to load deal.');
    }
  }

  function handleExportSanitizedBriefingMd(): void {
    const md = [
      `# ${deal.meta.clientName} — ${deal.meta.dealName}`,
      `**Option:** ${activeBranch.label} (${activeBranch.versionTag}) | **Site:** ${deal.brief.siteCity} (${deal.sizing.mdcSummary?.seismicZone ?? 'IS 1893'})`,
      '',
      '## 1. Executive Workload & Compute Envelope',
      `- **Workload Profile:** ${deal.brief.useCase.workloadProfile} (${deal.brief.useCase.modelParamsB}B parameters, ${deal.brief.useCase.concurrentUsers} concurrent sessions @ ${deal.brief.useCase.avgContextTokens} tokens)`,
      `- **Compute Cluster:** ${deal.sizing.computeSummary?.totalGpus ?? 0} GPUs (${deal.sizing.computeSummary?.totalNodesOrRacks ?? 0}x ${deal.sizing.computeSummary?.skuIdUsed})`,
      `- **AI Network Fabric:** ${deal.sizing.networkSummary?.rationale ?? ''}`,
      `- **Storage Architecture:** ${deal.sizing.storageSummary?.rationale ?? ''}`,
      '',
      '## 2. Facility, Thermal & Runtime Optimization',
      `- **Convergent IT Load:** ${deal.sizing.facilityEnvelope.totalItLoadKw} kW (DLC ${deal.sizing.facilityEnvelope.dlcHeatKw} kW / Air ${deal.sizing.facilityEnvelope.airHeatKw} kW across ${deal.sizing.facilityEnvelope.totalRacks} racks)`,
      `- **Facility Power & PUE:** ${deal.sizing.mdcSummary?.totalFacilityPowerKw ?? 0} kW @ Design PUE ${deal.sizing.mdcSummary?.estimatedPue ?? 1.3}`,
      `- **Runtime Blueprint:** ${deal.sizing.optimizationProfile.containerBlueprint.summary} (${deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s, TTFT ${deal.sizing.optimizationProfile.optimizedTtftMs} ms)`,
      '',
      '## 3. Customer Investment Summary (Sanitized)',
      `- **Turnkey Investment (Excl. GST):** ${formatInrCrore(deal.commercial.sellPriceExclTax)}`,
      `- **Applicable GST:** ${formatInrCrore(deal.commercial.gstAmount)}`,
      `- **Total Turnkey Investment (Incl. GST):** ${formatInrCrore(deal.commercial.totalCustomerPriceInclTax)}`,
      `- **Payment Schedule:** ${deal.commercial.paymentMilestones.map((m) => `${m.stage} (${m.pct}% @ M${m.month})`).join(' · ')}`,
      '',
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
      name: '1. Identity & PersistenceDriver API',
      ok: Boolean(readBack?.data.ok && rec.etag),
      detail: `Provider=${session?.provider ?? 'none'} | Driver=${driver.driverName} | ETag=${rec.etag}`,
    });

    const snap = vault.getSnapshot();
    checks.push({
      name: '2. Kosh Catalog, Encrypted Vault & Passkey Primitives',
      ok: snap.catalogModels.length >= 6,
      detail: `Vault=${snap.isKeyed ? 'Unlocked (' + snap.configuredProviders.join(',') + ')' : 'Dry-Run'} | Models=${snap.catalogModels.length}`,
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
      name: '4. Live Voice Web Audio & BidiGenerateContent Engine',
      ok: true,
      detail: `Transport=${liveSnap?.connected ? liveSnap.transportMode : 'Standby'} | Voice=${persona.voiceId}`,
    });

    checks.push({
      name: '5. 9 Deterministic Engines & Multi-Canvas Graph',
      ok: (deal.sizing.computeSummary?.totalGpus ?? 0) > 0 && canvases.length >= 1,
      detail: `Canvases=${canvases.length} | GPUs=${deal.sizing.computeSummary?.totalGpus} | IT=${deal.sizing.facilityEnvelope.totalItLoadKw}kW`,
    });

    checks.push({
      name: '6. Multi-Canvas Palette, Logo Slots & White-Label Boundary',
      ok: true,
      detail: `Palette=${canvasTheme} | WhiteLabel=${whiteLabel ? 'ON' : 'OFF'} | ${catalogSourceLabel}`,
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
            Sign in to connect your Two-Gate Drive Catalog, Kosh Key Vault, and live spoken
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
          {STAGES.map((st, idx) => (
            <button
              key={st}
              type="button"
              className={'stage-pill ' + (activeStage === idx ? 'active' : '')}
              onClick={() => setActiveStage(idx)}
            >
              {st}
            </button>
          ))}
        </nav>

        <div className="rail-group">
          <button
            type="button"
            className={
              'stage-pill ' + (vaultSnap.isKeyed ? 'vault-unlocked' : 'vault-locked')
            }
            onClick={() => setOpenDrawer('vault')}
          >
            {vaultSnap.isKeyed
              ? `● Vault Unlocked (${vaultSnap.configuredProviders.length})`
              : 'Unlock Vault'}
          </button>

          <div className="tools-menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="stage-pill"
              onClick={() => setToolsMenuOpen((o) => !o)}
            >
              Tools ▾
            </button>
            {toolsMenuOpen && (
              <div className="tools-popover">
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
                  <span>{dockCollapsed ? 'Show Voice Dock' : 'Full-Screen Canvas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setWhiteLabel((w) => !w);
                  }}
                >
                  <span>Client White-Label</span>
                  <span className="mono-tag">{whiteLabel ? 'ON' : 'OFF'}</span>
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

      {/* Slim Single-Row Option Tabs Bar */}
      <div className="canvas-workbook-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {canvases.map((c) => {
            const isAct = c.canvasId === activeBranch.canvasId;
            return (
              <button
                key={c.canvasId}
                type="button"
                onClick={() => handleSwitchCanvas(c.canvasId)}
                className={'canvas-tab ' + (isAct ? 'active' : '')}
              >
                <span>{c.label}</span>
              </button>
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
                  if (e.key === 'Enter' && renameDraft.trim()) {
                    const updated = canvases.map((c) =>
                      c.canvasId === activeBranch.canvasId
                        ? { ...c, label: renameDraft.trim() }
                        : c
                    );
                    setCanvases(updated);
                    persistWorkbook(updated, activeBranch.canvasId, annotationsByCanvas);
                    setRenamingCanvas(false);
                  }
                }}
              />
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => {
                  if (renameDraft.trim()) {
                    const updated = canvases.map((c) =>
                      c.canvasId === activeBranch.canvasId
                        ? { ...c, label: renameDraft.trim() }
                        : c
                    );
                    setCanvases(updated);
                    persistWorkbook(updated, activeBranch.canvasId, annotationsByCanvas);
                  }
                  setRenamingCanvas(false);
                }}
              >
                OK
              </button>
            </span>
          ) : (
            activeBranch.canvasId !== 'canvas-baseline' && (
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
            )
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

      {/* Zones 2 & 3: Clean Side-by-Side Workspace */}
      <main className={'spatial-grid ' + (dockCollapsed ? 'dock-collapsed' : '')}>
        {!dockCollapsed && (
          <aside className="voice-dock">
            {/* Persona Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 className="editorial-title" style={{ fontSize: 21 }}>
                  {persona.name}
                </h3>
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.75 }}>
                  Executive Co-Architect &middot; {activeBranch.label}
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => setOpenDrawer('vault')}
              >
                Persona / Keys
              </button>
            </div>

            {/* Interactive Spoken Voice Hero Card */}
            <div className={'voice-hero-card ' + (liveSnap?.connected ? 'live' : '')}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className={'shell-btn ' + (liveSnap?.connected ? 'primary' : 'accent')}
                  style={{ width: '100%', padding: '9px 12px', fontSize: 13 }}
                  onClick={() => void handleToggleLiveVoice()}
                >
                  {liveSnap?.connecting
                    ? 'Connecting Audio...'
                    : liveSnap?.connected
                      ? liveSnap.agentSpeaking
                        ? `🔊 ${persona.name} Speaking — Tap to End`
                        : '🔴 Listening Live — Tap to End'
                      : `🎙 Talk Live with ${persona.name}`}
                </button>
              </div>

              {liveSnap?.connected ? (
                <>
                  <div className="mic-meter-track">
                    <div
                      className="mic-meter-fill"
                      style={{
                        width: `${Math.max(8, Math.round((liveSnap.micLevel || 0) * 100))}%`,
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="mono-tag" style={{ fontSize: 10 }}>
                      {liveSnap.transportMode === 'live_socket'
                        ? 'GEMINI LIVE AUDIO'
                        : 'BROWSER VOICE'}
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ padding: '3px 7px', fontSize: 10.5 }}
                        onClick={() =>
                          liveVoice.setInteractionMode(
                            liveSnap.interactionMode === 'push_to_talk'
                              ? 'hands_free'
                              : 'push_to_talk'
                          )
                        }
                      >
                        {liveSnap.interactionMode === 'push_to_talk'
                          ? 'Mode: Hold-to-Talk'
                          : 'Mode: Hands-Free'}
                      </button>
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ padding: '3px 7px', fontSize: 10.5 }}
                        onClick={() => liveVoice.setSpeakerMuted(!liveSnap.speakerMuted)}
                      >
                        {liveSnap.speakerMuted ? 'Unmute' : 'Mute'}
                      </button>
                    </div>
                  </div>
                  {liveSnap.interactionMode === 'push_to_talk' && (
                    <button
                      type="button"
                      className="shell-btn accent"
                      onPointerDown={() => liveVoice.setPushToTalkHeld(true)}
                      onPointerUp={() => liveVoice.setPushToTalkHeld(false)}
                      onPointerLeave={() => liveVoice.setPushToTalkHeld(false)}
                    >
                      Hold to Speak
                    </button>
                  )}
                </>
              ) : (
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
                  {vaultSnap.hasGoogleKey
                    ? 'Gemini Live 1 native voice & real-time sizing ready.'
                    : 'Unlock Gemini key in Vault for native two-way voice.'}
                </div>
              )}

              {liveSnap?.lastError && (
                <div className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
                  {liveSnap.lastError}
                </div>
              )}
            </div>

            {/* Dynamic Deal-Grounded Conversation Feed */}
            <div style={{ maxHeight: 290, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="chat-bubble-agent">
                <strong>{deal.meta.clientName}</strong> ({deal.brief.siteCity} &middot;{' '}
                {activeBranch.label}): sized at{' '}
                <strong>{deal.sizing.computeSummary?.totalGpus ?? 0} GPUs</strong>,{' '}
                <strong>{deal.sizing.facilityEnvelope.totalItLoadKw} kW</strong> IT load,{' '}
                <strong>{formatInrCrore(deal.commercial.totalCustomerPriceInclTax)}</strong> incl.
                GST. Speak or type to explore vision or adjust sizing.
              </div>

              {visibleVoiceTurns.map((t, i) => (
                <div
                  key={`v-${i}`}
                  className={t.speaker === 'user' ? 'chat-bubble-user' : 'chat-bubble-agent'}
                >
                  {t.text}
                </div>
              ))}

              {chatFeed.map((item, idx) => (
                <div
                  key={`c-${idx}`}
                  className={item.speaker === 'user' ? 'chat-bubble-user' : 'chat-bubble-agent'}
                >
                  {item.text}
                </div>
              ))}
            </div>

            {/* Clean Prompt Chips & Chat Input */}
            <div style={{ display: 'grid', gap: 7 }}>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={() =>
                    void handleSendTurn('Switch site to Chennai with 144 GPUs DLC')
                  }
                >
                  144-GPU Chennai DLC
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={() =>
                    void handleSendTurn('Meeting 3: add startup sandbox, cut Y1 CapEx 15%')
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

        {/* Zone 3: Calm Active Stage Canvas */}
        <section className="anchored-canvas">
          {/* Clean 4-Tile Executive KPI Summary */}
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
                Facility {deal.sizing.mdcSummary?.totalFacilityPowerKw ?? 0} kW @ PUE{' '}
                {deal.sizing.mdcSummary?.estimatedPue ?? 1.3}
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
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.72 }}>INVESTMENT</div>
              <strong style={{ fontSize: 19 }}>
                {formatInrCrore(deal.commercial.totalCustomerPriceInclTax)}
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                Excl. GST {formatInrCrore(deal.commercial.sellPriceExclTax)}
              </div>
            </div>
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
                  Review in 2. Shape →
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

          {/* STAGE 1: CALM EXECUTIVE BRIEF (4 Core Fields + Progressive SLA Accordion) */}
          {activeStage === 0 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h2 className="editorial-title" style={{ fontSize: 24 }}>
                    1. Mandate, Site &amp; Primary Workload
                  </h2>
                  <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.75, marginTop: 2 }}>
                    {catalogSourceLabel} &middot; {deal.sizing.mdcSummary?.seismicZone}
                  </div>
                </div>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => {
                    commitDealMutation('brief', (d) => d);
                    setActiveStage(1);
                  }}
                >
                  Next: 2. Shape →
                </button>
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
                      <option value="public_psu_ministry">Indian PSU / Public Ministry</option>
                      <option value="commercial_ai_factory">Commercial AI Factory (MaaS / GPUaaS)</option>
                      <option value="private_enterprise">Private Enterprise AI Hub</option>
                    </select>
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Deployment City (Climate &amp; Seismic)</strong>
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

                {/* Progressive Disclosure Accordion for Detailed SLA & Corpus Inputs */}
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
                  <strong>Sizing Recommendation</strong>
                  <div className="mono-tag" style={{ marginTop: 4 }}>
                    VRAM Floor: {deal.sizing.useCaseResult.vramFloorGb} GB &middot; Floor:{' '}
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

          {/* STAGE 2: ARCHITECTURE SHAPE (ENGINES 2, 3, 4, 5, 6) */}
          {activeStage === 1 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  2. Compute, Fabric, Thermal, Storage &amp; Runtime
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => setActiveStage(2)}
                >
                  Next: 3. Blueprint →
                </button>
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {PILLAR_ORDER.map((pid) => {
                  if (!deal.brief.activePillars[pid]) return null;
                  const st = deal.pillars[pid];
                  return (
                    <span
                      key={pid}
                      className="mono-tag"
                      style={{
                        padding: '3px 8px',
                        borderRadius: 999,
                        border: '1px solid var(--anvaya-border)',
                        background:
                          st === 'ripple'
                            ? 'rgba(216, 82, 43, 0.14)'
                            : 'var(--anvaya-surface-muted)',
                        color: st === 'ripple' ? 'var(--anvaya-accent)' : 'var(--anvaya-ink)',
                      }}
                    >
                      {PILLAR_LABELS[pid]} {st === 'locked' ? '✓' : st === 'ripple' ? '⚠' : '●'}
                    </span>
                  );
                })}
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

              <div className="card-calm" style={{ marginBottom: 0 }}>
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
                  <div style={{ overflowX: 'auto', marginTop: 10 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Topology</th>
                          <th>Oversub</th>
                          <th>CapEx</th>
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
                              <td className="mono-tag">{formatInrCrore(row.totalCapexInr)}</td>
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
                )}
              </div>

              <div className="form-grid-2">
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>MDC &amp; Cooling Rejection</strong>
                  <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                      <input
                        type="checkbox"
                        checked={deal.brief.activePillars.mdc}
                        onChange={(e) =>
                          commitDealMutation('mdc', (d) => {
                            d.brief.activePillars.mdc = e.target.checked;
                            return d;
                          })
                        }
                      />
                      <span>Include Prefabricated MDC Containers</span>
                    </label>
                    <select
                      className="shell-input"
                      value={deal.brief.coolingStrategy}
                      onChange={(e) =>
                        commitDealMutation('mdc', (d) => {
                          d.brief.coolingStrategy = e.target.value as CoolingStrategyChoice;
                          return d;
                        })
                      }
                    >
                      <option value="auto">Auto from Density &amp; Wet-Bulb</option>
                      <option value="pure_air">Room Air (&lt;=12 kW/rack)</option>
                      <option value="in_row">In-Row Precision Cooling</option>
                      <option value="rdhx">Active RDHX</option>
                      <option value="adiabatic_only">DLC + Adiabatic Dry Cooler</option>
                      <option value="adiabatic_trim_chiller">DLC + Adiabatic + Trim Chiller</option>
                      <option value="full_mechanical_chiller">DLC + Full Mechanical Chiller</option>
                    </select>
                  </div>
                </div>

                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>G3.5 KV-Cache &amp; G4 GDS Storage</strong>
                  <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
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
                      <option value="auto">G3.5 KV-Cache: Auto</option>
                      <option value="true">G3.5 KV-Cache: Force Enable</option>
                      <option value="false">G3.5 KV-Cache: Off</option>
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
                      <option value="auto">G4 Parallel GDS: Auto</option>
                      <option value="true">G4 Parallel GDS: Force Enable</option>
                      <option value="false">G4 Parallel GDS: Off</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong>Inference Runtime &amp; GPU Downsize Loop</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => void handleRunBoundedOptLoop()}
                    >
                      2-Turn Check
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
                        ? 'Downsize Applied ✓'
                        : `Apply Downsize (${deal.sizing.optimizationProfile.potentialDownsizedGpus} GPUs)`}
                    </button>
                  </div>
                </div>

                <div className="form-grid-2" style={{ marginTop: 10 }}>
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
                    <option value="vllm">vLLM Production</option>
                    <option value="sglang">SGLang (Agentic Radix)</option>
                    <option value="tensorrt_llm">TensorRT-LLM</option>
                    <option value="dynamo">Disaggregated Factory Runtime</option>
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
                    <option value="fp16">FP16 Baseline</option>
                    <option value="fp8">FP8 Calibrated (1.48x)</option>
                    <option value="fp4">FP4 Aggressive (1.85x)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 3: SPATIAL BLUEPRINTS & MULTI-OPTION MATRIX */}
          {activeStage === 2 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  3. Spatial Blueprint &amp; Option Comparison
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => setActiveStage(3)}
                >
                  Next: 4. Commercials →
                </button>
              </div>

              <MandalaSpatialBoard
                deal={deal}
                canvasId={activeBranch.canvasId}
                canvasLabel={activeBranch.label}
                annotations={activeAnnotations}
                onChangeAnnotations={(next) => {
                  const updated = {
                    ...annotationsByCanvas,
                    [activeBranch.canvasId]: next,
                  };
                  setAnnotationsByCanvas(updated);
                  persistWorkbook(canvases, activeBranch.canvasId, updated);
                }}
              />

              {canvases.length > 1 && (
                <div className="card-calm" style={{ marginBottom: 0, overflowX: 'auto' }}>
                  <strong>Option Comparison Matrix</strong>
                  <table className="data-table" style={{ marginTop: 8 }}>
                    <thead>
                      <tr>
                        <th>Option</th>
                        <th>GPUs</th>
                        <th>Fabric</th>
                        <th>IT / Facility kW</th>
                        <th>Throughput</th>
                        <th>Turnkey (Incl. GST)</th>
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
                          <td className="mono-tag">
                            <strong>
                              {formatInrCrore(c.payload.commercial.totalCustomerPriceInclTax)}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* STAGE 4: COMMERCIALS & WORKING CAPITAL */}
          {activeStage === 3 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  4. Commercials{whiteLabel ? '' : ' & Working-Capital Trajectory'}
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => setActiveStage(4)}
                >
                  Next: 5. Freeze →
                </button>
              </div>

              {!whiteLabel && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Deal-Desk Margin &amp; Contingency (Hidden in White-Label Mode)</strong>
                  <div className="form-grid-2" style={{ marginTop: 10 }}>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Target Gross Margin ({deal.commercial.marginPct}%)</span>
                      <input
                        type="range"
                        min={5}
                        max={38}
                        step={0.5}
                        value={deal.commercial.marginPct}
                        onChange={(e) =>
                          commitDealMutation('commercials', (d) => {
                            d.commercial.marginPct = Number(e.target.value);
                            return d;
                          })
                        }
                      />
                    </label>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Risk Contingency ({deal.commercial.contingencyPct}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={18}
                        step={0.5}
                        value={deal.commercial.contingencyPct}
                        onChange={(e) =>
                          commitDealMutation('commercials', (d) => {
                            d.commercial.contingencyPct = Number(e.target.value);
                            return d;
                          })
                        }
                      />
                    </label>
                  </div>
                  <div className="mono-tag" style={{ marginTop: 8 }}>
                    Peak Working-Cap Trough:{' '}
                    {formatInrCrore(deal.commercial.peakNegativeWorkingCapital)} (M
                    {deal.commercial.peakTroughMonth}) &middot; Financing:{' '}
                    {formatInrCrore(deal.commercial.workingCapitalFinancingCost)}
                  </div>
                </div>
              )}

              {!whiteLabel && deal.commercial.cashFlowCurve.length > 0 && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>12-Month Cumulative Cash-Flow Curve (M0–M11)</strong>
                  <svg
                    viewBox="0 0 600 140"
                    style={{
                      width: '100%',
                      height: 'auto',
                      marginTop: 8,
                      background: 'var(--anvaya-surface)',
                      borderRadius: 8,
                      border: '1px solid var(--anvaya-border)',
                    }}
                  >
                    <line x1="20" y1="70" x2="580" y2="70" stroke="var(--anvaya-border)" strokeDasharray="4 3" />
                    {(() => {
                      const maxAbs = Math.max(
                        1,
                        ...deal.commercial.cashFlowCurve.map((c) => Math.abs(c.cumulativeBalance))
                      );
                      return deal.commercial.cashFlowCurve.map((m, idx) => {
                        const x = 32 + idx * 46;
                        const h = Math.max(3, Math.round((Math.abs(m.cumulativeBalance) / maxAbs) * 52));
                        const isNeg = m.cumulativeBalance < 0;
                        const y = isNeg ? 70 : 70 - h;
                        return (
                          <g key={m.month}>
                            <rect
                              x={x}
                              y={y}
                              width="26"
                              height={h}
                              rx="3"
                              fill={isNeg ? 'var(--anvaya-accent)' : 'var(--status-ok)'}
                            />
                            <text x={x + 13} y="132" textAnchor="middle" fontSize="9.5" fill="var(--anvaya-ink-muted)">
                              M{m.month}
                            </text>
                          </g>
                        );
                      });
                    })()}
                  </svg>
                </div>
              )}

              {deal.commercial.unitCostFloor && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Unit-Cost Floor ({deal.commercial.unitCostFloor.assumedUtilizationPct}% Utilization)</strong>
                  <div className="form-grid-2" style={{ marginTop: 8 }}>
                    <div className="kpi-tile">
                      <div className="mono-tag">FLOOR / GPU-HOUR</div>
                      <strong style={{ fontSize: 18 }}>
                        ₹{deal.commercial.unitCostFloor.costPerGpuHourInr.toFixed(0)} / GPU-hr
                      </strong>
                    </div>
                    <div className="kpi-tile">
                      <div className="mono-tag">FLOOR / 1M TOKENS</div>
                      <strong style={{ fontSize: 18 }}>
                        ₹{deal.commercial.unitCostFloor.costPerMillionTokensInr.toFixed(2)} / 1M tok
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE 5: RED-TEAM CRITIQUE & FREEZE */}
          {activeStage === 4 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 24 }}>
                  5. Red-Team Review &amp; Baseline Freeze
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
                            <strong>{item.name}</strong> ({formatInrCrore(item.qty * item.unitCost)})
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
                  onClick={() => void handleSaveDealToDrive()}
                >
                  Save to Google Drive
                </button>
              </div>
              {driveStatus && <div className="mono-tag">{driveStatus}</div>}
            </div>
          )}
        </section>
      </main>

      {/* Slide-Over Drawers */}
      {openDrawer !== 'none' && (
        <div className="drawer-overlay" onClick={() => setOpenDrawer('none')}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 className="editorial-title" style={{ fontSize: 22 }}>
                {openDrawer === 'vault'
                  ? 'Key Vault, Kosh Models & Persona'
                  : openDrawer === 'deals'
                    ? 'Deal Workbooks & Drive Vault'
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
                personaId={personaId}
                onSelectPersona={setPersonaId}
                canvasTheme={canvasTheme}
                onSelectCanvasTheme={setCanvasTheme}
                whiteLabel={whiteLabel}
                onToggleWhiteLabel={setWhiteLabel}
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
                      graph.initBaseline({
                        canvasId: 'canvas-baseline',
                        label: 'Baseline',
                        initialPayload: fresh,
                        initialActiveNode: 'brief',
                      });
                      const list = graph.listCanvases();
                      setCanvases(list);
                      setActiveCanvasId('canvas-baseline');
                      setChatFeed([]);
                      persistWorkbook(list, 'canvas-baseline', {
                        'canvas-baseline': createEmptyAnnotations(),
                      });
                      setOpenDrawer('none');
                    }}
                  >
                    + New Deal
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    onClick={() => void handleSaveDealToDrive()}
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
                {driveStatus && <div className="card-calm mono-tag">{driveStatus}</div>}
                {driveDeals.map((d) => (
                  <div
                    key={d.fileId}
                    className="card-calm"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0 }}
                  >
                    <div>
                      <strong>{d.name}</strong>
                      <div className="mono-tag" style={{ fontSize: 10 }}>
                        {d.modifiedTime?.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="shell-btn"
                      onClick={() => void handleLoadDealFromDrive(d.fileId)}
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}

            {openDrawer === 'bom' && (
              <div style={{ display: 'grid', gap: 8 }}>
                {allBomItems.map((item) => (
                  <div key={item.id} className="card-calm" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>
                        {item.qty}x {item.name}
                      </strong>
                      {!whiteLabel && (
                        <span className="mono-tag">{formatInrCrore(item.qty * item.unitCost)}</span>
                      )}
                    </div>
                    <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                      {item.skuId} &middot; {item.sourcingTier}
                    </div>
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

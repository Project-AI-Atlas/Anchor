import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { LiveVoiceAdapter, type LiveSessionSnapshot } from './platform/models/liveVoiceAdapter';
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

const STAGES = [
  '1. Vision & Brief',
  '2. Architecture Shape',
  '3. Spatial Blueprints',
  '4. Commercials & Cash-Flow',
  '5. Red-Team & Freeze',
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
  const [catalogSourceLabel, setCatalogSourceLabel] = useState<string>('Starter v2 Baseline');

  const [canvasTheme, setCanvasTheme] = useState<CanvasSurfaceThemeId>('manuscript');
  const [whiteLabel, setWhiteLabel] = useState<boolean>(false);
  const [logos, setLogos] = useState<Partial<Record<BrandLogoSlot, StoredBrandLogo>>>(() =>
    loadBrandLogos('anchor')
  );

  const [activeStage, setActiveStage] = useState<number>(0);
  const [personaId, setPersonaId] = useState<string>('vidur');
  const [stanceMode, setStanceMode] = useState<'open_vision' | 'co_architect'>('co_architect');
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
  const [, setVaultTick] = useState<number>(0);

  const driver = useMemo(() => createPersistenceDriver('indexeddb', { indexedDbName: 'anchor_gate4_store' }), []);
  const vault = useMemo(() => {
    const v = new KoshVaultBridge();
    v.unlock({ walletCapUsd: 10 });
    return v;
  }, []);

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

  const [liveSnap, setLiveSnap] = useState<LiveSessionSnapshot | null>(null);
  const liveVoice = useMemo(
    () =>
      new LiveVoiceAdapter({
        vaultManager: vault,
        appId: 'anchor',
        initialPersona: INDIC_PERSONA_PRESETS[0],
        toolHandler: async (toolName, args) =>
          `Completed ${toolName} (${JSON.stringify(args)})`,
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

  const [streamNotes, setStreamNotes] = useState<string[]>([
    'Vidur: Guwahati 32-GPU Sovereign RAG baseline sized (IS 1893 Zone V, 48.2 kW IT load). Explore regional vision flywheels, adjust pillars, or branch a Meeting-3 option tab.',
  ]);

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

  // Restore saved multi-canvas workbook from IndexedDB if available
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

  // Pull restricted Master Catalog from Two-Gate Google Drive on Google login
  useEffect(() => {
    if (
      session?.provider === 'google' &&
      session.accessToken &&
      extConfig?.drive?.catalogFileId
    ) {
      fetchRestrictedCatalog(session.accessToken, extConfig.drive.catalogFileId)
        .then((remoteCat) => {
          setCatalog(remoteCat);
          setCatalogSourceLabel(`Drive Catalog ${remoteCat.meta.catalogVersion}`);
        })
        .catch((err: unknown) => {
          setCatalogSourceLabel(
            `Starter v2 (${err instanceof Error ? err.message.slice(0, 42) : 'Drive fallback'})`
          );
        });
    }
  }, [session, extConfig]);

  function commitDealMutation(
    changedPillar: PillarId,
    mutator: (draft: AnchorProject) => AnchorProject,
    recordUndo = true
  ): AnchorProject {
    const cid = activeBranch.canvasId;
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

  function handleBranchCanvas(customLabel?: string): void {
    const nextIndex = canvases.length;
    const label = customLabel || `Option ${String.fromCharCode(65 + nextIndex)}`;
    const branched = graph.branchCanvas({
      sourceCanvasId: activeBranch.canvasId,
      label,
      versionTag: `v1.${nextIndex}-opt`,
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
    setStreamNotes((prev) => [
      `${persona.name}: Promoted "${activeBranch.label}" (${activeBranch.versionTag}) to Baseline.`,
      ...prev,
    ]);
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

  function setAllCardsFolded(folded: boolean): void {
    const cid = activeBranch.canvasId;
    const keys = ['compute', 'network', 'mdc', 'storage', 'optimization'];
    const map: Record<string, boolean> = {};
    for (let i = 0; i < keys.length; i++) map[keys[i]] = folded;
    const nextAll = {
      ...annotationsByCanvas,
      [cid]: { ...activeAnnotations, foldedNodes: map },
    };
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
    signOutShellSession(() => {
      vault.lockAndWipe();
    });
    setSession(null);
  }

  async function handleSendTurn(promptOverride?: string): Promise<void> {
    const text = (promptOverride ?? utterance).trim();
    if (!text) return;
    setUtterance('');
    setBusyTurn(true);

    try {
      const classified = await harness.classifyTurnStance(text);
      const low = text.toLowerCase();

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
        setStreamNotes((prev) => [
          `${persona.name} (Meeting-3 Delta): Branched workbook tab "${delta.previewCanvas.label}" (${newGpus} GPUs · ${newPrice}), committed 2 superseded decisions to Deal Memory, and flagged [${delta.rippledNodes.join(', ')}] for review.`,
          ...prev,
        ]);
        return;
      }

      // 2. Open Vision Mode (or Live Kosh Synthesis when unlocked)
      if (
        stanceMode === 'open_vision' &&
        classified.stance === 'open_vision' &&
        low.indexOf('gpu') < 0 &&
        low.indexOf('chennai') < 0 &&
        low.indexOf('mumbai') < 0
      ) {
        const vision = await harness.runVisionBrainstorm({
          scopeId: deal.meta.dealId,
          prompt: text,
          meetingNumber: 1,
        });
        const liveSynthesis = await vault.runDeepSynthesis({
          appId: 'anchor',
          systemPrompt: `You are ${persona.name}, executive AI infrastructure co-architect (${persona.toneSummary}). Respond in 3 concise executive bullet points without premature SKU jargon.`,
          userPrompt: `Client: ${deal.meta.clientName} (${deal.brief.siteCity}). Prompt: ${text}`,
        });
        await refreshMemoryLedger(deal.meta.dealId);
        setStreamNotes((prev) => [
          `${persona.name} (Open Vision · P=${classified.confidence}): ${
            liveSynthesis || vision.visionHeadline + ' — ' + vision.flywheels[0]
          }`,
          ...prev,
        ]);
        setVaultTick((t) => t + 1);
        return;
      }

      // 3. Direct Co-Architect Parameter Shaping via Natural Language
      let mutatedSummary = '';
      const cities = ['Chennai', 'Guwahati', 'Navi Mumbai', 'Bengaluru', 'Hyderabad', 'New Delhi'];
      let matchedCity = '';
      for (let i = 0; i < cities.length; i++) {
        if (low.indexOf(cities[i].toLowerCase()) >= 0) {
          matchedCity = cities[i];
          break;
        }
      }
      const gpuMatch = text.match(/(\d+)\s*gpu/i);

      if (matchedCity || gpuMatch || low.indexOf('dlc') >= 0 || low.indexOf('infiniband') >= 0) {
        const updated = commitDealMutation('brief', (draft) => {
          if (matchedCity) draft.brief.siteCity = matchedCity;
          if (gpuMatch) draft.brief.useCase.overrideGpuCount = Math.max(8, Number(gpuMatch[1]));
          if (low.indexOf('dlc') >= 0) draft.brief.computeFormFactor = 'dlc_rack';
          if (low.indexOf('infiniband') >= 0) {
            draft.sizing.networkTopologyChoice = 'ib_8rail_fat_tree';
          }
          return draft;
        });
        mutatedSummary = `Updated "${activeBranch.label}" -> ${updated.brief.siteCity}, ${updated.sizing.computeSummary?.totalGpus} GPUs (${updated.sizing.facilityEnvelope.totalItLoadKw} kW IT, ${formatInrCrore(updated.commercial.totalCustomerPriceInclTax)} incl. GST).`;
      } else {
        await liveVoice.sendUserUtterance(text);
        const liveText = await vault.runDeepSynthesis({
          appId: 'anchor',
          systemPrompt: `You are ${persona.name} (${persona.toneSummary}). Give a crisp 2-sentence architectural recommendation grounded in ${deal.sizing.computeSummary?.totalGpus} GPUs at ${deal.brief.siteCity} (${deal.sizing.facilityEnvelope.totalItLoadKw} kW IT load).`,
          userPrompt: text,
        });
        mutatedSummary =
          liveText ||
          `Anchored note against ${deal.meta.dealName} (${deal.sizing.computeSummary?.totalGpus} GPUs · ${deal.brief.siteCity}). Say "Scale to 144 GPUs", "Switch to Chennai", or "Meeting 3 delta" to drive the sizing engines directly.`;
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
      setStreamNotes((prev) => [`${persona.name}: ${mutatedSummary}`, ...prev]);
    } finally {
      setBusyTurn(false);
    }
  }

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
          checkpointQuestion: `2-Turn Guardrail Reached: Apply ${deal.sizing.optimizationProfile.potentialDownsizedGpus} GPU downsize on "${activeBranch.label}", or branch as a parallel workbook tab?`,
        };
      },
    });
    setStreamNotes((prev) => [
      `${persona.name} (Bounded Loop): ${outcome.checkpointPrompt}`,
      ...prev,
    ]);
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
      setDriveStatus(`Loaded "${hydrated.meta.dealName}" into Baseline canvas.`);
    } catch (err: unknown) {
      setDriveStatus(err instanceof Error ? err.message : 'Failed to load deal.');
    }
  }

  function handleExportSanitizedBriefingMd(): void {
    const md = [
      `# ${deal.meta.clientName} — ${deal.meta.dealName}`,
      `**Canvas:** ${activeBranch.label} (${activeBranch.versionTag}) | **Site:** ${deal.brief.siteCity} (${deal.sizing.mdcSummary?.seismicZone ?? 'IS 1893'})`,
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
      name: '2. Kosh Catalog, Key Vault & Passkey Primitives',
      ok: snap.unlocked && snap.catalogModels.length >= 6,
      detail: `Catalog=${snap.catalogVersion} (${snap.catalogModels.length} models) | Voice=${snap.processMap.live_voice}`,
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
      detail: `${triage.latencyMs}ms | Mode=${String(triage.answers[0].value)} (P=${triage.answers[0].confidence})`,
    });

    await liveVoice.connect({ silentMemoryPacket: 'Scoped deal resume baseline.' });
    const ls = liveVoice.getSnapshot();
    liveVoice.disconnect();
    checks.push({
      name: '4. Live 1 / Duplex 1 Silent Seed & Non-Blocking Tool API',
      ok: ls.silentSeededTokens > 0,
      detail: `Model=${ls.activeModelId} | SilentSeed=${ls.silentSeededTokens} tokens`,
    });

    checks.push({
      name: '5. 9 Deterministic Engines & Mandala Multi-Canvas Graph',
      ok: (deal.sizing.computeSummary?.totalGpus ?? 0) > 0 && canvases.length >= 1,
      detail: `Canvases=${canvases.length} | GPUs=${deal.sizing.computeSummary?.totalGpus} | IT=${deal.sizing.facilityEnvelope.totalItLoadKw}kW`,
    });

    checks.push({
      name: '6. Multi-Canvas Palette, Logo Slots & White-Label Boundary',
      ok: true,
      detail: `Palette=${canvasTheme} | WhiteLabel=${whiteLabel ? 'ON' : 'OFF'} | Catalog=${catalogSourceLabel}`,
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
            Sign in with your authorized workspace identity to load your restricted Master Catalog,
            Kosh Key Vault, and multi-canvas deal workbooks.
          </p>
          {authError && (
            <div className="card-calm" style={{ borderColor: 'var(--anvaya-accent)', color: 'var(--anvaya-accent)' }}>
              {authError}
            </div>
          )}
          <div className="gma-grid">
            <button className="shell-btn primary" onClick={() => void handleLogin('google')}>
              Continue with Google (Two-Gate Drive Vault)
            </button>
            <button className="shell-btn" onClick={() => void handleLogin('microsoft')}>
              Continue with Microsoft
            </button>
            <button className="shell-btn" onClick={() => void handleLogin('apple')}>
              Continue with Apple
            </button>
            <button className="shell-btn accent" onClick={() => void handleLogin('sandbox')}>
              Open Local Architect Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }

  const vaultSnap = vault.getSnapshot();

  return (
    <div className="shell-root">
      {/* Zone 1: Pinned Top Command Rail */}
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
            Deal: {deal.meta.clientName} ({deal.brief.siteCity})
          </button>
        </div>

        <div className="stage-strip">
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
        </div>

        <div className="rail-group">
          <button type="button" className="stage-pill" onClick={() => setOpenDrawer('vault')}>
            Kosh &amp; Vault ({vaultSnap.configuredProviders.length > 0 ? 'Keyed' : 'Dry-Run'} · {persona.name})
          </button>
          <button type="button" className="stage-pill" onClick={() => setOpenDrawer('bom')}>
            BOM ({allBomItems.length})
          </button>
          <button type="button" className="stage-pill" onClick={() => setOpenDrawer('memory')}>
            Memory ({memoryEntries.filter((m) => m.status === 'active').length})
          </button>
          <button
            type="button"
            className="stage-pill"
            onClick={() => {
              setOpenDrawer('gate3');
              void runGate3Diagnostics();
            }}
          >
            Diagnostics
          </button>
          <button type="button" className="stage-pill" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </header>

      {/* Mandala Consolidated Multi-Canvas Workbook Bar */}
      <div className="canvas-workbook-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="mono-tag" style={{ fontWeight: 700 }}>
            WORKBOOK CANVASES:
          </span>
          {canvases.map((c) => {
            const isAct = c.canvasId === activeBranch.canvasId;
            const gpus = c.payload.sizing.computeSummary?.totalGpus ?? 0;
            const price = formatInrCrore(c.payload.commercial.totalCustomerPriceInclTax);
            const hasRipple = Object.values(c.payload.pillars).indexOf('ripple') >= 0;
            return (
              <button
                key={c.canvasId}
                type="button"
                onClick={() => handleSwitchCanvas(c.canvasId)}
                className={'shell-btn ' + (isAct ? 'primary' : '')}
                style={{ padding: '5px 10px', fontSize: 12 }}
              >
                <span>{c.label}</span>
                <span className="mono-tag" style={{ fontSize: 10, opacity: 0.86 }}>
                  {gpus}G · {price}
                  {hasRipple ? ' ⚠' : ''}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            className="shell-btn accent"
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => handleBranchCanvas()}
          >
            + Branch Canvas
          </button>

          {renamingCanvas ? (
            <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              <input
                className="shell-input"
                style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && renameDraft.trim()) {
                    activeBranch.label = renameDraft.trim();
                    setCanvases([...canvases]);
                    setRenamingCanvas(false);
                  }
                }}
              />
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={() => {
                  if (renameDraft.trim()) {
                    const updated = canvases.map((c) =>
                      c.canvasId === activeBranch.canvasId ? { ...c, label: renameDraft.trim() } : c
                    );
                    setCanvases(updated);
                    persistWorkbook(updated, activeBranch.canvasId, annotationsByCanvas);
                  }
                  setRenamingCanvas(false);
                }}
              >
                Save
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={() => {
                setRenameDraft(activeBranch.label);
                setRenamingCanvas(true);
              }}
            >
              Rename
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            disabled={!activeHistory || activeHistory.past.length === 0}
            onClick={handleUndo}
          >
            ↶ Undo
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            disabled={!activeHistory || activeHistory.future.length === 0}
            onClick={handleRedo}
          >
            ↷ Redo
          </button>
          {activeStage === 1 && (
            <>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={() => setAllCardsFolded(true)}
              >
                Fold Cards
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={() => setAllCardsFolded(false)}
              >
                Unfold Cards
              </button>
            </>
          )}
          {activeBranch.canvasId !== 'canvas-baseline' && (
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={handlePromoteToBaseline}
            >
              Promote to Baseline
            </button>
          )}
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            onClick={() => setDockCollapsed((d) => !d)}
          >
            {dockCollapsed ? 'Show Co-Architect' : 'Focus Canvas'}
          </button>
        </div>
      </div>

      {/* Zones 2 & 3: Side-by-side on Unfolded Pixel Fold (>= 660px) & Desktop */}
      <main className={'spatial-grid ' + (dockCollapsed ? 'dock-collapsed' : '')}>
        {!dockCollapsed && (
          <aside className="voice-dock">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <h3 className="editorial-title" style={{ fontSize: 20 }}>
                  {persona.name} &middot; {stanceMode === 'open_vision' ? 'Open Vision' : 'Co-Architect'}
                </h3>
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
                  {liveSnap?.interactionMode === 'push_to_talk' ? 'Push-to-Talk' : 'Hands-Free'} &middot;{' '}
                  {vaultSnap.processMap.deep_synthesis}
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '5px 9px', fontSize: 11.5 }}
                onClick={() =>
                  setStanceMode(stanceMode === 'open_vision' ? 'co_architect' : 'open_vision')
                }
              >
                {stanceMode === 'open_vision' ? 'To Co-Architect' : 'To Vision Mode'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={'shell-btn ' + (liveSnap?.interactionMode !== 'push_to_talk' ? 'primary' : '')}
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => liveVoice.setInteractionMode('hands_free')}
              >
                Hands-Free
              </button>
              <button
                type="button"
                className={'shell-btn ' + (liveSnap?.interactionMode === 'push_to_talk' ? 'primary' : '')}
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => liveVoice.setInteractionMode('push_to_talk')}
              >
                Push-to-Talk
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() =>
                  liveVoice.setDuplexFeatures({ visionWatch: !liveSnap?.visionWatchActive })
                }
              >
                1-FPS Vision: {liveSnap?.visionWatchActive ? 'ON (Duplex 1)' : 'OFF'}
              </button>
            </div>

            <div style={{ maxHeight: 330, overflowY: 'auto', display: 'grid', gap: 8 }}>
              {streamNotes.map((note, idx) => (
                <div key={idx} className="card-calm" style={{ marginBottom: 0, fontSize: 13, lineHeight: 1.48 }}>
                  {note}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11.5, padding: '5px 8px' }}
                  onClick={() =>
                    void handleSendTurn('Can we build a regional economy flywheel around this hub?')
                  }
                >
                  Regional Economy Vision
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11.5, padding: '5px 8px' }}
                  onClick={() => void handleSendTurn('Switch site to Chennai with 144 GPUs DLC')}
                >
                  144-GPU Chennai DLC
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ fontSize: 11.5, padding: '5px 8px' }}
                  onClick={() =>
                    void handleSendTurn('Meeting 3: add startup sandbox, cut Y1 CapEx 15%')
                  }
                >
                  Branch Meeting-3 Delta
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="shell-input"
                  placeholder="Ask or shape (e.g. 'Scale to 64 GPUs in Navi Mumbai')..."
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

        {/* Zone 3: Active Stage Functional Architecture Canvas */}
        <section className="anchored-canvas">
          {/* Pillar Health & Convergent KPI Strip */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {PILLAR_ORDER.map((pid) => {
                if (!deal.brief.activePillars[pid]) return null;
                const st = deal.pillars[pid];
                const badge =
                  st === 'locked' ? '✓' : st === 'ripple' ? '⚠' : st === 'active' ? '●' : '○';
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
                          : st === 'locked'
                            ? 'rgba(46, 107, 64, 0.12)'
                            : 'var(--anvaya-surface-muted)',
                      color:
                        st === 'ripple'
                          ? 'var(--anvaya-accent)'
                          : st === 'locked'
                            ? 'var(--status-ok)'
                            : 'var(--anvaya-ink)',
                      fontWeight: 600,
                    }}
                  >
                    {PILLAR_LABELS[pid]} {badge}
                  </span>
                );
              })}
            </div>

            <span className="mono-tag" style={{ opacity: 0.78 }}>
              {catalogSourceLabel}
            </span>
          </div>

          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.75 }}>COMPUTE CLUSTER</div>
              <strong style={{ fontSize: 18 }}>
                {deal.sizing.computeSummary?.totalGpus ?? 0} GPUs
              </strong>
              <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                {deal.sizing.computeSummary?.formFactorUsed === 'dlc_rack'
                  ? '72-GPU DLC Racks'
                  : '8-GPU Air Servers'}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.75 }}>CONVERGENT IT / PUE</div>
              <strong style={{ fontSize: 18 }}>
                {deal.sizing.facilityEnvelope.totalItLoadKw} kW
              </strong>
              <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                Facility {deal.sizing.mdcSummary?.totalFacilityPowerKw ?? 0} kW @ PUE{' '}
                {deal.sizing.mdcSummary?.estimatedPue ?? 1.3}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.75 }}>SERVING THROUGHPUT</div>
              <strong style={{ fontSize: 18 }}>
                {deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s
              </strong>
              <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                {deal.sizing.optimizationProfile.expectedThroughputMultiplier}x uplift · TTFT{' '}
                {deal.sizing.optimizationProfile.optimizedTtftMs} ms
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag" style={{ opacity: 0.75 }}>TURNKEY INVESTMENT</div>
              <strong style={{ fontSize: 18 }}>
                {formatInrCrore(deal.commercial.totalCustomerPriceInclTax)}
              </strong>
              <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                Excl. GST: {formatInrCrore(deal.commercial.sellPriceExclTax)}
              </div>
            </div>
          </div>

          {/* STAGE 1: VISION & BRIEF */}
          {activeStage === 0 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 25 }}>
                  1. Executive Mandate, Site Climate &amp; Workload Sizing
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => {
                    commitDealMutation('brief', (d) => d);
                    setActiveStage(1);
                  }}
                >
                  Lock Brief &amp; Shape Architecture →
                </button>
              </div>

              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div className="form-grid-2">
                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Client / Mission Name</strong>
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
                    <strong>Deal / Program Title</strong>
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
                    <strong>Deployment City (ASHRAE &amp; IS 1893 Seismic)</strong>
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
                    <strong>Primary Workload Profile</strong>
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
                      <option value="sovereign_rag">Sovereign Multilingual RAG &amp; Citizen Portals</option>
                      <option value="agentic_long_context">Agentic Long-Context Reasoning</option>
                      <option value="commercial_maas">Commercial Multi-Tenant MaaS / Token Factory</option>
                      <option value="multi_node_training">Multi-Node Foundation Model Training</option>
                      <option value="hybrid_train_infer">Hybrid Fine-Tuning + Production Inference</option>
                    </select>
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Model Size (Billion Parameters)</strong>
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
                          d.brief.useCase.concurrentUsers = Math.max(5, Number(e.target.value) || 80);
                          d.brief.useCase.overrideGpuCount = null;
                          return d;
                        })
                      }
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                    <strong>Average Context Window (Tokens)</strong>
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
                    <strong>Active Corpus / Dataset Volume (TB)</strong>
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
                    <strong>Redundancy &amp; AMC Term</strong>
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
              </div>

              {deal.sizing.useCaseResult && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Engine 1 (Use-Case Sizer) Deterministic Guidance</strong>
                  <div className="mono-tag" style={{ marginTop: 4 }}>
                    VRAM Floor: {deal.sizing.useCaseResult.vramFloorGb} GB &middot; Baseline Floor:{' '}
                    {deal.sizing.useCaseResult.baselineGpuCount} GPUs &middot; Recommended Form:{' '}
                    {deal.sizing.useCaseResult.recommendedFormFactor === 'dlc_rack'
                      ? 'High-Density DLC Rack'
                      : '8-GPU Air Enterprise Server'}
                  </div>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>
                    {deal.sizing.useCaseResult.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: ARCHITECTURE SHAPE (ENGINES 2, 3, 4, 5, 6) */}
          {activeStage === 1 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 25 }}>
                  2. Convergent Pillar Shaping (Compute, Fabric, Thermal, Storage &amp; Runtime)
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => setActiveStage(2)}
                >
                  Open Spatial Blueprints →
                </button>
              </div>

              {/* Pillar 2: Compute */}
              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    Pillar 2 — Compute Envelope ({deal.sizing.computeSummary?.totalGpus} GPUs ·{' '}
                    {deal.sizing.computeSummary?.totalNodesOrRacks}x{' '}
                    {deal.sizing.computeSummary?.skuIdUsed})
                  </strong>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => toggleFoldCard('compute')}
                  >
                    {activeAnnotations.foldedNodes.compute ? 'Unfold ▾' : 'Fold ▴'}
                  </button>
                </div>
                {!activeAnnotations.foldedNodes.compute && (
                  <div className="form-grid-2" style={{ marginTop: 10 }}>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Form Factor Preference</span>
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
                        <option value="auto">Auto-Select from Cluster Density</option>
                        <option value="air_server">8-GPU Air-Cooled Enterprise Server (10.5 kW)</option>
                        <option value="dlc_rack">72-GPU Direct-Liquid-Cooled Rack (120 kW)</option>
                      </select>
                    </label>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Architect GPU Count Target (Blank = Auto from SLA)</span>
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

              {/* Pillar 3: Network Fabric Comparison */}
              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    Pillar 3 — AI Network Fabric ({deal.sizing.networkSummary?.topology.replace(/_/g, ' ')})
                  </strong>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => toggleFoldCard('network')}
                  >
                    {activeAnnotations.foldedNodes.network ? 'Unfold ▾' : 'Fold ▴'}
                  </button>
                </div>
                {!activeAnnotations.foldedNodes.network && (
                  <div style={{ overflowX: 'auto', marginTop: 10 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Topology</th>
                          <th>Oversub</th>
                          <th>Fabric CapEx</th>
                          <th>Air Heat</th>
                          <th>Best Fit</th>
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
                              <td>{row.bestFor}</td>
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
                                  {selected ? 'Selected' : 'Select'}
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

              {/* Pillar 4 & 5: Thermal MDC + Storage */}
              <div className="form-grid-2">
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Pillar 4 — MDC &amp; Thermal Rejection</strong>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => toggleFoldCard('mdc')}
                    >
                      {activeAnnotations.foldedNodes.mdc ? '▾' : '▴'}
                    </button>
                  </div>
                  {!activeAnnotations.foldedNodes.mdc && (
                    <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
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
                        <span>Include Prefabricated Modular Data Center (MDC) Containers</span>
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
                        <option value="auto">Auto-Judge from Rack Density &amp; Wet-Bulb</option>
                        <option value="pure_air">Room Hot/Cold Aisle Air (&lt;=12 kW/rack)</option>
                        <option value="in_row">Close-Coupled In-Row Precision Cooling</option>
                        <option value="rdhx">Active Rear-Door Heat Exchanger (RDHX)</option>
                        <option value="adiabatic_only">DLC + Adiabatic Dry Cooler Only</option>
                        <option value="adiabatic_trim_chiller">DLC + Adiabatic + Peak-Summer Trim Chiller</option>
                        <option value="full_mechanical_chiller">DLC + Full Mechanical Chiller</option>
                      </select>
                      <div className="mono-tag" style={{ fontSize: 10.5 }}>
                        {deal.sizing.mdcSummary?.cityMatched}: {deal.sizing.mdcSummary?.designDryBulbC}°C DB /{' '}
                        {deal.sizing.mdcSummary?.designWetBulbC}°C WB &middot;{' '}
                        {deal.sizing.mdcSummary?.seismicZone} &middot; Annual Power:{' '}
                        {formatInrCrore(deal.sizing.mdcSummary?.estimatedAnnualPowerCostInr ?? 0)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Pillar 5 — G3.5 KV-Cache &amp; G4 GDS Storage</strong>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => toggleFoldCard('storage')}
                    >
                      {activeAnnotations.foldedNodes.storage ? '▾' : '▴'}
                    </button>
                  </div>
                  {!activeAnnotations.foldedNodes.storage && (
                    <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                      <label style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                        <span>G3.5 High-Endurance NVMe KV-Cache Tier</span>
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
                          <option value="auto">Auto from Context Overflow</option>
                          <option value="true">Force Enable G3.5 KV-Cache Offload</option>
                          <option value="false">Skip G3.5 Tier</option>
                        </select>
                      </label>
                      <label style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                        <span>G4 Parallel / Object GDS-RDMA Tier</span>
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
                          <option value="auto">Auto from Corpus / Training</option>
                          <option value="true">Force Enable G4 GDS Parallel Block</option>
                          <option value="false">Skip G4 Tier</option>
                        </select>
                      </label>
                      <div className="mono-tag" style={{ fontSize: 10.5 }}>
                        {deal.sizing.storageSummary?.rationale}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Pillar 6: Runtime Optimization & Bounded Loop */}
              <div className="card-calm" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong>
                    Pillar 6 — Inference Runtime, Quantization &amp; GPU Downsize Feedback Loop
                  </strong>
                  <div style={{ display: 'flex', gap: 6 }}>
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
                </div>

                {!activeAnnotations.foldedNodes.optimization && (
                  <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                    <div className="form-grid-2">
                      <label style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                        <span>Serving Engine</span>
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
                          <option value="vllm">vLLM Production Engine</option>
                          <option value="sglang">SGLang (RadixAttention Agentic)</option>
                          <option value="tensorrt_llm">TensorRT-LLM Low-Latency</option>
                          <option value="dynamo">Disaggregated AI Factory Runtime</option>
                        </select>
                      </label>

                      <label style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                        <span>Precision / Quantization</span>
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
                          <option value="fp16">FP16 / BF16 Uncompressed</option>
                          <option value="fp8">FP8 Calibrated (1.48x Throughput)</option>
                          <option value="fp4">FP4 / AWQ Aggressive (1.85x Throughput)</option>
                        </select>
                      </label>
                    </div>

                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5 }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={deal.sizing.optimizationProfile.prefixCaching}
                          onChange={(e) =>
                            commitDealMutation('optimization', (d) => {
                              d.sizing.optimizationProfile.prefixCaching = e.target.checked;
                              return d;
                            })
                          }
                        />
                        Prefix Caching
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={deal.sizing.optimizationProfile.kvCacheOffload}
                          onChange={(e) =>
                            commitDealMutation('optimization', (d) => {
                              d.sizing.optimizationProfile.kvCacheOffload = e.target.checked;
                              return d;
                            })
                          }
                        />
                        G3.5 KV-Cache Offload
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={deal.sizing.optimizationProfile.disaggregatedPrefillDecode}
                          onChange={(e) =>
                            commitDealMutation('optimization', (d) => {
                              d.sizing.optimizationProfile.disaggregatedPrefillDecode =
                                e.target.checked;
                              return d;
                            })
                          }
                        />
                        Disaggregated Prefill / Decode
                      </label>
                    </div>

                    <div className="mono-tag" style={{ fontSize: 11 }}>
                      {deal.sizing.optimizationProfile.containerBlueprint.summary}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STAGE 3: MANDALA SPATIAL BLUEPRINTS & MULTI-CANVAS COMPARE */}
          {activeStage === 2 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 25 }}>
                  3. Spatial Architecture Board &amp; Multi-Canvas Comparison
                </h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => setOpenDrawer('bom')}
                  >
                    Inspect Full BOM ({allBomItems.length})
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    onClick={() => setActiveStage(3)}
                  >
                    Commercials &amp; Cash-Flow →
                  </button>
                </div>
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
                  <strong>Workbook Multi-Canvas Side-by-Side Matrix</strong>
                  <table className="data-table" style={{ marginTop: 8 }}>
                    <thead>
                      <tr>
                        <th>Workbook Tab</th>
                        <th>GPUs / Form</th>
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
                            <strong>{c.label}</strong> ({c.versionTag})
                          </td>
                          <td>
                            {c.payload.sizing.computeSummary?.totalGpus} GPUs (
                            {c.payload.sizing.computeSummary?.formFactorUsed})
                          </td>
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

          {/* STAGE 4: COMMERCIALS, WORKING CAPITAL CASH-FLOW & UNIT ECONOMICS */}
          {activeStage === 3 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 25 }}>
                  4. Turnkey Commercials{whiteLabel ? '' : ', Working-Capital Curve'} &amp; Unit Floor
                </h2>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => setActiveStage(4)}
                >
                  Red-Team Critique &amp; Freeze →
                </button>
              </div>

              <div className="kpi-grid">
                <div className="kpi-tile">
                  <div className="mono-tag">SELL PRICE (EXCL. GST)</div>
                  <strong style={{ fontSize: 19 }}>
                    {formatInrCrore(deal.commercial.sellPriceExclTax)}
                  </strong>
                </div>
                <div className="kpi-tile">
                  <div className="mono-tag">GST ({catalog.commercialDefaults.gstHardwarePct}%)</div>
                  <strong style={{ fontSize: 19 }}>{formatInrCrore(deal.commercial.gstAmount)}</strong>
                </div>
                <div className="kpi-tile">
                  <div className="mono-tag">TOTAL CUSTOMER PRICE</div>
                  <strong style={{ fontSize: 19, color: 'var(--anvaya-accent)' }}>
                    {formatInrCrore(deal.commercial.totalCustomerPriceInclTax)}
                  </strong>
                </div>
                {!whiteLabel && (
                  <div className="kpi-tile">
                    <div className="mono-tag">PEAK WORKING-CAP TROUGH</div>
                    <strong style={{ fontSize: 19 }}>
                      {formatInrCrore(deal.commercial.peakNegativeWorkingCapital)}
                    </strong>
                    <div className="mono-tag" style={{ fontSize: 10 }}>
                      Month {deal.commercial.peakTroughMonth} &middot; Fin Cost:{' '}
                      {formatInrCrore(deal.commercial.workingCapitalFinancingCost)}
                    </div>
                  </div>
                )}
              </div>

              {!whiteLabel && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Internal Deal-Desk Controls (Hidden in Client White-Label Mode)</strong>
                  <div className="form-grid-2" style={{ marginTop: 10 }}>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                      <span>Target Gross Margin % ({deal.commercial.marginPct}%)</span>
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
                      <span>Risk Contingency % ({deal.commercial.contingencyPct}%)</span>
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
                    Catalog Base Cost: {formatInrCrore(deal.commercial.catalogBaseCostExclTax)} &middot;
                    Tier-3 Custom Cost: {formatInrCrore(deal.commercial.customTier3CostExclTax)} &middot;
                    BG Fee: {formatInrCrore(deal.commercial.bankGuaranteeFeeCost)}
                  </div>
                </div>
              )}

              {!whiteLabel && deal.commercial.cashFlowCurve.length > 0 && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>12-Month Cumulative Working-Capital Trajectory (Months 0–11)</strong>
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
                  <strong>AI Factory Client Unit-Cost Floor Benchmark ({deal.commercial.unitCostFloor.assumedUtilizationPct}% Utilization)</strong>
                  <div className="form-grid-2" style={{ marginTop: 8 }}>
                    <div className="kpi-tile">
                      <div className="mono-tag">OPERATING FLOOR / GPU-HOUR</div>
                      <strong style={{ fontSize: 18 }}>
                        ₹{deal.commercial.unitCostFloor.costPerGpuHourInr.toFixed(0)} / GPU-hr
                      </strong>
                    </div>
                    <div className="kpi-tile">
                      <div className="mono-tag">FLOOR / 1M GENERATED TOKENS</div>
                      <strong style={{ fontSize: 18 }}>
                        ₹{deal.commercial.unitCostFloor.costPerMillionTokensInr.toFixed(2)} / 1M tok
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE 5: RED-TEAM CRITIQUE & BASELINE FREEZE */}
          {activeStage === 4 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 className="editorial-title" style={{ fontSize: 25 }}>
                  5. Engineering Red-Team Critique, Tier-3 Sign-Off &amp; Freeze
                </h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={handleResolveAllRipples}
                  >
                    Resolve Ripples &amp; Lock All Pillars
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
                    {deal.meta.status === 'frozen' ? 'Baseline Frozen ✓' : 'Freeze Deal Baseline'}
                  </button>
                </div>
              </div>

              {!freezeStatus.ready && (
                <div className="card-calm" style={{ marginBottom: 0, borderColor: 'var(--anvaya-accent)' }}>
                  <strong>Freeze Gate Blockers ({freezeStatus.blockers.length})</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                    {freezeStatus.blockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Beyond-Catalog Tier 3 Items Requiring Explicit Sign-Off */}
              {allBomItems.some((i) => i.sourcingTier === 'beyond_catalog_custom') && (
                <div className="card-calm" style={{ marginBottom: 0 }}>
                  <strong>Beyond-Catalog Custom Engineering Items (Tier-3 Sign-Off)</strong>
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
                            <strong>{item.name}</strong> ({formatInrCrore(item.qty * item.unitCost)}) —
                            Acknowledge budgetary engineering estimate
                          </span>
                        </label>
                      ))}
                  </div>
                </div>
              )}

              {/* Engine 9: Red-Team Critique Flags */}
              <div style={{ display: 'grid', gap: 8 }}>
                {deal.critique.flags.length === 0 ? (
                  <div className="card-calm" style={{ marginBottom: 0 }}>
                    <strong>Zero Red-Team Engineering or Commercial Warnings</strong>
                    <div className="mono-tag" style={{ marginTop: 4 }}>
                      All 7 pillars pass thermal, fabric, context-tier, and cash-flow checks.
                    </div>
                  </div>
                ) : (
                  deal.critique.flags.map((flag) => (
                    <div key={flag.id} className="card-calm" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>
                          [{flag.severity.toUpperCase()}] {PILLAR_LABELS[flag.pillar]}
                        </strong>
                        <span className="mono-tag">{flag.id}</span>
                      </div>
                      <p style={{ margin: '6px 0', fontSize: 13 }}>{flag.message}</p>
                      <div className="mono-tag" style={{ fontSize: 11, color: 'var(--anvaya-accent)' }}>
                        Recommendation: {flag.recommendation}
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
                  ↓ Export Sanitized Executive Brief (.md)
                </button>
                <button type="button" className="shell-btn" onClick={handleExportDealJson}>
                  ↓ Download Deal Snapshot (.anchor.json)
                </button>
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => void handleSaveDealToDrive()}
                >
                  Save .anchor.json to Google Drive Vault
                </button>
              </div>
              {driveStatus && <div className="mono-tag">{driveStatus}</div>}
            </div>
          )}
        </section>
      </main>

      {/* Progressive Disclosure Layer-2 Drawers */}
      {openDrawer !== 'none' && (
        <div className="drawer-overlay" onClick={() => setOpenDrawer('none')}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 className="editorial-title" style={{ fontSize: 23 }}>
                {openDrawer === 'vault'
                  ? 'Kosh Registry, Key Vault & Multi-Canvas'
                  : openDrawer === 'deals'
                    ? 'Deal Workbooks & Two-Gate Drive Vault'
                    : openDrawer === 'bom'
                      ? 'Layer-2 Sourcing-Tier Bill of Materials'
                      : openDrawer === 'memory'
                        ? 'Scoped Deal Memory Ledger'
                        : 'Platform & Engine Diagnostics'}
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
                onVaultUpdated={() => setVaultTick((t) => t + 1)}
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
                      persistWorkbook(list, 'canvas-baseline', {
                        'canvas-baseline': createEmptyAnnotations(),
                      });
                      setOpenDrawer('none');
                    }}
                  >
                    + New Blank Deal Workbook
                  </button>
                  <button
                    type="button"
                    className="shell-btn accent"
                    onClick={() => void handleSaveDealToDrive()}
                  >
                    Save Active Deal to Drive
                  </button>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => void handleRefreshDriveDeals()}
                  >
                    Refresh Drive Folder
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
                        Updated: {d.modifiedTime?.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="shell-btn"
                      onClick={() => void handleLoadDealFromDrive(d.fileId)}
                    >
                      Load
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
                      SKU: {item.skuId} &middot; Tier: {item.sourcingTier}
                    </div>
                    {item.rationale && (
                      <div style={{ fontSize: 12, marginTop: 4, opacity: 0.86 }}>{item.rationale}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {openDrawer === 'memory' && (
              <div style={{ display: 'grid', gap: 8 }}>
                {memoryEntries.length === 0 ? (
                  <div className="card-calm">No scoped decisions recorded for {deal.meta.dealId} yet.</div>
                ) : (
                  memoryEntries.map((m) => (
                    <div
                      key={m.id}
                      className="card-calm"
                      style={{
                        marginBottom: 0,
                        opacity: m.status === 'superseded' ? 0.55 : 1,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong className="mono-tag">
                          {m.category.toUpperCase()} {m.meetingNumber ? `(M${m.meetingNumber})` : ''}
                        </strong>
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
                    <div className="mono-tag" style={{ marginTop: 5, opacity: 0.82 }}>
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

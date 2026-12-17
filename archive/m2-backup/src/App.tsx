import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor as AnchorIcon,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  FilePlus2,
  FolderOpen,
  Gauge,
  HardDrive,
  IndianRupee,
  Lock,
  LogOut,
  Network,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Zap,
} from 'lucide-react';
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
import { signInWithGoogle, signOutAndWipeVault } from './infra/authAdapter';
import { loadAnchorConfig, type ConfigValidation } from './infra/configLoader';
import {
  fetchRestrictedCatalog,
  fetchRestrictedPlaybooks,
  listDealsInVault,
  loadDealFromVault,
  saveDealToVault,
} from './infra/driveVault';
import { formatInrCrore } from './infra/formatters';
import {
  getVaultAccessToken,
  getVaultCatalog,
  getVaultPlaybooks,
  setVaultCatalog,
  setVaultPlaybooks,
} from './infra/memoryStore';
import type {
  AnchorProject,
  AuthUser,
  ComputeFormFactor,
  CoolingStrategyChoice,
  CustomerArchetype,
  DriveDealSummary,
  NetworkTopologyOption,
  PillarId,
  ServingEngineChoice,
  WorkloadProfile,
} from './types/anchorProject';

export default function App() {
  const [configState, setConfigState] = useState<ConfigValidation | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [deals, setDeals] = useState<DriveDealSummary[]>([]);
  const [activeDeal, setActiveDeal] = useState<AnchorProject | null>(null);
  const [activeDealFileId, setActiveDealFileId] = useState<string | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<PillarId>('brief');
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultNotice, setVaultNotice] = useState<string | null>(null);

  // New Baseline Quick Creator
  const [clientName, setClientName] = useState('');
  const [siteCity, setSiteCity] = useState('Guwahati');
  const [archetype, setArchetype] = useState<CustomerArchetype>('public_psu_ministry');

  useEffect(() => {
    loadAnchorConfig()
      .then(setConfigState)
      .catch((err: unknown) => {
        setConfigError(err instanceof Error ? err.message : 'Failed to load configuration.');
      });

    const handleUnload = () => {
      signOutAndWipeVault();
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, []);

  const catalog = getVaultCatalog();
  const playbooks = getVaultPlaybooks();

  const networkComparison = useMemo(() => {
    if (!activeDeal || !catalog || !activeDeal.sizing.computeSummary) return [];
    return compareNetworkTopologies({
      totalNics: activeDeal.sizing.computeSummary.totalNics,
      totalGpus: activeDeal.sizing.computeSummary.totalGpus,
      extraStoragePorts: activeDeal.sizing.storageSummary?.storageFabricPorts ?? 0,
      catalog,
    });
  }, [activeDeal, catalog]);

  async function handleSignIn() {
    if (!configState?.isConfigured) return;
    setAuthBusy(true);
    setAuthError(null);

    try {
      const { accessToken, user: signedInUser } = await signInWithGoogle(
        configState.config.auth.googleClientId,
        configState.config.auth.scopes
      );

      const [loadedCatalog, loadedPlaybooks, dealList] = await Promise.all([
        fetchRestrictedCatalog(accessToken, configState.config.drive.catalogFileId),
        fetchRestrictedPlaybooks(accessToken, configState.config.drive.playbooksFolderId),
        listDealsInVault(accessToken, configState.config.drive.dealsFolderId),
      ]);

      setVaultCatalog(loadedCatalog);
      setVaultPlaybooks(loadedPlaybooks);
      setDeals(dealList);
      setUser(signedInUser);
      setVaultNotice(
        `Vault verified in runtime memory: Catalog ${loadedCatalog.meta.catalogVersion} & ${loadedPlaybooks.length} playbooks loaded.`
      );
    } catch (err: unknown) {
      signOutAndWipeVault();
      setAuthError(err instanceof Error ? err.message : 'Sign-in or vault verification failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  function handleSignOut() {
    signOutAndWipeVault();
    setUser(null);
    setDeals([]);
    setActiveDeal(null);
    setActiveDealFileId(undefined);
    setVaultNotice(null);
  }

  async function createAndRunDeal(params: {
    client: string;
    name: string;
    city: string;
    arch: CustomerArchetype;
  }) {
    const token = getVaultAccessToken();
    const cat = getVaultCatalog();
    if (!token || !cat || !user || !configState) return;

    setVaultBusy(true);
    setVaultNotice(null);
    try {
      const blank = createBlankDeal({
        clientName: params.client,
        dealName: params.name,
        archetype: params.arch,
        siteCity: params.city,
        ownerEmail: user.email,
        catalogVersion: cat.meta.catalogVersion,
      });
      const solved = runFullDealPipeline(blank, cat);

      const saved = await saveDealToVault(
        token,
        configState.config.drive.dealsFolderId,
        solved
      );
      setActiveDeal(solved);
      setActiveDealFileId(saved.fileId);
      setActiveTab('commercials');
      const refreshed = await listDealsInVault(token, configState.config.drive.dealsFolderId);
      setDeals(refreshed);
      setVaultNotice(`Created, solved across all 7 pillars, and saved ${saved.fileName}.`);
    } catch (err: unknown) {
      setVaultNotice(err instanceof Error ? err.message : 'Could not create deal.');
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleCreateCustomDeal() {
    if (!clientName.trim()) {
      setVaultNotice('Enter a client name first.');
      return;
    }
    await createAndRunDeal({
      client: clientName.trim(),
      name: `${clientName.trim()} — Anchor Baseline`,
      city: siteCity,
      arch: archetype,
    });
    setClientName('');
  }

  async function handleOpenDeal(fileId: string) {
    const token = getVaultAccessToken();
    const cat = getVaultCatalog();
    if (!token || !cat) return;
    setVaultBusy(true);
    setVaultNotice(null);
    try {
      const raw = await loadDealFromVault(token, fileId);
      let loaded = normalizeDeal(raw);
      // If opening an unsolved M1 draft, auto-solve once in memory so user sees full M2 view
      if (!loaded.sizing.computeSummary) {
        loaded = runFullDealPipeline(loaded, cat);
      }
      setActiveDeal(loaded);
      setActiveDealFileId(fileId);
      setVaultNotice(`Loaded ${loaded.meta.dealName} from restricted Drive vault.`);
    } catch (err: unknown) {
      setVaultNotice(err instanceof Error ? err.message : 'Could not load deal.');
    } finally {
      setVaultBusy(false);
    }
  }

  function mutateAndRipple(
    changedPillar: PillarId,
    updater: (deal: AnchorProject) => AnchorProject
  ) {
    if (!activeDeal) return;
    const mutated = updater(activeDeal);
    const rippledPillars = applyPillarRipple(mutated.pillars, changedPillar);
    setActiveDeal({
      ...mutated,
      pillars: rippledPillars,
      meta: { ...mutated.meta, updatedAt: new Date().toISOString() },
    });
  }

  function handleCascadeRecalculate() {
    if (!activeDeal || !catalog) return;
    const recalculated = runFullDealPipeline(activeDeal, catalog);
    setActiveDeal(recalculated);
    setVaultNotice('Cascaded recalculation complete across all 7 pillars, BOM, and Critique.');
  }

  function handleToggleTier3Ack(itemId: string) {
    if (!activeDeal) return;
    const toggleList = (items: AnchorProject['sizing']['mdcItems']) =>
      items.map((item) =>
        item.id === itemId
          ? { ...item, acknowledgedForFreeze: !item.acknowledgedForFreeze }
          : item
      );

    const updated: AnchorProject = {
      ...activeDeal,
      sizing: {
        ...activeDeal.sizing,
        computeItems: toggleList(activeDeal.sizing.computeItems),
        networkItems: toggleList(activeDeal.sizing.networkItems),
        storageItems: toggleList(activeDeal.sizing.storageItems),
        mdcItems: toggleList(activeDeal.sizing.mdcItems),
        platformAndServiceItems: toggleList(activeDeal.sizing.platformAndServiceItems),
      },
    };
    setActiveDeal(catalog ? runFullDealPipeline(updated, catalog) : updated);
  }

  async function handleSaveActiveDeal() {
    const token = getVaultAccessToken();
    if (!token || !activeDeal || !configState) return;
    setVaultBusy(true);
    try {
      const saved = await saveDealToVault(
        token,
        configState.config.drive.dealsFolderId,
        activeDeal,
        activeDealFileId
      );
      setActiveDealFileId(saved.fileId);
      setVaultNotice(`Synced ${saved.fileName} to restricted Drive vault.`);
    } catch (err: unknown) {
      setVaultNotice(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleFreezeDeal() {
    if (!activeDeal || !user) return;
    const check = evaluateFreezeReadiness(activeDeal);
    if (!check.ready) {
      setVaultNotice(`Cannot Freeze yet: ${check.blockers[0]}`);
      return;
    }
    const frozen: AnchorProject = {
      ...activeDeal,
      meta: { ...activeDeal.meta, status: 'frozen', updatedAt: new Date().toISOString() },
      freeze: {
        frozenAt: new Date().toISOString(),
        frozenBy: user.email,
        versionTag: 'v1.0-frozen',
        sanitizedExportAllowed: true,
      },
    };
    setActiveDeal(frozen);
    const token = getVaultAccessToken();
    if (token && configState) {
      setVaultBusy(true);
      try {
        await saveDealToVault(
          token,
          configState.config.drive.dealsFolderId,
          frozen,
          activeDealFileId
        );
        setVaultNotice('Deal FROZEN (v1.0-frozen) and synced to Google Drive.');
      } finally {
        setVaultBusy(false);
      }
    }
  }

  // Signed-Out Zero-Data Gate
  if (!user) {
    return (
      <div className="gate-shell">
        <div className="gate-card">
          <div className="brand-row">
            <div className="brand-mark">
              <AnchorIcon size={22} />
            </div>
            <div>
              <h1>Anchor</h1>
              <p className="subtitle">AI Infrastructure &amp; Executive Solutioning</p>
            </div>
          </div>

          <div className="gate-info">
            <div className="gate-pill">
              <ShieldCheck size={16} />
              <span>Zero-Data App Shell — Two-Gate Cloud Access</span>
            </div>
            <p>
              Sign in with an authorized team Google account to unlock your private Master
              Catalog, Engineering Playbooks, and Deal Vault in browser memory.
            </p>
          </div>

          {configError && <div className="alert error">{configError}</div>}

          {configState && !configState.isConfigured && (
            <div className="alert warning">
              <AlertTriangle size={18} />
              <div>
                <strong>Setup Required in public/anchor-config.json</strong>
                <p>Replace these placeholder values in your GitHub repository:</p>
                <ul>
                  {configState.missingFields.map((field) => (
                    <li key={field}>
                      <code>{field}</code>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {authError && <div className="alert error">{authError}</div>}

          <button
            className="btn primary full"
            disabled={!configState?.isConfigured || authBusy}
            onClick={handleSignIn}
          >
            <Lock size={16} />
            {authBusy ? 'Verifying Two-Gate Access...' : 'Sign In with Authorized Google Account'}
          </button>

          <p className="footnote">
            Catalog pricing and playbooks stay strictly in runtime memory and clear automatically on sign-out.
          </p>
        </div>
      </div>
    );
  }

  const freezeCheck = activeDeal ? evaluateFreezeReadiness(activeDeal) : null;
  const hasRipples = activeDeal
    ? PILLAR_ORDER.some((p) => activeDeal.brief.activePillars[p] && activeDeal.pillars[p] === 'ripple')
    : false;
  const allBomItems = activeDeal ? getAllBomItems(activeDeal) : [];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark small">
            <AnchorIcon size={16} />
          </div>
          <span className="brand-title">Anchor</span>
          <span className="badge">M2 Engines Live</span>
        </div>

        <div className="topbar-right">
          <span className="meta-pill">
            <Database size={14} /> Catalog: {catalog?.meta.catalogVersion}
          </span>
          <span className="meta-pill">
            <BookOpen size={14} /> Playbooks: {playbooks.length}
          </span>
          <span className="user-email">{user.email}</span>
          <button className="btn ghost" onClick={handleSignOut}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </header>

      <main className="workspace">
        {/* Left Pane: Vault Launcher & Reference Scenarios */}
        <aside className="left-pane">
          <h2>Solutioning Cockpit</h2>
          <p className="muted">
            All 9 deterministic sizing, thermal, fabric, optimization &amp; cash-flow engines are
            live. Voice &amp; AI Chief Architect attach here in Milestone 3.
          </p>

          <div className="panel-section">
            <h3>1-Tap Reference Scenarios</h3>
            <div className="stack-btns">
              <button
                className="btn secondary full"
                disabled={vaultBusy}
                onClick={() =>
                  createAndRunDeal({
                    client: 'Ministry of DoNER',
                    name: 'Guwahati Sovereign AI Hub (32-GPU)',
                    city: 'Guwahati',
                    arch: 'public_psu_ministry',
                  })
                }
              >
                <Play size={14} /> Guwahati PSU/Ministry (Zone V)
              </button>
              <button
                className="btn secondary full"
                disabled={vaultBusy}
                onClick={() =>
                  createAndRunDeal({
                    client: 'Apex AI Factory',
                    name: 'Chennai 144-GPU MaaS Factory',
                    city: 'Chennai',
                    arch: 'commercial_ai_factory',
                  })
                }
              >
                <Play size={14} /> Chennai 144-GPU AI Factory (DLC)
              </button>
            </div>
          </div>

          <div className="panel-section">
            <h3>New Custom Baseline</h3>
            <label className="field">
              <span>Client Name</span>
              <input
                type="text"
                placeholder="e.g., IOCL / ONGC / Cloud Co"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Site City</span>
              <select value={siteCity} onChange={(e) => setSiteCity(e.target.value)}>
                {(catalog?.facility.siteBaselines ?? []).map((s) => (
                  <option key={s.city} value={s.city}>
                    {s.city} ({s.designWetBulbC}°C WB, {s.seismicZoneIS1893})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Customer Archetype</span>
              <select
                value={archetype}
                onChange={(e) => setArchetype(e.target.value as CustomerArchetype)}
              >
                <option value="public_psu_ministry">Indian PSU / Public Ministry</option>
                <option value="commercial_ai_factory">Commercial AI Factory (GPUaaS/MaaS)</option>
                <option value="private_enterprise">Private Enterprise (Sovereign)</option>
              </select>
            </label>
            <button
              className="btn primary full"
              disabled={vaultBusy}
              onClick={handleCreateCustomDeal}
            >
              <FilePlus2 size={15} /> Create, Solve &amp; Save to Drive
            </button>
          </div>

          <div className="panel-section">
            <h3>Vault Baselines ({deals.length})</h3>
            <div className="deal-list vertical">
              {deals.map((d) => (
                <button
                  key={d.fileId}
                  className={`deal-chip ${activeDealFileId === d.fileId ? 'selected' : ''}`}
                  onClick={() => handleOpenDeal(d.fileId)}
                >
                  <FolderOpen size={14} />
                  <span className="truncate">{d.name}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Pane: 7-Pillar Health Strip + Interactive Engineering Dossier */}
        <section className="right-pane">
          {vaultNotice && <div className="notice-bar">{vaultNotice}</div>}

          {!activeDeal ? (
            <div className="empty-state">
              <AnchorIcon size={36} />
              <h3>Select a Baseline or Launch a 1-Tap Reference Scenario</h3>
              <p className="muted">
                Every engineering choice automatically updates the Convergent Facility Envelope,
                BOM sourcing tiers, 12-month cash-flow curve, and Red-Team Critique.
              </p>
            </div>
          ) : (
            <div className="dossier-card">
              {/* Header */}
              <div className="dossier-head">
                <div>
                  <div className="title-row">
                    <h2>{activeDeal.meta.dealName}</h2>
                    <span
                      className={`status-tag ${activeDeal.meta.status === 'frozen' ? 'frozen' : 'draft'}`}
                    >
                      {activeDeal.meta.status === 'frozen' ? 'FROZEN v1.0' : 'DRAFT'}
                    </span>
                  </div>
                  <p className="muted">
                    {activeDeal.meta.dealId} &middot; {activeDeal.brief.siteCity} &middot;{' '}
                    {activeDeal.sizing.computeSummary?.totalGpus ?? 0} GPUs &middot;{' '}
                    {activeDeal.sizing.facilityEnvelope.totalItLoadKw} kW IT
                  </p>
                </div>

                <div className="action-row">
                  {hasRipples && (
                    <button className="btn warn-btn" onClick={handleCascadeRecalculate}>
                      <Zap size={14} /> Cascade Recalculate
                    </button>
                  )}
                  <button
                    className="btn secondary"
                    disabled={vaultBusy}
                    onClick={handleSaveActiveDeal}
                  >
                    <RefreshCw size={14} /> Sync Drive
                  </button>
                  {activeDeal.meta.status !== 'frozen' && (
                    <button
                      className="btn primary"
                      disabled={!freezeCheck?.ready || vaultBusy}
                      onClick={handleFreezeDeal}
                      title={freezeCheck?.blockers.join(' ') || 'Freeze baseline'}
                    >
                      <Lock size={14} /> Freeze Baseline
                    </button>
                  )}
                </div>
              </div>

              {/* KPI Strip */}
              <div className="kpi-grid">
                <div className="kpi-box">
                  <span>Customer Price (incl. GST)</span>
                  <strong>{formatInrCrore(activeDeal.commercial.totalCustomerPriceInclTax)}</strong>
                  <small>
                    Sell ex-tax: {formatInrCrore(activeDeal.commercial.sellPriceExclTax)} | GM{' '}
                    {activeDeal.commercial.grossMarginPctActual}%
                  </small>
                </div>
                <div className="kpi-box">
                  <span>Convergent Facility Envelope</span>
                  <strong>{activeDeal.sizing.facilityEnvelope.totalItLoadKw} kW IT</strong>
                  <small>
                    DLC {activeDeal.sizing.facilityEnvelope.dlcHeatKw} kW / Air{' '}
                    {activeDeal.sizing.facilityEnvelope.airHeatKw} kW (
                    {activeDeal.sizing.facilityEnvelope.totalRacks} Racks)
                  </small>
                </div>
                <div className="kpi-box">
                  <span>Serving Uplift &amp; PUE</span>
                  <strong>
                    {activeDeal.sizing.optimizationProfile.expectedThroughputMultiplier}x tok/s
                  </strong>
                  <small>
                    PUE {activeDeal.sizing.mdcSummary?.estimatedPue ?? '-'} | Facility{' '}
                    {activeDeal.sizing.mdcSummary?.totalFacilityPowerKw ?? 0} kW
                  </small>
                </div>
                <div className="kpi-box">
                  <span>Peak Working Capital Trough</span>
                  <strong
                    className={
                      activeDeal.commercial.peakNegativeWorkingCapital < 0 ? 'text-danger' : 'text-ok'
                    }
                  >
                    {formatInrCrore(activeDeal.commercial.peakNegativeWorkingCapital)}
                  </strong>
                  <small>
                    Month {activeDeal.commercial.peakTroughMonth} | Open Flags:{' '}
                    {activeDeal.critique.flags.length}
                  </small>
                </div>
              </div>

              {/* 7-Pillar Health Strip (Click to inspect & edit each pillar) */}
              <div className="pillar-strip-wrap">
                <span className="strip-label">
                  7-Pillar Health Strip (tap any pillar to inspect or change parameters)
                </span>
                <div className="pillar-strip">
                  {PILLAR_ORDER.map((pillar) => {
                    const status = activeDeal.pillars[pillar];
                    const active = activeDeal.brief.activePillars[pillar];
                    return (
                      <button
                        key={pillar}
                        className={`pillar-pill status-${status} ${activeTab === pillar ? 'current' : ''} ${!active ? 'inactive' : ''}`}
                        onClick={() => setActiveTab(pillar)}
                      >
                        <span>{PILLAR_LABELS[pillar]}</span>
                        <span className="pillar-state">
                          {!active
                            ? 'Off'
                            : status === 'locked'
                              ? '✓'
                              : status === 'ripple'
                                ? '⚠'
                                : '○'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pillar Detail Panels */}
              <div className="pillar-body">
                {activeTab === 'brief' && (
                  <div className="grid-2">
                    <div className="sub-card">
                      <h4><Gauge size={15} /> Workload &amp; SLA Parameters</h4>
                      <label className="field">
                        <span>Workload Profile</span>
                        <select
                          value={activeDeal.brief.useCase.workloadProfile}
                          onChange={(e) =>
                            mutateAndRipple('brief', (d) => ({
                              ...d,
                              brief: {
                                ...d.brief,
                                useCase: {
                                  ...d.brief.useCase,
                                  workloadProfile: e.target.value as WorkloadProfile,
                                },
                              },
                            }))
                          }
                        >
                          <option value="sovereign_rag">Sovereign Enterprise / PSU RAG</option>
                          <option value="agentic_long_context">Agentic &amp; Long-Context Code</option>
                          <option value="commercial_maas">Commercial MaaS / GPUaaS</option>
                          <option value="multi_node_training">Multi-Node Pre-Training</option>
                          <option value="hybrid_train_infer">Hybrid Fine-Tune + Inference</option>
                        </select>
                      </label>
                      <div className="grid-2">
                        <label className="field">
                          <span>Target GPUs (Override)</span>
                          <input
                            type="number"
                            min={8}
                            step={8}
                            value={
                              activeDeal.brief.useCase.overrideGpuCount ??
                              activeDeal.sizing.useCaseResult?.baselineGpuCount ??
                              32
                            }
                            onChange={(e) =>
                              mutateAndRipple('brief', (d) => ({
                                ...d,
                                brief: {
                                  ...d.brief,
                                  useCase: {
                                    ...d.brief.useCase,
                                    overrideGpuCount: Number(e.target.value) || null,
                                  },
                                },
                                sizing: {
                                  ...d.sizing,
                                  optimizationProfile: {
                                    ...d.sizing.optimizationProfile,
                                    downsizeApplied: false,
                                  },
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Context Length (Tokens)</span>
                          <input
                            type="number"
                            step={4000}
                            value={activeDeal.brief.useCase.avgContextTokens}
                            onChange={(e) =>
                              mutateAndRipple('brief', (d) => ({
                                ...d,
                                brief: {
                                  ...d.brief,
                                  useCase: {
                                    ...d.brief.useCase,
                                    avgContextTokens: Number(e.target.value) || 8000,
                                  },
                                },
                              }))
                            }
                          />
                        </label>
                      </div>
                      <div className="grid-2">
                        <label className="field">
                          <span>Concurrent Users</span>
                          <input
                            type="number"
                            value={activeDeal.brief.useCase.concurrentUsers}
                            onChange={(e) =>
                              mutateAndRipple('brief', (d) => ({
                                ...d,
                                brief: {
                                  ...d.brief,
                                  useCase: {
                                    ...d.brief.useCase,
                                    concurrentUsers: Number(e.target.value) || 50,
                                  },
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Site City</span>
                          <select
                            value={activeDeal.brief.siteCity}
                            onChange={(e) =>
                              mutateAndRipple('brief', (d) => ({
                                ...d,
                                brief: { ...d.brief, siteCity: e.target.value },
                              }))
                            }
                          >
                            {(catalog?.facility.siteBaselines ?? []).map((s) => (
                              <option key={s.city} value={s.city}>
                                {s.city}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>

                    <div className="sub-card">
                      <h4>Use-Case Engine Findings</h4>
                      <ul className="note-list">
                        {(activeDeal.sizing.useCaseResult?.notes ?? []).map((n, idx) => (
                          <li key={idx}>{n}</li>
                        ))}
                      </ul>
                      <p className="muted">
                        VRAM Floor: <strong>{activeDeal.sizing.useCaseResult?.vramFloorGb ?? 0} GB</strong>{' '}
                        | Baseline Throughput:{' '}
                        <strong>
                          {activeDeal.sizing.useCaseResult?.estimatedBaselineTokensPerSec.toLocaleString()}{' '}
                          tok/s
                        </strong>
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === 'compute' && (
                  <div className="grid-2">
                    <div className="sub-card">
                      <h4><Cpu size={15} /> Compute Form Factor</h4>
                      <label className="field">
                        <span>Server / Rack Architecture</span>
                        <select
                          value={activeDeal.brief.computeFormFactor}
                          onChange={(e) =>
                            mutateAndRipple('compute', (d) => ({
                              ...d,
                              brief: {
                                ...d.brief,
                                computeFormFactor: e.target.value as ComputeFormFactor,
                              },
                            }))
                          }
                        >
                          <option value="auto">Auto (Engine Recommendation)</option>
                          <option value="dlc_rack">High-Density 72-GPU DLC Rack</option>
                          <option value="air_server">8-GPU Air-Cooled Enterprise Server</option>
                        </select>
                      </label>
                      {activeDeal.sizing.computeSummary && (
                        <div className="stat-rows">
                          <div><span>SKU Used</span><strong>{activeDeal.sizing.computeSummary.skuIdUsed}</strong></div>
                          <div><span>Total GPUs</span><strong>{activeDeal.sizing.computeSummary.totalGpus}</strong></div>
                          <div><span>Total HBM VRAM</span><strong>{Math.round(activeDeal.sizing.computeSummary.totalVramGb / 1024)} TB</strong></div>
                          <div><span>Fabric NICs</span><strong>{activeDeal.sizing.computeSummary.totalNics}x 400G</strong></div>
                        </div>
                      )}
                    </div>
                    <div className="sub-card">
                      <h4>Compute Contribution to Facility Envelope</h4>
                      <div className="stat-rows">
                        <div><span>Compute IT Load</span><strong>{activeDeal.sizing.facilityEnvelope.contributions?.compute.itLoadKw ?? 0} kW</strong></div>
                        <div><span>Direct Liquid Heat</span><strong>{activeDeal.sizing.facilityEnvelope.contributions?.compute.dlcHeatKw ?? 0} kW</strong></div>
                        <div><span>Air Heat</span><strong>{activeDeal.sizing.facilityEnvelope.contributions?.compute.airHeatKw ?? 0} kW</strong></div>
                        <div><span>Peak Single-Rack Weight</span><strong>{activeDeal.sizing.facilityEnvelope.maxSingleRackWeightKg} kg</strong></div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'network' && (
                  <div className="sub-card">
                    <h4><Network size={15} /> Fabric Topology Trade-Off Comparison</h4>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Topology</th>
                            <th>Oversubscription</th>
                            <th>Fabric CapEx</th>
                            <th>Switch/Optics Air Heat</th>
                            <th>Best Fit</th>
                            <th>Select</th>
                          </tr>
                        </thead>
                        <tbody>
                          {networkComparison.map((row) => {
                            const selected = activeDeal.sizing.networkTopologyChoice === row.option;
                            return (
                              <tr key={row.option} className={selected ? 'row-selected' : ''}>
                                <td><strong>{row.label}</strong></td>
                                <td>{row.oversubscriptionRatio}</td>
                                <td>{formatInrCrore(row.totalCapexInr)}</td>
                                <td>{row.switchAirHeatKw} kW</td>
                                <td>{row.bestFor}</td>
                                <td>
                                  <button
                                    className={`btn small ${selected ? 'primary' : 'secondary'}`}
                                    onClick={() =>
                                      mutateAndRipple('network', (d) => ({
                                        ...d,
                                        sizing: {
                                          ...d.sizing,
                                          networkTopologyChoice: row.option as NetworkTopologyOption,
                                        },
                                      }))
                                    }
                                  >
                                    {selected ? 'Selected' : 'Choose'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {activeDeal.sizing.networkSummary && (
                      <p className="muted" style={{ marginTop: 10 }}>
                        {activeDeal.sizing.networkSummary.rationale} (
                        {activeDeal.sizing.networkSummary.leafSwitches} Leaf +{' '}
                        {activeDeal.sizing.networkSummary.spineSwitches} Spine,{' '}
                        {activeDeal.sizing.networkSummary.opticsCount} Optics,{' '}
                        {activeDeal.sizing.networkSummary.dacCount} DACs)
                      </p>
                    )}
                  </div>
                )}

                {activeTab === 'mdc' && (
                  <div className="grid-2">
                    <div className="sub-card">
                      <h4><Thermometer size={15} /> Thermal &amp; MDC Strategy</h4>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={activeDeal.brief.activePillars.mdc}
                          onChange={(e) =>
                            mutateAndRipple('mdc', (d) => ({
                              ...d,
                              brief: {
                                ...d.brief,
                                activePillars: { ...d.brief.activePillars, mdc: e.target.checked },
                              },
                            }))
                          }
                        />
                        <span>Include Turnkey Modular Data Center (MDC) Containers</span>
                      </label>
                      <label className="field">
                        <span>Cooling Strategy Override</span>
                        <select
                          value={activeDeal.brief.coolingStrategy}
                          onChange={(e) =>
                            mutateAndRipple('mdc', (d) => ({
                              ...d,
                              brief: {
                                ...d.brief,
                                coolingStrategy: e.target.value as CoolingStrategyChoice,
                              },
                            }))
                          }
                        >
                          <option value="auto">Auto (ASHRAE Wet-Bulb &amp; Density Engine)</option>
                          <option value="adiabatic_only">DLC: Adiabatic Dry Cooler Only</option>
                          <option value="adiabatic_trim_chiller">DLC: Adiabatic + Peak Trim Chiller</option>
                          <option value="full_mechanical_chiller">DLC: Full Mechanical Chiller</option>
                          <option value="rdhx">Air: Active RDHX</option>
                          <option value="in_row">Air: In-Row Precision Cooling</option>
                          <option value="pure_air">Air: Standard Room Air</option>
                        </select>
                      </label>
                      <label className="field">
                        <span>Redundancy Tier</span>
                        <select
                          value={activeDeal.brief.redundancyTier}
                          onChange={(e) =>
                            mutateAndRipple('mdc', (d) => ({
                              ...d,
                              brief: {
                                ...d.brief,
                                redundancyTier: e.target.value as 'N' | 'N+1' | '2N',
                              },
                            }))
                          }
                        >
                          <option value="N">N (Baseline)</option>
                          <option value="N+1">N+1 (Tier 3 Standard)</option>
                          <option value="2N">2N (Fault Tolerant)</option>
                        </select>
                      </label>
                    </div>

                    <div className="sub-card">
                      <h4>ASHRAE Site &amp; Thermal Summary</h4>
                      {activeDeal.sizing.mdcSummary && (
                        <>
                          <div className="stat-rows">
                            <div><span>Matched City</span><strong>{activeDeal.sizing.mdcSummary.cityMatched} ({activeDeal.sizing.mdcSummary.designDryBulbC}°C DB / {activeDeal.sizing.mdcSummary.designWetBulbC}°C WB)</strong></div>
                            <div><span>Seismic Zone</span><strong>{activeDeal.sizing.mdcSummary.seismicZone}</strong></div>
                            <div><span>Air / DLC Cooling</span><strong>{activeDeal.sizing.mdcSummary.airCoolingMethod} / {activeDeal.sizing.mdcSummary.dlcHeatRejectionMethod}</strong></div>
                            <div><span>Est. PUE &amp; Power</span><strong>{activeDeal.sizing.mdcSummary.estimatedPue} PUE ({formatInrCrore(activeDeal.sizing.mdcSummary.estimatedAnnualPowerCostInr)}/yr)</strong></div>
                          </div>
                          <ul className="note-list" style={{ marginTop: 10 }}>
                            {activeDeal.sizing.mdcSummary.notes.map((n, idx) => (
                              <li key={idx}>{n}</li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'storage' && (
                  <div className="grid-2">
                    <div className="sub-card">
                      <h4><HardDrive size={15} /> AI Storage Tiers</h4>
                      <label className="field">
                        <span>G3.5 Shared KV-Cache Offload (3 DWPD NVMe)</span>
                        <select
                          value={String(activeDeal.brief.includeKvCacheTier)}
                          onChange={(e) => {
                            const v =
                              e.target.value === 'auto' ? 'auto' : e.target.value === 'true';
                            mutateAndRipple('storage', (d) => ({
                              ...d,
                              brief: { ...d.brief, includeKvCacheTier: v },
                            }));
                          }}
                        >
                          <option value="auto">Auto (Based on Context &amp; Concurrency)</option>
                          <option value="true">Force Include G3.5 KV-Cache Tier</option>
                          <option value="false">Skip G3.5 KV-Cache Tier</option>
                        </select>
                      </label>
                      <label className="field">
                        <span>G4 Parallel / Object GDS-RDMA Tier</span>
                        <select
                          value={String(activeDeal.brief.includeParallelTier)}
                          onChange={(e) => {
                            const v =
                              e.target.value === 'auto' ? 'auto' : e.target.value === 'true';
                            mutateAndRipple('storage', (d) => ({
                              ...d,
                              brief: { ...d.brief, includeParallelTier: v },
                            }));
                          }}
                        >
                          <option value="auto">Auto (Based on Dataset &amp; Workload)</option>
                          <option value="true">Force Include G4 Parallel Tier</option>
                          <option value="false">Skip G4 Parallel Tier</option>
                        </select>
                      </label>
                    </div>
                    <div className="sub-card">
                      <h4>Storage Sizing &amp; Fabric Impact</h4>
                      {activeDeal.sizing.storageSummary && (
                        <div className="stat-rows">
                          <div><span>G3.5 KV-Cache Usable</span><strong>{activeDeal.sizing.storageSummary.kvCacheUsableTb} TB ({activeDeal.sizing.storageSummary.kvCacheThroughputGbps} Gbps)</strong></div>
                          <div><span>G4 Parallel Usable</span><strong>{activeDeal.sizing.storageSummary.parallelUsableTb} TB ({activeDeal.sizing.storageSummary.parallelThroughputGbps} Gbps)</strong></div>
                          <div><span>RDMA Fabric Ports Added</span><strong>{activeDeal.sizing.storageSummary.storageFabricPorts} ports</strong></div>
                          <div><span>Storage Air Heat Added</span><strong>{activeDeal.sizing.storageSummary.storageAirKw} kW ({activeDeal.sizing.storageSummary.storageRacks} rack)</strong></div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'optimization' && (
                  <div className="grid-2">
                    <div className="sub-card">
                      <h4><Zap size={15} /> Serving Engine &amp; Levers</h4>
                      <label className="field">
                        <span>Serving Engine</span>
                        <select
                          value={activeDeal.sizing.optimizationProfile.servingEngine ?? 'vllm'}
                          onChange={(e) =>
                            mutateAndRipple('optimization', (d) => ({
                              ...d,
                              sizing: {
                                ...d.sizing,
                                optimizationProfile: {
                                  ...d.sizing.optimizationProfile,
                                  servingEngine: e.target.value as ServingEngineChoice,
                                },
                              },
                            }))
                          }
                        >
                          <option value="vllm">vLLM (Sovereign / Diverse Catalog)</option>
                          <option value="sglang">SGLang (RadixAttention / Agentic)</option>
                          <option value="tensorrt_llm">TensorRT-LLM (Static Peak Perf)</option>
                          <option value="dynamo">NVIDIA Dynamo (Disaggregated Factory)</option>
                        </select>
                      </label>
                      <label className="field">
                        <span>Quantization Precision</span>
                        <select
                          value={activeDeal.sizing.optimizationProfile.quantization}
                          onChange={(e) =>
                            mutateAndRipple('optimization', (d) => ({
                              ...d,
                              sizing: {
                                ...d.sizing,
                                optimizationProfile: {
                                  ...d.sizing.optimizationProfile,
                                  quantization: e.target.value as 'fp16' | 'fp8' | 'fp4',
                                },
                              },
                            }))
                          }
                        >
                          <option value="fp16">FP16 / BF16 (Baseline)</option>
                          <option value="fp8">FP8 (~1.5x Throughput)</option>
                          <option value="fp4">FP4 (~1.85x Throughput)</option>
                        </select>
                      </label>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={activeDeal.sizing.optimizationProfile.disaggregatedPrefillDecode}
                          onChange={(e) =>
                            mutateAndRipple('optimization', (d) => ({
                              ...d,
                              sizing: {
                                ...d.sizing,
                                optimizationProfile: {
                                  ...d.sizing.optimizationProfile,
                                  disaggregatedPrefillDecode: e.target.checked,
                                },
                              },
                            }))
                          }
                        />
                        <span>Disaggregated Prefill-Decode Pools</span>
                      </label>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={activeDeal.sizing.optimizationProfile.prefixCaching}
                          onChange={(e) =>
                            mutateAndRipple('optimization', (d) => ({
                              ...d,
                              sizing: {
                                ...d.sizing,
                                optimizationProfile: {
                                  ...d.sizing.optimizationProfile,
                                  prefixCaching: e.target.checked,
                                },
                              },
                            }))
                          }
                        />
                        <span>Prefix Caching</span>
                      </label>
                    </div>

                    <div className="sub-card">
                      <h4>Performance Uplift &amp; Back-Pressure Loop</h4>
                      <div className="stat-rows">
                        <div>
                          <span>Throughput (tok/s)</span>
                          <strong>
                            {activeDeal.sizing.optimizationProfile.baselineTokensPerSec.toLocaleString()}{' '}
                            &rarr;{' '}
                            {activeDeal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()}{' '}
                            ({activeDeal.sizing.optimizationProfile.expectedThroughputMultiplier}x)
                          </strong>
                        </div>
                        <div>
                          <span>TTFT Latency</span>
                          <strong>
                            {activeDeal.sizing.optimizationProfile.baselineTtftMs} ms &rarr;{' '}
                            {activeDeal.sizing.optimizationProfile.optimizedTtftMs} ms
                          </strong>
                        </div>
                        <div>
                          <span>TPOT Latency</span>
                          <strong>
                            {activeDeal.sizing.optimizationProfile.baselineTpotMs} ms &rarr;{' '}
                            {activeDeal.sizing.optimizationProfile.optimizedTpotMs} ms
                          </strong>
                        </div>
                      </div>
                      <p className="muted" style={{ marginTop: 10 }}>
                        <strong>Container Stack:</strong>{' '}
                        {activeDeal.sizing.optimizationProfile.containerBlueprint.summary}
                      </p>
                      {activeDeal.sizing.computeSummary &&
                        activeDeal.sizing.optimizationProfile.potentialDownsizedGpus <
                          activeDeal.sizing.computeSummary.totalGpus && (
                          <button
                            className="btn warn-btn full"
                            onClick={() => {
                              if (!catalog) return;
                              const next = {
                                ...activeDeal,
                                sizing: {
                                  ...activeDeal.sizing,
                                  optimizationProfile: {
                                    ...activeDeal.sizing.optimizationProfile,
                                    downsizeApplied: true,
                                  },
                                },
                              };
                              setActiveDeal(runFullDealPipeline(next, catalog));
                              setVaultNotice(
                                `Applied optimization downsize to ${activeDeal.sizing.optimizationProfile.potentialDownsizedGpus} GPUs and cascaded all pillars.`
                              );
                            }}
                          >
                            Apply Optimization Downsize ({activeDeal.sizing.computeSummary.totalGpus}{' '}
                            &rarr; {activeDeal.sizing.optimizationProfile.potentialDownsizedGpus} GPUs)
                          </button>
                        )}
                    </div>
                  </div>
                )}

                {activeTab === 'commercials' && (
                  <div className="commercials-stack">
                    {/* Commercial Levers & Unit Cost Floor */}
                    <div className="grid-2">
                      <div className="sub-card">
                        <h4><IndianRupee size={15} /> Commercial &amp; Margin Controls</h4>
                        <div className="grid-2">
                          <label className="field">
                            <span>Target Gross Margin (%)</span>
                            <input
                              type="number"
                              min={0}
                              max={40}
                              step={0.5}
                              value={activeDeal.commercial.marginPct}
                              onChange={(e) =>
                                mutateAndRipple('commercials', (d) => ({
                                  ...d,
                                  commercial: {
                                    ...d.commercial,
                                    marginPct: Number(e.target.value) || 0,
                                  },
                                }))
                              }
                            />
                          </label>
                          <label className="field">
                            <span>Contingency (%)</span>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              step={0.5}
                              value={activeDeal.commercial.contingencyPct}
                              onChange={(e) =>
                                mutateAndRipple('commercials', (d) => ({
                                  ...d,
                                  commercial: {
                                    ...d.commercial,
                                    contingencyPct: Number(e.target.value) || 0,
                                  },
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="stat-rows">
                          <div><span>Tier 1/2 Catalog Base Cost</span><strong>{formatInrCrore(activeDeal.commercial.catalogBaseCostExclTax)}</strong></div>
                          <div><span>Tier 3 Custom ROM Cost</span><strong>{formatInrCrore(activeDeal.commercial.customTier3CostExclTax)}</strong></div>
                          <div><span>Working Capital Financing</span><strong>{formatInrCrore(activeDeal.commercial.workingCapitalFinancingCost)}</strong></div>
                          <div><span>Bank Guarantee Fee Est.</span><strong>{formatInrCrore(activeDeal.commercial.bankGuaranteeFeeCost)}</strong></div>
                        </div>
                      </div>

                      <div className="sub-card">
                        <h4>
                          <ShieldAlert size={15} /> Red-Team Critique ({activeDeal.critique.flags.length})
                        </h4>
                        {activeDeal.critique.flags.length === 0 ? (
                          <div className="status-row ok">
                            <CheckCircle2 size={16} />
                            <span>Zero open red-team critique alerts.</span>
                          </div>
                        ) : (
                          <ul className="critique-list">
                            {activeDeal.critique.flags.map((f) => (
                              <li key={f.id} className={`sev-${f.severity}`}>
                                <strong>[{f.severity.toUpperCase()} · {f.pillar}]</strong> {f.message}
                                <div className="crit-rec">{f.recommendation}</div>
                              </li>
                            ))}
                          </ul>
                        )}
                        {activeDeal.commercial.unitCostFloor && (
                          <div className="unit-floor-box">
                            <strong>AI Factory Client Unit-Cost Floor (65% Util, 3-Yr Amort):</strong>
                            <div>
                              ₹{activeDeal.commercial.unitCostFloor.costPerGpuHourInr} / GPU-hr &middot;
                              ₹{activeDeal.commercial.unitCostFloor.costPerMillionTokensInr} / 1M tokens
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Full BOM Table with 3-Tier Sourcing Badges & Freeze Ack */}
                    <div className="sub-card">
                      <h4>Consolidated BOM ({allBomItems.length} Line Items — Internal Cost View)</h4>
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Item</th>
                              <th>Sourcing Tier</th>
                              <th>Qty</th>
                              <th>Unit Cost</th>
                              <th>Line Base Cost</th>
                              <th>Freeze Ack</th>
                            </tr>
                          </thead>
                          <tbody>
                            {allBomItems.map((item) => (
                              <tr key={item.id}>
                                <td>
                                  <strong>{item.name}</strong>
                                  {item.rationale && <div className="row-sub">{item.rationale}</div>}
                                </td>
                                <td>
                                  <span className={`tier-badge tier-${item.sourcingTier}`}>
                                    {item.sourcingTier === 'catalog_verified'
                                      ? 'Tier 1: Catalog'
                                      : item.sourcingTier === 'advisory_selection'
                                        ? 'Tier 2: Advisory'
                                        : 'Tier 3: Custom ROM'}
                                  </span>
                                </td>
                                <td>{item.qty}</td>
                                <td>{formatInrCrore(item.unitCost)}</td>
                                <td><strong>{formatInrCrore(item.qty * item.unitCost)}</strong></td>
                                <td>
                                  {item.sourcingTier === 'beyond_catalog_custom' ? (
                                    <label className="checkbox-row compact">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(item.acknowledgedForFreeze)}
                                        onChange={() => handleToggleTier3Ack(item.id)}
                                      />
                                      <span>OK</span>
                                    </label>
                                  ) : (
                                    <span className="muted">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* 12-Month Cash-Flow Trough Curve */}
                    <div className="sub-card">
                      <h4>12-Month Working-Capital Cash-Flow Curve</h4>
                      <div className="table-wrap">
                        <table className="data-table compact">
                          <thead>
                            <tr>
                              <th>Mo</th>
                              <th>Supplier Outflow</th>
                              <th>Customer Inflow</th>
                              <th>Cumulative Balance</th>
                              <th>Milestone</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeDeal.commercial.cashFlowCurve.map((m) => (
                              <tr
                                key={m.month}
                                className={
                                  m.month === activeDeal.commercial.peakTroughMonth &&
                                  m.cumulativeBalance < 0
                                    ? 'row-trough'
                                    : ''
                                }
                              >
                                <td>M{m.month}</td>
                                <td>{m.supplierOutflow > 0 ? formatInrCrore(-m.supplierOutflow) : '—'}</td>
                                <td>{m.customerInflow > 0 ? formatInrCrore(m.customerInflow) : '—'}</td>
                                <td className={m.cumulativeBalance < 0 ? 'text-danger' : 'text-ok'}>
                                  <strong>{formatInrCrore(m.cumulativeBalance)}</strong>
                                </td>
                                <td>{m.milestoneLabel ?? ''}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Freeze Gate Footer */}
              <div className="freeze-box">
                <strong>Freeze Gate:</strong>{' '}
                {freezeCheck?.ready ? (
                  <span className="text-ok">
                    All active pillars locked &amp; Tier 3 custom estimates acknowledged — Ready to Freeze.
                  </span>
                ) : (
                  <span className="text-warn">{freezeCheck?.blockers.join(' • ')}</span>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

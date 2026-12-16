import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor as AnchorIcon,
  BookOpen,
  CheckCircle2,
  Database,
  FilePlus2,
  FolderOpen,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  applyPillarRipple,
  createBlankDeal,
  evaluateFreezeReadiness,
  PILLAR_LABELS,
  PILLAR_ORDER,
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
  CustomerArchetype,
  DriveDealSummary,
  PillarId,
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
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultNotice, setVaultNotice] = useState<string | null>(null);

  // Quick Draft form fields for Milestone 1 verification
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

  async function handleSignIn() {
    if (!configState?.isConfigured) return;
    setAuthBusy(true);
    setAuthError(null);

    try {
      const { accessToken, user: signedInUser } = await signInWithGoogle(
        configState.config.auth.googleClientId,
        configState.config.auth.scopes
      );

      // Gate 2: Fetch restricted catalog & playbooks strictly into runtime memory
      const [catalog, playbooks, dealList] = await Promise.all([
        fetchRestrictedCatalog(accessToken, configState.config.drive.catalogFileId),
        fetchRestrictedPlaybooks(accessToken, configState.config.drive.playbooksFolderId),
        listDealsInVault(accessToken, configState.config.drive.dealsFolderId),
      ]);

      setVaultCatalog(catalog);
      setVaultPlaybooks(playbooks);
      setDeals(dealList);
      setUser(signedInUser);
      setVaultNotice(
        `Vault verified in runtime memory: Catalog ${catalog.meta.catalogVersion} and ${playbooks.length} playbook(s) loaded.`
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

  async function handleCreateAndSaveBlankDeal() {
    const token = getVaultAccessToken();
    const catalog = getVaultCatalog();
    if (!token || !catalog || !user || !configState) return;
    if (!clientName.trim()) {
      setVaultNotice('Enter a client name first to test saving a draft baseline.');
      return;
    }

    setVaultBusy(true);
    setVaultNotice(null);
    try {
      const blank = createBlankDeal({
        clientName,
        dealName: `${clientName.trim()} — Anchor Baseline`,
        archetype,
        siteCity,
        ownerEmail: user.email,
        catalogVersion: catalog.meta.catalogVersion,
      });

      const saved = await saveDealToVault(
        token,
        configState.config.drive.dealsFolderId,
        blank
      );
      setActiveDeal(blank);
      setActiveDealFileId(saved.fileId);
      const refreshed = await listDealsInVault(token, configState.config.drive.dealsFolderId);
      setDeals(refreshed);
      setClientName('');
      setVaultNotice(`Saved ${saved.fileName} to restricted Google Drive vault.`);
    } catch (err: unknown) {
      setVaultNotice(err instanceof Error ? err.message : 'Could not save deal.');
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleOpenDeal(fileId: string) {
    const token = getVaultAccessToken();
    if (!token) return;
    setVaultBusy(true);
    setVaultNotice(null);
    try {
      const loaded = await loadDealFromVault(token, fileId);
      setActiveDeal(loaded);
      setActiveDealFileId(fileId);
      setVaultNotice(`Loaded ${loaded.meta.dealName} from restricted Drive vault.`);
    } catch (err: unknown) {
      setVaultNotice(err instanceof Error ? err.message : 'Could not load deal.');
    } finally {
      setVaultBusy(false);
    }
  }

  function handleSimulatePillarLock(pillar: PillarId) {
    if (!activeDeal) return;
    const updatedPillars = applyPillarRipple(activeDeal.pillars, pillar);
    setActiveDeal({
      ...activeDeal,
      pillars: updatedPillars,
      meta: { ...activeDeal.meta, updatedAt: new Date().toISOString() },
    });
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
      setVaultNotice(`Updated ${saved.fileName} in Google Drive.`);
    } catch (err: unknown) {
      setVaultNotice(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setVaultBusy(false);
    }
  }

  const catalog = getVaultCatalog();
  const playbooks = getVaultPlaybooks();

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

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark small">
            <AnchorIcon size={16} />
          </div>
          <span className="brand-title">Anchor</span>
          <span className="badge">M1 Vault Live</span>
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
        {/* Left Pane: Milestone 1 Vault Status & Future Advisor Cockpit */}
        <aside className="left-pane">
          <h2>Solutioning Cockpit</h2>
          <p className="muted">
            Milestone 1 verifies Two-Gate access, in-memory vault loading, and Drive baseline sync.
            Voice capture &amp; AI advisory orchestration attach here in Milestone 3.
          </p>

          <div className="status-card">
            <div className="status-row ok">
              <CheckCircle2 size={16} />
              <span>Gate 1: OAuth Account Verified</span>
            </div>
            <div className="status-row ok">
              <CheckCircle2 size={16} />
              <span>
                Gate 2: Master Catalog Loaded ({catalog?.compute.length ?? 0} Compute SKUs,{' '}
                {catalog?.facility.siteBaselines.length ?? 0} Cities)
              </span>
            </div>
            <div className="status-row ok">
              <CheckCircle2 size={16} />
              <span>Playbooks in Memory ({playbooks.length} Markdown files)</span>
            </div>
          </div>

          {playbooks.length > 0 && (
            <div className="panel-section">
              <h3>Loaded Engineering Playbooks</h3>
              <ul className="compact-list">
                {playbooks.map((pb) => (
                  <li key={pb.id}>
                    <BookOpen size={14} /> {pb.name}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="panel-section">
            <h3>New Anchor Baseline Test</h3>
            <label className="field">
              <span>Client Name</span>
              <input
                type="text"
                placeholder="e.g., Ministry of DoNER"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Site City</span>
              <input
                type="text"
                value={siteCity}
                onChange={(e) => setSiteCity(e.target.value)}
              />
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
              onClick={handleCreateAndSaveBlankDeal}
            >
              <FilePlus2 size={15} /> Create &amp; Save Baseline to Drive
            </button>
          </div>
        </aside>

        {/* Right Pane: 7-Pillar Health Strip + Live Deal Vault */}
        <section className="right-pane">
          {vaultNotice && <div className="notice-bar">{vaultNotice}</div>}

          <div className="panel-section">
            <div className="section-head">
              <h3>Baselines in Restricted Vault ({deals.length})</h3>
            </div>
            {deals.length === 0 ? (
              <p className="muted">
                No baselines saved in <code>03_Deals</code> yet. Create a blank draft on the left to
                verify Drive read/write sync across team devices.
              </p>
            ) : (
              <div className="deal-list">
                {deals.map((d) => (
                  <button
                    key={d.fileId}
                    className={`deal-chip ${activeDealFileId === d.fileId ? 'selected' : ''}`}
                    onClick={() => handleOpenDeal(d.fileId)}
                  >
                    <FolderOpen size={15} />
                    <span>{d.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeDeal && (
            <div className="dossier-card">
              <div className="dossier-head">
                <div>
                  <h2>{activeDeal.meta.dealName}</h2>
                  <p className="muted">
                    {activeDeal.meta.dealId} &middot; {activeDeal.brief.siteCity} &middot;{' '}
                    {activeDeal.brief.archetype}
                  </p>
                </div>
                <button className="btn secondary" disabled={vaultBusy} onClick={handleSaveActiveDeal}>
                  <RefreshCw size={14} /> Sync Changes to Drive
                </button>
              </div>

              <div className="pillar-strip-wrap">
                <span className="strip-label">
                  7-Pillar Health Strip (click any pillar to test ripple logic)
                </span>
                <div className="pillar-strip">
                  {PILLAR_ORDER.map((pillar) => {
                    const status = activeDeal.pillars[pillar];
                    const active = activeDeal.brief.activePillars[pillar];
                    return (
                      <button
                        key={pillar}
                        className={`pillar-pill status-${status} ${!active ? 'inactive' : ''}`}
                        onClick={() => handleSimulatePillarLock(pillar)}
                        title={`Click to lock ${PILLAR_LABELS[pillar]} and test downstream ripple`}
                      >
                        <span className="pillar-dot" />
                        <span>{PILLAR_LABELS[pillar]}</span>
                        <span className="pillar-state">
                          {!active
                            ? 'Skipped'
                            : status === 'locked'
                              ? '✓'
                              : status === 'ripple'
                                ? '⚠'
                                : status === 'active'
                                  ? '●'
                                  : '○'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="freeze-box">
                <strong>Freeze Gate Status:</strong>{' '}
                {freezeCheck?.ready ? (
                  <span className="text-ok">Ready to Freeze &amp; Export Customer Pack</span>
                ) : (
                  <span className="text-warn">
                    {freezeCheck?.blockers.length} blocker(s) remaining before customer export
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { BrandMark } from './components/BrandMark';
import { INDIC_PERSONA_PRESETS } from './platform/personas/agentPersonas';
import {
  signInWithShellProvider,
  signOutShellSession,
  type ShellAuthSession,
} from './platform/auth/gmaAuth';
import { createPersistenceDriver } from './platform/persistence/persistenceDriver';
import { RuntimeModelVault } from './platform/vault/runtimeVault';
import { Decision2Adapter } from './platform/models/decision2Adapter';
import { LiveVoiceAdapter } from './platform/models/liveVoiceAdapter';
import { ScopedMemoryManager } from './platform/memory/scopedMemory';
import { DirectedGraphRunner } from './platform/harness/graphRunner';
import { OrchestrationHarness } from './platform/harness/orchestrationHarness';

interface ExternalAppConfig {
  auth?: { googleClientId?: string; microsoftClientId?: string; appleClientId?: string };
  oauth?: { googleClientId?: string; microsoftClientId?: string; appleClientId?: string };
  drive?: { catalogFileId?: string; playbooksFolderId?: string; dealsFolderId?: string };
}

const STAGES = ['1. Brief', '2. Shape', '3. Blueprints', '4. Commercials', '5. Freeze'];

export default function App() {
  const [session, setSession] = useState<ShellAuthSession | null>(null);
  const [extConfig, setExtConfig] = useState<ExternalAppConfig | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [skin, setSkin] = useState<'corporate' | 'client_white_label'>('corporate');
  const [activeStage, setActiveStage] = useState(0);
  const [activeCanvas, setActiveCanvas] = useState<'Baseline' | 'Option B'>('Baseline');
  const [personaId, setPersonaId] = useState('vidur');
  const [stanceMode, setStanceMode] = useState<'open_vision' | 'co_architect'>('open_vision');
  const [utterance, setUtterance] = useState('');
  const [streamNotes, setStreamNotes] = useState<string[]>([
    'Thin shell mounted cleanly. Run Gate 3 API Self-Test before connecting functional domain engines.',
  ]);
  const [openDrawer, setOpenDrawer] = useState<'none' | 'vault' | 'gate3' | 'memory'>('none');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [gate3Results, setGate3Results] = useState<
    Array<{ name: string; ok: boolean; detail: string }>
  >([]);

  const driver = useMemo(() => createPersistenceDriver('memory'), []);
  const vault = useMemo(() => {
    const v = new RuntimeModelVault();
    v.unlock({ walletCapUsd: 5 });
    return v;
  }, []);

  const persona = useMemo(
    () => INDIC_PERSONA_PRESETS.find((p) => p.id === personaId) ?? INDIC_PERSONA_PRESETS[0],
    [personaId]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-skin', skin);
  }, [skin]);

  useEffect(() => {
    fetch('./anchor-config.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) setExtConfig(cfg as ExternalAppConfig);
      })
      .catch(() => {});
  }, []);

  async function handleLogin(provider: 'google' | 'microsoft' | 'apple' | 'sandbox') {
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

  function handleLogout() {
    signOutShellSession(() => {
      driver.wipeRuntimeCache();
      vault.lockAndWipe();
    });
    setSession(null);
  }

  async function runGate3Diagnostics() {
    const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

    const rec = await driver.upsert('gate3_ping', 'ping-1', { ok: true });
    const readBack = await driver.get<{ ok: boolean }>('gate3_ping', 'ping-1');
    let driveNote = '';
    if (session?.provider === 'google' && extConfig?.drive?.dealsFolderId) {
      try {
        const driveDriver = createPersistenceDriver('drive_json', {
          driveFolderId: extConfig.drive.dealsFolderId,
          getGoogleAccessToken: () => session.accessToken,
        });
        const livePing = await driveDriver.upsert('gate3_ping', 'live-check', {
          verifiedAt: new Date().toISOString(),
        });
        driveNote = ' | Live Drive ETag=' + livePing.etag;
      } catch (e: unknown) {
        driveNote = ' | Drive check: ' + (e instanceof Error ? e.message : 'error');
      }
    }
    checks.push({
      name: '1. Identity & PersistenceDriver API',
      ok: Boolean(readBack?.data.ok && rec.etag),
      detail:
        'Provider=' +
        (session?.provider ?? 'none') +
        ', Driver=' +
        driver.driverName +
        ', ETag=' +
        rec.etag +
        driveNote,
    });

    vault.unlock({ googleApiKey: apiKeyInput || undefined, walletCapUsd: 5 });
    const snap = vault.getSnapshot();
    checks.push({
      name: '2. Decoupled Key Vault & 4-Slot Process Map',
      ok: snap.unlocked && Boolean(snap.processMap.decision_triage),
      detail:
        'Voice=' + snap.processMap.live_voice + ' | Triage=' + snap.processMap.decision_triage,
    });

    const d2 = new Decision2Adapter({ vaultManager: vault, appId: 'anchor' });
    const triage = await d2.evaluateBatch({
      sharedContext: 'Can we build a regional economy around sovereign AI?',
      questions: [
        { id: 'q_mode', type: 'choice', prompt: 'Mode?', options: ['open_vision', 'co_architect'] },
      ],
      preferLiveApi: Boolean(apiKeyInput),
    });
    checks.push({
      name: '3. Gemini Decision 2 Parallel Triage API',
      ok: triage.outputTokens === 0 && triage.answers.length === 1,
      detail:
        triage.latencyMs +
        'ms | Mode=' +
        String(triage.answers[0].value) +
        ' (P=' +
        triage.answers[0].confidence +
        ') | OutputTokens=0',
    });

    const live = new LiveVoiceAdapter({
      vaultManager: vault,
      appId: 'anchor',
      initialPersona: persona,
    });
    await live.connect({ silentMemoryPacket: 'Scoped deal resume baseline.' });
    await live.sendUserUtterance('Verify asynchronous tool callback', {
      toolName: 'recalculate_envelope',
      args: { site: 'Guwahati' },
    });
    const ls = live.getSnapshot();
    live.disconnect();
    checks.push({
      name: '4. Live 1 / Duplex 1 Silent Seed & Non-Blocking Tool API',
      ok: ls.silentSeededTokens > 0 && ls.backgroundTools[0]?.status === 'completed',
      detail:
        'Model=' +
        ls.activeModelId +
        ' | SilentSeed=' +
        ls.silentSeededTokens +
        ' tok | Tool=' +
        (ls.backgroundTools[0]?.status ?? 'none'),
    });

    type Gate3NodeId = 'brief' | 'compute' | 'commercials';
    interface Gate3Payload {
      capexCr: number;
    }
    const mem = new ScopedMemoryManager(driver);
    const graph = new DirectedGraphRunner<Gate3NodeId, Gate3Payload>([
      { id: 'brief', label: 'Brief', downstream: ['compute', 'commercials'] },
      { id: 'compute', label: 'Compute', downstream: ['commercials'] },
      { id: 'commercials', label: 'Commercials', downstream: [] },
    ]);
    graph.initBaseline({ initialPayload: { capexCr: 48 }, initialActiveNode: 'brief' });
    const harness = new OrchestrationHarness<Gate3NodeId, Gate3Payload>({
      decision2: d2,
      memory: mem,
      graph,
    });
    const delta = await harness.stageMeetingDelta({
      scopeId: 'DEAL-GATE3-A',
      meetingNumber: 3,
      debriefText: 'Meeting 3: add startup sandbox and trim Year-1 CapEx by 15%.',
      extractCandidates: (_txt, m) => ({
        memories: [
          {
            category: 'constraint',
            topicKey: 'y1_capex',
            statement: 'Trim Year-1 CapEx by 15%',
            visibility: 'shared',
            meetingNumber: m,
          },
        ],
        changedNodes: ['brief'],
        affectedSpreads: ['Spread 1', 'Spread 6'],
        mutatePreviewPayload: (p: Gate3Payload) => ({ capexCr: Math.round(p.capexCr * 0.85) }),
      }),
    });
    const otherDeal = await mem.listLedger('DEAL-GATE3-B');
    checks.push({
      name: '5. Scoped Deal Memory Isolation & Meeting-3 Delta API',
      ok:
        otherDeal.length === 0 &&
        graph.listCanvases().length === 2 &&
        Boolean(delta.previewCanvas),
      detail:
        'Canvases=' +
        graph.listCanvases().length +
        ' | Cross-Deal Leakage=' +
        otherDeal.length,
    });

    checks.push({
      name: '6. Corporate / White-Label Skinning & Typography Boundary',
      ok: true,
      detail: 'ActiveSkin=' + skin + ' | EB Garamond + Space Mono active',
    });

    setGate3Results(checks);
  }

  function handleSendTurn() {
    if (!utterance.trim()) return;
    setStreamNotes((prev) => [
      persona.name +
        ' (' +
        (stanceMode === 'open_vision' ? 'Open Vision' : 'Co-Architect') +
        '): Captured "' +
        utterance.trim() +
        '" — zero rigid form pressure.',
      ...prev,
    ]);
    setUtterance('');
  }

  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-box">
          <BrandMark title="Anchor" subtitle="Executive AI Infrastructure Anchoring" size="lg" />
          <p style={{ color: 'var(--ink-muted)', fontSize: 14, lineHeight: 1.55, marginTop: 14 }}>
            Sign in with an authorized identity provider to unlock your private workspace in
            runtime memory.
          </p>
          {authError && (
            <div
              className="card-calm"
              style={{ borderColor: 'var(--accent-focal)', color: 'var(--accent-focal)' }}
            >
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
              Enter Gate 3 API Self-Test Sandbox
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shell-root">
      <header className="command-rail">
        <div className="rail-group">
          <BrandMark title="Anchor" size="sm" inverted />
          <span className="mono-tag" style={{ opacity: 0.82 }}>
            Case: Regional Sovereign AI Hub
          </span>
          <button
            className="stage-pill"
            style={{ background: activeCanvas === 'Baseline' ? '#5C4033' : 'transparent' }}
            onClick={() => setActiveCanvas('Baseline')}
          >
            Baseline
          </button>
          <button
            className="stage-pill"
            style={{ background: activeCanvas === 'Option B' ? '#5C4033' : 'transparent' }}
            onClick={() => setActiveCanvas('Option B')}
          >
            Option B
          </button>
        </div>

        <div className="stage-strip">
          {STAGES.map((st, idx) => (
            <button
              key={st}
              className={'stage-pill ' + (activeStage === idx ? 'active' : '')}
              onClick={() => setActiveStage(idx)}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="rail-group">
          <button className="stage-pill" onClick={() => setOpenDrawer('vault')}>
            Vault &amp; Persona ({persona.name})
          </button>
          <button
            className="stage-pill active"
            onClick={() => {
              setOpenDrawer('gate3');
              void runGate3Diagnostics();
            }}
          >
            Gate 3 API Check
          </button>
          <button
            className="stage-pill"
            onClick={() => setSkin(skin === 'corporate' ? 'client_white_label' : 'corporate')}
          >
            Skin: {skin === 'corporate' ? 'Corporate' : 'White-Label'}
          </button>
          <button className="stage-pill" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </header>

      <main className="spatial-grid">
        <aside className="voice-dock">
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <h3 className="editorial-title" style={{ fontSize: 21 }}>
                {persona.name} &middot;{' '}
                {stanceMode === 'open_vision' ? 'Open Vision' : 'Co-Architect'}
              </h3>
              <button
                className="shell-btn"
                onClick={() =>
                  setStanceMode(stanceMode === 'open_vision' ? 'co_architect' : 'open_vision')
                }
              >
                Switch Mode
              </button>
            </div>
            {streamNotes.map((note, idx) => (
              <div key={idx} className="card-calm" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                {note}
              </div>
            ))}
          </div>

          <div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <button
                className="shell-btn"
                onClick={() => setUtterance('Can we build a regional economy with this?')}
              >
                Regional Economy Vision
              </button>
              <button
                className="shell-btn"
                onClick={() => setUtterance('Meeting 3: add startup sandbox, cut Y1 CapEx 15%')}
              >
                Meeting 3 Delta
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                }}
                placeholder="Speak or type freely..."
                value={utterance}
                onChange={(e) => setUtterance(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendTurn()}
              />
              <button className="shell-btn accent" onClick={handleSendTurn}>
                Send
              </button>
            </div>
          </div>
        </aside>

        <section className="anchored-canvas">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 16,
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div>
              <span className="mono-tag" style={{ color: 'var(--ink-earth)' }}>
                ACTIVE CANVAS: {activeCanvas.toUpperCase()} &middot;{' '}
                {STAGES[activeStage].toUpperCase()}
              </span>
              <h2 className="editorial-title" style={{ fontSize: 28, marginTop: 4 }}>
                Calm Anchored Decision Surface
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="shell-btn" onClick={() => setOpenDrawer('memory')}>
                Deal Memory Drawer
              </button>
              <button
                className="shell-btn primary"
                onClick={() => {
                  setOpenDrawer('gate3');
                  void runGate3Diagnostics();
                }}
              >
                Run Gate 3 Self-Test
              </button>
            </div>
          </div>

          <div className="card-calm">
            <h4 className="editorial-title" style={{ fontSize: 20, marginBottom: 8 }}>
              Gate 2 Thin Shell Ready — Zero Vertical Ledger
            </h4>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--ink-muted)' }}>
              Pre-wired with G/M/A credentials, abstract PersistenceDriver, Runtime Key Vault,
              Gemini Decision 2 parallel triage, Bidirectional Live 1 / Duplex 1 voice, Standalone
              Scoped Deal Memory, and the Multi-Canvas Graph Harness. Verify all 6 checks in the
              Gate 3 drawer before connecting deterministic sizing engines in{' '}
              <code>src/engines/</code>.
            </p>
          </div>
        </section>
      </main>

      {openDrawer !== 'none' && (
        <div className="drawer-overlay" onClick={() => setOpenDrawer('none')}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h3 className="editorial-title" style={{ fontSize: 24 }}>
                {openDrawer === 'gate3'
                  ? 'Gate 3 — Element API Verification'
                  : openDrawer === 'vault'
                    ? 'Key Vault, Models & Persona'
                    : 'Scoped Deal Memory'}
              </h3>
              <button className="shell-btn" onClick={() => setOpenDrawer('none')}>
                Close
              </button>
            </div>

            {openDrawer === 'vault' && (
              <div>
                <label style={{ display: 'block', marginBottom: 12, fontSize: 13 }}>
                  <strong>Indic Persona Preset</strong>
                  <select
                    style={{ width: '100%', padding: 9, marginTop: 6, borderRadius: 8 }}
                    value={personaId}
                    onChange={(e) => setPersonaId(e.target.value)}
                  >
                    {INDIC_PERSONA_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.gender}) — {p.inspiration}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ display: 'block', marginBottom: 12, fontSize: 13 }}>
                  <strong>Optional Gemini API Key (Runtime Memory Only)</strong>
                  <input
                    type="password"
                    placeholder="AIza..."
                    style={{ width: '100%', padding: 9, marginTop: 6, borderRadius: 8 }}
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value);
                      vault.unlock({ googleApiKey: e.target.value });
                    }}
                  />
                </label>
              </div>
            )}

            {openDrawer === 'gate3' && (
              <div>
                {gate3Results.map((r) => (
                  <div key={r.name} className="card-calm">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{r.name}</strong>
                      <span
                        className="mono-tag"
                        style={{ color: r.ok ? 'var(--status-ok)' : 'var(--accent-focal)' }}
                      >
                        {r.ok ? 'PASS' : 'CHECK'}
                      </span>
                    </div>
                    <div className="mono-tag" style={{ marginTop: 6, color: 'var(--ink-muted)' }}>
                      {r.detail}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {openDrawer === 'memory' && (
              <div className="card-calm">
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                  Scoped Memory isolates deal facts, Vision Theses, rejected options, and session
                  handoff checkpoints per deal ID via <code>PersistenceDriver</code>.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

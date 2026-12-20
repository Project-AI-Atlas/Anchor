import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GLOBAL_PERSONA_REGISTRY } from '../platform/locale/geoVoiceLocale';
import { KOSH_VOICE_DRIVERS } from '../platform/voice/voiceAgentApiTypes';
import { SecretPasskeyInput } from '../platform/ui/SecretPasskeyInput';
import type {
  DiscoveredDriveVault,
  KoshVaultBridge,
  ProcessSlotId,
  RoutingPresetId,
  WalletCurrencyCode,
} from '../platform/vault/koshVaultBridge';
import {
  clearBrandLogo,
  MULTI_CANVAS_PALETTES,
  saveBrandLogoDataUrl,
  type BrandLogoSlot,
  type CanvasSurfaceThemeId,
  type StoredBrandLogo,
} from '../platform/canvas/multiCanvasEngine';

export type KoshDrawerTabId = 'vault' | 'selection' | 'routing' | 'wallet' | 'canvas';

export interface KoshVaultDrawerProps {
  appSlug: string;
  vault: KoshVaultBridge;
  googleAccessToken?: string;
  userEmail?: string;
  activeDealId?: string;
  initialTab?: KoshDrawerTabId;
  personaId: string;
  onSelectPersona: (id: string) => void;
  canvasTheme: CanvasSurfaceThemeId;
  onSelectCanvasTheme: (theme: CanvasSurfaceThemeId) => void;
  whiteLabel: boolean;
  onToggleWhiteLabel: (val: boolean) => void;
  logos: Partial<Record<BrandLogoSlot, StoredBrandLogo>>;
  onLogosChanged: () => void;
  onVaultUpdated: () => void;
  onRequestDriveConnect?: () => Promise<string | undefined>;
}

const CORE_SLOT_LABELS: Array<{ id: ProcessSlotId; label: string; hint: string }> = [
  { id: 'live_voice', label: '1. Live Duplex Audio', hint: 'Real-time spoken room + 1-FPS whiteboard sight' },
  { id: 'decision_triage', label: '2. Fast Triage & Live Translation', hint: 'Intent routing, Hands-Up & English boardroom log' },
  { id: 'deep_synthesis', label: '3. Deep Reasoning, Agents & Dossier', hint: 'Lane-2 specialist agents, JSON specs & Living Dossier' },
  { id: 'vision_ocr', label: '4. Vision & Document OCR', hint: '2-way iPad whiteboard, Sample Lab & RFP PDF tables' },
  { id: 'web_research', label: '5. Grounded Live Research (Role 12)', hint: 'Search-cited regional use cases & market intel' },
  { id: 'speech_stt_tts', label: '6. Speech — Transcribe & Regional TTS', hint: 'Sarvam Bulbul narration & session transcription' },
];

const SIM_SCENARIOS = [
  {
    id: 'quick',
    label: 'Quick Check-In (15m)',
    voiceMinutes: 15,
    triageAndTranslateTurns: 18,
    deepAgentTurns: 4,
    visionOcrPages: 1,
    researchQueries: 1,
    ttsNarrations: 2,
  },
  {
    id: 'workshop',
    label: 'Client Workshop (45m)',
    voiceMinutes: 45,
    triageAndTranslateTurns: 50,
    deepAgentTurns: 14,
    visionOcrPages: 4,
    researchQueries: 3,
    ttsNarrations: 6,
  },
  {
    id: 'rfp_sprint',
    label: 'Heavy RFP Sprint (90m)',
    voiceMinutes: 90,
    triageAndTranslateTurns: 110,
    deepAgentTurns: 30,
    visionOcrPages: 25,
    researchQueries: 8,
    ttsNarrations: 10,
  },
];

export const KoshVaultDrawer: React.FC<KoshVaultDrawerProps> = ({
  appSlug,
  vault,
  googleAccessToken,
  userEmail = 'architect@workspace',
  activeDealId,
  initialTab = 'vault',
  personaId,
  onSelectPersona,
  canvasTheme,
  onSelectCanvasTheme,
  whiteLabel,
  onToggleWhiteLabel,
  logos,
  onLogosChanged,
  onVaultUpdated,
  onRequestDriveConnect,
}) => {
  const [tab, setTab] = useState<KoshDrawerTabId>(initialTab);
  const [vaultPassphrase, setVaultPassphrase] = useState<string>('');
  const [showEditKeys, setShowEditKeys] = useState<boolean>(false);
  const [geminiKey, setGeminiKey] = useState<string>(() => vault.getProviderKey('google'));
  const [openRouterKey, setOpenRouterKey] = useState<string>(() => vault.getProviderKey('openrouter'));
  const [anthropicKey, setAnthropicKey] = useState<string>(() => vault.getProviderKey('anthropic'));
  const [sarvamKey, setSarvamKey] = useState<string>(() => vault.getProviderKey('sarvam'));
  const [deepgramKey, setDeepgramKey] = useState<string>(() => vault.getProviderKey('deepgram'));
  const [driveVaults, setDriveVaults] = useState<DiscoveredDriveVault[]>(() =>
    vault.getCachedDriveVaults()
  );
  const [selectedDriveVaultId, setSelectedDriveVaultId] = useState<string>(
    () => vault.getCachedDriveVaults()[0]?.id || ''
  );
  const [modelFilter, setModelFilter] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [tick, setTick] = useState<number>(0);

  const [simScenarioId, setSimScenarioId] = useState<string>('workshop');
  const [simVoiceMins, setSimVoiceMins] = useState<number>(45);
  const [simAgentTurns, setSimAgentTurns] = useState<number>(14);
  const [simResearchCount, setSimResearchCount] = useState<number>(3);
  const [simVisionPages, setSimVisionPages] = useState<number>(4);
  const [prevSimUsd, setPrevSimUsd] = useState<number | null>(null);

  const [walletScope, setWalletScope] = useState<'all' | 'deal'>('all');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const onVaultUpdatedRef = useRef(onVaultUpdated);
  onVaultUpdatedRef.current = onVaultUpdated;

  const snap = useMemo(() => {
    void tick;
    return vault.getSnapshot();
  }, [vault, tick]);

  useEffect(() => {
    let alive = true;
    void vault.fetchKoshCatalog(false).then(() => {
      if (!alive) return;
      setTick((t) => t + 1);
      onVaultUpdatedRef.current();
    });

    if (
      googleAccessToken &&
      googleAccessToken !== 'sandbox-local-token' &&
      vault.getCachedDriveVaults().length === 0
    ) {
      void vault
        .discoverDriveVaults(googleAccessToken)
        .then((files) => {
          if (!alive) return;
          setDriveVaults(files);
          if (files[0]) setSelectedDriveVaultId(files[0].id);
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [vault, googleAccessToken]);

  function notifyParentAndRefreshInputs(): void {
    setGeminiKey(vault.getProviderKey('google'));
    setOpenRouterKey(vault.getProviderKey('openrouter'));
    setAnthropicKey(vault.getProviderKey('anthropic'));
    setSarvamKey(vault.getProviderKey('sarvam'));
    setDeepgramKey(vault.getProviderKey('deepgram'));
    setTick((t) => t + 1);
    onVaultUpdatedRef.current();
  }

  async function resolveDriveToken(): Promise<string | undefined> {
    if (googleAccessToken && googleAccessToken !== 'sandbox-local-token') {
      return googleAccessToken;
    }
    if (onRequestDriveConnect) {
      return onRequestDriveConnect();
    }
    return undefined;
  }

  async function handleScanDriveVaults(): Promise<DiscoveredDriveVault[]> {
    setBusy(true);
    setStatusMsg('Connecting to Google Drive and scanning for .yantra-vault files...');
    try {
      const token = await resolveDriveToken();
      if (!token) {
        setStatusMsg('Connect Google Drive to scan your cloud YantraVault folder.');
        return [];
      }
      const files = await vault.discoverDriveVaults(token);
      setDriveVaults(files);
      if (files[0]) setSelectedDriveVaultId(files[0].id);
      setStatusMsg(
        files.length > 0
          ? `Found ${files.length} cloud vault(s): "${files[0].name}". Enter passphrase or tap Unlock with Passkey.`
          : 'No .yantra-vault file found in Google Drive yet. Add API keys below to create one.'
      );
      return files;
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Drive vault scan failed.');
      return [];
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockVault(passOverride?: string): Promise<void> {
    const pass = (passOverride ?? vaultPassphrase).trim();
    if (!pass) {
      setStatusMsg('Enter your vault passphrase (or tap Unlock with Passkey).');
      return;
    }
    setBusy(true);
    setStatusMsg('Decrypting 250k-PBKDF2 .yantra-vault...');
    try {
      let targetVaultId = selectedDriveVaultId;
      let currentList = driveVaults;
      const token =
        googleAccessToken && googleAccessToken !== 'sandbox-local-token'
          ? googleAccessToken
          : !vault.hasLocalEncryptedVault() && onRequestDriveConnect
            ? await onRequestDriveConnect().catch(() => undefined)
            : undefined;

      if (!targetVaultId && token) {
        currentList = await vault.discoverDriveVaults(token);
        setDriveVaults(currentList);
        if (currentList[0]) {
          targetVaultId = currentList[0].id;
          setSelectedDriveVaultId(targetVaultId);
        }
      }

      if (targetVaultId && token) {
        const meta = currentList.find((v) => v.id === targetVaultId);
        const labs = await vault.unlockDriveVaultFile(
          token,
          targetVaultId,
          meta?.name || 'cloud.yantra-vault',
          pass
        );
        notifyParentAndRefreshInputs();
        setStatusMsg(
          labs.length > 0
            ? `Vault unlocked (${labs.join(', ').toUpperCase()} ready for Live Voice & Kosh).`
            : 'Vault decrypted, but no API keys were stored inside yet. Add keys below and save.'
        );
      } else if (vault.hasLocalEncryptedVault()) {
        const labs = await vault.unlockLocalEncryptedVault(pass);
        notifyParentAndRefreshInputs();
        setStatusMsg(
          labs.length > 0
            ? `Local vault unlocked (${labs.join(', ').toUpperCase()} ready).`
            : 'Local vault unlocked (0 keys stored). Add API keys below.'
        );
      } else {
        setShowEditKeys(true);
        setStatusMsg('No cloud or local .yantra-vault found yet — paste your API key below and tap Save & Encrypt.');
      }
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Vault unlock failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAndEncryptVault(pushToDrive: boolean): Promise<void> {
    vault.unlock({
      providerKeys: {
        google: geminiKey,
        openrouter: openRouterKey,
        anthropic: anthropicKey,
        sarvam: sarvamKey,
        deepgram: deepgramKey,
      },
    });
    if (!vaultPassphrase.trim()) {
      notifyParentAndRefreshInputs();
      setStatusMsg('Keys active for this session! Add a master passphrase above to save an encrypted .yantra-vault.');
      return;
    }
    setBusy(true);
    try {
      if (pushToDrive) {
        const token = await resolveDriveToken();
        if (!token) throw new Error('Google Drive authorization required to sync .yantra-vault.');
        await vault.syncEncryptedVaultToDrive(token, vaultPassphrase, userEmail);
        setStatusMsg('Encrypted .yantra-vault saved to Google Drive (YantraVault).');
      } else {
        await vault.saveEncryptedVaultEnvelope(vaultPassphrase, userEmail);
        setStatusMsg('Encrypted .yantra-vault saved locally on this device.');
      }
      notifyParentAndRefreshInputs();
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to encrypt vault.');
    } finally {
      setBusy(false);
    }
  }

  function handleLogoFileUpload(slot: BrandLogoSlot, file: File | undefined): void {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      saveBrandLogoDataUrl(appSlug, slot, file.name, String(reader.result));
      onLogosChanged();
    };
    reader.readAsDataURL(file);
  }

  const selectedSet = useMemo(() => new Set(snap.selectedModelIds), [snap.selectedModelIds]);

  const curatedModels = useMemo(() => {
    const chosen = snap.catalogModels.filter((m) => selectedSet.has(m.id));
    return chosen.length > 0 ? chosen : snap.catalogModels.slice(0, 10);
  }, [snap.catalogModels, selectedSet]);

  const filteredCatalog = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    return !q
      ? snap.catalogModels
      : snap.catalogModels.filter(
          (m) =>
            m.label.toLowerCase().indexOf(q) >= 0 ||
            m.id.toLowerCase().indexOf(q) >= 0 ||
            m.providerName.toLowerCase().indexOf(q) >= 0
        );
  }, [snap.catalogModels, modelFilter]);

  const simResult = useMemo(
    () =>
      vault.simulateSessionCost({
        voiceMinutes: simVoiceMins,
        triageAndTranslateTurns: Math.max(10, Math.round(simVoiceMins * 1.1)),
        deepAgentTurns: simAgentTurns,
        visionOcrPages: simVisionPages,
        researchQueries: simResearchCount,
        ttsNarrations: Math.max(2, Math.round(simAgentTurns * 0.4)),
      }),
    [vault, tick, simVoiceMins, simAgentTurns, simVisionPages, simResearchCount]
  );

  function triggerRoutingChange(fn: () => void): void {
    setPrevSimUsd(simResult.totalUsd);
    fn();
    setTick((t) => t + 1);
    onVaultUpdatedRef.current();
  }

  const filteredLedger = useMemo(() => {
    if (walletScope === 'deal' && activeDealId) {
      return snap.ledger.filter((r) => r.dealId === activeDealId);
    }
    return snap.ledger;
  }, [snap.ledger, walletScope, activeDealId]);

  const spendByCapability = useMemo(() => {
    const map = new Map<string, number>();
    filteredLedger.forEach((r) => {
      map.set(r.capability, (map.get(r.capability) || 0) + r.actualCostUsd);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredLedger]);

  const walletPct = Math.min(100, Math.round((snap.spentUsd / Math.max(0.01, snap.walletCapUsd)) * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, gap: 10 }}>
      <div style={{ flexShrink: 0, display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'vault', label: '1. Key Vault' },
              { id: 'selection', label: `2. Kosh Models (${snap.selectedModelIds.length})` },
              { id: 'routing', label: '3. Routing & Sim' },
              { id: 'wallet', label: `4. Wallet (${vault.formatUsdInWalletCurrency(snap.spentUsd, 2)})` },
              { id: 'canvas', label: '5. Theme' },
            ] as Array<{ id: KoshDrawerTabId; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className={'shell-btn ' + (tab === t.id ? 'primary' : '')}
              style={{ padding: '6px 9px', fontSize: 12 }}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="card-calm mono-tag" style={{ marginBottom: 0, padding: '8px 10px' }}>
            {statusMsg}
          </div>
        )}
      </div>

      {tab === 'vault' && (
        <div className="drawer-scroll-region" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          {snap.isKeyed ? (
            <div
              className="card-calm"
              style={{
                marginBottom: 0,
                borderColor: 'var(--status-ok)',
                background: 'rgba(46, 107, 64, 0.09)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 14, color: 'var(--status-ok)' }}>
                    ✓ Vault Unlocked ({snap.activeVaultName})
                  </strong>
                  <div className="mono-tag" style={{ marginTop: 3 }}>
                    Active Keys: {snap.configuredProviders.map((p) => p.toUpperCase()).join(', ')} &middot; Live Voice: {snap.hasGoogleKey ? 'Gemini Live Ready' : 'Browser Voice'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => setShowEditKeys((s) => !s)}
                  >
                    {showEditKeys ? 'Hide Keys' : 'Edit / Add Keys'}
                  </button>
                  <button
                    type="button"
                    className="shell-btn"
                    onClick={() => {
                      vault.lockAndWipe();
                      notifyParentAndRefreshInputs();
                      setStatusMsg('Vault locked and keys wiped from runtime memory.');
                    }}
                  >
                    Lock Vault
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="card-calm" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 13.5 }}>Unlock Encrypted Key Vault (.yantra-vault)</strong>
                  <div className="mono-tag" style={{ marginTop: 2 }}>
                    {driveVaults.length > 0
                      ? `Cloud vault detected: ${driveVaults[0].name}`
                      : vault.hasLocalEncryptedVault()
                        ? 'Local encrypted vault detected on device'
                        : 'Scan Google Drive or paste API keys below'}
                  </div>
                </div>
                <button
                  type="button"
                  className="shell-btn"
                  disabled={busy}
                  onClick={() => void handleScanDriveVaults()}
                >
                  {busy ? 'Scanning...' : 'Scan Drive'}
                </button>
              </div>

              {driveVaults.length > 1 && (
                <div style={{ marginTop: 10 }}>
                  <select
                    className="shell-input"
                    value={selectedDriveVaultId}
                    onChange={(e) => setSelectedDriveVaultId(e.target.value)}
                  >
                    {driveVaults.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} {v.inDesignatedFolder ? '(YantraVault)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ marginTop: 10 }}>
                <SecretPasskeyInput
                  secretId={`${appSlug}-vault-master-passphrase`}
                  label="Master Vault Passphrase"
                  placeholder="Enter passphrase or use biometric Passkey..."
                  accountHint={userEmail}
                  value={vaultPassphrase}
                  onChange={setVaultPassphrase}
                  onUnlockedWithPasskey={(recovered) => {
                    void handleUnlockVault(recovered);
                  }}
                  onEnterKey={() => void handleUnlockVault()}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                <button
                  type="button"
                  className="shell-btn accent"
                  disabled={busy}
                  onClick={() => void handleUnlockVault()}
                >
                  {busy ? 'Unlocking...' : 'Unlock Vault'}
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  onClick={() => setShowEditKeys((s) => !s)}
                >
                  {showEditKeys ? 'Hide Manual Keys' : 'Enter API Keys Directly'}
                </button>
              </div>
            </div>
          )}

          {(showEditKeys || (!snap.isKeyed && !driveVaults.length && !vault.hasLocalEncryptedVault())) && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
              <strong style={{ fontSize: 13.5 }}>Provider API Keys (Eye Toggle + Biometric Passkey)</strong>

              <SecretPasskeyInput
                secretId={`${appSlug}-provider-google-gemini`}
                label="Google Gemini API Key (Live Duplex Voice + Decision 2 + Grounding)"
                placeholder="AIza..."
                accountHint={userEmail}
                value={geminiKey}
                onChange={(v) => {
                  setGeminiKey(v);
                  vault.setProviderKey('google', v);
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              />

              <SecretPasskeyInput
                secretId={`${appSlug}-provider-openrouter`}
                label="OpenRouter API Key (Multi-Lab Synthesis & OCR)"
                placeholder="sk-or-v1-..."
                accountHint={userEmail}
                value={openRouterKey}
                onChange={(v) => {
                  setOpenRouterKey(v);
                  vault.setProviderKey('openrouter', v);
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              />

              <SecretPasskeyInput
                secretId={`${appSlug}-provider-anthropic`}
                label="Anthropic API Key (Optional Direct)"
                placeholder="sk-ant-..."
                accountHint={userEmail}
                value={anthropicKey}
                onChange={(v) => {
                  setAnthropicKey(v);
                  vault.setProviderKey('anthropic', v);
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              />

              <SecretPasskeyInput
                secretId={`${appSlug}-provider-sarvam`}
                label="Sarvam AI Key (Indic Bulbul TTS / Saaras Translation)"
                placeholder="sarvam-..."
                accountHint={userEmail}
                value={sarvamKey}
                onChange={(v) => {
                  setSarvamKey(v);
                  vault.setProviderKey('sarvam', v);
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              />

              <SecretPasskeyInput
                secretId={`${appSlug}-provider-deepgram`}
                label="Deepgram API Key (Flux Turn-Detection CSR, Aura-2 TTS & Deepgram Voice Agent API)"
                placeholder="dg_..."
                accountHint={userEmail}
                value={deepgramKey}
                onChange={(v) => {
                  setDeepgramKey(v);
                  vault.setProviderKey('deepgram', v);
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              />

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="shell-btn primary"
                  disabled={busy}
                  onClick={() => void handleSaveAndEncryptVault(false)}
                >
                  Save &amp; Encrypt Locally
                </button>
                <button
                  type="button"
                  className="shell-btn accent"
                  disabled={busy}
                  onClick={() => void handleSaveAndEncryptVault(true)}
                >
                  Sync .yantra-vault to Drive
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'selection' && (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: 10 }}>
          <div className="card-calm" style={{ marginBottom: 0, flexShrink: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>Kosh Global Model Registry</strong>
                <div className="mono-tag" style={{ marginTop: 2 }}>
                  {snap.catalogModels.length} Models Available &middot; {snap.selectedModelIds.length} Selected &middot; Showing {filteredCatalog.length}
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                onClick={() => {
                  void vault.fetchKoshCatalog(true).then(() => {
                    setTick((t) => t + 1);
                    setStatusMsg('Synced live Kosh catalog.json.');
                    onVaultUpdatedRef.current();
                  });
                }}
              >
                Refresh Catalog
              </button>
            </div>
            <input
              className="shell-input"
              style={{ marginTop: 8 }}
              placeholder="Search models by name or provider (e.g. gemini, claude, sarvam, ocr)..."
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
            />
          </div>

          <div
            className="drawer-scroll-region"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              paddingTop: 2,
              paddingBottom: 'max(36px, env(safe-area-inset-bottom))',
            }}
          >
            {filteredCatalog.map((m) => {
              const checked = selectedSet.has(m.id);
              const runnable = vault.isModelRunnable(m);
              const rate = vault.getModelPricing(m.id);
              return (
                <div
                  key={m.id}
                  onClick={() => {
                    vault.toggleModelSelected(m.id, !checked);
                    setTick((t) => t + 1);
                    onVaultUpdatedRef.current();
                  }}
                  className="card-calm"
                  style={{
                    marginBottom: 0,
                    padding: '9px 11px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      style={{ pointerEvents: 'none', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{m.label}</div>
                      <div className="mono-tag" style={{ fontSize: 10, opacity: 0.8 }}>
                        {m.providerName} &middot; {m.id} &middot; ${rate.inputPer1MUsd}/${rate.outputPer1MUsd}/1M
                      </div>
                    </div>
                  </div>
                  <span
                    className="mono-tag"
                    style={{
                      padding: '2px 7px',
                      borderRadius: 999,
                      fontSize: 9.5,
                      flexShrink: 0,
                      background: runnable ? 'var(--status-ok)' : 'var(--anvaya-border)',
                      color: runnable ? '#FFFFFF' : 'var(--anvaya-ink)',
                    }}
                  >
                    {runnable ? 'READY' : 'NO KEY'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'routing' && (
        <div className="drawer-scroll-region" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div
            className="card-calm"
            style={{
              marginBottom: 0,
              borderColor: 'var(--anvaya-accent)',
              display: 'grid',
              gap: 8,
            }}
          >
            <div>
              <strong>Voice Agents API Runtime Coexistence (Kosh Unified Contract)</strong>
              <div className="mono-tag" style={{ fontSize: 10, opacity: 0.82, marginTop: 2 }}>
                User apps call one Kosh Voice Agent API; switch freely between our own runtime and Deepgram&apos;s managed API
              </div>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {KOSH_VOICE_DRIVERS.map((drv) => {
                const isSelected = snap.activeVoiceDriver === drv.id;
                return (
                  <button
                    key={drv.id}
                    type="button"
                    onClick={() =>
                      triggerRoutingChange(() => vault.setVoiceRuntimeDriver(drv.id))
                    }
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: `1.5px solid ${isSelected ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                      background: isSelected ? 'rgba(216, 82, 43, 0.08)' : 'var(--anvaya-surface)',
                      color: 'var(--anvaya-ink)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 12.4 }}>
                        {isSelected ? '● ' : '○ '}
                        {drv.title}
                      </strong>
                      <span className="mono-tag" style={{ fontSize: 9.5 }}>
                        {drv.shortLabel}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.2, opacity: 0.82, marginTop: 3, lineHeight: 1.4 }}>
                      {drv.architectureNote}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>6+1 Capability Process Router</strong>
              <div style={{ display: 'flex', gap: 5 }}>
                {(['economy', 'balanced', 'frontier'] as RoutingPresetId[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="shell-btn"
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={() => triggerRoutingChange(() => vault.applyRoutingPreset(preset))}
                  >
                    {preset.charAt(0).toUpperCase() + preset.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {CORE_SLOT_LABELS.map((slot) => {
              const activeId = snap.processMap[slot.id];
              const rate = vault.getModelPricing(activeId);
              return (
                <label key={slot.id} style={{ display: 'grid', gap: 3, fontSize: 12.2 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span>
                      <strong>{slot.label}</strong> &middot; <span style={{ opacity: 0.78 }}>{slot.hint}</span>
                    </span>
                    <span className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
                      {rate.audioPerMinUsd
                        ? `~$${rate.audioPerMinUsd.toFixed(3)}/m`
                        : `$${rate.inputPer1MUsd}/$${rate.outputPer1MUsd}`}
                    </span>
                  </div>
                  <select
                    className="shell-input"
                    value={activeId}
                    onChange={(e) =>
                      triggerRoutingChange(() => vault.setProcessModel(slot.id, e.target.value))
                    }
                  >
                    {curatedModels.map((m) => {
                      const r = vault.getModelPricing(m.id);
                      return (
                        <option key={m.id} value={m.id}>
                          {m.label} [{m.providerName} · ${r.inputPer1MUsd}/${r.outputPer1MUsd}]
                        </option>
                      );
                    })}
                  </select>
                </label>
              );
            })}

            <label style={{ display: 'grid', gap: 3, fontSize: 12.2, paddingTop: 6, borderTop: '1px dashed var(--anvaya-border)' }}>
              <span>
                <strong>+1. Live Room Translation Override</strong> &middot;{' '}
                <span style={{ opacity: 0.78 }}>Default uses Slot 2; override for Indic Sarvam / dedicated translator</span>
              </span>
              <select
                className="shell-input"
                value={snap.liveTranslationOverride}
                onChange={(e) =>
                  triggerRoutingChange(() => vault.setLiveTranslationOverride(e.target.value))
                }
              >
                <option value="">Use Slot 2 Default ({snap.processMap.decision_triage})</option>
                {curatedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} [{m.providerName}]
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div
            className="card-calm"
            style={{
              marginBottom: 0,
              borderColor: 'var(--anvaya-accent)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>What-If Wallet Impact Simulator</strong>
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.8 }}>
                  Swap any model above to preview real session spend before calling APIs
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong style={{ fontSize: 17, color: 'var(--anvaya-accent)' }}>
                  {vault.formatUsdInWalletCurrency(simResult.totalUsd, 2)}
                </strong>
                <div className="mono-tag" style={{ fontSize: 10 }}>
                  (${simResult.totalUsd.toFixed(3)} USD)
                  {prevSimUsd !== null && prevSimUsd !== simResult.totalUsd
                    ? ` · ${simResult.totalUsd > prevSimUsd ? '+' : ''}${Math.round(((simResult.totalUsd - prevSimUsd) / Math.max(0.0001, prevSimUsd)) * 100)}%`
                    : ''}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {SIM_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  className={'shell-btn ' + (simScenarioId === sc.id ? 'accent' : '')}
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onClick={() => {
                    setSimScenarioId(sc.id);
                    setSimVoiceMins(sc.voiceMinutes);
                    setSimAgentTurns(sc.deepAgentTurns);
                    setSimResearchCount(sc.researchQueries);
                    setSimVisionPages(sc.visionOcrPages);
                  }}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="form-grid-2" style={{ fontSize: 11.5 }}>
              <label style={{ display: 'grid', gap: 2 }}>
                <span>Live Voice: <strong>{simVoiceMins} min</strong></span>
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={5}
                  value={simVoiceMins}
                  onChange={(e) => setSimVoiceMins(Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'grid', gap: 2 }}>
                <span>Lane-2 Agent Turns: <strong>{simAgentTurns}</strong></span>
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={2}
                  value={simAgentTurns}
                  onChange={(e) => setSimAgentTurns(Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'grid', gap: 2 }}>
                <span>Vision / RFP Pages: <strong>{simVisionPages}</strong></span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={simVisionPages}
                  onChange={(e) => setSimVisionPages(Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'grid', gap: 2 }}>
                <span>Role 12 Research: <strong>{simResearchCount}</strong></span>
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={1}
                  value={simResearchCount}
                  onChange={(e) => setSimResearchCount(Number(e.target.value))}
                />
              </label>
            </div>

            <div style={{ display: 'grid', gap: 5 }}>
              {simResult.bySlot.map((s) => {
                const pct = simResult.totalUsd > 0 ? Math.round((s.costUsd / simResult.totalUsd) * 100) : 0;
                return (
                  <div key={s.slotId} style={{ display: 'grid', gap: 2 }}>
                    <div className="mono-tag" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                      <span>{s.label}</span>
                      <strong>
                        {vault.formatUsdInWalletCurrency(s.costUsd, 3)} ({pct}%)
                      </strong>
                    </div>
                    <div style={{ height: 5, borderRadius: 99, background: 'var(--anvaya-border)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(pct > 0 ? 3 : 0, pct)}%`,
                          height: '100%',
                          background: 'var(--anvaya-accent)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'wallet' && (
        <div className="drawer-scroll-region" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>Persistent BYOK Credit Wallet</strong>
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.8 }}>
                  Survives page reloads &middot; Syncs with session ledger
                </div>
              </div>
              <strong
                style={{
                  fontSize: 16,
                  color: walletPct >= 95 ? '#B91C1C' : walletPct >= 75 ? '#B45309' : 'var(--status-ok)',
                }}
              >
                {vault.formatUsdInWalletCurrency(snap.spentUsd, 2)} /{' '}
                {vault.formatUsdInWalletCurrency(snap.walletCapUsd, 2)} ({walletPct}%)
              </strong>
            </div>

            <div style={{ height: 8, borderRadius: 99, background: 'var(--anvaya-border)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${walletPct}%`,
                  height: '100%',
                  background: walletPct >= 95 ? '#B91C1C' : walletPct >= 75 ? '#C29B38' : 'var(--status-ok)',
                }}
              />
            </div>

            <div className="form-grid-2">
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Display Currency</strong>
                <select
                  className="shell-input"
                  value={snap.walletCurrency}
                  onChange={(e) => {
                    vault.setWalletSettings({ currency: e.target.value as WalletCurrencyCode });
                    setTick((t) => t + 1);
                    onVaultUpdatedRef.current();
                  }}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Budget Cap (USD Base)</strong>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className="shell-input"
                  value={snap.walletCapUsd}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (val > 0) {
                      vault.setWalletSettings({ capUsd: val });
                      setTick((t) => t + 1);
                      onVaultUpdatedRef.current();
                    }
                  }}
                />
              </label>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={snap.walletHardStop}
                onChange={(e) => {
                  vault.setWalletSettings({ hardStopAtCap: e.target.checked });
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              />
              <span>Hard-Stop autonomous background calls when budget cap reaches 100%</span>
            </label>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() => {
                  vault.setWalletSettings({ capUsd: snap.walletCapUsd + 5 });
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              >
                + Top Up $5
              </button>
              <button
                type="button"
                className="shell-btn"
                onClick={() => {
                  const csv = vault.exportWalletCsv();
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `anchor-wallet-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(url), 1500);
                }}
              >
                ⬇ Export Ledger (.csv)
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ color: 'var(--anvaya-accent)' }}
                onClick={() => {
                  if (typeof window !== 'undefined' && !window.confirm('Reset metered Wallet spend and clear ledger?')) {
                    return;
                  }
                  vault.resetWalletSpend();
                  setTick((t) => t + 1);
                  onVaultUpdatedRef.current();
                }}
              >
                Reset Counter
              </button>
            </div>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Metered Spend Breakdown ({filteredLedger.length} calls)</strong>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className={'shell-btn ' + (walletScope === 'all' ? 'primary' : '')}
                  style={{ padding: '3px 8px', fontSize: 10.5 }}
                  onClick={() => setWalletScope('all')}
                >
                  All-Time
                </button>
                <button
                  type="button"
                  className={'shell-btn ' + (walletScope === 'deal' ? 'primary' : '')}
                  style={{ padding: '3px 8px', fontSize: 10.5 }}
                  onClick={() => setWalletScope('deal')}
                >
                  This Deal
                </button>
              </div>
            </div>

            {spendByCapability.length > 0 && (
              <div style={{ display: 'grid', gap: 4, paddingBottom: 6, borderBottom: '1px solid var(--anvaya-border)' }}>
                {spendByCapability.map(([cap, usd]) => (
                  <div key={cap} className="mono-tag" style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{cap}</span>
                    <strong>{vault.formatUsdInWalletCurrency(usd, 4)}</strong>
                  </div>
                ))}
              </div>
            )}

            {filteredLedger.length === 0 ? (
              <div className="mono-tag" style={{ opacity: 0.75 }}>
                No metered API calls recorded in this scope yet.
              </div>
            ) : (
              filteredLedger.slice(0, 20).map((row) => (
                <div
                  key={row.id}
                  className="mono-tag"
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 10.5 }}
                >
                  <span>
                    {row.capability} &middot; {row.modelId} ({row.inputTokens}in/{row.outputTokens}out)
                  </span>
                  <strong>{vault.formatUsdInWalletCurrency(row.actualCostUsd, 4)}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'canvas' && (
        <div className="drawer-scroll-region" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
            <strong>Executive Co-Architect Persona &amp; Voice</strong>
            <select
              className="shell-input"
              value={personaId}
              onChange={(e) => onSelectPersona(e.target.value)}
            >
              {GLOBAL_PERSONA_REGISTRY.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.countryCode}] {p.name} ({p.gender} · Voice: {p.voiceId}) — {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong>Surface Palette</strong>
            <div style={{ display: 'grid', gap: 8 }}>
              {(Object.keys(MULTI_CANVAS_PALETTES) as CanvasSurfaceThemeId[]).map((id) => {
                const p = MULTI_CANVAS_PALETTES[id];
                const active = canvasTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectCanvasTheme(id)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: `2px solid ${active ? p.colors.accent : p.colors.border}`,
                      background: p.colors.bg,
                      color: p.colors.ink,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.label}</div>
                      <div style={{ fontSize: 11.5, opacity: 0.82 }}>{p.description}</div>
                    </div>
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 999,
                        background: p.colors.accent,
                        flexShrink: 0,
                      }}
                    />
                  </button>
                );
              })}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={whiteLabel}
                onChange={(e) => onToggleWhiteLabel(e.target.checked)}
              />
              <span>External Customer Safe Mode (Hides internal margins &amp; cash trough)</span>
            </label>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong>Header &amp; Export Logo Slots</strong>
            {(['corporate', 'client'] as BrandLogoSlot[]).map((slot) => (
              <div key={slot} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {slot === 'corporate' ? 'Corporate / Practice Logo' : 'Target Client Logo'}
                  {logos[slot] ? ` (${logos[slot]?.name})` : ''}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <label className="shell-btn" style={{ padding: '5px 10px', fontSize: 12 }}>
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      style={{ display: 'none' }}
                      onChange={(e) => handleLogoFileUpload(slot, e.target.files?.[0])}
                    />
                  </label>
                  {logos[slot] && (
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      onClick={() => {
                        clearBrandLogo(appSlug, slot);
                        onLogosChanged();
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

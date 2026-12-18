import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GLOBAL_PERSONA_REGISTRY } from '../platform/locale/geoVoiceLocale';
import { SecretPasskeyInput } from '../platform/ui/SecretPasskeyInput';
import type {
  DiscoveredDriveVault,
  KoshVaultBridge,
  ProcessSlotId,
} from '../platform/vault/koshVaultBridge';
import {
  clearBrandLogo,
  MULTI_CANVAS_PALETTES,
  saveBrandLogoDataUrl,
  type BrandLogoSlot,
  type CanvasSurfaceThemeId,
  type StoredBrandLogo,
} from '../platform/canvas/multiCanvasEngine';

export interface KoshVaultDrawerProps {
  appSlug: string;
  vault: KoshVaultBridge;
  googleAccessToken?: string;
  userEmail?: string;
  personaId: string;
  onSelectPersona: (id: string) => void;
  canvasTheme: CanvasSurfaceThemeId;
  onSelectCanvasTheme: (theme: CanvasSurfaceThemeId) => void;
  whiteLabel: boolean;
  onToggleWhiteLabel: (val: boolean) => void;
  logos: Partial<Record<BrandLogoSlot, StoredBrandLogo>>;
  onLogosChanged: () => void;
  onVaultUpdated: () => void;
}

const SLOT_LABELS: Array<{ id: ProcessSlotId; label: string; hint: string }> = [
  { id: 'live_voice', label: '1. Live Spoken Voice', hint: 'Real-time mic & speaker dialog with Vidur' },
  { id: 'decision_triage', label: '2. Parallel Decision Triage', hint: 'Fast turn stance & rubric checks' },
  { id: 'deep_synthesis', label: '3. Deep Executive Synthesis', hint: 'Vision flywheels & architectural advice' },
  { id: 'tts_briefing', label: '4. Briefing Narration', hint: 'Spoken executive walkthroughs' },
];

export const KoshVaultDrawer: React.FC<KoshVaultDrawerProps> = ({
  appSlug,
  vault,
  googleAccessToken,
  userEmail = 'architect@workspace',
  personaId,
  onSelectPersona,
  canvasTheme,
  onSelectCanvasTheme,
  whiteLabel,
  onToggleWhiteLabel,
  logos,
  onLogosChanged,
  onVaultUpdated,
}) => {
  const [tab, setTab] = useState<'vault' | 'selection' | 'routing' | 'canvas'>('vault');
  const [vaultPassphrase, setVaultPassphrase] = useState<string>('');
  const [showEditKeys, setShowEditKeys] = useState<boolean>(false);
  const [geminiKey, setGeminiKey] = useState<string>(() => vault.getProviderKey('google'));
  const [openRouterKey, setOpenRouterKey] = useState<string>(() => vault.getProviderKey('openrouter'));
  const [anthropicKey, setAnthropicKey] = useState<string>(() => vault.getProviderKey('anthropic'));
  const [sarvamKey, setSarvamKey] = useState<string>(() => vault.getProviderKey('sarvam'));
  const [driveVaults, setDriveVaults] = useState<DiscoveredDriveVault[]>(() =>
    vault.getCachedDriveVaults()
  );
  const [selectedDriveVaultId, setSelectedDriveVaultId] = useState<string>(
    () => vault.getCachedDriveVaults()[0]?.id || ''
  );
  const [modelFilter, setModelFilter] = useState<string>('');
  const [showAllModels, setShowAllModels] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [tick, setTick] = useState<number>(0);

  // Stable callback ref — prevents useEffect re-trigger loops when parent re-renders!
  const onVaultUpdatedRef = useRef(onVaultUpdated);
  onVaultUpdatedRef.current = onVaultUpdated;

  const snap = useMemo(() => {
    void tick;
    return vault.getSnapshot();
  }, [vault, tick]);

  // Run catalog fetch & automatic cloud vault discovery ONCE on drawer mount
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
    setTick((t) => t + 1);
    onVaultUpdatedRef.current();
  }

  async function handleScanDriveVaults(): Promise<DiscoveredDriveVault[]> {
    if (!googleAccessToken || googleAccessToken === 'sandbox-local-token') {
      setStatusMsg('Sign in with Google OAuth to scan your cloud YantraVault folder.');
      return [];
    }
    setBusy(true);
    setStatusMsg('Scanning Google Drive for .yantra-vault files...');
    try {
      const files = await vault.discoverDriveVaults(googleAccessToken);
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

      // Auto-discover Drive vault if user clicked Unlock directly before scanning!
      if (
        !targetVaultId &&
        googleAccessToken &&
        googleAccessToken !== 'sandbox-local-token'
      ) {
        currentList = await vault.discoverDriveVaults(googleAccessToken);
        setDriveVaults(currentList);
        if (currentList[0]) {
          targetVaultId = currentList[0].id;
          setSelectedDriveVaultId(targetVaultId);
        }
      }

      if (targetVaultId && googleAccessToken && googleAccessToken !== 'sandbox-local-token') {
        const meta = currentList.find((v) => v.id === targetVaultId);
        const labs = await vault.unlockDriveVaultFile(
          googleAccessToken,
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
      },
    });
    if (!vaultPassphrase.trim()) {
      notifyParentAndRefreshInputs();
      setStatusMsg('Keys active for this session! Add a master passphrase above if you want to save an encrypted .yantra-vault.');
      return;
    }
    setBusy(true);
    try {
      if (pushToDrive && googleAccessToken && googleAccessToken !== 'sandbox-local-token') {
        await vault.syncEncryptedVaultToDrive(googleAccessToken, vaultPassphrase, userEmail);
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
    return chosen.length > 0 ? chosen : snap.catalogModels.slice(0, 8);
  }, [snap.catalogModels, selectedSet]);

  const filteredCatalog = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    const list = !q
      ? snap.catalogModels
      : snap.catalogModels.filter(
          (m) =>
            m.label.toLowerCase().indexOf(q) >= 0 ||
            m.id.toLowerCase().indexOf(q) >= 0 ||
            m.providerName.toLowerCase().indexOf(q) >= 0
        );
    return showAllModels || q.length > 0 ? list : list.slice(0, 50);
  }, [snap.catalogModels, modelFilter, showAllModels]);

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'vault' ? 'primary' : '')}
          onClick={() => setTab('vault')}
        >
          1. Key Vault
        </button>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'selection' ? 'primary' : '')}
          onClick={() => setTab('selection')}
        >
          2. Kosh Models ({snap.selectedModelIds.length})
        </button>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'routing' ? 'primary' : '')}
          onClick={() => setTab('routing')}
        >
          3. Routing
        </button>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'canvas' ? 'primary' : '')}
          onClick={() => setTab('canvas')}
        >
          4. Theme &amp; Persona
        </button>
      </div>

      {statusMsg && (
        <div className="card-calm mono-tag" style={{ marginBottom: 0 }}>
          {statusMsg}
        </div>
      )}

      {tab === 'vault' && (
        <div style={{ display: 'grid', gap: 12 }}>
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
                label="Google Gemini API Key (Enables Live Voice with Vidur + Decision 2)"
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
                label="OpenRouter API Key (Multi-Lab Synthesis)"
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
                label="Anthropic API Key (Optional)"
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
                label="Sarvam AI Key (Optional Indic Audio/Text)"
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

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="shell-btn primary"
                  disabled={busy}
                  onClick={() => void handleSaveAndEncryptVault(false)}
                >
                  Save &amp; Encrypt Locally
                </button>
                {googleAccessToken && googleAccessToken !== 'sandbox-local-token' && (
                  <button
                    type="button"
                    className="shell-btn accent"
                    disabled={busy}
                    onClick={() => void handleSaveAndEncryptVault(true)}
                  >
                    Sync .yantra-vault to Drive
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'selection' && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="card-calm" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>Kosh Global Model Registry</strong>
                <div className="mono-tag" style={{ marginTop: 2 }}>
                  {snap.catalogModels.length} Models Available &middot; {snap.selectedModelIds.length} Selected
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
              placeholder="Search models by name or provider (e.g. gemini, claude, sarvam)..."
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gap: 6, maxHeight: 390, overflowY: 'auto' }}>
            {filteredCatalog.map((m) => {
              const checked = selectedSet.has(m.id);
              const runnable = vault.isModelRunnable(m);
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
                    padding: '8px 11px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      readOnly
                      style={{ pointerEvents: 'none' }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{m.label}</div>
                      <div className="mono-tag" style={{ fontSize: 10, opacity: 0.8 }}>
                        {m.providerName} &middot; {m.id}
                      </div>
                    </div>
                  </div>
                  <span
                    className="mono-tag"
                    style={{
                      padding: '2px 7px',
                      borderRadius: 999,
                      fontSize: 9.5,
                      background: runnable ? 'var(--status-ok)' : 'var(--anvaya-border)',
                      color: runnable ? '#FFFFFF' : 'var(--anvaya-ink)',
                    }}
                  >
                    {runnable ? 'READY' : 'NO KEY'}
                  </span>
                </div>
              );
            })}

            {!showAllModels && !modelFilter.trim() && snap.catalogModels.length > 50 && (
              <button
                type="button"
                className="shell-btn"
                onClick={() => setShowAllModels(true)}
              >
                Show All {snap.catalogModels.length} Kosh Models
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'routing' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong>4-Slot Capability Process Router</strong>
            {SLOT_LABELS.map((slot) => (
              <label key={slot.id} style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                <span>
                  <strong>{slot.label}</strong> &middot; <span style={{ opacity: 0.78 }}>{slot.hint}</span>
                </span>
                <select
                  className="shell-input"
                  value={snap.processMap[slot.id]}
                  onChange={(e) => {
                    vault.setProcessModel(slot.id, e.target.value);
                    setTick((t) => t + 1);
                    onVaultUpdatedRef.current();
                  }}
                >
                  {curatedModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} [{m.providerName}]
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Session Wallet Passbook</strong>
              <span className="mono-tag">
                Spent: ${snap.spentUsd.toFixed(5)} / ${snap.walletCapUsd.toFixed(2)}
              </span>
            </div>
            {snap.ledger.length === 0 ? (
              <div className="mono-tag" style={{ opacity: 0.75 }}>
                No metered API calls recorded in this session yet.
              </div>
            ) : (
              snap.ledger.slice(0, 8).map((row) => (
                <div
                  key={row.id}
                  className="mono-tag"
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}
                >
                  <span>
                    {row.capability} &middot; {row.modelId} ({row.durationMs}ms)
                  </span>
                  <strong>${row.actualCostUsd.toFixed(5)}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'canvas' && (
        <div style={{ display: 'grid', gap: 12 }}>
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
              <span>Client White-Label Mode (Hides internal margins &amp; cash trough)</span>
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

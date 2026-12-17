import React, { useEffect, useMemo, useState } from 'react';
import { INDIC_PERSONA_PRESETS } from '../platform/personas/agentPersonas';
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
  { id: 'live_voice', label: '1. Live Voice & Duplex Watch', hint: 'Bidirectional voice & 1-FPS vision' },
  { id: 'decision_triage', label: '2. Parallel Decision Triage', hint: 'Sub-200ms classification & rubrics' },
  { id: 'deep_synthesis', label: '3. Deep Executive Synthesis', hint: 'Vision flywheels & board narratives' },
  { id: 'tts_briefing', label: '4. Executive Briefing Audio', hint: 'Narrated spread walk-throughs' },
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
  const [geminiKey, setGeminiKey] = useState<string>(() => vault.getProviderKey('google'));
  const [openRouterKey, setOpenRouterKey] = useState<string>(() => vault.getProviderKey('openrouter'));
  const [anthropicKey, setAnthropicKey] = useState<string>(() => vault.getProviderKey('anthropic'));
  const [sarvamKey, setSarvamKey] = useState<string>(() => vault.getProviderKey('sarvam'));
  const [driveVaults, setDriveVaults] = useState<DiscoveredDriveVault[]>([]);
  const [selectedDriveVaultId, setSelectedDriveVaultId] = useState<string>('');
  const [modelFilter, setModelFilter] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [tick, setTick] = useState<number>(0);

  const snap = useMemo(() => {
    void tick;
    return vault.getSnapshot();
  }, [vault, tick]);

  useEffect(() => {
    void vault.fetchKoshCatalog(false).then(() => {
      setTick((t) => t + 1);
      onVaultUpdated();
    });
  }, [vault, onVaultUpdated]);

  function syncLocalInputsFromVault(): void {
    setGeminiKey(vault.getProviderKey('google'));
    setOpenRouterKey(vault.getProviderKey('openrouter'));
    setAnthropicKey(vault.getProviderKey('anthropic'));
    setSarvamKey(vault.getProviderKey('sarvam'));
    setTick((t) => t + 1);
    onVaultUpdated();
  }

  async function handleScanDriveVaults(): Promise<void> {
    if (!googleAccessToken || googleAccessToken === 'sandbox-local-token') {
      setStatusMsg('Sign in with Google OAuth to scan your cloud YantraVault folder.');
      return;
    }
    setBusy(true);
    setStatusMsg('Scanning Google Drive for .yantra-vault files...');
    try {
      const files = await vault.discoverDriveVaults(googleAccessToken);
      setDriveVaults(files);
      if (files[0]) setSelectedDriveVaultId(files[0].id);
      setStatusMsg(
        files.length > 0
          ? `Found ${files.length} cloud Key Vault file(s). Enter passphrase or tap Unlock with Passkey.`
          : 'No .yantra-vault file found in Google Drive yet. Save keys below to create one.'
      );
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Drive vault scan failed.');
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
    try {
      if (selectedDriveVaultId && googleAccessToken && googleAccessToken !== 'sandbox-local-token') {
        const meta = driveVaults.find((v) => v.id === selectedDriveVaultId);
        const labs = await vault.unlockDriveVaultFile(
          googleAccessToken,
          selectedDriveVaultId,
          meta?.name || 'cloud.yantra-vault',
          pass
        );
        syncLocalInputsFromVault();
        setStatusMsg(`Unlocked cloud vault (${labs.join(', ') || '0 keys'}).`);
      } else if (vault.hasLocalEncryptedVault()) {
        const labs = await vault.unlockLocalEncryptedVault(pass);
        syncLocalInputsFromVault();
        setStatusMsg(`Unlocked local encrypted vault (${labs.join(', ') || '0 keys'}).`);
      } else {
        setStatusMsg('No encrypted vault found yet—enter API keys below and tap Save & Encrypt.');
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
      syncLocalInputsFromVault();
      setStatusMsg('API keys active in runtime session memory (add a passphrase to persist an encrypted .yantra-vault).');
      return;
    }
    setBusy(true);
    try {
      if (pushToDrive && googleAccessToken && googleAccessToken !== 'sandbox-local-token') {
        await vault.syncEncryptedVaultToDrive(googleAccessToken, vaultPassphrase, userEmail);
        setStatusMsg('Encrypted 250k-PBKDF2 .yantra-vault synced to Google Drive (YantraVault).');
      } else {
        await vault.saveEncryptedVaultEnvelope(vaultPassphrase, userEmail);
        setStatusMsg('Saved AES-GCM-256 encrypted .yantra-vault locally on this device.');
      }
      syncLocalInputsFromVault();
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

  const curatedModels = useMemo(() => {
    const selectedSet = new Set(snap.selectedModelIds);
    const chosen = snap.catalogModels.filter((m) => selectedSet.has(m.id));
    return chosen.length > 0 ? chosen : snap.catalogModels;
  }, [snap.catalogModels, snap.selectedModelIds]);

  const filteredCatalog = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return snap.catalogModels;
    return snap.catalogModels.filter(
      (m) =>
        m.label.toLowerCase().indexOf(q) >= 0 ||
        m.id.toLowerCase().indexOf(q) >= 0 ||
        m.providerName.toLowerCase().indexOf(q) >= 0
    );
  }, [snap.catalogModels, modelFilter]);

  return (
    <div style={{ display: 'grid', gap: 13 }}>
      {/* Separated Tool-Level Tabs: Vault -> Kosh Model Selection -> Process Mapping -> Surface/Brand */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'vault' ? 'primary' : '')}
          onClick={() => setTab('vault')}
        >
          1. Key Vault &amp; Passkey
        </button>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'selection' ? 'primary' : '')}
          onClick={() => setTab('selection')}
        >
          2. Kosh Catalog ({snap.selectedModelIds.length})
        </button>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'routing' ? 'primary' : '')}
          onClick={() => setTab('routing')}
        >
          3. Process Map &amp; Wallet
        </button>
        <button
          type="button"
          className={'shell-btn ' + (tab === 'canvas' ? 'primary' : '')}
          onClick={() => setTab('canvas')}
        >
          4. Multi-Canvas &amp; Brand
        </button>
      </div>

      {statusMsg && (
        <div className="card-calm mono-tag" style={{ marginBottom: 0 }}>
          {statusMsg}
        </div>
      )}

      {tab === 'vault' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="card-calm" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>{snap.activeVaultName}</strong>
                <div className="mono-tag" style={{ marginTop: 3 }}>
                  Keyed Labs: {snap.configuredProviders.length > 0 ? snap.configuredProviders.join(', ') : 'None (Deterministic Engine Mode)'}
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                disabled={busy}
                onClick={() => void handleScanDriveVaults()}
              >
                Scan Drive .yantra-vault
              </button>
            </div>

            {driveVaults.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>Discovered Cloud Vaults</label>
                <select
                  className="shell-input"
                  style={{ marginTop: 4 }}
                  value={selectedDriveVaultId}
                  onChange={(e) => setSelectedDriveVaultId(e.target.value)}
                >
                  {driveVaults.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ marginTop: 10 }}>
              <SecretPasskeyInput
                secretId={`${appSlug}-vault-master-passphrase`}
                label="Key Vault Master Passphrase (.yantra-vault AES-GCM-256)"
                placeholder="Enter vault passphrase..."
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
                Unlock Encrypted Vault
              </button>
              <button
                type="button"
                className="shell-btn"
                onClick={() => {
                  vault.lockAndWipe();
                  syncLocalInputsFromVault();
                  setStatusMsg('Vault locked and keys wiped from runtime memory.');
                }}
              >
                Lock &amp; Wipe Memory
              </button>
            </div>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong style={{ fontSize: 13.5 }}>Provider API Keys (Eye Toggle + Biometric Passkey)</strong>

            <SecretPasskeyInput
              secretId={`${appSlug}-provider-google-gemini`}
              label="Google Gemini API Key (Live 1, Duplex 1, Decision 2, 2.5 Pro)"
              placeholder="AIza..."
              accountHint={userEmail}
              value={geminiKey}
              onChange={(v) => {
                setGeminiKey(v);
                vault.setProviderKey('google', v);
                setTick((t) => t + 1);
                onVaultUpdated();
              }}
            />

            <SecretPasskeyInput
              secretId={`${appSlug}-provider-openrouter`}
              label="OpenRouter API Key (Multi-Lab Synthesis Routing)"
              placeholder="sk-or-v1-..."
              accountHint={userEmail}
              value={openRouterKey}
              onChange={(v) => {
                setOpenRouterKey(v);
                vault.setProviderKey('openrouter', v);
                setTick((t) => t + 1);
                onVaultUpdated();
              }}
            />

            <SecretPasskeyInput
              secretId={`${appSlug}-provider-anthropic`}
              label="Anthropic API Key (Optional Direct Claude)"
              placeholder="sk-ant-..."
              accountHint={userEmail}
              value={anthropicKey}
              onChange={(v) => {
                setAnthropicKey(v);
                vault.setProviderKey('anthropic', v);
                setTick((t) => t + 1);
                onVaultUpdated();
              }}
            />

            <SecretPasskeyInput
              secretId={`${appSlug}-provider-sarvam`}
              label="Sarvam AI Key (Optional Multilingual Indic Audio/Text)"
              placeholder="sarvam-..."
              accountHint={userEmail}
              value={sarvamKey}
              onChange={(v) => {
                setSarvamKey(v);
                vault.setProviderKey('sarvam', v);
                setTick((t) => t + 1);
                onVaultUpdated();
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
                  Sync .yantra-vault to Google Drive
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'selection' && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="card-calm" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong>Kosh Global Model Registry</strong>
                <div className="mono-tag" style={{ marginTop: 2 }}>
                  Catalog: {snap.catalogVersion} &middot; {snap.catalogModels.length} Total &middot; {snap.selectedModelIds.length} Curated
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                onClick={() => {
                  void vault.fetchKoshCatalog(true).then(() => {
                    setTick((t) => t + 1);
                    setStatusMsg('Synced live Kosh catalog.json.');
                    onVaultUpdated();
                  });
                }}
              >
                Sync Live Kosh
              </button>
            </div>
            <input
              className="shell-input"
              style={{ marginTop: 8 }}
              placeholder="Filter Kosh models by name or provider..."
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gap: 6, maxHeight: 410, overflowY: 'auto' }}>
            {filteredCatalog.map((m) => {
              const checked = snap.selectedModelIds.indexOf(m.id) >= 0;
              const runnable = vault.isModelRunnable(m);
              return (
                <label
                  key={m.id}
                  className="card-calm"
                  style={{
                    marginBottom: 0,
                    padding: '9px 11px',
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
                      onChange={(e) => {
                        vault.toggleModelSelected(m.id, e.target.checked);
                        setTick((t) => t + 1);
                        onVaultUpdated();
                      }}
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
                    {runnable ? 'KEYED' : 'DRY-RUN'}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'routing' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong>4-Slot Capability Process Mapping (Scoped to Selected Kosh Models)</strong>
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
                    onVaultUpdated();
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
              <strong>Session Wallet &amp; Passbook</strong>
              <span className="mono-tag">
                Spent: ${snap.spentUsd.toFixed(5)} / Cap: ${snap.walletCapUsd.toFixed(2)}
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
          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong>Multi-Canvas Surface Palette</strong>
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
              <span>Client White-Label Mode (Hides internal margins, cash trough &amp; vendor accents)</span>
            </label>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
            <strong>Executive Co-Architect Persona</strong>
            <select
              className="shell-input"
              value={personaId}
              onChange={(e) => onSelectPersona(e.target.value)}
            >
              {INDIC_PERSONA_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.gender} &middot; {p.roleStyle}) — {p.inspiration}
                </option>
              ))}
            </select>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
            <strong>Header &amp; Export Logo Slots (Client-Side Storage)</strong>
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

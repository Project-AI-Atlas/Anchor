import React, { useRef, useState } from 'react';
import type { ShellAuthSession } from '../../platform/auth/gmaAuth';
import type { BrandLogoSlot, StoredBrandLogo } from '../../platform/canvas/multiCanvasEngine';
import type { DealViewMode } from '../../types/anchorProject';
import { PURSUIT_SCENARIOS } from '../../workflow/pursuitScenarios';
import type { PursuitStageStatus } from '../../workflow/pursuitTypes';
import { BrandMark } from '../BrandMark';
import { ViewportPopover } from './ViewportPopover';

export interface TopShellBarProps {
  session: ShellAuthSession;
  driveConnected: boolean;
  logos: Partial<Record<BrandLogoSlot, StoredBrandLogo>>;
  clientName: string;
  mandateTitle: string;
  activeScenarioId: string;
  pursuitVersionTag: string;
  stageStatus: PursuitStageStatus;
  dealViewMode: DealViewMode;
  onChangeDealViewMode: (mode: DealViewMode) => void;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  isDirty: boolean;
  lastSavedAt: string | null;
  onSaveCheckpoint: (customLabel?: string) => void;
  onSelectScenario: (scenarioId: string) => void;
  walletDisplaySpent: string;
  walletDisplayCap: string;
  walletPct: number;
  onOpenWallet: () => void;
  vaultUnlocked: boolean;
  vaultProviderCount: number;
  hasSavedVaultEnvelope: boolean;
  onOpenVault: () => void;
  onOpenRouting: () => void;
  catalogSkuCount: number;
  onOpenCatalog: () => void;
  activeMemoryCount: number;
  onOpenMemory: () => void;
  onOpenDealsDrawer: () => void;
  onOpenDiagnostics: () => void;
  onConnectDrive: () => void;
  onSignOut: () => void;
}

const STAGE_SHORT_META: Record<
  PursuitStageStatus,
  { short: string; bg: string; border: string; ink: string }
> = {
  discovery: { short: '1·DISCOVERY', bg: 'rgba(148,163,184,0.22)', border: '#94A3B8', ink: '#F8FAFC' },
  clarifying: { short: '2·CLARIFY', bg: 'rgba(245,158,11,0.25)', border: '#F59E0B', ink: '#FEF3C7' },
  req_frozen: { short: '3·FROZEN', bg: 'rgba(56,189,248,0.25)', border: '#38BDF8', ink: '#E0F2FE' },
  agents_running: { short: '4·WAVES', bg: 'rgba(59,130,246,0.30)', border: '#60A5FA', ink: '#DBEAFE' },
  principal_review: { short: '5·SYNC', bg: 'rgba(16,185,129,0.28)', border: '#34D399', ink: '#D1FAE5' },
  rework_in_progress: { short: '5B·REWORK', bg: 'rgba(239,68,68,0.32)', border: '#F87171', ink: '#FEE2E2' },
  proposal_finalized: { short: '6·FINAL', bg: 'rgba(34,197,94,0.36)', border: '#4ADE80', ink: '#DCFCE7' },
};

export const TopShellBar: React.FC<TopShellBarProps> = ({
  session,
  driveConnected,
  logos,
  clientName,
  mandateTitle,
  activeScenarioId,
  pursuitVersionTag,
  stageStatus,
  dealViewMode,
  onChangeDealViewMode,
  dockCollapsed,
  onToggleDock,
  isDirty,
  lastSavedAt,
  onSaveCheckpoint,
  onSelectScenario,
  walletDisplaySpent,
  walletDisplayCap,
  walletPct,
  onOpenWallet,
  vaultUnlocked,
  vaultProviderCount,
  hasSavedVaultEnvelope,
  onOpenVault,
  onOpenRouting,
  catalogSkuCount,
  onOpenCatalog,
  activeMemoryCount,
  onOpenMemory,
  onOpenDealsDrawer,
  onOpenDiagnostics,
  onConnectDrive,
  onSignOut,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'pursuit' | 'save' | 'account'>('none');
  const [checkpointDraft, setCheckpointDraft] = useState<string>('');

  const pursuitBtnRef = useRef<HTMLButtonElement>(null);
  const saveBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);

  const stageMeta = STAGE_SHORT_META[stageStatus];
  const shortVersion = pursuitVersionTag.replace(/^Pursuit-/i, '');

  return (
    <header className="top-shell-bar">
      {/* LEFT: Brand + Pursuit Picker + Compact Lifecycle/Version Chip */}
      <div className="top-shell-zone">
        <BrandMark
          title="Anchor"
          size="sm"
          inverted
          logoDataUrl={logos.corporate?.dataUrl}
          clientLogoDataUrl={logos.client?.dataUrl}
        />

        <button
          ref={pursuitBtnRef}
          type="button"
          className="stage-pill compact-pill"
          title={`${clientName} — ${mandateTitle}`}
          onClick={() => setOpenMenu((m) => (m === 'pursuit' ? 'none' : 'pursuit'))}
        >
          <span
            style={{
              maxWidth: 138,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'inline-block',
              verticalAlign: 'bottom',
            }}
          >
            {clientName}
          </span>{' '}
          ▾
        </button>

        <span
          className="mono-tag"
          style={{
            padding: '3px 8px',
            borderRadius: 999,
            fontSize: 10,
            fontWeight: 700,
            background: stageMeta.bg,
            border: `1px solid ${stageMeta.border}`,
            color: stageMeta.ink,
            whiteSpace: 'nowrap',
          }}
          title={`Lifecycle: ${stageStatus} · Version: ${pursuitVersionTag}`}
        >
          {stageMeta.short} &middot; {shortVersion}
        </span>
      </div>

      {/* CENTER: Compact 3-View Governance + 1-Tap Read/Review Mode Toggle */}
      <nav className="top-shell-zone" aria-label="View & Layout Mode">
        <div className="segmented-pill-group">
          {(
            [
              { id: 'external', label: 'External' },
              { id: 'internal', label: 'Internal' },
              { id: 'executive', label: 'Exec' },
            ] as Array<{ id: DealViewMode; label: string }>
          ).map((vm) => (
            <button
              key={vm.id}
              type="button"
              className={'segmented-pill ' + (dealViewMode === vm.id ? 'active' : '')}
              onClick={() => onChangeDealViewMode(vm.id)}
            >
              {vm.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={'stage-pill compact-pill ' + (dockCollapsed ? 'view-active' : '')}
          title={
            dockCollapsed
              ? 'Exit Review Mode and reopen Speaker & Running Commentary'
              : 'Hide Speaker Dock for Full-Width Read / Review Mode'
          }
          onClick={onToggleDock}
        >
          {dockCollapsed ? '▶ Show Speaker' : '◀ Review Mode'}
        </button>
      </nav>

      {/* RIGHT: Save, Wallet, Key Vault & Account/Sign-Out (Compact — Fits 100% Width!) */}
      <div className="top-shell-zone">
        <div style={{ display: 'inline-flex', gap: 1 }}>
          <button
            type="button"
            className={'stage-pill compact-pill ' + (isDirty ? 'save-dirty' : 'vault-unlocked')}
            title="Save Pursuit Checkpoint (Cmd/Ctrl + S)"
            onClick={() => onSaveCheckpoint()}
          >
            {isDirty ? '● Save' : lastSavedAt ? `✓ ${lastSavedAt}` : '✓ Save'}
          </button>
          <button
            ref={saveBtnRef}
            type="button"
            className="stage-pill compact-pill"
            style={{ padding: '4px 6px' }}
            title="Stamp Named Pursuit Checkpoint"
            onClick={() => setOpenMenu((m) => (m === 'save' ? 'none' : 'save'))}
          >
            ▾
          </button>
        </div>

        <button
          type="button"
          className={
            'stage-pill compact-pill ' +
            (walletPct >= 95 ? 'wallet-crit' : walletPct >= 75 ? 'wallet-warn' : '')
          }
          title="Open Persistent Multi-Currency BYOK Wallet"
          onClick={onOpenWallet}
        >
          💳 {walletDisplaySpent}/{walletDisplayCap}
        </button>

        <button
          type="button"
          className={'stage-pill compact-pill ' + (vaultUnlocked ? 'vault-unlocked' : 'vault-locked')}
          title="Open Kosh Encrypted Key Vault & Voice Agents API Router"
          onClick={onOpenVault}
        >
          {vaultUnlocked
            ? `● Vault (${vaultProviderCount})`
            : hasSavedVaultEnvelope
              ? '🔑 Vault'
              : '🔑 Unlock'}
        </button>

        <button
          ref={accountBtnRef}
          type="button"
          className="stage-pill compact-pill"
          style={{ borderColor: 'rgba(250, 248, 243, 0.45)', fontWeight: 700 }}
          title="Account, Voice Router, Catalog, Drive Sync & Sign Out"
          onClick={() => setOpenMenu((m) => (m === 'account' ? 'none' : 'account'))}
        >
          👤 {session.provider === 'sandbox' ? 'Local' : session.email.split('@')[0].slice(0, 10)} ▾
        </button>
      </div>

      {/* POPOVER 1: PURSUIT & SCENARIO SWITCHER */}
      <ViewportPopover
        isOpen={openMenu === 'pursuit'}
        onClose={() => setOpenMenu('none')}
        triggerRef={pursuitBtnRef}
        preferredAlign="left"
        width={345}
      >
        <div className="mono-tag" style={{ padding: '4px 8px', opacity: 0.72 }}>
          PHASE A.1 · PURSUIT SCENARIOS
        </div>
        {PURSUIT_SCENARIOS.map((sc) => {
          const isAct = sc.id === activeScenarioId;
          return (
            <button
              key={sc.id}
              type="button"
              className="popover-item-btn"
              onClick={() => {
                setOpenMenu('none');
                onSelectScenario(sc.id);
              }}
            >
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                  {isAct ? '● ' : ''}
                  {sc.title}
                </div>
                <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>{sc.subtitle}</div>
              </div>
            </button>
          );
        })}
        <div style={{ borderTop: '1px solid var(--anvaya-border)', margin: '4px 0' }} />
        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenDealsDrawer();
          }}
        >
          <span>📂 Cloud Google Drive Deals (.anchor.json)</span>
        </button>
      </ViewportPopover>

      {/* POPOVER 2: STAMP PURSUIT CHECKPOINT */}
      <ViewportPopover
        isOpen={openMenu === 'save'}
        onClose={() => setOpenMenu('none')}
        triggerRef={saveBtnRef}
        preferredAlign="right"
        width={285}
      >
        <div className="mono-tag" style={{ padding: '4px 6px', opacity: 0.75 }}>
          STAMP PURSUIT TIMELINE CHECKPOINT
        </div>
        <div style={{ display: 'flex', gap: 5, padding: '2px 4px' }}>
          <input
            className="shell-input"
            style={{ fontSize: 12, padding: '5px 8px' }}
            placeholder="e.g. Post-Clarification v0.2"
            value={checkpointDraft}
            onChange={(e) => setCheckpointDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && checkpointDraft.trim()) {
                onSaveCheckpoint(checkpointDraft.trim());
                setCheckpointDraft('');
                setOpenMenu('none');
              }
            }}
          />
          <button
            type="button"
            className="shell-btn accent"
            style={{ padding: '5px 9px', fontSize: 11.5 }}
            onClick={() => {
              onSaveCheckpoint(
                checkpointDraft.trim() ||
                  `Checkpoint ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              );
              setCheckpointDraft('');
              setOpenMenu('none');
            }}
          >
            Stamp
          </button>
        </div>
        {['Meeting 1 Strawman', 'Post-RFP Corrigendum #1', 'Pre-Principal Sign-Off'].map((p) => (
          <button
            key={p}
            type="button"
            className="popover-item-btn"
            onClick={() => {
              onSaveCheckpoint(p);
              setOpenMenu('none');
            }}
          >
            <span>📌 {p}</span>
          </button>
        ))}
      </ViewportPopover>

      {/* POPOVER 3: ACCOUNT, VOICE ROUTER, CATALOG & SIGN-OUT */}
      <ViewportPopover
        isOpen={openMenu === 'account'}
        onClose={() => setOpenMenu('none')}
        triggerRef={accountBtnRef}
        preferredAlign="right"
        width={290}
      >
        <div style={{ padding: '6px 10px', borderBottom: '1px solid var(--anvaya-border)' }}>
          <div style={{ fontWeight: 700, fontSize: 12.8 }}>{session.displayName}</div>
          <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.78 }}>
            {session.email} ({session.provider.toUpperCase()})
          </div>
        </div>

        {session.provider === 'google' && (
          <button
            type="button"
            className="popover-item-btn"
            onClick={() => {
              setOpenMenu('none');
              onConnectDrive();
            }}
          >
            <span>{driveConnected ? '✓ Google Drive Connected' : '☁ Connect Google Drive'}</span>
            <span className="mono-tag">{driveConnected ? 'ACTIVE' : 'AUTH'}</span>
          </button>
        )}

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenVault();
          }}
        >
          <span>🔑 Encrypted Key Vault (.yantra-vault)</span>
          <span className="mono-tag">{vaultUnlocked ? 'UNLOCKED' : 'OPEN'}</span>
        </button>

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenRouting();
          }}
        >
          <span>🎙 Voice Agents API &amp; 6+1 Kosh Router</span>
        </button>

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenCatalog();
          }}
        >
          <span>📦 Master Catalog Studio (Phase B Ref)</span>
          <span className="mono-tag">{catalogSkuCount} SKUs</span>
        </button>

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenMemory();
          }}
        >
          <span>🧠 Global &amp; Deal Memory Rules</span>
          <span className="mono-tag">{activeMemoryCount}</span>
        </button>

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenDiagnostics();
          }}
        >
          <span>🩺 System &amp; VAQI Voice Diagnostics</span>
        </button>

        <div style={{ borderTop: '1px solid var(--anvaya-border)', margin: '4px 0' }} />

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onSignOut();
          }}
        >
          <span style={{ color: 'var(--anvaya-accent)', fontWeight: 700 }}>
            🚪 Sign Out ({session.provider === 'sandbox' ? 'Switch Account' : 'Lock & Exit'})
          </span>
        </button>
      </ViewportPopover>
    </header>
  );
};

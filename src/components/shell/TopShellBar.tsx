import React, { useRef, useState } from 'react';
import type { ShellAuthSession } from '../../platform/auth/gmaAuth';
import type {
  BrandLogoSlot,
  CanvasSurfaceThemeId,
  StoredBrandLogo,
} from '../../platform/canvas/multiCanvasEngine';
import type { DealViewMode } from '../../types/anchorProject';
import { SAMPLE_TEMPLATE_SCENARIOS } from '../../workflow/pursuitScenarios';
import type { PursuitStageStatus } from '../../workflow/pursuitTypes';
import { BrandMark } from '../BrandMark';
import type { SavedLocalDealEntry } from '../studio/DealManagerDrawer';
import { ViewportPopover } from './ViewportPopover';

export interface TopShellBarProps {
  session: ShellAuthSession;
  canvasTheme: CanvasSurfaceThemeId;
  driveConnected: boolean;
  logos: Partial<Record<BrandLogoSlot, StoredBrandLogo>>;
  activeDealId: string;
  localDeals: SavedLocalDealEntry[];
  clientName: string;
  mandateTitle: string;
  pursuitVersionTag: string;
  stageStatus: PursuitStageStatus;
  canNavigateBack: boolean;
  backLabel: string;
  onNavigateHome: () => void;
  onNavigateBack: () => void;
  dealViewMode: DealViewMode;
  onChangeDealViewMode: (mode: DealViewMode) => void;
  isDirty: boolean;
  lastSavedAt: string | null;
  onSaveCheckpoint: (customLabel?: string) => void;
  onSelectLocalDeal: (dealId: string) => void;
  onCreateBlankDeal: () => void;
  onLoadSampleTemplate: (scenarioId: string) => void;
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

export const TopShellBar: React.FC<TopShellBarProps> = ({
  session,
  canvasTheme,
  driveConnected,
  logos,
  activeDealId,
  localDeals,
  clientName,
  mandateTitle,
  pursuitVersionTag,
  canNavigateBack,
  backLabel,
  onNavigateHome,
  onNavigateBack,
  dealViewMode,
  onChangeDealViewMode,
  isDirty,
  lastSavedAt,
  onSaveCheckpoint,
  onSelectLocalDeal,
  onCreateBlankDeal,
  onLoadSampleTemplate,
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
  const [showSampleTemplates, setShowSampleTemplates] = useState<boolean>(false);
  const [checkpointDraft, setCheckpointDraft] = useState<string>('');

  const pursuitBtnRef = useRef<HTMLButtonElement>(null);
  const saveBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);

  const isDarkTheme = canvasTheme === 'crucible';
  const shortVersion = pursuitVersionTag.replace(/^Pursuit-/i, '');

  return (
    <header className={'top-shell-bar ' + (isDarkTheme ? 'theme-dark' : 'theme-light')}>
      {/* LEFT: Clickable Home Logo + Safe In-App Back + Saved Deals Switcher */}
      <div className="top-shell-zone">
        <button
          type="button"
          className="brand-home-btn"
          title="Return to Deal Home (Stage 1 · Brief & Reqs)"
          onClick={() => {
            setOpenMenu('none');
            onNavigateHome();
          }}
        >
          <BrandMark
            title="ANCHOR"
            size="sm"
            inverted={isDarkTheme}
            logoDataUrl={logos.corporate?.dataUrl}
            clientLogoDataUrl={logos.client?.dataUrl}
          />
        </button>

        {canNavigateBack && (
          <button
            type="button"
            className="header-chip"
            style={{ fontWeight: 600 }}
            title={backLabel}
            onClick={() => {
              setOpenMenu('none');
              onNavigateBack();
            }}
          >
            ← Back
          </button>
        )}

        <button
          ref={pursuitBtnRef}
          type="button"
          className="header-chip"
          title={`${clientName} — ${mandateTitle}`}
          onClick={() => {
            setShowSampleTemplates(false);
            setOpenMenu((m) => (m === 'pursuit' ? 'none' : 'pursuit'));
          }}
        >
          <span
            style={{
              maxWidth: 155,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'inline-block',
              verticalAlign: 'bottom',
              fontWeight: 600,
            }}
          >
            {clientName}
          </span>
          <span className="mono-tag" style={{ opacity: 0.72, marginLeft: 5 }}>
            {shortVersion}
          </span>{' '}
          ▾
        </button>
      </div>

      {/* CENTER: Clean 3-View Governance */}
      <nav className="top-shell-zone" aria-label="View Governance">
        <div className="header-segmented">
          {(
            [
              { id: 'external', label: 'External' },
              { id: 'internal', label: 'Internal Ops' },
              { id: 'executive', label: 'Executive' },
            ] as Array<{ id: DealViewMode; label: string }>
          ).map((vm) => (
            <button
              key={vm.id}
              type="button"
              className={'header-seg-btn ' + (dealViewMode === vm.id ? 'active' : '')}
              onClick={() => onChangeDealViewMode(vm.id)}
            >
              {vm.label}
            </button>
          ))}
        </div>
      </nav>

      {/* RIGHT: Save, Wallet, Key Vault & Account */}
      <div className="top-shell-zone">
        <div style={{ display: 'inline-flex', gap: 2 }}>
          <button
            type="button"
            className={'header-chip ' + (isDirty ? 'chip-warn' : 'chip-ok')}
            title="Save Pursuit Checkpoint (Cmd/Ctrl + S)"
            onClick={() => onSaveCheckpoint()}
          >
            {isDirty ? '● Save' : lastSavedAt ? `✓ ${lastSavedAt}` : '✓ Saved'}
          </button>
          <button
            ref={saveBtnRef}
            type="button"
            className="header-chip"
            style={{ padding: '4px 7px' }}
            title="Stamp Named Pursuit Checkpoint"
            onClick={() => setOpenMenu((m) => (m === 'save' ? 'none' : 'save'))}
          >
            ▾
          </button>
        </div>

        <button
          type="button"
          className={'header-chip ' + (walletPct >= 90 ? 'chip-warn' : '')}
          title="Open Persistent Multi-Currency BYOK Wallet"
          onClick={onOpenWallet}
        >
          {walletDisplaySpent} / {walletDisplayCap}
        </button>

        <button
          type="button"
          className={'header-chip ' + (vaultUnlocked ? 'chip-ok' : 'chip-accent')}
          title="Open Kosh Encrypted Key Vault & Voice Agents API Router"
          onClick={onOpenVault}
        >
          {vaultUnlocked
            ? `● Vault (${vaultProviderCount})`
            : hasSavedVaultEnvelope
              ? '🔑 Vault'
              : '🔑 Unlock Vault'}
        </button>

        <button
          ref={accountBtnRef}
          type="button"
          className="header-chip"
          style={{ fontWeight: 700 }}
          title="Account, Kosh Router, Catalog, Drive Sync & Sign Out"
          onClick={() => setOpenMenu((m) => (m === 'account' ? 'none' : 'account'))}
        >
          {session.provider === 'sandbox' ? 'Local' : session.email.split('@')[0].slice(0, 12)} ▾
        </button>
      </div>

      {/* POPOVER 1: CLEAN REAL DEALS + NEW BLANK DEAL + TUCKED SAMPLE TEMPLATES */}
      <ViewportPopover
        isOpen={openMenu === 'pursuit'}
        onClose={() => setOpenMenu('none')}
        triggerRef={pursuitBtnRef}
        preferredAlign="left"
        width={335}
      >
        <button
          type="button"
          className="shell-btn accent"
          style={{ width: '100%', padding: '8px 10px', fontSize: 12.2 }}
          onClick={() => {
            setOpenMenu('none');
            onCreateBlankDeal();
          }}
        >
          + Start Brand-New Blank Deal
        </button>

        <div className="mono-tag" style={{ padding: '6px 8px 2px 8px', opacity: 0.72 }}>
          YOUR SAVED DEALS ({localDeals.length})
        </div>

        <div style={{ maxHeight: 210, overflowY: 'auto', display: 'grid', gap: 2 }}>
          {localDeals.map((d) => {
            const isAct = d.dealId === activeDealId;
            return (
              <button
                key={d.dealId}
                type="button"
                className="popover-item-btn"
                onClick={() => {
                  setOpenMenu('none');
                  onSelectLocalDeal(d.dealId);
                }}
              >
                <div style={{ textAlign: 'left', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 12.3 }}>
                    {isAct ? '● ' : ''}
                    {d.dealName}
                  </div>
                  <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.7 }}>
                    {d.pursuitVersionTag}
                    {d.advisorName ? ` · Agent: ${d.advisorName}` : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ borderTop: '1px solid var(--anvaya-border)', margin: '4px 0' }} />

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => {
            setOpenMenu('none');
            onOpenDealsDrawer();
          }}
        >
          <span>🗂 Manage, Rename &amp; Delete Deals</span>
        </button>

        <button
          type="button"
          className="popover-item-btn"
          onClick={() => setShowSampleTemplates((s) => !s)}
        >
          <span>{showSampleTemplates ? '▾ Hide Reference Sample Templates' : '▸ Load Reference Sample Template'}</span>
        </button>

        {showSampleTemplates && (
          <div style={{ paddingLeft: 6, display: 'grid', gap: 2 }}>
            {SAMPLE_TEMPLATE_SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className="popover-item-btn"
                style={{ padding: '6px 8px' }}
                onClick={() => {
                  setOpenMenu('none');
                  setShowSampleTemplates(false);
                  onLoadSampleTemplate(sc.id);
                }}
              >
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: 11.8 }}>{sc.shortBadge}</div>
                  <div style={{ fontSize: 10.4, opacity: 0.72 }}>{sc.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </ViewportPopover>

      {/* POPOVER 2: STAMP CHECKPOINT */}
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

      {/* POPOVER 3: ACCOUNT, KOSH ROUTER, CATALOG & SIGN-OUT */}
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
          <span>🎙 Kosh Voice Agents API &amp; 6+1 Router</span>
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

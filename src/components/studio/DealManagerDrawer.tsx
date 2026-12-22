import React, { useState } from 'react';
import type { DriveDealSummary } from '../../types/anchorProject';
import { SAMPLE_TEMPLATE_SCENARIOS } from '../../workflow/pursuitScenarios';
import type { PursuitBranchPayload } from '../../workflow/pursuitTypes';

export interface SavedLocalDealEntry {
  dealId: string;
  dealName: string;
  scenarioId: string;
  advisorName?: string;
  updatedAt: string;
  pursuitVersionTag: string;
  branchCount: number;
}

export interface DealManagerDrawerProps {
  activeDealId: string;
  localDeals: SavedLocalDealEntry[];
  activeBranches: PursuitBranchPayload[];
  activeBranchId: string;
  driveConnected: boolean;
  driveDeals: DriveDealSummary[];
  driveStatus: string;
  onSelectLocalDeal: (dealId: string) => void;
  onCreateBlankDeal: (customName?: string) => void;
  onCreateDealFromTemplate: (scenarioId: string, customName?: string) => void;
  onRenameLocalDeal: (dealId: string, newName: string) => void;
  onDeleteLocalDeal: (dealId: string) => void;
  onPurgeOtherLocalDeals: () => void;
  onSwitchBranch: (branchId: string) => void;
  onDeleteBranch: (branchId: string) => void;
  onRefreshDriveDeals: () => void;
  onTrashDriveDeal: (fileId: string) => void;
}

export const DealManagerDrawer: React.FC<DealManagerDrawerProps> = ({
  activeDealId,
  localDeals,
  activeBranches,
  activeBranchId,
  driveConnected,
  driveDeals,
  driveStatus,
  onSelectLocalDeal,
  onCreateBlankDeal,
  onCreateDealFromTemplate,
  onRenameLocalDeal,
  onDeleteLocalDeal,
  onPurgeOtherLocalDeals,
  onSwitchBranch,
  onDeleteBranch,
  onRefreshDriveDeals,
  onTrashDriveDeal,
}) => {
  const [newDealName, setNewDealName] = useState<string>('');
  const [showTemplates, setShowTemplates] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    SAMPLE_TEMPLATE_SCENARIOS[0]?.id || 'sovereign_dc_mission'
  );
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmDeleteDealId, setConfirmDeleteDealId] = useState<string | null>(null);
  const [confirmPurgeOthers, setConfirmPurgeOthers] = useState<boolean>(false);

  return (
    <div className="drawer-scroll-region" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
      {/* 1. START A CLEAN BLANK DEAL (DEFAULT PRIMARY ACTION) */}
      <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
        <div>
          <strong style={{ fontSize: 13.5 }}>Start a Brand-New Blank Deal</strong>
          <div style={{ fontSize: 11.2, opacity: 0.78, marginTop: 2 }}>
            Zero pre-populated requirements or archetype assumptions — inherits your chosen Principal Agent.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="shell-input"
            style={{ flex: 1 }}
            placeholder="Client / Deal Name (optional, e.g. National Grid AI)"
            value={newDealName}
            onChange={(e) => setNewDealName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onCreateBlankDeal(newDealName.trim() || undefined);
                setNewDealName('');
              }
            }}
          />
          <button
            type="button"
            className="shell-btn accent"
            onClick={() => {
              onCreateBlankDeal(newDealName.trim() || undefined);
              setNewDealName('');
            }}
          >
            + New Blank Deal
          </button>
        </div>

        <div style={{ paddingTop: 4, borderTop: '1px dashed var(--anvaya-border)' }}>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 8px', fontSize: 10.8 }}
            onClick={() => setShowTemplates((s) => !s)}
          >
            {showTemplates ? '▾ Hide Sample Templates' : '▸ Or Load a Reference Sample Template'}
          </button>

          {showTemplates && (
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <select
                className="shell-input"
                style={{ flex: 1, fontSize: 11.8 }}
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
              >
                {SAMPLE_TEMPLATE_SCENARIOS.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() => {
                  onCreateDealFromTemplate(selectedTemplateId, newDealName.trim() || undefined);
                  setNewDealName('');
                  setShowTemplates(false);
                }}
              >
                Load Sample
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. SAVED LOCAL DEALS (BROWSER INDEXEDDB) WITH RENAME & DELETE */}
      <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 13.5 }}>Your Saved Local Deals ({localDeals.length})</strong>
          {localDeals.length > 1 ? (
            confirmPurgeOthers ? (
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="shell-btn accent"
                  style={{ padding: '2px 8px', fontSize: 10.2 }}
                  onClick={() => {
                    onPurgeOtherLocalDeals();
                    setConfirmPurgeOthers(false);
                  }}
                >
                  Confirm Clear {localDeals.length - 1} Old Deal(s)
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '2px 7px', fontSize: 10.2 }}
                  onClick={() => setConfirmPurgeOthers(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '2px 8px', fontSize: 10.2, color: 'var(--anvaya-accent)' }}
                onClick={() => setConfirmPurgeOthers(true)}
              >
                🧹 Clear {localDeals.length - 1} Old Deal(s)
              </button>
            )
          ) : (
            <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.72 }}>
              Single active deal
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          {localDeals.map((d) => {
            const isActive = d.dealId === activeDealId;
            const isRenaming = renamingId === d.dealId;
            const isConfirming = confirmDeleteDealId === d.dealId;

            return (
              <div
                key={d.dealId}
                style={{
                  padding: '9px 10px',
                  borderRadius: 9,
                  border: `1.5px solid ${isActive ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                  background: 'var(--anvaya-surface)',
                  display: 'grid',
                  gap: 6,
                }}
              >
                {isRenaming ? (
                  <div style={{ display: 'flex', gap: 5 }}>
                    <input
                      className="shell-input"
                      style={{ fontSize: 12, padding: '4px 8px' }}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && renameDraft.trim()) {
                          onRenameLocalDeal(d.dealId, renameDraft.trim());
                          setRenamingId(null);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="shell-btn primary"
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={() => {
                        if (renameDraft.trim()) {
                          onRenameLocalDeal(d.dealId, renameDraft.trim());
                        }
                        setRenamingId(null);
                      }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={() => setRenamingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 12.6 }}>
                        {isActive ? '● ' : ''}
                        {d.dealName}
                      </div>
                      <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.72 }}>
                        {d.pursuitVersionTag}
                        {d.advisorName ? ` · Agent: ${d.advisorName}` : ''} · {d.branchCount} branch{d.branchCount > 1 ? 'es' : ''} · {d.updatedAt.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {!isActive && (
                        <button
                          type="button"
                          className="shell-btn primary"
                          style={{ padding: '3px 8px', fontSize: 10.5 }}
                          onClick={() => onSelectLocalDeal(d.dealId)}
                        >
                          Open
                        </button>
                      )}
                      <button
                        type="button"
                        className="shell-btn"
                        style={{ padding: '3px 7px', fontSize: 10.5 }}
                        onClick={() => {
                          setRenamingId(d.dealId);
                          setRenameDraft(d.dealName);
                          setConfirmDeleteDealId(null);
                        }}
                      >
                        Rename
                      </button>
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            className="shell-btn accent"
                            style={{ padding: '3px 8px', fontSize: 10.5 }}
                            onClick={() => {
                              onDeleteLocalDeal(d.dealId);
                              setConfirmDeleteDealId(null);
                            }}
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            className="shell-btn"
                            style={{ padding: '3px 7px', fontSize: 10.5 }}
                            onClick={() => setConfirmDeleteDealId(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="shell-btn"
                          style={{ padding: '3px 8px', fontSize: 10.5, color: 'var(--anvaya-accent)' }}
                          onClick={() => setConfirmDeleteDealId(d.dealId)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. ACTIVE DEAL PARALLEL BID BRANCHES */}
      <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
        <strong style={{ fontSize: 13.5 }}>Active Deal Branches ({activeBranches.length})</strong>
        <div style={{ display: 'grid', gap: 6 }}>
          {activeBranches.map((b) => {
            const isAct = b.branchId === activeBranchId;
            return (
              <div
                key={b.branchId}
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: `1px solid ${isAct ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                  background: 'var(--anvaya-surface)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div>
                  <strong style={{ fontSize: 12.2 }}>
                    {isAct ? '● ' : ''}
                    {b.branchLabel}
                  </strong>
                  <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.72 }}>
                    {b.pursuitVersionTag} · {b.stageStatus}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5 }}>
                  {!isAct && (
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '3px 8px', fontSize: 10.5 }}
                      onClick={() => onSwitchBranch(b.branchId)}
                    >
                      Switch
                    </button>
                  )}
                  {activeBranches.length > 1 && (
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '3px 8px', fontSize: 10.5, color: 'var(--anvaya-accent)' }}
                      onClick={() => onDeleteBranch(b.branchId)}
                    >
                      Delete Branch
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. CLOUD GOOGLE DRIVE DEALS (.anchor.json) */}
      <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 13.5 }}>Cloud Google Drive Deals ({driveDeals.length})</strong>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 8px', fontSize: 10.5 }}
            onClick={onRefreshDriveDeals}
          >
            {driveConnected ? '↻ Refresh Drive' : '☁ Connect Drive'}
          </button>
        </div>
        {driveStatus && <div className="mono-tag" style={{ fontSize: 10.5 }}>{driveStatus}</div>}
        {driveDeals.length === 0 ? (
          <div className="mono-tag" style={{ fontSize: 10.8, opacity: 0.75 }}>
            {driveConnected
              ? 'No cloud .anchor.json files found in your configured Drive deals folder.'
              : 'Connect Google Drive to view or trash saved cloud .anchor.json deals.'}
          </div>
        ) : (
          driveDeals.map((d) => (
            <div
              key={d.fileId}
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--anvaya-surface)',
                border: '1px solid var(--anvaya-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div>
                <strong style={{ fontSize: 12.2 }}>{d.name}</strong>
                <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.72 }}>
                  {d.modifiedTime}
                </div>
              </div>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.5, color: 'var(--anvaya-accent)' }}
                onClick={() => onTrashDriveDeal(d.fileId)}
              >
                Trash
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

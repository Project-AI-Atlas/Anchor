import React from 'react';
import {
  STARTER_ANCHOR_PLAYBOOK,
  type AnchorPlaybookRule,
  type AnchorPlaybookSet,
  type PlaybookDomain,
} from '../../workflow/playbooksEngine';

export interface PlaybooksModalProps {
  isOpen: boolean;
  playbook: AnchorPlaybookSet;
  onUpdatePlaybook: (next: AnchorPlaybookSet) => void;
  onClose: () => void;
}

const DOMAIN_LABEL: Record<PlaybookDomain, string> = {
  sizing_governance: 'Sizing & PUE Governance',
  physical_layout: 'Physical Layout & Campus Land',
  network_cabling: 'Network & Cabling Rules',
  mdc_thermal: 'MDC & ASHRAE Thermal',
  electrical_civil: 'Electrical & Seismic Civil',
};

export const PlaybooksModal: React.FC<PlaybooksModalProps> = ({
  isOpen,
  playbook,
  onUpdatePlaybook,
  onClose,
}) => {
  if (!isOpen) return null;

  const updateRule = (ruleId: string, patch: Partial<AnchorPlaybookRule>) => {
    const nextRules = playbook.rules.map((r) =>
      r.ruleId === ruleId
        ? { ...r, ...patch, sourceTag: 'USER_MODIFIED' as const }
        : r
    );
    onUpdatePlaybook({
      ...playbook,
      updatedAt: new Date().toISOString(),
      rules: nextRules,
    });
  };

  return (
    <div
      className="drawer-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel" style={{ width: 'min(760px, 95vw)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <strong style={{ fontSize: 16 }}>📘 Engineering Playbooks &amp; Design Rules</strong>
            <div style={{ fontSize: 11.8, opacity: 0.78, marginTop: 2 }}>
              Precedence: <strong>1. User-Locked Deal Input</strong> → <strong>2. Active Playbook Rule</strong>. Zero hidden constants in engine code.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="shell-btn"
              onClick={() =>
                onUpdatePlaybook(
                  JSON.parse(JSON.stringify(STARTER_ANCHOR_PLAYBOOK)) as AnchorPlaybookSet
                )
              }
            >
              ↺ Reset OEM Defaults
            </button>
            <button type="button" className="shell-btn primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 10, overflowY: 'auto', paddingRight: 2 }}>
          {playbook.rules.map((rule) => (
            <div
              key={rule.ruleId}
              className="visual-panel-card"
              style={{
                gap: 6,
                opacity: rule.enabled ? 1 : 0.6,
                borderColor: rule.sourceTag === 'USER_MODIFIED' ? 'var(--anvaya-accent)' : 'var(--anvaya-border)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => updateRule(rule.ruleId, { enabled: e.target.checked })}
                  />
                  <span className="mono-tag" style={{ fontWeight: 700, color: 'var(--anvaya-accent)' }}>
                    {rule.ruleId}
                  </span>
                  <strong style={{ fontSize: 13 }}>{rule.title}</strong>
                  <span
                    className="mono-tag"
                    style={{
                      fontSize: 9.2,
                      padding: '1px 6px',
                      borderRadius: 99,
                      background: 'var(--anvaya-bg)',
                      border: '1px solid var(--anvaya-border)',
                    }}
                  >
                    {DOMAIN_LABEL[rule.domain]}
                  </span>
                </div>

                <span
                  className="mono-tag"
                  style={{
                    fontSize: 9.2,
                    padding: '1px 6px',
                    borderRadius: 99,
                    fontWeight: 700,
                    background: rule.sourceTag === 'USER_MODIFIED' ? '#DCFCE7' : '#F1F5F9',
                    color: rule.sourceTag === 'USER_MODIFIED' ? '#166534' : '#475569',
                  }}
                >
                  {rule.sourceTag === 'USER_MODIFIED' ? 'USER MODIFIED' : 'OEM PLAYBOOK'}
                </span>
              </div>

              <div style={{ fontSize: 11.8, lineHeight: 1.45, opacity: 0.84 }}>
                {rule.description}
              </div>

              {rule.numericValue !== undefined && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                  <span className="mono-tag" style={{ fontSize: 10.5, fontWeight: 700 }}>
                    Threshold:
                  </span>
                  <input
                    type="number"
                    className="shell-input"
                    style={{ width: 92, padding: '3px 7px', fontSize: 11.8 }}
                    min={rule.numericMin}
                    max={rule.numericMax}
                    step={rule.numericStep}
                    disabled={!rule.enabled}
                    value={rule.numericValue}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) updateRule(rule.ruleId, { numericValue: v });
                    }}
                  />
                  <span className="mono-tag" style={{ fontSize: 10.5, opacity: 0.8 }}>
                    {rule.numericUnit}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

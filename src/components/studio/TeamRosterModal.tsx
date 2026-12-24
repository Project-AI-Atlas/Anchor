import React from 'react';
import {
  GEMINI_LIVE_VOICES,
  ORDERED_SPECIALIST_IDS,
  resolveSpecialistHumanName,
  resolveSpecialistSarvamSpeaker,
  SARVAM_BULBUL_SPEAKERS,
  SPECIALIST_VOICE_PROFILES,
  type SpecialistRosterOverride,
  type SpecialistRosterOverrideMap,
} from '../../platform/personas/specialistVoicePersonas';
import type { SpecialistAgentId } from '../../workflow/pursuitTypes';

export interface TeamRosterModalProps {
  isOpen: boolean;
  principalName: string;
  principalVoiceId: string;
  countryCode: string;
  voiceEngine: 'gemini_live' | 'sarvam_bulbul';
  hasSarvamKey: boolean;
  overrides: SpecialistRosterOverrideMap;
  activeVoiceSpecialistId: SpecialistAgentId | null;
  onChangeVoiceEngine: (engine: 'gemini_live' | 'sarvam_bulbul') => void;
  onUpdateOverride: (agentId: SpecialistAgentId, patch: Partial<SpecialistRosterOverride>) => void;
  onResetAllOverrides: () => void;
  onHandoffToSpecialist: (agentId: SpecialistAgentId) => void;
  onClose: () => void;
}

export const TeamRosterModal: React.FC<TeamRosterModalProps> = ({
  isOpen,
  principalName,
  principalVoiceId,
  countryCode,
  voiceEngine,
  hasSarvamKey,
  overrides,
  activeVoiceSpecialistId,
  onChangeVoiceEngine,
  onUpdateOverride,
  onResetAllOverrides,
  onHandoffToSpecialist,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="drawer-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel" style={{ width: 'min(860px, 96vw)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 16 }}>👥 Specialist Team Roster &amp; Voice Fingerprints</strong>
            <div style={{ fontSize: 11.8, opacity: 0.78, marginTop: 2 }}>
              Lead Principal Architect: <strong>{principalName}</strong> ({principalVoiceId}) &middot; Dual-socket warm baton handoff pre-connects the specialist while {principalName} introduces them by name.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="shell-btn" onClick={onResetAllOverrides}>
              ↺ Reset Names &amp; Voices
            </button>
            <button type="button" className="shell-btn primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>

        {/* Per-Deal Voice Engine Selector: Gemini Live Native en-IN vs Sarvam Bulbul v3 Hybrid */}
        <div
          className="visual-panel-card"
          style={{
            gap: 8,
            background: 'var(--anvaya-bg)',
            borderColor: voiceEngine === 'sarvam_bulbul' ? 'var(--anvaya-accent)' : 'var(--anvaya-border)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 12.8 }}>Voice Synthesis Engine for This Deal</strong>
              <div style={{ fontSize: 11.2, opacity: 0.8 }}>
                Gemini Live gives ~350 ms native duplex barge-in with en-IN accent lock; Sarvam Bulbul v3 adds richer Indian regional voices per specialist.
              </div>
            </div>
            <div style={{ display: 'inline-flex', gap: 5 }}>
              <button
                type="button"
                className={'shell-btn ' + (voiceEngine === 'gemini_live' ? 'primary' : '')}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => onChangeVoiceEngine('gemini_live')}
              >
                Gemini Live Native (en-IN)
              </button>
              <button
                type="button"
                className={'shell-btn ' + (voiceEngine === 'sarvam_bulbul' ? 'accent' : '')}
                style={{ padding: '4px 10px', fontSize: 11 }}
                disabled={!hasSarvamKey}
                title={
                  hasSarvamKey
                    ? 'Use Sarvam Bulbul v3 Indian speakers on top of Gemini Live intelligence'
                    : 'Add your Sarvam API key in 🔑 Vault to enable Sarvam Bulbul v3 Hybrid voices'
                }
                onClick={() => onChangeVoiceEngine('sarvam_bulbul')}
              >
                Sarvam Bulbul v3 Hybrid {hasSarvamKey ? '' : '(Add Key in Vault)'}
              </button>
            </div>
          </div>
        </div>

        {/* 11-Specialist Named Roster Grid */}
        <div style={{ display: 'grid', gap: 8, overflowY: 'auto', paddingRight: 2 }}>
          {ORDERED_SPECIALIST_IDS.map((agentId) => {
            const sp = SPECIALIST_VOICE_PROFILES[agentId];
            const ov = overrides[agentId] || {};
            const effectiveName = resolveSpecialistHumanName(
              agentId,
              countryCode,
              principalName,
              overrides
            );
            const effectiveVoice = ov.voiceId || sp.preferredVoiceId;
            const effectiveSarvam = resolveSpecialistSarvamSpeaker(agentId, overrides);
            const isLive = activeVoiceSpecialistId === agentId;

            return (
              <div
                key={agentId}
                className="visual-panel-card"
                style={{
                  gap: 6,
                  borderColor: isLive ? 'var(--anvaya-accent)' : 'var(--anvaya-border)',
                  background: isLive ? '#FFF7ED' : 'var(--anvaya-surface)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <span className="mono-tag" style={{ fontWeight: 700, color: 'var(--anvaya-accent)' }}>
                      {sp.wbsCode}
                    </span>
                    <strong style={{ fontSize: 13.5 }}>{effectiveName}</strong>
                    <span style={{ fontSize: 12, opacity: 0.82 }}>&middot; {sp.title}</span>
                    {sp.optionalByDefault && (
                      <span
                        className="mono-tag"
                        style={{
                          fontSize: 9,
                          padding: '1px 6px',
                          borderRadius: 99,
                          background: '#F1F5F9',
                          color: '#475569',
                        }}
                      >
                        OPT-IN
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className={'shell-btn ' + (isLive ? 'primary' : 'accent')}
                    style={{ padding: '3px 9px', fontSize: 10.6 }}
                    onClick={() => {
                      onHandoffToSpecialist(agentId);
                      onClose();
                    }}
                  >
                    {isLive ? `🎙 Live w/ ${effectiveName}` : `🎙 Talk to ${effectiveName}`}
                  </button>
                </div>

                <div style={{ fontSize: 11.4, opacity: 0.84, lineHeight: 1.4 }}>
                  <strong>Fingerprint:</strong> {sp.fingerprint.pace} · {sp.fingerprint.cadence} ·{' '}
                  <em>{ov.temperament || sp.fingerprint.temperament}</em>
                </div>

                <div className="intake-form-grid" style={{ marginTop: 2 }}>
                  <label className="intake-field">
                    <span>First Name</span>
                    <input
                      className="shell-input"
                      style={{ padding: '3px 7px', fontSize: 11.5 }}
                      value={ov.customName ?? effectiveName}
                      onChange={(e) => onUpdateOverride(agentId, { customName: e.target.value })}
                    />
                  </label>

                  <label className="intake-field">
                    <span>Gemini Live Voice</span>
                    <select
                      className="shell-input"
                      style={{ padding: '3px 7px', fontSize: 11.5 }}
                      value={effectiveVoice}
                      onChange={(e) => onUpdateOverride(agentId, { voiceId: e.target.value })}
                    >
                      {GEMINI_LIVE_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="intake-field">
                    <span>Sarvam Bulbul v3 Speaker</span>
                    <select
                      className="shell-input"
                      style={{ padding: '3px 7px', fontSize: 11.5 }}
                      value={effectiveSarvam}
                      onChange={(e) => onUpdateOverride(agentId, { sarvamSpeaker: e.target.value })}
                    >
                      {SARVAM_BULBUL_SPEAKERS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

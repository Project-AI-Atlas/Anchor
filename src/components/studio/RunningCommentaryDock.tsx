import React, { useMemo, useState } from 'react';
import type { DealAdvisorProfileConfig, GeoLocaleProfile } from '../../platform/locale/geoVoiceLocale';
import type {
  LiveSessionSnapshot,
  LiveTranscriptTurn,
} from '../../platform/models/liveVoiceAdapter';
import type { AgentPersonaConfig } from '../../platform/personas/agentPersonas';
import type { CommentaryEntry } from '../../workflow/pursuitTypes';

export interface RunningCommentaryDockProps {
  persona: AgentPersonaConfig;
  activeGeo: GeoLocaleProfile;
  advisorCfg: DealAdvisorProfileConfig;
  effectiveBcp47: string;
  onOpenAdvisorModal: () => void;
  vaultHasGoogleKey: boolean;
  hasSavedVaultEnvelope: boolean;
  vaultKeyPromptVisible: boolean;
  onDismissVaultPromptAndOpenVault: () => void;
  liveSnap: LiveSessionSnapshot | null;
  micBarDomRef: React.RefObject<HTMLDivElement | null>;
  onConnectVoice: (startListening: boolean, allowBrowserFallback?: boolean) => void;
  onPauseOrResumeVoice: () => void;
  onToggleMic: () => void;
  onDisconnectVoice: () => void;
  onToggleAutoPause: (val: boolean) => void;
  onToggleSpeakerMute: () => void;
  visibleVoiceTurns: LiveTranscriptTurn[];
  commentary: CommentaryEntry[];
  busyTurn: boolean;
  onSubmitCommentaryTurn: (text: string) => void;
}

type StreamFilter = 'all' | 'handoffs' | 'clarifications' | 'impact';

const KIND_BADGE: Record<
  CommentaryEntry['kind'],
  { label: string; color: string; bg: string }
> = {
  user_turn: { label: 'USER INPUT', color: '#FAF8F3', bg: '#1C1E21' },
  agent_consultative: { label: 'CONSULTATIVE DIALOGUE', color: '#1E3A8A', bg: '#DBEAFE' },
  agent_handoff: { label: 'AGENT -> AGENT HANDOFF', color: '#065F46', bg: '#D1FAE5' },
  principal_impact: { label: 'PRINCIPAL IMPACT & REWORK', color: '#991B1B', bg: '#FEE2E2' },
  cos_milestone: { label: 'CHIEF OF STAFF (CoS)', color: '#6B21A8', bg: '#F3E8FF' },
};

export const RunningCommentaryDock: React.FC<RunningCommentaryDockProps> = ({
  persona,
  activeGeo,
  advisorCfg,
  effectiveBcp47,
  onOpenAdvisorModal,
  vaultHasGoogleKey,
  hasSavedVaultEnvelope,
  vaultKeyPromptVisible,
  onDismissVaultPromptAndOpenVault,
  liveSnap,
  micBarDomRef,
  onConnectVoice,
  onPauseOrResumeVoice,
  onToggleMic,
  onDisconnectVoice,
  onToggleAutoPause,
  onToggleSpeakerMute,
  visibleVoiceTurns,
  commentary,
  busyTurn,
  onSubmitCommentaryTurn,
}) => {
  const [filter, setFilter] = useState<StreamFilter>('all');
  const [draft, setDraft] = useState<string>('');
  const [expandedRawTurnIds, setExpandedRawTurnIds] = useState<Record<string, boolean>>({});

  const filteredCommentary = useMemo(() => {
    if (filter === 'handoffs') {
      return commentary.filter((c) => c.kind === 'agent_handoff');
    }
    if (filter === 'clarifications') {
      return commentary.filter((c) => c.kind === 'agent_consultative' || c.kind === 'user_turn');
    }
    if (filter === 'impact') {
      return commentary.filter((c) => c.kind === 'principal_impact' || c.kind === 'cos_milestone');
    }
    return commentary;
  }, [commentary, filter]);

  function handleSend(): void {
    const clean = draft.trim();
    if (!clean || busyTurn) return;
    setDraft('');
    onSubmitCommentaryTurn(clean);
  }

  return (
    <aside className="voice-dock">
      {/* 1. Regional Executive Advisor & Voice Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <div style={{ minWidth: 0 }}>
          <h3 className="editorial-title" style={{ fontSize: 20 }}>
            {persona.name} &amp; Agent Team
          </h3>
          <div className="mono-tag" style={{ fontSize: 10, opacity: 0.8 }}>
            {activeGeo.shortTag} &middot;{' '}
            {advisorCfg.multilingualRoomAutoDetect ? 'Multilingual Room' : 'Single Locale'}
          </div>
        </div>
        <button
          type="button"
          className="shell-btn"
          style={{ padding: '4px 9px', fontSize: 11 }}
          onClick={onOpenAdvisorModal}
        >
          Advisor &amp; Locale ⚙
        </button>
      </div>

      {/* Inline Vault Unlock Prompt */}
      {vaultKeyPromptVisible && !vaultHasGoogleKey && (
        <div
          className="card-calm"
          style={{
            marginBottom: 0,
            borderColor: 'var(--anvaya-accent)',
            display: 'grid',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12, lineHeight: 1.45 }}>
            <strong>Key Vault is locked in RAM.</strong>{' '}
            {hasSavedVaultEnvelope
              ? 'Your encrypted .yantra-vault is saved on this device — unlock with Passkey or passphrase for native Live Voice.'
              : `Unlock Key Vault to connect ${persona.name}'s native Live Duplex voice.`}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn accent"
              style={{ padding: '5px 10px', fontSize: 11.5 }}
              onClick={onDismissVaultPromptAndOpenVault}
            >
              🔑 Unlock Key Vault
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '5px 9px', fontSize: 11 }}
              onClick={() => onConnectVoice(true, true)}
            >
              Use Browser Voice
            </button>
          </div>
        </div>
      )}

      {/* 2. Live Duplex Voice Control Card */}
      <div
        className={
          'voice-hero-card ' +
          (liveSnap?.paused ? 'paused' : liveSnap?.listeningEnabled ? 'live' : '')
        }
      >
        {!liveSnap?.connected && !liveSnap?.connecting ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="shell-btn accent"
                style={{ flex: 1, padding: '8px 10px', fontSize: 12.3 }}
                onClick={() => onConnectVoice(true)}
              >
                🎙 Speak with {persona.name}
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '8px 9px', fontSize: 11.5 }}
                title="Connect voice session with microphone muted"
                onClick={() => onConnectVoice(false)}
              >
                Standby
              </button>
            </div>
            <div className="mono-tag" style={{ fontSize: 10, opacity: 0.84 }}>
              Locale: <strong>{effectiveBcp47}</strong> &middot; Voice:{' '}
              <strong>
                {advisorCfg.voiceEngine === 'sarvam_bulbul'
                  ? `Sarvam (${advisorCfg.sarvamSpeaker})`
                  : persona.voiceId}
              </strong>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={'shell-btn ' + (liveSnap?.paused ? 'pause-btn-active' : 'primary')}
                style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                onClick={onPauseOrResumeVoice}
              >
                {liveSnap?.paused ? '▶ Resume' : '⏸ Pause'}
              </button>
              <button
                type="button"
                className={
                  'shell-btn ' +
                  (liveSnap?.listeningEnabled && !liveSnap?.paused
                    ? 'listen-btn-on'
                    : 'listen-btn-paused')
                }
                style={{ flex: 1, padding: '7px 9px', fontSize: 12 }}
                disabled={liveSnap?.connecting}
                onClick={onToggleMic}
              >
                {liveSnap?.connecting
                  ? '...'
                  : liveSnap?.listeningEnabled && !liveSnap?.paused
                    ? '🔴 Mic ON'
                    : '🎙 Mic Off'}
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '7px 9px', fontSize: 11.5 }}
                onClick={onDisconnectVoice}
              >
                End
              </button>
            </div>

            {liveSnap?.listeningEnabled && !liveSnap?.paused && (
              <div className="mic-meter-track">
                <div ref={micBarDomRef} className="mic-meter-fill" style={{ width: '8%' }} />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(liveSnap?.autoPauseAfterTurn)}
                  onChange={(e) => onToggleAutoPause(e.target.checked)}
                />
                <span>Auto-mute</span>
              </label>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '2px 7px', fontSize: 10.5 }}
                onClick={onToggleSpeakerMute}
              >
                {liveSnap?.speakerMuted ? 'Muted' : 'Audio ON'}
              </button>
            </div>
          </div>
        )}

        {liveSnap?.lastError && (
          <div className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
            {liveSnap.lastError}
          </div>
        )}
      </div>

      {/* 3. Running Commentary & Inter-Agent Handoff Filter Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
        <span className="mono-tag" style={{ fontWeight: 700, fontSize: 10.5 }}>
          RUNNING COMMENTARY &amp; HANDOFFS
        </span>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'handoffs', label: 'Handoffs' },
              { id: 'clarifications', label: 'Q&A' },
              { id: 'impact', label: 'Impact' },
            ] as Array<{ id: StreamFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              className={'shell-btn ' + (filter === f.id ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10 }}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Chronological Unstructured Commentary & Voice Stream */}
      <div className="commentary-feed-scroll">
        {filteredCommentary.map((entry) => {
          const badge = KIND_BADGE[entry.kind];
          const isUser = entry.kind === 'user_turn';
          return (
            <div
              key={entry.id}
              className={isUser ? 'chat-bubble-user' : 'chat-bubble-agent'}
              style={{ width: '100%' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 4,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  className="mono-tag"
                  style={{
                    fontSize: 9.2,
                    padding: '1px 6px',
                    borderRadius: 99,
                    fontWeight: 700,
                    background: badge.bg,
                    color: badge.color,
                  }}
                >
                  {badge.label}
                </span>
                <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.72 }}>
                  {entry.pursuitVersionTag}
                </span>
              </div>

              <div style={{ fontSize: 11.2, fontWeight: 700, marginBottom: 3, opacity: 0.9 }}>
                {entry.fromActor}
                {entry.toActor ? ` → ${entry.toActor}` : ''}
              </div>

              <div style={{ fontSize: 12.3, lineHeight: 1.48 }}>{entry.message}</div>

              {entry.relatedReqIds && entry.relatedReqIds.length > 0 && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                  {entry.relatedReqIds.map((rid) => (
                    <span
                      key={rid}
                      className="mono-tag"
                      style={{
                        fontSize: 9.5,
                        padding: '1px 5px',
                        borderRadius: 4,
                        background: 'rgba(0,0,0,0.07)',
                      }}
                    >
                      {rid}
                    </span>
                  ))}
                </div>
              )}

              {entry.quickReplies && entry.quickReplies.length > 0 && (
                <div style={{ display: 'grid', gap: 4, marginTop: 7 }}>
                  {entry.quickReplies.map((qr, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="shell-btn"
                      style={{
                        fontSize: 10.8,
                        padding: '5px 8px',
                        textAlign: 'left',
                        justifyContent: 'flex-start',
                        whiteSpace: 'normal',
                        lineHeight: 1.35,
                      }}
                      onClick={() => onSubmitCommentaryTurn(qr)}
                    >
                      ↳ {qr}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {visibleVoiceTurns.map((t) => {
          const showRaw = Boolean(expandedRawTurnIds[t.id]);
          return (
            <div
              key={t.id}
              className={t.speaker === 'user' ? 'chat-bubble-user' : 'chat-bubble-agent'}
            >
              {t.detectedLanguage && (
                <div
                  className="mono-tag"
                  style={{
                    fontSize: 9.5,
                    marginBottom: 3,
                    opacity: 0.85,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <span>🌐 {t.detectedLanguage} (English Normalized)</span>
                  {t.rawOriginalText && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRawTurnIds((prev) => ({
                          ...prev,
                          [t.id]: !prev[t.id],
                        }))
                      }
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        fontSize: 9.5,
                        padding: 0,
                      }}
                    >
                      {showRaw ? 'Hide original' : 'Original'}
                    </button>
                  )}
                </div>
              )}
              <div>{t.text}</div>
              {showRaw && t.rawOriginalText && (
                <div
                  style={{
                    marginTop: 5,
                    paddingTop: 4,
                    borderTop: '1px dashed rgba(140,140,140,0.4)',
                    fontSize: 11.5,
                    opacity: 0.85,
                  }}
                >
                  {t.rawOriginalText}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 5. Unstructured Ideation / Clarification / Mid-Pursuit Change Input */}
      <div style={{ display: 'grid', gap: 6 }}>
        <textarea
          rows={2}
          className="shell-input"
          style={{ resize: 'vertical', fontSize: 12.3, lineHeight: 1.4 }}
          placeholder="Speak or type unstructured ideation, answer clarifications, or inject a mid-pursuit change..."
          value={draft}
          disabled={busyTurn}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        <button
          type="button"
          className="shell-btn accent"
          disabled={busyTurn || !draft.trim()}
          onClick={handleSend}
        >
          {busyTurn ? 'Synthesizing...' : 'Post to Running Commentary →'}
        </button>
      </div>
    </aside>
  );
};

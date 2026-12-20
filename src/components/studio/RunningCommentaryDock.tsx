import React, { useMemo, useState } from 'react';
import type { DealAdvisorProfileConfig, GeoLocaleProfile } from '../../platform/locale/geoVoiceLocale';
import type {
  LiveSessionSnapshot,
  LiveTranscriptTurn,
} from '../../platform/models/liveVoiceAdapter';
import type { AgentPersonaConfig } from '../../platform/personas/agentPersonas';
import {
  KOSH_VOICE_DRIVERS,
  ROOM_ACOUSTICS_PROFILES,
  type RoomAcousticsMode,
  type VoiceRuntimeDriverId,
} from '../../platform/voice/voiceAgentApiTypes';
import type { CommentaryEntry } from '../../workflow/pursuitTypes';

export interface RunningCommentaryDockProps {
  persona: AgentPersonaConfig;
  activeGeo: GeoLocaleProfile;
  advisorCfg: DealAdvisorProfileConfig;
  effectiveBcp47: string;
  onOpenAdvisorModal: () => void;
  onHideSpeakerForReviewMode: () => void;
  activeVoiceDriver: VoiceRuntimeDriverId;
  onOpenVoiceDriverRouter: () => void;
  roomAcousticsMode: RoomAcousticsMode;
  onChangeRoomAcousticsMode: (mode: RoomAcousticsMode) => void;
  onManualInterrupt: () => void;
  vaultHasGoogleKey: boolean;
  vaultHasDeepgramKey: boolean;
  hasSavedVaultEnvelope: boolean;
  vaultKeyPromptVisible: boolean;
  onDismissVaultPromptAndOpenVault: () => void;
  liveSnap: LiveSessionSnapshot | null;
  micBarDomRef: React.RefObject<HTMLDivElement>;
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
  onHideSpeakerForReviewMode,
  activeVoiceDriver,
  onOpenVoiceDriverRouter,
  roomAcousticsMode,
  onChangeRoomAcousticsMode,
  onManualInterrupt,
  vaultHasGoogleKey,
  vaultHasDeepgramKey,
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

  const driverMeta = useMemo(
    () => KOSH_VOICE_DRIVERS.find((d) => d.id === activeVoiceDriver) ?? KOSH_VOICE_DRIVERS[0],
    [activeVoiceDriver]
  );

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

  const needsVaultWarning =
    vaultKeyPromptVisible &&
    ((activeVoiceDriver === 'deepgram_voice_agent' && !vaultHasDeepgramKey) ||
      (activeVoiceDriver === 'kosh_native_duplex' && !vaultHasGoogleKey));

  const vaqi = liveSnap?.vaqi;

  return (
    <aside className="voice-dock">
      {/* 1. Advisor Header + 1-Tap Hide Speaker (Read / Review Mode) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h3 className="editorial-title" style={{ fontSize: 19 }}>
            {persona.name} &amp; Team
          </h3>
          <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.8 }}>
            {activeGeo.shortTag} &middot; {driverMeta.shortLabel}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 7px', fontSize: 10.5 }}
            title="Configure Regional Persona & Multilingual Room"
            onClick={onOpenAdvisorModal}
          >
            ⚙ Locale
          </button>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '4px 8px', fontSize: 10.5 }}
            title="Hide Speaker Dock for Full-Width Read / Review Mode"
            onClick={onHideSpeakerForReviewMode}
          >
            ◀ Review
          </button>
        </div>
      </div>

      {/* Inline Vault Unlock Prompt */}
      {needsVaultWarning && (
        <div
          className="card-calm"
          style={{
            marginBottom: 0,
            borderColor: 'var(--anvaya-accent)',
            display: 'grid',
            gap: 7,
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: 11.8, lineHeight: 1.42 }}>
            <strong>Key Vault is locked in RAM.</strong>{' '}
            {hasSavedVaultEnvelope
              ? 'Your encrypted .yantra-vault is cached locally — unlock for native streaming audio.'
              : `Unlock Key Vault to run ${driverMeta.shortLabel}.`}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn accent"
              style={{ padding: '4px 9px', fontSize: 11 }}
              onClick={onDismissVaultPromptAndOpenVault}
            >
              🔑 Unlock Vault
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => onConnectVoice(true, true)}
            >
              Browser Fallback
            </button>
          </div>
        </div>
      )}

      {/* 2. Voice Agent API Control Card + Anti-False-Cutoff Room Acoustics Guard */}
      <div
        className={
          'voice-hero-card ' +
          (liveSnap?.paused ? 'paused' : liveSnap?.listeningEnabled ? 'live' : '')
        }
        style={{ flexShrink: 0 }}
      >
        {!liveSnap?.connected && !liveSnap?.connecting ? (
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className="shell-btn accent"
                style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
                onClick={() => onConnectVoice(true)}
              >
                🎙 Speak with {persona.name}
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '7px 8px', fontSize: 11 }}
                title="Connect voice session with microphone muted"
                onClick={() => onConnectVoice(false)}
              >
                Standby
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={'shell-btn ' + (liveSnap?.paused ? 'pause-btn-active' : 'primary')}
                style={{ flex: 1, padding: '6px 8px', fontSize: 11.5 }}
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
                style={{ flex: 1, padding: '6px 8px', fontSize: 11.5 }}
                disabled={liveSnap?.connecting}
                onClick={onToggleMic}
              >
                {liveSnap?.connecting
                  ? '...'
                  : liveSnap?.listeningEnabled && !liveSnap?.paused
                    ? '🔴 Mic ON'
                    : '🎙 Mic Off'}
              </button>
              {liveSnap?.agentSpeaking && (
                <button
                  type="button"
                  className="shell-btn accent"
                  style={{ padding: '6px 8px', fontSize: 11 }}
                  title="Immediately interrupt agent speech and take the floor"
                  onClick={onManualInterrupt}
                >
                  ✋ Interrupt
                </button>
              )}
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '6px 8px', fontSize: 11 }}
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
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(liveSnap?.autoPauseAfterTurn)}
                  onChange={(e) => onToggleAutoPause(e.target.checked)}
                />
                <span>Auto-mute</span>
              </label>
              <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.85 }}>
                Phase: {(liveSnap?.turnPhase || 'idle').replace(/_/g, ' ')}
              </span>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '2px 6px', fontSize: 10 }}
                onClick={onToggleSpeakerMute}
              >
                {liveSnap?.speakerMuted ? 'Muted' : 'Audio ON'}
              </button>
            </div>
          </div>
        )}

        {/* Anti-Midway-Cutoff Acoustic Barge-In Mode + Kosh Voice Driver Pill */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 5,
            paddingTop: 4,
            borderTop: '1px dashed var(--anvaya-border)',
          }}
        >
          <select
            className="shell-input"
            style={{ fontSize: 10.8, padding: '3px 6px', height: 26, flex: 1 }}
            value={roomAcousticsMode}
            title={ROOM_ACOUSTICS_PROFILES[roomAcousticsMode].hint}
            onChange={(e) => onChangeRoomAcousticsMode(e.target.value as RoomAcousticsMode)}
          >
            <option value="speakerphone_guarded">🛡 Speaker Guard (No False Cutoffs)</option>
            <option value="push_to_interrupt">✋ Tap-to-Interrupt (Zero Echo Cutoff)</option>
            <option value="headset_fast_duplex">🎧 Headset / Earbuds (Fast Duplex)</option>
          </select>

          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 7px', fontSize: 10, height: 26 }}
            title="Switch between Our Voice Agents API and Deepgram Voice Agent API in Kosh"
            onClick={onOpenVoiceDriverRouter}
          >
            API: {driverMeta.shortLabel} ⚙
          </button>
        </div>

        {/* >1.1s Meta-Communication Progress Cue */}
        {liveSnap?.metaProgressCue && (
          <div
            className="mono-tag"
            style={{
              fontSize: 10,
              padding: '4px 7px',
              borderRadius: 6,
              background: '#DBEAFE',
              color: '#1E3A8A',
              fontWeight: 700,
            }}
          >
            ⏳ {liveSnap.metaProgressCue}
          </div>
        )}

        {/* Live VAQI Telemetry Bar */}
        {vaqi && (vaqi.completedTurns > 0 || vaqi.suppressedFalseBargeIns > 0) && (
          <div className="mono-tag" style={{ fontSize: 9.5, opacity: 0.82, display: 'flex', justifyContent: 'space-between' }}>
            <span>VAQI: <strong>{vaqi.vaqiScore}</strong></span>
            <span>L(p50): <strong>{vaqi.p50TurnLatencyMs ? `${vaqi.p50TurnLatencyMs}ms` : '—'}</strong></span>
            <span>Noise Guarded: <strong>{vaqi.suppressedFalseBargeIns}</strong></span>
          </div>
        )}

        {liveSnap?.lastError && (
          <div className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
            {liveSnap.lastError}
          </div>
        )}
      </div>

      {/* 3. Running Commentary & Inter-Agent Handoff Filter Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap', flexShrink: 0 }}>
        <span className="mono-tag" style={{ fontWeight: 700, fontSize: 10 }}>
          RUNNING COMMENTARY &amp; HANDOFFS
        </span>
        <div style={{ display: 'flex', gap: 3 }}>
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
              style={{ padding: '2px 6px', fontSize: 9.8 }}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Chronological Unstructured Commentary & Voice Stream (Independent Viewport Scroll) */}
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
                  marginBottom: 3,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  className="mono-tag"
                  style={{
                    fontSize: 9,
                    padding: '1px 6px',
                    borderRadius: 99,
                    fontWeight: 700,
                    background: badge.bg,
                    color: badge.color,
                  }}
                >
                  {badge.label}
                </span>
                <span className="mono-tag" style={{ fontSize: 9.2, opacity: 0.72 }}>
                  {entry.pursuitVersionTag}
                </span>
              </div>

              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 2, opacity: 0.9 }}>
                {entry.fromActor}
                {entry.toActor ? ` → ${entry.toActor}` : ''}
              </div>

              <div style={{ fontSize: 12, lineHeight: 1.45 }}>{entry.message}</div>

              {entry.relatedReqIds && entry.relatedReqIds.length > 0 && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                  {entry.relatedReqIds.map((rid) => (
                    <span
                      key={rid}
                      className="mono-tag"
                      style={{
                        fontSize: 9.2,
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
                <div style={{ display: 'grid', gap: 4, marginTop: 6 }}>
                  {entry.quickReplies.map((qr, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="shell-btn"
                      style={{
                        fontSize: 10.5,
                        padding: '4px 7px',
                        textAlign: 'left',
                        justifyContent: 'flex-start',
                        whiteSpace: 'normal',
                        lineHeight: 1.32,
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

      {/* 5. Pinned Bottom Commentary Input */}
      <div style={{ display: 'grid', gap: 5, flexShrink: 0 }}>
        <textarea
          rows={2}
          className="shell-input"
          style={{ resize: 'none', fontSize: 12, lineHeight: 1.38, padding: '6px 9px' }}
          placeholder="Speak or type unstructured ideation, clarifications, or mid-pursuit changes..."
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
          style={{ padding: '6px 10px', fontSize: 12 }}
          disabled={busyTurn || !draft.trim()}
          onClick={handleSend}
        >
          {busyTurn ? 'Synthesizing...' : 'Post to Running Commentary →'}
        </button>
      </div>
    </aside>
  );
};

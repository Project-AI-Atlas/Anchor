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
import type { TurnDeletionImpactReport } from '../../workflow/pursuitEngine';
import type { CommentaryEntry } from '../../workflow/pursuitTypes';

export interface RunningCommentaryDockProps {
  persona: AgentPersonaConfig;
  activeGeo: GeoLocaleProfile;
  advisorCfg: DealAdvisorProfileConfig;
  onOpenAdvisorModal: () => void;
  activeVoiceDriver: VoiceRuntimeDriverId;
  onOpenVoiceDriverRouter: () => void;
  roomAcousticsMode: RoomAcousticsMode;
  onChangeRoomAcousticsMode: (mode: RoomAcousticsMode) => void;
  onManualInterrupt: () => void;
  vaultHasGoogleKey: boolean;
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
  activeSpecialistBadge: { wbsCode: string; title: string } | null;
  principalAdvisorName: string;
  onReturnToPrincipalAdvisor: () => void;
  screenSyncStatus: string | null;
  syncingScreen: boolean;
  onForceSyncScreenFromConversation: () => void;
  onInspectTurnDeleteImpact: (turnId: string) => TurnDeletionImpactReport;
  onConfirmDeleteTurn: (turnId: string, updateDesign: boolean) => void;
  onPruneNonDesignChatter: () => void;
  onSubmitCommentaryTurn: (text: string) => void;
}

type StreamFilter = 'all' | 'handoffs' | 'clarifications' | 'impact';

const KIND_BADGE: Record<
  CommentaryEntry['kind'],
  { label: string; color: string; bg: string }
> = {
  user_turn: { label: 'USER', color: '#FAF8F3', bg: '#1C1E21' },
  agent_consultative: { label: 'ADVISOR', color: '#5C4033', bg: '#EFECE4' },
  agent_handoff: { label: 'HANDOFF', color: '#065F46', bg: '#D1FAE5' },
  principal_impact: { label: 'IMPACT', color: '#991B1B', bg: '#FEE2E2' },
  cos_milestone: { label: 'CoS', color: '#6B21A8', bg: '#F3E8FF' },
};

export const RunningCommentaryDock: React.FC<RunningCommentaryDockProps> = ({
  persona,
  activeGeo,
  advisorCfg,
  onOpenAdvisorModal,
  activeVoiceDriver,
  onOpenVoiceDriverRouter,
  roomAcousticsMode,
  onChangeRoomAcousticsMode,
  onManualInterrupt,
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
  activeSpecialistBadge,
  principalAdvisorName,
  onReturnToPrincipalAdvisor,
  screenSyncStatus,
  syncingScreen,
  onForceSyncScreenFromConversation,
  onInspectTurnDeleteImpact,
  onConfirmDeleteTurn,
  onPruneNonDesignChatter,
  onSubmitCommentaryTurn,
}) => {
  const [viewMode, setViewMode] = useState<'summary' | 'verbatim'>('summary');
  const [filter, setFilter] = useState<StreamFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pendingDeleteReport, setPendingDeleteReport] = useState<TurnDeletionImpactReport | null>(null);
  const [draft, setDraft] = useState<string>('');
  const [expandedRawTurnIds, setExpandedRawTurnIds] = useState<Record<string, boolean>>({});

  const driverMeta = useMemo(
    () => KOSH_VOICE_DRIVERS.find((d) => d.id === activeVoiceDriver) ?? KOSH_VOICE_DRIVERS[0],
    [activeVoiceDriver]
  );

  const filteredCommentary = useMemo(() => {
    let base = commentary;
    if (viewMode === 'summary') {
      base = commentary.filter(
        (c, idx) =>
          idx === 0 ||
          c.isDecisionSummary ||
          c.kind === 'agent_handoff' ||
          c.kind === 'principal_impact' ||
          c.kind === 'cos_milestone' ||
          (c.linkedFieldKeys && c.linkedFieldKeys.length > 0) ||
          (c.linkedReqIds && c.linkedReqIds.length > 0)
      );
    }
    if (filter === 'handoffs') {
      base = base.filter((c) => c.kind === 'agent_handoff' || c.kind === 'cos_milestone');
    } else if (filter === 'clarifications') {
      base = base.filter((c) => c.kind === 'user_turn' || c.kind === 'agent_consultative');
    } else if (filter === 'impact') {
      base = base.filter((c) => c.kind === 'principal_impact');
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (c) =>
          c.message.toLowerCase().includes(q) ||
          c.fromActor.toLowerCase().includes(q) ||
          (c.relatedReqIds || []).some((r) => r.toLowerCase().includes(q))
      );
    }
    return base;
  }, [commentary, filter, searchQuery, viewMode]);

  const handleRequestDeleteTurn = (turnId: string) => {
    const rep = onInspectTurnDeleteImpact(turnId);
    if (!rep.hasDesignImpact) {
      onConfirmDeleteTurn(turnId, false);
      if (pendingDeleteReport?.turnId === turnId) setPendingDeleteReport(null);
    } else {
      setPendingDeleteReport(rep);
    }
  };

  function handleSend(): void {
    const clean = draft.trim();
    if (!clean || busyTurn) return;
    setDraft('');
    onSubmitCommentaryTurn(clean);
  }

  const needsVaultWarning =
    vaultKeyPromptVisible &&
    activeVoiceDriver === 'kosh_native_duplex' &&
    !vaultHasGoogleKey;

  return (
    <aside className="voice-dock">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h3 className="editorial-title" style={{ fontSize: 19 }}>
            {persona.name}
          </h3>
          <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.78 }}>
            {activeGeo.shortTag} &middot;{' '}
            {advisorCfg.voiceEngine === 'sarvam_bulbul'
              ? `Sarvam (${advisorCfg.sarvamSpeaker})`
              : persona.voiceId}
          </div>
        </div>
        <button
          type="button"
          className="shell-btn"
          style={{ padding: '4px 8px', fontSize: 10.8 }}
          title="Configure Regional Persona & Multilingual Room"
          onClick={onOpenAdvisorModal}
        >
          Persona &amp; Locale ⚙
        </button>
      </div>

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
              ? 'Unlock your cached .yantra-vault for native API voice.'
              : 'Unlock Key Vault to connect native Kosh Voice Agents API.'}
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

      <div
        className={
          'voice-hero-card ' +
          (liveSnap?.paused ? 'paused' : liveSnap?.listeningEnabled ? 'live' : '')
        }
        style={{ flexShrink: 0 }}
      >
        {!liveSnap?.connected && !liveSnap?.connecting ? (
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn accent"
              style={{ flex: '1 1 130px', minWidth: 0, padding: '7px 10px', fontSize: 11.8 }}
              title={`Speak with ${persona.name}`}
              onClick={() => onConnectVoice(true)}
            >
              🎙 Speak · {persona.name.split('·')[0].trim()}
            </button>
            {liveSnap?.agentSpeaking ? (
              <button
                type="button"
                className="shell-btn primary"
                style={{ padding: '7px 9px', fontSize: 11 }}
                onClick={onManualInterrupt}
              >
                ⏹ Stop Audio
              </button>
            ) : (
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '7px 9px', fontSize: 11 }}
                title="Connect voice session with microphone muted"
                onClick={() => onConnectVoice(false)}
              >
                Standby
              </button>
            )}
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
                  title="Interrupt agent speech immediately"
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

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(liveSnap?.autoPauseAfterTurn)}
                  onChange={(e) => onToggleAutoPause(e.target.checked)}
                />
                <span>Auto-mute</span>
              </label>
              <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.8 }}>
                {liveSnap?.agentSpeaking ? '🔊 Speaking (Echo Guard ON)' : (liveSnap?.turnPhase || 'idle').replace(/_/g, ' ')}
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

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 5,
            flexWrap: 'wrap',
            paddingTop: 4,
            borderTop: '1px dashed var(--anvaya-border)',
          }}
        >
          <div
            className="bargein-pill-group"
            title={ROOM_ACOUSTICS_PROFILES[roomAcousticsMode].hint}
          >
            <span className="mono-tag" style={{ fontSize: 9.2, opacity: 0.72, padding: '0 4px' }}>
              Barge-In:
            </span>
            {(
              [
                { id: 'headset_fast_duplex', label: 'Easy' },
                { id: 'speakerphone_guarded', label: 'Balanced' },
                { id: 'push_to_interrupt', label: 'Locked' },
              ] as Array<{ id: RoomAcousticsMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={'bargein-pill-btn ' + (roomAcousticsMode === opt.id ? 'active' : '')}
                title={ROOM_ACOUSTICS_PROFILES[opt.id].hint}
                onClick={() => onChangeRoomAcousticsMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 7px', fontSize: 10, height: 26 }}
            title="Configure Kosh Voice Agents API Runtime Mode"
            onClick={onOpenVoiceDriverRouter}
          >
            {driverMeta.shortLabel} ⚙
          </button>
        </div>

        {liveSnap?.metaProgressCue && (
          <div
            className="mono-tag"
            style={{
              fontSize: 10,
              padding: '4px 7px',
              borderRadius: 6,
              background: 'var(--anvaya-surface-muted)',
              color: 'var(--anvaya-ink)',
              fontWeight: 700,
            }}
          >
            ⏳ {liveSnap.metaProgressCue}
          </div>
        )}

        {liveSnap?.lastError && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 6,
              flexWrap: 'wrap',
              padding: '5px 8px',
              borderRadius: 7,
              background: '#FEE2E2',
              border: '1px solid #FCA5A5',
            }}
          >
            <span className="mono-tag" style={{ fontSize: 9.8, color: '#991B1B', flex: 1 }}>
              {liveSnap.lastError}
            </span>
            <button
              type="button"
              className="shell-btn accent"
              style={{ padding: '2px 8px', fontSize: 9.8 }}
              onClick={() => onConnectVoice(true, false)}
            >
              ↻ Retry Native Voice
            </button>
          </div>
        )}
      </div>

      {activeSpecialistBadge && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
            padding: '6px 9px',
            borderRadius: 8,
            background: '#1C1E21',
            color: '#FAF8F3',
            fontSize: 11,
            flexShrink: 0,
            flexWrap: 'wrap',
          }}
        >
          <span>
            🎙 <strong>Specialist Floor:</strong> {activeSpecialistBadge.title} ({activeSpecialistBadge.wbsCode})
          </span>
          <button
            type="button"
            className="shell-btn accent"
            style={{ padding: '2px 8px', fontSize: 10 }}
            onClick={onReturnToPrincipalAdvisor}
          >
            ↩ Return to {principalAdvisorName}
          </button>
        </div>
      )}

      {screenSyncStatus && (
        <div
          className="mono-tag"
          style={{
            fontSize: 9.8,
            padding: '4px 8px',
            borderRadius: 7,
            background: '#DCFCE7',
            color: '#166534',
            border: '1px solid #86EFAC',
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {screenSyncStatus}
        </div>
      )}

      <div style={{ display: 'grid', gap: 5, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', gap: 3 }}>
            <button
              type="button"
              className={'shell-btn ' + (viewMode === 'summary' ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10 }}
              onClick={() => setViewMode('summary')}
              title="Clean decision & milestone summary (hides conversational filler)"
            >
              📋 Summary ({commentary.filter((c, i) => i === 0 || c.isDecisionSummary || c.kind === 'agent_handoff' || c.kind === 'principal_impact').length})
            </button>
            <button
              type="button"
              className={'shell-btn ' + (viewMode === 'verbatim' ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10 }}
              onClick={() => setViewMode('verbatim')}
              title="Full raw verbatim transcript with per-turn delete & chatter pruning"
            >
              📜 Verbatim ({commentary.length})
            </button>
          </div>

          <div style={{ display: 'inline-flex', gap: 3 }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '2px 7px', fontSize: 9.6, borderColor: 'var(--anvaya-accent)', color: 'var(--anvaya-accent)' }}
              disabled={syncingScreen}
              title="Extract inputs from recent conversation and refresh screen"
              onClick={onForceSyncScreenFromConversation}
            >
              {syncingScreen ? 'Syncing...' : '↻ Sync'}
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '2px 7px', fontSize: 9.6 }}
              title="Remove all non-design filler chatter (zero impact on locked design)"
              onClick={onPruneNonDesignChatter}
            >
              🧹 Prune
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            className="shell-input"
            style={{ flex: 1, padding: '3px 7px', fontSize: 10.6 }}
            placeholder="Search decisions, MW, PUE, switches..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 2 }}>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'handoffs', label: 'Handoffs' },
                { id: 'impact', label: 'Impact' },
              ] as Array<{ id: StreamFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className={'shell-btn ' + (filter === f.id ? 'accent' : '')}
                style={{ padding: '2px 6px', fontSize: 9.5 }}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {pendingDeleteReport && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: '1.5px solid #F59E0B',
              background: '#FFFBEB',
              display: 'grid',
              gap: 6,
              fontSize: 11,
            }}
          >
            <strong style={{ color: '#92400E' }}>
              ⚠ Design Impact Check Before Deleting
            </strong>
            <div style={{ color: '#1C1E21', lineHeight: 1.4 }}>
              {pendingDeleteReport.summaryNote}
              {pendingDeleteReport.impactedWaveLabels.length > 0 && (
                <div className="mono-tag" style={{ fontSize: 9.6, marginTop: 3, color: '#9A3412' }}>
                  Impacts: {pendingDeleteReport.impactedWaveLabels.join(' → ')}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.2 }}
                onClick={() => {
                  onConfirmDeleteTurn(pendingDeleteReport.turnId, false);
                  setPendingDeleteReport(null);
                }}
              >
                Delete Chat Only (Keep Design)
              </button>
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '3px 8px', fontSize: 10.2 }}
                onClick={() => {
                  onConfirmDeleteTurn(pendingDeleteReport.turnId, true);
                  setPendingDeleteReport(null);
                }}
              >
                Delete &amp; Update Design
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 7px', fontSize: 10 }}
                onClick={() => setPendingDeleteReport(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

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
                }}
              >
                <span
                  className="mono-tag"
                  style={{
                    fontSize: 8.8,
                    padding: '1px 6px',
                    borderRadius: 99,
                    fontWeight: 700,
                    background: badge.bg,
                    color: badge.color,
                  }}
                >
                  {badge.label}
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span className="mono-tag" style={{ fontSize: 9, opacity: 0.68 }}>
                    {entry.pursuitVersionTag.replace(/^Pursuit-/i, '')}
                  </span>
                  <button
                    type="button"
                    title="Delete turn (checks for design impact before reverting)"
                    onClick={() => handleRequestDeleteTurn(entry.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      fontSize: 11,
                      opacity: 0.62,
                      padding: 0,
                      color: isUser ? '#FAF8F3' : 'var(--anvaya-ink)',
                    }}
                  >
                    🗑
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 2, opacity: 0.9 }}>
                {entry.fromActor}
                {entry.toActor ? ` → ${entry.toActor}` : ''}
              </div>

              <div style={{ fontSize: 12, lineHeight: 1.45 }}>{entry.message}</div>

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

        {viewMode === 'verbatim' && visibleVoiceTurns
          .filter((t) => {
            if (t.speaker !== 'user') return true;
            const norm = t.text.trim().toLowerCase();
            return !filteredCommentary.some(
              (c) => c.kind === 'user_turn' && c.message.trim().toLowerCase() === norm
            );
          })
          .map((t) => {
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
                  <span>🌐 {t.detectedLanguage}</span>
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

      <div style={{ display: 'grid', gap: 5, flexShrink: 0 }}>
        <textarea
          rows={2}
          className="shell-input"
          style={{ resize: 'none', fontSize: 12, lineHeight: 1.38, padding: '6px 9px' }}
          placeholder="Type unstructured requirement, clarification, or mid-pursuit change..."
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
          {busyTurn ? 'Synthesizing...' : 'Post to Commentary →'}
        </button>
      </div>
    </aside>
  );
};

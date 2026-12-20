export type VoiceRuntimeDriverId =
  | 'kosh_native_duplex'
  | 'kosh_modular_cascade';

export type RoomAcousticsMode =
  | 'speakerphone_guarded'
  | 'headset_fast_duplex'
  | 'push_to_interrupt';

export type ConversationalTurnPhase =
  | 'idle'
  | 'listening'
  | 'user_speaking'
  | 'eager_thinking'
  | 'agent_thinking'
  | 'tool_executing'
  | 'agent_speaking';

export type VoiceAgentEventType =
  | 'SessionWelcome'
  | 'SettingsApplied'
  | 'UserStartedSpeaking'
  | 'PartialTranscript'
  | 'EagerEndOfTurn'
  | 'TurnResumed'
  | 'UserEndOfTurn'
  | 'AgentThinking'
  | 'MetaProgressCue'
  | 'FunctionCallRequest'
  | 'FunctionCallReceipt'
  | 'HallucinatedConfirmationRepaired'
  | 'AgentStartedSpeaking'
  | 'AgentAudioDone'
  | 'BargeInTriggered'
  | 'FalseBargeInSuppressed'
  | 'VAQIUpdated'
  | 'AgentWarning';

export interface VoiceAgentLifecycleEvent {
  id: string;
  type: VoiceAgentEventType;
  timestampMs: number;
  turnEpochId: number;
  driverId: VoiceRuntimeDriverId;
  detail?: string;
  payload?: Record<string, unknown>;
}

export interface VaqiTelemetrySnapshot {
  completedTurns: number;
  lastTurnLatencyMs: number | null;
  p50TurnLatencyMs: number | null;
  p90TurnLatencyMs: number | null;
  trueBargeIns: number;
  suppressedFalseBargeIns: number;
  missedOrStalledTurns: number;
  metaProgressCuesFired: number;
  actionReceiptsVerified: number;
  hallucinatedConfirmationsCaught: number;
  vaqiScore: number;
}

export interface VoiceDriverDescriptor {
  id: VoiceRuntimeDriverId;
  shortLabel: string;
  title: string;
  architectureNote: string;
}

export const KOSH_VOICE_DRIVERS: VoiceDriverDescriptor[] = [
  {
    id: 'kosh_native_duplex',
    shortLabel: 'Native Duplex',
    title: 'Kosh Voice Agents API — Native Audio-to-Audio Duplex (Slot 1)',
    architectureNote:
      'Low-latency S2S duplex stream wrapped in our Zero-PCM Silence Echo Guard (550ms tail + 110ms jitter cushion), AbortController turn epochs, >1.1s progress cues, and VAQI telemetry.',
  },
  {
    id: 'kosh_modular_cascade',
    shortLabel: 'Modular Cascade',
    title: 'Kosh Voice Agents API — Composable Cascade (STT → Slot-3 LLM → Slot-6 TTS)',
    architectureNote:
      'Pairs turn-aware STT with any Kosh Slot-3 reasoning model and Slot-6 streaming API TTS (Gemini Native Audio / Sarvam Bulbul / any future catalog provider mapped in Kosh).',
  },
];

export const ROOM_ACOUSTICS_PROFILES: Record<
  RoomAcousticsMode,
  {
    label: string;
    shortBadge: string;
    hint: string;
    idleSpeechRmsFloor: number;
    duringAgentSpeechRmsFloor: number;
    sustainMsRequiredToBargeIn: number;
    blockMicDuringPlaybackUnlessManual: boolean;
  }
> = {
  speakerphone_guarded: {
    label: 'Speakerphone Guard (Default)',
    shortBadge: '🛡 Speaker Guard',
    hint: 'Streams continuous digital silence during playback + 550ms echo tail; ignores spurious server interrupts unless >=440ms close-mic speech is sustained.',
    idleSpeechRmsFloor: 0.011,
    duringAgentSpeechRmsFloor: 0.068,
    sustainMsRequiredToBargeIn: 440,
    blockMicDuringPlaybackUnlessManual: false,
  },
  push_to_interrupt: {
    label: 'Lock Floor While Speaking (Tap to Interrupt)',
    shortBadge: '✋ Tap-to-Interrupt',
    hint: 'Streams pure silence while the advisor speaks so room noise cannot pause sentences; tap Interrupt anytime to take the floor.',
    idleSpeechRmsFloor: 0.011,
    duringAgentSpeechRmsFloor: 0.99,
    sustainMsRequiredToBargeIn: 99999,
    blockMicDuringPlaybackUnlessManual: true,
  },
  headset_fast_duplex: {
    label: 'Headset / Earbuds (Fast Duplex)',
    shortBadge: '🎧 Headset Fast',
    hint: 'Responsive ~150ms barge-in sensitivity when wearing headphones with isolated audio.',
    idleSpeechRmsFloor: 0.009,
    duringAgentSpeechRmsFloor: 0.024,
    sustainMsRequiredToBargeIn: 150,
    blockMicDuringPlaybackUnlessManual: false,
  },
};

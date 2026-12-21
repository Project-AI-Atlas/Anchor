export type VoiceRuntimeDriverId =
  | 'kosh_native_duplex'
  | 'kosh_modular_cascade';

export type RoomAcousticsMode =
  | 'headset_fast_duplex'
  | 'speakerphone_guarded'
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
      'Low-latency S2S duplex stream wrapped in our Adaptive Leaky-Integrator Barge-In Guard, AbortController turn epochs, >1.1s progress cues, and VAQI telemetry.',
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
    snrMultiplierOverFloor: number;
    sustainMsRequiredToBargeIn: number;
    postPlaybackTailMs: number;
    blockMicDuringPlaybackUnlessManual: boolean;
  }
> = {
  headset_fast_duplex: {
    label: 'Easy',
    shortBadge: 'Easy',
    hint: 'Fast ~110ms interruption with leaky consonant bridge — ideal for headsets or quiet rooms.',
    idleSpeechRmsFloor: 0.008,
    duringAgentSpeechRmsFloor: 0.015,
    snrMultiplierOverFloor: 1.9,
    sustainMsRequiredToBargeIn: 110,
    postPlaybackTailMs: 100,
    blockMicDuringPlaybackUnlessManual: false,
  },
  speakerphone_guarded: {
    label: 'Balanced',
    shortBadge: 'Balanced',
    hint: 'Natural ~200ms mid-sentence interruption using adaptive room-floor SNR (2.4x) + leaky consonant bridge while blocking speaker echo.',
    idleSpeechRmsFloor: 0.01,
    duringAgentSpeechRmsFloor: 0.025,
    snrMultiplierOverFloor: 2.4,
    sustainMsRequiredToBargeIn: 200,
    postPlaybackTailMs: 190,
    blockMicDuringPlaybackUnlessManual: false,
  },
  push_to_interrupt: {
    label: 'Locked',
    shortBadge: 'Locked',
    hint: 'Locks the floor while the advisor speaks so noisy conference rooms cannot trigger pauses; tap Interrupt anytime.',
    idleSpeechRmsFloor: 0.011,
    duringAgentSpeechRmsFloor: 0.99,
    snrMultiplierOverFloor: 99,
    sustainMsRequiredToBargeIn: 99999,
    postPlaybackTailMs: 240,
    blockMicDuringPlaybackUnlessManual: true,
  },
};

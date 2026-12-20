export type VoiceRuntimeDriverId =
  | 'kosh_native_duplex'
  | 'kosh_modular_cascade'
  | 'deepgram_voice_agent';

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
  requiredProviderAnyOf: string[];
}

export const KOSH_VOICE_DRIVERS: VoiceDriverDescriptor[] = [
  {
    id: 'kosh_native_duplex',
    shortLabel: 'Our Duplex API',
    title: 'Kosh Voice Agent API — Native Audio-to-Audio Duplex',
    architectureNote:
      'Low-latency S2S duplex stream wrapped in our Two-Stage Speakerphone Barge-In Guard, AbortController turn epochs, >1.1s progress cues, and VAQI telemetry.',
    requiredProviderAnyOf: ['google'],
  },
  {
    id: 'kosh_modular_cascade',
    shortLabel: 'Our Cascade API',
    title: 'Kosh Voice Agent API — Composable CSR/STT → Any Kosh LLM → Streaming TTS',
    architectureNote:
      'Pairs turn-aware STT (Deepgram Flux/Nova-3, Sarvam, or WebSpeech) with any Kosh Slot-3 reasoning LLM and streaming TTS (Deepgram Aura-2, Sarvam Bulbul, or Browser).',
    requiredProviderAnyOf: ['deepgram', 'sarvam', 'google', 'openrouter', 'anthropic'],
  },
  {
    id: 'deepgram_voice_agent',
    shortLabel: 'Deepgram Agent API',
    title: 'Deepgram Managed Voice Agent API (/v1/agent/converse)',
    architectureNote:
      'Coexisting managed WebSocket runtime combining Deepgram Flux/Nova-3 STT, LLM function calling, and Aura-2 TTS mapped 1:1 into Kosh events and Wallet metering.',
    requiredProviderAnyOf: ['deepgram'],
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
    label: 'Speakerphone Guard (Recommended)',
    shortBadge: '🛡 Speaker Guard',
    hint: 'Filters out speaker bleed, room echo, and coughs; requires >=260ms sustained human voice before interrupting.',
    idleSpeechRmsFloor: 0.009,
    duringAgentSpeechRmsFloor: 0.045,
    sustainMsRequiredToBargeIn: 260,
    blockMicDuringPlaybackUnlessManual: false,
  },
  headset_fast_duplex: {
    label: 'Headset / Earbuds (Fast Barge-In)',
    shortBadge: '🎧 Headset Fast',
    hint: 'Fast ~90ms barge-in sensitivity when wearing headphones with minimal speaker bleed.',
    idleSpeechRmsFloor: 0.008,
    duringAgentSpeechRmsFloor: 0.016,
    sustainMsRequiredToBargeIn: 90,
    blockMicDuringPlaybackUnlessManual: false,
  },
  push_to_interrupt: {
    label: 'No Auto-Cutoff (Tap to Interrupt)',
    shortBadge: '✋ Tap-to-Interrupt',
    hint: 'Mutes outbound mic while advisor speaks so background noise cannot cut sentences short; tap Interrupt anytime.',
    idleSpeechRmsFloor: 0.009,
    duringAgentSpeechRmsFloor: 0.99,
    sustainMsRequiredToBargeIn: 99999,
    blockMicDuringPlaybackUnlessManual: true,
  },
};

export const DOMAIN_KEYTERM_LEXICON: string[] = [
  'RoCEv2',
  'InfiniBand',
  'NVL72',
  'NVL4',
  'GB200',
  'GB300',
  'MI355X',
  'ASHRAE',
  'PUE',
  'RDHX',
  'CDU',
  'PPP-MII',
  'DVA',
  'TTFT',
  'TPOT',
  'SATCOM',
  'Crore',
  'Lakh',
  'Guwahati',
  'DoNER',
];

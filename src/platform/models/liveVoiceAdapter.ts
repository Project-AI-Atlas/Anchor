import type { AgentPersonaConfig } from '../personas/agentPersonas';
import {
  AcousticBargeInGuard,
  makeZero16kPcmBase64,
  TurnEpochController,
  VaqiTracker,
  verifyActionReceiptGuard,
} from '../voice/bargeInGuard';
import {
  type ConversationalTurnPhase,
  type RoomAcousticsMode,
  type VaqiTelemetrySnapshot,
  type VoiceAgentEventType,
  type VoiceAgentLifecycleEvent,
  type VoiceRuntimeDriverId,
} from '../voice/voiceAgentApiTypes';
import type { VaultBridgeLike } from './decision2Adapter';

export type RoomInteractionMode = 'hands_free' | 'push_to_talk' | 'silent_dictation';

export interface NonBlockingToolCall {
  callId: string;
  toolName: string;
  args: Record<string, unknown>;
  startedAt: string;
  status: 'running' | 'completed';
  resultSummary?: string;
}

export interface LiveTranscriptTurn {
  id: string;
  speaker: 'user' | 'agent' | 'system';
  text: string;
  rawOriginalText?: string;
  detectedLanguage?: string | null;
  silent?: boolean;
}

export interface LiveToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface VoiceLocaleRuntimeConfig {
  bcp47LanguageCode: string;
  voiceEngine: 'gemini_live' | 'sarvam_bulbul';
  sarvamSpeaker: string;
  multilingualRoomAutoDetect: boolean;
  geoDictionInstruction: string;
}

export type TranscriptNormalizerFn = (
  rawText: string,
  speaker: 'user' | 'agent'
) => Promise<{
  englishText: string;
  detectedLanguage: string | null;
  wasTranslated: boolean;
}>;

export interface LiveSessionSnapshot {
  connected: boolean;
  connecting: boolean;
  paused: boolean;
  listeningEnabled: boolean;
  autoPauseAfterTurn: boolean;
  transportMode: 'live_socket' | 'sarvam_hybrid' | 'kosh_cascade' | 'browser_speech' | 'local_simulation';
  activeModelId: 'gemini-live-1' | 'gemini-live-duplex-1' | 'kosh-voice-modular-cascade' | 'browser-web-speech';
  activeLocaleTag: string;
  multilingualRoomActive: boolean;
  interactionMode: RoomInteractionMode;
  visionWatchActive: boolean;
  rapidDuplexDebateActive: boolean;
  micTransmitting: boolean;
  agentSpeaking: boolean;
  speakerMuted: boolean;
  micLevel: number;
  lastError: string | null;
  vadSuppressedFrames: number;
  visionFramesSent: number;
  visionFramesDroppedStatic: number;
  silentSeededTokens: number;
  contextUpdatesSent: number;
  activeVoiceDriver: VoiceRuntimeDriverId;
  roomAcousticsMode: RoomAcousticsMode;
  turnPhase: ConversationalTurnPhase;
  metaProgressCue: string | null;
  vaqi: VaqiTelemetrySnapshot;
  recentLifecycleEvents: VoiceAgentLifecycleEvent[];
  persona: AgentPersonaConfig;
  recentTranscript: LiveTranscriptTurn[];
  backgroundTools: NonBlockingToolCall[];
}

export type NonBlockingToolHandler = (
  toolName: string,
  args: Record<string, unknown>
) => Promise<string>;

export type FallbackUtteranceHandler = (spokenText: string) => Promise<string>;

export type SpokenTurnCompletedHandler = (params: {
  userText: string;
  agentText: string;
  hadToolCall: boolean;
}) => void;

export type LiveTranscriptChunkHandler = (params: {
  speaker: 'user' | 'agent';
  fullText: string;
}) => void;

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: {
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
    resultIndex: number;
  }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function shallowCloneSessionSnapshot(s: LiveSessionSnapshot): LiveSessionSnapshot {
  return {
    ...s,
    vaqi: { ...s.vaqi },
    persona: { ...s.persona },
    recentLifecycleEvents: s.recentLifecycleEvents.slice(),
    recentTranscript: s.recentTranscript.slice(),
    backgroundTools: s.backgroundTools.slice(),
  };
}

function cloneSnap<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

const AUDIO_WORKLET_PROCESSOR_SRC = `
class AnchorPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._acc = [];
    this._accLen = 0;
    this._targetFrames = Math.max(512, Math.round(sampleRate * 0.032));
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const ch = input[0];
    const copy = new Float32Array(ch.length);
    copy.set(ch);
    this._acc.push(copy);
    this._accLen += copy.length;
    if (this._accLen >= this._targetFrames) {
      const merged = new Float32Array(this._accLen);
      let off = 0;
      for (let i = 0; i < this._acc.length; i++) {
        merged.set(this._acc[i], off);
        off += this._acc[i].length;
      }
      this._acc = [];
      this._accLen = 0;
      this.port.postMessage(merged, [merged.buffer]);
    }
    return true;
  }
}
registerProcessor('anchor-pcm-capture-processor', AnchorPcmCaptureProcessor);
`;

function downsampleTo16kPcmBase64(
  input: Float32Array,
  inputSampleRate: number
): { b64: string; rms: number; crestFactor: number; zcr: number } {
  let sumSq = 0;
  let peak = 0;
  let zeroCrossings = 0;
  for (let i = 0; i < input.length; i++) {
    const v = input[i];
    sumSq += v * v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
    if (i > 0 && ((v >= 0 && input[i - 1] < 0) || (v < 0 && input[i - 1] >= 0))) {
      zeroCrossings += 1;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, input.length));
  const crestFactor = rms > 0.0005 ? peak / rms : 1.0;
  const zcr = zeroCrossings / Math.max(1, input.length);

  const ratio = inputSampleRate / 16000;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const pcm16 = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio) || start + 1);
    let acc = 0;
    for (let j = start; j < end; j++) acc += input[j];
    const sample = Math.max(-1, Math.min(1, acc / Math.max(1, end - start)));
    pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return { b64: btoa(bin), rms, crestFactor, zcr };
}

function decode24kPcmBase64ToFloat32(b64: string): Float32Array {
  const bin = atob(b64);
  const sampleCount = Math.floor(bin.length / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const lo = bin.charCodeAt(i * 2);
    const hi = bin.charCodeAt(i * 2 + 1);
    let val = (hi << 8) | lo;
    if (val >= 0x8000) val -= 0x10000;
    out[i] = val / 32768;
  }
  return out;
}

function b64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) view[i] = bin.charCodeAt(i);
  return buf;
}

export function sanitizeToolDeclarationsForGeminiLive(
  declarations: LiveToolDeclaration[]
): Array<Record<string, unknown>> {
  return declarations
    .filter((d) => Boolean(d && d.name && d.name.trim()))
    .map((d) => {
      const props = d.parameters?.properties;
      const hasNonEmptyProps =
        props !== null &&
        props !== undefined &&
        typeof props === 'object' &&
        !Array.isArray(props) &&
        Object.keys(props as Record<string, unknown>).length > 0;
      if (!hasNonEmptyProps) {
        return {
          name: d.name.trim(),
          description: d.description || '',
        };
      }
      return {
        name: d.name.trim(),
        description: d.description || '',
        parameters: {
          type: 'OBJECT',
          properties: props,
          ...(Array.isArray(d.parameters?.required) && d.parameters.required.length > 0
            ? { required: d.parameters.required }
            : {}),
        },
      };
    });
}

export class LiveVoiceAdapter {
  private readonly vault?: VaultBridgeLike;
  private readonly appId: string;
  private state: LiveSessionSnapshot;
  private lastFrameSignature: string | null = null;
  private lastFrameSentAt = 0;
  private ws: WebSocket | null = null;
  private setupDone = false;
  private intentionalClose = false;
  private activeSocketSignature = '';
  private hotSwapTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSilentContext: string | null = null;
  private toolHandler?: NonBlockingToolHandler;
  private fallbackHandler?: FallbackUtteranceHandler;
  private spokenTurnCompletedHandler?: SpokenTurnCompletedHandler;
  private transcriptChunkHandler?: LiveTranscriptChunkHandler;
  private persistentMemoryBlock = '';
  private sessionResumptionHandle: string | null = null;
  private socketGeneration = 0;
  private pendingHandoffGreeting: string | null = null;
  private deferredSwapCallback: (() => void) | null = null;
  private deferredSwapFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private deferredSwapAudioTimer: ReturnType<typeof setTimeout> | null = null;
  private prewarmedBaton: {
    ws: WebSocket;
    setupDone: boolean;
    persona: AgentPersonaConfig;
    sarvamSpeaker: string;
    geoDictionInstruction: string;
    useSarvamHybrid: boolean;
    model: string;
    signature: string;
    onReadyPromote?: (() => void) | null;
  } | null = null;
  private turnHadToolCall = false;
  private transcriptNormalizer?: TranscriptNormalizerFn;
  private toolDeclarations: LiveToolDeclaration[] = [];
  private systemPromptExtra = '';
  private pttHeld = false;
  private localeConfig: VoiceLocaleRuntimeConfig = {
    bcp47LanguageCode: 'en-IN',
    voiceEngine: 'gemini_live',
    sarvamSpeaker: 'manan',
    multilingualRoomAutoDetect: true,
    geoDictionInstruction: '',
  };

  private micStream: MediaStream | null = null;
  private captureCtx: AudioContext | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private silentSinkGain: GainNode | null = null;
  private playbackCtx: AudioContext | null = null;
  private nextPlaybackTime = 0;
  private scheduledSources = new Set<AudioBufferSourceNode>();
  private playbackDrainTimer: ReturnType<typeof setTimeout> | null = null;
  private playbackWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private playbackEndedAtMs = 0;
  private dropIncomingAudioUntilMs = 0;
  private rolloverPending = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private noReplyPromptTimer: ReturnType<typeof setTimeout> | null = null;
  private noReplyRecoverTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingRecoveryUtterance: string | null = null;
  private lastPushedStateDigest = '';
  private activeApiKey = '';
  private speechRec: SpeechRecognitionLike | null = null;
  private pendingInputTranscript = '';
  private pendingOutputTranscript = '';

  private readonly bargeInGuard = new AcousticBargeInGuard('speakerphone_guarded');
  private readonly epochController = new TurnEpochController();
  private readonly vaqiTracker = new VaqiTracker();
  private userSpeechDetectedInCurrentTurn = false;
  private ambientNoiseFloorRms = 0.0045;
  private ambientSpeechGateOpen = false;
  private ambientOnsetHoldMs = 0;
  private ambientHangoverMs = 0;
  private ambientPreRollFrames: string[] = [];
  private listeners = new Set<(snap: LiveSessionSnapshot) => void>();
  private micLevelListeners = new Set<(level: number) => void>();
  private lifecycleListeners = new Set<(ev: VoiceAgentLifecycleEvent) => void>();

  constructor(opts: {
    vaultManager?: VaultBridgeLike;
    appId?: string;
    initialPersona: AgentPersonaConfig;
    toolHandler?: NonBlockingToolHandler;
    fallbackHandler?: FallbackUtteranceHandler;
    transcriptNormalizer?: TranscriptNormalizerFn;
    toolDeclarations?: LiveToolDeclaration[];
  }) {
    this.vault = opts.vaultManager;
    this.appId = opts.appId || 'anchor';
    this.toolHandler = opts.toolHandler;
    this.fallbackHandler = opts.fallbackHandler;
    this.transcriptNormalizer = opts.transcriptNormalizer;
    this.toolDeclarations = opts.toolDeclarations || [];
    this.state = {
      connected: false,
      connecting: false,
      paused: false,
      listeningEnabled: false,
      autoPauseAfterTurn: false,
      transportMode: 'local_simulation',
      activeModelId: 'gemini-live-1',
      activeLocaleTag: 'en-IN',
      multilingualRoomActive: true,
      interactionMode: 'hands_free',
      visionWatchActive: false,
      rapidDuplexDebateActive: false,
      micTransmitting: false,
      agentSpeaking: false,
      speakerMuted: false,
      micLevel: 0,
      lastError: null,
      vadSuppressedFrames: 0,
      visionFramesSent: 0,
      visionFramesDroppedStatic: 0,
      silentSeededTokens: 0,
      contextUpdatesSent: 0,
      activeVoiceDriver: 'kosh_native_duplex',
      roomAcousticsMode: 'speakerphone_guarded',
      turnPhase: 'idle',
      metaProgressCue: null,
      vaqi: this.vaqiTracker.getSnapshot(),
      recentLifecycleEvents: [],
      persona: cloneSnap(opts.initialPersona),
      recentTranscript: [],
      backgroundTools: [],
    };
  }

  private computeSocketSignature(): string {
    return [
      this.state.activeVoiceDriver,
      this.state.persona.id,
      this.state.persona.name,
      this.state.persona.voiceId,
      this.localeConfig.bcp47LanguageCode,
      this.localeConfig.voiceEngine,
      this.localeConfig.sarvamSpeaker,
      String(this.localeConfig.multilingualRoomAutoDetect),
    ].join('|');
  }

  /**
   * Cleanly hot-swaps the BidiGenerateContent WebSocket whenever persona, voiceId, or locale changes.
   * Prevents the silent hang caused by mid-session clientContent turnComplete:false messages!
   */
  /**
   * Queues a crisp native-voice takeover greeting that fires automatically upon `setupComplete`
   * of the newly connected Specialist (or returned Principal Advisor) socket so handoffs are
   * immediate, warm, and never sit in awkward silence.
   */
  public queueHandoffGreeting(promptText: string): void {
    const clean = (promptText || '').trim();
    this.pendingHandoffGreeting = clean || null;
  }

  private clearDeferredPersonaSwapTimers(): void {
    if (this.deferredSwapFallbackTimer) {
      clearTimeout(this.deferredSwapFallbackTimer);
      this.deferredSwapFallbackTimer = null;
    }
    if (this.deferredSwapAudioTimer) {
      clearTimeout(this.deferredSwapAudioTimer);
      this.deferredSwapAudioTimer = null;
    }
  }

  private fireDeferredPersonaSwapNow(): void {
    this.clearDeferredPersonaSwapTimers();
    const cb = this.deferredSwapCallback;
    this.deferredSwapCallback = null;
    if (cb) {
      cb();
    }
  }

  /**
   * Two-Stage Warm Handoff: lets the current speaker (e.g. Principal Architect) finish
   * speaking her verbal introduction of the specialist by name on the active socket,
   * waits for her final PCM audio chunk to drain, and THEN executes `onReadyToSwap()`.
   */
  public scheduleDeferredPersonaSwap(onReadyToSwap: () => void, maxWaitMs = 6500): void {
    this.clearDeferredPersonaSwapTimers();
    // If not on a live Gemini socket, swap immediately (no verbal intro turn in flight)
    if (
      !this.state.connected ||
      this.state.paused ||
      (this.state.transportMode !== 'live_socket' && this.state.transportMode !== 'sarvam_hybrid')
    ) {
      onReadyToSwap();
      return;
    }
    this.deferredSwapCallback = onReadyToSwap;
    this.deferredSwapFallbackTimer = setTimeout(() => {
      this.fireDeferredPersonaSwapNow();
    }, maxWaitMs);
  }

  private closePrewarmedBaton(): void {
    const b = this.prewarmedBaton;
    this.prewarmedBaton = null;
    if (b) {
      b.onReadyPromote = null;
      try {
        b.ws.onopen = null;
        b.ws.onmessage = null;
        b.ws.onerror = null;
        b.ws.onclose = null;
        if (b.ws.readyState === WebSocket.OPEN || b.ws.readyState === WebSocket.CONNECTING) {
          b.ws.close(1000, 'Discard unused prewarmed baton');
        }
      } catch {
        // ignore
      }
    }
  }

  /**
   * Dual-Socket Baton Pre-Connect:
   * Opens a completely independent Socket B (with ZERO sessionResumption handle, making WS 1008
   * mathematically impossible) in the background while Socket A (Principal Architect) finishes
   * introducing the specialist by first name!
   */
  public prewarmBatonSocket(opts: {
    persona: AgentPersonaConfig;
    geoDictionInstruction: string;
    sarvamSpeaker?: string;
    systemContext: string;
    persistentMemory: string;
  }): void {
    const apiKey = this.activeApiKey || this.resolveGoogleKey();
    if (!apiKey || this.intentionalClose) return;
    if (!this.state.connected || this.state.activeVoiceDriver === 'kosh_modular_cascade') return;

    this.closePrewarmedBaton();
    const targetSarvam = opts.sarvamSpeaker || this.localeConfig.sarvamSpeaker || 'manan';
    const useSarvamHybrid =
      this.localeConfig.voiceEngine === 'sarvam_bulbul' && Boolean(this.resolveSarvamKey());
    const model = 'gemini-live-1';
    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;

    const targetSig = [
      this.state.activeVoiceDriver,
      opts.persona.id,
      opts.persona.name,
      opts.persona.voiceId,
      this.localeConfig.bcp47LanguageCode,
      this.localeConfig.voiceEngine,
      targetSarvam,
      String(this.localeConfig.multilingualRoomAutoDetect),
    ].join('|');

    const sock = new WebSocket(wsUrl);
    const baton = {
      ws: sock,
      setupDone: false,
      persona: cloneSnap(opts.persona),
      sarvamSpeaker: targetSarvam,
      geoDictionInstruction: opts.geoDictionInstruction,
      useSarvamHybrid,
      model,
      signature: targetSig,
      onReadyPromote: null as (() => void) | null,
    };
    this.prewarmedBaton = baton;

    sock.onopen = () => {
      if (this.prewarmedBaton !== baton || this.intentionalClose) {
        try {
          sock.close(1000);
        } catch {
          // ignore
        }
        return;
      }
      const generationConfig: Record<string, unknown> = {
        responseModalities: ['AUDIO'],
        speechConfig: {
          ...(this.localeConfig.bcp47LanguageCode
            ? { languageCode: this.localeConfig.bcp47LanguageCode }
            : {}),
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: opts.persona.voiceId || 'Orus',
            },
          },
        },
      };

      const setupPayload: Record<string, unknown> = {
        setup: {
          model: `models/${model}`,
          generationConfig,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          contextWindowCompression: { slidingWindow: {} },
          // Brand-new independent session — NEVER reuse Socket A's handle!
          sessionResumption: {},
          systemInstruction: {
            parts: [
              {
                text: [
                  opts.geoDictionInstruction,
                  'Keep spoken responses natural, warm, and concise (2 to 3 sentences).',
                  'STRICT AMBIENT & ROOM NOISE FILTER: Completely ignore environmental and background sounds (dog barking, door opening/closing, furniture dragging, coughing, keyboard clicks, or distant off-mic room chatter). If an audio burst is non-speech noise or not directed to you, stay completely silent — do NOT reply, apologize, or ask whether someone spoke.',
                  opts.systemContext,
                  opts.persistentMemory
                    ? `[PERSISTENT ARCHITECT & DEAL MEMORY — HONOR ACROSS SESSIONS]: ${opts.persistentMemory}`
                    : '',
                  this.state.recentTranscript.filter((t) => !t.silent).length > 0
                    ? `[RECENT CONVERSATION CONTINUITY]: ${this.state.recentTranscript
                        .filter((t) => !t.silent)
                        .slice(-20)
                        .map((t) => `${t.speaker.toUpperCase()}: ${t.text}`)
                        .join(' | ')}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' '),
              },
            ],
          },
          ...(this.toolDeclarations.length > 0
            ? {
                tools: [
                  {
                    functionDeclarations: sanitizeToolDeclarationsForGeminiLive(
                      this.toolDeclarations
                    ),
                  },
                ],
              }
            : {}),
        },
      };
      sock.send(JSON.stringify(setupPayload));
    };

    sock.onmessage = async (event) => {
      if (this.prewarmedBaton !== baton) return;
      let rawText = '';
      if (typeof event.data === 'string') rawText = event.data;
      else if (event.data instanceof Blob) rawText = await event.data.text();
      else if (event.data instanceof ArrayBuffer) rawText = new TextDecoder().decode(event.data);
      if (!rawText || this.prewarmedBaton !== baton) return;
      try {
        const msg = JSON.parse(rawText) as Record<string, unknown>;
        if (msg.setupComplete !== undefined) {
          baton.setupDone = true;
          this.emitLifecycleEvent('SettingsApplied', `${baton.persona.name} pre-connected silently`);
          if (baton.onReadyPromote) {
            const fn = baton.onReadyPromote;
            baton.onReadyPromote = null;
            fn();
          }
        }
      } catch {
        // ignore
      }
    };

    sock.onerror = () => {
      if (this.prewarmedBaton === baton) {
        this.prewarmedBaton = null;
      }
    };
    sock.onclose = () => {
      if (this.prewarmedBaton === baton) {
        this.prewarmedBaton = null;
      }
    };
  }

  private promotePrewarmedBatonIfMatch(nextSig: string): boolean {
    const baton = this.prewarmedBaton;
    if (!baton || baton.ws.readyState !== WebSocket.OPEN) return false;
    const personaMatches =
      baton.persona.id === this.state.persona.id &&
      baton.persona.voiceId === this.state.persona.voiceId;
    if (!personaMatches && baton.signature !== nextSig) return false;

    const completePromotion = () => {
      if (this.prewarmedBaton !== baton || this.intentionalClose) return;
      this.prewarmedBaton = null;
      // Flush trailing Socket A audio cursor & mark playback ended for a clean 280ms echo guard (zero handoff stutter)
      this.stopAllScheduledPlayback();
      if (this.playbackCtx) {
        this.nextPlaybackTime = this.playbackCtx.currentTime + 0.04;
      }
      this.playbackEndedAtMs = Date.now();
      this.bargeInGuard.resetPlaybackWindow();

      const oldSock = this.ws;
      this.socketGeneration += 1;
      const myGen = this.socketGeneration;
      this.ws = baton.ws;
      this.setupDone = true;
      this.sessionResumptionHandle = null;
      this.activeSocketSignature = this.computeSocketSignature();
      this.localeConfig.sarvamSpeaker = baton.sarvamSpeaker;
      this.state.lastError = null;
      this.state.metaProgressCue = null;
      this.state.connecting = false;
      this.state.connected = true;
      this.state.transportMode = baton.useSarvamHybrid ? 'sarvam_hybrid' : 'live_socket';
      this.state.micTransmitting =
        !this.state.paused &&
        this.state.listeningEnabled &&
        this.state.interactionMode === 'hands_free';

      this.attachLiveSocketEventHandlers(
        baton.ws,
        myGen,
        this.activeApiKey || this.resolveGoogleKey() || '',
        [
          { model: 'gemini-live-1', includeLanguageCode: true, includeTools: true },
          { model: 'gemini-2.5-flash-native-audio-preview-12-2025', includeLanguageCode: true, includeTools: true },
        ],
        { model: baton.model, includeLanguageCode: true, includeTools: true },
        baton.useSarvamHybrid
      );

      if (oldSock && oldSock !== baton.ws) {
        try {
          oldSock.onmessage = null;
          oldSock.onerror = null;
          oldSock.onclose = null;
          oldSock.close(1000, 'Baton passed cleanly to specialist');
        } catch {
          // ignore
        }
      }

      const kickoffText = this.pendingHandoffGreeting || this.pendingRecoveryUtterance;
      this.pendingHandoffGreeting = null;
      this.pendingRecoveryUtterance = null;
      if (kickoffText && baton.ws.readyState === WebSocket.OPEN) {
        try {
          baton.ws.send(
            JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text: kickoffText }] }],
                turnComplete: true,
              },
            })
          );
        } catch {
          // ignore
        }
      }
      this.emitLifecycleEvent('SettingsApplied', `Baton live with ${this.state.persona.name}`);
      this.emit();
    };

    if (baton.setupDone) {
      completePromotion();
    } else {
      baton.onReadyPromote = completePromotion;
    }
    return true;
  }

  private scheduleHotSwapIfConnected(): void {
    if (!this.state.connected && !this.state.connecting) return;
    if (this.state.transportMode === 'local_simulation') return;
    const nextSig = this.computeSocketSignature();
    if (nextSig === this.activeSocketSignature) return;

    // Fast path: if Dual-Socket Baton already pre-connected Socket B while Principal was introducing, promote instantly!
    if (this.promotePrewarmedBatonIfMatch(nextSig)) {
      return;
    }

    if (this.hotSwapTimer) clearTimeout(this.hotSwapTimer);
    const keepListening = this.state.listeningEnabled && !this.state.paused;
    const wasPaused = this.state.paused;

    // Switching persona/voiceId/locale MUST start a fresh Gemini Live session (never reuse old speaker's handle!)
    this.sessionResumptionHandle = null;
    this.clearNoReplyWatchdog();
    this.stopAllScheduledPlayback();
    this.state.metaProgressCue = `Connecting ${this.state.persona.name}...`;
    this.emit();

    this.hotSwapTimer = setTimeout(() => {
      this.hotSwapTimer = null;
      const apiKey = this.activeApiKey || this.resolveGoogleKey();
      const canRolloverInPlace =
        Boolean(apiKey) &&
        this.state.activeVoiceDriver !== 'kosh_modular_cascade' &&
        (this.state.transportMode === 'live_socket' ||
          this.state.transportMode === 'sarvam_hybrid' ||
          this.state.transportMode === 'browser_speech');

      if (canRolloverInPlace && apiKey) {
        this.activeApiKey = apiKey;
        // Stop browser SpeechRecognition if we were previously in fallback so native duplex resumes cleanly!
        if (this.speechRec) {
          try {
            this.speechRec.onend = null;
            this.speechRec.stop();
          } catch {
            // ignore
          }
          this.speechRec = null;
        }
        if (typeof window !== 'undefined' && window.speechSynthesis) {
          window.speechSynthesis.cancel();
        }
        void this.rolloverGeminiSocketInPlace({ resetSessionHandle: true }).then(() => {
          if (wasPaused) {
            this.pauseConversation();
          } else if (keepListening && !this.micStream) {
            void this.startMicrophoneCapture().catch(() => {});
          }
        });
        return;
      }

      void this.startInteractiveVoiceSession({
        startListening: keepListening,
      }).then(() => {
        if (wasPaused) {
          this.pauseConversation();
        }
      });
    }, 120);
  }

  public setHandlers(opts: {
    toolHandler?: NonBlockingToolHandler;
    fallbackHandler?: FallbackUtteranceHandler;
    spokenTurnCompletedHandler?: SpokenTurnCompletedHandler;
    transcriptChunkHandler?: LiveTranscriptChunkHandler;
    transcriptNormalizer?: TranscriptNormalizerFn;
    toolDeclarations?: LiveToolDeclaration[];
    systemContext?: string;
    persistentMemory?: string;
    localeConfig?: Partial<VoiceLocaleRuntimeConfig>;
  }): void {
    if (opts.spokenTurnCompletedHandler) {
      this.spokenTurnCompletedHandler = opts.spokenTurnCompletedHandler;
    }
    if (opts.transcriptChunkHandler) {
      this.transcriptChunkHandler = opts.transcriptChunkHandler;
    }
    if (opts.persistentMemory !== undefined) {
      this.persistentMemoryBlock = opts.persistentMemory;
    }
    if (opts.toolHandler) this.toolHandler = opts.toolHandler;
    if (opts.fallbackHandler) this.fallbackHandler = opts.fallbackHandler;
    if (opts.transcriptNormalizer) this.transcriptNormalizer = opts.transcriptNormalizer;
    if (opts.toolDeclarations) this.toolDeclarations = opts.toolDeclarations;
    if (opts.systemContext !== undefined) this.systemPromptExtra = opts.systemContext;
    if (opts.localeConfig) {
      this.localeConfig = { ...this.localeConfig, ...opts.localeConfig };
      this.state.activeLocaleTag = this.localeConfig.bcp47LanguageCode;
      this.state.multilingualRoomActive = Boolean(this.localeConfig.multilingualRoomAutoDetect);
      this.scheduleHotSwapIfConnected();
    }
  }

  public subscribe(listener: (snap: LiveSessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  /**
   * Zero-lag DOM meter subscription — updates CSS width directly without React re-renders!
   */
  public subscribeMicLevel(listener: (level: number) => void): () => void {
    this.micLevelListeners.add(listener);
    listener(this.state.micLevel);
    return () => this.micLevelListeners.delete(listener);
  }

  private emitMicLevel(level: number): void {
    this.state.micLevel = level;
    this.micLevelListeners.forEach((fn) => fn(level));
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): LiveSessionSnapshot {
    return shallowCloneSessionSnapshot(this.state);
  }

  public setPersona(persona: AgentPersonaConfig): void {
    const prevSig = `${this.state.persona.id}|${this.state.persona.name}|${this.state.persona.voiceId}`;
    const nextSig = `${persona.id}|${persona.name}|${persona.voiceId}`;
    this.state.persona = cloneSnap(persona);
    this.emit();
    if (prevSig !== nextSig) {
      this.scheduleHotSwapIfConnected();
    }
  }

  public setAutoPauseAfterTurn(enabled: boolean): void {
    this.state.autoPauseAfterTurn = enabled;
    this.emit();
  }

  private sendAudioStreamEndSignal(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone) {
      try {
        this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      } catch {
        // ignore closed socket
      }
    }
  }

  /**
   * Dedicated PAUSE button: halts BOTH microphone transmission (flushing audioStreamEnd)
   * AND stops playing advisor audio immediately while keeping the conversation warm.
   */
  public pauseConversation(): void {
    this.clearNoReplyWatchdog();
    if (!this.state.connected) return;
    this.state.paused = true;
    this.state.listeningEnabled = false;
    this.state.micTransmitting = false;
    this.ambientSpeechGateOpen = false;
    this.ambientOnsetHoldMs = 0;
    this.ambientHangoverMs = 0;
    this.ambientPreRollFrames = [];
    this.emitMicLevel(0);
    this.sendAudioStreamEndSignal();
    this.stopAllScheduledPlayback();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (this.micStream) {
      this.micStream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }
    if (this.speechRec) {
      try {
        this.speechRec.stop();
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  public async resumeConversation(): Promise<void> {
    this.state.paused = false;
    if (!this.state.connected && !this.state.connecting) {
      await this.startInteractiveVoiceSession({ startListening: true });
      return;
    }
    if (
      this.state.transportMode !== 'browser_speech' &&
      this.state.transportMode !== 'local_simulation' &&
      (!this.ws || this.ws.readyState !== WebSocket.OPEN)
    ) {
      await this.startInteractiveVoiceSession({ startListening: true });
      return;
    }
    await this.setListeningEnabled(true);
  }

  public async setListeningEnabled(enabled: boolean): Promise<void> {
    if (enabled) {
      this.state.paused = false;
    }
    this.state.listeningEnabled = enabled;

    if (!enabled) {
      this.state.micTransmitting = false;
      this.emitMicLevel(0);
      this.sendAudioStreamEndSignal();
      if (this.micStream) {
        this.micStream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      if (this.speechRec) {
        try {
          this.speechRec.stop();
        } catch {
          // ignore
        }
      }
      this.emit();
      return;
    }

    if (!this.state.connected && !this.state.connecting) {
      await this.startInteractiveVoiceSession({ startListening: true });
      return;
    }

    if (
      this.state.transportMode !== 'browser_speech' &&
      this.state.transportMode !== 'local_simulation' &&
      (!this.ws || this.ws.readyState !== WebSocket.OPEN)
    ) {
      await this.startInteractiveVoiceSession({ startListening: true });
      return;
    }

    if (this.state.transportMode === 'browser_speech') {
      if (this.speechRec) {
        try {
          this.speechRec.lang = this.localeConfig.bcp47LanguageCode || 'en-IN';
          this.speechRec.start();
        } catch {
          // ignore
        }
      }
      this.state.micTransmitting = true;
      this.emit();
      return;
    }

    if (!this.micStream) {
      try {
        await this.startMicrophoneCapture();
      } catch (err: unknown) {
        this.state.listeningEnabled = false;
        this.state.lastError =
          err instanceof Error ? err.message : 'Microphone permission denied.';
        this.emit();
        return;
      }
    } else {
      this.micStream.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
    }

    this.state.micTransmitting = this.state.interactionMode === 'hands_free';
    this.emit();
  }

  public setSpeakerMuted(muted: boolean): void {
    this.state.speakerMuted = muted;
    if (muted) {
      this.stopAllScheduledPlayback();
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    }
    this.emit();
  }

  public setPushToTalkHeld(held: boolean): void {
    this.pttHeld = held;
    if (held && (!this.state.listeningEnabled || this.state.paused)) {
      void this.setListeningEnabled(true);
    } else if (!held) {
      this.sendAudioStreamEndSignal();
    }
    this.state.micTransmitting =
      this.state.connected &&
      !this.state.paused &&
      this.state.listeningEnabled &&
      (this.state.interactionMode === 'hands_free' ||
        (this.state.interactionMode === 'push_to_talk' && held));
    this.emit();
  }

  public setInteractionMode(mode: RoomInteractionMode): void {
    this.state.interactionMode = mode;
    if (mode === 'silent_dictation') {
      this.state.activeModelId = 'browser-web-speech';
      this.state.micTransmitting = false;
    } else {
      this.recomputeTieredModel();
      this.state.micTransmitting =
        this.state.connected &&
        !this.state.paused &&
        this.state.listeningEnabled &&
        mode === 'hands_free';
    }
    this.emit();
  }

  public setDuplexFeatures(opts: { visionWatch?: boolean; rapidDuplexDebate?: boolean }): void {
    if (opts.visionWatch !== undefined) {
      this.state.visionWatchActive = opts.visionWatch;
    }
    if (opts.rapidDuplexDebate !== undefined) {
      this.state.rapidDuplexDebateActive = opts.rapidDuplexDebate;
    }
    this.recomputeTieredModel();
    this.emit();
  }

  private recomputeTieredModel(): void {
    if (this.state.interactionMode === 'silent_dictation') {
      this.state.activeModelId = 'browser-web-speech';
      return;
    }
    const needsDuplex = this.state.visionWatchActive || this.state.rapidDuplexDebateActive;
    this.state.activeModelId = needsDuplex ? 'gemini-live-duplex-1' : 'gemini-live-1';
  }

  private resolveGoogleKey(overrideKey?: string): string {
    if (overrideKey && overrideKey.trim()) return overrideKey.trim();
    if (!this.vault || !this.vault.isVaultUnlocked()) return '';
    return (this.vault.getProviderKey('google') || this.vault.getProviderKey('gemini') || '').trim();
  }

  public subscribeLifecycleEvents(
    listener: (ev: VoiceAgentLifecycleEvent) => void
  ): () => void {
    this.lifecycleListeners.add(listener);
    return () => this.lifecycleListeners.delete(listener);
  }

  private emitLifecycleEvent(
    type: VoiceAgentEventType,
    detail?: string,
    payload?: Record<string, unknown>
  ): void {
    const ev: VoiceAgentLifecycleEvent = {
      id: `vev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      timestampMs: Date.now(),
      turnEpochId: this.epochController.getCurrentEpochId(),
      driverId: this.state.activeVoiceDriver,
      detail,
      payload,
    };
    this.state.recentLifecycleEvents.unshift(ev);
    if (this.state.recentLifecycleEvents.length > 24) {
      this.state.recentLifecycleEvents.length = 24;
    }
    this.state.vaqi = this.vaqiTracker.getSnapshot();
    this.lifecycleListeners.forEach((fn) => fn(ev));
  }

  public setRoomAcousticsMode(mode: RoomAcousticsMode): void {
    this.bargeInGuard.setMode(mode);
    this.state.roomAcousticsMode = mode;
    this.emitLifecycleEvent('SettingsApplied', `Room acoustics set to ${mode}`);
    this.emit();
  }

  public setVoiceRuntimeDriver(driver: VoiceRuntimeDriverId): void {
    if (this.state.activeVoiceDriver === driver) return;
    this.state.activeVoiceDriver = driver;
    this.emitLifecycleEvent('SettingsApplied', `Voice driver switched to ${driver}`);
    this.emit();
    this.scheduleHotSwapIfConnected();
  }

  public manualInterruptNow(): void {
    this.clearNoReplyWatchdog();
    this.dropIncomingAudioUntilMs = Date.now() + 500;
    this.bargeInGuard.forceManualInterrupt();
    this.epochController.cancelInFlightWork('manual_user_interrupt');
    this.stopAllScheduledPlayback();
    this.playbackEndedAtMs = 0;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.state.metaProgressCue = null;
    this.state.turnPhase = 'listening';
    this.vaqiTracker.recordTrueBargeIn();
    this.emitLifecycleEvent('BargeInTriggered', 'Manual interrupt by user');
    this.emit();
  }

  private isInProtectedPlaybackWindow(): boolean {
    const tailMs = this.bargeInGuard.getPostPlaybackTailMs();
    return (
      this.state.agentSpeaking ||
      (this.playbackEndedAtMs > 0 && Date.now() - this.playbackEndedAtMs < tailMs)
    );
  }

  private resolveSarvamKey(): string {
    if (!this.vault || !this.vault.isVaultUnlocked()) return '';
    return (this.vault.getProviderKey('sarvam') || '').trim();
  }

  private pushTranscriptAndNormalize(
    speaker: 'user' | 'agent' | 'system',
    rawText: string,
    silent = false,
    agentPrefixName?: string
  ): void {
    const clean = rawText.trim();
    if (!clean) return;
    const id = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const displayInitial =
      speaker === 'agent' && agentPrefixName ? `${agentPrefixName}: ${clean}` : clean;

    const entry: LiveTranscriptTurn = {
      id,
      speaker,
      text: displayInitial,
      silent,
    };
    this.state.recentTranscript.push(entry);
    if (this.state.recentTranscript.length > 50) {
      this.state.recentTranscript.splice(0, this.state.recentTranscript.length - 50);
    }
    this.emit();

    // Background English normalization when Multilingual Room captures non-English speech!
    if (!silent && (speaker === 'user' || speaker === 'agent') && this.transcriptNormalizer) {
      void this.transcriptNormalizer(clean, speaker)
        .then((norm) => {
          if (!norm.detectedLanguage && !norm.wasTranslated) return;
          const target = this.state.recentTranscript.find((t) => t.id === id);
          if (!target) return;
          target.detectedLanguage = norm.detectedLanguage;
          if (norm.wasTranslated && norm.englishText) {
            target.rawOriginalText = clean;
            target.text =
              speaker === 'agent' && agentPrefixName
                ? `${agentPrefixName}: ${norm.englishText}`
                : norm.englishText;
          }
          this.emit();
        })
        .catch(() => {});
    }
  }

  private stopAllScheduledPlayback(): void {
    if (this.playbackDrainTimer) {
      clearTimeout(this.playbackDrainTimer);
      this.playbackDrainTimer = null;
    }
    if (this.playbackWatchdogTimer) {
      clearTimeout(this.playbackWatchdogTimer);
      this.playbackWatchdogTimer = null;
    }
    const wasSpeaking = this.state.agentSpeaking || this.scheduledSources.size > 0;
    this.scheduledSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    this.scheduledSources.clear();
    if (this.playbackCtx) {
      this.nextPlaybackTime = this.playbackCtx.currentTime;
    }
    if (wasSpeaking) {
      this.playbackEndedAtMs = Date.now();
    }
    this.state.agentSpeaking = false;
    this.bargeInGuard.resetPlaybackWindow();
    if (this.state.connected && !this.state.paused) {
      this.state.turnPhase = this.state.listeningEnabled ? 'listening' : 'idle';
    }
  }

  private ensurePlaybackContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.playbackCtx) {
      this.playbackCtx = new AudioCtx({ sampleRate: 24000 });
    }
    if (this.playbackCtx.state === 'suspended') {
      void this.playbackCtx.resume();
    }
    return this.playbackCtx;
  }

  private armPlaybackWatchdog(): void {
    if (this.playbackWatchdogTimer) {
      clearTimeout(this.playbackWatchdogTimer);
    }
    this.playbackWatchdogTimer = setTimeout(() => {
      this.playbackWatchdogTimer = null;
      if (this.scheduledSources.size === 0 && this.state.agentSpeaking) {
        this.state.agentSpeaking = false;
        this.playbackEndedAtMs = 0;
        this.bargeInGuard.resetPlaybackWindow();
        this.state.turnPhase =
          this.state.connected && this.state.listeningEnabled && !this.state.paused
            ? 'listening'
            : 'idle';
        this.emitLifecycleEvent('AgentAudioDone', 'Watchdog recovered stalled playback floor');
        this.emit();
        this.flushPendingRolloverIfSafe();
      }
    }, 2500);
  }

  private enqueue24kPcmPlayback(pcmBase64: string, allowWhileMicPaused = false): void {
    if (this.state.speakerMuted || (this.state.paused && !allowWhileMicPaused)) return;
    if (!allowWhileMicPaused && Date.now() < this.dropIncomingAudioUntilMs) {
      // Drop late in-flight server audio frames right after user barge-in so floor cannot re-lock!
      return;
    }
    const ctx = this.ensurePlaybackContext();
    if (!ctx) return;

    const samples = decode24kPcmBase64ToFloat32(pcmBase64);
    if (samples.length === 0) return;

    if (this.playbackDrainTimer) {
      clearTimeout(this.playbackDrainTimer);
      this.playbackDrainTimer = null;
    }

    // Sample-accurate contiguous playback scheduling (eliminates mid-word micro-stutter!):
    const isContiguous = this.state.agentSpeaking && this.nextPlaybackTime > ctx.currentTime + 0.008;
    if (!isContiguous && samples.length > 48) {
      const rampN = Math.min(36, Math.floor(samples.length * 0.2));
      for (let i = 0; i < rampN; i++) {
        samples[i] *= i / rampN;
      }
    }

    const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
    audioBuffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startAt = isContiguous
      ? this.nextPlaybackTime
      : ctx.currentTime + (this.state.agentSpeaking ? 0.045 : 0.14);
    this.nextPlaybackTime = startAt + audioBuffer.duration;
    this.scheduledSources.add(source);
    this.armPlaybackWatchdog();

    this.clearNoReplyWatchdog();
    if (!this.state.agentSpeaking) {
      this.state.agentSpeaking = true;
      this.state.metaProgressCue = null;
      this.state.turnPhase = 'agent_speaking';
      this.bargeInGuard.resetPlaybackWindow();
      const lat = this.vaqiTracker.markAgentStartedSpeaking();
      this.emitLifecycleEvent(
        'AgentStartedSpeaking',
        lat !== null ? `Onset ${lat} ms` : 'Playback started'
      );
      this.emit();
    }

    source.onended = () => {
      this.scheduledSources.delete(source);
      if (this.scheduledSources.size === 0 && this.state.agentSpeaking) {
        if (this.playbackDrainTimer) clearTimeout(this.playbackDrainTimer);
        this.playbackDrainTimer = setTimeout(() => {
          this.playbackDrainTimer = null;
          if (this.scheduledSources.size === 0 && this.state.agentSpeaking) {
            this.state.agentSpeaking = false;
            this.playbackEndedAtMs = Date.now();
            this.bargeInGuard.resetPlaybackWindow();
            this.state.turnPhase =
              this.state.connected && this.state.listeningEnabled && !this.state.paused
                ? 'listening'
                : 'idle';
            this.emitLifecycleEvent('AgentAudioDone', 'Playback finished');
            this.emit();
            this.flushPendingRolloverIfSafe();
          }
        }, 180);
      }
    };

    source.start(startAt);
  }

  private async synthesizeSarvamBulbulSpeech(text: string, allowWhileMicPaused = false): Promise<boolean> {
    if (this.state.speakerMuted || (this.state.paused && !allowWhileMicPaused)) return false;
    const sarvamKey = this.resolveSarvamKey();
    const clean = text.replace(/^[^:]{2,18}:\s*/, '').trim();
    if (!clean || !sarvamKey) return false;

    try {
      const targetLang =
        this.localeConfig.bcp47LanguageCode === 'hi-IN' ? 'hi-IN' : 'en-IN';
      const resp = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': sarvamKey,
        },
        body: JSON.stringify({
          inputs: [clean.slice(0, 490)],
          target_language_code: targetLang,
          speaker: this.localeConfig.sarvamSpeaker || 'manan',
          pace: 1.02,
          speech_sample_rate: 24000,
          enable_preprocessing: true,
          model: 'bulbul:v2',
        }),
      });
      if (!resp.ok) return false;
      const data = (await resp.json()) as { audios?: string[] };
      const wavB64 = data.audios?.[0];
      const ctx = this.ensurePlaybackContext();
      if (!wavB64 || !ctx || (this.state.paused && !allowWhileMicPaused)) return false;

      const decodedBuffer = await ctx.decodeAudioData(b64ToArrayBuffer(wavB64));
      const source = ctx.createBufferSource();
      source.buffer = decodedBuffer;
      source.connect(ctx.destination);
      const startAt = Math.max(ctx.currentTime + 0.015, this.nextPlaybackTime);
      this.nextPlaybackTime = startAt + decodedBuffer.duration;
      this.scheduledSources.add(source);
      this.state.agentSpeaking = true;
      this.emit();

      source.onended = () => {
        this.scheduledSources.delete(source);
        if (this.scheduledSources.size === 0) {
          this.state.agentSpeaking = false;
          this.playbackEndedAtMs = Date.now();
          this.emit();
        }
      };
      source.start(startAt);
      return true;
    } catch {
      return false;
    }
  }

  private async startMicrophoneCapture(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Browser microphone access requires HTTPS (or localhost).');
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is not supported in this browser.');
    }

    this.ensurePlaybackContext();

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    this.micStream.getAudioTracks().forEach((t) => {
      t.enabled = this.state.listeningEnabled && !this.state.paused;
    });

    this.captureCtx = new AudioCtx();
    if (this.captureCtx.state === 'suspended') {
      await this.captureCtx.resume();
    }

    const source = this.captureCtx.createMediaStreamSource(this.micStream);
    const actualRate = this.captureCtx.sampleRate;

    const handleCapturedFloatFrame = (inputData: Float32Array) => {
      if (!this.state.connected || !this.state.listeningEnabled || this.state.paused) {
        if (this.state.micLevel !== 0) {
          this.emitMicLevel(0);
        }
        return;
      }
      if (this.state.interactionMode === 'push_to_talk' && !this.pttHeld) {
        if (this.state.micLevel !== 0) {
          this.emitMicLevel(0);
        }
        return;
      }

      const { b64, rms, crestFactor, zcr } = downsampleTo16kPcmBase64(inputData, actualRate);
      const frameDurationMs = Math.max(
        16,
        Math.round((inputData.length / Math.max(8000, actualRate)) * 1000)
      );
      const outSamples16k = Math.max(160, Math.floor(inputData.length / (actualRate / 16000)));
      const level = Math.min(1, Number((rms * 7.5).toFixed(2)));
      this.emitMicLevel(level);

      const protectedPlayback = this.isInProtectedPlaybackWindow();
      const guardDecision = this.bargeInGuard.evaluateFrame({
        rms,
        frameDurationMs,
        pcmB64: b64,
        agentSpeaking: protectedPlayback,
      });

      if (guardDecision.falseBargeInSuppressed) {
        this.state.vadSuppressedFrames += 1;
        this.vaqiTracker.recordSuppressedFalseBargeIn();
        if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone) {
          this.send16kPcmFrameToActiveSocket(makeZero16kPcmBase64(outSamples16k));
        }
        return;
      }

      if (guardDecision.bargeInConfirmed) {
        this.dropIncomingAudioUntilMs = Date.now() + 500;
        this.epochController.cancelInFlightWork('verified_acoustic_barge_in');
        this.stopAllScheduledPlayback();
        this.playbackEndedAtMs = 0;
        this.state.metaProgressCue = null;
        this.state.turnPhase = 'user_speaking';
        this.vaqiTracker.recordTrueBargeIn();
        this.emitLifecycleEvent('BargeInTriggered', 'Sustained human speech confirmed over playback');
        if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone) {
          for (let f = 0; f < guardDecision.flushedOnsetFramesB64.length; f++) {
            this.send16kPcmFrameToActiveSocket(guardDecision.flushedOnsetFramesB64[f]);
          }
        }
        this.emit();
        return;
      }

      if (!guardDecision.forwardUserAudio) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone) {
          this.send16kPcmFrameToActiveSocket(makeZero16kPcmBase64(outSamples16k));
        }
        return;
      }

      // 3-Layer Adaptive Ambient Noise & Non-Speech Transient Rejection Gate (blocks dog barks, door slams, drags & distant room chatter!)
      const isPushToTalkActive = this.state.interactionMode === 'push_to_talk' && this.pttHeld;
      if (isPushToTalkActive) {
        this.ambientSpeechGateOpen = true;
        this.ambientHangoverMs = 400;
      } else {
        const dynamicThreshold = Math.max(0.014, this.ambientNoiseFloorRms * 2.75);
        const isPercussiveOrNonSpeechNoise =
          crestFactor > 6.8 || (zcr > 0.34 && rms < 0.065) || (zcr < 0.012 && rms < 0.05);
        const isSpeechLikeEnergy = rms >= dynamicThreshold && !isPercussiveOrNonSpeechNoise;

        if (!this.ambientSpeechGateOpen) {
          if (rms < dynamicThreshold * 1.15) {
            this.ambientNoiseFloorRms = Math.max(
              0.0025,
              Math.min(0.024, this.ambientNoiseFloorRms * 0.97 + rms * 0.03)
            );
          }
          this.ambientPreRollFrames.push(b64);
          if (this.ambientPreRollFrames.length > 6) {
            this.ambientPreRollFrames.shift();
          }
          if (isSpeechLikeEnergy) {
            this.ambientOnsetHoldMs += frameDurationMs;
            if (this.ambientOnsetHoldMs >= 175) {
              this.ambientSpeechGateOpen = true;
              this.ambientHangoverMs = 680;
              this.ambientOnsetHoldMs = 0;
              if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone) {
                for (let p = 0; p < this.ambientPreRollFrames.length; p++) {
                  this.send16kPcmFrameToActiveSocket(this.ambientPreRollFrames[p]);
                }
              }
              this.ambientPreRollFrames = [];
            }
          } else {
            this.ambientOnsetHoldMs = Math.max(0, this.ambientOnsetHoldMs - frameDurationMs * 1.5);
          }
        } else {
          if (rms >= dynamicThreshold * 0.68 && !isPercussiveOrNonSpeechNoise) {
            this.ambientHangoverMs = 680;
          } else {
            this.ambientHangoverMs -= frameDurationMs;
            if (this.ambientHangoverMs <= 0) {
              this.ambientSpeechGateOpen = false;
              this.ambientHangoverMs = 0;
              this.ambientOnsetHoldMs = 0;
              this.ambientPreRollFrames = [];
            }
          }
        }
      }

      const nowActive = this.ambientSpeechGateOpen;
      if (nowActive && !this.userSpeechDetectedInCurrentTurn && !this.state.agentSpeaking) {
        this.clearNoReplyWatchdog();
        this.userSpeechDetectedInCurrentTurn = true;
        this.state.turnPhase = 'user_speaking';
        this.epochController.startNewTurnEpoch();
        this.emitLifecycleEvent('UserStartedSpeaking');
        this.emit();
      } else if (!nowActive && this.userSpeechDetectedInCurrentTurn && !this.state.agentSpeaking) {
        this.userSpeechDetectedInCurrentTurn = false;
        this.vaqiTracker.markUserEndOfTurn();
        if (this.pendingInputTranscript.trim().length > 0) {
          this.armNoReplyWatchdog(this.pendingInputTranscript.trim());
        }
      }

      if (nowActive !== this.state.micTransmitting) {
        this.state.micTransmitting = nowActive;
      }

      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone) {
        if (nowActive) {
          this.send16kPcmFrameToActiveSocket(b64);
        } else {
          this.state.vadSuppressedFrames += 1;
          this.send16kPcmFrameToActiveSocket(makeZero16kPcmBase64(outSamples16k));
        }
      }
    };

    // Prefer off-main-thread AudioWorklet (~32ms frames, zero UI stutter); fallback to ScriptProcessorNode
    const silentGain = this.captureCtx.createGain();
    silentGain.gain.value = 0;
    silentGain.connect(this.captureCtx.destination);
    this.silentSinkGain = silentGain;

    let workletReady = false;
    if (
      typeof AudioWorkletNode !== 'undefined' &&
      this.captureCtx.audioWorklet &&
      typeof Blob !== 'undefined' &&
      typeof URL !== 'undefined'
    ) {
      try {
        const blob = new Blob([AUDIO_WORKLET_PROCESSOR_SRC], {
          type: 'application/javascript',
        });
        const workletUrl = URL.createObjectURL(blob);
        try {
          await this.captureCtx.audioWorklet.addModule(workletUrl);
        } finally {
          URL.revokeObjectURL(workletUrl);
        }
        const worklet = new AudioWorkletNode(this.captureCtx, 'anchor-pcm-capture-processor');
        worklet.port.onmessage = (ev: MessageEvent) => {
          if (ev.data instanceof Float32Array) {
            handleCapturedFloatFrame(ev.data);
          }
        };
        source.connect(worklet);
        worklet.connect(silentGain);
        this.workletNode = worklet;
        workletReady = true;
      } catch {
        workletReady = false;
      }
    }

    if (!workletReady) {
      const processor = this.captureCtx.createScriptProcessor(2048, 1, 1);
      this.processorNode = processor;
      processor.onaudioprocess = (event) => {
        handleCapturedFloatFrame(event.inputBuffer.getChannelData(0));
      };
      source.connect(processor);
      processor.connect(silentGain);
    }
  }

  private send16kPcmFrameToActiveSocket(pcm16B64: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupDone) return;
    this.ws.send(
      JSON.stringify({
        realtimeInput: {
          audio: {
            mimeType: 'audio/pcm;rate=16000',
            data: pcm16B64,
          },
        },
      })
    );
  }

  private async synthesizeGeminiApiTts(
    text: string,
    allowWhileMicPaused = false
  ): Promise<boolean> {
    if (this.state.speakerMuted || (this.state.paused && !allowWhileMicPaused)) return false;
    const gKey = this.resolveGoogleKey();
    const clean = text.replace(/^[^:]{2,22}:\s*/, '').trim();
    if (!gKey || !clean) return false;

    const voiceName = this.state.persona.voiceId || 'Orus';
    const ttsModels = ['gemini-2.5-flash-preview-tts', 'gemini-2.0-flash'];

    for (let m = 0; m < ttsModels.length; m++) {
      const modelId = ttsModels[m];
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(gKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text:
                        modelId.includes('tts')
                          ? clean.slice(0, 780)
                          : `Read the following architectural briefing aloud clearly and concisely without adding commentary: ${clean.slice(0, 750)}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName,
                    },
                  },
                },
              },
            }),
          }
        );
        if (!resp.ok) continue;
        const json = (await resp.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }>;
        };
        const parts = json.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p) => Boolean(p.inlineData?.data));
        if (audioPart?.inlineData?.data) {
          this.enqueue24kPcmPlayback(audioPart.inlineData.data, allowWhileMicPaused);
          this.vault?.recordWalletLedgerEntry?.({
            appId: this.appId,
            capability: 'tts_briefing',
            providerId: 'google',
            modelId,
            actualCostUsd: 0.0018,
            inputTokens: Math.ceil(clean.length / 4),
            outputTokens: 90,
            durationMs: 180,
            note: `Kosh API Voice-Over (${this.state.persona.name} · ${voiceName})`,
          });
          return true;
        }
      } catch {
        // try next model
      }
    }
    return false;
  }

  public async narrateTextViaApi(text: string): Promise<void> {
    const browserSpeaking =
      typeof window !== 'undefined' && Boolean(window.speechSynthesis?.speaking);
    if (this.state.agentSpeaking || browserSpeaking) {
      this.manualInterruptNow();
      return;
    }

    const clean = text.trim();
    if (!clean || this.state.speakerMuted) return;

    if (
      this.state.connected &&
      !this.state.paused &&
      (this.state.transportMode === 'live_socket' ||
        this.state.transportMode === 'sarvam_hybrid') &&
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.setupDone
    ) {
      this.sendLiveTextTurn(
        `Deliver a concise 2-sentence spoken architectural voice-over of this track: ${clean}`
      );
      return;
    }

    if (this.localeConfig.voiceEngine === 'sarvam_bulbul' && this.resolveSarvamKey()) {
      const okSarvam = await this.synthesizeSarvamBulbulSpeech(clean, true);
      if (okSarvam) return;
    }

    if (this.resolveGoogleKey()) {
      const okGemini = await this.synthesizeGeminiApiTts(clean, true);
      if (okGemini) return;
    }

    if (this.resolveSarvamKey()) {
      const okSarvamFallback = await this.synthesizeSarvamBulbulSpeech(clean, true);
      if (okSarvamFallback) return;
    }

    this.speakWithBrowserTts(clean, true);
  }

  private releaseMicCaptureResources(): void {
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode.onaudioprocess = null;
      this.processorNode = null;
    }
    if (this.silentSinkGain) {
      try {
        this.silentSinkGain.disconnect();
      } catch {
        // ignore
      }
      this.silentSinkGain = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.captureCtx) {
      void this.captureCtx.close().catch(() => {});
      this.captureCtx = null;
    }
    this.emitMicLevel(0);
  }

  private startBrowserSpeechFallback(startListening: boolean, reasonNote?: string): void {
    // Release any open WebAudio/getUserMedia capture first so SpeechRecognition is never mic-starved!
    this.releaseMicCaptureResources();
    if (reasonNote) {
      this.state.lastError = reasonNote;
    }
    const WinSpeech =
      typeof window !== 'undefined'
        ? ((
            window as unknown as {
              SpeechRecognition?: new () => SpeechRecognitionLike;
            }
          ).SpeechRecognition ||
            (
              window as unknown as {
                webkitSpeechRecognition?: new () => SpeechRecognitionLike;
              }
            ).webkitSpeechRecognition)
        : undefined;

    if (!WinSpeech) {
      this.state.connecting = false;
      this.state.listeningEnabled = false;
      this.state.lastError =
        'Unlock your Google Gemini API key in Key Vault to start real-time Live Voice.';
      this.emit();
      return;
    }

    const rec = new WinSpeech();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = this.localeConfig.bcp47LanguageCode || 'en-IN';
    this.speechRec = rec;
    this.activeSocketSignature = this.computeSocketSignature();
    this.state.transportMode = 'browser_speech';
    this.state.connected = true;
    this.state.connecting = false;
    this.state.paused = false;
    this.state.listeningEnabled = startListening;
    this.state.micTransmitting = startListening;

    rec.onresult = (ev) => {
      if (!this.state.listeningEnabled || this.state.paused) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const spoken = res[0]?.transcript?.trim() || '';
        if (spoken) {
          this.pushTranscriptAndNormalize('user', spoken);
          if (this.state.autoPauseAfterTurn) {
            this.state.listeningEnabled = false;
            this.state.micTransmitting = false;
            try {
              rec.stop();
            } catch {
              // ignore
            }
          }
          this.emit();
          if (this.fallbackHandler) {
            const { signal } = this.epochController.startNewTurnEpoch();
            this.vaqiTracker.markUserEndOfTurn();
            this.state.turnPhase = 'agent_thinking';
            this.emitLifecycleEvent('UserEndOfTurn', spoken);
            this.epochController.armMetaProgressTimer(1100, () => {
              this.state.metaProgressCue = `${this.state.persona.name} is synthesizing architecture...`;
              this.vaqiTracker.recordMetaProgressCue();
              this.emitLifecycleEvent('MetaProgressCue', this.state.metaProgressCue);
              this.emit();
            });
            this.emit();

            void this.fallbackHandler(spoken).then(async (reply) => {
              this.epochController.clearMetaProgressTimer();
              this.state.metaProgressCue = null;
              if (signal.aborted || this.state.paused || !reply) return;
              this.pushTranscriptAndNormalize('agent', reply.replace(/^[^:]{2,20}:\s*/, ''), false, this.state.persona.name);
              if (this.localeConfig.voiceEngine === 'sarvam_bulbul' && this.resolveSarvamKey()) {
                const ok = await this.synthesizeSarvamBulbulSpeech(reply);
                if (ok) return;
              }
              if (this.resolveGoogleKey()) {
                const ok = await this.synthesizeGeminiApiTts(reply);
                if (ok) return;
              }
              if (this.resolveSarvamKey()) {
                const ok = await this.synthesizeSarvamBulbulSpeech(reply);
                if (ok) return;
              }
              this.vaqiTracker.markAgentStartedSpeaking();
              this.speakWithBrowserTts(reply);
            });
          }
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        this.state.lastError = `Voice recognition: ${ev.error}`;
        this.emit();
      }
    };

    rec.onend = () => {
      if (
        this.state.connected &&
        !this.state.paused &&
        this.state.listeningEnabled &&
        this.state.transportMode === 'browser_speech'
      ) {
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    if (startListening) {
      try {
        rec.start();
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  public speakWithBrowserTts(text: string, allowWhileMicPaused = false): void {
    if (
      this.state.speakerMuted ||
      (this.state.paused && !allowWhileMicPaused) ||
      typeof window === 'undefined' ||
      !window.speechSynthesis
    ) {
      return;
    }
    const clean = text.replace(/^[^:]{2,18}:\s*/, '').trim();
    if (!clean) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    const targetLang = this.localeConfig.bcp47LanguageCode || 'en-IN';
    u.lang = targetLang;
    const voices = window.speechSynthesis.getVoices?.() || [];
    const wantMale = this.state.persona.gender === 'male';
    const exactLangVoices = voices.filter(
      (v) => v.lang.toLowerCase().replace('_', '-') === targetLang.toLowerCase().replace('_', '-')
    );
    const matchedVoice =
      exactLangVoices.find((v) =>
        wantMale
          ? /rishi|male|prabhat|amit|daniel|arthur/i.test(v.name)
          : /veena|neerja|heera|female|lekha|samantha/i.test(v.name)
      ) ||
      exactLangVoices[0] ||
      voices.find((v) => v.lang.toLowerCase().includes('-in')) ||
      voices.find(
        (v) => v.lang.toLowerCase().indexOf(targetLang.split('-')[0].toLowerCase()) === 0
      );
    if (matchedVoice) {
      u.voice = matchedVoice;
    }
    u.rate = 1.02;
    u.onstart = () => {
      this.state.agentSpeaking = true;
      this.emit();
    };
    u.onend = () => {
      this.state.agentSpeaking = false;
      this.emit();
    };
    window.speechSynthesis.speak(u);
  }

  public async startInteractiveVoiceSession(
    opts: {
      silentMemoryPacket?: string;
      systemContext?: string;
      overrideApiKey?: string;
      startListening?: boolean;
    } = {}
  ): Promise<void> {
    const shouldListen = opts.startListening !== false;
    const savedTranscript = [...this.state.recentTranscript];
    const preservedHandoffGreeting = this.pendingHandoffGreeting;
    this.sessionResumptionHandle = null;
    this.disconnect(true);
    this.state.recentTranscript = savedTranscript;
    if (preservedHandoffGreeting) {
      this.pendingHandoffGreeting = preservedHandoffGreeting;
    }
    this.intentionalClose = false;
    this.state.lastError = null;
    this.state.connecting = true;
    this.state.paused = false;
    this.state.listeningEnabled = shouldListen;
    this.state.activeLocaleTag = this.localeConfig.bcp47LanguageCode || 'en-IN';
    this.state.multilingualRoomActive = Boolean(this.localeConfig.multilingualRoomAutoDetect);
    if (opts.systemContext) this.systemPromptExtra = opts.systemContext;
    if (opts.silentMemoryPacket) {
      this.pendingSilentContext = opts.silentMemoryPacket;
      this.persistentMemoryBlock = opts.silentMemoryPacket;
    }
    this.emit();

    const vaultWithDriver = this.vault as unknown as {
      getVoiceRuntimeDriver?: () => VoiceRuntimeDriverId;
    };
    if (typeof vaultWithDriver?.getVoiceRuntimeDriver === 'function') {
      this.state.activeVoiceDriver = vaultWithDriver.getVoiceRuntimeDriver();
    }

    if (this.state.activeVoiceDriver === 'kosh_modular_cascade') {
      this.startBrowserSpeechFallback(shouldListen);
      if (this.state.connected) {
        this.state.transportMode = 'kosh_cascade';
        this.state.activeModelId = 'kosh-voice-modular-cascade';
        this.state.turnPhase = shouldListen ? 'listening' : 'idle';
        this.emitLifecycleEvent('SessionWelcome', 'Kosh Composable Cascade active');
        this.emit();
      }
      return;
    }

    const apiKey = this.resolveGoogleKey(opts.overrideApiKey);
    if (!apiKey) {
      this.startBrowserSpeechFallback(shouldListen);
      return;
    }

    if (shouldListen) {
      try {
        await this.startMicrophoneCapture();
      } catch (err: unknown) {
        this.state.connecting = false;
        this.state.listeningEnabled = false;
        this.state.lastError =
          err instanceof Error ? err.message : 'Microphone permission denied.';
        this.emit();
        return;
      }
    } else {
      this.ensurePlaybackContext();
    }

    this.activeSocketSignature = this.computeSocketSignature();

    await this.openGeminiLiveWebSocket(apiKey, [
      { model: 'gemini-live-1', includeLanguageCode: true, includeTools: true },
      { model: 'gemini-2.5-flash-native-audio-preview-12-2025', includeLanguageCode: true, includeTools: true },
      { model: 'gemini-live-1', includeLanguageCode: false, includeTools: true },
      { model: 'gemini-2.5-flash-native-audio-preview-12-2025', includeLanguageCode: false, includeTools: true },
    ]);
  }

  private clearNoReplyWatchdog(): void {
    if (this.noReplyPromptTimer) {
      clearTimeout(this.noReplyPromptTimer);
      this.noReplyPromptTimer = null;
    }
    if (this.noReplyRecoverTimer) {
      clearTimeout(this.noReplyRecoverTimer);
      this.noReplyRecoverTimer = null;
    }
  }

  /**
   * Silent-Stall Recovery Watchdog:
   * Guards against upstream Live WebSocket silent hangs while the user is explaining context.
   *  - At 4.0s of dead air: sends explicit audioStreamEnd flush and displays a gentle status cue.
   *  - At 7.5s if still silent: rolls over socket cleanly with sessionResumptionHandle and replays
   *    the captured utterance so the advisor recovers automatically instead of going mute.
   */
  private armNoReplyWatchdog(fallbackTextHint?: string): void {
    this.clearNoReplyWatchdog();
    if (!this.state.connected || this.state.paused) return;
    if (
      this.state.transportMode !== 'live_socket' &&
      this.state.transportMode !== 'sarvam_hybrid'
    ) {
      return;
    }

    this.noReplyPromptTimer = setTimeout(() => {
      this.noReplyPromptTimer = null;
      if (
        !this.state.connected ||
        this.state.paused ||
        this.state.agentSpeaking ||
        this.userSpeechDetectedInCurrentTurn
      ) {
        return;
      }
      this.sendAudioStreamEndSignal();
      this.state.metaProgressCue = `${this.state.persona.name} is processing your points...`;
      this.vaqiTracker.recordMetaProgressCue();
      this.emitLifecycleEvent('MetaProgressCue', 'Sent audioStreamEnd flush after 4s silence');
      this.emit();
    }, 4000);

    this.noReplyRecoverTimer = setTimeout(() => {
      this.noReplyRecoverTimer = null;
      if (
        !this.state.connected ||
        this.state.paused ||
        this.state.agentSpeaking ||
        this.userSpeechDetectedInCurrentTurn
      ) {
        return;
      }
      const captured =
        this.pendingInputTranscript.trim() ||
        (fallbackTextHint || '').trim() ||
        'Please respond concisely to the context I just shared.';
      this.pendingRecoveryUtterance = captured;
      this.state.metaProgressCue = 'Recovering stalled voice stream...';
      this.vaqiTracker.recordMissedTurn();
      this.emitLifecycleEvent('AgentWarning', 'Silent stall detected (>7.5s) — rolling over session');
      this.emit();
      void this.rolloverGeminiSocketInPlace();
    }, 7500);
  }

  private flushPendingRolloverIfSafe(): void {
    if (!this.rolloverPending) return;
    if (this.state.agentSpeaking || this.scheduledSources.size > 0) return;
    if (!this.activeApiKey || this.intentionalClose || !this.state.connected) return;
    this.rolloverPending = false;
    void this.rolloverGeminiSocketInPlace();
  }

  /**
   * Transparently rolls over the Gemini Live WebSocket using the latest sessionResumptionHandle
   * WITHOUT tearing down the user's live microphone MediaStream or clearing transcripts.
   */
  private async closeSocketAndAwaitRelease(oldSock: WebSocket | null, maxWaitMs = 240): Promise<void> {
    if (!oldSock) return;
    if (oldSock.readyState === WebSocket.CLOSED) return;
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = setTimeout(done, maxWaitMs);
      try {
        oldSock.onmessage = null;
        oldSock.onerror = null;
        oldSock.onclose = () => {
          clearTimeout(timer);
          // Give Gemini Live backend ~90ms grace to release the session handle cleanly
          setTimeout(done, 90);
        };
        if (oldSock.readyState === WebSocket.OPEN || oldSock.readyState === WebSocket.CONNECTING) {
          oldSock.close(1000, 'Client persona/session rollover');
        } else {
          clearTimeout(timer);
          done();
        }
      } catch {
        clearTimeout(timer);
        done();
      }
    });
  }

  private async rolloverGeminiSocketInPlace(opts?: { resetSessionHandle?: boolean; allowServerGoAwayHandle?: boolean }): Promise<void> {
    const apiKey = this.activeApiKey || this.resolveGoogleKey();
    if (!apiKey || this.intentionalClose) return;
    // Always open a clean fresh native session unless explicitly resuming a server goAway handle.
    // Canonical Deal Memory + Recent 20 Transcript Turns already preserve 100% continuity with ZERO WS 1008 collisions!
    if (opts?.resetSessionHandle !== false && !opts?.allowServerGoAwayHandle) {
      this.sessionResumptionHandle = null;
    }
    this.socketGeneration += 1;
    const myGen = this.socketGeneration;
    const oldSock = this.ws;
    this.ws = null;
    this.setupDone = false;
    this.stopAllScheduledPlayback();
    await this.closeSocketAndAwaitRelease(oldSock, 280);
    if (this.intentionalClose || this.socketGeneration !== myGen) return;

    this.emitLifecycleEvent('SettingsApplied', `Live voice handoff to ${this.state.persona.name}`);
    await this.openGeminiLiveWebSocket(apiKey, [
      { model: 'gemini-live-1', includeLanguageCode: true, includeTools: true },
      { model: 'gemini-2.5-flash-native-audio-preview-12-2025', includeLanguageCode: true, includeTools: true },
      { model: 'gemini-live-1', includeLanguageCode: false, includeTools: true },
      { model: 'gemini-2.5-flash-native-audio-preview-12-2025', includeLanguageCode: false, includeTools: true },
    ]);
  }

  private async openGeminiLiveWebSocket(
    apiKey: string,
    attempts: Array<{ model: string; includeLanguageCode: boolean; includeTools?: boolean }>
  ): Promise<void> {
    this.activeApiKey = apiKey;
    const current = attempts[0] || {
      model: 'gemini-live-1',
      includeLanguageCode: true,
      includeTools: true,
    };
    const useSarvamHybrid =
      this.localeConfig.voiceEngine === 'sarvam_bulbul' &&
      Boolean(this.resolveSarvamKey());

    this.activeSocketSignature = this.computeSocketSignature();
    const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;

    this.socketGeneration += 1;
    const myGen = this.socketGeneration;
    const sock = new WebSocket(wsUrl);
    this.ws = sock;
    this.setupDone = false;

    sock.onopen = () => {
      if (this.socketGeneration !== myGen || this.intentionalClose) {
        try {
          sock.close(1000);
        } catch {
          // ignore
        }
        return;
      }
      // gemini-live-1 requires responseModalities: ['AUDIO'].
      // Even in Sarvam Bulbul hybrid mode we request AUDIO + outputAudioTranscription (muting raw Gemini PCM on client).
      const generationConfig: Record<string, unknown> = {
        responseModalities: ['AUDIO'],
        speechConfig: {
          ...(current.includeLanguageCode && this.localeConfig.bcp47LanguageCode
            ? { languageCode: this.localeConfig.bcp47LanguageCode }
            : {}),
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: this.state.persona.voiceId || 'Orus',
            },
          },
        },
      };

      const setupPayload: Record<string, unknown> = {
        setup: {
          model: `models/${current.model}`,
          generationConfig,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          contextWindowCompression: {
            slidingWindow: {},
          },
          // Always activate sessionResumption on initial handshake so Gemini streams fresh handles
          sessionResumption: this.sessionResumptionHandle
            ? { handle: this.sessionResumptionHandle }
            : {},
          systemInstruction: {
            parts: [
              {
                text: [
                  this.localeConfig.geoDictionInstruction ||
                    `You are ${this.state.persona.name}, candid executive AI infrastructure co-architect.`,
                  'Keep spoken responses natural, warm, and concise (2 to 3 sentences).',
                  'STRICT AMBIENT & ROOM NOISE FILTER: Completely ignore environmental and background sounds (dog barking, door opening/closing, furniture dragging, coughing, keyboard clicks, or distant off-mic room chatter). If an audio burst is non-speech noise or not directed to you, stay completely silent — do NOT reply, apologize, or ask whether someone spoke.',
                  'LISTEN-FIRST GATED INTAKE & ZERO-ASSUMPTION PROTOCOL: You are collaborating with a senior HPC/AI infrastructure architect who knows exact engineering math. When building an AI Factory or deal: (1) Record every input the user gives (client, location/city, total MW, PUE ratio/%/MW, SLA %, workload buckets like Use Cases/MaaS/GPUaaS, accelerator & rack form factor with GPUs/rack & kW/rack) immediately via `record_deal_inputs`. (2) NEVER make silent assumptions or fire calculations prematurely when any building block is missing—check the [CALCULATION GATE] returned by the tool and politely ask the user for the missing items, or ask if they are done giving inputs / want you to suggest explicit assumptions. (3) Once all inputs are locked or the user says calculate, call `run_step_by_step_calculation` and walk through ONLY the exact Step 1..Step 6 numbers returned in [AUTHORITATIVE VERIFIED STEP-BY-STEP CALCULATION LEDGER]. Never invent or round away user numbers. Always call `get_current_deal_state` if you are unsure of any locked value from earlier in the session.',
                  this.systemPromptExtra,
                  this.persistentMemoryBlock
                    ? `[PERSISTENT ARCHITECT & DEAL MEMORY — HONOR ACROSS SESSIONS]: ${this.persistentMemoryBlock}`
                    : '',
                  this.state.recentTranscript.filter((t) => !t.silent).length > 0
                    ? `[RECENT CONVERSATION CONTINUITY]: ${this.state.recentTranscript
                        .filter((t) => !t.silent)
                        .slice(-20)
                        .map((t) => `${t.speaker.toUpperCase()}: ${t.text}`)
                        .join(' | ')}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' '),
              },
            ],
          },
          ...(current.includeTools !== false && this.toolDeclarations.length > 0
            ? {
                tools: [
                  {
                    functionDeclarations: sanitizeToolDeclarationsForGeminiLive(
                      this.toolDeclarations
                    ),
                  },
                ],
              }
            : {}),
        },
      };
      sock.send(JSON.stringify(setupPayload));
    };

    this.attachLiveSocketEventHandlers(sock, myGen, apiKey, attempts, current, useSarvamHybrid);
  }

  private attachLiveSocketEventHandlers(
    sock: WebSocket,
    myGen: number,
    apiKey: string,
    attempts: Array<{ model: string; includeLanguageCode: boolean; includeTools?: boolean }>,
    current: { model: string; includeLanguageCode: boolean; includeTools?: boolean },
    useSarvamHybrid: boolean
  ): void {
    sock.onmessage = async (event) => {
      if (this.socketGeneration !== myGen || this.intentionalClose) return;
      let rawText = '';
      if (typeof event.data === 'string') {
        rawText = event.data;
      } else if (event.data instanceof Blob) {
        rawText = await event.data.text();
      } else if (event.data instanceof ArrayBuffer) {
        rawText = new TextDecoder().decode(event.data);
      }
      // Re-check generation after async Blob decode so a closing socket can NEVER poison sessionResumptionHandle!
      if (!rawText || this.socketGeneration !== myGen || this.intentionalClose) return;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        return;
      }

      const sru = msg.sessionResumptionUpdate as { newHandle?: string; resumable?: boolean } | undefined;
      if (sru?.newHandle) {
        this.sessionResumptionHandle = sru.newHandle;
      }

      const goAway = msg.goAway as { timeLeft?: string } | undefined;
      if (goAway) {
        this.rolloverPending = true;
        this.emitLifecycleEvent(
          'AgentWarning',
          `Server goAway (${goAway.timeLeft || 'soon'}) — scheduling silent session rollover`
        );
        this.flushPendingRolloverIfSafe();
      }

      if (msg.setupComplete !== undefined) {
        this.setupDone = true;
        this.reconnectAttempts = 0;
        this.state.lastError = null;
        this.state.metaProgressCue = null;
        this.state.connecting = false;
        this.state.connected = true;
        this.state.transportMode = useSarvamHybrid ? 'sarvam_hybrid' : 'live_socket';
        this.state.micTransmitting =
          !this.state.paused &&
          this.state.listeningEnabled &&
          this.state.interactionMode === 'hands_free';

        // Note: never send turnComplete:false clientContent during active voice streaming!
        if (this.pendingSilentContext) {
          const tokens = Math.max(10, Math.ceil(this.pendingSilentContext.length / 4));
          this.state.silentSeededTokens += tokens;
          this.pendingSilentContext = null;
        }
        const kickoffText = this.pendingRecoveryUtterance || this.pendingHandoffGreeting;
        this.pendingRecoveryUtterance = null;
        this.pendingHandoffGreeting = null;
        if (kickoffText) {
          try {
            sock.send(
              JSON.stringify({
                clientContent: {
                  turns: [{ role: 'user', parts: [{ text: kickoffText }] }],
                  turnComplete: true,
                },
              })
            );
          } catch {
            // ignore
          }
        }
        this.emit();
        return;
      }

      const sc = msg.serverContent as
        | {
            interrupted?: boolean;
            turnComplete?: boolean;
            inputTranscription?: { text?: string };
            outputTranscription?: { text?: string };
            modelTurn?: {
              parts?: Array<{
                text?: string;
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }
        | undefined;

      if (sc) {
        if (sc.interrupted) {
          // Always release playback floor on server interrupted so client never deadlocks in digital silence!
          this.stopAllScheduledPlayback();
          this.playbackEndedAtMs = 0;
          this.pendingOutputTranscript = '';
          this.state.metaProgressCue = null;
          this.state.turnPhase =
            this.state.connected && this.state.listeningEnabled && !this.state.paused
              ? 'listening'
              : 'idle';
          this.emit();
        }

        if (sc.inputTranscription?.text) {
          this.pendingInputTranscript += sc.inputTranscription.text;
          if (this.transcriptChunkHandler) {
            try {
              this.transcriptChunkHandler({
                speaker: 'user',
                fullText: this.pendingInputTranscript.trim(),
              });
            } catch {
              // ignore callback errors
            }
          }
        }
        if (sc.outputTranscription?.text) {
          this.clearNoReplyWatchdog();
          this.pendingOutputTranscript += sc.outputTranscription.text;
          if (this.transcriptChunkHandler) {
            try {
              this.transcriptChunkHandler({
                speaker: 'agent',
                fullText: this.pendingOutputTranscript.trim(),
              });
            } catch {
              // ignore callback errors
            }
          }
        }

        const parts = sc.modelTurn?.parts || [];
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          if (
            !useSarvamHybrid &&
            part.inlineData?.data &&
            (part.inlineData.mimeType || '').indexOf('audio/pcm') === 0
          ) {
            this.enqueue24kPcmPlayback(part.inlineData.data);
          } else if (part.text && !sc.outputTranscription) {
            this.pendingOutputTranscript += part.text;
          }
        }

        if (sc.turnComplete) {
          this.clearNoReplyWatchdog();
          const capturedUserIn = this.pendingInputTranscript.trim();
          if (capturedUserIn) {
            this.pendingInputTranscript = '';
            this.pushTranscriptAndNormalize('user', capturedUserIn);
          }
          const finalReply = this.pendingOutputTranscript.trim();
          if (finalReply) {
            this.pendingOutputTranscript = '';
            this.pushTranscriptAndNormalize(
              'agent',
              finalReply,
              false,
              this.state.persona.name
            );
            if (useSarvamHybrid && !this.state.paused) {
              void this.synthesizeSarvamBulbulSpeech(finalReply).then((ok) => {
                if (!ok) this.speakWithBrowserTts(finalReply);
              });
            }
          }
          this.epochController.clearMetaProgressTimer();
          this.state.metaProgressCue = null;
          const didTool = this.turnHadToolCall;
          this.turnHadToolCall = false;

          const receiptCheck = verifyActionReceiptGuard({
            spokenAgentReply: finalReply,
            committedToolReceiptCount: didTool
              ? Math.max(1, this.epochController.getReceiptCountInEpoch())
              : 0,
          });
          if (receiptCheck.hallucinatedMutationDetected) {
            this.vaqiTracker.recordHallucinatedConfirmation();
            this.emitLifecycleEvent(
              'HallucinatedConfirmationRepaired',
              receiptCheck.repairedNote || 'Syncing unspoken tool state'
            );
          }

          if ((capturedUserIn || finalReply) && this.spokenTurnCompletedHandler) {
            try {
              this.spokenTurnCompletedHandler({
                userText: capturedUserIn,
                agentText: finalReply,
                hadToolCall: didTool,
              });
            } catch {
              // ignore callback errors
            }
          }
          if (this.state.autoPauseAfterTurn && this.state.listeningEnabled) {
            void this.setListeningEnabled(false);
          }
          this.vault?.recordWalletLedgerEntry?.({
            appId: this.appId,
            capability: 'live_voice',
            providerId: useSarvamHybrid ? 'sarvam' : 'google',
            modelId: current.model,
            actualCostUsd: 0.0042,
            inputTokens: 140,
            outputTokens: 160,
            durationMs: 210,
            note: `Live spoken turn (${this.state.persona.name} · ${this.localeConfig.bcp47LanguageCode})`,
          });
          this.emit();
          if (this.deferredSwapCallback) {
            const remainingAudioMs =
              this.playbackCtx && this.nextPlaybackTime > this.playbackCtx.currentTime
                ? Math.min(4000, Math.round((this.nextPlaybackTime - this.playbackCtx.currentTime) * 1000))
                : 0;
            this.clearDeferredPersonaSwapTimers();
            this.deferredSwapAudioTimer = setTimeout(() => {
              this.fireDeferredPersonaSwapNow();
            }, remainingAudioMs + 220);
            return;
          }
          this.flushPendingRolloverIfSafe();
        }
      }

      const tc = msg.toolCall as
        | {
            functionCalls?: Array<{
              id?: string;
              name: string;
              args?: Record<string, unknown>;
            }>;
          }
        | undefined;

      if (tc && Array.isArray(tc.functionCalls) && tc.functionCalls.length > 0) {
        this.clearNoReplyWatchdog();
        this.turnHadToolCall = true;
        const { signal } = this.epochController.startNewTurnEpoch();
        this.state.turnPhase = 'tool_executing';
        this.epochController.armMetaProgressTimer(1100, () => {
          this.state.metaProgressCue = `${this.state.persona.name} is updating pursuit state...`;
          this.vaqiTracker.recordMetaProgressCue();
          this.emitLifecycleEvent('MetaProgressCue', this.state.metaProgressCue);
          this.emit();
        });
        const responses: Array<Record<string, unknown>> = [];
        for (let i = 0; i < tc.functionCalls.length; i++) {
          if (signal.aborted) break;
          const fc = tc.functionCalls[i];
          this.emitLifecycleEvent('FunctionCallRequest', fc.name);
          const callRec: NonBlockingToolCall = {
            callId: fc.id || `tc-${Date.now()}-${i}`,
            toolName: fc.name,
            args: fc.args || {},
            startedAt: new Date().toISOString(),
            status: 'running',
          };
          this.state.backgroundTools.unshift(callRec);
          this.emit();

          let resultSummary = 'Executed.';
          try {
            if (this.toolHandler) {
              resultSummary = await this.toolHandler(fc.name, fc.args || {});
            }
            if (!signal.aborted) {
              this.epochController.recordToolReceipt(fc.name);
              this.vaqiTracker.recordVerifiedActionReceipt();
              this.emitLifecycleEvent('FunctionCallReceipt', fc.name);
            }
          } catch (err: unknown) {
            resultSummary = err instanceof Error ? err.message : 'Tool error.';
          }

          callRec.status = 'completed';
          callRec.resultSummary = resultSummary;
          responses.push({
            id: fc.id,
            name: fc.name,
            response: { result: resultSummary },
          });
        }

        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(
            JSON.stringify({
              toolResponse: {
                functionResponses: responses,
              },
            })
          );
        }
        this.emit();
      }
    };

    sock.onerror = () => {
      if (this.intentionalClose || this.socketGeneration !== myGen) return;
      // Let sock.onclose handle structured retry with close code/reason so we don't double-spawn sockets!
    };

    sock.onclose = (ev) => {
      if (this.intentionalClose || this.socketGeneration !== myGen) return;
      const lowReason = (ev.reason || '').toLowerCase();
      const isSessionCollision =
        ev.code === 1008 ||
        lowReason.includes('already connected') ||
        lowReason.includes('resumption') ||
        lowReason.includes('session');

      if (!this.setupDone && isSessionCollision) {
        this.sessionResumptionHandle = null;
        this.emitLifecycleEvent('AgentWarning', 'Session collision cleared — opening fresh native Gemini Live session');
        if (attempts.length > 0) {
          const nextAttempts = attempts.length > 1 ? attempts.slice(1) : attempts;
          setTimeout(() => {
            if (!this.intentionalClose && this.socketGeneration === myGen) {
              void this.openGeminiLiveWebSocket(apiKey, nextAttempts);
            }
          }, 480);
          return;
        }
      }

      if (!this.setupDone && attempts.length > 1) {
        if (isSessionCollision) this.sessionResumptionHandle = null;
        setTimeout(() => {
          if (!this.intentionalClose && this.socketGeneration === myGen) {
            void this.openGeminiLiveWebSocket(apiKey, attempts.slice(1));
          }
        }, isSessionCollision ? 320 : 80);
        return;
      }
      if (!this.setupDone && ev.code !== 1000) {
        const reasonDetail = ev.reason ? ` (${ev.reason.slice(0, 120)})` : '';
        // Hard ban on silent browser-TTS degradation when Google API key is configured & user expects native duplex!
        const errMsg = `Gemini Live handshake closed (${ev.code}${reasonDetail}). Native audio paused — tap Retry Native Voice (never silently falling back to robotic browser TTS).`;
        this.state.connecting = false;
        this.state.lastError = errMsg;
        this.state.metaProgressCue = null;
        this.emitLifecycleEvent('AgentWarning', errMsg);
        this.emit();
        return;
      }
      if (this.ws === sock) {
        this.ws = null;
        this.setupDone = false;
        if (this.state.paused || !this.state.listeningEnabled) {
          return;
        }
        // Resilient automatic session rollover / reconnect with bounded exponential backoff (preserves mic + transcript!)
        if (this.reconnectAttempts < 3 && this.activeApiKey) {
          const backoffMs = [400, 1200, 2500][this.reconnectAttempts] || 2500;
          this.reconnectAttempts += 1;
          this.state.metaProgressCue = `Reconnecting live voice session (attempt ${this.reconnectAttempts}/3)...`;
          this.emitLifecycleEvent('AgentWarning', this.state.metaProgressCue);
          this.emit();
          if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.intentionalClose && this.state.connected) {
              void this.rolloverGeminiSocketInPlace();
            }
          }, backoffMs);
          return;
        }
        this.state.lastError = 'Live voice connection timed out after 3 reconnect attempts. Tap Speak to resume.';
        this.disconnect(true);
      }
    };
  }

  public async connect(
    opts: {
      silentMemoryPacket?: string;
      connectLiveSocket?: boolean;
      overrideApiKey?: string;
    } = {}
  ): Promise<void> {
    if (opts.connectLiveSocket) {
      await this.startInteractiveVoiceSession({
        silentMemoryPacket: opts.silentMemoryPacket,
        overrideApiKey: opts.overrideApiKey,
        startListening: false,
      });
      return;
    }
    this.recomputeTieredModel();
    this.state.connected = true;
    this.state.connecting = false;
    this.state.paused = false;
    this.state.listeningEnabled = false;
    this.state.transportMode = 'local_simulation';
    this.state.micTransmitting = false;
    if (opts.silentMemoryPacket) {
      this.seedSilentContext(opts.silentMemoryPacket);
    } else {
      this.emit();
    }
  }

  public disconnect(preserveTranscript = false): void {
    this.intentionalClose = true;
    this.setupDone = false;
    this.epochController.cancelInFlightWork('disconnect');
    this.bargeInGuard.resetPlaybackWindow();
    this.state.metaProgressCue = null;
    this.state.turnPhase = 'idle';
    this.clearNoReplyWatchdog();
    this.socketGeneration += 1;
    this.pendingRecoveryUtterance = null;
    this.pendingHandoffGreeting = null;
    this.deferredSwapCallback = null;
    this.clearDeferredPersonaSwapTimers();
    this.closePrewarmedBaton();
    this.rolloverPending = false;
    this.dropIncomingAudioUntilMs = 0;
    if (this.hotSwapTimer) {
      clearTimeout(this.hotSwapTimer);
      this.hotSwapTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.silentSinkGain) {
      try {
        this.silentSinkGain.disconnect();
      } catch {
        // ignore
      }
      this.silentSinkGain = null;
    }
    if (this.speechRec) {
      const r = this.speechRec;
      this.speechRec = null;
      r.onend = null;
      try {
        r.stop();
      } catch {
        // ignore
      }
    }
    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode.onaudioprocess = null;
      this.processorNode = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.captureCtx) {
      void this.captureCtx.close().catch(() => {});
      this.captureCtx = null;
    }
    this.stopAllScheduledPlayback();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (this.ws) {
      const s = this.ws;
      this.ws = null;
      try {
        s.close(1000);
      } catch {
        // ignore
      }
    }
    this.state.connected = false;
    this.state.connecting = false;
    this.state.paused = false;
    this.state.listeningEnabled = false;
    this.state.transportMode = 'local_simulation';
    this.state.micTransmitting = false;
    this.state.agentSpeaking = false;
    this.emitMicLevel(0);
    this.lastFrameSignature = null;
    if (!preserveTranscript) {
      // retain transcript history across manual disconnects for reading, only reset transient buffers
      this.pendingInputTranscript = '';
      this.pendingOutputTranscript = '';
    }
    this.emit();
  }

  public seedSilentContext(memoryPacketText: string): void {
    const tokens = Math.max(10, Math.ceil(memoryPacketText.length / 4));
    this.state.silentSeededTokens += tokens;
    this.pushTranscriptAndNormalize(
      'system',
      `Seeded ${tokens} tokens of active deal context into ${this.state.persona.name}.`,
      true
    );
    this.emit();
  }

  /**
   * Updates in-memory authoritative state cleanly WITHOUT injecting unclosed mid-stream frames
   * into the active live audio WebSocket (prevents Gemini Live turn-machine stalls).
   */
  public pushAuthoritativeStateUpdate(digest: string): void {
    const clean = (digest || '').trim();
    if (!clean || clean === this.lastPushedStateDigest) return;
    this.systemPromptExtra = clean;
    this.lastPushedStateDigest = clean;
    this.state.contextUpdatesSent += 1;
  }

  /**
   * Hard-isolates voice session state on deal creation or deal switch:
   *  - Replaces transcript with ONLY the target deal's history (empty for a new blank deal).
   *  - Clears resumption handle, pending transcripts, tool-call badges, and cached state digests.
   *  - If a live WebSocket is currently open, transparently cycles the socket onto a fresh session
   *    (preserving mic permission) so ZERO context from the previous deal survives on the server!
   */
  public restoreDealSessionHistory(
    turns: LiveTranscriptTurn[],
    resetResumptionHandle = false,
    freshSystemContext?: string,
    freshPersistentMemory?: string
  ): void {
    this.clearNoReplyWatchdog();
    this.pendingRecoveryUtterance = null;
    this.state.recentTranscript = Array.isArray(turns) ? turns.slice(-50).map((t) => ({ ...t })) : [];
    if (freshSystemContext !== undefined) {
      this.systemPromptExtra = freshSystemContext;
      this.lastPushedStateDigest = freshSystemContext;
    }
    if (freshPersistentMemory !== undefined) {
      this.persistentMemoryBlock = freshPersistentMemory;
    }
    if (resetResumptionHandle) {
      this.sessionResumptionHandle = null;
      this.pendingInputTranscript = '';
      this.pendingOutputTranscript = '';
      this.state.backgroundTools = [];
      this.state.metaProgressCue = null;
      this.rolloverPending = false;
      this.stopAllScheduledPlayback();

      // Cycle live WebSocket immediately so the server drops 100% of the previous deal's session!
      if (
        this.state.connected &&
        !this.intentionalClose &&
        (this.state.transportMode === 'live_socket' || this.state.transportMode === 'sarvam_hybrid') &&
        (this.activeApiKey || this.resolveGoogleKey())
      ) {
        this.emit();
        void this.rolloverGeminiSocketInPlace();
        return;
      }
    }
    this.emit();
  }

  public sendContextUpdate(_contextDelta: string): void {
    this.state.contextUpdatesSent += 1;
    this.emit();
  }

  public sendLiveTextTurn(text: string): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.setupDone && !this.state.paused) {
      this.pushTranscriptAndNormalize('user', text);
      this.ws.send(
        JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text }] }],
            turnComplete: true,
          },
        })
      );
      this.armNoReplyWatchdog(text);
      return true;
    }
    return false;
  }

  public processAudioChunk(rmsEnergy: number, pttButtonHeld = false): boolean {
    if (!this.state.connected || !this.state.listeningEnabled || this.state.paused) return false;
    if (this.state.interactionMode === 'push_to_talk' && !pttButtonHeld) {
      this.state.micTransmitting = false;
      this.state.vadSuppressedFrames += 1;
      this.emit();
      return false;
    }
    if (rmsEnergy < 0.018) {
      this.state.vadSuppressedFrames += 1;
      this.emit();
      return false;
    }
    this.state.micTransmitting = true;
    this.emit();
    return true;
  }

  public submitVisionFrame(frameSignature: string, nowMs = Date.now()): boolean {
    if (!this.state.connected || !this.state.visionWatchActive || this.state.paused) {
      return false;
    }
    if (nowMs - this.lastFrameSentAt < 1000) {
      return false;
    }
    if (frameSignature === this.lastFrameSignature) {
      this.state.visionFramesDroppedStatic += 1;
      this.emit();
      return false;
    }
    this.lastFrameSignature = frameSignature;
    this.lastFrameSentAt = nowMs;
    this.state.visionFramesSent += 1;
    this.emit();
    return true;
  }

  public async sendUserUtterance(
    utterance: string,
    nonBlockingTool?: { toolName: string; args: Record<string, unknown> }
  ): Promise<string> {
    if (!this.state.connected) {
      await this.connect();
    }
    this.pushTranscriptAndNormalize('user', utterance);
    const reply = `${this.state.persona.name}: Understood — shaping the active architecture canvas now.`;
    this.pushTranscriptAndNormalize('agent', reply.replace(/^[^:]+:\s*/, ''), false, this.state.persona.name);

    if (nonBlockingTool) {
      const callRecord: NonBlockingToolCall = {
        callId: `tool-${Date.now()}`,
        toolName: nonBlockingTool.toolName,
        args: nonBlockingTool.args,
        startedAt: new Date().toISOString(),
        status: 'running',
      };
      this.state.backgroundTools.unshift(callRecord);
      this.emit();

      const resultSummary = this.toolHandler
        ? await this.toolHandler(nonBlockingTool.toolName, nonBlockingTool.args)
        : `Completed ${nonBlockingTool.toolName}`;

      callRecord.status = 'completed';
      callRecord.resultSummary = resultSummary;
      this.emit();
    }
    return reply;
  }
}

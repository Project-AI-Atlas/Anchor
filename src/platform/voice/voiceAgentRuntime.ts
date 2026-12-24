import type { VaultBridgeLike } from '../models/decision2Adapter';
import {
  LiveVoiceAdapter,
  type FallbackUtteranceHandler,
  type LiveSessionSnapshot,
  type LiveTranscriptTurn,
  type LiveToolDeclaration,
  type NonBlockingToolHandler,
  type SpokenTurnCompletedHandler,
  type TranscriptNormalizerFn,
  type VoiceLocaleRuntimeConfig,
} from '../models/liveVoiceAdapter';
import type { AgentPersonaConfig } from '../personas/agentPersonas';
import {
  KOSH_VOICE_DRIVERS,
  type RoomAcousticsMode,
  type VoiceAgentLifecycleEvent,
  type VoiceDriverDescriptor,
  type VoiceRuntimeDriverId,
} from './voiceAgentApiTypes';

export interface VoiceAgentRuntimeCreateOptions {
  appId: string;
  vaultManager?: VaultBridgeLike;
  initialPersona: AgentPersonaConfig;
  toolDeclarations?: LiveToolDeclaration[];
  toolHandler?: NonBlockingToolHandler;
  fallbackHandler?: FallbackUtteranceHandler;
  transcriptNormalizer?: TranscriptNormalizerFn;
  initialAcousticsMode?: RoomAcousticsMode;
}

export interface VoiceAgentMidSessionSettings {
  persona?: AgentPersonaConfig;
  driverId?: VoiceRuntimeDriverId;
  roomAcousticsMode?: RoomAcousticsMode;
  systemContext?: string;
  persistentMemory?: string;
  localeConfig?: Partial<VoiceLocaleRuntimeConfig>;
  toolDeclarations?: LiveToolDeclaration[];
  toolHandler?: NonBlockingToolHandler;
  fallbackHandler?: FallbackUtteranceHandler;
  spokenTurnCompletedHandler?: SpokenTurnCompletedHandler;
  transcriptNormalizer?: TranscriptNormalizerFn;
}

export class VoiceAgentRuntime {
  private readonly adapter: LiveVoiceAdapter;

  constructor(opts: VoiceAgentRuntimeCreateOptions) {
    this.adapter = new LiveVoiceAdapter({
      vaultManager: opts.vaultManager,
      appId: opts.appId,
      initialPersona: opts.initialPersona,
      toolDeclarations: opts.toolDeclarations,
      toolHandler: opts.toolHandler,
      fallbackHandler: opts.fallbackHandler,
      transcriptNormalizer: opts.transcriptNormalizer,
    });
    if (opts.initialAcousticsMode) {
      this.adapter.setRoomAcousticsMode(opts.initialAcousticsMode);
    }
  }

  public getUnderlyingAdapter(): LiveVoiceAdapter {
    return this.adapter;
  }

  public listAvailableDrivers(): VoiceDriverDescriptor[] {
    return [...KOSH_VOICE_DRIVERS];
  }

  public updateSettings(patch: VoiceAgentMidSessionSettings): void {
    if (patch.persona) {
      this.adapter.setPersona(patch.persona);
    }
    if (patch.driverId) {
      this.adapter.setVoiceRuntimeDriver(patch.driverId);
    }
    if (patch.roomAcousticsMode) {
      this.adapter.setRoomAcousticsMode(patch.roomAcousticsMode);
    }
    this.adapter.setHandlers({
      toolHandler: patch.toolHandler,
      fallbackHandler: patch.fallbackHandler,
      spokenTurnCompletedHandler: patch.spokenTurnCompletedHandler,
      transcriptNormalizer: patch.transcriptNormalizer,
      toolDeclarations: patch.toolDeclarations,
      systemContext: patch.systemContext,
      persistentMemory: patch.persistentMemory,
      localeConfig: patch.localeConfig,
    });
  }

  public async startSession(opts?: {
    startListening?: boolean;
    silentMemoryPacket?: string;
    systemContext?: string;
  }): Promise<void> {
    await this.adapter.startInteractiveVoiceSession(opts);
  }

  public pause(): void {
    this.adapter.pauseConversation();
  }

  public async resume(): Promise<void> {
    await this.adapter.resumeConversation();
  }

  public interruptNow(): void {
    this.adapter.manualInterruptNow();
  }

  public async setMicEnabled(enabled: boolean): Promise<void> {
    await this.adapter.setListeningEnabled(enabled);
  }

  public setSpeakerMuted(muted: boolean): void {
    this.adapter.setSpeakerMuted(muted);
  }

  public setAutoMuteAfterTurn(enabled: boolean): void {
    this.adapter.setAutoPauseAfterTurn(enabled);
  }

  public sendTextTurn(text: string): boolean {
    return this.adapter.sendLiveTextTurn(text);
  }

  public pushAuthoritativeStateUpdate(digest: string): void {
    this.adapter.pushAuthoritativeStateUpdate(digest);
  }

  public queueHandoffGreeting(promptText: string): void {
    this.adapter.queueHandoffGreeting(promptText);
  }

  public scheduleDeferredPersonaSwap(onReadyToSwap: () => void, maxWaitMs = 6500): void {
    this.adapter.scheduleDeferredPersonaSwap(onReadyToSwap, maxWaitMs);
  }

  public prewarmBatonSocket(opts: {
    persona: AgentPersonaConfig;
    geoDictionInstruction: string;
    sarvamSpeaker?: string;
    systemContext: string;
    persistentMemory: string;
  }): void {
    this.adapter.prewarmBatonSocket(opts);
  }

  public restoreDealSessionHistory(
    turns: LiveTranscriptTurn[],
    resetResumptionHandle = false,
    freshSystemContext?: string,
    freshPersistentMemory?: string
  ): void {
    this.adapter.restoreDealSessionHistory(
      turns,
      resetResumptionHandle,
      freshSystemContext,
      freshPersistentMemory
    );
  }

  public async narrateThroughApi(text: string): Promise<void> {
    await this.adapter.narrateTextViaApi(text);
  }

  public endSession(preserveTranscript = false): void {
    this.adapter.disconnect(preserveTranscript);
  }

  public getSnapshot(): LiveSessionSnapshot {
    return this.adapter.getSnapshot();
  }

  public subscribe(listener: (snap: LiveSessionSnapshot) => void): () => void {
    return this.adapter.subscribe(listener);
  }

  public subscribeMicLevel(listener: (level: number) => void): () => void {
    return this.adapter.subscribeMicLevel(listener);
  }

  public subscribeEvents(listener: (ev: VoiceAgentLifecycleEvent) => void): () => void {
    return this.adapter.subscribeLifecycleEvents(listener);
  }
}

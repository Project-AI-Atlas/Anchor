import {
  ROOM_ACOUSTICS_PROFILES,
  type RoomAcousticsMode,
  type VaqiTelemetrySnapshot,
} from './voiceAgentApiTypes';

export interface AudioFrameDecision {
  forwardUserAudio: boolean;
  flushedOnsetFramesB64: string[];
  bargeInConfirmed: boolean;
  falseBargeInSuppressed: boolean;
}

export class AcousticBargeInGuard {
  private mode: RoomAcousticsMode;
  private leakySpeechMs = 0;
  private candidateFramesB64: string[] = [];
  private bargeInUnlockedForCurrentPlayback = false;
  private ambientFloorRms = 0.008;
  private sawSpikeDuringCandidate = false;

  constructor(initialMode: RoomAcousticsMode = 'speakerphone_guarded') {
    this.mode = initialMode;
  }

  public setMode(mode: RoomAcousticsMode): void {
    this.mode = mode;
    this.resetPlaybackWindow();
  }

  public getMode(): RoomAcousticsMode {
    return this.mode;
  }

  public getPostPlaybackTailMs(): number {
    return ROOM_ACOUSTICS_PROFILES[this.mode].postPlaybackTailMs;
  }

  public isBargeInUnlocked(): boolean {
    return this.bargeInUnlockedForCurrentPlayback;
  }

  public getAdaptiveFloorRms(): number {
    return this.ambientFloorRms;
  }

  public resetPlaybackWindow(): void {
    this.leakySpeechMs = 0;
    this.candidateFramesB64 = [];
    this.bargeInUnlockedForCurrentPlayback = false;
    this.sawSpikeDuringCandidate = false;
  }

  public forceManualInterrupt(): void {
    this.bargeInUnlockedForCurrentPlayback = true;
    this.leakySpeechMs = 0;
    this.candidateFramesB64 = [];
    this.sawSpikeDuringCandidate = false;
  }

  public evaluateFrame(params: {
    rms: number;
    frameDurationMs: number;
    pcmB64: string;
    agentSpeaking: boolean;
  }): AudioFrameDecision {
    const profile = ROOM_ACOUSTICS_PROFILES[this.mode];

    if (!params.agentSpeaking) {
      if (this.candidateFramesB64.length > 0 || this.bargeInUnlockedForCurrentPlayback) {
        this.resetPlaybackWindow();
      }
      if (params.rms < 0.018) {
        this.ambientFloorRms = this.ambientFloorRms * 0.92 + Math.max(0.003, params.rms) * 0.08;
      }
      return {
        forwardUserAudio: true,
        flushedOnsetFramesB64: [],
        bargeInConfirmed: false,
        falseBargeInSuppressed: false,
      };
    }

    if (this.bargeInUnlockedForCurrentPlayback) {
      return {
        forwardUserAudio: true,
        flushedOnsetFramesB64: [],
        bargeInConfirmed: false,
        falseBargeInSuppressed: false,
      };
    }

    if (profile.blockMicDuringPlaybackUnlessManual) {
      const hadNoiseSpike = params.rms >= 0.022;
      const reportSuppressed = hadNoiseSpike && !this.sawSpikeDuringCandidate;
      this.sawSpikeDuringCandidate = hadNoiseSpike;
      return {
        forwardUserAudio: false,
        flushedOnsetFramesB64: [],
        bargeInConfirmed: false,
        falseBargeInSuppressed: reportSuppressed,
      };
    }

    const dynamicThreshold = Math.max(
      profile.duringAgentSpeechRmsFloor,
      Math.min(0.052, this.ambientFloorRms * profile.snrMultiplierOverFloor)
    );

    if (params.rms >= dynamicThreshold) {
      this.leakySpeechMs += Math.max(15, params.frameDurationMs);
      this.candidateFramesB64.push(params.pcmB64);
      if (this.candidateFramesB64.length > 10) {
        this.candidateFramesB64.shift();
      }

      if (this.leakySpeechMs >= profile.sustainMsRequiredToBargeIn) {
        const flushed = [...this.candidateFramesB64];
        this.candidateFramesB64 = [];
        this.leakySpeechMs = 0;
        this.bargeInUnlockedForCurrentPlayback = true;
        this.sawSpikeDuringCandidate = false;
        return {
          forwardUserAudio: false,
          flushedOnsetFramesB64: flushed,
          bargeInConfirmed: true,
          falseBargeInSuppressed: false,
        };
      }

      return {
        forwardUserAudio: false,
        flushedOnsetFramesB64: [],
        bargeInConfirmed: false,
        falseBargeInSuppressed: false,
      };
    }

    this.ambientFloorRms = this.ambientFloorRms * 0.9 + Math.max(0.004, Math.min(0.022, params.rms)) * 0.1;

    if (this.leakySpeechMs > 0) {
      this.leakySpeechMs = Math.max(0, Math.round(this.leakySpeechMs * 0.5) - 10);
      if (this.leakySpeechMs === 0) {
        this.candidateFramesB64 = [];
        return {
          forwardUserAudio: false,
          flushedOnsetFramesB64: [],
          bargeInConfirmed: false,
          falseBargeInSuppressed: true,
        };
      }
      this.candidateFramesB64.push(params.pcmB64);
      if (this.candidateFramesB64.length > 10) {
        this.candidateFramesB64.shift();
      }
    }

    return {
      forwardUserAudio: false,
      flushedOnsetFramesB64: [],
      bargeInConfirmed: false,
      falseBargeInSuppressed: false,
    };
  }
}

const zeroPcmCache = new Map<number, string>();

export function makeZero16kPcmBase64(sampleCount: number): string {
  const safeSamples = Math.max(160, Math.min(4096, Math.round(sampleCount)));
  const cached = zeroPcmCache.get(safeSamples);
  if (cached !== undefined) return cached;
  const byteLen = safeSamples * 2;
  let bin = '';
  for (let i = 0; i < byteLen; i++) {
    bin += '\x00';
  }
  const encoded = typeof btoa === 'function' ? btoa(bin) : '';
  zeroPcmCache.set(safeSamples, encoded);
  return encoded;
}

export class TurnEpochController {
  private epochId = 0;
  private activeAbort: AbortController | null = null;
  private speculativeAbort: AbortController | null = null;
  private metaProgressTimer: ReturnType<typeof setTimeout> | null = null;
  private committedReceiptsInEpoch = new Set<string>();

  public getCurrentEpochId(): number {
    return this.epochId;
  }

  public startNewTurnEpoch(): { epochId: number; signal: AbortSignal } {
    this.cancelInFlightWork('new_turn_epoch');
    this.epochId += 1;
    this.committedReceiptsInEpoch.clear();
    this.activeAbort = new AbortController();
    return { epochId: this.epochId, signal: this.activeAbort.signal };
  }

  public startSpeculativeEagerWork(): AbortSignal {
    if (this.speculativeAbort) {
      this.speculativeAbort.abort('restarted_eager');
    }
    this.speculativeAbort = new AbortController();
    return this.speculativeAbort.signal;
  }

  public cancelSpeculativeWorkOnTurnResumed(): boolean {
    if (!this.speculativeAbort) return false;
    const wasActive = !this.speculativeAbort.signal.aborted;
    this.speculativeAbort.abort('turn_resumed');
    this.speculativeAbort = null;
    return wasActive;
  }

  public recordToolReceipt(toolName: string): void {
    this.committedReceiptsInEpoch.add(toolName);
  }

  public getReceiptCountInEpoch(): number {
    return this.committedReceiptsInEpoch.size;
  }

  public armMetaProgressTimer(
    delayMs: number,
    onSlowOperation: (epochId: number) => void
  ): void {
    this.clearMetaProgressTimer();
    const targetEpoch = this.epochId;
    this.metaProgressTimer = setTimeout(() => {
      this.metaProgressTimer = null;
      if (this.epochId === targetEpoch && (!this.activeAbort || !this.activeAbort.signal.aborted)) {
        onSlowOperation(targetEpoch);
      }
    }, Math.max(250, delayMs));
  }

  public clearMetaProgressTimer(): void {
    if (this.metaProgressTimer) {
      clearTimeout(this.metaProgressTimer);
      this.metaProgressTimer = null;
    }
  }

  public cancelInFlightWork(reason = 'barge_in'): void {
    this.clearMetaProgressTimer();
    if (this.speculativeAbort && !this.speculativeAbort.signal.aborted) {
      this.speculativeAbort.abort(reason);
    }
    this.speculativeAbort = null;
    if (this.activeAbort && !this.activeAbort.signal.aborted) {
      this.activeAbort.abort(reason);
    }
    this.activeAbort = null;
  }
}

const MUTATION_CLAIM_REGEX =
  /\b(i(?:\x27ve| have)\s+(?:frozen|updated|staged|stepped|executed|compiled|committed|added|changed)|requirements?\s+(?:are|is)\s+now\s+frozen|executed\s+wave|compiled\s+the\s+proposal)\b/i;

export function verifyActionReceiptGuard(params: {
  spokenAgentReply: string;
  committedToolReceiptCount: number;
}): {
  hallucinatedMutationDetected: boolean;
  repairedNote: string | null;
} {
  if (params.committedToolReceiptCount > 0) {
    return { hallucinatedMutationDetected: false, repairedNote: null };
  }
  const clean = (params.spokenAgentReply || '').trim();
  if (!clean || !MUTATION_CLAIM_REGEX.test(clean)) {
    return { hallucinatedMutationDetected: false, repairedNote: null };
  }
  return {
    hallucinatedMutationDetected: true,
    repairedNote:
      'Action-Receipt Guard: Spoken reply implied a workspace state mutation without a committed tool call — syncing deterministic handler.',
  };
}

function computePercentile(sortedValues: number[], pct: number): number | null {
  if (sortedValues.length === 0) return null;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((pct / 100) * sortedValues.length) - 1)
  );
  return sortedValues[idx];
}

export class VaqiTracker {
  private turnEndAtMs: number | null = null;
  private latenciesMs: number[] = [];
  private trueBargeIns = 0;
  private suppressedFalseBargeIns = 0;
  private missedOrStalledTurns = 0;
  private metaProgressCuesFired = 0;
  private actionReceiptsVerified = 0;
  private hallucinatedConfirmationsCaught = 0;

  public markUserEndOfTurn(nowMs = Date.now()): void {
    this.turnEndAtMs = nowMs;
  }

  public markAgentStartedSpeaking(nowMs = Date.now()): number | null {
    if (this.turnEndAtMs === null) return null;
    const latency = Math.max(15, Math.round(nowMs - this.turnEndAtMs));
    this.turnEndAtMs = null;
    this.latenciesMs.push(latency);
    if (this.latenciesMs.length > 40) {
      this.latenciesMs.shift();
    }
    if (latency > 4500) {
      this.missedOrStalledTurns += 1;
    }
    return latency;
  }

  public recordDirectTurnLatency(latencyMs: number): void {
    const clean = Math.max(15, Math.round(latencyMs));
    this.latenciesMs.push(clean);
    if (this.latenciesMs.length > 40) this.latenciesMs.shift();
    if (clean > 4500) this.missedOrStalledTurns += 1;
  }

  public recordTrueBargeIn(): void {
    this.trueBargeIns += 1;
  }

  public recordSuppressedFalseBargeIn(): void {
    this.suppressedFalseBargeIns += 1;
  }

  public recordMissedTurn(): void {
    this.missedOrStalledTurns += 1;
  }

  public recordMetaProgressCue(): void {
    this.metaProgressCuesFired += 1;
  }

  public recordVerifiedActionReceipt(): void {
    this.actionReceiptsVerified += 1;
  }

  public recordHallucinatedConfirmation(): void {
    this.hallucinatedConfirmationsCaught += 1;
  }

  public getSnapshot(): VaqiTelemetrySnapshot {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const p50 = computePercentile(sorted, 50);
    const p90 = computePercentile(sorted, 90);
    const last = this.latenciesMs.length > 0 ? this.latenciesMs[this.latenciesMs.length - 1] : null;

    let score = 100;
    if (p50 !== null && p50 > 950) {
      score -= Math.min(28, Math.round((p50 - 950) / 110));
    }
    score -= Math.min(30, this.missedOrStalledTurns * 10);
    score -= Math.min(20, this.hallucinatedConfirmationsCaught * 6);
    score = Math.max(40, Math.min(100, score));

    return {
      completedTurns: this.latenciesMs.length,
      lastTurnLatencyMs: last,
      p50TurnLatencyMs: p50,
      p90TurnLatencyMs: p90,
      trueBargeIns: this.trueBargeIns,
      suppressedFalseBargeIns: this.suppressedFalseBargeIns,
      missedOrStalledTurns: this.missedOrStalledTurns,
      metaProgressCuesFired: this.metaProgressCuesFired,
      actionReceiptsVerified: this.actionReceiptsVerified,
      hallucinatedConfirmationsCaught: this.hallucinatedConfirmationsCaught,
      vaqiScore: score,
    };
  }
}

import { describe, expect, it } from 'vitest';
import { KoshVaultBridge } from '../vault/koshVaultBridge';
import { GLOBAL_PERSONA_REGISTRY } from '../locale/geoVoiceLocale';
import {
  AcousticBargeInGuard,
  TurnEpochController,
  VaqiTracker,
  verifyActionReceiptGuard,
} from './bargeInGuard';
import { VoiceAgentRuntime } from './voiceAgentRuntime';

describe('Phase A.1 — Kosh Voice Agents API, Speakerphone Barge-In Guard & VAQI Telemetry', () => {
  it('suppresses transient speaker bleed & short coughs during agent playback while confirming sustained human barge-in', () => {
    const guard = new AcousticBargeInGuard('speakerphone_guarded');

    // 1. Short 120ms loud cough/echo spike followed by quiet -> must NOT interrupt agent!
    const f1 = guard.evaluateFrame({
      rms: 0.06,
      frameDurationMs: 60,
      pcmB64: 'chunk1',
      agentSpeaking: true,
    });
    expect(f1.forwardUserAudio).toBe(false);
    expect(f1.bargeInConfirmed).toBe(false);

    const f2 = guard.evaluateFrame({
      rms: 0.065,
      frameDurationMs: 60,
      pcmB64: 'chunk2',
      agentSpeaking: true,
    });
    expect(f2.bargeInConfirmed).toBe(false);

    // Drops back down before 260ms -> flagged as suppressed false barge-in!
    const f3 = guard.evaluateFrame({
      rms: 0.005,
      frameDurationMs: 60,
      pcmB64: 'chunk3',
      agentSpeaking: true,
    });
    expect(f3.bargeInConfirmed).toBe(false);
    expect(f3.falseBargeInSuppressed).toBe(true);

    // 2. Sustained >=260ms human speech -> confirms barge-in & flushes buffered onset syllables!
    for (let i = 0; i < 4; i++) {
      const step = guard.evaluateFrame({
        rms: 0.055,
        frameDurationMs: 70,
        pcmB64: `speech_${i}`,
        agentSpeaking: true,
      });
      if (i < 3) {
        expect(step.bargeInConfirmed).toBe(false);
      } else {
        expect(step.bargeInConfirmed).toBe(true);
        expect(step.flushedOnsetFramesB64.length).toBe(4);
      }
    }
  });

  it('aborts in-flight tool epochs and cancels speculative EagerEndOfTurn work on TurnResumed', () => {
    const epochs = new TurnEpochController();
    const { epochId: e1, signal: s1 } = epochs.startNewTurnEpoch();
    expect(e1).toBe(1);
    expect(s1.aborted).toBe(false);

    const specSig = epochs.startSpeculativeEagerWork();
    expect(specSig.aborted).toBe(false);
    expect(epochs.cancelSpeculativeWorkOnTurnResumed()).toBe(true);
    expect(specSig.aborted).toBe(true);

    // Starting next turn epoch aborts prior turn's signal
    const { epochId: e2 } = epochs.startNewTurnEpoch();
    expect(e2).toBe(2);
    expect(s1.aborted).toBe(true);
  });

  it('detects hallucinated mutation confirmations when zero tool receipts were committed', () => {
    const flagged = verifyActionReceiptGuard({
      spokenAgentReply: "I've frozen the requirements and executed Wave A.",
      committedToolReceiptCount: 0,
    });
    expect(flagged.hallucinatedMutationDetected).toBe(true);

    const valid = verifyActionReceiptGuard({
      spokenAgentReply: "I've frozen the requirements and executed Wave A.",
      committedToolReceiptCount: 1,
    });
    expect(valid.hallucinatedMutationDetected).toBe(false);
  });

  it('computes VAQI turn latency percentiles & coexists cleanly with Deepgram in KoshVaultBridge', () => {
    const vaqi = new VaqiTracker();
    vaqi.markUserEndOfTurn(1000);
    expect(vaqi.markAgentStartedSpeaking(1620)).toBe(620);
    vaqi.recordDirectTurnLatency(780);
    vaqi.recordSuppressedFalseBargeIn();

    const snap = vaqi.getSnapshot();
    expect(snap.completedTurns).toBe(2);
    expect(snap.p50TurnLatencyMs).toBe(620);
    expect(snap.suppressedFalseBargeIns).toBe(1);
    expect(snap.vaqiScore).toBe(100);

    const vault = new KoshVaultBridge();
    vault.unlock({
      providerKeys: { google: 'AIza-test', deepgram: 'dg-test-key' },
    });
    vault.setVoiceRuntimeDriver('deepgram_voice_agent');
    expect(vault.getSnapshot().hasDeepgramKey).toBe(true);
    expect(vault.getSnapshot().activeVoiceDriver).toBe('deepgram_voice_agent');
    expect(vault.getSnapshot().processMap.live_voice).toBe('deepgram-voice-agent-api');

    const runtime = new VoiceAgentRuntime({
      appId: 'anchor',
      vaultManager: vault,
      initialPersona: GLOBAL_PERSONA_REGISTRY[0],
      initialAcousticsMode: 'push_to_interrupt',
    });
    expect(runtime.listAvailableDrivers().length).toBe(3);
    expect(runtime.getSnapshot().roomAcousticsMode).toBe('push_to_interrupt');
  });
});

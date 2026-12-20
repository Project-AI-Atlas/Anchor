import { describe, expect, it } from 'vitest';
import { GLOBAL_PERSONA_REGISTRY } from '../locale/geoVoiceLocale';
import { KoshVaultBridge } from '../vault/koshVaultBridge';
import {
  AcousticBargeInGuard,
  makeZero16kPcmBase64,
  TurnEpochController,
  VaqiTracker,
  verifyActionReceiptGuard,
} from './bargeInGuard';
import { VoiceAgentRuntime } from './voiceAgentRuntime';

describe('Phase A.2 — Native Kosh Voice Agents API, Zero-PCM Silence Guard & VAQI Telemetry', () => {
  it('generates exact 16kHz 16-bit zero-PCM digital silence frames and suppresses speaker bleed < 440ms', () => {
    const silence = makeZero16kPcmBase64(320);
    expect(silence.length).toBeGreaterThan(100);

    const guard = new AcousticBargeInGuard('speakerphone_guarded');

    for (let i = 0; i < 3; i++) {
      const step = guard.evaluateFrame({
        rms: 0.08,
        frameDurationMs: 80,
        pcmB64: `echo_${i}`,
        agentSpeaking: true,
      });
      expect(step.forwardUserAudio).toBe(false);
      expect(step.bargeInConfirmed).toBe(false);
    }
    expect(guard.isBargeInUnlocked()).toBe(false);

    const drop = guard.evaluateFrame({
      rms: 0.005,
      frameDurationMs: 80,
      pcmB64: 'quiet',
      agentSpeaking: true,
    });
    expect(drop.falseBargeInSuppressed).toBe(true);
    expect(guard.isBargeInUnlocked()).toBe(false);

    for (let i = 0; i < 6; i++) {
      const step = guard.evaluateFrame({
        rms: 0.08,
        frameDurationMs: 80,
        pcmB64: `voice_${i}`,
        agentSpeaking: true,
      });
      if (i < 5) {
        expect(step.bargeInConfirmed).toBe(false);
      } else {
        expect(step.bargeInConfirmed).toBe(true);
        expect(step.flushedOnsetFramesB64.length).toBe(6);
      }
    }
    expect(guard.isBargeInUnlocked()).toBe(true);
  });

  it('aborts in-flight tool epochs and cancels speculative EagerEndOfTurn work on TurnResumed', () => {
    const epochs = new TurnEpochController();
    const { epochId: e1, signal: s1 } = epochs.startNewTurnEpoch();
    expect(e1).toBe(1);
    expect(s1.aborted).toBe(false);

    const specSig = epochs.startSpeculativeEagerWork();
    expect(epochs.cancelSpeculativeWorkOnTurnResumed()).toBe(true);
    expect(specSig.aborted).toBe(true);

    const { epochId: e2 } = epochs.startNewTurnEpoch();
    expect(e2).toBe(2);
    expect(s1.aborted).toBe(true);
  });

  it('detects hallucinated mutation confirmations and switches Kosh native voice runtime modes', () => {
    expect(
      verifyActionReceiptGuard({
        spokenAgentReply: "I've frozen the requirements and executed Wave A.",
        committedToolReceiptCount: 0,
      }).hallucinatedMutationDetected
    ).toBe(true);

    expect(
      verifyActionReceiptGuard({
        spokenAgentReply: "I've frozen the requirements and executed Wave A.",
        committedToolReceiptCount: 1,
      }).hallucinatedMutationDetected
    ).toBe(false);

    const vaqi = new VaqiTracker();
    vaqi.markUserEndOfTurn(1000);
    expect(vaqi.markAgentStartedSpeaking(1580)).toBe(580);
    expect(vaqi.getSnapshot().vaqiScore).toBe(100);

    const vault = new KoshVaultBridge();
    vault.unlock({ providerKeys: { google: 'AIza-test' } });
    vault.setVoiceRuntimeDriver('kosh_modular_cascade');
    expect(vault.getSnapshot().activeVoiceDriver).toBe('kosh_modular_cascade');

    const runtime = new VoiceAgentRuntime({
      appId: 'anchor',
      vaultManager: vault,
      initialPersona: GLOBAL_PERSONA_REGISTRY[0],
      initialAcousticsMode: 'speakerphone_guarded',
    });
    expect(runtime.listAvailableDrivers().length).toBe(2);
    expect(runtime.getSnapshot().roomAcousticsMode).toBe('speakerphone_guarded');
  });
});

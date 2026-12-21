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

describe('Phase B1 — Adaptive Leaky-Integrator Barge-In Guard & Native Kosh Voice API', () => {
  it('bridges brief consonant pauses so natural mid-sentence human speech interrupts smoothly while blocking brief clicks', () => {
    const silence = makeZero16kPcmBase64(320);
    expect(silence.length).toBeGreaterThan(100);

    const guard = new AcousticBargeInGuard('speakerphone_guarded');

    const click = guard.evaluateFrame({
      rms: 0.04,
      frameDurationMs: 50,
      pcmB64: 'click',
      agentSpeaking: true,
    });
    expect(click.bargeInConfirmed).toBe(false);
    guard.evaluateFrame({ rms: 0.005, frameDurationMs: 50, pcmB64: 'q1', agentSpeaking: true });
    const decayDone = guard.evaluateFrame({
      rms: 0.005,
      frameDurationMs: 50,
      pcmB64: 'q2',
      agentSpeaking: true,
    });
    expect(decayDone.bargeInConfirmed).toBe(false);
    expect(guard.isBargeInUnlocked()).toBe(false);

    guard.evaluateFrame({ rms: 0.036, frameDurationMs: 65, pcmB64: 'syl1a', agentSpeaking: true });
    guard.evaluateFrame({ rms: 0.038, frameDurationMs: 65, pcmB64: 'syl1b', agentSpeaking: true });
    guard.evaluateFrame({ rms: 0.008, frameDurationMs: 40, pcmB64: 'gap', agentSpeaking: true });
    guard.evaluateFrame({ rms: 0.037, frameDurationMs: 75, pcmB64: 'syl2a', agentSpeaking: true });
    const confirmed = guard.evaluateFrame({
      rms: 0.039,
      frameDurationMs: 80,
      pcmB64: 'syl2b',
      agentSpeaking: true,
    });
    expect(confirmed.bargeInConfirmed).toBe(true);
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

  it('verifies action receipts and exposes balanced post-playback tail timing', () => {
    expect(
      verifyActionReceiptGuard({
        spokenAgentReply: "I've frozen the requirements and executed Wave A.",
        committedToolReceiptCount: 0,
      }).hallucinatedMutationDetected
    ).toBe(true);

    const vaqi = new VaqiTracker();
    vaqi.markUserEndOfTurn(1000);
    expect(vaqi.markAgentStartedSpeaking(1580)).toBe(580);

    const vault = new KoshVaultBridge();
    vault.unlock({ providerKeys: { google: 'AIza-test' } });
    const runtime = new VoiceAgentRuntime({
      appId: 'anchor',
      vaultManager: vault,
      initialPersona: GLOBAL_PERSONA_REGISTRY[0],
      initialAcousticsMode: 'speakerphone_guarded',
    });
    expect(runtime.listAvailableDrivers().length).toBe(2);
    expect(new AcousticBargeInGuard('speakerphone_guarded').getPostPlaybackTailMs()).toBe(190);
  });
});

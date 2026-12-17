import type { VaultBridgeLike } from '../models/decision2Adapter.js';

export type ProcessSlotId =
  | 'live_voice'
  | 'decision_triage'
  | 'deep_synthesis'
  | 'tts_briefing';

export interface LedgerRecord {
  id: string;
  timestamp: string;
  capability: string;
  modelId: string;
  actualCostUsd: number;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  note?: string;
}

export class RuntimeModelVault implements VaultBridgeLike {
  private unlocked = false;
  private keys = new Map<string, string>();
  private walletCapUsd = 5.0;
  private spentUsd = 0;
  private ledger: LedgerRecord[] = [];
  private processMap: Record<ProcessSlotId, string> = {
    live_voice: 'gemini-live-1',
    decision_triage: 'gemini-decision-2',
    deep_synthesis: 'gemini-3.1-pro',
    tts_briefing: 'gemini-live-1',
  };

  public unlock(opts: { googleApiKey?: string; walletCapUsd?: number } = {}): void {
    this.unlocked = true;
    if (opts.googleApiKey !== undefined) {
      const cleaned = opts.googleApiKey.trim();
      if (cleaned) {
        this.keys.set('google', cleaned);
      } else {
        this.keys.delete('google');
      }
    }
    if (opts.walletCapUsd !== undefined && opts.walletCapUsd > 0) {
      this.walletCapUsd = opts.walletCapUsd;
    }
  }

  public lockAndWipe(): void {
    this.unlocked = false;
    this.keys.clear();
  }

  public isVaultUnlocked(): boolean {
    return this.unlocked;
  }

  public getProviderKey(providerId: string): string {
    if (!this.unlocked) return '';
    if (providerId === 'gemini') return this.keys.get('google') ?? '';
    return this.keys.get(providerId) ?? '';
  }

  public getProviderWallet(_labId: string): { exhausted?: boolean; remainingUsd?: number } {
    const remaining = Math.max(0, Number((this.walletCapUsd - this.spentUsd).toFixed(6)));
    return {
      exhausted: this.spentUsd >= this.walletCapUsd,
      remainingUsd: remaining,
    };
  }

  public recordWalletLedgerEntry(input: {
    appId: string;
    capability: string;
    providerId: string;
    modelId: string;
    actualCostUsd: number;
    inputTokens?: number;
    outputTokens?: number;
    durationMs?: number;
    note?: string;
  }): LedgerRecord {
    const cost = Math.max(0, Number(input.actualCostUsd) || 0);
    this.spentUsd = Number((this.spentUsd + cost).toFixed(6));
    const entry: LedgerRecord = {
      id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      capability: input.capability,
      modelId: input.modelId,
      actualCostUsd: cost,
      inputTokens: input.inputTokens ?? 0,
      outputTokens: input.outputTokens ?? 0,
      durationMs: input.durationMs ?? 0,
      note: input.note,
    };
    this.ledger.unshift(entry);
    return entry;
  }

  public setProcessModel(slot: ProcessSlotId, modelId: string): void {
    this.processMap[slot] = modelId;
  }

  public getSnapshot(): {
    unlocked: boolean;
    hasGoogleKey: boolean;
    walletCapUsd: number;
    spentUsd: number;
    processMap: Record<ProcessSlotId, string>;
    ledger: LedgerRecord[];
  } {
    return {
      unlocked: this.unlocked,
      hasGoogleKey: this.keys.has('google'),
      walletCapUsd: this.walletCapUsd,
      spentUsd: this.spentUsd,
      processMap: { ...this.processMap },
      ledger: [...this.ledger],
    };
  }
}

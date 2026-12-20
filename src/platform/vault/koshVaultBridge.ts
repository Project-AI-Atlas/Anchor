import type { VaultBridgeLike } from '../models/decision2Adapter';
import type { VoiceRuntimeDriverId } from '../voice/voiceAgentApiTypes';

export type ProcessSlotId =
  | 'live_voice'
  | 'decision_triage'
  | 'deep_synthesis'
  | 'vision_ocr'
  | 'web_research'
  | 'speech_stt_tts'
  | 'tts_briefing';

export type RoutingPresetId = 'economy' | 'balanced' | 'frontier';
export type WalletCurrencyCode = 'INR' | 'USD' | 'EUR';

export interface ModelPricingRate {
  inputPer1MUsd: number;
  outputPer1MUsd: number;
  audioPerMinUsd?: number;
  visionPerImageUsd?: number;
  searchPerQueryUsd?: number;
}

export interface RegistryModelItem {
  id: string;
  label: string;
  providerId: string;
  providerName: string;
  protocol: string;
  baseUrl: string;
  tier: string;
  capabilities: string[];
  enabled: boolean;
  pricing?: ModelPricingRate;
}

export interface LedgerRecord {
  id: string;
  timestamp: string;
  capability: string;
  providerId: string;
  modelId: string;
  actualCostUsd: number;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  dealId?: string;
  agentRole?: string;
  note?: string;
}

export interface WalletSettingsState {
  capUsd: number;
  spentUsd: number;
  currency: WalletCurrencyCode;
  fxInrPerUsd: number;
  fxEurPerUsd: number;
  hardStopAtCap: boolean;
  ledger: LedgerRecord[];
}

export interface SessionCostSimulationInput {
  voiceMinutes: number;
  triageAndTranslateTurns: number;
  deepAgentTurns: number;
  visionOcrPages: number;
  researchQueries: number;
  ttsNarrations: number;
}

export interface SessionCostSimulationResult {
  totalUsd: number;
  bySlot: Array<{
    slotId: ProcessSlotId | 'live_translation';
    label: string;
    modelId: string;
    costUsd: number;
  }>;
}

export interface DiscoveredDriveVault {
  id: string;
  name: string;
  modifiedTime?: string;
  inDesignatedFolder?: boolean;
}

interface EncryptedVaultEnvelope {
  format?: string;
  version?: string;
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt?: string;
  envelope?: {
    salt: string;
    iv: string;
    ciphertext: string;
  };
}

interface RawDecryptedVaultPayload {
  version?: string;
  ownerEmail?: string;
  updatedAt?: string;
  labKeys?: Record<
    string,
    | string
    | {
        labId?: string;
        apiKey?: string;
        key?: string;
        token?: string;
        customBaseUrl?: string;
        customProtocol?: string;
        updatedAt?: string;
      }
  >;
  keys?: Record<string, string | { apiKey?: string; key?: string }>;
  standaloneModelKeys?: Record<
    string,
    { apiKey?: string; baseUrl?: string; protocol?: string }
  >;
}

const DEFAULT_KOSH_CATALOG_URL = 'https://project-yantra.github.io/yantra-kosh/catalog.json';
const LOCAL_ENCRYPTED_VAULT_KEY = 'workspace_encrypted_key_vault_v2';
const LOCAL_STAGE_ROUTING_KEY = 'workspace_kosh_stage_routing_v3';
const LOCAL_SELECTED_MODELS_KEY = 'workspace_kosh_selected_models_v2';
const LOCAL_WALLET_STATE_KEY = 'workspace_kosh_wallet_state_v3';
const LOCAL_TRANSLATION_OVERRIDE_KEY = 'workspace_kosh_translation_override_v1';
const LOCAL_VOICE_DRIVER_KEY = 'workspace_kosh_voice_driver_v1';
const PBKDF2_ITERATIONS = 250000;

const FALLBACK_MODELS: RegistryModelItem[] = [
  {
    id: 'gemini-live-1',
    label: 'Gemini Live 1 (Native Bidirectional Audio & Tools)',
    providerId: 'google',
    providerName: 'Google Gemini',
    protocol: 'google-gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    tier: 'medium',
    capabilities: ['chat', 'audio'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.75, outputPer1MUsd: 3.0, audioPerMinUsd: 0.014 },
  },
  {
    id: 'gemini-live-duplex-1',
    label: 'Gemini Live Duplex 1 (Full-Duplex Audio + 1-FPS Vision)',
    providerId: 'google',
    providerName: 'Google Gemini',
    protocol: 'google-gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    tier: 'high',
    capabilities: ['chat', 'audio', 'vision'],
    enabled: true,
    pricing: { inputPer1MUsd: 1.5, outputPer1MUsd: 6.0, audioPerMinUsd: 0.028, visionPerImageUsd: 0.002 },
  },
  {
    id: 'gemini-decision-2',
    label: 'Gemini Decision 2 (Parallel Triage & Rubrics)',
    providerId: 'google',
    providerName: 'Google Gemini',
    protocol: 'google-gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    tier: 'low',
    capabilities: ['reasoning', 'triage'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.1, outputPer1MUsd: 0.4 },
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (Fast Triage, Translation & Vision)',
    providerId: 'google',
    providerName: 'Google Gemini',
    protocol: 'google-gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    tier: 'low',
    capabilities: ['chat', 'audio', 'vision', 'search'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.25, outputPer1MUsd: 1.0, visionPerImageUsd: 0.001, searchPerQueryUsd: 0.015 },
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro (Deep Architectural Synthesis, Vision & Grounding)',
    providerId: 'google',
    providerName: 'Google Gemini',
    protocol: 'google-gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    tier: 'high',
    capabilities: ['chat', 'vision', 'reasoning', 'search', 'ocr'],
    enabled: true,
    pricing: { inputPer1MUsd: 1.25, outputPer1MUsd: 10.0, visionPerImageUsd: 0.003, searchPerQueryUsd: 0.035 },
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    label: 'Claude Sonnet 4.5 (OpenRouter · Deep Agents & Dossier)',
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    protocol: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    tier: 'high',
    capabilities: ['chat', 'vision', 'reasoning'],
    enabled: true,
    pricing: { inputPer1MUsd: 3.0, outputPer1MUsd: 15.0, visionPerImageUsd: 0.0045 },
  },
  {
    id: 'openai/gpt-5.1',
    label: 'GPT-5.1 (OpenRouter · Frontier Reasoning & Vision)',
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    protocol: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    tier: 'high',
    capabilities: ['chat', 'vision', 'reasoning', 'search'],
    enabled: true,
    pricing: { inputPer1MUsd: 2.5, outputPer1MUsd: 10.0, visionPerImageUsd: 0.004, searchPerQueryUsd: 0.03 },
  },
  {
    id: 'mistralai/mistral-ocr-4.1',
    label: 'Mistral OCR 4.1 (Dedicated RFP / PDF Table Extractor)',
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    protocol: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    tier: 'medium',
    capabilities: ['vision', 'ocr'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.4, outputPer1MUsd: 1.2, visionPerImageUsd: 0.0012 },
  },
  {
    id: 'sarvam-m',
    label: 'Sarvam-M & Bulbul (Indic Translation, STT & Studio TTS)',
    providerId: 'sarvam',
    providerName: 'Sarvam AI',
    protocol: 'sarvam',
    baseUrl: 'https://api.sarvam.ai',
    tier: 'medium',
    capabilities: ['chat', 'reasoning', 'audio', 'tts', 'translation'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.35, outputPer1MUsd: 1.1, audioPerMinUsd: 0.009 },
  },
  {
    id: 'kosh-voice-modular-cascade',
    label: 'Kosh Voice Agent API · Composable Cascade (Flux/Saaras CSR → Slot-3 LLM → Aura-2/Bulbul TTS)',
    providerId: 'deepgram',
    providerName: 'Kosh Voice API',
    protocol: 'kosh-voice-cascade',
    baseUrl: 'https://api.deepgram.com/v1',
    tier: 'medium',
    capabilities: ['audio', 'tts', 'stt', 'chat'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.5, outputPer1MUsd: 2.0, audioPerMinUsd: 0.022 },
  },
  {
    id: 'deepgram-voice-agent-api',
    label: 'Deepgram Managed Voice Agent API (/v1/agent/converse · Flux + LLM + Aura-2)',
    providerId: 'deepgram',
    providerName: 'Deepgram',
    protocol: 'deepgram',
    baseUrl: 'https://api.deepgram.com/v1',
    tier: 'high',
    capabilities: ['audio', 'tts', 'stt', 'chat'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.8, outputPer1MUsd: 3.0, audioPerMinUsd: 0.045 },
  },
  {
    id: 'deepgram-flux-csr',
    label: 'Deepgram Flux Conversational Turn-Detection STT (/v2/listen)',
    providerId: 'deepgram',
    providerName: 'Deepgram',
    protocol: 'deepgram',
    baseUrl: 'https://api.deepgram.com/v2',
    tier: 'low',
    capabilities: ['audio', 'stt'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.2, outputPer1MUsd: 0.4, audioPerMinUsd: 0.0077 },
  },
  {
    id: 'deepgram-aura-2-tts',
    label: 'Deepgram Aura-2 Enterprise Streaming TTS (/v1/speak)',
    providerId: 'deepgram',
    providerName: 'Deepgram',
    protocol: 'deepgram',
    baseUrl: 'https://api.deepgram.com/v1',
    tier: 'low',
    capabilities: ['audio', 'tts'],
    enabled: true,
    pricing: { inputPer1MUsd: 0.3, outputPer1MUsd: 0.6, audioPerMinUsd: 0.015 },
  },
];

function canonicalizeProviderId(rawId: string): string {
  const low = (rawId || '').trim().toLowerCase();
  if (low === 'gemini' || low === 'google-gemini' || low === 'google_ai' || low === 'aistudio') {
    return 'google';
  }
  if (low.indexOf('openrouter') >= 0) return 'openrouter';
  if (low.indexOf('anthropic') >= 0 || low.indexOf('claude') >= 0) return 'anthropic';
  if (low.indexOf('sarvam') >= 0) return 'sarvam';
  if (low.indexOf('deepgram') >= 0) return 'deepgram';
  if (low.indexOf('openai') >= 0) return 'openai';
  if (low.indexOf('groq') >= 0) return 'groq';
  if (low.indexOf('deepseek') >= 0) return 'deepseek';
  return low || 'custom';
}

function inferModelPricing(model: Partial<RegistryModelItem>): ModelPricingRate {
  if (model.pricing) return model.pricing;
  const id = (model.id || '').toLowerCase();
  if (id.includes('live-duplex')) {
    return { inputPer1MUsd: 1.5, outputPer1MUsd: 6.0, audioPerMinUsd: 0.028, visionPerImageUsd: 0.002 };
  }
  if (id.includes('live')) {
    return { inputPer1MUsd: 0.75, outputPer1MUsd: 3.0, audioPerMinUsd: 0.014 };
  }
  if (id.includes('decision')) {
    return { inputPer1MUsd: 0.1, outputPer1MUsd: 0.4 };
  }
  if (id.includes('flash-lite') || id.includes('haiku') || id.includes('mini') || id.includes('small')) {
    return { inputPer1MUsd: 0.25, outputPer1MUsd: 1.0, visionPerImageUsd: 0.001, searchPerQueryUsd: 0.015 };
  }
  if (id.includes('flash')) {
    return { inputPer1MUsd: 0.35, outputPer1MUsd: 1.5, visionPerImageUsd: 0.0015, searchPerQueryUsd: 0.02 };
  }
  if (id.includes('ocr')) {
    return { inputPer1MUsd: 0.4, outputPer1MUsd: 1.2, visionPerImageUsd: 0.0012 };
  }
  if (id.includes('sarvam') || id.includes('bulbul') || id.includes('saaras')) {
    return { inputPer1MUsd: 0.35, outputPer1MUsd: 1.1, audioPerMinUsd: 0.009 };
  }
  if (id.includes('deepgram-voice-agent')) {
    return { inputPer1MUsd: 0.8, outputPer1MUsd: 3.0, audioPerMinUsd: 0.045 };
  }
  if (id.includes('flux')) {
    return { inputPer1MUsd: 0.2, outputPer1MUsd: 0.4, audioPerMinUsd: 0.0077 };
  }
  if (id.includes('aura')) {
    return { inputPer1MUsd: 0.3, outputPer1MUsd: 0.6, audioPerMinUsd: 0.015 };
  }
  if (id.includes('modular-cascade')) {
    return { inputPer1MUsd: 0.5, outputPer1MUsd: 2.0, audioPerMinUsd: 0.022 };
  }
  if (id.includes('opus')) {
    return { inputPer1MUsd: 15.0, outputPer1MUsd: 75.0, visionPerImageUsd: 0.01 };
  }
  if (id.includes('sonnet') || id.includes('claude')) {
    return { inputPer1MUsd: 3.0, outputPer1MUsd: 15.0, visionPerImageUsd: 0.0045 };
  }
  if (id.includes('pro') || id.includes('gpt-5') || id.includes('large') || id.includes('grok')) {
    return { inputPer1MUsd: 1.5, outputPer1MUsd: 10.0, visionPerImageUsd: 0.003, searchPerQueryUsd: 0.035 };
  }
  const tier = (model.tier || 'medium').toLowerCase();
  if (tier === 'low') return { inputPer1MUsd: 0.2, outputPer1MUsd: 0.8 };
  if (tier === 'high') return { inputPer1MUsd: 2.0, outputPer1MUsd: 10.0, visionPerImageUsd: 0.003 };
  return { inputPer1MUsd: 0.8, outputPer1MUsd: 3.2, visionPerImageUsd: 0.002 };
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBuffer(b64: string): ArrayBuffer {
  const clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(clean);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return buf;
}

async function deriveVaultKey(passphrase: string, saltBuf: ArrayBuffer): Promise<CryptoKey> {
  const rawBytes = new TextEncoder().encode(passphrase);
  const keyMaterialBuf = new ArrayBuffer(rawBytes.byteLength);
  new Uint8Array(keyMaterialBuf).set(rawBytes);
  const baseKey = await crypto.subtle.importKey('raw', keyMaterialBuf, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuf,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export class KoshVaultBridge implements VaultBridgeLike {
  private readonly catalogUrl: string;
  private unlocked = false;
  private vaultSource: 'locked' | 'ephemeral' | 'local_encrypted' | 'google_drive' = 'locked';
  private activeDriveVaultFileId: string | null = null;
  private activeVaultName = 'Vault Locked';
  private keys = new Map<string, string>();
  private walletCapUsd = 10.0;
  private spentUsd = 0;
  private walletCurrency: WalletCurrencyCode = 'INR';
  private fxInrPerUsd = 85.0;
  private fxEurPerUsd = 0.92;
  private walletHardStop = false;
  private ledger: LedgerRecord[] = [];
  private catalogModels: RegistryModelItem[] = [...FALLBACK_MODELS];
  private catalogVersion = '3.2.0-builtin';
  private catalogSyncedAt: string | null = null;
  private catalogPromise: Promise<RegistryModelItem[]> | null = null;
  private cachedDriveVaults: DiscoveredDriveVault[] = [];
  private selectedModelIds: Set<string>;
  private liveTranslationOverride = '';
  private activeVoiceDriver: VoiceRuntimeDriverId = 'kosh_native_duplex';
  private processMap: Record<ProcessSlotId, string> = {
    live_voice: 'gemini-live-1',
    decision_triage: 'gemini-3.5-flash-lite',
    deep_synthesis: 'gemini-2.5-pro',
    vision_ocr: 'gemini-2.5-pro',
    web_research: 'gemini-2.5-pro',
    speech_stt_tts: 'sarvam-m',
    tts_briefing: 'sarvam-m',
  };

  constructor(opts: { catalogUrl?: string; walletCapUsd?: number } = {}) {
    this.catalogUrl = opts.catalogUrl || DEFAULT_KOSH_CATALOG_URL;
    this.selectedModelIds = new Set(FALLBACK_MODELS.map((m) => m.id));
    this.restoreRoutingPreferences();
    this.restoreWalletState();
    if (opts.walletCapUsd && opts.walletCapUsd > 0 && this.spentUsd === 0 && this.ledger.length === 0) {
      this.walletCapUsd = opts.walletCapUsd;
    }
  }

  private restoreRoutingPreferences(): void {
    if (typeof window === 'undefined') return;
    try {
      const savedMap = window.localStorage.getItem(LOCAL_STAGE_ROUTING_KEY);
      if (savedMap) {
        const parsed = JSON.parse(savedMap) as Partial<Record<ProcessSlotId, string>>;
        this.processMap = { ...this.processMap, ...parsed };
      }
      const savedSelected = window.localStorage.getItem(LOCAL_SELECTED_MODELS_KEY);
      if (savedSelected) {
        const arr = JSON.parse(savedSelected) as string[];
        if (Array.isArray(arr) && arr.length > 0) {
          this.selectedModelIds = new Set(arr);
        }
      }
      const savedTrans = window.localStorage.getItem(LOCAL_TRANSLATION_OVERRIDE_KEY);
      if (savedTrans !== null) {
        this.liveTranslationOverride = savedTrans;
      }
      const savedDriver = window.localStorage.getItem(LOCAL_VOICE_DRIVER_KEY);
      if (
        savedDriver === 'kosh_native_duplex' ||
        savedDriver === 'kosh_modular_cascade' ||
        savedDriver === 'deepgram_voice_agent'
      ) {
        this.activeVoiceDriver = savedDriver;
      }
    } catch {
      // ignore storage errors
    }
  }

  private persistRoutingPreferences(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(LOCAL_STAGE_ROUTING_KEY, JSON.stringify(this.processMap));
      window.localStorage.setItem(
        LOCAL_SELECTED_MODELS_KEY,
        JSON.stringify(Array.from(this.selectedModelIds))
      );
      window.localStorage.setItem(LOCAL_TRANSLATION_OVERRIDE_KEY, this.liveTranslationOverride);
      window.localStorage.setItem(LOCAL_VOICE_DRIVER_KEY, this.activeVoiceDriver);
    } catch {
      // ignore
    }
  }

  private restoreWalletState(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(LOCAL_WALLET_STATE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<WalletSettingsState>;
      if (typeof parsed.capUsd === 'number' && parsed.capUsd > 0) this.walletCapUsd = parsed.capUsd;
      if (typeof parsed.spentUsd === 'number' && parsed.spentUsd >= 0) this.spentUsd = parsed.spentUsd;
      if (parsed.currency === 'INR' || parsed.currency === 'USD' || parsed.currency === 'EUR') {
        this.walletCurrency = parsed.currency;
      }
      if (typeof parsed.fxInrPerUsd === 'number' && parsed.fxInrPerUsd > 1) {
        this.fxInrPerUsd = parsed.fxInrPerUsd;
      }
      if (typeof parsed.fxEurPerUsd === 'number' && parsed.fxEurPerUsd > 0.1) {
        this.fxEurPerUsd = parsed.fxEurPerUsd;
      }
      if (typeof parsed.hardStopAtCap === 'boolean') this.walletHardStop = parsed.hardStopAtCap;
      if (Array.isArray(parsed.ledger)) this.ledger = parsed.ledger.slice(0, 120);
    } catch {
      // ignore
    }
  }

  private persistWalletState(): void {
    if (typeof window === 'undefined') return;
    try {
      const payload: WalletSettingsState = {
        capUsd: this.walletCapUsd,
        spentUsd: this.spentUsd,
        currency: this.walletCurrency,
        fxInrPerUsd: this.fxInrPerUsd,
        fxEurPerUsd: this.fxEurPerUsd,
        hardStopAtCap: this.walletHardStop,
        ledger: this.ledger.slice(0, 120),
      };
      window.localStorage.setItem(LOCAL_WALLET_STATE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  public setWalletCap(capUsd: number): void {
    if (capUsd > 0) {
      this.walletCapUsd = Number(capUsd.toFixed(2));
      this.persistWalletState();
    }
  }

  public setWalletSettings(patch: {
    capUsd?: number;
    currency?: WalletCurrencyCode;
    fxInrPerUsd?: number;
    fxEurPerUsd?: number;
    hardStopAtCap?: boolean;
  }): void {
    if (typeof patch.capUsd === 'number' && patch.capUsd > 0) {
      this.walletCapUsd = Number(patch.capUsd.toFixed(2));
    }
    if (patch.currency) this.walletCurrency = patch.currency;
    if (typeof patch.fxInrPerUsd === 'number' && patch.fxInrPerUsd > 1) {
      this.fxInrPerUsd = patch.fxInrPerUsd;
    }
    if (typeof patch.fxEurPerUsd === 'number' && patch.fxEurPerUsd > 0.1) {
      this.fxEurPerUsd = patch.fxEurPerUsd;
    }
    if (typeof patch.hardStopAtCap === 'boolean') {
      this.walletHardStop = patch.hardStopAtCap;
    }
    this.persistWalletState();
  }

  public resetWalletSpend(): void {
    this.spentUsd = 0;
    this.ledger = [];
    this.persistWalletState();
  }

  public formatUsdInWalletCurrency(usd: number, decimals = 2): string {
    if (this.walletCurrency === 'INR') {
      return `₹${(usd * this.fxInrPerUsd).toFixed(decimals)}`;
    }
    if (this.walletCurrency === 'EUR') {
      return `€${(usd * this.fxEurPerUsd).toFixed(decimals)}`;
    }
    return `$${usd.toFixed(decimals)}`;
  }

  public exportWalletCsv(): string {
    const header = 'timestamp,capability,provider,model,dealId,agentRole,inputTokens,outputTokens,durationMs,costUsd,note';
    const rows = this.ledger.map((r) =>
      [
        r.timestamp,
        r.capability,
        r.providerId,
        r.modelId,
        r.dealId || '',
        r.agentRole || '',
        r.inputTokens,
        r.outputTokens,
        r.durationMs,
        r.actualCostUsd.toFixed(6),
        `"${(r.note || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    return [header, ...rows].join('\n');
  }

  public getModelPricing(modelId: string): ModelPricingRate {
    const hit = this.catalogModels.find((m) => m.id === modelId);
    if (hit) return inferModelPricing(hit);
    return inferModelPricing({ id: modelId });
  }

  public setLiveTranslationOverride(modelId: string): void {
    this.liveTranslationOverride = modelId.trim();
    if (this.liveTranslationOverride) {
      this.selectedModelIds.add(this.liveTranslationOverride);
    }
    this.persistRoutingPreferences();
  }

  public getVoiceRuntimeDriver(): VoiceRuntimeDriverId {
    return this.activeVoiceDriver;
  }

  public setVoiceRuntimeDriver(driver: VoiceRuntimeDriverId): void {
    this.activeVoiceDriver = driver;
    if (driver === 'deepgram_voice_agent') {
      this.processMap.live_voice = 'deepgram-voice-agent-api';
      this.selectedModelIds.add('deepgram-voice-agent-api');
    } else if (driver === 'kosh_modular_cascade') {
      this.processMap.live_voice = 'kosh-voice-modular-cascade';
      this.selectedModelIds.add('kosh-voice-modular-cascade');
    } else if (
      this.processMap.live_voice === 'deepgram-voice-agent-api' ||
      this.processMap.live_voice === 'kosh-voice-modular-cascade'
    ) {
      this.processMap.live_voice = 'gemini-live-1';
    }
    this.persistRoutingPreferences();
  }

  public applyRoutingPreset(preset: RoutingPresetId): void {
    if (preset === 'economy') {
      this.processMap = {
        live_voice: 'gemini-live-1',
        decision_triage: 'gemini-decision-2',
        deep_synthesis: 'gemini-3.5-flash-lite',
        vision_ocr: 'mistralai/mistral-ocr-4.1',
        web_research: 'gemini-3.5-flash-lite',
        speech_stt_tts: 'sarvam-m',
        tts_briefing: 'sarvam-m',
      };
    } else if (preset === 'balanced') {
      this.processMap = {
        live_voice: 'gemini-live-1',
        decision_triage: 'gemini-3.5-flash-lite',
        deep_synthesis: 'gemini-2.5-pro',
        vision_ocr: 'gemini-2.5-pro',
        web_research: 'gemini-2.5-pro',
        speech_stt_tts: 'sarvam-m',
        tts_briefing: 'sarvam-m',
      };
    } else {
      this.processMap = {
        live_voice: 'gemini-live-duplex-1',
        decision_triage: 'gemini-3.5-flash-lite',
        deep_synthesis: 'anthropic/claude-sonnet-4.5',
        vision_ocr: 'openai/gpt-5.1',
        web_research: 'gemini-2.5-pro',
        speech_stt_tts: 'sarvam-m',
        tts_briefing: 'sarvam-m',
      };
    }
    Object.values(this.processMap).forEach((id) => this.selectedModelIds.add(id));
    this.persistRoutingPreferences();
  }

  public simulateSessionCost(input: SessionCostSimulationInput): SessionCostSimulationResult {
    const pVoice = this.getModelPricing(this.processMap.live_voice);
    const pTriage = this.getModelPricing(this.processMap.decision_triage);
    const pTrans = this.liveTranslationOverride
      ? this.getModelPricing(this.liveTranslationOverride)
      : pTriage;
    const pDeep = this.getModelPricing(this.processMap.deep_synthesis);
    const pVision = this.getModelPricing(this.processMap.vision_ocr);
    const pWeb = this.getModelPricing(this.processMap.web_research);
    const pSpeech = this.getModelPricing(this.processMap.speech_stt_tts);

    const voiceCost = input.voiceMinutes * (pVoice.audioPerMinUsd ?? 0.014);
    const triageCost =
      input.triageAndTranslateTurns *
      ((600 * pTriage.inputPer1MUsd + 160 * pTriage.outputPer1MUsd) / 1_000_000);
    const transCost =
      Math.round(input.triageAndTranslateTurns * 0.45) *
      ((260 * pTrans.inputPer1MUsd + 120 * pTrans.outputPer1MUsd) / 1_000_000);
    const deepCost =
      input.deepAgentTurns *
      ((4500 * pDeep.inputPer1MUsd + 1200 * pDeep.outputPer1MUsd) / 1_000_000);
    const visionCost =
      input.visionOcrPages *
      ((pVision.visionPerImageUsd ?? 0.0025) +
        (1800 * pVision.inputPer1MUsd + 600 * pVision.outputPer1MUsd) / 1_000_000);
    const researchCost =
      input.researchQueries *
      ((pWeb.searchPerQueryUsd ?? 0.03) +
        (3200 * pWeb.inputPer1MUsd + 1100 * pWeb.outputPer1MUsd) / 1_000_000);
    const speechCost = input.ttsNarrations * 0.4 * (pSpeech.audioPerMinUsd ?? 0.01);

    const bySlot: SessionCostSimulationResult['bySlot'] = [
      {
        slotId: 'live_voice',
        label: '1. Live Duplex Audio',
        modelId: this.processMap.live_voice,
        costUsd: Number(voiceCost.toFixed(5)),
      },
      {
        slotId: 'decision_triage',
        label: '2. Fast Triage & Decisions',
        modelId: this.processMap.decision_triage,
        costUsd: Number(triageCost.toFixed(5)),
      },
      {
        slotId: 'live_translation',
        label: '2b. Live Room Translation',
        modelId: this.liveTranslationOverride || `${this.processMap.decision_triage} (Slot 2)`,
        costUsd: Number(transCost.toFixed(5)),
      },
      {
        slotId: 'deep_synthesis',
        label: '3. Deep Agents & Dossier',
        modelId: this.processMap.deep_synthesis,
        costUsd: Number(deepCost.toFixed(5)),
      },
      {
        slotId: 'vision_ocr',
        label: '4. Vision & RFP OCR',
        modelId: this.processMap.vision_ocr,
        costUsd: Number(visionCost.toFixed(5)),
      },
      {
        slotId: 'web_research',
        label: '5. Grounded Research (Role 12)',
        modelId: this.processMap.web_research,
        costUsd: Number(researchCost.toFixed(5)),
      },
      {
        slotId: 'speech_stt_tts',
        label: '6. Speech Transcribe & TTS',
        modelId: this.processMap.speech_stt_tts,
        costUsd: Number(speechCost.toFixed(5)),
      },
    ];

    const totalUsd = Number(bySlot.reduce((acc, s) => acc + s.costUsd, 0).toFixed(5));
    return { totalUsd, bySlot };
  }

  public async fetchKoshCatalog(forceRefresh = false): Promise<RegistryModelItem[]> {
    if (this.catalogSyncedAt && !forceRefresh) {
      return this.catalogModels;
    }
    if (this.catalogPromise && !forceRefresh) {
      return this.catalogPromise;
    }

    this.catalogPromise = (async () => {
      try {
        const resp = await fetch(`${this.catalogUrl}?t=${Date.now()}`, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const raw = (await resp.json()) as {
          schemaVersion?: string;
          version?: string;
          providers?: Array<{
            id: string;
            name: string;
            baseUrl?: string;
            protocol?: string;
            families?: Array<{
              capabilities?: string[];
              models?: Array<{
                id: string;
                name?: string;
                tier?: string;
                active?: boolean;
                capabilities?: string[];
                pricing?: { prompt?: number; completion?: number; inputPer1M?: number; outputPer1M?: number };
              }>;
            }>;
            models?: Array<{
              id: string;
              name?: string;
              tier?: string;
              active?: boolean;
              capabilities?: string[];
              pricing?: { prompt?: number; completion?: number; inputPer1M?: number; outputPer1M?: number };
            }>;
          }>;
          labs?: Array<{
            id: string;
            name: string;
            baseUrl?: string;
            protocol?: string;
            models?: Array<{
              id: string;
              label?: string;
              tier?: string;
              enabled?: boolean;
              capabilities?: string[];
            }>;
          }>;
        };

        const normalized: RegistryModelItem[] = [];
        const seen = new Set<string>();

        for (let i = 0; i < FALLBACK_MODELS.length; i++) {
          const fb = FALLBACK_MODELS[i];
          normalized.push(fb);
          seen.add(fb.id);
        }

        const extractPricing = (mod: {
          id: string;
          tier?: string;
          pricing?: { prompt?: number; completion?: number; inputPer1M?: number; outputPer1M?: number };
        }): ModelPricingRate => {
          if (mod.pricing && (mod.pricing.inputPer1M || mod.pricing.prompt)) {
            const inRate = mod.pricing.inputPer1M ?? (mod.pricing.prompt ?? 0) * 1_000_000;
            const outRate = mod.pricing.outputPer1M ?? (mod.pricing.completion ?? 0) * 1_000_000;
            if (inRate > 0 || outRate > 0) {
              return { inputPer1MUsd: Number(inRate.toFixed(3)), outputPer1MUsd: Number(outRate.toFixed(3)) };
            }
          }
          return inferModelPricing({ id: mod.id, tier: mod.tier });
        };

        if (Array.isArray(raw.providers)) {
          for (let i = 0; i < raw.providers.length; i++) {
            const p = raw.providers[i];
            const normProv = canonicalizeProviderId(p.id);
            const baseUrl = p.baseUrl || this.defaultBaseUrl(normProv);
            const protocol = p.protocol || this.defaultProtocol(normProv);
            if (Array.isArray(p.families)) {
              for (let f = 0; f < p.families.length; f++) {
                const fam = p.families[f];
                const famModels = fam.models || [];
                for (let m = 0; m < famModels.length; m++) {
                  const mod = famModels[m];
                  if (!mod?.id || seen.has(mod.id)) continue;
                  seen.add(mod.id);
                  normalized.push({
                    id: mod.id,
                    label: mod.name || mod.id,
                    providerId: normProv,
                    providerName: p.name,
                    protocol,
                    baseUrl,
                    tier: mod.tier || 'standard',
                    capabilities: mod.capabilities || fam.capabilities || ['chat'],
                    enabled: mod.active !== false,
                    pricing: extractPricing(mod),
                  });
                }
              }
            }
            if (Array.isArray(p.models)) {
              for (let m = 0; m < p.models.length; m++) {
                const mod = p.models[m];
                if (!mod?.id || seen.has(mod.id)) continue;
                seen.add(mod.id);
                normalized.push({
                  id: mod.id,
                  label: mod.name || mod.id,
                  providerId: normProv,
                  providerName: p.name,
                  protocol,
                  baseUrl,
                  tier: mod.tier || 'standard',
                  capabilities: mod.capabilities || ['chat'],
                  enabled: mod.active !== false,
                  pricing: extractPricing(mod),
                });
              }
            }
          }
        } else if (Array.isArray(raw.labs)) {
          for (let i = 0; i < raw.labs.length; i++) {
            const lab = raw.labs[i];
            const normProv = canonicalizeProviderId(lab.id);
            const models = lab.models || [];
            for (let m = 0; m < models.length; m++) {
              const mod = models[m];
              if (!mod?.id || seen.has(mod.id)) continue;
              seen.add(mod.id);
              normalized.push({
                id: mod.id,
                label: mod.label || mod.id,
                providerId: normProv,
                providerName: lab.name,
                protocol: lab.protocol || this.defaultProtocol(normProv),
                baseUrl: lab.baseUrl || this.defaultBaseUrl(normProv),
                tier: mod.tier || 'standard',
                capabilities: mod.capabilities || ['chat'],
                enabled: mod.enabled !== false,
                pricing: inferModelPricing({ id: mod.id, tier: mod.tier }),
              });
            }
          }
        }

        this.catalogModels = normalized;
        this.catalogVersion = raw.schemaVersion || raw.version || '3.2.0-live';
        this.catalogSyncedAt = new Date().toISOString();
      } catch {
        this.catalogSyncedAt = new Date().toISOString();
      } finally {
        this.catalogPromise = null;
      }
      return this.catalogModels;
    })();

    return this.catalogPromise;
  }

  private defaultBaseUrl(providerId: string): string {
    const low = canonicalizeProviderId(providerId);
    if (low === 'google') return 'https://generativelanguage.googleapis.com/v1beta';
    if (low === 'openrouter') return 'https://openrouter.ai/api/v1';
    if (low === 'anthropic') return 'https://api.anthropic.com/v1';
    if (low === 'sarvam') return 'https://api.sarvam.ai';
    if (low === 'deepgram') return 'https://api.deepgram.com/v1';
    if (low === 'groq') return 'https://api.groq.com/openai/v1';
    return 'https://api.openai.com/v1';
  }

  private defaultProtocol(providerId: string): string {
    const low = canonicalizeProviderId(providerId);
    if (low === 'google') return 'google-gemini';
    if (low === 'anthropic') return 'anthropic';
    if (low === 'sarvam') return 'sarvam';
    if (low === 'deepgram') return 'deepgram';
    return 'openai-compatible';
  }

  public unlock(
    opts: {
      googleApiKey?: string;
      openRouterApiKey?: string;
      providerKeys?: Record<string, string>;
      walletCapUsd?: number;
    } = {}
  ): void {
    if (opts.walletCapUsd !== undefined && opts.walletCapUsd > 0) {
      this.walletCapUsd = opts.walletCapUsd;
    }
    if (opts.googleApiKey !== undefined) {
      this.setProviderKey('google', opts.googleApiKey);
    }
    if (opts.openRouterApiKey !== undefined) {
      this.setProviderKey('openrouter', opts.openRouterApiKey);
    }
    if (opts.providerKeys) {
      const entries = Object.entries(opts.providerKeys);
      for (let i = 0; i < entries.length; i++) {
        this.setProviderKey(entries[i][0], entries[i][1]);
      }
    }
    if (this.keys.size > 0) {
      this.unlocked = true;
      if (this.vaultSource === 'locked') {
        this.vaultSource = 'ephemeral';
        this.activeVaultName = 'Session Key Vault';
      }
    }
  }

  public setProviderKey(providerId: string, apiKey: string): void {
    const norm = canonicalizeProviderId(providerId);
    const cleaned = (apiKey || '').trim();
    if (cleaned) {
      this.keys.set(norm, cleaned);
      this.unlocked = true;
      if (this.vaultSource === 'locked') {
        this.vaultSource = 'ephemeral';
        this.activeVaultName = 'Session Key Vault';
      }
    } else {
      this.keys.delete(norm);
      if (this.keys.size === 0 && this.vaultSource === 'ephemeral') {
        this.unlocked = false;
        this.vaultSource = 'locked';
        this.activeVaultName = 'Vault Locked';
      }
    }
  }

  public isModelRunnable(model: RegistryModelItem): boolean {
    if (!this.unlocked || this.keys.size === 0) return false;
    if (model.protocol === 'kosh-voice-cascade') {
      return (
        Boolean(this.getProviderKey('deepgram')) ||
        Boolean(this.getProviderKey('sarvam')) ||
        Boolean(this.getProviderKey('google')) ||
        Boolean(this.getProviderKey('openrouter'))
      );
    }
    const direct = this.getProviderKey(model.providerId);
    if (direct) return true;
    if (
      this.getProviderKey('openrouter') &&
      model.protocol !== 'sarvam' &&
      model.protocol !== 'deepgram'
    ) {
      return true;
    }
    return false;
  }

  public hasLocalEncryptedVault(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return Boolean(window.localStorage.getItem(LOCAL_ENCRYPTED_VAULT_KEY));
    } catch {
      return false;
    }
  }

  public async saveEncryptedVaultEnvelope(
    passphrase: string,
    ownerEmail = 'architect@workspace'
  ): Promise<{ format: 'yantra-vault'; version: '2.0'; salt: string; iv: string; ciphertext: string; createdAt: string }> {
    const cleanPass = passphrase.trim();
    if (cleanPass.length < 4) {
      throw new Error('Vault passphrase must be at least 4 characters.');
    }
    const labKeys: Record<string, { labId: string; apiKey: string; updatedAt: string }> = {};
    const now = new Date().toISOString();
    this.keys.forEach((apiKey, labId) => {
      labKeys[labId] = { labId, apiKey, updatedAt: now };
    });

    const payload = {
      version: '2.0',
      ownerEmail,
      updatedAt: now,
      labKeys,
    };

    const salt = new Uint8Array(new ArrayBuffer(16));
    crypto.getRandomValues(salt);
    const iv = new Uint8Array(new ArrayBuffer(12));
    crypto.getRandomValues(iv);
    const key = await deriveVaultKey(cleanPass, salt.buffer);

    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const plainBuf = new ArrayBuffer(encoded.byteLength);
    new Uint8Array(plainBuf).set(encoded);

    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv.buffer }, key, plainBuf);
    const envelope = {
      format: 'yantra-vault' as const,
      version: '2.0' as const,
      salt: bytesToB64(salt),
      iv: bytesToB64(iv),
      ciphertext: bytesToB64(new Uint8Array(ciphertext)),
      createdAt: now,
    };

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCAL_ENCRYPTED_VAULT_KEY, JSON.stringify(envelope));
        this.unlocked = true;
        this.vaultSource = 'local_encrypted';
        this.activeVaultName = 'Local Encrypted Vault';
      } catch {
        // ignore storage quota errors
      }
    }
    return envelope;
  }

  public async unlockFromEncryptedEnvelope(
    envelopeJsonOrObj: string | EncryptedVaultEnvelope,
    passphrase: string,
    sourceLabel = 'Cloud Key Vault'
  ): Promise<string[]> {
    const rawEnv =
      typeof envelopeJsonOrObj === 'string'
        ? (JSON.parse(envelopeJsonOrObj) as EncryptedVaultEnvelope)
        : envelopeJsonOrObj;

    const saltStr = rawEnv.salt || rawEnv.envelope?.salt || '';
    const ivStr = rawEnv.iv || rawEnv.envelope?.iv || '';
    const ctStr = rawEnv.ciphertext || rawEnv.envelope?.ciphertext || '';
    if (!saltStr || !ivStr || !ctStr) {
      throw new Error('Selected file is not a valid .yantra-vault encrypted envelope.');
    }

    const key = await deriveVaultKey(passphrase.trim(), b64ToBuffer(saltStr));
    let decryptedBuf: ArrayBuffer;
    try {
      decryptedBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: b64ToBuffer(ivStr) },
        key,
        b64ToBuffer(ctStr)
      );
    } catch {
      throw new Error('Incorrect Key Vault passphrase.');
    }

    const decoded = JSON.parse(new TextDecoder().decode(decryptedBuf)) as RawDecryptedVaultPayload;
    this.keys.clear();
    const loadedSet = new Set<string>();

    const ingestRecord = (rawProvider: string, entry: unknown) => {
      if (!entry) return;
      let secret = '';
      if (typeof entry === 'string') {
        secret = entry.trim();
      } else if (typeof entry === 'object') {
        const obj = entry as { apiKey?: string; key?: string; token?: string };
        secret = (obj.apiKey || obj.key || obj.token || '').trim();
      }
      if (secret) {
        const norm = canonicalizeProviderId(rawProvider);
        this.keys.set(norm, secret);
        loadedSet.add(norm);
      }
    };

    if (decoded.labKeys && typeof decoded.labKeys === 'object') {
      const entries = Object.entries(decoded.labKeys);
      for (let i = 0; i < entries.length; i++) {
        ingestRecord(entries[i][0], entries[i][1]);
      }
    }
    if (decoded.keys && typeof decoded.keys === 'object') {
      const entries = Object.entries(decoded.keys);
      for (let i = 0; i < entries.length; i++) {
        ingestRecord(entries[i][0], entries[i][1]);
      }
    }
    if (decoded.standaloneModelKeys && typeof decoded.standaloneModelKeys === 'object') {
      const entries = Object.entries(decoded.standaloneModelKeys);
      for (let i = 0; i < entries.length; i++) {
        const [modelId, spec] = entries[i];
        if (spec?.apiKey) {
          const guessed =
            spec.protocol === 'google-gemini' || modelId.indexOf('gemini') >= 0
              ? 'google'
              : modelId.indexOf('/') >= 0
                ? 'openrouter'
                : modelId;
          ingestRecord(guessed, spec.apiKey);
        }
      }
    }

    this.keys.forEach((val, keyId) => {
      if (keyId === 'custom') {
        if (val.indexOf('AIza') === 0 && !this.keys.has('google')) {
          this.keys.set('google', val);
          loadedSet.add('google');
        } else if (val.indexOf('sk-or-') === 0 && !this.keys.has('openrouter')) {
          this.keys.set('openrouter', val);
          loadedSet.add('openrouter');
        }
      }
    });

    this.unlocked = true;
    this.activeVaultName = sourceLabel;
    return Array.from(loadedSet);
  }

  public async unlockLocalEncryptedVault(passphrase: string): Promise<string[]> {
    if (typeof window === 'undefined') throw new Error('Browser storage unavailable.');
    const raw = window.localStorage.getItem(LOCAL_ENCRYPTED_VAULT_KEY);
    if (!raw) throw new Error('No local encrypted vault saved on this device yet.');
    const labs = await this.unlockFromEncryptedEnvelope(raw, passphrase, 'Local Encrypted Vault');
    this.vaultSource = 'local_encrypted';
    return labs;
  }

  public getCachedDriveVaults(): DiscoveredDriveVault[] {
    return [...this.cachedDriveVaults];
  }

  public async discoverDriveVaults(accessToken: string): Promise<DiscoveredDriveVault[]> {
    if (!accessToken || accessToken === 'sandbox-local-token') return [];

    let designatedFolderId = '';
    try {
      const fq = encodeURIComponent(
        "mimeType = 'application/vnd.google-apps.folder' and name = 'YantraVault' and trashed = false"
      );
      const fResp = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${fq}&fields=files(id,name)`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (fResp.ok) {
        const fBody = (await fResp.json()) as { files?: Array<{ id: string }> };
        designatedFolderId = fBody.files?.[0]?.id || '';
      }
    } catch {
      // continue to global scan
    }

    const q = encodeURIComponent("name contains '.yantra-vault' and trashed = false");
    const resp = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,parents)&orderBy=modifiedTime desc`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!resp.ok) {
      throw new Error(`Google Drive vault scan failed (${resp.status}).`);
    }
    const body = (await resp.json()) as {
      files?: Array<{ id: string; name: string; modifiedTime?: string; parents?: string[] }>;
    };
    const rawFiles = body.files || [];
    const sorted: DiscoveredDriveVault[] = rawFiles
      .map((f) => ({
        id: f.id,
        name: f.name,
        modifiedTime: f.modifiedTime,
        inDesignatedFolder: Boolean(
          designatedFolderId && Array.isArray(f.parents) && f.parents.indexOf(designatedFolderId) >= 0
        ),
      }))
      .sort((a, b) => Number(Boolean(b.inDesignatedFolder)) - Number(Boolean(a.inDesignatedFolder)));

    this.cachedDriveVaults = sorted;
    return sorted;
  }

  public async unlockDriveVaultFile(
    accessToken: string,
    fileId: string,
    fileName: string,
    passphrase: string
  ): Promise<string[]> {
    const resp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!resp.ok) {
      throw new Error(`Unable to download vault file from Google Drive (${resp.status}).`);
    }
    const text = await resp.text();
    const labs = await this.unlockFromEncryptedEnvelope(text, passphrase, fileName);
    this.vaultSource = 'google_drive';
    this.activeDriveVaultFileId = fileId;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCAL_ENCRYPTED_VAULT_KEY, text);
      } catch {
        // ignore storage quota limits
      }
    }
    return labs;
  }

  public async syncEncryptedVaultToDrive(
    accessToken: string,
    passphrase: string,
    ownerEmail: string,
    fileName = 'primary.yantra-vault'
  ): Promise<string> {
    const envelope = await this.saveEncryptedVaultEnvelope(passphrase, ownerEmail);
    const folderQ = encodeURIComponent(
      "mimeType = 'application/vnd.google-apps.folder' and name = 'YantraVault' and trashed = false"
    );
    const folderSearch = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${folderQ}&fields=files(id)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    let folderId = '';
    if (folderSearch.ok) {
      const fJson = (await folderSearch.json()) as { files?: Array<{ id: string }> };
      folderId = fJson.files?.[0]?.id || '';
    }
    if (!folderId) {
      const createFolder = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'YantraVault',
          mimeType: 'application/vnd.google-apps.folder',
        }),
      });
      if (createFolder.ok) {
        const created = (await createFolder.json()) as { id: string };
        folderId = created.id;
      }
    }

    const existingId = this.activeDriveVaultFileId;
    const form = new FormData();
    form.append(
      'metadata',
      new Blob(
        [
          JSON.stringify(
            existingId
              ? { name: fileName }
              : folderId
                ? { name: fileName, parents: [folderId] }
                : { name: fileName }
          ),
        ],
        { type: 'application/json' }
      )
    );
    form.append(
      'file',
      new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' })
    );

    const url = existingId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=multipart`
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

    const saveResp = await fetch(url, {
      method: existingId ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    if (!saveResp.ok) {
      throw new Error(`Drive vault sync failed (${saveResp.status}).`);
    }
    const saved = (await saveResp.json()) as { id: string };
    this.activeDriveVaultFileId = saved.id;
    this.unlocked = true;
    this.vaultSource = 'google_drive';
    this.activeVaultName = fileName;
    return saved.id;
  }

  public lockAndWipe(): void {
    this.unlocked = false;
    this.vaultSource = 'locked';
    this.activeVaultName = 'Vault Locked';
    this.keys.clear();
  }

  public isVaultUnlocked(): boolean {
    return this.unlocked;
  }

  public getProviderKey(providerId: string): string {
    if (!this.unlocked) return '';
    return this.keys.get(canonicalizeProviderId(providerId)) || '';
  }

  public getConfiguredProviders(): string[] {
    return Array.from(this.keys.keys());
  }

  public toggleModelSelected(modelId: string, selected: boolean): void {
    if (selected) {
      this.selectedModelIds.add(modelId);
    } else if (this.selectedModelIds.size > 1) {
      this.selectedModelIds.delete(modelId);
    }
    this.persistRoutingPreferences();
  }

  public setProcessModel(slot: ProcessSlotId, modelId: string): void {
    this.processMap[slot] = modelId;
    if (slot === 'live_voice') {
      if (modelId === 'deepgram-voice-agent-api') {
        this.activeVoiceDriver = 'deepgram_voice_agent';
      } else if (modelId === 'kosh-voice-modular-cascade') {
        this.activeVoiceDriver = 'kosh_modular_cascade';
      } else {
        this.activeVoiceDriver = 'kosh_native_duplex';
      }
    }
    if (slot === 'speech_stt_tts') {
      this.processMap.tts_briefing = modelId;
    } else if (slot === 'tts_briefing') {
      this.processMap.speech_stt_tts = modelId;
    }
    this.selectedModelIds.add(modelId);
    this.persistRoutingPreferences();
  }

  public getProviderWallet(_labId: string): { exhausted?: boolean; remainingUsd?: number } {
    const remaining = Math.max(0, Number((this.walletCapUsd - this.spentUsd).toFixed(6)));
    return {
      exhausted: this.walletHardStop && this.spentUsd >= this.walletCapUsd,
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
    dealId?: string;
    agentRole?: string;
    note?: string;
  }): LedgerRecord {
    const cost = Math.max(0, Number(input.actualCostUsd) || 0);
    this.spentUsd = Number((this.spentUsd + cost).toFixed(6));
    const entry: LedgerRecord = {
      id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      capability: input.capability,
      providerId: input.providerId,
      modelId: input.modelId,
      actualCostUsd: cost,
      inputTokens: input.inputTokens ?? 0,
      outputTokens: input.outputTokens ?? 0,
      durationMs: input.durationMs ?? 0,
      dealId: input.dealId,
      agentRole: input.agentRole,
      note: input.note,
    };
    this.ledger.unshift(entry);
    if (this.ledger.length > 120) this.ledger.length = 120;
    this.persistWalletState();
    return entry;
  }

  public async runDeepSynthesis(params: {
    systemPrompt: string;
    userPrompt: string;
    appId?: string;
    dealId?: string;
    agentRole?: string;
  }): Promise<string | null> {
    if (!this.unlocked || this.keys.size === 0) return null;
    if (this.walletHardStop && this.spentUsd >= this.walletCapUsd) return null;

    const requestedId = this.processMap.deep_synthesis;
    const resolvedId =
      requestedId === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : requestedId;
    const modelSpec =
      this.catalogModels.find((m) => m.id === resolvedId) ||
      FALLBACK_MODELS.find((m) => m.id === 'gemini-2.5-pro')!;
    const directKey = this.getProviderKey(modelSpec.providerId);
    const orKey = this.getProviderKey('openrouter');
    const key = directKey || orKey;
    if (!key) return null;

    const useOpenRouter = !directKey && Boolean(orKey);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rate = this.getModelPricing(modelSpec.id);

    try {
      if (!useOpenRouter && modelSpec.protocol === 'google-gemini') {
        const candidateModels = [modelSpec.id, 'gemini-2.5-pro', 'gemini-3.5-flash-lite'];
        for (let c = 0; c < candidateModels.length; c++) {
          const cid = candidateModels[c];
          const url = `${modelSpec.baseUrl}/models/${encodeURIComponent(cid)}:generateContent?key=${encodeURIComponent(key)}`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: params.systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
              generationConfig: { temperature: 0.35, maxOutputTokens: 480 },
            }),
          });
          if (!resp.ok) continue;
          const data = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (!text) continue;
          const dt = Math.round(
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
          );
          const inTok = Math.ceil((params.systemPrompt.length + params.userPrompt.length) / 4);
          const outTok = Math.ceil(text.length / 4);
          const cidRate = this.getModelPricing(cid);
          this.recordWalletLedgerEntry({
            appId: params.appId || 'anchor',
            capability: 'deep_synthesis',
            providerId: 'google',
            modelId: cid,
            actualCostUsd: Number(
              ((inTok * cidRate.inputPer1MUsd + outTok * cidRate.outputPer1MUsd) / 1_000_000).toFixed(6)
            ),
            inputTokens: inTok,
            outputTokens: outTok,
            durationMs: dt,
            dealId: params.dealId,
            agentRole: params.agentRole,
            note: 'Live Kosh synthesis',
          });
          return text;
        }
        return null;
      }

      const baseUrl = useOpenRouter ? 'https://openrouter.ai/api/v1' : modelSpec.baseUrl;
      const targetModel =
        useOpenRouter && modelSpec.id.indexOf('/') < 0
          ? `${modelSpec.providerId}/${modelSpec.id}`
          : modelSpec.id;
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: targetModel,
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
          temperature: 0.35,
          max_tokens: 480,
        }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() || '';
      if (!text) return null;
      const dt = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
      );
      const inTok = Math.ceil((params.systemPrompt.length + params.userPrompt.length) / 4);
      const outTok = Math.ceil(text.length / 4);
      this.recordWalletLedgerEntry({
        appId: params.appId || 'anchor',
        capability: 'deep_synthesis',
        providerId: useOpenRouter ? 'openrouter' : modelSpec.providerId,
        modelId: targetModel,
        actualCostUsd: Number(
          ((inTok * rate.inputPer1MUsd + outTok * rate.outputPer1MUsd) / 1_000_000).toFixed(6)
        ),
        inputTokens: inTok,
        outputTokens: outTok,
        durationMs: dt,
        dealId: params.dealId,
        agentRole: params.agentRole,
        note: 'Live Kosh synthesis',
      });
      return text;
    } catch {
      return null;
    }
  }

  public async normalizeTranscriptTurnToEnglish(
    rawText: string,
    speaker: 'user' | 'agent'
  ): Promise<{
    englishText: string;
    detectedLanguage: string | null;
    wasTranslated: boolean;
  }> {
    const clean = (rawText || '').trim();
    if (!clean) {
      return { englishText: '', detectedLanguage: null, wasTranslated: false };
    }

    const hasDevanagari = /[\u0900-\u097F]/.test(clean);
    const hasBengaliAssamese = /[\u0980-\u09FF]/.test(clean);
    const hasGurmukhi = /[\u0A00-\u0A7F]/.test(clean);
    const hasTamil = /[\u0B80-\u0BFF]/.test(clean);
    const hasTeluguKannadaMalayalam = /[\u0C00-\u0D7F]/.test(clean);
    const hasCjkOrJapanese = /[\u3040-\u30FF\u4E00-\u9FFF]/.test(clean);
    const hasEuroAccents = /[àâçéèêëîïôûùüÿñáíóúäöß]/i.test(clean);
    const hasCommonNonEnglishWords =
      /\b(bonjour|merci|nous|avec|pour|guten|danke|bitte|hola|gracias|namaste|dekhiye|kya|aur|hum|bilkul|chaliye)\b/i.test(
        clean
      );

    const needsTranslation =
      hasDevanagari ||
      hasBengaliAssamese ||
      hasGurmukhi ||
      hasTamil ||
      hasTeluguKannadaMalayalam ||
      hasCjkOrJapanese ||
      hasEuroAccents ||
      hasCommonNonEnglishWords;

    if (!needsTranslation) {
      return { englishText: clean, detectedLanguage: null, wasTranslated: false };
    }

    const scriptGuess = hasDevanagari
      ? 'Hindi / Marathi'
      : hasBengaliAssamese
        ? 'Bengali / Assamese'
        : hasGurmukhi
          ? 'Punjabi'
          : hasTamil
            ? 'Tamil'
            : hasTeluguKannadaMalayalam
              ? 'South Indian Language'
              : hasCjkOrJapanese
                ? 'Mandarin / Japanese'
                : hasEuroAccents
                  ? 'European Language'
                  : 'Multilingual / Hinglish';

    if (!this.unlocked || this.keys.size === 0) {
      return {
        englishText: clean,
        detectedLanguage: scriptGuess,
        wasTranslated: false,
      };
    }

    const googleKey = this.getProviderKey('google');
    const orKey = this.getProviderKey('openrouter');
    const sysPrompt =
      'You are a real-time executive meeting transcript normalizer. Identify the spoken language and translate/normalize the utterance into clear, natural English preserving all technical AI/datacenter numbers (GPUs, kW, PUE, cities). If already 100% standard English, reply ONLY with SAME. Otherwise reply strictly in the format: LANG: <Language Name> | EN: <Clean English translation>';

    const preferredTransModel = this.liveTranslationOverride || this.processMap.decision_triage;

    try {
      let out = '';
      if (googleKey) {
        const modelsToTry = [preferredTransModel, 'gemini-3.5-flash-lite', 'gemini-2.5-pro'].filter(
          (m) => m && !m.includes('/') && !m.includes('sarvam') && !m.includes('decision')
        );
        for (let i = 0; i < modelsToTry.length; i++) {
          const mid = modelsToTry[i];
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mid)}:generateContent?key=${encodeURIComponent(googleKey)}`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysPrompt }] },
              contents: [{ role: 'user', parts: [{ text: `Speaker (${speaker}): ${clean}` }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 240 },
            }),
          });
          if (!resp.ok) continue;
          const data = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          out = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (out) {
            const rate = this.getModelPricing(mid);
            const inTok = Math.ceil((sysPrompt.length + clean.length) / 4);
            const outTok = Math.ceil(out.length / 4);
            this.recordWalletLedgerEntry({
              appId: 'anchor',
              capability: 'live_translation',
              providerId: 'google',
              modelId: mid,
              actualCostUsd: Number(
                ((inTok * rate.inputPer1MUsd + outTok * rate.outputPer1MUsd) / 1_000_000).toFixed(6)
              ),
              inputTokens: inTok,
              outputTokens: outTok,
              note: `Live translation (${scriptGuess})`,
            });
            break;
          }
        }
      } else if (orKey) {
        const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${orKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: preferredTransModel.includes('/') ? preferredTransModel : 'google/gemini-2.5-flash',
            messages: [
              { role: 'system', content: sysPrompt },
              { role: 'user', content: `Speaker (${speaker}): ${clean}` },
            ],
            temperature: 0.1,
            max_tokens: 240,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          out = data.choices?.[0]?.message?.content?.trim() || '';
        }
      }

      if (!out || out === 'SAME') {
        return { englishText: clean, detectedLanguage: null, wasTranslated: false };
      }

      const match = out.match(/LANG:\s*([^|\n]+)\|\s*EN:\s*([\s\S]+)/i);
      if (match) {
        return {
          englishText: match[2].trim(),
          detectedLanguage: match[1].trim(),
          wasTranslated: true,
        };
      }
      return {
        englishText: out,
        detectedLanguage: scriptGuess,
        wasTranslated: true,
      };
    } catch {
      return {
        englishText: clean,
        detectedLanguage: scriptGuess,
        wasTranslated: false,
      };
    }
  }

  public getSnapshot(): {
    unlocked: boolean;
    isKeyed: boolean;
    vaultSource: string;
    activeVaultName: string;
    configuredProviders: string[];
    hasGoogleKey: boolean;
    hasDeepgramKey: boolean;
    hasSarvamKey: boolean;
    activeVoiceDriver: VoiceRuntimeDriverId;
    hasLocalEncryptedVault: boolean;
    walletCapUsd: number;
    spentUsd: number;
    walletCurrency: WalletCurrencyCode;
    fxInrPerUsd: number;
    fxEurPerUsd: number;
    walletHardStop: boolean;
    liveTranslationOverride: string;
    catalogVersion: string;
    catalogSyncedAt: string | null;
    catalogModels: RegistryModelItem[];
    selectedModelIds: string[];
    processMap: Record<ProcessSlotId, string>;
    ledger: LedgerRecord[];
  } {
    const providers = this.getConfiguredProviders();
    return {
      unlocked: this.unlocked,
      isKeyed: this.unlocked && providers.length > 0,
      vaultSource: this.vaultSource,
      activeVaultName: this.activeVaultName,
      configuredProviders: providers,
      hasGoogleKey: this.keys.has('google'),
      hasDeepgramKey: this.keys.has('deepgram'),
      hasSarvamKey: this.keys.has('sarvam'),
      activeVoiceDriver: this.activeVoiceDriver,
      hasLocalEncryptedVault: this.hasLocalEncryptedVault(),
      walletCapUsd: this.walletCapUsd,
      spentUsd: this.spentUsd,
      walletCurrency: this.walletCurrency,
      fxInrPerUsd: this.fxInrPerUsd,
      fxEurPerUsd: this.fxEurPerUsd,
      walletHardStop: this.walletHardStop,
      liveTranslationOverride: this.liveTranslationOverride,
      catalogVersion: this.catalogVersion,
      catalogSyncedAt: this.catalogSyncedAt,
      catalogModels: [...this.catalogModels],
      selectedModelIds: Array.from(this.selectedModelIds),
      processMap: { ...this.processMap },
      ledger: [...this.ledger],
    };
  }
}

export { KoshVaultBridge as RuntimeModelVault };

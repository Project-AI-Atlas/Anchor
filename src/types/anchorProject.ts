export type CustomerArchetype =
  | 'commercial_ai_factory'
  | 'public_psu_ministry'
  | 'private_enterprise';

export type PillarId =
  | 'brief'
  | 'compute'
  | 'network'
  | 'mdc'
  | 'storage'
  | 'optimization'
  | 'commercials';

export type PillarStatus = 'pending' | 'active' | 'locked' | 'ripple';

export type SourcingTier =
  | 'catalog_verified'
  | 'advisory_selection'
  | 'beyond_catalog_custom';

export type BrandSkin = 'corporate' | 'client_white_label';

export interface AnchorAppConfig {
  appName: string;
  auth: {
    googleClientId: string;
    scopes: string[];
  };
  drive: {
    catalogFileId: string;
    playbooksFolderId: string;
    dealsFolderId: string;
  };
}

export interface AuthUser {
  email: string;
  name: string;
  picture?: string;
}

export interface BomLineItem {
  id: string;
  skuId: string;
  name: string;
  qty: number;
  unitCost: number;
  sourcingTier: SourcingTier;
  rationale?: string;
  acknowledgedForFreeze?: boolean;
}

export interface FacilityEnvelope {
  source: 'auto_from_pillars' | 'manual_override';
  totalItLoadKw: number;
  dlcHeatKw: number;
  airHeatKw: number;
  coolantSupplyTempC: number | null;
  maxInletTempC: number | null;
  totalRacks: number;
  maxSingleRackWeightKg: number;
  totalFootprintSqm: number;
}

export interface CritiqueFlag {
  id: string;
  severity: 'high' | 'medium' | 'low';
  pillar: PillarId;
  message: string;
  resolved: boolean;
}

export interface PaymentMilestone {
  stage: string;
  pct: number;
  month: number;
}

export interface AnchorProject {
  schemaVersion: '2.0.0';
  meta: {
    dealId: string;
    dealName: string;
    clientName: string;
    ownerEmail: string;
    createdAt: string;
    updatedAt: string;
    catalogVersionUsed: string;
    status: 'draft' | 'frozen';
    brandSkin: BrandSkin;
  };
  pillars: Record<PillarId, PillarStatus>;
  brief: {
    archetype: CustomerArchetype;
    siteCity: string;
    activePillars: Record<PillarId, boolean>;
    amcYears: number;
    redundancyTier: 'N' | 'N+1' | '2N';
    voiceNotesSummary: string;
  };
  sizing: {
    computeItems: BomLineItem[];
    networkItems: BomLineItem[];
    networkTopologyChoice: string | null;
    storageItems: BomLineItem[];
    facilityEnvelope: FacilityEnvelope;
    mdcItems: BomLineItem[];
    coolingStrategyChoice: string | null;
    optimizationProfile: {
      servingEngine: 'vllm' | 'sglang' | 'tensorrt_llm' | 'dynamo' | null;
      expectedThroughputMultiplier: number;
      quantization: 'fp16' | 'fp8' | 'fp4';
      disaggregatedPrefillDecode: boolean;
    };
    platformAndServiceItems: BomLineItem[];
  };
  commercial: {
    currency: string;
    marginPct: number;
    contingencyPct: number;
    paymentMilestones: PaymentMilestone[];
    baseCostExclTax: number;
    sellPriceExclTax: number;
    gstAmount: number;
    totalCustomerPriceInclTax: number;
    peakNegativeWorkingCapital: number;
  };
  critique: {
    lastRunAt: string | null;
    flags: CritiqueFlag[];
  };
  freeze: {
    frozenAt: string | null;
    frozenBy: string | null;
    versionTag: string | null;
    sanitizedExportAllowed: boolean;
  };
}

export interface MasterCatalog {
  schemaVersion: string;
  meta: {
    catalogVersion: string;
    effectiveDate: string;
    baseCurrency: string;
    fxRates: Record<string, number>;
  };
  compute: Array<Record<string, unknown>>;
  network: {
    switches: Array<Record<string, unknown>>;
    optics: Array<Record<string, unknown>>;
  };
  storage: Array<Record<string, unknown>>;
  facility: {
    containers: Array<Record<string, unknown>>;
    coolingAndPower: Array<Record<string, unknown>>;
    siteBaselines: Array<Record<string, unknown>>;
  };
  platform: Array<Record<string, unknown>>;
  optimization: Array<Record<string, unknown>>;
  services: Array<Record<string, unknown>>;
  archetypes: Record<
    CustomerArchetype,
    {
      label: string;
      defaultActiveBlocks: PillarId[];
      requireMultiTenancy: boolean;
      requireUnitCostFloor: boolean;
      defaultMarginPct: number;
      defaultContingencyPct: number;
      defaultPaymentMilestones: PaymentMilestone[];
    }
  >;
  commercialDefaults: {
    gstHardwarePct: number;
    gstServicesPct: number;
    workingCapitalInterestAnnualPct: number;
    bankGuaranteeFeeAnnualPct: number;
  };
}

export interface PlaybookFile {
  id: string;
  name: string;
  content: string;
}

export interface DriveDealSummary {
  fileId: string;
  name: string;
  modifiedTime: string;
}

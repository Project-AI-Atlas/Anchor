export type CustomerArchetype =
  | 'commercial_ai_factory'
  | 'public_psu_ministry'
  | 'private_enterprise';

export type DealViewMode = 'external' | 'internal' | 'executive';

export type CenterObjective =
  | 'commercial_ai_factory'
  | 'sovereign_ai_dc'
  | 'frontier_ai_lab'
  | 'in_department_hub';

export type WorkloadGravity =
  | 'training'
  | 'inference'
  | 'agentic_long_context'
  | 'mixed';

export type XdrSwitchCoolingDomain = 'air_19in' | 'mgx_dlc_busbar';
export type XdrSwitchPlacement = 'adjacent_in_row' | 'segregated_air_hall';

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

export type WorkloadProfile =
  | 'sovereign_rag'
  | 'agentic_long_context'
  | 'commercial_maas'
  | 'multi_node_training'
  | 'hybrid_train_infer';

export type ComputeFormFactor = 'auto' | 'dlc_rack' | 'air_server';

export type NetworkTopologyOption =
  | 'roce_2rail_oversub'
  | 'roce_4rail_balanced'
  | 'ib_8rail_fat_tree'
  | 'rail_only'
  | 'dragonfly';

export type CoolingStrategyChoice =
  | 'auto'
  | 'pure_air'
  | 'in_row'
  | 'rdhx'
  | 'adiabatic_only'
  | 'adiabatic_trim_chiller'
  | 'full_mechanical_chiller';

export type ServingEngineChoice = 'vllm' | 'sglang' | 'tensorrt_llm' | 'dynamo';

export type StageArtifactStatus = 'active' | 'accepted' | 'on_hold' | 'rejected';

export type StageArtifactKind =
  | 'executive_overview'
  | 'compute_rack_blade'
  | 'xdr_fabric_tco'
  | 'mdc_flipbook'
  | 'mandala_strategy'
  | 'optimization_ladder'
  | 'solution_walkthrough'
  | 'commercial_gate'
  | 'redteam_freeze'
  | 'custom_brief';

export interface StageArtifactVersion {
  versionTag: string;
  createdAt: string;
  note: string;
  dealSnapshotSummary: string;
  markdownBody?: string;
}

export interface StageArtifactItem {
  id: string;
  kind: StageArtifactKind;
  title: string;
  ownerRole: string;
  status: StageArtifactStatus;
  isStrawman?: boolean;
  rejectionRationale?: string;
  activeVersionIdx: number;
  versions: StageArtifactVersion[];
  flipbookPage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DealSnapshotRecord {
  id: string;
  label: string;
  createdAt: string;
  clientName: string;
  siteCity: string;
  totalGpus: number;
  totalRacks: number;
  dealPayload: AnchorProject;
}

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
  category?: 'compute' | 'network' | 'storage' | 'mdc' | 'platform' | 'optimization' | 'services';
  qty: number;
  unitCost: number;
  sourcingTier: SourcingTier;
  rationale?: string;
  acknowledgedForFreeze?: boolean;
}

export interface EnvelopeContribution {
  itLoadKw: number;
  dlcHeatKw: number;
  airHeatKw: number;
  racks: number;
  maxSingleRackWeightKg: number;
  footprintSqm: number;
  coolantSupplyTempC?: number | null;
  maxInletTempC?: number | null;
}

export interface FacilityEnvelope {
  source: 'auto_from_pillars' | 'manual_override';
  totalItLoadKw: number;
  dlcHeatKw: number;
  airHeatKw: number;
  coolantSupplyTempC: number | null;
  maxInletTempC: number | null;
  totalRacks: number;
  airRacks: number;
  dlcRacks: number;
  airKwPerRack: number;
  maxSingleRackWeightKg: number;
  totalFootprintSqm: number;
  contributions?: {
    compute: EnvelopeContribution;
    network: EnvelopeContribution;
    storage: EnvelopeContribution;
  };
}

export interface UseCaseInputs {
  workloadProfile: WorkloadProfile;
  modelParamsB: number;
  concurrentUsers: number;
  avgContextTokens: number;
  targetTtftMs: number;
  targetTpotMs: number;
  datasetTb: number;
  overrideGpuCount: number | null;
}

export interface UseCaseSizingResult {
  recommendedFormFactor: 'dlc_rack' | 'air_server';
  baselineGpuCount: number;
  vramFloorGb: number;
  estimatedBaselineTokensPerSec: number;
  recommendKvCacheTier: boolean;
  recommendedKvCacheTb: number;
  recommendParallelTier: boolean;
  recommendedParallelTb: number;
  notes: string[];
}

export interface ComputePoolSpec {
  id: string;
  label: string;
  rackSkuId: string;
  bladeSkuId?: string | null;
  targetRacks?: number | null;
  targetGpus?: number | null;
  bladesPerRackOverride?: number | null;
}

export interface ComputePoolSummary {
  id: string;
  label: string;
  rackSkuId: string;
  bladeSkuId?: string | null;
  racks: number;
  fullRacks: number;
  lastRackBlades: number;
  totalBlades: number;
  totalGpus: number;
  itLoadKw: number;
  integratedInRackCdu: boolean;
}

export interface ComputeSummary {
  totalGpus: number;
  totalVramGb: number;
  totalNics: number;
  totalNodesOrRacks: number;
  formFactorUsed: 'dlc_rack' | 'air_server';
  skuIdUsed: string;
  skuNameUsed?: string;
  gpusPerRackUsed?: number;
  maxCoolantInletTempC?: number | null;
  maxPressureBar?: number | null;
  cpuSupportNodesCount?: number;
  smpNodesCount?: number;
  integratedInRackCdu?: boolean;
  bladeSkuIdUsed?: string | null;
  bladeNameUsed?: string | null;
  bladesPerRackUsed?: number;
  totalBlades?: number;
  fullRacks?: number;
  lastRackBlades?: number;
  lastRackKw?: number;
  poolBreakdown?: ComputePoolSummary[];
}

export interface NetworkSummary {
  topology: NetworkTopologyOption;
  protocol: 'rocev2' | 'infiniband';
  railsPerNode: number;
  oversubscriptionRatio: string;
  leafSwitches: number;
  spineSwitches: number;
  opticsCount: number;
  dacCount: number;
  networkRacks: number;
  switchAndOpticsAirKw: number;
  switchCoolingDomain?: XdrSwitchCoolingDomain;
  switchPlacementDistance?: XdrSwitchPlacement;
  switchDlcHeatKw?: number;
  cableAndOpticsCapexInr?: number;
  rationale: string;
}

export interface StorageSummary {
  includeKvCacheTier: boolean;
  kvCacheUsableTb: number;
  kvCacheThroughputGbps: number;
  includeParallelTier: boolean;
  parallelUsableTb: number;
  parallelThroughputGbps: number;
  storageFabricPorts: number;
  storageRacks: number;
  storageAirKw: number;
  rationale: string;
}

export interface MdcSummary {
  cityMatched: string;
  designDryBulbC: number;
  designWetBulbC: number;
  seismicZone: string;
  monsoonProfile: string;
  airCoolingMethod: 'none' | 'pure_air' | 'in_row' | 'rdhx';
  dlcHeatRejectionMethod: 'none' | 'adiabatic_only' | 'adiabatic_trim_chiller' | 'full_mechanical_chiller';
  thermalSqueezeDetected: boolean;
  externalCdusOmitted?: boolean;
  containerCount: number;
  estimatedPue: number;
  totalFacilityPowerKw: number;
  estimatedAnnualPowerCostInr: number;
  notes: string[];
}

export interface OptimizationProfile {
  servingEngine: ServingEngineChoice | null;
  quantization: 'fp16' | 'fp8' | 'fp4';
  prefixCaching: boolean;
  kvCacheOffload: boolean;
  disaggregatedPrefillDecode: boolean;
  baselineTokensPerSec: number;
  optimizedTokensPerSec: number;
  baselineTtftMs: number;
  optimizedTtftMs: number;
  baselineTpotMs: number;
  optimizedTpotMs: number;
  expectedThroughputMultiplier: number;
  potentialDownsizedGpus: number;
  downsizeApplied: boolean;
  containerBlueprint: {
    scheduler: 'kubernetes_gpu_operator' | 'slurm' | 'hybrid_slurm_on_k8s';
    prefillDecodeSplit: boolean;
    kvAwareRouting: boolean;
    migSlicingRecommended: boolean;
    multiTenantControlPlane: boolean;
    summary: string;
  };
}

export interface CashFlowMonth {
  month: number;
  supplierOutflow: number;
  customerInflow: number;
  netCashFlow: number;
  cumulativeBalance: number;
  milestoneLabel?: string;
}

export interface UnitCostFloor {
  amortizedCapexAnnualInr: number;
  annualPowerInr: number;
  annualAmcInr: number;
  totalAnnualOperatingFloorInr: number;
  costPerGpuHourInr: number;
  costPerMillionTokensInr: number;
  assumedUtilizationPct: number;
}

export interface CritiqueFlag {
  id: string;
  severity: 'high' | 'medium' | 'low';
  pillar: PillarId;
  message: string;
  recommendation: string;
  resolved: boolean;
}

export interface PaymentMilestone {
  stage: string;
  pct: number;
  month: number;
}

export type DisplayCurrencyCode = 'INR' | 'USD' | 'EUR';

export interface DealAdvisorSavedConfig {
  presetId: string;
  customName: string;
  customNamePinned?: boolean;
  multilingualRoomAutoDetect?: boolean;
  gender: 'male' | 'female';
  voiceId: string;
  countryCode: 'IN' | 'FR' | 'DE' | 'ES' | 'AE_SG' | 'GLOBAL';
  countryAutoFromCity: boolean;
  countryManualOverride?: boolean;
  languageMode: 'regional_english' | 'hinglish_codemix' | 'native_local';
  voiceEngine: 'gemini_live' | 'sarvam_bulbul';
  sarvamSpeaker: string;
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
    advisorProfile?: DealAdvisorSavedConfig;
    activeMealArchetypeId?: string;
  };
  pillars: Record<PillarId, PillarStatus>;
  brief: {
    archetype: CustomerArchetype;
    centerObjective?: CenterObjective;
    workloadGravity?: WorkloadGravity;
    siteCity: string;
    activePillars: Record<PillarId, boolean>;
    amcYears: number;
    redundancyTier: 'N' | 'N+1' | '2N';
    voiceNotesSummary: string;
    useCase: UseCaseInputs;
    computeFormFactor: ComputeFormFactor;
    selectedComputeSkuId?: string | null;
    selectedBladeSkuId?: string | null;
    bladesPerRackOverride?: number | null;
    targetRackCount?: number | null;
    computePools?: ComputePoolSpec[];
    gpusPerRackOverride?: number | null;
    selectedSwitchSkuId?: string | null;
    switchCoolingDomain?: XdrSwitchCoolingDomain;
    switchPlacementDistance?: XdrSwitchPlacement;
    selectedContainerSkuId?: string | null;
    includeStandardCpuNodes?: boolean;
    includeScaleUpSmpNodes?: boolean;
    scaleUpSmpNodeCount?: number;
    includeKvCacheTier: boolean | 'auto';
    includeParallelTier: boolean | 'auto';
    coolingStrategy: CoolingStrategyChoice;
  };
  sizing: {
    useCaseResult: UseCaseSizingResult | null;
    computeItems: BomLineItem[];
    computeSummary: ComputeSummary | null;
    networkItems: BomLineItem[];
    networkTopologyChoice: NetworkTopologyOption | null;
    networkSummary: NetworkSummary | null;
    storageItems: BomLineItem[];
    storageSummary: StorageSummary | null;
    facilityEnvelope: FacilityEnvelope;
    mdcItems: BomLineItem[];
    coolingStrategyChoice: CoolingStrategyChoice | null;
    mdcSummary: MdcSummary | null;
    optimizationProfile: OptimizationProfile;
    platformAndServiceItems: BomLineItem[];
  };
  commercial: {
    currency: string;
    displayCurrency?: DisplayCurrencyCode;
    customFxRate?: number | null;
    costAdjustmentPct?: number;
    marginPct: number;
    contingencyPct: number;
    paymentMilestones: PaymentMilestone[];
    catalogBaseCostExclTax: number;
    customTier3CostExclTax: number;
    baseCostExclTax: number;
    contingencyAmount: number;
    marginAmount: number;
    sellPriceExclTax: number;
    gstAmount: number;
    totalCustomerPriceInclTax: number;
    grossMarginPctActual: number;
    peakNegativeWorkingCapital: number;
    peakTroughMonth: number;
    workingCapitalFinancingCost: number;
    bankGuaranteeFeeCost: number;
    cashFlowCurve: CashFlowMonth[];
    unitCostFloor: UnitCostFloor | null;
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

// ---------------------------------------------------------------------------
// Master Catalog Strict Interfaces (v3.2 — 2-Tier Rack -> Blade -> GPU Board)
// ---------------------------------------------------------------------------
export type ComputeCoolingClass =
  | 'full_dlc_rack'
  | 'semi_dlc_coldplate'
  | 'air_rdhx'
  | 'air_inrow'
  | 'pure_air';

export type GpuFormFactorType =
  | 'nvl72_rackscale'
  | 'helios_orw_72'
  | 'nvl8'
  | 'nvl4'
  | 'hgx_8'
  | 'oam_8'
  | 'pcie_gen5'
  | 'pcie_gen6';

export interface PhysicalDimensionsMm {
  heightMm: number;
  widthMm: number;
  depthMm: number;
}

export interface DlcHydronicSpec {
  maxCoolantInletTempC: number;
  designDeltaTC: number;
  flowRateLpmPerKw: number;
  maxPressureBar: number;
  pressureDropBar: number;
  manifoldType?: string;
}

export interface ServerRackPackingSpec {
  chassisU: number;
  gpusPerServer: number;
  hostCpuSpec: string;
  systemRamGb: number;
  localNvmeTb: number;
  defaultGpusPerRack: number;
  maxGpusPerRack: number;
  recommendedAirCooling: 'rdhx' | 'in_row' | 'pure_air';
}

export interface ComputeBladeSku {
  bladeSkuId: string;
  name: string;
  compatibleRackSkuIds: string[];
  vendor: string;
  gpuBoardUnit: string;
  gpusPerBlade: number;
  vramGbPerBlade: number;
  nicsPerBlade: number;
  powerKwPerBlade: number;
  weightKgPerBlade: number;
  maxBladesPerRack: number;
  defaultBladesPerRack: number;
  unitCost: number;
  leadTimeWeeks: number;
  isBuiltInReference?: boolean;
}

export interface ComputeCatalogSku {
  skuId: string;
  name: string;
  category: 'gpu_rack' | 'gpu_server';
  vendor?: string;
  coolingClass?: ComputeCoolingClass;
  gpuFormFactor?: GpuFormFactorType;
  gpuModel: string;
  gpusPerUnit: number;
  vramGbPerUnit: number;
  nicsPerUnit: number;
  powerKwMax: number;
  /** True for flagship 265 kW warm-water racks with redundant in-rack CDU (omits external row CDUs in mdcEngine) */
  integratedInRackCdu?: boolean;
  /** True when Rack Platform accepts Tier-2 homogeneous Blade SKUs */
  supportsBladePacking?: boolean;
  defaultBladeSkuId?: string;
  maxBladesPerRack?: number;
  defaultBladesPerRack?: number;
  chassisBasePowerKw?: number;
  chassisBaseWeightKg?: number;
  chassisBaseCostInr?: number;
  isBuiltInReference?: boolean;
  coolingProfile: {
    dlcSharePct: number;
    airSharePct: number;
    coolantSupplyTempC: number | null;
    coolantReturnTempC: number | null;
    maxInletTempC: number;
  };
  hydronics?: DlcHydronicSpec;
  serverPacking?: ServerRackPackingSpec;
  physical: {
    racksOccupied: number;
    uHeight: number;
    footprintSqm: number;
    weightKg: number;
    dimensionsMm?: PhysicalDimensionsMm;
  };
  unitCost: number;
  leadTimeWeeks: number;
  amcAnnualPct: number;
}

export interface NetworkSwitchSku {
  skuId: string;
  name: string;
  protocol: 'rocev2' | 'infiniband';
  role?: 'ai_leaf_spine' | 'scale_up_tray' | 'oob_mgmt';
  coolingDomain?: 'air_19in' | 'mgx_dlc_busbar';
  dlcSharePct?: number;
  portCount: number;
  portSpeedGbps: number;
  uHeight: number;
  powerKwMax: number;
  weightKg: number;
  dimensionsMm?: PhysicalDimensionsMm;
  unitCost: number;
  leadTimeWeeks: number;
}

export interface NetworkOpticSku {
  skuId: string;
  name: string;
  mediaType?: 'smf_optic' | 'mmf_optic' | 'passive_dac' | 'active_acc' | 'mpo_trunk' | 'cat6a_oob';
  reachMeters?: number;
  speedGbps: number;
  powerWatts: number;
  unitCost: number;
}

export interface CpuNodeCatalogSku {
  skuId: string;
  name: string;
  role: 'master_control' | 'gateway_service' | 'data_ingestion' | 'scale_up_smp';
  cpuSpec: string;
  ramGb: number;
  nvmeTb: number;
  networkPortsDesc: string;
  uHeight: number;
  powerKwMax: number;
  weightKg: number;
  dimensionsMm?: PhysicalDimensionsMm;
  unitCost: number;
  leadTimeWeeks: number;
}

export interface StorageCatalogSku {
  skuId: string;
  name: string;
  tier: 'G3.5_kv_cache' | 'G4_parallel_object';
  usableTb: number;
  readThroughputGbps: number;
  dwpd: number;
  uHeight: number;
  powerKwMax: number;
  weightKg: number;
  dimensionsMm?: PhysicalDimensionsMm;
  unitCost: number;
  leadTimeWeeks: number;
}

export interface MdcContainerSku {
  skuId: string;
  name: string;
  shellFormat?: '20ft_iso' | '40ft_hc' | '13_5m_heavy_bay';
  externalDimensionsMm?: PhysicalDimensionsMm;
  internalClearMm?: PhysicalDimensionsMm;
  maxItLoadKw: number;
  maxDlcKw: number;
  maxAirKw: number;
  maxRacks: number;
  maxFloorLoadKgPerRack: number;
  pueDesign: number;
  unitCost: number;
  leadTimeWeeks: number;
}

export interface CoolingAndPowerSku {
  skuId: string;
  name: string;
  type: 'rdhx' | 'in_row' | 'cdu' | 'adiabatic_dry_cooler' | 'pure_air_crah';
  capacityKw: number;
  maxAmbientDryBulbC?: number;
  maxPressureBar?: number;
  flowCapacityLpm?: number;
  weightKg?: number;
  dimensionsMm?: PhysicalDimensionsMm;
  unitCost: number;
}

export interface SiteBaseline {
  city: string;
  region: string;
  designDryBulbC: number;
  designWetBulbC: number;
  seismicZoneIS1893: string;
  monsoonProtection: string;
  gridTariffPerKwh: number;
}

export interface PlatformCatalogSku {
  skuId: string;
  name: string;
  multiTenantReady: boolean;
  meteringHooksIncluded: boolean;
  pricingModel: 'per_gpu_annual' | 'flat';
  unitCost: number;
}

export interface OptimizationCatalogSku {
  skuId: string;
  name: string;
  effortPersonDays: number;
  expectedThroughputGainPct: number;
  unitCost: number;
}

export interface ServiceCatalogSku {
  skuId: string;
  name: string;
  pricingModel: 'pct_of_hardware_and_mdc' | 'pct_of_hardware_and_mdc_per_year';
  ratePct: number;
}

export interface MasterCatalog {
  schemaVersion: string;
  meta: {
    catalogVersion: string;
    effectiveDate: string;
    baseCurrency: string;
    fxRates: Record<string, number>;
  };
  compute: ComputeCatalogSku[];
  blades?: ComputeBladeSku[];
  cpuNodes?: CpuNodeCatalogSku[];
  network: {
    switches: NetworkSwitchSku[];
    optics: NetworkOpticSku[];
  };
  storage: StorageCatalogSku[];
  facility: {
    containers: MdcContainerSku[];
    coolingAndPower: CoolingAndPowerSku[];
    siteBaselines: SiteBaseline[];
  };
  platform: PlatformCatalogSku[];
  optimization: OptimizationCatalogSku[];
  services: ServiceCatalogSku[];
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

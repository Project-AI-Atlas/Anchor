import type { AiFactoryIntakeLedger } from './calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import type { ClusterTopologyPlan } from './clusterTopologyEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  type NetworkFabricDesignInput,
} from './networkFabricEngine';
import {
  createDefaultPhysicalFacilityModel,
  type PhysicalFacilityModel,
} from './physicalFacilityModel';
import type { AnchorPlaybookSet } from './playbooksEngine';
import {
  createDefaultSiteMdcInput,
  evaluateSiteThermalAndPue,
  type SiteMdcDesignInput,
} from './siteGeographyAshraeEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type UptimeTierId = 'tier_2' | 'tier_3' | 'tier_4';
export type ElectricalRedundancyId = 'n_plus_1' | '4_to_3' | '2n';
export type UpsArchitectureId = 'modular_static_double_conv' | 'rotary_drups';
export type BatteryChemistryId = 'li_ion' | 'vrla';
export type PowerDistributionId = 'overhead_busway' | 'rpp_whips';
export type HeatRejectionPlantId = 'adiabatic_cooler' | 'dry_cooler' | 'free_cooling_chiller';
export type ContainerPanelTypeId = 'rockwool_ei120' | 'puf_pir_insulated';
export type AcousticShieldTierId = 'standard_75dba' | 'enhanced_65dba' | 'full_shield_55dba';

export interface MdcDeepEngineeringConfig {
  uptimeTier: UptimeTierId;
  electricalRedundancy: ElectricalRedundancyId;
  htVoltageKv: 11 | 33;
  transformerType: 'dry_cast_resin' | 'oil_filled_onaf';
  upsArchitecture: UpsArchitectureId;
  batteryChemistry: BatteryChemistryId;
  batteryAutonomyMin: 5 | 10 | 15;
  powerDistribution: PowerDistributionId;
  dieselAutonomyHours: 24 | 48 | 72;
  heatRejectionPlant: HeatRejectionPlantId;
  dlcSupplyTempC: 32 | 36 | 40;
  dlcDeltaTC: 8 | 10 | 12;
  glycolPct: 20 | 25 | 30;
  waterMakeupAutonomyHours: 24 | 48 | 72;
  containerPanelType: ContainerPanelTypeId;
  raisedFloorHeightMm: 0 | 600 | 800 | 1000;
  plinthElevationMm: 600 | 800 | 1000 | 1200;
  inspectionScope: 'single_container' | 'full_hall';
  underFloorCutaway: boolean;
  /** Optional Acoustic Shield & Noise Mitigation Package */
  acousticShieldTier: AcousticShieldTierId;
  boundaryNoiseLimitDba: 55 | 65 | 75;
}

export interface ElectricalSldEngineeringResult {
  uptimeTierLabel: string;
  redundancyLabel: string;
  totalFacilityDemandKva: number;
  criticalItLoadKw: number;
  htFeederAmps: number;
  htSwitchgearSummary: string;
  transformerRatingKva: number;
  transformerCountActive: number;
  transformerCountTotal: number;
  mainLtPccAmpRating: number;
  acbIncomerCount: number;
  atsSyncPanelCount: number;
  dgUnitRatingKva: number;
  dgCountActive: number;
  dgCountTotal: number;
  dieselBurnLitersPerHour: number;
  dieselBulkStockLiters: number;
  dieselTankUnitLiters: number;
  dieselBulkTankCount: number;
  dieselDayTankLitersEach: number;
  dieselPesoBundAreaM2: number;
  upsUnitRatingKva: number;
  upsCountActive: number;
  upsCountTotal: number;
  upsEfficiencyPct: number;
  batteryEnergyKwh: number;
  batteryCabinetCount: number;
  distributionSummary: string;
  dualRpduCount: number;
  electricalLossPct: number;
  electricalPueContribution: number;
  electricalCapexIndexPct: number;
  upsModuleBrickKw: number;
  upsInternalModulesPerFrame: string;
  upsInputPfAndThdi: string;
  upsBypassTopology: string;
  batteryDcBusVoltageV: number;
  batterySafetyAndVentilation: string;
  upsRoomHeatRejectionKw: number;
  upsRoomDedicatedCracCount: number;
}

export interface ThermalHydronicLoopResult {
  plantLabel: string;
  totalHeatRejectionKw: number;
  dlcLiquidHeatKw: number;
  airSensibleResidualKw: number;
  secondaryFlowLpmPerRack: number;
  totalPrimaryFlowM3PerHr: number;
  primaryPumpDutyCount: number;
  primaryPumpStandbyCount: number;
  primaryPumpUnitM3PerHr: number;
  primaryPumpHeadBar: number;
  primaryPumpMotorKwTotal: number;
  bufferTankLiters: number;
  bufferRideThroughMin: number;
  dailyWaterMakeupM3: number;
  makeupWaterStorageM3: number;
  makeupWaterTankCount: number;
  makeupWaterTankUnitM3: number;
  headerPipeDnLabel: string;
  headerPipeMaterial: string;
  pipeVelocityMps: number;
  glycolSolutionLiters: number;
  filtrationSpec: string;
  leakDetectionRopeMeters: number;
  coolingPlantUnitCount: number;
  coolingPlantUnitKw: number;
  coolingParasiticKw: number;
  coolingPueContribution: number;
  ambientExceedsDryCoolerCeiling: boolean;
}

export interface ContainerStructuralSpecResult {
  scopeLabel: string;
  moduleNominalMw: number;
  moduleOuterDimensionsM: string;
  moduleWeightLoadedTons: number;
  structuralFrameSpec: string;
  wallRoofPanelSpec: string;
  fireResistanceRating: string;
  ingressProtection: string;
  seismicDesignSpec: string;
  windAndRainRoofSpec: string;
  acousticAttenuationDba: string;
  plinthFoundationSpec: string;
  falseFloorSpec: string;
  underFloorPlenumSpec: string;
  overheadTraySegregationSpec: string;
  fireSuppressionSpec: string;
  bmsEpmsSpec: string;
  racksPerInspectedUnit: number;
  floorLoadKgPerM2: number;
}

export interface ClosedLoopPueFeedback {
  assumedContractualPue: number;
  bottomUpEngineeredPue: number;
  pueDelta: number;
  facilityPowerBudgetMw: number;
  assumedGrossItKw: number;
  engineeredGrossItKw: number;
  savedItPowerKw: number;
  potentialExtraRacks: number;
  potentialExtraGpus: number;
  downsizedFacilityMwIfGpusFixed: number;
  savedFacilityMwIfGpusFixed: number;
  reinvestmentRecommendation: string;
}

export interface CrossDomainInconsistencyItem {
  id: string;
  severity: 'critical' | 'advisory';
  domainPair: string;
  title: string;
  detail: string;
  questionForUser: string;
  ownerAgentId: 'role_7_mdc' | 'role_6a_compute' | 'role_6b_network' | 'role_5_runtime_storage';
}

export interface FireAndIbmsEngineeringResult {
  protectedVolumeM3: number;
  vesdaDetectorCount: number;
  vesdaCapillaryPoints: number;
  vesdaZoneCoverage: string;
  cleanAgentName: string;
  cleanAgentDesignConcPct: number;
  cleanAgentMassKg: number;
  cleanAgentCylinderCount: number;
  cleanAgentCylinderUnitKg: number;
  dischargeAndInterlockSpec: string;
  ibmsTotalIoPoints: number;
  ibmsGatewaySpec: string;
  epmsMeteredPoints: number;
  tempHumiditySensorCount: number;
  leakRopeZoneCount: number;
  cctvCameraCount: number;
  accessControlDoors: number;
  securityEnvelopeSpec: string;
}

export interface AcousticEngineeringResult {
  tierLabel: string;
  unmitigatedSourceDba: number;
  attenuationDb: number;
  boundaryDbaAt10m: number;
  boundaryLimitDba: number;
  compliant: boolean;
  acousticPuePenalty: number;
  yardFootprintAdderPct: number;
  acousticCapexIndexPct: number;
  hasPerimeterBarrierWall: boolean;
  barrierWallSpec: string;
  equipmentMitigationSpec: string;
}

export interface MdcDeepEngineeringResult {
  config: MdcDeepEngineeringConfig;
  electrical: ElectricalSldEngineeringResult;
  thermal: ThermalHydronicLoopResult;
  container: ContainerStructuralSpecResult;
  fireAndIbms: FireAndIbmsEngineeringResult;
  acoustic: AcousticEngineeringResult;
  pueFeedback: ClosedLoopPueFeedback;
  inconsistencies: CrossDomainInconsistencyItem[];
  siteDisplayName: string;
  designDryBulbC: number;
  designWetBulbC: number;
  seismicZone: string;
  headlineSummary: string;
}

const MDC_DEEP_STORAGE_PREFIX = 'anchor_mdc_deep_eng_v1:';

export function createDefaultMdcDeepConfig(): MdcDeepEngineeringConfig {
  return {
    uptimeTier: 'tier_3',
    electricalRedundancy: '4_to_3',
    htVoltageKv: 33,
    transformerType: 'dry_cast_resin',
    upsArchitecture: 'modular_static_double_conv',
    batteryChemistry: 'li_ion',
    batteryAutonomyMin: 10,
    powerDistribution: 'overhead_busway',
    dieselAutonomyHours: 48,
    heatRejectionPlant: 'adiabatic_cooler',
    dlcSupplyTempC: 40,
    dlcDeltaTC: 10,
    glycolPct: 25,
    waterMakeupAutonomyHours: 48,
    containerPanelType: 'rockwool_ei120',
    raisedFloorHeightMm: 800,
    plinthElevationMm: 1000,
    inspectionScope: 'single_container',
    underFloorCutaway: true,
    acousticShieldTier: 'enhanced_65dba',
    boundaryNoiseLimitDba: 65,
  };
}

export function loadMdcDeepConfig(branchId: string): MdcDeepEngineeringConfig {
  const base = createDefaultMdcDeepConfig();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return base;
    const raw = window.localStorage.getItem(`${MDC_DEEP_STORAGE_PREFIX}${branchId}`);
    if (!raw) return base;
    return { ...base, ...(JSON.parse(raw) as Partial<MdcDeepEngineeringConfig>) };
  } catch {
    return base;
  }
}

export function saveMdcDeepConfig(branchId: string, cfg: MdcDeepEngineeringConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${MDC_DEEP_STORAGE_PREFIX}${branchId}`, JSON.stringify(cfg));
    }
  } catch {
    // ignore storage quota
  }
}

export function evaluateMdcDeepEngineering(params: {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  siteMdcInput?: SiteMdcDesignInput;
  playbook?: AnchorPlaybookSet;
  topologyPlan?: ClusterTopologyPlan;
  config?: Partial<MdcDeepEngineeringConfig>;
}): MdcDeepEngineeringResult {
  const cfg: MdcDeepEngineeringConfig = {
    ...createDefaultMdcDeepConfig(),
    ...(params.config || {}),
  };

  const csIn = params.computeDesign ?? createDefaultComputeStorageInput(params.strategyPhysics);
  const netIn = params.networkDesign ?? createDefaultNetworkFabricInput(params.strategyPhysics);
  const fac = params.physicalFacility ?? createDefaultPhysicalFacilityModel(params.playbook);
  const cs = evaluateComputeStorageDesign(params.strategyPhysics, csIn, params.intakeLedger);
  const net = evaluateNetworkFabricDesign(
    params.strategyPhysics,
    csIn,
    netIn,
    params.intakeLedger,
    fac,
    params.playbook
  );
  const siteEval = evaluateSiteThermalAndPue({
    locationCity: params.intakeLedger?.locationCity,
    intakeLedger: params.intakeLedger,
    strategyPhysics: params.strategyPhysics,
    computeDesign: csIn,
    networkDesign: netIn,
    siteMdcInput: params.siteMdcInput ?? createDefaultSiteMdcInput(),
    physicalFacility: fac,
  });

  const totalComputeRacks = Math.max(1, cs.totalComputeRacks);
  const totalItRacks = totalComputeRacks + cs.totalStorageRacks + net.networkRackCount + 1;
  const gpusPerRack = Math.max(
    8,
    Math.round(params.intakeLedger?.gpusPerRack || net.totalComputeNicPorts / totalComputeRacks || 80)
  );
  const kwPerRack = Math.max(
    20,
    Math.round(params.intakeLedger?.kwPerRack || cs.totalComputeItKw / totalComputeRacks || 265)
  );

  const facilityBudgetMw = Math.max(
    0.5,
    params.intakeLedger?.totalFacilityMw ??
      Number(((cs.totalComputeItKw + cs.totalStorageItKw + net.totalNetworkPowerKw) * 1.2 / 1000).toFixed(2))
  );
  const assumedPue =
    params.intakeLedger?.pueMode === 'pue_ratio' && params.intakeLedger?.pueValue
      ? params.intakeLedger.pueValue
      : 1.2;

  const criticalItLoadKw = Math.max(
    250,
    Math.round(cs.totalComputeItKw + cs.totalStorageItKw + net.totalNetworkPowerKw)
  );
  const dryBulbC = siteEval.effectiveDesignDryBulbC;
  const wetBulbC = siteEval.effectiveDesignWetBulbC;

  // =========================================================================
  // 1. ELECTRICAL POWER CHAIN & SLD MODEL (Outside -> Intermediate -> Inside)
  // =========================================================================
  const upsEfficiencyPct =
    cfg.upsArchitecture === 'rotary_drups'
      ? 96.8
      : cfg.electricalRedundancy === '2n'
        ? 95.8
        : cfg.electricalRedundancy === '4_to_3'
          ? 96.6
          : 96.3;
  const txLossPct = cfg.transformerType === 'dry_cast_resin' ? 1.15 : 0.95;
  const distLossPct = cfg.powerDistribution === 'overhead_busway' ? 0.65 : 1.05;
  const upsLossPct = Number((100 - upsEfficiencyPct).toFixed(2));
  const electricalLossPct = Number((txLossPct + upsLossPct + distLossPct).toFixed(2));
  const electricalPueContribution = Number((electricalLossPct / 100).toFixed(3));

  // Cooling parasitic & heat rejection (computed before final HT kVA so transformers & DGs include cooling!)
  const dlcShare = kwPerRack >= 110 ? 0.85 : 0.65;
  const dlcLiquidHeatKw = Math.round(cs.totalComputeItKw * dlcShare);
  const airSensibleResidualKw = Math.max(
    80,
    Math.round(criticalItLoadKw - dlcLiquidHeatKw)
  );
  const totalHeatRejectionKw = Math.round(criticalItLoadKw * (1 + electricalPueContribution));

  const ambientExceedsDryCoolerCeiling =
    cfg.heatRejectionPlant === 'dry_cooler' && dryBulbC >= cfg.dlcSupplyTempC - 4;

  // Cooling parasitic kW (Fans + Primary/Secondary Pumps + Trim Chiller/PACs)
  const primaryFlowM3PerHr = Number(
    ((dlcLiquidHeatKw * 0.86) / Math.max(4, cfg.dlcDeltaTC * 0.94)).toFixed(1)
  );
  const secondaryFlowLpmPerRack = Number(
    ((kwPerRack * dlcShare * 14.3) / Math.max(4, cfg.dlcDeltaTC * 0.94)).toFixed(1)
  );

  const pumpUnitM3PerHr = primaryFlowM3PerHr > 600 ? 220 : primaryFlowM3PerHr > 250 ? 120 : 65;
  const primaryPumpDutyCount = Math.max(2, Math.ceil(primaryFlowM3PerHr / pumpUnitM3PerHr));
  const primaryPumpStandbyCount = cfg.uptimeTier === 'tier_4' ? 2 : 1;
  const primaryPumpHeadBar = fac.enclosureMode.startsWith('mdc_') ? 3.2 : 4.0;
  // Hydraulic shaft power P = (Q * dP) / (36 * eff)
  const primaryPumpMotorKwTotal = Math.round(
    (primaryFlowM3PerHr * primaryPumpHeadBar) / (36 * 0.72)
  );

  let heatRejectionFanChillerFactor = 0.042; // Adiabatic W40 baseline ~4.2%
  let coolingPlantUnitKw = 1500;
  let plantLabel = 'Adiabatic Dry Coolers (W40 Warm Water)';
  if (cfg.heatRejectionPlant === 'dry_cooler') {
    heatRejectionFanChillerFactor = ambientExceedsDryCoolerCeiling ? 0.088 : 0.036;
    coolingPlantUnitKw = 1200;
    plantLabel = 'Pure Dry Coolers (Zero Water Evaporation)';
  } else if (cfg.heatRejectionPlant === 'free_cooling_chiller') {
    heatRejectionFanChillerFactor = dryBulbC > 34 ? 0.115 : 0.082;
    coolingPlantUnitKw = 1800;
    plantLabel = 'Free-Cooling Chiller Plant (Trim Mechanical DX/Chilled)';
  }

  const airSidePacParasiticKw = Math.round(airSensibleResidualKw * 0.16);
  const coolingPlantFanChillerKw = Math.round(totalHeatRejectionKw * heatRejectionFanChillerFactor);
  const coolingParasiticKw = primaryPumpMotorKwTotal + airSidePacParasiticKw + coolingPlantFanChillerKw;
  const lightingBmsPue = 0.008;
  const coolingPueContribution = Number((coolingParasiticKw / Math.max(1, criticalItLoadKw)).toFixed(3));

  // Total Facility Demand (IT + Electrical Losses + Cooling Parasitics)
  const totalFacilityLoadKw = Math.round(
    criticalItLoadKw + criticalItLoadKw * electricalPueContribution + coolingParasiticKw + criticalItLoadKw * lightingBmsPue
  );
  const totalFacilityDemandKva = Math.round(totalFacilityLoadKw / 0.92);
  const htFeederAmps = Math.round(totalFacilityDemandKva / (Math.sqrt(3) * cfg.htVoltageKv));

  // Transformers
  const txRatingKva = totalFacilityDemandKva > 8000 ? 3150 : totalFacilityDemandKva > 3000 ? 2500 : 1600;
  const txActive = Math.max(2, Math.ceil(totalFacilityDemandKva / (txRatingKva * 0.85)));
  const txTotal =
    cfg.electricalRedundancy === '2n'
      ? txActive * 2
      : cfg.electricalRedundancy === '4_to_3'
        ? Math.ceil((txActive * 4) / 3)
        : txActive + 1;

  // Main LT Switchgear (415V)
  const mainLtPccAmpRating = Math.min(6300, Math.ceil((txRatingKva * 1.4) / 400) * 400);
  const acbIncomerCount = txTotal + (cfg.electricalRedundancy === '2n' ? txActive : 1);
  const atsSyncPanelCount = cfg.electricalRedundancy === '2n' ? 2 : 1;

  // DG Sets + Bunded Bulk Diesel Stock Storage
  const dgUnitRatingKva = totalFacilityDemandKva > 7000 ? 2500 : totalFacilityDemandKva > 2500 ? 2000 : 1250;
  const dgActive = Math.max(2, Math.ceil(totalFacilityDemandKva / (dgUnitRatingKva * 0.82)));
  const dgTotal =
    cfg.uptimeTier === 'tier_4' || cfg.electricalRedundancy === '2n' ? dgActive + 2 : dgActive + 1;
  // ~0.26 L / kWh at 80% prime/standby load
  const dieselBurnLitersPerHour = Math.round(totalFacilityLoadKw * 0.26);
  const dieselBulkStockLiters = dieselBurnLitersPerHour * cfg.dieselAutonomyHours;
  const dieselTankUnitLiters = dieselBulkStockLiters > 80000 ? 40000 : 20000;
  const dieselBulkTankCount = Math.max(1, Math.ceil(dieselBulkStockLiters / dieselTankUnitLiters));
  const dieselDayTankLitersEach = 990;
  const dieselPesoBundAreaM2 = Math.round(dieselBulkTankCount * (dieselTankUnitLiters >= 40000 ? 48 : 30));

  // Modular UPS + Battery Bank
  const upsUnitRatingKva = criticalItLoadKw > 5000 ? 1200 : criticalItLoadKw > 2000 ? 800 : 500;
  const upsActive = Math.max(2, Math.ceil((criticalItLoadKw / 0.95) / upsUnitRatingKva));
  const upsTotal =
    cfg.electricalRedundancy === '2n'
      ? upsActive * 2
      : cfg.electricalRedundancy === '4_to_3'
        ? Math.ceil((upsActive * 4) / 3)
        : upsActive + 1;
  const batteryEnergyKwh = Math.round(
    (criticalItLoadKw * (cfg.batteryAutonomyMin / 60)) / (cfg.batteryChemistry === 'li_ion' ? 0.9 : 0.78)
  );
  const kwhPerCabinet = cfg.batteryChemistry === 'li_ion' ? 140 : 55;
  const batteryCabinetCount = Math.max(2, Math.ceil(batteryEnergyKwh / kwhPerCabinet));

  const uptimeTierLabel =
    cfg.uptimeTier === 'tier_4'
      ? 'Uptime Tier IV (Fault-Tolerant 2N / 2(N+1))'
      : cfg.uptimeTier === 'tier_3'
        ? 'Uptime Tier III (Concurrently Maintainable)'
        : 'Uptime Tier II (Redundant Components N+1)';
  const redundancyLabel =
    cfg.electricalRedundancy === '2n'
      ? '2N Active-Active Dual Bus'
      : cfg.electricalRedundancy === '4_to_3'
        ? '4-to-3 Distributed Catcher (Block Redundant)'
        : 'N+1 Shared Redundant';
  const electricalCapexIndexPct =
    cfg.electricalRedundancy === '2n' ? 126 : cfg.electricalRedundancy === '4_to_3' ? 108 : 100;

  // =========================================================================
  // 2. WATER LOOP STORAGE TANKS, PIPING & FILTRATION
  // =========================================================================
  // Thermal Buffer Tank sized for ~4 min thermal flywheel during DG transfer at deltaT!
  const bufferRideThroughMin = 4;
  const bufferTankLiters = Math.max(
    4000,
    Math.ceil(((primaryFlowM3PerHr * 1000) / 60) * bufferRideThroughMin / 1000) * 1000
  );
  // Adiabatic water makeup (~1.45 L/kWh evaporated only during peak adiabatic hours ~35% of day)
  const dailyWaterMakeupM3 =
    cfg.heatRejectionPlant === 'dry_cooler'
      ? 0.5
      : cfg.heatRejectionPlant === 'adiabatic_cooler'
        ? Number(((totalHeatRejectionKw * 1.45 * 8.5) / 1000).toFixed(1))
        : Number(((totalHeatRejectionKw * 0.45 * 6.0) / 1000).toFixed(1));
  const makeupWaterStorageM3 = Math.max(
    10,
    Math.ceil((dailyWaterMakeupM3 * (cfg.waterMakeupAutonomyHours / 24)) / 5) * 5
  );
  const makeupWaterTankUnitM3 = makeupWaterStorageM3 > 120 ? 50 : 25;
  const makeupWaterTankCount = Math.max(1, Math.ceil(makeupWaterStorageM3 / makeupWaterTankUnitM3));

  // Header pipe DN sizing targeting <= 2.2 m/s velocity
  const headerPipeDnLabel =
    primaryFlowM3PerHr > 550
      ? 'DN250 (10" Schedule 40S)'
      : primaryFlowM3PerHr > 300
        ? 'DN200 (8" Schedule 40S)'
        : primaryFlowM3PerHr > 140
          ? 'DN150 (6" Schedule 40S)'
          : 'DN100 (4" Schedule 40S)';
  const pipeInnerDiaM =
    primaryFlowM3PerHr > 550 ? 0.254 : primaryFlowM3PerHr > 300 ? 0.203 : primaryFlowM3PerHr > 140 ? 0.154 : 0.102;
  const pipeVelocityMps = Number(
    ((primaryFlowM3PerHr / 3600) / (Math.PI * (pipeInnerDiaM / 2) ** 2)).toFixed(2)
  );
  const glycolSolutionLiters = Math.round((bufferTankLiters * 1.65) * (cfg.glycolPct / 100));
  const leakDetectionRopeMeters = Math.round(totalComputeRacks * 4.5 + 40);
  const coolingPlantUnitCount = Math.max(
    2,
    Math.ceil(totalHeatRejectionKw / coolingPlantUnitKw) + 1
  );

  // =========================================================================
  // 3. INDIVIDUAL CONTAINER STRUCTURAL & UNDER-FALSE-FLOOR ENGINEERING SPEC
  // =========================================================================
  const isMdc = fac.enclosureMode.startsWith('mdc_');
  const racksPerUnit =
    cfg.inspectionScope === 'single_container'
      ? Math.min(totalComputeRacks, kwPerRack >= 220 ? 8 : 12)
      : totalItRacks;
  const moduleNominalMw = Number(((racksPerUnit * kwPerRack) / 1000).toFixed(2));
  const slabKgPerM2 = Math.round(kwPerRack >= 220 ? 1680 : 1280);

  const container: ContainerStructuralSpecResult = {
    scopeLabel:
      cfg.inspectionScope === 'single_container'
        ? `Single Shipped DLC Module (${moduleNominalMw} MW · ${racksPerUnit} Racks)`
        : `Full Data Hall / Mated Campus (${totalItRacks} Total IT Racks)`,
    moduleNominalMw,
    moduleOuterDimensionsM:
      cfg.inspectionScope === 'single_container'
        ? '12.2 m (L) × 3.8 m (W) × 3.85 m (H) — Class 3 Semi-Low-Bed Highway Shippable'
        : `${fac.dlcHall.lengthM} m × ${fac.dlcHall.widthM} m × ${fac.dlcHall.clearHeightM} m Clear Height`,
    moduleWeightLoadedTons: Number((18 + racksPerUnit * (kwPerRack >= 220 ? 1.65 : 1.25)).toFixed(1)),
    structuralFrameSpec:
      'Welded IS 2062 E350 / Corten-A heavy structural steel moment frame with corner ISO twist-lock castings & forklift/crane lifting lugs.',
    wallRoofPanelSpec:
      cfg.containerPanelType === 'rockwool_ei120'
        ? '120 mm High-Density Rockwool Insulated Sandwich Panels (120 kg/m³ core, U = 0.28 W/m²K, non-combustible).'
        : '100 mm PIR/PUF Insulated Composite Panels (42 kg/m³ core, U = 0.22 W/m²K, B-s1,d0 flame-retardant).',
    fireResistanceRating:
      cfg.containerPanelType === 'rockwool_ei120'
        ? 'EI120 (2-Hour Structural & Thermal Fire Barrier) + Intumescent Cable Transit Seals'
        : 'EI60 (1-Hour Fire Rated) + Intumescent Penetration Collars',
    ingressProtection: 'IP55 / NEMA 3R Weatherproof Envelope with C4-H Anti-Corrosion Marine Epoxy Coat',
    seismicDesignSpec: `${siteEval.siteProfile.seismicZone} — IS 1893 Seismic Bracing & M16 Base Anchors + Rack Seismic Tie-Down Kits`,
    windAndRainRoofSpec:
      '2.5° Tropical Monsoon Double-Seam Shed Roof (180 km/h gust wind load, perimeter guttering & concealed downspouts)',
    acousticAttenuationDba: `Configured Acoustic Shield: ${cfg.acousticShieldTier === 'full_shield_55dba' ? 'Full 4.5m Perimeter Barrier Wall (≤ 55 dBA)' : cfg.acousticShieldTier === 'enhanced_65dba' ? 'Enhanced Acoustic Louvers & Pump Isolators (≤ 65 dBA)' : 'Standard Industrial (≤ 75 dBA)'}`,
    plinthFoundationSpec: `Elevated RCC Plinth +${cfg.plinthElevationMm} mm above FGL (Monsoon flood clearance, concrete piers & galvanized maintenance catwalk + ramp)`,
    falseFloorSpec:
      cfg.raisedFloorHeightMm > 0
        ? `${cfg.raisedFloorHeightMm} mm Heavy-Duty Bolted Stringer Raised Floor — 600×600 mm Steel-Encapsulated Calcium Sulphate Tiles (2,000 kg/m² UDL / 1,800 kg rolling dolly rated)`
        : 'Slab-on-Grade Direct Mount (0 mm raised floor — all power & SS316 hydronic headers routed overhead)',
    underFloorPlenumSpec:
      cfg.raisedFloorHeightMm > 0
        ? `${cfg.raisedFloorHeightMm} mm Under-Floor Utility Plenum housing insulated SS316 Supply (${cfg.dlcSupplyTempC}°C) & Return (${cfg.dlcSupplyTempC + cfg.dlcDeltaTC}°C) Headers (${headerPipeDnLabel}), EPDM branch quick-disconnect whips, stainless drip trays & continuous ${leakDetectionRopeMeters} m addressable leak-detection rope.`
        : 'No under-floor plenum (overhead hydronic manifold headers with secondary catch trays above hot aisle).',
    overheadTraySegregationSpec:
      '3-Tier Segregated Overhead Containment: Top = 415V Dual A+B Aluminum Busway (0.3 m separation), Mid = Fiber Raceway (Yellow Armored SMF), Bottom = Copper DAC/AEC & OOB Cat6A Basket Trays.',
    fireSuppressionSpec:
      'VESDA-E Laser Aspirating Early Smoke Detection + Clean Agent Novec 1230 (FK-5-1-12) Dual-Zone Cylinders (10s discharge, auto damper shutoff).',
    bmsEpmsSpec:
      'Dual-Redundant Modbus/BACnet BMS + EPMS Gateways monitoring every rPDU, CDU ΔP/ΔT, leak rope zone, VESDA & DG fuel level.',
    racksPerInspectedUnit: racksPerUnit,
    floorLoadKgPerM2: slabKgPerM2,
  };

  // =========================================================================
  // 4. CLOSED-LOOP BOTTOM-UP PUE & GPU REINVESTMENT VS PLANT DOWNSIZING
  // =========================================================================
  // =========================================================================
  // 3C. OPTIONAL ACOUSTIC SHIELD & BOUNDARY NOISE MITIGATION MODEL
  // =========================================================================
  // Unmitigated combined yard source @ 10m scales logarithmically with cooler & DG count (~74–82 dBA)
  const unmitigatedSourceDba = Number(
    (73.5 + Math.min(8.5, Math.log10(Math.max(1, coolingPlantUnitCount + dgTotal)) * 7.2)).toFixed(1)
  );
  const acousticMap: Record<
    AcousticShieldTierId,
    {
      label: string;
      attenuationDb: number;
      puePenalty: number;
      yardAdderPct: number;
      capexIdxPct: number;
      wall: boolean;
      wallSpec: string;
      eqSpec: string;
    }
  > = {
    standard_75dba: {
      label: 'Standard Industrial (No Acoustic Shield)',
      attenuationDb: 0,
      puePenalty: 0,
      yardAdderPct: 0,
      capexIdxPct: 0,
      wall: false,
      wallSpec: 'None (Open MEP utility yard perimeter fence)',
      eqSpec: 'Standard OEM DG weather canopies & standard-RPM cooler fans (~75–81 dBA @ 10m).',
    },
    enhanced_65dba: {
      label: 'Enhanced Acoustic Package (≤ 65 dBA Commercial/Campus)',
      attenuationDb: 13.5,
      puePenalty: 0.003,
      yardAdderPct: 3,
      capexIdxPct: 2.5,
      wall: false,
      wallSpec: 'Acoustic intake/exhaust splitter louvers on containers & partial equipment screens',
      eqSpec: 'Low-RPM EC cooler fans, perforated mineral-wool container liners, floating anti-vibration spring isolators under water pumps & residential-grade DG silencers.',
    },
    full_shield_55dba: {
      label: 'Full Acoustic Shield Wall & Night-Quiet Enclosure (≤ 55 dBA Urban/Eco-Zone)',
      attenuationDb: 24.0,
      puePenalty: 0.007,
      yardAdderPct: 10,
      capexIdxPct: 6.5,
      wall: true,
      wallSpec: '4.5 m High Perimeter Acoustic Barrier Shield Wall (Perforated Galvanized Steel + 150 mm High-Density Rockwool Panels, STC 38+) enclosing Outdoor Cooling & DG Yard',
      eqSpec: 'Oversized low-noise night-mode cooler bank (≤ 600 RPM), double-stage hospital-grade DG exhaust mufflers, acoustic intake louvers & floating inertia pump bases.',
    },
  };
  const acSpec = acousticMap[cfg.acousticShieldTier] ?? acousticMap.enhanced_65dba;
  const boundaryDbaAt10m = Number(Math.max(46, unmitigatedSourceDba - acSpec.attenuationDb).toFixed(1));
  const acousticCompliant = boundaryDbaAt10m <= cfg.boundaryNoiseLimitDba;

  const acoustic: AcousticEngineeringResult = {
    tierLabel: acSpec.label,
    unmitigatedSourceDba,
    attenuationDb: acSpec.attenuationDb,
    boundaryDbaAt10m,
    boundaryLimitDba: cfg.boundaryNoiseLimitDba,
    compliant: acousticCompliant,
    acousticPuePenalty: acSpec.puePenalty,
    yardFootprintAdderPct: acSpec.yardAdderPct,
    acousticCapexIndexPct: acSpec.capexIdxPct,
    hasPerimeterBarrierWall: acSpec.wall,
    barrierWallSpec: acSpec.wallSpec,
    equipmentMitigationSpec: acSpec.eqSpec,
  };

  const bottomUpEngineeredPue = Number(
    (1 + electricalPueContribution + coolingPueContribution + lightingBmsPue + acSpec.puePenalty).toFixed(3)
  );
  const pueDelta = Number((bottomUpEngineeredPue - assumedPue).toFixed(3));
  const assumedGrossItKw = Math.round((facilityBudgetMw * 1000) / Math.max(1.01, assumedPue));
  const engineeredGrossItKw = Math.round(
    (facilityBudgetMw * 1000) / Math.max(1.01, bottomUpEngineeredPue)
  );
  const savedItPowerKw = engineeredGrossItKw - assumedGrossItKw; // positive = EXTRA IT kW freed up!
  const slaFactor = 1 - (params.intakeLedger?.slaAllowancePct ?? 10) / 100;
  const savedComputeNetKw = Math.round(savedItPowerKw * slaFactor);
  const potentialExtraRacks =
    savedComputeNetKw > 0 ? Math.floor(savedComputeNetKw / Math.max(1, kwPerRack)) : 0;
  const potentialExtraGpus = potentialExtraRacks * gpusPerRack;

  const downsizedFacilityMwIfGpusFixed = Number(
    ((assumedGrossItKw * bottomUpEngineeredPue) / 1000).toFixed(2)
  );
  const savedFacilityMwIfGpusFixed = Number(
    (facilityBudgetMw - downsizedFacilityMwIfGpusFixed).toFixed(2)
  );

  const reinvestmentRecommendation =
    savedItPowerKw >= 120
      ? `Engineered PUE (${bottomUpEngineeredPue}) beats assumed PUE (${assumedPue}) — freeing +${savedItPowerKw.toLocaleString()} kW Gross IT power! You can EITHER reinvest into +${potentialExtraRacks} compute rack(s) (+${potentialExtraGpus.toLocaleString()} GPUs) OR keep GPU count fixed and downsize Utility/DG/Cooling plant by ${savedFacilityMwIfGpusFixed} MW (down to ${downsizedFacilityMwIfGpusFixed} MW).`
      : savedItPowerKw <= -120
        ? `Warning: Engineered PUE (${bottomUpEngineeredPue}) exceeds assumed PUE (${assumedPue}) by ${Math.abs(pueDelta).toFixed(3)}, creating a ${Math.abs(savedItPowerKw).toLocaleString()} kW IT power deficit. Either optimize Cooling/UPS (switch to Adiabatic W40 + 4-to-3 UPS) or increase facility intake to ${downsizedFacilityMwIfGpusFixed} MW.`
        : `Engineered PUE (${bottomUpEngineeredPue}) tracks tightly within ±0.02 of assumed PUE (${assumedPue}) — compute and MEP envelopes are well-balanced.`;

  // =========================================================================
  // 5. PROACTIVE CROSS-DOMAIN INCONSISTENCY ADVISOR (Agents Flag & Ask User!)
  // =========================================================================
  const inconsistencies: CrossDomainInconsistencyItem[] = [];

  if (Math.abs(pueDelta) >= 0.02) {
    inconsistencies.push({
      id: 'inc-pue-divergence',
      severity: savedItPowerKw < 0 ? 'critical' : 'advisory',
      domainPair: 'MDC Thermal/Power ↔ Compute Sizing',
      title: `PUE Divergence: Assumed ${assumedPue} vs. Engineered ${bottomUpEngineeredPue}`,
      detail: reinvestmentRecommendation,
      questionForUser:
        savedItPowerKw > 0
          ? `Do you want Arjun to reinvest the freed +${savedItPowerKw} kW into +${potentialExtraRacks} rack(s) (+${potentialExtraGpus} GPUs), or should Siddharth downsize the facility plant to ${downsizedFacilityMwIfGpusFixed} MW to save CapEx?`
          : `Should Siddharth switch cooling/UPS to cut PUE back to ${assumedPue}, or should we expand facility utility power to ${downsizedFacilityMwIfGpusFixed} MW?`,
      ownerAgentId: 'role_7_mdc',
    });
  }

  if (ambientExceedsDryCoolerCeiling) {
    inconsistencies.push({
      id: 'inc-dry-cooler-ambient',
      severity: 'critical',
      domainPair: 'Site ASHRAE Climate ↔ Heat Rejection Plant',
      title: `Dry Cooler Approach Violation (${dryBulbC}°C Ambient vs. ${cfg.dlcSupplyTempC}°C DLC Supply)`,
      detail: `${siteEval.siteProfile.displayName} peaks at ${dryBulbC}°C dry-bulb, leaving < 4°C approach margin for pure Dry Coolers at W${cfg.dlcSupplyTempC}. Cooling parasitics spike and thermal throttling risk rises during summer afternoons.`,
      questionForUser:
        'Should Siddharth switch heat rejection to Adiabatic Coolers (utilizing wet-bulb cooling) or Free-Cooling Trim Chillers for summer peak hours?',
      ownerAgentId: 'role_7_mdc',
    });
  }

  if (!isMdc && slabKgPerM2 > 1500) {
    inconsistencies.push({
      id: 'inc-bnm-slab-load',
      severity: 'critical',
      domainPair: 'Compute Rack Weight (265 kW) ↔ BnM Structural Slab',
      title: `Heavy ${kwPerRack} kW Liquid Rack Load (${slabKgPerM2} kg/m²) Exceeds Standard 1,500 kg/m² BnM Floor`,
      detail:
        'Filled 265 kW DLC racks (~1,650 kg with coolant & manifolds) exceed typical commercial Brick & Mortar slab ratings without load-spreader steel frames or ground-floor RCC plinth reinforcement.',
      questionForUser:
        'Can we confirm ground-floor RCC slab reinforcement (≥ 2,000 kg/m²) with the building owner, or switch to factory-reinforced MDC Containers?',
      ownerAgentId: 'role_7_mdc',
    });
  }

  if (!acousticCompliant) {
    inconsistencies.push({
      id: 'inc-acoustic-boundary',
      severity: 'critical',
      domainPair: 'Site Noise Compliance ↔ MDC Acoustic Shield',
      title: `Boundary Noise (${boundaryDbaAt10m} dBA @ 10m) Exceeds Site Limit (${cfg.boundaryNoiseLimitDba} dBA)`,
      detail: `Combined outdoor cooling fans, DGs & primary pumps emit ~${unmitigatedSourceDba} dBA unmitigated; current mitigation leaves ${boundaryDbaAt10m} dBA at 10m boundary.`,
      questionForUser:
        cfg.boundaryNoiseLimitDba <= 55
          ? 'Should Siddharth enable the Full 4.5m Perimeter Acoustic Shield Wall (≤ 55 dBA, +0.007 PUE, +10% yard footprint)?'
          : 'Should Siddharth upgrade to the Enhanced Acoustic Package (≤ 65 dBA) or Full Acoustic Shield Wall?',
      ownerAgentId: 'role_7_mdc',
    });
  }

  if (cfg.uptimeTier === 'tier_4' || cfg.electricalRedundancy === '2n') {
    inconsistencies.push({
      id: 'inc-tier4-ai-capex',
      severity: 'advisory',
      domainPair: 'Electrical Tier IV (2N) ↔ AI Workload Economics',
      title: 'Tier IV / 2N Electrical Redundancy Adds ~26% Electrical CapEx & +0.015 PUE',
      detail:
        'AI training and inference workloads already achieve application-level checkpointing and rail failover; full 2N double-bus UPS runs each side below 45% load, reducing efficiency and adding significant transformer/switchgear CapEx.',
      questionForUser:
        'Is Tier IV (2N) strictly mandated by the RFP, or would you like to optimize to Tier III 4-to-3 Distributed Catcher for ~18% lower electrical CapEx and better PUE?',
      ownerAgentId: 'role_7_mdc',
    });
  }

  if (params.topologyPlan && isMdc) {
    const unitCount = params.topologyPlan.units.length;
    if (unitCount >= 2 && racksPerUnit < (params.topologyPlan.units[0]?.rackCount ?? 0)) {
      inconsistencies.push({
        id: 'inc-pod-container-split',
        severity: 'advisory',
        domainPair: 'Network Pod / DF+ Cell ↔ MDC Container Boundary',
        title: `${params.topologyPlan.units[0]?.shortLabel} (${params.topologyPlan.units[0]?.rackCount} Racks) Exceeds Single ${racksPerUnit}-Rack MDC Bay`,
        detail:
          'Splitting a single Pod or Dragonfly+ Cell across non-mated containers pushes high-count Host↔L1 links over outdoor IP67 optical bridges instead of short interior copper DAC/AEC.',
        questionForUser:
          'Should Vikram align the Pod/Cell size to match 1 MDC container bay, or keep MDC Mated Multi-Module sidewall-joined bays so interior overhead trays stay continuous?',
        ownerAgentId: 'role_6b_network',
      });
    }
  }

  const upsModuleBrickKw = upsUnitRatingKva >= 1000 ? 100 : 50;
  const bricksPerFrame = Math.max(4, Math.ceil(upsUnitRatingKva / upsModuleBrickKw));
  const upsInternalModulesPerFrame =
    cfg.upsArchitecture === 'rotary_drups'
      ? `Rotary Kinetic Flywheel + Synchronous Alternator (${upsUnitRatingKva} kVA integrated frame)`
      : `${bricksPerFrame}+1 Hot-Swap ${upsModuleBrickKw} kW IGBT Modular Bricks per Frame`;
  const upsInputPfAndThdi = '≥ 0.99 Input PF · < 3% THDi (IGBT Active Front-End Rectifier)';
  const upsBypassTopology =
    'Dual Static Transfer Bypass (0 ms) + Key-Interlocked External Wrap-Around Maintenance Bypass Breaker (MBB)';
  const batteryDcBusVoltageV = cfg.batteryChemistry === 'li_ion' ? 512 : 480;
  const batterySafetyAndVentilation =
    cfg.batteryChemistry === 'li_ion'
      ? 'UL 9540A Tested Li-Ion LFP Racks · Rack-Level BMS + Off-Gas Early Thermal Runaway Detection + Dedicated Exhaust'
      : 'VRLA AGM Battery Strings · Hydrogen Gas Sensor + 6 ACH Mechanical Exhaust + Acid Spill Containment';
  const upsRoomHeatRejectionKw = Math.round(criticalItLoadKw * ((100 - upsEfficiencyPct) / 100));
  const upsRoomDedicatedCracCount = Math.max(2, Math.ceil(upsRoomHeatRejectionKw / 120) + 1);

  const hallAreaM2 = Math.max(120, Math.round(fac.dlcHall.lengthM * fac.dlcHall.widthM + (fac.acHall.lengthM * fac.acHall.widthM * 0.5)));
  const protectedVolumeM3 = Math.round(hallAreaM2 * Math.max(3.5, fac.dlcHall.clearHeightM));
  const vesdaDetectorCount = Math.max(2, Math.ceil(hallAreaM2 / 180) + 1);
  const vesdaCapillaryPoints = Math.max(24, totalItRacks * 2 + 12);
  const cleanAgentDesignConcPct = 5.6;
  const cleanAgentMassKg = Math.round(protectedVolumeM3 * 0.78 * 1.1);
  const cleanAgentCylinderUnitKg = 80;
  const cleanAgentCylinderCount = Math.max(2, Math.ceil(cleanAgentMassKg / cleanAgentCylinderUnitKg));
  const leakRopeZoneCount = Math.max(2, Math.ceil(totalComputeRacks / 8));
  const tempHumiditySensorCount = Math.max(12, Math.ceil(totalItRacks / 2) + 8);
  const epmsMeteredPoints = totalItRacks * 2 + txTotal + dgTotal + upsTotal + acbIncomerCount;
  const ibmsTotalIoPoints =
    epmsMeteredPoints * 6 +
    totalComputeRacks * 4 +
    (primaryPumpDutyCount + primaryPumpStandbyCount) * 8 +
    coolingPlantUnitCount * 6 +
    vesdaDetectorCount * 10 +
    tempHumiditySensorCount * 2 +
    leakRopeZoneCount * 4;
  const cctvCameraCount = Math.max(10, Math.ceil(totalItRacks / 5) + 8);
  const accessControlDoors = Math.max(4, (isMdc ? Math.ceil(totalComputeRacks / 8) + 2 : 4) + 2);

  const fireAndIbms: FireAndIbmsEngineeringResult = {
    protectedVolumeM3,
    vesdaDetectorCount,
    vesdaCapillaryPoints,
    vesdaZoneCoverage: `3-Level Aspirating Network: Ceiling Void + Cold/Hot Aisle Returns + ${cfg.raisedFloorHeightMm > 0 ? `${cfg.raisedFloorHeightMm}mm Under-Floor Plenum` : 'Cable Tray Void'} + Electrical/UPS Room`,
    cleanAgentName: 'Novec 1230 (FK-5-1-12) Clean Agent (Zero ODP · Safe for Energized GPUs)',
    cleanAgentDesignConcPct,
    cleanAgentMassKg,
    cleanAgentCylinderCount,
    cleanAgentCylinderUnitKg,
    dischargeAndInterlockSpec:
      'Cross-Zoned VESDA Fire-2 + Point Smoke Detection → 30s Pre-Discharge Alarm → 10s Total-Flooding Discharge + Auto Motorized Fire-Damper Shutoff & Pressure-Relief Vents',
    ibmsTotalIoPoints,
    ibmsGatewaySpec:
      'Dual-Redundant HA IBMS/DCIM Servers (BACnet/IP + Modbus TCP + SNMPv3 + Redfish) with OpenTelemetry & Air-Gapped OOB Integration',
    epmsMeteredPoints,
    tempHumiditySensorCount,
    leakRopeZoneCount,
    cctvCameraCount,
    accessControlDoors,
    securityEnvelopeSpec:
      '2FA Biometric + RFID Mantrap Access Control · Perimeter & Aisle 4K PoE CCTV (90-Day NVR Retention) · Cabinet-Level Electronic Rack Locks',
  };

  return {
    config: cfg,
    electrical: {
      uptimeTierLabel,
      redundancyLabel,
      totalFacilityDemandKva,
      criticalItLoadKw,
      htFeederAmps,
      htSwitchgearSummary: `${cfg.htVoltageKv} kV Dual-Feeder GIS/VCB Ring Main Unit (${htFeederAmps} A) + Metering & Protection Relay Panel`,
      transformerRatingKva: txRatingKva,
      transformerCountActive: txActive,
      transformerCountTotal: txTotal,
      mainLtPccAmpRating,
      acbIncomerCount,
      atsSyncPanelCount,
      dgUnitRatingKva,
      dgCountActive: dgActive,
      dgCountTotal: dgTotal,
      dieselBurnLitersPerHour,
      dieselBulkStockLiters,
      dieselTankUnitLiters,
      dieselBulkTankCount,
      dieselDayTankLitersEach,
      dieselPesoBundAreaM2,
      upsUnitRatingKva,
      upsCountActive: upsActive,
      upsCountTotal: upsTotal,
      upsEfficiencyPct,
      batteryEnergyKwh,
      batteryCabinetCount,
      distributionSummary:
        cfg.powerDistribution === 'overhead_busway'
          ? 'Dual A+B 415V Overhead Aluminum Busways (800A/1000A) with Hot-Swappable Tap-Off Boxes'
          : 'Dedicated Floor RPP Panels + Under-Floor Armored Whips + Rack Static Transfer Switches (STS)',
      dualRpduCount: totalItRacks * 2,
      electricalLossPct,
      electricalPueContribution,
      electricalCapexIndexPct,
      upsModuleBrickKw,
      upsInternalModulesPerFrame,
      upsInputPfAndThdi,
      upsBypassTopology,
      batteryDcBusVoltageV,
      batterySafetyAndVentilation,
      upsRoomHeatRejectionKw,
      upsRoomDedicatedCracCount,
    },
    thermal: {
      plantLabel,
      totalHeatRejectionKw,
      dlcLiquidHeatKw,
      airSensibleResidualKw,
      secondaryFlowLpmPerRack,
      totalPrimaryFlowM3PerHr: primaryFlowM3PerHr,
      primaryPumpDutyCount,
      primaryPumpStandbyCount,
      primaryPumpUnitM3PerHr: pumpUnitM3PerHr,
      primaryPumpHeadBar,
      primaryPumpMotorKwTotal,
      bufferTankLiters,
      bufferRideThroughMin,
      dailyWaterMakeupM3,
      makeupWaterStorageM3,
      makeupWaterTankCount,
      makeupWaterTankUnitM3,
      headerPipeDnLabel,
      headerPipeMaterial: 'SS316L Orbital-Welded Primary Headers (Insulated Closed-Cell Armaflex)',
      pipeVelocityMps,
      glycolSolutionLiters,
      filtrationSpec: '25 µm Dual-Bag Side-Stream Filtration + Magnetic Strainer + Auto Air-Separator',
      leakDetectionRopeMeters,
      coolingPlantUnitCount,
      coolingPlantUnitKw,
      coolingParasiticKw,
      coolingPueContribution,
      ambientExceedsDryCoolerCeiling,
    },
    container,
    fireAndIbms,
    acoustic,
    pueFeedback: {
      assumedContractualPue: assumedPue,
      bottomUpEngineeredPue,
      pueDelta,
      facilityPowerBudgetMw: facilityBudgetMw,
      assumedGrossItKw,
      engineeredGrossItKw,
      savedItPowerKw,
      potentialExtraRacks,
      potentialExtraGpus,
      downsizedFacilityMwIfGpusFixed,
      savedFacilityMwIfGpusFixed,
      reinvestmentRecommendation,
    },
    inconsistencies,
    siteDisplayName: siteEval.siteProfile.displayName,
    designDryBulbC: dryBulbC,
    designWetBulbC: wetBulbC,
    seismicZone: siteEval.siteProfile.seismicZone,
    headlineSummary: `${uptimeTierLabel.split('(')[0].trim()} · ${txTotal}×${txRatingKva}kVA Tx · ${dgTotal}×${dgUnitRatingKva}kVA DG (${(dieselBulkStockLiters / 1000).toFixed(0)}k L Diesel/${cfg.dieselAutonomyHours}h) · ${upsTotal}×${upsUnitRatingKva}kVA UPS · ${primaryPumpDutyCount}+${primaryPumpStandbyCount} Water Pumps (${primaryFlowM3PerHr} m³/h, ${headerPipeDnLabel}, ${makeupWaterStorageM3} m³ Tanks) · Eng. PUE ${bottomUpEngineeredPue}`,
  };
}

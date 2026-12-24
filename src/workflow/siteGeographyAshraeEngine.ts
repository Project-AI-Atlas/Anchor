import type { AiFactoryIntakeLedger, CalculationStepRow } from './calculationLedger';
import { evaluateCalculationLedger } from './calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  type NetworkFabricDesignInput,
} from './networkFabricEngine';
import { getInRackSwitchCascadeImpact, type PhysicalFacilityModel } from './physicalFacilityModel';
import { getPlaybookRuleValue, type AnchorPlaybookSet } from './playbooksEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type CoolingPlantArchitecture =
  | 'w40_dry_cooler_adiabatic'
  | 'w30_hybrid_chiller'
  | 'full_mechanical_chiller';

export type ElectricalRedundancyTopology =
  | 'n_plus_1'
  | 'two_n'
  | 'distributed_4_to_3';

export interface MonthlyClimateBin {
  month: string;
  minC: number;
  avgC: number;
  peakDryBulbC: number;
  wetBulbC: number;
  relHumidityPct: number;
}

export interface SiteClimateProfile {
  siteKey: string;
  displayName: string;
  regionLabel: string;
  aliases: string[];
  elevationMeters: number;
  airDensityFactor: number;
  seismicZone: 'Zone II' | 'Zone III' | 'Zone IV' | 'Zone V';
  ashraeDesign04DryBulbC: number;
  ashraeDesign04WetBulbC: number;
  ashraeDesign10DryBulbC: number;
  ashraeDesign20DryBulbC: number;
  annualMeanTempC: number;
  waterAvailability: 'abundant' | 'moderate' | 'scarce';
  monsoonRainNote: string;
  industrialTariffInrPerKwh: number;
  monthlyBins: MonthlyClimateBin[];
}

export interface SiteMdcDesignInput {
  coolingPlant: CoolingPlantArchitecture;
  electricalRedundancy: ElectricalRedundancyTopology;
  overrideElevationMeters?: number | null;
  overrideDesignDryBulbC?: number | null;
  overrideDesignWetBulbC?: number | null;
  overrideTariffInrPerKwh?: number | null;
  switchesAirCooled: boolean;
  pueDecisionStatus: 'pending_review' | 'keep_contractual' | 'adopted_engineered';
}

export interface SiteThermalPueEvaluation {
  siteProfile: SiteClimateProfile;
  isMatchedSiteDb: boolean;
  effectiveElevationMeters: number;
  effectiveAirDensityFactor: number;
  effectiveDesignDryBulbC: number;
  effectiveDesignWetBulbC: number;
  effectiveTariffInrPerKwh: number;
  freeCoolingHoursPct: number;
  adiabaticTrimHoursPct: number;
  mechanicalChillerHoursPct: number;
  dlcLiquidItKw: number;
  airCooledItKw: number;
  totalActiveItKw: number;
  dlcCoolingParasiticKw: number;
  acCoolingParasiticKw: number;
  electricalLossKw: number;
  lightingAndAuxKw: number;
  totalParasiticOverheadKw: number;
  engineeredAnnualPue: number;
  engineeredPeakSummerPue: number;
  contractualTargetPue: number | null;
  pueDeltaFromTarget: number | null;
  pueDriftExceedsThreshold: boolean;
  racksAtContractualPue: number | null;
  racksAtEngineeredPue: number | null;
  rackDeltaAtEngineeredPue: number | null;
  gpuDeltaAtEngineeredPue: number | null;
  facilityPowerBreachKw: number;
  estimatedAnnualPowerCostInrCr: number;
  seismicDesignFlag: string;
  recommendationHeadline: string;
  calculationSteps: CalculationStepRow[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildBins(
  peaks: number[],
  avgs: number[],
  mins: number[],
  wbs: number[],
  rhs: number[]
): MonthlyClimateBin[] {
  return MONTHS.map((m, i) => ({
    month: m,
    minC: mins[i],
    avgC: avgs[i],
    peakDryBulbC: peaks[i],
    wetBulbC: wbs[i],
    relHumidityPct: rhs[i],
  }));
}

export const SITE_CLIMATE_CATALOG: SiteClimateProfile[] = [
  {
    siteKey: 'dharamshala_hp',
    displayName: 'Dharamshala, Himachal Pradesh',
    regionLabel: 'Western Himalayas · Cool Sub-Tropical Highland',
    aliases: ['dharamshala', 'dharamsala', 'himachal', 'kangra', 'haice'],
    elevationMeters: 1457,
    airDensityFactor: 0.85,
    seismicZone: 'Zone V',
    ashraeDesign04DryBulbC: 34.2,
    ashraeDesign04WetBulbC: 23.6,
    ashraeDesign10DryBulbC: 32.5,
    ashraeDesign20DryBulbC: 30.8,
    annualMeanTempC: 18.8,
    waterAvailability: 'abundant',
    monsoonRainNote: 'Heavy monsoon (>2,900 mm/yr): elevated civil plinth + sloped storm shedding mandatory.',
    industrialTariffInrPerKwh: 5.4,
    monthlyBins: buildBins(
      [17, 19, 24, 29, 34, 34, 29, 28, 28, 26, 22, 18],
      [10, 12, 16, 21, 25, 26, 23, 22, 21, 18, 14, 11],
      [5, 7, 10, 15, 19, 21, 19, 19, 17, 13, 9, 6],
      [11, 12, 15, 18, 21, 24, 23, 23, 21, 17, 14, 11],
      [62, 60, 55, 48, 46, 62, 85, 88, 78, 60, 58, 60]
    ),
  },
  {
    siteKey: 'shimla_hp',
    displayName: 'Shimla, Himachal Pradesh',
    regionLabel: 'Himalayan Ridge · Alpine Cool',
    aliases: ['shimla', 'solan', 'mandi'],
    elevationMeters: 2206,
    airDensityFactor: 0.78,
    seismicZone: 'Zone IV',
    ashraeDesign04DryBulbC: 28.4,
    ashraeDesign04WetBulbC: 20.2,
    ashraeDesign10DryBulbC: 26.8,
    ashraeDesign20DryBulbC: 25.1,
    annualMeanTempC: 14.1,
    waterAvailability: 'abundant',
    monsoonRainNote: 'Winter snow-load roof bracing + freeze-protected glycol W40 loop required.',
    industrialTariffInrPerKwh: 5.4,
    monthlyBins: buildBins(
      [11, 13, 18, 23, 28, 28, 24, 23, 22, 20, 17, 13],
      [6, 7, 11, 16, 20, 21, 19, 18, 17, 14, 11, 7],
      [1, 2, 6, 10, 14, 16, 15, 15, 13, 10, 6, 3],
      [7, 8, 11, 14, 17, 20, 19, 19, 17, 13, 10, 8],
      [65, 62, 56, 48, 46, 64, 86, 89, 78, 58, 56, 62]
    ),
  },
  {
    siteKey: 'mumbai_mh',
    displayName: 'Mumbai / Navi Mumbai / Thane',
    regionLabel: 'Konkan Coast · Hot & Humid Marine',
    aliases: ['mumbai', 'navi mumbai', 'thane', 'airoli', 'mahape', 'powai'],
    elevationMeters: 14,
    airDensityFactor: 1.0,
    seismicZone: 'Zone III',
    ashraeDesign04DryBulbC: 37.2,
    ashraeDesign04WetBulbC: 29.1,
    ashraeDesign10DryBulbC: 35.8,
    ashraeDesign20DryBulbC: 34.9,
    annualMeanTempC: 28.1,
    waterAvailability: 'moderate',
    monsoonRainNote: 'Marine salt-spray C5-M anti-corrosion coils + high-plinth flood resilience required.',
    industrialTariffInrPerKwh: 8.9,
    monthlyBins: buildBins(
      [32, 33, 35, 36, 37, 35, 32, 31, 32, 35, 35, 33],
      [25, 26, 28, 30, 31, 30, 28, 28, 28, 29, 28, 26],
      [18, 19, 22, 25, 27, 26, 25, 25, 25, 24, 22, 19],
      [22, 23, 25, 27, 29, 28, 27, 27, 27, 26, 24, 22],
      [62, 61, 65, 70, 74, 83, 88, 87, 83, 73, 66, 63]
    ),
  },
  {
    siteKey: 'chennai_tn',
    displayName: 'Chennai, Tamil Nadu',
    regionLabel: 'Coromandel Coast · Tropical Hot & Humid',
    aliases: ['chennai', 'sriperumbudur', 'siruseri', 'ambattur'],
    elevationMeters: 16,
    airDensityFactor: 1.0,
    seismicZone: 'Zone III',
    ashraeDesign04DryBulbC: 40.8,
    ashraeDesign04WetBulbC: 29.6,
    ashraeDesign10DryBulbC: 39.2,
    ashraeDesign20DryBulbC: 38.0,
    annualMeanTempC: 29.5,
    waterAvailability: 'scarce',
    monsoonRainNote: 'High ambient WB + coastal cyclone wind rating (50 m/s); closed-loop dry/chiller trim preferred.',
    industrialTariffInrPerKwh: 8.2,
    monthlyBins: buildBins(
      [31, 33, 35, 38, 41, 40, 38, 37, 36, 34, 32, 31],
      [25, 27, 29, 31, 33, 33, 31, 31, 30, 29, 27, 26],
      [21, 22, 24, 27, 28, 28, 26, 26, 25, 25, 23, 21],
      [23, 24, 26, 28, 30, 29, 28, 28, 28, 27, 26, 24],
      [72, 68, 66, 68, 65, 62, 66, 69, 73, 79, 81, 76]
    ),
  },
  {
    siteKey: 'bengaluru_ka',
    displayName: 'Bengaluru, Karnataka',
    regionLabel: 'Deccan Plateau · Mild Highland',
    aliases: ['bengaluru', 'bangalore', 'whitefield', 'electronic city'],
    elevationMeters: 920,
    airDensityFactor: 0.9,
    seismicZone: 'Zone II',
    ashraeDesign04DryBulbC: 35.8,
    ashraeDesign04WetBulbC: 23.4,
    ashraeDesign10DryBulbC: 34.4,
    ashraeDesign20DryBulbC: 33.1,
    annualMeanTempC: 24.0,
    waterAvailability: 'scarce',
    monsoonRainNote: 'High W40 dry-cooler free-cooling hours (~84%); zero-water closed-loop preferred.',
    industrialTariffInrPerKwh: 8.1,
    monthlyBins: buildBins(
      [29, 32, 35, 36, 35, 31, 29, 29, 30, 29, 28, 28],
      [22, 24, 27, 28, 27, 25, 24, 24, 24, 23, 22, 21],
      [15, 17, 20, 22, 21, 20, 19, 19, 19, 19, 17, 16],
      [18, 19, 21, 23, 23, 22, 21, 21, 22, 21, 20, 19],
      [58, 50, 46, 52, 62, 73, 77, 77, 75, 73, 69, 64]
    ),
  },
  {
    siteKey: 'hyderabad_ts',
    displayName: 'Hyderabad, Telangana',
    regionLabel: 'Deccan Plateau · Semi-Arid',
    aliases: ['hyderabad', 'gachibowli', 'shamshabad'],
    elevationMeters: 542,
    airDensityFactor: 0.94,
    seismicZone: 'Zone II',
    ashraeDesign04DryBulbC: 41.6,
    ashraeDesign04WetBulbC: 25.4,
    ashraeDesign10DryBulbC: 40.1,
    ashraeDesign20DryBulbC: 38.8,
    annualMeanTempC: 26.8,
    waterAvailability: 'moderate',
    monsoonRainNote: 'Hot dry summer peaks (Apr-May); strong adiabatic efficiency when WB stays <=25C.',
    industrialTariffInrPerKwh: 7.9,
    monthlyBins: buildBins(
      [30, 33, 37, 40, 42, 37, 32, 31, 32, 32, 30, 29],
      [23, 25, 29, 32, 34, 30, 27, 26, 27, 26, 24, 22],
      [15, 18, 21, 25, 27, 24, 23, 22, 22, 20, 17, 15],
      [18, 19, 21, 23, 25, 25, 24, 24, 24, 22, 20, 18],
      [56, 48, 40, 38, 38, 60, 74, 76, 74, 65, 60, 58]
    ),
  },
  {
    siteKey: 'guwahati_as',
    displayName: 'Guwahati, Assam',
    regionLabel: 'Brahmaputra Valley · Humid Sub-Tropical',
    aliases: ['guwahati', 'assam', 'amtron', 'dispur', 'northeast'],
    elevationMeters: 55,
    airDensityFactor: 0.99,
    seismicZone: 'Zone V',
    ashraeDesign04DryBulbC: 36.4,
    ashraeDesign04WetBulbC: 28.4,
    ashraeDesign10DryBulbC: 35.1,
    ashraeDesign20DryBulbC: 33.8,
    annualMeanTempC: 24.8,
    waterAvailability: 'abundant',
    monsoonRainNote: 'Seismic Zone V + flood-elevated civil plinth + heavy monsoon drainage mandatory.',
    industrialTariffInrPerKwh: 7.4,
    monthlyBins: buildBins(
      [24, 27, 31, 33, 34, 35, 36, 36, 34, 32, 29, 25],
      [18, 20, 24, 26, 28, 29, 29, 29, 28, 26, 22, 19],
      [11, 13, 17, 20, 23, 25, 26, 26, 25, 21, 16, 12],
      [16, 18, 21, 24, 26, 28, 28, 28, 27, 24, 20, 17],
      [78, 70, 65, 72, 78, 84, 86, 85, 84, 80, 78, 79]
    ),
  },
  {
    siteKey: 'delhi_ncr',
    displayName: 'Delhi NCR / Noida / Gurugram',
    regionLabel: 'Indo-Gangetic Plain · Extreme Composite',
    aliases: ['delhi', 'new delhi', 'noida', 'greater noida', 'gurugram', 'gurgaon', 'ncr'],
    elevationMeters: 216,
    airDensityFactor: 0.97,
    seismicZone: 'Zone IV',
    ashraeDesign04DryBulbC: 44.2,
    ashraeDesign04WetBulbC: 28.6,
    ashraeDesign10DryBulbC: 42.6,
    ashraeDesign20DryBulbC: 41.1,
    annualMeanTempC: 25.4,
    waterAvailability: 'scarce',
    monsoonRainNote: 'Extreme 44C summer peaks + high PM2.5 dust filtration (MERV-13/15) + Seismic Zone IV.',
    industrialTariffInrPerKwh: 8.6,
    monthlyBins: buildBins(
      [22, 26, 32, 39, 44, 43, 38, 36, 36, 35, 30, 24],
      [14, 18, 23, 30, 34, 34, 31, 30, 29, 26, 21, 16],
      [7, 10, 15, 21, 26, 28, 27, 26, 25, 19, 13, 8],
      [13, 15, 18, 21, 24, 27, 28, 28, 26, 21, 16, 13],
      [68, 58, 48, 34, 32, 48, 72, 76, 68, 55, 58, 66]
    ),
  },
  {
    siteKey: 'pune_mh',
    displayName: 'Pune, Maharashtra',
    regionLabel: 'Western Ghats Foothills · Moderate Semi-Arid',
    aliases: ['pune', 'hinjewadi', 'chakan'],
    elevationMeters: 560,
    airDensityFactor: 0.94,
    seismicZone: 'Zone III',
    ashraeDesign04DryBulbC: 39.4,
    ashraeDesign04WetBulbC: 24.1,
    ashraeDesign10DryBulbC: 38.0,
    ashraeDesign20DryBulbC: 36.8,
    annualMeanTempC: 24.9,
    waterAvailability: 'moderate',
    monsoonRainNote: 'Strong dry-bulb free cooling Oct-Feb + effective adiabatic trim in dry summer.',
    industrialTariffInrPerKwh: 8.7,
    monthlyBins: buildBins(
      [31, 34, 37, 39, 39, 33, 29, 29, 31, 33, 32, 31],
      [21, 23, 27, 30, 30, 27, 25, 25, 25, 26, 23, 21],
      [12, 14, 17, 21, 23, 22, 21, 21, 21, 19, 15, 12],
      [17, 18, 20, 22, 24, 24, 23, 23, 23, 21, 19, 17],
      [55, 46, 38, 38, 45, 72, 82, 82, 77, 65, 58, 56]
    ),
  },
];

export function createDefaultSiteMdcInput(): SiteMdcDesignInput {
  return {
    coolingPlant: 'w40_dry_cooler_adiabatic',
    electricalRedundancy: 'n_plus_1',
    overrideElevationMeters: null,
    overrideDesignDryBulbC: null,
    overrideDesignWetBulbC: null,
    overrideTariffInrPerKwh: null,
    switchesAirCooled: false,
    pueDecisionStatus: 'pending_review',
  };
}

export function resolveSiteClimateProfile(locationCity?: string | null): {
  profile: SiteClimateProfile;
  isMatched: boolean;
} {
  const clean = (locationCity || '').trim().toLowerCase();
  if (clean) {
    for (let i = 0; i < SITE_CLIMATE_CATALOG.length; i++) {
      const p = SITE_CLIMATE_CATALOG[i];
      if (
        p.displayName.toLowerCase().includes(clean) ||
        p.aliases.some((a) => clean.includes(a))
      ) {
        return { profile: p, isMatched: true };
      }
    }
  }
  return {
    profile: {
      ...SITE_CLIMATE_CATALOG[2],
      siteKey: 'custom_generic',
      displayName: locationCity?.trim() || 'Site Not Specified (Reference Profile)',
      regionLabel: 'Reference Tropical Profile — Override with Local Site Survey',
    },
    isMatched: false,
  };
}

export function evaluateSiteThermalAndPue(params: {
  locationCity?: string | null;
  intakeLedger?: AiFactoryIntakeLedger;
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  siteMdcInput?: SiteMdcDesignInput;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
}): SiteThermalPueEvaluation {
  const mdcIn = params.siteMdcInput ?? createDefaultSiteMdcInput();
  const { profile, isMatched } = resolveSiteClimateProfile(
    params.locationCity ?? params.intakeLedger?.locationCity
  );

  const effElev =
    mdcIn.overrideElevationMeters !== null && mdcIn.overrideElevationMeters !== undefined
      ? mdcIn.overrideElevationMeters
      : profile.elevationMeters;
  const effDensity = Number(Math.max(0.7, Math.min(1.02, 1 - (effElev / 1000) * 0.1)).toFixed(2));
  const effDb =
    mdcIn.overrideDesignDryBulbC !== null && mdcIn.overrideDesignDryBulbC !== undefined
      ? mdcIn.overrideDesignDryBulbC
      : profile.ashraeDesign04DryBulbC;
  const effWb =
    mdcIn.overrideDesignWetBulbC !== null && mdcIn.overrideDesignWetBulbC !== undefined
      ? mdcIn.overrideDesignWetBulbC
      : profile.ashraeDesign04WetBulbC;
  const effTariff =
    mdcIn.overrideTariffInrPerKwh !== null && mdcIn.overrideTariffInrPerKwh !== undefined
      ? mdcIn.overrideTariffInrPerKwh
      : profile.industrialTariffInrPerKwh;

  const w40FreeCeilingC = getPlaybookRuleValue(params.playbook, 'MDC-01', 32);
  const effectiveFreeCeiling =
    mdcIn.coolingPlant === 'w40_dry_cooler_adiabatic'
      ? w40FreeCeilingC
      : mdcIn.coolingPlant === 'w30_hybrid_chiller'
        ? Math.max(18, w40FreeCeilingC - 10)
        : 12;

  let freeMonths = 0;
  let adiabaticMonths = 0;
  let chillerMonths = 0;
  for (let i = 0; i < profile.monthlyBins.length; i++) {
    const b = profile.monthlyBins[i];
    if (b.avgC <= effectiveFreeCeiling - 4 && b.peakDryBulbC <= effectiveFreeCeiling + 2) {
      freeMonths += 1;
    } else if (b.avgC <= effectiveFreeCeiling + 3 && mdcIn.coolingPlant !== 'full_mechanical_chiller') {
      adiabaticMonths += 1;
    } else {
      chillerMonths += 1;
    }
  }
  const freeCoolingHoursPct = Math.round((freeMonths / 12) * 100);
  const adiabaticTrimHoursPct = Math.round((adiabaticMonths / 12) * 100);
  const mechanicalChillerHoursPct = Math.max(0, 100 - freeCoolingHoursPct - adiabaticTrimHoursPct);

  const csIn = params.computeDesign ?? createDefaultComputeStorageInput(params.strategyPhysics);
  const cs = evaluateComputeStorageDesign(params.strategyPhysics, csIn, params.intakeLedger);
  const netIn = params.networkDesign ?? createDefaultNetworkFabricInput(params.strategyPhysics);
  const net = evaluateNetworkFabricDesign(params.strategyPhysics, csIn, netIn, params.intakeLedger, params.physicalFacility, params.playbook);

  let dlcItKw = 0;
  let acItKw = cs.totalStorageItKw;
  cs.computeBlocks.forEach((blk) => {
    if (blk.coolingClass === 'W40 Warm-Water DLC' || blk.coolingClass === 'W30 Direct Liquid') {
      dlcItKw += blk.totalItPowerKw * 0.88;
      acItKw += blk.totalItPowerKw * 0.12;
    } else if (blk.coolingClass === 'RDHX Hybrid') {
      dlcItKw += blk.totalItPowerKw * 0.72;
      acItKw += blk.totalItPowerKw * 0.28;
    } else {
      acItKw += blk.totalItPowerKw;
    }
  });
  const inRackImpact = params.physicalFacility
    ? getInRackSwitchCascadeImpact(params.physicalFacility.inRackSwitchMode, params.playbook)
    : null;
  const effectiveSwitchesAc =
    mdcIn.switchesAirCooled ||
    netIn.switchCoolingClass === 'ac_air' ||
    net.switchesInSeparateAcZone;

  if (inRackImpact?.l1LeafInsideComputeRack) {
    dlcItKw += net.totalNetworkPowerKw * 0.85;
    acItKw += net.totalNetworkPowerKw * 0.15;
  } else if (effectiveSwitchesAc) {
    acItKw += net.totalNetworkPowerKw;
  } else {
    dlcItKw += net.totalNetworkPowerKw * 0.75;
    acItKw += net.totalNetworkPowerKw * 0.25;
  }

  dlcItKw = Math.round(dlcItKw);
  acItKw = Math.round(acItKw);
  const totalActiveItKw = Math.max(100, dlcItKw + acItKw);

  const altitudeFanPenalty = Number((1 / Math.sqrt(effDensity)).toFixed(3));
  const dlcCoolingFactor =
    ((freeCoolingHoursPct / 100) * 0.042 +
      (adiabaticTrimHoursPct / 100) * 0.068 +
      (mechanicalChillerHoursPct / 100) * 0.135) *
    altitudeFanPenalty;
  const acCoolingFactor =
    (mdcIn.coolingPlant === 'full_mechanical_chiller' ? 0.26 : 0.21) *
    (effDb >= 38 ? 1.12 : effDb <= 30 ? 0.85 : 1.0);

  const dlcCoolingParasiticKw = Math.round(dlcItKw * dlcCoolingFactor);
  const acCoolingParasiticKw = Math.round(acItKw * acCoolingFactor);

  const electricalLossFactor =
    mdcIn.electricalRedundancy === 'two_n'
      ? 0.068
      : mdcIn.electricalRedundancy === 'distributed_4_to_3'
        ? 0.056
        : 0.048;
  const electricalLossKw = Math.round(totalActiveItKw * electricalLossFactor);
  const lightingAndAuxKw = Math.max(12, Math.round(totalActiveItKw * 0.012));

  const totalParasiticOverheadKw =
    dlcCoolingParasiticKw + acCoolingParasiticKw + electricalLossKw + lightingAndAuxKw;

  const engineeredAnnualPue = Number(
    ((totalActiveItKw + totalParasiticOverheadKw) / totalActiveItKw).toFixed(3)
  );
  const peakCoolingAdder = effDb > w40FreeCeilingC ? 0.045 : 0.022;
  const engineeredPeakSummerPue = Number((engineeredAnnualPue + peakCoolingAdder).toFixed(3));

  const ledgerEval = params.intakeLedger ? evaluateCalculationLedger(params.intakeLedger) : null;
  const contractualTargetPue =
    ledgerEval?.computed ? ledgerEval.computed.effectivePueRatio : null;
  const pueDeltaFromTarget =
    contractualTargetPue !== null
      ? Number((engineeredAnnualPue - contractualTargetPue).toFixed(3))
      : null;

  const driftThreshold = getPlaybookRuleValue(params.playbook, 'GOV-01', 0.03);
  const pueDriftExceedsThreshold =
    pueDeltaFromTarget !== null && Math.abs(pueDeltaFromTarget) >= driftThreshold;

  let racksAtContractualPue: number | null = null;
  let racksAtEngineeredPue: number | null = null;
  let rackDeltaAtEngineeredPue: number | null = null;
  let gpuDeltaAtEngineeredPue: number | null = null;
  let facilityPowerBreachKw = 0;

  if (params.intakeLedger && ledgerEval?.computed) {
    const c = ledgerEval.computed;
    racksAtContractualPue = c.wholeRacks;
    const totalKw = c.totalFacilityKw;
    const grossItAtEng = totalKw / engineeredAnnualPue;
    const slaPct = params.intakeLedger.slaAllowancePct ?? 0;
    const ovhPct = params.intakeLedger.nonComputeOverheadPct ?? 0;
    const netCompAtEng = grossItAtEng * (1 - slaPct / 100) * (1 - ovhPct / 100);
    racksAtEngineeredPue = Math.max(0, Math.floor(netCompAtEng / c.kwPerRack));
    rackDeltaAtEngineeredPue = racksAtEngineeredPue - racksAtContractualPue;
    gpuDeltaAtEngineeredPue = rackDeltaAtEngineeredPue * c.gpusPerRack;

    const reqFacilityKwForCurrentBuild = Math.round(totalActiveItKw * engineeredAnnualPue);
    facilityPowerBreachKw = Math.max(0, reqFacilityKwForCurrentBuild - totalKw);
  }

  const avgFacilityKw = totalActiveItKw * engineeredAnnualPue * 0.78;
  const annualKwh = avgFacilityKw * 8760;
  const estimatedAnnualPowerCostInrCr = Number(((annualKwh * effTariff) / 1e7).toFixed(2));

  const seismicDesignFlag =
    profile.seismicZone === 'Zone V' || profile.seismicZone === 'Zone IV'
      ? `${profile.seismicZone} (Playbook MDC-02: Reinforced Seismic Plinth + Braided Flexible Hydronics Mandatory)`
      : `${profile.seismicZone} (Standard Anchor Plinth)`;

  const recommendationHeadline =
    pueDeltaFromTarget === null
      ? `Site-Engineered Annual PUE: ${engineeredAnnualPue} (Peak Summer ${engineeredPeakSummerPue}) · ${freeCoolingHoursPct}% Free Cooling`
      : pueDeltaFromTarget < -driftThreshold
        ? `Cooler site advantage! Engineered PUE ${engineeredAnnualPue} beats your expected ${contractualTargetPue} (${rackDeltaAtEngineeredPue !== null && rackDeltaAtEngineeredPue > 0 ? `+${rackDeltaAtEngineeredPue} racks / +${gpuDeltaAtEngineeredPue} GPUs unlocked` : 'extra power headroom'}).`
        : pueDeltaFromTarget > driftThreshold
          ? `Thermal/redundancy warning: Engineered PUE ${engineeredAnnualPue} exceeds your expected ${contractualTargetPue} (${facilityPowerBreachKw > 0 ? `exceeds facility cap by ${facilityPowerBreachKw} kW` : `${rackDeltaAtEngineeredPue} rack impact`}).`
          : `Engineered PUE ${engineeredAnnualPue} aligns closely with your expected ${contractualTargetPue} baseline.`;

  const calculationSteps: CalculationStepRow[] = [
    {
      stepNumber: 1,
      title: `Site Geography & ASHRAE Design Basis (${profile.displayName})`,
      formulaDisplay: `Elev ${effElev} m (ρ=${effDensity}) | ASHRAE 0.4%: ${effDb}°C DB / ${effWb}°C WB | ${profile.seismicZone}`,
      resultDisplay: `${freeCoolingHoursPct}% Free Cooling · ${adiabaticTrimHoursPct}% Adiabatic · ${mechanicalChillerHoursPct}% Chiller`,
      provenance:
        mdcIn.overrideDesignDryBulbC !== null || mdcIn.overrideElevationMeters !== null
          ? 'USER_LOCKED'
          : 'CONTAINS_ASSUMPTION',
      note: profile.monsoonRainNote,
    },
    {
      stepNumber: 2,
      title: 'IT Heat Load Partition (DLC Liquid vs. Air-Cooled AC)',
      formulaDisplay: `Compute + Storage (${cs.totalStorageItKw} kW) + Network (${net.totalNetworkPowerKw} kW, ${mdcIn.switchesAirCooled ? 'AC Switches' : 'DLC-Assisted Switches'})`,
      resultDisplay: `${dlcItKw.toLocaleString()} kW DLC (${Math.round((dlcItKw / totalActiveItKw) * 100)}%) + ${acItKw.toLocaleString()} kW AC (${Math.round((acItKw / totalActiveItKw) * 100)}%)`,
      provenance: 'USER_LOCKED',
      note: 'Air-cooled storage, CPU nodes & AC switches raise CRAH parasitic share vs pure DLC',
    },
    {
      stepNumber: 3,
      title: 'Cooling Plant & Electrical Redundancy Parasitic Overhead',
      formulaDisplay: `DLC Cool ${dlcCoolingParasiticKw} kW + AC Cool ${acCoolingParasiticKw} kW + ${mdcIn.electricalRedundancy.replace(/_/g, ' ').toUpperCase()} Elec Loss ${electricalLossKw} kW + Aux ${lightingAndAuxKw} kW`,
      resultDisplay: `${totalParasiticOverheadKw.toLocaleString()} kW Total Facility Overhead`,
      provenance: 'CONTAINS_ASSUMPTION',
      note: `Altitude fan factor ${altitudeFanPenalty}x applied at ${effElev} m elevation`,
    },
    {
      stepNumber: 4,
      title: 'Live Bottom-Up Engineered PUE vs. Expected Baseline',
      formulaDisplay: `(${totalActiveItKw.toLocaleString()} + ${totalParasiticOverheadKw.toLocaleString()}) ÷ ${totalActiveItKw.toLocaleString()} kW = ${engineeredAnnualPue} Annual (Peak ${engineeredPeakSummerPue})`,
      resultDisplay:
        contractualTargetPue !== null
          ? `Engineered ${engineeredAnnualPue} vs Expected ${contractualTargetPue} (Δ ${pueDeltaFromTarget! >= 0 ? '+' : ''}${pueDeltaFromTarget})`
          : `Engineered Annual PUE ${engineeredAnnualPue}`,
      provenance: 'CONTAINS_ASSUMPTION',
      note: `Est. Electricity OpEx @ ₹${effTariff}/kWh ≈ ₹${estimatedAnnualPowerCostInrCr} Cr/yr`,
    },
  ];

  return {
    siteProfile: profile,
    isMatchedSiteDb: isMatched,
    effectiveElevationMeters: effElev,
    effectiveAirDensityFactor: effDensity,
    effectiveDesignDryBulbC: effDb,
    effectiveDesignWetBulbC: effWb,
    effectiveTariffInrPerKwh: effTariff,
    freeCoolingHoursPct,
    adiabaticTrimHoursPct,
    mechanicalChillerHoursPct,
    dlcLiquidItKw: dlcItKw,
    airCooledItKw: acItKw,
    totalActiveItKw,
    dlcCoolingParasiticKw,
    acCoolingParasiticKw,
    electricalLossKw,
    lightingAndAuxKw,
    totalParasiticOverheadKw,
    engineeredAnnualPue,
    engineeredPeakSummerPue,
    contractualTargetPue,
    pueDeltaFromTarget,
    pueDriftExceedsThreshold,
    racksAtContractualPue,
    racksAtEngineeredPue,
    rackDeltaAtEngineeredPue,
    gpuDeltaAtEngineeredPue,
    facilityPowerBreachKw,
    estimatedAnnualPowerCostInrCr,
    seismicDesignFlag,
    recommendationHeadline,
    calculationSteps,
  };
}

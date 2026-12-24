import { getPlaybookRuleValue, isPlaybookRuleEnabled, type AnchorPlaybookSet } from './playbooksEngine';

export type FacilityEnclosureMode =
  | 'bnm_single_hall'
  | 'bnm_separate_dlc_ac'
  | 'mdc_isolated_containers'
  | 'mdc_mated_multi_module';

export type HallRackPattern = 'parallel_rows' | 'u_shaped' | 'l_shaped';

export type FacilityZoneId = 'dlc_hall' | 'ac_hall';

export type FacilityRackType =
  | 'compute_dlc'
  | 'network_switch'
  | 'storage_ac'
  | 'cdu_cooling'
  | 'mmr_border'
  | 'pac_crah';

export type InRackSwitchMountingMode =
  | 'dedicated_network_racks'
  | 'in_rack_oob_ns_tor'
  | 'in_rack_dlc_l1_leaf';

export type CduDeploymentTopology =
  | 'integrated_in_rack'
  | 'in_row_floor_cdu'
  | 'centralized_plant_skid';

export type CableRoutingPathMode = 'overhead_tray' | 'underfloor_plenum';

export type MdcModuleSizeId = 'ac_500kw' | 'dlc_1mw' | 'dlc_2mw';

export type TrailerClassId = 1 | 2 | 3 | 4;

export interface TrailerClassSpec {
  classId: TrailerClassId;
  shortLabel: string;
  label: string;
  maxLengthM: number;
  maxWidthM: number;
  maxHeightM: number;
  maxGrossWeightTonnes: number;
  minTurnRadiusM: number;
  permitNote: string;
}

export const TRAILER_COMPATIBILITY_CATALOG: Record<TrailerClassId, TrailerClassSpec> = {
  1: {
    classId: 1,
    shortLabel: 'Class 1 · 20ft Rigid',
    label: 'Class 1 · 20-ft / Short Rigid Flatbed (<= 6.5m × 2.6m)',
    maxLengthM: 6.5,
    maxWidthM: 2.6,
    maxHeightM: 3.0,
    maxGrossWeightTonnes: 18,
    minTurnRadiusM: 9.0,
    permitNote: 'Standard road permit; fits tight mountain hairpins & urban streets.',
  },
  2: {
    classId: 2,
    shortLabel: 'Class 2 · 40ft ISO',
    label: 'Class 2 · 40-ft Standard ISO Flatbed (<= 12.2m × 2.6m)',
    maxLengthM: 12.2,
    maxWidthM: 2.6,
    maxHeightM: 3.2,
    maxGrossWeightTonnes: 28,
    minTurnRadiusM: 12.5,
    permitNote: 'Standard national highway trailer; lowest freight cost, zero ODC escort.',
  },
  3: {
    classId: 3,
    shortLabel: 'Class 3 · Semi-Low-Bed',
    label: 'Class 3 · 40-ft Semi-Low-Bed Light ODC (<= 12.2m × 3.8m)',
    maxLengthM: 12.2,
    maxWidthM: 3.8,
    maxHeightM: 3.5,
    maxGrossWeightTonnes: 35,
    minTurnRadiusM: 13.0,
    permitNote: 'Light ODC width permit; optimal balance for right-sized 9–12.2m DLC containers.',
  },
  4: {
    classId: 4,
    shortLabel: 'Class 4 · Heavy ODC',
    label: 'Class 4 · Multi-Axle Hydraulic Low-Bed ODC (<= 15.0m × 4.5m)',
    maxLengthM: 15.0,
    maxWidthM: 4.5,
    maxHeightM: 3.8,
    maxGrossWeightTonnes: 55,
    minTurnRadiusM: 15.5,
    permitNote: 'Full ODC escort + bridge-load & overhead-wire clearance survey required.',
  },
};

/** Standard 600 mm (0.6 m) datacenter floor tile grid */
export const DC_TILE_GRID_M = 0.6;

export function snapToDcTileGrid(meters: number, gridM = DC_TILE_GRID_M): number {
  return Number((Math.round(meters / gridM) * gridM).toFixed(2));
}

export interface RackFootprintSpec {
  rackType: FacilityRackType;
  displayLabel: string;
  widthM: number;
  depthM: number;
  heightM: number;
  frontClearanceM: number;
  rearClearanceM: number;
  typicalWeightKg: number;
  defaultCooling: 'dlc' | 'ac';
  perimeterOnly?: boolean;
}

export interface HallZoneDimensions {
  lengthM: number;
  widthM: number;
  clearHeightM: number;
}

export interface BlueprintUnderlaySpec {
  fileName: string;
  dataUrl: string;
  imageWidthPx: number;
  imageHeightPx: number;
  metersPerPixel: number;
  opacity: number;
  calibratedAt: string;
}

export interface FacilityObstruction {
  id: string;
  zoneId: FacilityZoneId;
  kind: 'pillar' | 'freight_door' | 'riser_shaft' | 'mep_panel' | 'keepout';
  label: string;
  xM: number;
  yM: number;
  widthM: number;
  depthM: number;
}

export interface PlacedFacilityRack {
  rackId: string;
  rackType: FacilityRackType;
  label: string;
  zoneId: FacilityZoneId;
  xM: number;
  yM: number;
  rotationDeg: 0 | 90 | 180 | 270;
  phaseTag: 'day1_active' | 'day2_reserved';
  coolingClass: 'dlc' | 'ac';
  rowIndex: number;
  slotIndexInRow: number;
  moduleIndex?: number;
  moduleId?: string;
}

export interface MdcShippedContainerSpec {
  moduleId: string;
  label: string;
  role: 'dlc_compute' | 'ac_support';
  zoneId: FacilityZoneId;
  topology: 'isolated' | 'mated';
  /** Right-sized bottom-up transportable shell dimensions (never oversized!) */
  lengthM: number;
  widthM: number;
  heightM: number;
  rackCount: number;
  pacUnitCount: number;
  assignedRackIds: string[];
  emptyShellWeightTonnes: number;
  preloadedWeightTonnes: number;
  requiresSiteRollIn: boolean;
  recommendedTrailerClass: TrailerClassId;
  trailerShortLabel: string;
  trailerPermitNote: string;
  /** Position on the 2D MDC layout canvas (meters) */
  canvasXM: number;
  canvasYM: number;
  outdoorBridgeMetersToAc: number;
}

export interface MdcContainerPlanSummary {
  topology: 'isolated' | 'mated';
  maxTrailerClassCap: TrailerClassId;
  dlcModuleCount: number;
  acModuleCount: number;
  totalShippedModules: number;
  modules: MdcShippedContainerSpec[];
  /** Total mated envelope when bays are bolted side-by-side (length stays road-shippable!) */
  matedLengthM: number;
  matedDlcWidthM: number;
  matedAcWidthM: number;
  matedTotalWidthM: number;
  avgOutdoorBridgeMeters: number;
  anyModuleRequiresSiteRollIn: boolean;
  summaryLine: string;
}

export interface MdcLandCampusInput {
  landLengthM: number;
  landWidthM: number;
  boundarySetbackM: number;
  perimeterFireRoadM: number;
  trailerTurnRadiusM: number;
  craneOutriggerStripM: number;
  adminStagingAreaM2: number;
  phase2GrowthPct: number;
  selectedModuleSize: MdcModuleSizeId;
  containerSpacingM: number;
  landSurveyUnderlay?: BlueprintUnderlaySpec | null;
}

export interface PhysicalFacilityModel {
  enclosureMode: FacilityEnclosureMode;
  layoutBasis: 'provisional_envelope' | 'customer_blueprint';
  rackPattern: HallRackPattern;
  inRackSwitchMode: InRackSwitchMountingMode;
  /** Playbook MDC-03: Integrated In-Rack CDU (0 floor CDUs) vs In-Row Floor CDUs vs Plant Skid */
  cduTopology?: CduDeploymentTopology;
  /** Playbook LAY-06: Max Road Trailer Class (1..4) capping right-sized MDC container shells */
  maxTrailerClass?: TrailerClassId;
  cableRoutingMode: CableRoutingPathMode;
  dlcHall: HallZoneDimensions;
  acHall: HallZoneDimensions;
  interZoneCorridorMeters: number;
  raisedFloorHeightM: number;
  overheadContainmentM: number;
  floorLevel: number;
  freightLiftWidthM: number;
  freightLiftHeightM: number;
  freightLiftCapacityKg: number;
  /** Opt-in Day-2 reserved compute expansion bays (default 0 — labeled EXP-01..N when enabled) */
  phase2GrowthRacks: number;
  rackSpecs: Record<FacilityRackType, RackFootprintSpec>;
  hallBlueprintUnderlay?: BlueprintUnderlaySpec | null;
  obstructions: FacilityObstruction[];
  placedRacks: PlacedFacilityRack[];
  hasManualRackPlacements: boolean;
  mdcLand: MdcLandCampusInput;
}

export interface InRackSwitchCascadeImpact {
  mode: InRackSwitchMountingMode;
  label: string;
  uReservedPerComputeRack: number;
  addedSwitchKwPerComputeRack: number;
  addedSwitchKgPerComputeRack: number;
  l1LeafInsideComputeRack: boolean;
  oobNsInsideComputeRack: boolean;
  eliminatesDedicatedL1FloorRacks: boolean;
  summaryNote: string;
}

export interface FacilityValidationFinding {
  id: string;
  ruleId: string;
  severity: 'pass' | 'warning' | 'violation';
  headline: string;
  detail: string;
  rackIds?: string[];
}

export interface PhysicalFacilityEvaluation {
  enclosureModeLabel: string;
  cduTopology: CduDeploymentTopology;
  cduTopologyLabel: string;
  totalRequiredDay1Racks: number;
  fittedDay1Racks: number;
  overflowRackCount: number;
  phase2ReservedRacks: number;
  perimeterPacCount: number;
  floorCduCount: number;
  collisionCount: number;
  pillarConflictCount: number;
  clearanceWarningCount: number;
  acInDlcViolationCount: number;
  pacInlineViolationCount: number;
  dlcHallAreaM2: number;
  acHallAreaM2: number;
  effectiveSlabLoadKgPerM2: number;
  slabLoadLimitKgPerM2: number;
  verticalStackRequiredM: number;
  verticalStackAvailableM: number;
  verticalClearanceOk: boolean;
  heaviestRackKg: number;
  freightLiftOk: boolean;
  verticalCableLegMeters: number;
  effectiveInterZoneBridgeMeters: number;
  inRackImpact: InRackSwitchCascadeImpact;
  findings: FacilityValidationFinding[];
  allGatesPassed: boolean;
}

export interface MdcContainerCandidateEval {
  optionId: string;
  moduleSizeId: MdcModuleSizeId;
  moduleLabel: string;
  topology: 'isolated' | 'mated';
  topologyLabel: string;
  moduleLengthM: number;
  moduleWidthM: number;
  moduleCapacityMw: number;
  day1ModulesNeeded: number;
  acSupportModulesNeeded: number;
  phase2ModulesPlanned: number;
  totalModules: number;
  computeFootprintNeededM2: number;
  fitsOnNetLand: boolean;
  landUtilizationPct: number;
  outdoorFiberBridgeM: number;
  trailerShortLabel: string;
  recommendationScore: number;
  verdictNote: string;
}

export interface MdcLandPlanEvaluation {
  grossLandAreaM2: number;
  grossLandAcres: number;
  setbackAndRoadAreaM2: number;
  craneAndTurningAreaM2: number;
  mepUtilityYardAreaM2: number;
  adminStagingAreaM2: number;
  netBuildableComputeAreaM2: number;
  netBuildableLengthM: number;
  netBuildableWidthM: number;
  mepYardBreakdown: {
    heatRejectionM2: number;
    waterTanksAndPumpsM2: number;
    electricalSubstationM2: number;
    dgAndFuelYardM2: number;
  };
  candidates: MdcContainerCandidateEval[];
  recommendedOption: MdcContainerCandidateEval;
  fitsDay1Mandate: boolean;
  headlineSummary: string;
}

export const MDC_MODULE_CATALOG: Record<
  MdcModuleSizeId,
  {
    label: string;
    capacityMw: number;
    lengthM: number;
    widthM: number;
    heightM: number;
    maxRacks: number;
    cooling: 'ac' | 'dlc';
  }
> = {
  ac_500kw: {
    label: '0.5 MW AC Container (Right-Sized <=12.2m)',
    capacityMw: 0.5,
    lengthM: 12.2,
    widthM: 3.4,
    heightM: 3.2,
    maxRacks: 10,
    cooling: 'ac',
  },
  dlc_1mw: {
    label: '1.0 MW Compact DLC Container (Right-Sized <=12.2m)',
    capacityMw: 1.0,
    lengthM: 11.0,
    widthM: 3.6,
    heightM: 3.4,
    maxRacks: 6,
    cooling: 'dlc',
  },
  dlc_2mw: {
    label: '2.0 MW High-Density DLC Module (Right-Sized <=15.0m)',
    capacityMw: 2.0,
    lengthM: 12.2,
    widthM: 3.8,
    heightM: 3.5,
    maxRacks: 9,
    cooling: 'dlc',
  },
};

export function createDefaultRackSpecs(
  defaultClearanceM = 1.0
): Record<FacilityRackType, RackFootprintSpec> {
  return {
    compute_dlc: {
      rackType: 'compute_dlc',
      displayLabel: 'DLC Compute Rack (900mm)',
      widthM: 0.9,
      depthM: 1.2,
      heightM: 2.5,
      frontClearanceM: defaultClearanceM,
      rearClearanceM: defaultClearanceM,
      typicalWeightKg: 1650,
      defaultCooling: 'dlc',
    },
    network_switch: {
      rackType: 'network_switch',
      displayLabel: 'Network Leaf/Spine Rack (800mm)',
      widthM: 0.8,
      depthM: 1.2,
      heightM: 2.2,
      frontClearanceM: defaultClearanceM,
      rearClearanceM: defaultClearanceM,
      typicalWeightKg: 620,
      defaultCooling: 'ac',
    },
    storage_ac: {
      rackType: 'storage_ac',
      displayLabel: 'Tiered Storage Rack (800mm)',
      widthM: 0.8,
      depthM: 1.2,
      heightM: 2.2,
      frontClearanceM: defaultClearanceM,
      rearClearanceM: defaultClearanceM,
      typicalWeightKg: 880,
      defaultCooling: 'ac',
    },
    cdu_cooling: {
      rackType: 'cdu_cooling',
      displayLabel: 'In-Row Floor CDU Rack (900mm)',
      widthM: 0.9,
      depthM: 1.2,
      heightM: 2.2,
      frontClearanceM: Math.max(1.2, defaultClearanceM),
      rearClearanceM: defaultClearanceM,
      typicalWeightKg: 950,
      defaultCooling: 'dlc',
    },
    mmr_border: {
      rackType: 'mmr_border',
      displayLabel: 'Telecom MMR / Border Rack (600mm)',
      widthM: 0.6,
      depthM: 1.2,
      heightM: 2.2,
      frontClearanceM: defaultClearanceM,
      rearClearanceM: defaultClearanceM,
      typicalWeightKg: 420,
      defaultCooling: 'ac',
    },
    pac_crah: {
      rackType: 'pac_crah',
      displayLabel: 'Perimeter PAC / CRAH Unit (2200×1000mm)',
      widthM: 2.2,
      depthM: 1.0,
      heightM: 2.3,
      frontClearanceM: 1.2,
      rearClearanceM: 0.2,
      typicalWeightKg: 780,
      defaultCooling: 'ac',
      perimeterOnly: true,
    },
  };
}

export function ensureFullRackSpecs(
  specs?: Partial<Record<FacilityRackType, RackFootprintSpec>>,
  defaultClearanceM = 1.0
): Record<FacilityRackType, RackFootprintSpec> {
  const base = createDefaultRackSpecs(defaultClearanceM);
  if (!specs) return base;
  return {
    compute_dlc: specs.compute_dlc ?? base.compute_dlc,
    network_switch: specs.network_switch ?? base.network_switch,
    storage_ac: specs.storage_ac ?? base.storage_ac,
    cdu_cooling: specs.cdu_cooling ?? base.cdu_cooling,
    mmr_border: specs.mmr_border ?? base.mmr_border,
    pac_crah: specs.pac_crah ?? base.pac_crah,
  };
}

export function resolveEffectiveCduTopology(
  facility?: PhysicalFacilityModel,
  playbook?: AnchorPlaybookSet
): CduDeploymentTopology {
  if (facility?.cduTopology) return facility.cduTopology;
  return isPlaybookRuleEnabled(playbook, 'MDC-03') ? 'integrated_in_rack' : 'in_row_floor_cdu';
}

export function resolveEffectiveTrailerClass(
  facility?: PhysicalFacilityModel,
  playbook?: AnchorPlaybookSet
): TrailerClassId {
  const raw = facility?.maxTrailerClass ?? Math.round(getPlaybookRuleValue(playbook, 'LAY-06', 3));
  if (raw <= 1) return 1;
  if (raw === 2) return 2;
  if (raw === 3) return 3;
  return 4;
}

export function resolveFloorCduRackCount(
  computeRackCount: number,
  cduTopology: CduDeploymentTopology
): number {
  if (cduTopology !== 'in_row_floor_cdu') return 0;
  return Math.max(2, Math.ceil(computeRackCount / 6));
}

export function resolvePerimeterPacCount(acHallItKw: number): number {
  if (acHallItKw <= 15) return 0;
  // High-sensible 180 kW chilled-water CRAH / perimeter PAC unit with N+1 redundancy (capped to physical wall feasibility)
  return Math.min(12, Math.max(2, Math.ceil(acHallItKw / 180) + 1));
}

export function createDefaultPhysicalFacilityModel(
  playbook?: AnchorPlaybookSet
): PhysicalFacilityModel {
  const defaultClear = getPlaybookRuleValue(playbook, 'LAY-01', 1.0);
  const fireRoad = getPlaybookRuleValue(playbook, 'LAY-04', 6.0);
  const adminM2 = getPlaybookRuleValue(playbook, 'LAY-05', 220);
  const cduTop: CduDeploymentTopology = isPlaybookRuleEnabled(playbook, 'MDC-03')
    ? 'integrated_in_rack'
    : 'in_row_floor_cdu';
  const trailerCap = resolveEffectiveTrailerClass(undefined, playbook);

  return {
    enclosureMode: 'bnm_single_hall',
    layoutBasis: 'provisional_envelope',
    rackPattern: 'parallel_rows',
    inRackSwitchMode: 'dedicated_network_racks',
    cduTopology: cduTop,
    maxTrailerClass: trailerCap,
    cableRoutingMode: 'overhead_tray',
    dlcHall: {
      lengthM: 24,
      widthM: 16,
      clearHeightM: 4.5,
    },
    acHall: {
      lengthM: 12,
      widthM: 12,
      clearHeightM: 4.2,
    },
    interZoneCorridorMeters: 18,
    raisedFloorHeightM: 0.0,
    overheadContainmentM: 1.0,
    floorLevel: 0,
    freightLiftWidthM: 2.2,
    freightLiftHeightM: 2.7,
    freightLiftCapacityKg: 3000,
    phase2GrowthRacks: 0,
    rackSpecs: createDefaultRackSpecs(defaultClear),
    hallBlueprintUnderlay: null,
    obstructions: [],
    placedRacks: [],
    hasManualRackPlacements: false,
    mdcLand: {
      landLengthM: 95,
      landWidthM: 60,
      boundarySetbackM: 3.0,
      perimeterFireRoadM: fireRoad,
      trailerTurnRadiusM: 12.5,
      craneOutriggerStripM: 4.5,
      adminStagingAreaM2: adminM2,
      phase2GrowthPct: 40,
      selectedModuleSize: 'dlc_2mw',
      containerSpacingM: 4.5,
      landSurveyUnderlay: null,
    },
  };
}

export function getInRackSwitchCascadeImpact(
  mode: InRackSwitchMountingMode,
  playbook?: AnchorPlaybookSet
): InRackSwitchCascadeImpact {
  const dlcU = getPlaybookRuleValue(playbook, 'NET-07', 4);
  if (mode === 'in_rack_dlc_l1_leaf') {
    return {
      mode,
      label: 'In-Rack Liquid-Cooled L1 Leaf + OOB/NS (DLC ToR)',
      uReservedPerComputeRack: dlcU,
      addedSwitchKwPerComputeRack: 4.6,
      addedSwitchKgPerComputeRack: 78,
      l1LeafInsideComputeRack: true,
      oobNsInsideComputeRack: true,
      eliminatesDedicatedL1FloorRacks: true,
      summaryNote: `Reserves ${dlcU}U inside each DLC compute rack (+4.6 kW / +78 kg on CDU loop); GPU-to-L1 drops to 1–2m passive copper DAC (0 host/L1 optics) and only L1→L2 uplinks exit the rack.`,
    };
  }
  if (mode === 'in_rack_oob_ns_tor') {
    return {
      mode,
      label: 'In-Rack OOB + NS ToR Only (Hybrid)',
      uReservedPerComputeRack: 2,
      addedSwitchKwPerComputeRack: 0.9,
      addedSwitchKgPerComputeRack: 22,
      l1LeafInsideComputeRack: false,
      oobNsInsideComputeRack: true,
      eliminatesDedicatedL1FloorRacks: false,
      summaryNote:
        'Reserves 2U per compute rack for 1U OOB + 1U NS ToR (+0.9 kW); intra-rack OOB/NS become 1–2m copper jumpers while EW Scale-Out Leaf & Spine stay in dedicated Network racks.',
    };
  }
  return {
    mode,
    label: 'Dedicated Network Racks Only (Pure Compute Rack)',
    uReservedPerComputeRack: 0,
    addedSwitchKwPerComputeRack: 0,
    addedSwitchKgPerComputeRack: 0,
    l1LeafInsideComputeRack: false,
    oobNsInsideComputeRack: false,
    eliminatesDedicatedL1FloorRacks: false,
    summaryNote:
      'Pure compute rack (0U external switches inside); all EW, NS & OOB ports route via overhead/underfloor trays to dedicated Middle-of-Row, End-of-Row, or AC Hall network racks.',
  };
}

export function getEffectiveRackFootprintM(
  rack: PlacedFacilityRack,
  rawSpecs: Partial<Record<FacilityRackType, RackFootprintSpec>>
): { wM: number; dM: number; frontM: number; rearM: number } {
  const specs = ensureFullRackSpecs(rawSpecs);
  const sp = specs[rack.rackType] ?? specs.compute_dlc;
  const rotated = rack.rotationDeg === 90 || rack.rotationDeg === 270;
  return {
    wM: rotated ? sp.depthM : sp.widthM,
    dM: rotated ? sp.widthM : sp.depthM,
    frontM: sp.frontClearanceM,
    rearM: sp.rearClearanceM,
  };
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ad: number,
  bx: number,
  by: number,
  bw: number,
  bd: number,
  eps = 0.02
): boolean {
  return ax < bx + bw - eps && ax + aw > bx + eps && ay < by + bd - eps && ay + ad > by + eps;
}

/**
 * Selects the smallest highway trailer class that legally carries a given right-sized module.
 */
export function selectSmallestCompatibleTrailer(
  lengthM: number,
  widthM: number,
  heightM: number,
  emptyWeightTonnes: number
): TrailerClassSpec {
  const classes: TrailerClassId[] = [1, 2, 3, 4];
  for (let i = 0; i < classes.length; i++) {
    const tr = TRAILER_COMPATIBILITY_CATALOG[classes[i]];
    if (
      lengthM <= tr.maxLengthM + 0.05 &&
      widthM <= tr.maxWidthM + 0.05 &&
      heightM <= tr.maxHeightM + 0.05 &&
      emptyWeightTonnes <= tr.maxGrossWeightTonnes
    ) {
      return tr;
    }
  }
  return TRAILER_COMPATIBILITY_CATALOG[4];
}

/**
 * Bottom-Up Right-Sized MDC Container & Trailer Compatibility Engine:
 * Calculates exact shippable module dimensions from actual rack count + end electrical/VESDA vestibule
 * (e.g. 10.5m or 11.0m instead of forcing an oversized 15m or unshippable 24m shell!), enforces the
 * site's Max Road Trailer Class (Playbook LAY-06), separates DLC Compute Modules from AC Support
 * Modules cleanly, and positions discrete containers (Isolated) or side-by-side bays (Mated).
 */
export function designRightSizedMdcContainers(params: {
  facility: PhysicalFacilityModel;
  computeRackCount: number;
  storageRackCount: number;
  networkRackCount: number;
  floorCduCount: number;
  acHallItKw: number;
  switchesAirCooled: boolean;
  playbook?: AnchorPlaybookSet;
}): MdcContainerPlanSummary {
  const {
    facility,
    computeRackCount,
    storageRackCount,
    networkRackCount,
    floorCduCount,
    acHallItKw,
    switchesAirCooled,
    playbook,
  } = params;

  const specs = ensureFullRackSpecs(facility.rackSpecs);
  const topology: 'isolated' | 'mated' =
    facility.enclosureMode === 'mdc_mated_multi_module' ? 'mated' : 'isolated';
  const maxClass = resolveEffectiveTrailerClass(facility, playbook);
  const maxTrailer = TRAILER_COMPATIBILITY_CATALOG[maxClass];

  // Calculate maximum single-row racks that fit inside the trailer length cap (leaving 2.0m vestibule/DB/VESDA + 0.4m walls)
  const endPeripheryM = 2.2;
  const wallAllowanceM = 0.4;
  const dlcRackPitchM = specs.compute_dlc.widthM;
  const maxDlcRacksPerMod = Math.max(
    2,
    Math.floor((maxTrailer.maxLengthM - endPeripheryM - wallAllowanceM) / dlcRackPitchM)
  );

  const totalDlcItems = Math.max(
    1,
    computeRackCount + Math.max(0, facility.phase2GrowthRacks) + floorCduCount
  );
  const dlcModuleCount = Math.max(1, Math.ceil(totalDlcItems / maxDlcRacksPerMod));
  const balancedDlcRacksPerMod = Math.ceil(totalDlcItems / dlcModuleCount);

  // Right-size DLC module length bottom-up in 0.5m increments (NEVER force oversized 15m/24m boxes!)
  const rawDlcLen = balancedDlcRacksPerMod * dlcRackPitchM + endPeripheryM + wallAllowanceM;
  const rightSizedDlcLengthM = Math.min(
    maxTrailer.maxLengthM,
    Math.max(6.0, Math.ceil(rawDlcLen * 2) / 2)
  );
  const neededDlcWidthM = Number(
    (
      specs.compute_dlc.depthM +
      specs.compute_dlc.frontClearanceM +
      specs.compute_dlc.rearClearanceM +
      0.3
    ).toFixed(1)
  );
  const rightSizedDlcWidthM = Math.min(maxTrailer.maxWidthM, Math.max(2.5, neededDlcWidthM));
  const dlcHeightM = Math.min(maxTrailer.maxHeightM, Number((specs.compute_dlc.heightM + 0.9).toFixed(1)));

  // AC Support Module(s): AC Network spines (if air-cooled) + AC Storage + MMR + Perimeter PACs!
  const acNetRacks = switchesAirCooled ? Math.max(1, networkRackCount) : 0;
  const totalAcRacks = Math.max(1, acNetRacks + storageRackCount + 1); // +1 MMR-01
  const pacTotal = Math.max(2, resolvePerimeterPacCount(acHallItKw || totalAcRacks * 28));
  const acRackPitchM = specs.network_switch.widthM;
  const acPacBayReserveM = 2.4; // perimeter end/wall PAC bay
  const maxAcRacksPerMod = Math.max(
    2,
    Math.floor((maxTrailer.maxLengthM - acPacBayReserveM - wallAllowanceM) / acRackPitchM)
  );
  const acModuleCount = Math.max(1, Math.ceil(totalAcRacks / maxAcRacksPerMod));
  const balancedAcRacksPerMod = Math.ceil(totalAcRacks / acModuleCount);

  // In Mated Multi-Module Hall, match AC bay length to DLC bay length so side-by-side bays mate flush!
  const rawAcLen = balancedAcRacksPerMod * acRackPitchM + acPacBayReserveM + wallAllowanceM;
  const rightSizedAcLengthM =
    topology === 'mated'
      ? rightSizedDlcLengthM
      : Math.min(maxTrailer.maxLengthM, Math.max(6.0, Math.ceil(rawAcLen * 2) / 2));
  const rightSizedAcWidthM = Math.min(
    maxTrailer.maxWidthM,
    Math.max(2.5, Number((specs.network_switch.depthM + 2.2).toFixed(1)))
  );
  const acHeightM = Math.min(maxTrailer.maxHeightM, 3.2);

  const spacingM = Math.max(2.5, facility.mdcLand.containerSpacingM || 4.5);
  const modules: MdcShippedContainerSpec[] = [];

  // Build DLC Modules
  for (let m = 0; m < dlcModuleCount; m++) {
    const startIdx = m * balancedDlcRacksPerMod;
    const countThis = Math.max(0, Math.min(balancedDlcRacksPerMod, totalDlcItems - startIdx));
    const emptyT = Number((rightSizedDlcLengthM * rightSizedDlcWidthM * 0.24).toFixed(1));
    const preloadedT = Number((emptyT + (countThis * specs.compute_dlc.typicalWeightKg) / 1000).toFixed(1));
    const trailer = selectSmallestCompatibleTrailer(
      rightSizedDlcLengthM,
      rightSizedDlcWidthM,
      dlcHeightM,
      emptyT
    );
    const requiresRollIn = preloadedT > trailer.maxGrossWeightTonnes;

    const canvasXM = 0;
    const canvasYM =
      topology === 'mated'
        ? Number((m * rightSizedDlcWidthM).toFixed(2))
        : Number((m * (rightSizedDlcWidthM + spacingM)).toFixed(2));

    const bridgeToAcM =
      topology === 'isolated'
        ? Number((spacingM + 3.5 + m * (rightSizedDlcWidthM + spacingM) * 0.45).toFixed(1))
        : 0;

    modules.push({
      moduleId: `DLC-MOD-${String(m + 1).padStart(2, '0')}`,
      label:
        topology === 'mated'
          ? `DLC Bay ${m + 1} (${rightSizedDlcLengthM}×${rightSizedDlcWidthM}m)`
          : `DLC-MOD-${String(m + 1).padStart(2, '0')} (${rightSizedDlcLengthM}×${rightSizedDlcWidthM}m)`,
      role: 'dlc_compute',
      zoneId: 'dlc_hall',
      topology,
      lengthM: rightSizedDlcLengthM,
      widthM: rightSizedDlcWidthM,
      heightM: dlcHeightM,
      rackCount: countThis,
      pacUnitCount: 0,
      assignedRackIds: [],
      emptyShellWeightTonnes: emptyT,
      preloadedWeightTonnes: preloadedT,
      requiresSiteRollIn: requiresRollIn,
      recommendedTrailerClass: trailer.classId,
      trailerShortLabel: trailer.shortLabel,
      trailerPermitNote: requiresRollIn
        ? `${trailer.shortLabel} (${emptyT}T shell; pre-loaded ${preloadedT}T > ${trailer.maxGrossWeightTonnes}T → ship racks separately & roll-in on site)`
        : `${trailer.shortLabel} (pre-loaded ${preloadedT}T <= ${trailer.maxGrossWeightTonnes}T factory-integrated)`,
      canvasXM,
      canvasYM,
      outdoorBridgeMetersToAc: bridgeToAcM,
    });
  }

  // Build AC Support Module(s) — positioned across outdoor IP67 bridge (Isolated) OR bolted across insulated thermal partition (Mated)!
  const matedDlcWidthM = Number((dlcModuleCount * rightSizedDlcWidthM).toFixed(2));
  const isolatedBridgeGapM = Math.max(4.5, spacingM);

  for (let a = 0; a < acModuleCount; a++) {
    const startIdx = a * balancedAcRacksPerMod;
    const countThis = Math.max(0, Math.min(balancedAcRacksPerMod, totalAcRacks - startIdx));
    const pacsThis = Math.max(1, Math.ceil(pacTotal / acModuleCount));
    const emptyT = Number((rightSizedAcLengthM * rightSizedAcWidthM * 0.22).toFixed(1));
    const preloadedT = Number((emptyT + (countThis * 780 + pacsThis * 780) / 1000).toFixed(1));
    const trailer = selectSmallestCompatibleTrailer(
      rightSizedAcLengthM,
      rightSizedAcWidthM,
      acHeightM,
      emptyT
    );
    const requiresRollIn = preloadedT > trailer.maxGrossWeightTonnes;

    const canvasXM =
      topology === 'mated'
        ? 0
        : Number((rightSizedDlcLengthM + isolatedBridgeGapM).toFixed(2));
    const canvasYM =
      topology === 'mated'
        ? Number((matedDlcWidthM + a * rightSizedAcWidthM).toFixed(2))
        : Number((a * (rightSizedAcWidthM + spacingM)).toFixed(2));

    modules.push({
      moduleId: `AC-MOD-${String(a + 1).padStart(2, '0')}`,
      label:
        topology === 'mated'
          ? `AC Bay ${a + 1} (${rightSizedAcLengthM}×${rightSizedAcWidthM}m · Partitioned)`
          : `AC-MOD-${String(a + 1).padStart(2, '0')} (${rightSizedAcLengthM}×${rightSizedAcWidthM}m)`,
      role: 'ac_support',
      zoneId: 'ac_hall',
      topology,
      lengthM: rightSizedAcLengthM,
      widthM: rightSizedAcWidthM,
      heightM: acHeightM,
      rackCount: countThis,
      pacUnitCount: pacsThis,
      assignedRackIds: [],
      emptyShellWeightTonnes: emptyT,
      preloadedWeightTonnes: preloadedT,
      requiresSiteRollIn: requiresRollIn,
      recommendedTrailerClass: trailer.classId,
      trailerShortLabel: trailer.shortLabel,
      trailerPermitNote: requiresRollIn
        ? `${trailer.shortLabel} (${emptyT}T shell; roll-in racks on site)`
        : `${trailer.shortLabel} (pre-loaded ${preloadedT}T factory-integrated)`,
      canvasXM,
      canvasYM,
      outdoorBridgeMetersToAc: 0,
    });
  }

  const matedAcWidthM = Number((acModuleCount * rightSizedAcWidthM).toFixed(2));
  const matedTotalWidthM = Number((matedDlcWidthM + matedAcWidthM).toFixed(2));
  const dlcMods = modules.filter((x) => x.role === 'dlc_compute');
  const avgOutdoorBridgeMeters =
    topology === 'isolated' && dlcMods.length > 0
      ? Number(
          (
            dlcMods.reduce((acc, m) => acc + m.outdoorBridgeMetersToAc, 0) / dlcMods.length
          ).toFixed(1)
        )
      : 0;
  const anyRollIn = modules.some((m) => m.requiresSiteRollIn);

  const summaryLine =
    topology === 'mated'
      ? `Mated Multi-Module Hall: ${dlcModuleCount}× DLC Bays (${rightSizedDlcLengthM}×${rightSizedDlcWidthM}m) + Insulated Partition + ${acModuleCount}× AC Bay (${rightSizedAcLengthM}×${rightSizedAcWidthM}m) · Shipped on ${dlcMods[0]?.trailerShortLabel || maxTrailer.shortLabel}`
      : `Isolated Containers: ${dlcModuleCount}× DLC (${rightSizedDlcLengthM}×${rightSizedDlcWidthM}m) + ${acModuleCount}× AC (${rightSizedAcLengthM}×${rightSizedAcWidthM}m) · ${avgOutdoorBridgeMeters}m avg IP67 fiber bridge · ${dlcMods[0]?.trailerShortLabel || maxTrailer.shortLabel}`;

  return {
    topology,
    maxTrailerClassCap: maxClass,
    dlcModuleCount,
    acModuleCount,
    totalShippedModules: modules.length,
    modules,
    matedLengthM: rightSizedDlcLengthM,
    matedDlcWidthM,
    matedAcWidthM,
    matedTotalWidthM,
    avgOutdoorBridgeMeters,
    anyModuleRequiresSiteRollIn: anyRollIn,
    summaryLine,
  };
}

/**
 * Generates a collision-free, 0.6m DC-tile-aligned, pillar-aware 2D physical rack layout across ALL 4 modes:
 *  - BnM Single Mixed Hall (with Perimeter PACs locked to outer wall!)
 *  - BnM Separate DLC Hall + AC Hall (DLC Compute in DLC Hall; AC Switches/Storage/MMR + Perimeter PACs in AC Hall!)
 *  - MDC Isolated Standalone Containers (discrete right-sized DLC-MOD-01..N + AC-MOD-01..M modules!)
 *  - MDC Mated Multi-Module Hall (side-by-side right-sized DLC Bays + Thermal Partition + Mated AC Bay!)
 */
export function autoArrangeFacilityRacks(params: {
  facility: PhysicalFacilityModel;
  computeRackCount: number;
  storageRackCount: number;
  networkRackCount: number;
  cduRackCount?: number;
  acHallItKw?: number;
  switchesAirCooled: boolean;
  spinePlacement: 'middle_of_row' | 'end_of_row';
  playbook?: AnchorPlaybookSet;
}): PlacedFacilityRack[] {
  const {
    facility,
    computeRackCount,
    storageRackCount,
    networkRackCount,
    acHallItKw = 240,
    switchesAirCooled,
    spinePlacement,
    playbook,
  } = params;

  const specs = ensureFullRackSpecs(facility.rackSpecs);
  const cduTop = resolveEffectiveCduTopology(facility, playbook);
  const floorCduCount =
    params.cduRackCount !== undefined && cduTop === 'in_row_floor_cdu'
      ? params.cduRackCount
      : resolveFloorCduRackCount(computeRackCount, cduTop);

  const isMdc =
    facility.enclosureMode === 'mdc_isolated_containers' ||
    facility.enclosureMode === 'mdc_mated_multi_module';
  const separateAcZone =
    facility.enclosureMode === 'bnm_separate_dlc_ac' || isMdc;

  const dlcQueue: Array<{
    rackId: string;
    rackType: FacilityRackType;
    label: string;
    phaseTag: 'day1_active' | 'day2_reserved';
    coolingClass: 'dlc' | 'ac';
  }> = [];
  const acQueue: Array<{
    rackId: string;
    rackType: FacilityRackType;
    label: string;
    phaseTag: 'day1_active' | 'day2_reserved';
    coolingClass: 'dlc' | 'ac';
  }> = [];

  for (let i = 0; i < computeRackCount; i++) {
    dlcQueue.push({
      rackId: `C${String(i + 1).padStart(2, '0')}`,
      rackType: 'compute_dlc',
      label: `C${String(i + 1).padStart(2, '0')}`,
      phaseTag: 'day1_active',
      coolingClass: 'dlc',
    });
  }
  for (let i = 0; i < Math.max(0, facility.phase2GrowthRacks); i++) {
    dlcQueue.push({
      rackId: `EXP-${String(i + 1).padStart(2, '0')}`,
      rackType: 'compute_dlc',
      label: `EXP-${String(i + 1).padStart(2, '0')}`,
      phaseTag: 'day2_reserved',
      coolingClass: 'dlc',
    });
  }
  for (let i = 0; i < floorCduCount; i++) {
    dlcQueue.push({
      rackId: `CDU-${i + 1}`,
      rackType: 'cdu_cooling',
      label: `CDU-${i + 1}`,
      phaseTag: 'day1_active',
      coolingClass: 'dlc',
    });
  }

  const effNetRacks = Math.max(1, networkRackCount);
  const netGoesToAc = separateAcZone && (switchesAirCooled || isMdc);
  for (let i = 0; i < effNetRacks; i++) {
    const item = {
      rackId: `N${String(i + 1).padStart(2, '0')}`,
      rackType: 'network_switch' as const,
      label: `NET-${i + 1}`,
      phaseTag: 'day1_active' as const,
      coolingClass: (netGoesToAc || switchesAirCooled ? 'ac' : 'dlc') as 'ac' | 'dlc',
    };
    if (netGoesToAc) {
      acQueue.push(item);
    } else if (spinePlacement === 'middle_of_row') {
      const insertAt = Math.min(dlcQueue.length, Math.floor(computeRackCount / 2) + i);
      dlcQueue.splice(insertAt, 0, item);
    } else {
      dlcQueue.push(item);
    }
  }

  for (let i = 0; i < storageRackCount; i++) {
    const item = {
      rackId: `S${String(i + 1).padStart(2, '0')}`,
      rackType: 'storage_ac' as const,
      label: `STG-${i + 1}`,
      phaseTag: 'day1_active' as const,
      coolingClass: 'ac' as const,
    };
    if (separateAcZone) acQueue.push(item);
    else dlcQueue.push(item);
  }

  const mmrItem = {
    rackId: 'MMR-01',
    rackType: 'mmr_border' as const,
    label: 'MMR-01',
    phaseTag: 'day1_active' as const,
    coolingClass: 'ac' as const,
  };
  if (separateAcZone) acQueue.push(mmrItem);
  else dlcQueue.push(mmrItem);

  // --- PATH A: MDC MODES (Right-Sized Discrete Containers OR Side-by-Side Mated Bays with Thermal Partition!) ---
  if (isMdc) {
    const mdcPlan = designRightSizedMdcContainers({
      facility,
      computeRackCount,
      storageRackCount,
      networkRackCount: effNetRacks,
      floorCduCount,
      acHallItKw,
      switchesAirCooled: netGoesToAc || switchesAirCooled,
      playbook,
    });

    const placed: PlacedFacilityRack[] = [];
    const dlcMods = mdcPlan.modules.filter((m) => m.role === 'dlc_compute');
    const acMods = mdcPlan.modules.filter((m) => m.role === 'ac_support');

    // Place DLC racks neatly inside each right-sized DLC container/bay
    let dlcIdx = 0;
    dlcMods.forEach((mod, mIdx) => {
      const count = mIdx === dlcMods.length - 1 ? dlcQueue.length - dlcIdx : Math.min(mod.rackCount, dlcQueue.length - dlcIdx);
      const startX = 1.2; // leave electrical/VESDA vestibule at left end
      const rowY = Number(((mod.widthM - specs.compute_dlc.depthM) / 2).toFixed(2));
      let curX = startX;
      for (let k = 0; k < count; k++) {
        const it = dlcQueue[dlcIdx++];
        if (!it) break;
        const sp = specs[it.rackType];
        placed.push({
          rackId: it.rackId,
          rackType: it.rackType,
          label: it.label,
          zoneId: 'dlc_hall',
          xM: Number((mod.canvasXM + curX).toFixed(2)),
          yM: Number((mod.canvasYM + rowY).toFixed(2)),
          rotationDeg: 0,
          phaseTag: it.phaseTag,
          coolingClass: it.coolingClass,
          rowIndex: mIdx,
          slotIndexInRow: k,
          moduleIndex: mIdx,
          moduleId: mod.moduleId,
        });
        curX = Number((curX + sp.widthM).toFixed(2));
      }
    });

    // Place AC racks + perimeter in-container PAC units inside each AC container/bay!
    let acIdx = 0;
    let pacSeq = 0;
    acMods.forEach((mod, aIdx) => {
      const count = aIdx === acMods.length - 1 ? acQueue.length - acIdx : Math.min(mod.rackCount, acQueue.length - acIdx);
      const startX = 1.2;
      const rowY = Number(((mod.widthM - specs.network_switch.depthM) / 2).toFixed(2));
      let curX = startX;
      for (let k = 0; k < count; k++) {
        const it = acQueue[acIdx++];
        if (!it) break;
        const sp = specs[it.rackType];
        placed.push({
          rackId: it.rackId,
          rackType: it.rackType,
          label: it.label,
          zoneId: 'ac_hall',
          xM: Number((mod.canvasXM + curX).toFixed(2)),
          yM: Number((mod.canvasYM + rowY).toFixed(2)),
          rotationDeg: 0,
          phaseTag: it.phaseTag,
          coolingClass: it.coolingClass,
          rowIndex: aIdx,
          slotIndexInRow: k,
          moduleIndex: aIdx,
          moduleId: mod.moduleId,
        });
        curX = Number((curX + sp.widthM).toFixed(2));
      }

      // Mount perimeter PAC/CRAC unit strictly at the container end-wall periphery (NEVER inline inside rack row!)
      for (let p = 0; p < Math.min(2, mod.pacUnitCount); p++) {
        pacSeq += 1;
        const pacX = p === 0 ? mod.lengthM - 1.2 : 0.2;
        const pacY = Number(((mod.widthM - 2.2) / 2).toFixed(2));
        placed.push({
          rackId: `PAC-${String(pacSeq).padStart(2, '0')}`,
          rackType: 'pac_crah',
          label: `PAC-${pacSeq}`,
          zoneId: 'ac_hall',
          xM: Number((mod.canvasXM + Math.max(0.1, pacX)).toFixed(2)),
          yM: Number((mod.canvasYM + Math.max(0.2, pacY)).toFixed(2)),
          rotationDeg: 90,
          phaseTag: 'day1_active',
          coolingClass: 'ac',
          rowIndex: -1,
          slotIndexInRow: p,
          moduleIndex: aIdx,
          moduleId: mod.moduleId,
        });
      }
    });

    return placed;
  }

  // --- PATH B: BnM HALLS (Strict 0.6m DC Tile Grid Alignment + Perimeter-Locked PAC/CRAH Units!) ---
  const egressM = snapToDcTileGrid(getPlaybookRuleValue(playbook, 'LAY-02', 1.8));

  const placeInBnmZone = (
    items: typeof dlcQueue,
    zoneId: FacilityZoneId,
    hall: HallZoneDimensions,
    pacCountForHall: number
  ): PlacedFacilityRack[] => {
    const placed: PlacedFacilityRack[] = [];
    const zoneObstructions = facility.obstructions.filter((o) => o.zoneId === zoneId);
    const padX = Math.max(DC_TILE_GRID_M * 2, Math.min(egressM, snapToDcTileGrid(hall.lengthM * 0.08)));
    const padY = Math.max(DC_TILE_GRID_M * 2, Math.min(egressM, snapToDcTileGrid(hall.widthM * 0.1)));
    const pacWallReserveY = pacCountForHall > 0 ? 1.8 : 0;

    // Row pitch snapped cleanly to 0.6m DC tiles so aisles are uniform & realistic!
    const rawRowPitch =
      specs.compute_dlc.depthM +
      specs.compute_dlc.frontClearanceM +
      specs.compute_dlc.rearClearanceM;
    const rowPitchY = Math.max(3.0, Math.ceil(rawRowPitch / DC_TILE_GRID_M) * DC_TILE_GRID_M);

    let rowIdx = 0;
    let slotIdx = 0;
    let curX = padX;
    let curY = snapToDcTileGrid(padY);

    const isBlocked = (x: number, y: number, w: number, d: number): boolean => {
      for (let i = 0; i < zoneObstructions.length; i++) {
        const ob = zoneObstructions[i];
        if (rectsOverlap(x, y, w, d, ob.xM, ob.yM, ob.widthM, ob.depthM, 0.04)) return true;
      }
      return false;
    };

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sp = specs[it.rackType] ?? specs.compute_dlc;
      const wM = sp.widthM;
      const dM = sp.depthM;
      const rotationDeg: 0 | 90 | 180 | 270 =
        facility.rackPattern === 'u_shaped' && rowIdx % 2 === 1 && slotIdx === 0
          ? 90
          : rowIdx % 2 === 1
            ? 180
            : 0;

      let attempts = 0;
      while (attempts < 80) {
        attempts += 1;
        if (curX + wM > hall.lengthM - padX + 0.05) {
          rowIdx += 1;
          slotIdx = 0;
          curX = padX;
          curY = snapToDcTileGrid(padY + rowIdx * rowPitchY);
        }
        if (!isBlocked(curX, curY, wM, dM)) break;
        curX = Number((curX + DC_TILE_GRID_M).toFixed(2));
      }

      placed.push({
        rackId: it.rackId,
        rackType: it.rackType,
        label: it.label,
        zoneId,
        xM: Number(curX.toFixed(2)),
        yM: Number(curY.toFixed(2)),
        rotationDeg,
        phaseTag: it.phaseTag,
        coolingClass: it.coolingClass,
        rowIndex: rowIdx,
        slotIndexInRow: slotIdx,
      });

      // Butt flush along row (zero misaligned gaps!)
      curX = Number((curX + wM).toFixed(2));
      slotIdx += 1;
    }

    // Place Perimeter PAC / CRAH Units strictly around outer walls (Bottom -> Right -> Left -> Top) with ZERO overlap!
    if (pacCountForHall > 0 && pacWallReserveY > 0) {
      const pacSp = specs.pac_crah;
      const pacPitch = pacSp.widthM + 0.4; // 2.6m pitch between 2.2m CRAH cabinets
      const candidateSlots: Array<{ xM: number; yM: number; rot: 0 | 90 | 180 | 270 }> = [];

      // 1. Bottom perimeter wall (horizontal, facing up into hall)
      const botY = Number(Math.max(0.15, hall.widthM - pacSp.depthM - 0.15).toFixed(2));
      for (let x = 0.6; x + pacSp.widthM <= hall.lengthM - 0.4; x = Number((x + pacPitch).toFixed(2))) {
        candidateSlots.push({ xM: snapToDcTileGrid(x), yM: botY, rot: 0 });
      }
      // 2. Right perimeter wall (rotated 90deg: w=1.0m, d=2.2m)
      const rightX = Number(Math.max(0.15, hall.lengthM - pacSp.depthM - 0.15).toFixed(2));
      for (let y = 0.6; y + pacSp.widthM <= botY - 0.4; y = Number((y + pacPitch).toFixed(2))) {
        candidateSlots.push({ xM: rightX, yM: snapToDcTileGrid(y), rot: 90 });
      }
      // 3. Left perimeter wall (rotated 270deg: w=1.0m, d=2.2m)
      for (let y = 0.6; y + pacSp.widthM <= botY - 0.4; y = Number((y + pacPitch).toFixed(2))) {
        candidateSlots.push({ xM: 0.15, yM: snapToDcTileGrid(y), rot: 270 });
      }
      // 4. Top perimeter wall (horizontal, facing down into hall)
      for (let x = 1.6; x + pacSp.widthM <= rightX - 0.4; x = Number((x + pacPitch).toFixed(2))) {
        candidateSlots.push({ xM: snapToDcTileGrid(x), yM: 0.15, rot: 180 });
      }

      let placedPac = 0;
      for (let s = 0; s < candidateSlots.length && placedPac < pacCountForHall; s++) {
        const slot = candidateSlots[s];
        const sw = slot.rot === 90 || slot.rot === 270 ? pacSp.depthM : pacSp.widthM;
        const sd = slot.rot === 90 || slot.rot === 270 ? pacSp.widthM : pacSp.depthM;
        const collidesExisting = placed.some((ex) => {
          const efp = getEffectiveRackFootprintM(ex, specs);
          return rectsOverlap(slot.xM, slot.yM, sw, sd, ex.xM, ex.yM, efp.wM, efp.dM, 0.04);
        });
        if (!collidesExisting && !isBlocked(slot.xM, slot.yM, sw, sd)) {
          placedPac += 1;
          placed.push({
            rackId: `PAC-${String(placedPac).padStart(2, '0')}`,
            rackType: 'pac_crah',
            label: `PAC-${placedPac}`,
            zoneId,
            xM: slot.xM,
            yM: slot.yM,
            rotationDeg: slot.rot,
            phaseTag: 'day1_active',
            coolingClass: 'ac',
            rowIndex: -1,
            slotIndexInRow: placedPac - 1,
          });
        }
      }
    }

    return placed;
  };

  const pacCountAcHall = resolvePerimeterPacCount(acHallItKw);
  const placedDlc = placeInBnmZone(
    dlcQueue,
    'dlc_hall',
    facility.dlcHall,
    separateAcZone ? 0 : pacCountAcHall
  );
  const placedAc = separateAcZone
    ? placeInBnmZone(acQueue, 'ac_hall', facility.acHall, Math.max(2, pacCountAcHall))
    : [];

  return [...placedDlc, ...placedAc];
}

/**
 * Validates a proposed drag-drop coordinate on the 2D floor plan against tile alignment,
 * hall bounds, pillar/obstruction overlap, rack collisions, and perimeter-only PAC rules.
 */
export function validateRackDrop(params: {
  facility: PhysicalFacilityModel;
  rack: PlacedFacilityRack;
  proposedXM: number;
  proposedYM: number;
  proposedZoneId: FacilityZoneId;
  allRacks: PlacedFacilityRack[];
}): { valid: boolean; snappedXM: number; snappedYM: number; reason?: string } {
  const { facility, rack, proposedXM, proposedYM, proposedZoneId, allRacks } = params;
  const specs = ensureFullRackSpecs(facility.rackSpecs);
  const sp = specs[rack.rackType] ?? specs.compute_dlc;
  const fp = getEffectiveRackFootprintM({ ...rack, zoneId: proposedZoneId }, specs);
  const hall = proposedZoneId === 'ac_hall' ? facility.acHall : facility.dlcHall;

  let sx = snapToDcTileGrid(Math.max(0, proposedXM));
  let sy = snapToDcTileGrid(Math.max(0, proposedYM));

  // Perimeter-only PAC/CRAH units snap strictly to the nearest perimeter wall!
  if (sp.perimeterOnly) {
    const distTop = sy;
    const distBot = Math.abs(hall.widthM - fp.dM - sy);
    const distLeft = sx;
    const distRight = Math.abs(hall.lengthM - fp.wM - sx);
    const m = Math.min(distTop, distBot, distLeft, distRight);
    if (m === distTop) sy = 0.15;
    else if (m === distBot) sy = Number(Math.max(0.15, hall.widthM - fp.dM - 0.15).toFixed(2));
    else if (m === distLeft) sx = 0.15;
    else sx = Number(Math.max(0.15, hall.lengthM - fp.wM - 0.15).toFixed(2));
  } else {
    // Row-lock magnetism: if dropped within 0.35m of another rack's row Y, lock flush to that row!
    for (let i = 0; i < allRacks.length; i++) {
      const other = allRacks[i];
      if (other.rackId === rack.rackId || other.zoneId !== proposedZoneId || other.rackType === 'pac_crah') {
        continue;
      }
      if (Math.abs(other.yM - sy) <= 0.35) {
        sy = other.yM;
        break;
      }
    }
  }

  // Check pillar/obstruction collision
  const obs = facility.obstructions.filter((o) => o.zoneId === proposedZoneId);
  for (let i = 0; i < obs.length; i++) {
    const ob = obs[i];
    if (rectsOverlap(sx, sy, fp.wM, fp.dM, ob.xM, ob.yM, ob.widthM, ob.depthM, 0.02)) {
      return {
        valid: false,
        snappedXM: sx,
        snappedYM: sy,
        reason: `Blocked by ${ob.label} obstruction`,
      };
    }
  }

  // Check overlap with other placed racks
  for (let i = 0; i < allRacks.length; i++) {
    const other = allRacks[i];
    if (other.rackId === rack.rackId || other.zoneId !== proposedZoneId) continue;
    const ofp = getEffectiveRackFootprintM(other, specs);
    if (rectsOverlap(sx, sy, fp.wM, fp.dM, other.xM, other.yM, ofp.wM, ofp.dM, 0.02)) {
      return {
        valid: false,
        snappedXM: sx,
        snappedYM: sy,
        reason: `Overlaps ${other.label}`,
      };
    }
  }

  return { valid: true, snappedXM: sx, snappedYM: sy };
}

export function evaluatePhysicalFacility(params: {
  facility: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
}): PhysicalFacilityEvaluation {
  const { facility, playbook } = params;
  const specs = ensureFullRackSpecs(facility.rackSpecs);
  const findings: FacilityValidationFinding[] = [];
  const slabLimit = getPlaybookRuleValue(playbook, 'LAY-03', 1500);
  const enforceNet02 = isPlaybookRuleEnabled(playbook, 'NET-02');
  const inRackImpact = getInRackSwitchCascadeImpact(facility.inRackSwitchMode, playbook);
  const cduTopology = resolveEffectiveCduTopology(facility, playbook);

  const isMdc =
    facility.enclosureMode === 'mdc_isolated_containers' ||
    facility.enclosureMode === 'mdc_mated_multi_module';
  const separateAcZone = facility.enclosureMode === 'bnm_separate_dlc_ac' || isMdc;

  const day1ItRacks = facility.placedRacks.filter(
    (r) => r.phaseTag === 'day1_active' && r.rackType !== 'pac_crah'
  );
  const phase2Racks = facility.placedRacks.filter((r) => r.phaseTag === 'day2_reserved');
  const perimeterPacCount = facility.placedRacks.filter((r) => r.rackType === 'pac_crah').length;
  const floorCduCount = facility.placedRacks.filter((r) => r.rackType === 'cdu_cooling').length;

  let overflowRackCount = 0;
  let collisionCount = 0;
  let pillarConflictCount = 0;
  let clearanceWarningCount = 0;
  let acInDlcViolationCount = 0;
  let pacInlineViolationCount = 0;
  let totalWeightKg = 0;
  let heaviestRackKg = 0;

  const overflowIds: string[] = [];
  const collisionIds: string[] = [];
  const pillarIds: string[] = [];
  const acInDlcIds: string[] = [];

  for (let i = 0; i < facility.placedRacks.length; i++) {
    const r = facility.placedRacks[i];
    const hall = r.zoneId === 'ac_hall' ? facility.acHall : facility.dlcHall;
    const fp = getEffectiveRackFootprintM(r, specs);
    const sp = specs[r.rackType] ?? specs.compute_dlc;
    const rackKg =
      sp.typicalWeightKg +
      (r.rackType === 'compute_dlc' ? inRackImpact.addedSwitchKgPerComputeRack : 0);
    if (r.phaseTag === 'day1_active') {
      totalWeightKg += rackKg;
    }
    if (rackKg > heaviestRackKg) heaviestRackKg = rackKg;

    if (!isMdc && r.rackType !== 'pac_crah' && r.phaseTag === 'day1_active') {
      const outOfBounds =
        r.xM < 0 ||
        r.yM < 0 ||
        r.xM + fp.wM > hall.lengthM + 0.05 ||
        r.yM + fp.dM > hall.widthM + 0.05;
      if (outOfBounds) {
        overflowRackCount += 1;
        overflowIds.push(r.rackId);
      }
    }

    // Verify perimeter-only PAC units are actually along the wall periphery (not dropped inside IT rows)
    if (!isMdc && r.rackType === 'pac_crah') {
      const nearWall =
        r.xM <= 0.6 ||
        r.yM <= 0.6 ||
        r.xM + fp.wM >= hall.lengthM - 0.6 ||
        r.yM + fp.dM >= hall.widthM - 0.6;
      if (!nearWall) pacInlineViolationCount += 1;
    }

    const zoneObs = facility.obstructions.filter((o) => o.zoneId === r.zoneId);
    for (let oIdx = 0; oIdx < zoneObs.length; oIdx++) {
      const ob = zoneObs[oIdx];
      if (rectsOverlap(r.xM, r.yM, fp.wM, fp.dM, ob.xM, ob.yM, ob.widthM, ob.depthM, 0.02)) {
        pillarConflictCount += 1;
        pillarIds.push(r.rackId);
        break;
      }
    }

    if (
      enforceNet02 &&
      separateAcZone &&
      r.zoneId === 'dlc_hall' &&
      r.coolingClass === 'ac' &&
      (r.rackType === 'network_switch' || r.rackType === 'storage_ac')
    ) {
      acInDlcViolationCount += 1;
      acInDlcIds.push(r.rackId);
    }

    for (let j = i + 1; j < facility.placedRacks.length; j++) {
      const b = facility.placedRacks[j];
      if (b.zoneId !== r.zoneId) continue;
      const bfp = getEffectiveRackFootprintM(b, specs);
      if (rectsOverlap(r.xM, r.yM, fp.wM, fp.dM, b.xM, b.yM, bfp.wM, bfp.dM, 0.02)) {
        collisionCount += 1;
        collisionIds.push(`${r.rackId}/${b.rackId}`);
      } else if (r.rackType !== 'pac_crah' && b.rackType !== 'pac_crah') {
        const xOverlap = r.xM < b.xM + bfp.wM - 0.1 && r.xM + fp.wM > b.xM + 0.1;
        if (xOverlap) {
          const gapY = Math.max(b.yM - (r.yM + fp.dM), r.yM - (b.yM + bfp.dM));
          const minRequiredGap = Math.min(fp.frontM, fp.rearM);
          if (gapY >= 0 && gapY < minRequiredGap - 0.05) {
            clearanceWarningCount += 1;
          }
        }
      }
    }
  }

  const dlcHallAreaM2 = Number((facility.dlcHall.lengthM * facility.dlcHall.widthM).toFixed(1));
  const acHallAreaM2 = separateAcZone
    ? Number((facility.acHall.lengthM * facility.acHall.widthM).toFixed(1))
    : 0;
  const activeFootprintAreaM2 = Math.max(
    1,
    day1ItRacks.reduce((acc, r) => {
      const fp = getEffectiveRackFootprintM(r, specs);
      return acc + fp.wM * (fp.dM + (fp.frontM + fp.rearM) * 0.5);
    }, 0)
  );
  const effectiveSlabLoadKgPerM2 = Math.round(totalWeightKg / activeFootprintAreaM2);

  const tallestRackM = Math.max(specs.compute_dlc.heightM, specs.network_switch.heightM);
  const verticalStackRequiredM = Number(
    (facility.raisedFloorHeightM + tallestRackM + facility.overheadContainmentM).toFixed(2)
  );
  const verticalStackAvailableM = facility.dlcHall.clearHeightM;
  const verticalClearanceOk = verticalStackAvailableM >= verticalStackRequiredM;

  const freightLiftOk =
    facility.floorLevel === 0 ||
    (facility.freightLiftCapacityKg >= heaviestRackKg &&
      facility.freightLiftHeightM >= tallestRackM + 0.1 &&
      facility.freightLiftWidthM >= specs.compute_dlc.widthM + 0.4);

  const verticalCableLegMeters =
    facility.cableRoutingMode === 'underfloor_plenum' && facility.raisedFloorHeightM >= 0.45
      ? Number((0.9 + facility.raisedFloorHeightM).toFixed(2))
      : Number((tallestRackM + 0.45).toFixed(2));

  const effectiveInterZoneBridgeMeters =
    facility.enclosureMode === 'bnm_separate_dlc_ac'
      ? facility.interZoneCorridorMeters
      : facility.enclosureMode === 'mdc_isolated_containers'
        ? Math.max(6, facility.mdcLand.containerSpacingM + 4)
        : 0;

  if (overflowRackCount > 0) {
    findings.push({
      id: 'find-overflow',
      ruleId: 'LAY-01',
      severity: 'violation',
      headline: `${overflowRackCount} Day-1 rack(s) overflow hall bounds`,
      detail: `Hall fits ${day1ItRacks.length - overflowRackCount} of ${day1ItRacks.length} required racks. Expand hall dimensions or click Auto-Refit.`,
      rackIds: overflowIds,
    });
  } else {
    findings.push({
      id: 'find-fit-ok',
      ruleId: 'LAY-01',
      severity: 'pass',
      headline: `All ${day1ItRacks.length} Day-1 IT racks fit cleanly on 0.6m DC tile grid${perimeterPacCount > 0 ? ` (+${perimeterPacCount} perimeter PACs)` : ''}${phase2Racks.length > 0 ? ` (+${phase2Racks.length} EXP shells)` : ''}`,
      detail: `Validated with per-rack front/rear clearances (${specs.compute_dlc.frontClearanceM}m / ${specs.compute_dlc.rearClearanceM}m) · CDU mode: ${cduTopology.replace(/_/g, ' ')}.`,
    });
  }

  if (pillarConflictCount > 0) {
    findings.push({
      id: 'find-pillar',
      ruleId: 'LAY-03',
      severity: 'violation',
      headline: `${pillarConflictCount} rack(s) collide with structural pillar / obstruction`,
      detail: `Click "Auto-Refit Around Pillars" or drag ${pillarIds.join(', ')} clear of marked obstructions.`,
      rackIds: pillarIds,
    });
  }
  if (collisionCount > 0) {
    findings.push({
      id: 'find-collision',
      ruleId: 'LAY-01',
      severity: 'violation',
      headline: `${collisionCount} overlapping rack footprint(s) detected`,
      detail: `Overlapping pairs: ${collisionIds.slice(0, 4).join(', ')}.`,
    });
  }
  if (pacInlineViolationCount > 0) {
    findings.push({
      id: 'find-pac-periph',
      ruleId: 'LAY-02',
      severity: 'violation',
      headline: `${pacInlineViolationCount} PAC/CRAH unit(s) not on hall periphery`,
      detail: `Perimeter PAC/CRAH units must stay along outer walls — never lined inside compute/network rows.`,
    });
  }
  if (clearanceWarningCount > 0) {
    findings.push({
      id: 'find-clearance',
      ruleId: 'LAY-01',
      severity: 'warning',
      headline: `${clearanceWarningCount} aisle clearance pinch(es) below Playbook LAY-01`,
      detail: `Two facing rows are closer than the configured service clearance; widen row spacing or adjust per-rack clearance.`,
    });
  }
  if (acInDlcViolationCount > 0) {
    findings.push({
      id: 'find-net02',
      ruleId: 'NET-02',
      severity: 'violation',
      headline: `Playbook NET-02: ${acInDlcViolationCount} AC rack(s) placed inside zero-CRAC DLC zone`,
      detail: `Move ${acInDlcIds.join(', ')} into the AC Hall/Container or switch them to DLC-cooled switches.`,
      rackIds: acInDlcIds,
    });
  }
  if (!verticalClearanceOk && !isMdc) {
    findings.push({
      id: 'find-height',
      ruleId: 'LAY-02',
      severity: 'violation',
      headline: `Clear-height shortfall (${verticalStackAvailableM}m available vs ${verticalStackRequiredM}m needed)`,
      detail: `Raised floor (${facility.raisedFloorHeightM}m) + ${tallestRackM}m rack + ${facility.overheadContainmentM}m overhead containment exceeds hall ceiling.`,
    });
  }
  if (!freightLiftOk && !isMdc) {
    findings.push({
      id: 'find-lift',
      ruleId: 'LAY-03',
      severity: 'violation',
      headline: `Upper-floor freight lift constraint (Floor ${facility.floorLevel})`,
      detail: `Heaviest rack (${heaviestRackKg} kg / ${tallestRackM}m H) exceeds freight lift rating (${facility.freightLiftCapacityKg} kg / ${facility.freightLiftHeightM}m H).`,
    });
  }
  if (effectiveSlabLoadKgPerM2 > slabLimit) {
    findings.push({
      id: 'find-slab',
      ruleId: 'LAY-03',
      severity: 'warning',
      headline: `Slab loading ${effectiveSlabLoadKgPerM2} kg/m² exceeds Playbook LAY-03 (${slabLimit} kg/m²)`,
      detail: `Specify structural spreader plates / reinforced plinths for dense DLC compute rows.`,
    });
  }

  const modeLabels: Record<FacilityEnclosureMode, string> = {
    bnm_single_hall: 'BnM — Single Mixed Hall',
    bnm_separate_dlc_ac: 'BnM — Separate DLC Hall + AC Hall',
    mdc_isolated_containers: 'MDC — Isolated Standalone Containers',
    mdc_mated_multi_module: 'MDC — Mated Multi-Module Hall (Joined Bays)',
  };

  const cduLabels: Record<CduDeploymentTopology, string> = {
    integrated_in_rack: 'Integrated In-Rack CDUs (0 Floor CDU Racks)',
    in_row_floor_cdu: 'In-Row Floor-Standing CDU Racks',
    centralized_plant_skid: 'Centralized Plant / Corridor CDU Skid',
  };

  return {
    enclosureModeLabel: modeLabels[facility.enclosureMode],
    cduTopology,
    cduTopologyLabel: cduLabels[cduTopology],
    totalRequiredDay1Racks: day1ItRacks.length,
    fittedDay1Racks: Math.max(0, day1ItRacks.length - overflowRackCount),
    overflowRackCount,
    phase2ReservedRacks: phase2Racks.length,
    perimeterPacCount,
    floorCduCount,
    collisionCount,
    pillarConflictCount,
    clearanceWarningCount,
    acInDlcViolationCount,
    pacInlineViolationCount,
    dlcHallAreaM2,
    acHallAreaM2,
    effectiveSlabLoadKgPerM2,
    slabLoadLimitKgPerM2: slabLimit,
    verticalStackRequiredM,
    verticalStackAvailableM,
    verticalClearanceOk,
    heaviestRackKg,
    freightLiftOk,
    verticalCableLegMeters,
    effectiveInterZoneBridgeMeters,
    inRackImpact,
    findings,
    allGatesPassed: findings.every((f) => f.severity !== 'violation'),
  };
}

export function evaluateMdcLandPlan(params: {
  mdcLand: MdcLandCampusInput;
  targetFacilityMw: number;
  acSupportLoadKw: number;
}): MdcLandPlanEvaluation {
  const { mdcLand, targetFacilityMw, acSupportLoadKw } = params;
  const effMw = Math.max(0.5, targetFacilityMw || 2.0);
  const grossLandAreaM2 = Number((mdcLand.landLengthM * mdcLand.landWidthM).toFixed(1));
  const grossLandAcres = Number((grossLandAreaM2 / 4046.86).toFixed(2));

  const innerL = Math.max(10, mdcLand.landLengthM - 2 * (mdcLand.boundarySetbackM + mdcLand.perimeterFireRoadM));
  const innerW = Math.max(10, mdcLand.landWidthM - 2 * (mdcLand.boundarySetbackM + mdcLand.perimeterFireRoadM));
  const insideLoopAreaM2 = innerL * innerW;
  const setbackAndRoadAreaM2 = Number(Math.max(0, grossLandAreaM2 - insideLoopAreaM2).toFixed(1));

  const craneAndTurningAreaM2 = Number(
    (innerL * mdcLand.craneOutriggerStripM + Math.PI * mdcLand.trailerTurnRadiusM * 3.2).toFixed(1)
  );

  const heatRejectionM2 = Math.round(effMw * 46);
  const waterTanksAndPumpsM2 = Math.round(35 + effMw * 9);
  const electricalSubstationM2 = Math.round(55 + effMw * 18);
  const dgAndFuelYardM2 = Math.round(60 + effMw * 26);
  const mepUtilityYardAreaM2 =
    heatRejectionM2 + waterTanksAndPumpsM2 + electricalSubstationM2 + dgAndFuelYardM2;

  const adminStagingAreaM2 = Math.max(80, mdcLand.adminStagingAreaM2);
  const netBuildableComputeAreaM2 = Number(
    Math.max(
      0,
      insideLoopAreaM2 - craneAndTurningAreaM2 - mepUtilityYardAreaM2 - adminStagingAreaM2
    ).toFixed(1)
  );

  const usableRatio = insideLoopAreaM2 > 0 ? netBuildableComputeAreaM2 / insideLoopAreaM2 : 0;
  const netBuildableLengthM = Number((innerL * Math.max(0.25, Math.sqrt(usableRatio))).toFixed(1));
  const netBuildableWidthM = Number(
    (netBuildableLengthM > 0 ? netBuildableComputeAreaM2 / netBuildableLengthM : 0).toFixed(1)
  );

  const acSupportModulesNeeded = acSupportLoadKw > 40 ? Math.max(1, Math.ceil(acSupportLoadKw / 450)) : 0;
  const acSupportFootprint =
    acSupportModulesNeeded *
    (MDC_MODULE_CATALOG.ac_500kw.lengthM + 3) *
    (MDC_MODULE_CATALOG.ac_500kw.widthM + 2.5);

  const sizes: MdcModuleSizeId[] = ['dlc_2mw', 'dlc_1mw', 'ac_500kw'];
  const topologies: Array<'mated' | 'isolated'> = ['mated', 'isolated'];
  const candidates: MdcContainerCandidateEval[] = [];

  sizes.forEach((sz) => {
    const spec = MDC_MODULE_CATALOG[sz];
    const tr = selectSmallestCompatibleTrailer(spec.lengthM, spec.widthM, spec.heightM, spec.lengthM * spec.widthM * 0.24);
    topologies.forEach((topo) => {
      const day1Mods = Math.max(1, Math.ceil(effMw / spec.capacityMw));
      const p2Mods = Math.max(0, Math.ceil((day1Mods * mdcLand.phase2GrowthPct) / 100));
      const totalMods = day1Mods + p2Mods + acSupportModulesNeeded;

      const perModFootprint =
        topo === 'mated'
          ? (spec.lengthM + 3.0) * (spec.widthM + 0.35)
          : (spec.lengthM + 4.0) * (spec.widthM + mdcLand.containerSpacingM);

      const computeFootprintNeededM2 = Number(
        ((day1Mods + p2Mods) * perModFootprint + acSupportFootprint).toFixed(1)
      );
      const fitsOnNetLand = computeFootprintNeededM2 <= netBuildableComputeAreaM2;
      const landUtilizationPct =
        netBuildableComputeAreaM2 > 0
          ? Math.round((computeFootprintNeededM2 / netBuildableComputeAreaM2) * 100)
          : 999;
      const outdoorFiberBridgeM =
        topo === 'isolated' ? Number((mdcLand.containerSpacingM + 4.0).toFixed(1)) : 0;

      let score = fitsOnNetLand ? 65 : 15;
      if (fitsOnNetLand && landUtilizationPct <= 85) score += 15;
      if (sz === 'dlc_2mw' && effMw >= 2) score += 12;
      if (sz === 'dlc_1mw' && effMw < 2 && effMw >= 0.8) score += 10;
      if (sz === 'ac_500kw' && effMw < 0.8) score += 10;
      if (topo === 'mated' && day1Mods >= 2) score += 8;
      if (topo === 'isolated' && day1Mods === 1) score += 5;

      const verdictNote = fitsOnNetLand
        ? `Fits cleanly (${landUtilizationPct}% of net compute land · ${tr.shortLabel}): ${day1Mods}× Day-1 + ${p2Mods}× Phase-2${acSupportModulesNeeded > 0 ? ` + ${acSupportModulesNeeded}× AC Support` : ''}.`
        : `Overflows net buildable compute area by ${Math.round(computeFootprintNeededM2 - netBuildableComputeAreaM2)} m² (${landUtilizationPct}%).`;

      candidates.push({
        optionId: `${sz}_${topo}`,
        moduleSizeId: sz,
        moduleLabel: spec.label,
        topology: topo,
        topologyLabel:
          topo === 'mated' ? 'Mated Multi-Module Hall (Joined Bays)' : 'Isolated Standalone Containers',
        moduleLengthM: spec.lengthM,
        moduleWidthM: spec.widthM,
        moduleCapacityMw: spec.capacityMw,
        day1ModulesNeeded: day1Mods,
        acSupportModulesNeeded,
        phase2ModulesPlanned: p2Mods,
        totalModules: totalMods,
        computeFootprintNeededM2,
        fitsOnNetLand,
        landUtilizationPct,
        outdoorFiberBridgeM,
        trailerShortLabel: tr.shortLabel,
        recommendationScore: score,
        verdictNote,
      });
    });
  });

  candidates.sort((a, b) => b.recommendationScore - a.recommendationScore);
  const recommendedOption = candidates[0];
  const fitsDay1Mandate = candidates.some((c) => c.fitsOnNetLand);

  const headlineSummary = fitsDay1Mandate
    ? `Gross ${grossLandAreaM2.toLocaleString()} m² (${grossLandAcres} ac) → Net ${netBuildableComputeAreaM2.toLocaleString()} m² compute buildable. Recommended: ${recommendedOption.day1ModulesNeeded}× ${recommendedOption.moduleLabel} (${recommendedOption.topologyLabel} · ${recommendedOption.trailerShortLabel}) + ${recommendedOption.phase2ModulesPlanned} Phase-2 bays.`
    : `Land constraint alert: Net buildable compute area (${netBuildableComputeAreaM2.toLocaleString()} m²) is tight for ${effMw} MW + ${mdcLand.phase2GrowthPct}% Phase-2 growth. Increase plot size or reduce Phase-2 reserve.`;

  return {
    grossLandAreaM2,
    grossLandAcres,
    setbackAndRoadAreaM2,
    craneAndTurningAreaM2,
    mepUtilityYardAreaM2,
    adminStagingAreaM2,
    netBuildableComputeAreaM2,
    netBuildableLengthM,
    netBuildableWidthM,
    mepYardBreakdown: {
      heatRejectionM2,
      waterTanksAndPumpsM2,
      electricalSubstationM2,
      dgAndFuelYardM2,
    },
    candidates,
    recommendedOption,
    fitsDay1Mandate,
    headlineSummary,
  };
}

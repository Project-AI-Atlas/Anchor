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
  | 'mmr_border';

export type InRackSwitchMountingMode =
  | 'dedicated_network_racks'
  | 'in_rack_oob_ns_tor'
  | 'in_rack_dlc_l1_leaf';

export type CableRoutingPathMode = 'overhead_tray' | 'underfloor_plenum';

export type MdcModuleSizeId = 'ac_500kw' | 'dlc_1mw' | 'dlc_2mw';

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
  totalRequiredDay1Racks: number;
  fittedDay1Racks: number;
  overflowRackCount: number;
  phase2ReservedRacks: number;
  collisionCount: number;
  pillarConflictCount: number;
  clearanceWarningCount: number;
  acInDlcViolationCount: number;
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
    label: '0.5 MW AC Container (40-ft HC)',
    capacityMw: 0.5,
    lengthM: 12.2,
    widthM: 3.4,
    heightM: 3.2,
    maxRacks: 14,
    cooling: 'ac',
  },
  dlc_1mw: {
    label: '1.0 MW Small DLC Container',
    capacityMw: 1.0,
    lengthM: 12.2,
    widthM: 3.8,
    heightM: 3.4,
    maxRacks: 6,
    cooling: 'dlc',
  },
  dlc_2mw: {
    label: '2.0 MW Large DLC Module',
    capacityMw: 2.0,
    lengthM: 15.0,
    widthM: 4.5,
    heightM: 3.6,
    maxRacks: 10,
    cooling: 'dlc',
  },
};

export function createDefaultRackSpecs(
  defaultClearanceM = 1.0
): Record<FacilityRackType, RackFootprintSpec> {
  return {
    compute_dlc: {
      rackType: 'compute_dlc',
      displayLabel: 'DLC Compute Rack',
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
      displayLabel: 'Network Leaf/Spine Rack',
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
      displayLabel: 'Tiered Storage Rack',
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
      displayLabel: 'In-Row CDU / Manifold',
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
      displayLabel: 'Telecom MMR / Border',
      widthM: 0.8,
      depthM: 1.2,
      heightM: 2.2,
      frontClearanceM: defaultClearanceM,
      rearClearanceM: defaultClearanceM,
      typicalWeightKg: 420,
      defaultCooling: 'ac',
    },
  };
}

export function createDefaultPhysicalFacilityModel(
  playbook?: AnchorPlaybookSet
): PhysicalFacilityModel {
  const defaultClear = getPlaybookRuleValue(playbook, 'LAY-01', 1.0);
  const fireRoad = getPlaybookRuleValue(playbook, 'LAY-04', 6.0);
  const adminM2 = getPlaybookRuleValue(playbook, 'LAY-05', 220);
  return {
    enclosureMode: 'bnm_single_hall',
    layoutBasis: 'provisional_envelope',
    rackPattern: 'parallel_rows',
    inRackSwitchMode: 'dedicated_network_racks',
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
    phase2GrowthRacks: 4,
    rackSpecs: createDefaultRackSpecs(defaultClear),
    hallBlueprintUnderlay: null,
    obstructions: [],
    placedRacks: [],
    hasManualRackPlacements: false,
    mdcLand: {
      landLengthM: 85,
      landWidthM: 55,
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
  specs: Record<FacilityRackType, RackFootprintSpec>
): { wM: number; dM: number; frontM: number; rearM: number } {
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

export function autoArrangeFacilityRacks(params: {
  facility: PhysicalFacilityModel;
  computeRackCount: number;
  storageRackCount: number;
  networkRackCount: number;
  cduRackCount: number;
  switchesAirCooled: boolean;
  spinePlacement: 'middle_of_row' | 'end_of_row';
  playbook?: AnchorPlaybookSet;
}): PlacedFacilityRack[] {
  const {
    facility,
    computeRackCount,
    storageRackCount,
    networkRackCount,
    cduRackCount,
    switchesAirCooled,
    spinePlacement,
    playbook,
  } = params;

  const egressM = getPlaybookRuleValue(playbook, 'LAY-02', 1.5);
  const separateAcZone =
    facility.enclosureMode === 'bnm_separate_dlc_ac' ||
    facility.enclosureMode === 'mdc_isolated_containers';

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
      rackId: `P2-C${String(i + 1).padStart(2, '0')}`,
      rackType: 'compute_dlc',
      label: `P2-${i + 1}`,
      phaseTag: 'day2_reserved',
      coolingClass: 'dlc',
    });
  }
  for (let i = 0; i < cduRackCount; i++) {
    dlcQueue.push({
      rackId: `CDU-${i + 1}`,
      rackType: 'cdu_cooling',
      label: `CDU-${i + 1}`,
      phaseTag: 'day1_active',
      coolingClass: 'dlc',
    });
  }

  const effNetRacks = Math.max(1, networkRackCount);
  const netGoesToAc = separateAcZone && switchesAirCooled;
  for (let i = 0; i < effNetRacks; i++) {
    const item = {
      rackId: `N${String(i + 1).padStart(2, '0')}`,
      rackType: 'network_switch' as const,
      label: `NET-${i + 1}`,
      phaseTag: 'day1_active' as const,
      coolingClass: (switchesAirCooled ? 'ac' : 'dlc') as 'ac' | 'dlc',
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

  const placeInZone = (
    items: typeof dlcQueue,
    zoneId: FacilityZoneId,
    hall: HallZoneDimensions
  ): PlacedFacilityRack[] => {
    const placed: PlacedFacilityRack[] = [];
    const zoneObstructions = facility.obstructions.filter((o) => o.zoneId === zoneId);
    const padX = Math.min(egressM, Math.max(0.8, hall.lengthM * 0.08));
    const padY = Math.min(egressM, Math.max(0.8, hall.widthM * 0.08));

    const maxRowPitchY =
      facility.rackSpecs.compute_dlc.depthM +
      facility.rackSpecs.compute_dlc.frontClearanceM +
      facility.rackSpecs.compute_dlc.rearClearanceM;

    let rowIdx = 0;
    let slotIdx = 0;
    let curX = padX;
    let curY = padY;

    const isBlocked = (x: number, y: number, w: number, d: number): boolean => {
      for (let i = 0; i < zoneObstructions.length; i++) {
        const ob = zoneObstructions[i];
        if (rectsOverlap(x, y, w, d, ob.xM, ob.yM, ob.widthM, ob.depthM, 0.05)) return true;
      }
      return false;
    };

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sp = facility.rackSpecs[it.rackType] ?? facility.rackSpecs.compute_dlc;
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
          curY = Number((padY + rowIdx * maxRowPitchY).toFixed(2));
        }
        if (!isBlocked(curX, curY, wM, dM)) break;
        curX = Number((curX + 0.4).toFixed(2));
      }

      const modCap =
        facility.enclosureMode === 'mdc_isolated_containers'
          ? MDC_MODULE_CATALOG[facility.mdcLand.selectedModuleSize].maxRacks
          : 12;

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
        moduleIndex:
          facility.enclosureMode === 'mdc_isolated_containers' ||
          facility.enclosureMode === 'mdc_mated_multi_module'
            ? Math.floor(i / Math.max(1, modCap))
            : undefined,
      });

      curX = Number((curX + wM + 0.05).toFixed(2));
      slotIdx += 1;
    }

    return placed;
  };

  const placedDlc = placeInZone(dlcQueue, 'dlc_hall', facility.dlcHall);
  const placedAc = separateAcZone ? placeInZone(acQueue, 'ac_hall', facility.acHall) : [];

  return [...placedDlc, ...placedAc];
}

export function evaluatePhysicalFacility(params: {
  facility: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
}): PhysicalFacilityEvaluation {
  const { facility, playbook } = params;
  const findings: FacilityValidationFinding[] = [];
  const slabLimit = getPlaybookRuleValue(playbook, 'LAY-03', 1500);
  const enforceNet02 = isPlaybookRuleEnabled(playbook, 'NET-02');
  const inRackImpact = getInRackSwitchCascadeImpact(facility.inRackSwitchMode, playbook);

  const separateAcZone =
    facility.enclosureMode === 'bnm_separate_dlc_ac' ||
    facility.enclosureMode === 'mdc_isolated_containers';

  const day1Racks = facility.placedRacks.filter((r) => r.phaseTag === 'day1_active');
  const phase2Racks = facility.placedRacks.filter((r) => r.phaseTag === 'day2_reserved');

  let overflowRackCount = 0;
  let collisionCount = 0;
  let pillarConflictCount = 0;
  let clearanceWarningCount = 0;
  let acInDlcViolationCount = 0;
  let totalWeightKg = 0;
  let heaviestRackKg = 0;

  const overflowIds: string[] = [];
  const collisionIds: string[] = [];
  const pillarIds: string[] = [];
  const acInDlcIds: string[] = [];

  for (let i = 0; i < facility.placedRacks.length; i++) {
    const r = facility.placedRacks[i];
    const hall = r.zoneId === 'ac_hall' ? facility.acHall : facility.dlcHall;
    const fp = getEffectiveRackFootprintM(r, facility.rackSpecs);
    const sp = facility.rackSpecs[r.rackType] ?? facility.rackSpecs.compute_dlc;
    const rackKg =
      sp.typicalWeightKg +
      (r.rackType === 'compute_dlc' ? inRackImpact.addedSwitchKgPerComputeRack : 0);
    if (r.phaseTag === 'day1_active') {
      totalWeightKg += rackKg;
    }
    if (rackKg > heaviestRackKg) heaviestRackKg = rackKg;

    const outOfBounds =
      r.xM < 0 ||
      r.yM < 0 ||
      r.xM + fp.wM > hall.lengthM + 0.05 ||
      r.yM + fp.dM > hall.widthM + 0.05;
    if (outOfBounds && r.phaseTag === 'day1_active') {
      overflowRackCount += 1;
      overflowIds.push(r.rackId);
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
      const bfp = getEffectiveRackFootprintM(b, facility.rackSpecs);
      if (rectsOverlap(r.xM, r.yM, fp.wM, fp.dM, b.xM, b.yM, bfp.wM, bfp.dM, 0.02)) {
        collisionCount += 1;
        collisionIds.push(`${r.rackId}/${b.rackId}`);
      } else {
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
    day1Racks.reduce((acc, r) => {
      const fp = getEffectiveRackFootprintM(r, facility.rackSpecs);
      return acc + fp.wM * (fp.dM + (fp.frontM + fp.rearM) * 0.5);
    }, 0)
  );
  const effectiveSlabLoadKgPerM2 = Math.round(totalWeightKg / activeFootprintAreaM2);

  const tallestRackM = Math.max(
    facility.rackSpecs.compute_dlc.heightM,
    facility.rackSpecs.network_switch.heightM
  );
  const verticalStackRequiredM = Number(
    (facility.raisedFloorHeightM + tallestRackM + facility.overheadContainmentM).toFixed(2)
  );
  const verticalStackAvailableM = facility.dlcHall.clearHeightM;
  const verticalClearanceOk = verticalStackAvailableM >= verticalStackRequiredM;

  const freightLiftOk =
    facility.floorLevel === 0 ||
    (facility.freightLiftCapacityKg >= heaviestRackKg &&
      facility.freightLiftHeightM >= tallestRackM + 0.1 &&
      facility.freightLiftWidthM >= facility.rackSpecs.compute_dlc.widthM + 0.4);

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
      detail: `Hall fits ${day1Racks.length - overflowRackCount} of ${day1Racks.length} required racks. Expand hall length/width, move spines to AC Hall, or click Auto-Refit.`,
      rackIds: overflowIds,
    });
  } else {
    findings.push({
      id: 'find-fit-ok',
      ruleId: 'LAY-01',
      severity: 'pass',
      headline: `All ${day1Racks.length} Day-1 racks fit inside floor envelope (+${phase2Racks.length} Day-2 shell)`,
      detail: `Validated with per-rack front/rear clearances (${facility.rackSpecs.compute_dlc.frontClearanceM}m / ${facility.rackSpecs.compute_dlc.rearClearanceM}m).`,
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
  if (!verticalClearanceOk) {
    findings.push({
      id: 'find-height',
      ruleId: 'LAY-02',
      severity: 'violation',
      headline: `Clear-height shortfall (${verticalStackAvailableM}m available vs ${verticalStackRequiredM}m needed)`,
      detail: `Raised floor (${facility.raisedFloorHeightM}m) + ${tallestRackM}m rack + ${facility.overheadContainmentM}m overhead containment exceeds hall ceiling.`,
    });
  }
  if (!freightLiftOk) {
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

  return {
    enclosureModeLabel: modeLabels[facility.enclosureMode],
    totalRequiredDay1Racks: day1Racks.length,
    fittedDay1Racks: Math.max(0, day1Racks.length - overflowRackCount),
    overflowRackCount,
    phase2ReservedRacks: phase2Racks.length,
    collisionCount,
    pillarConflictCount,
    clearanceWarningCount,
    acInDlcViolationCount,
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
        ? `Fits cleanly (${landUtilizationPct}% of net compute land): ${day1Mods}× Day-1 + ${p2Mods}× Phase-2${acSupportModulesNeeded > 0 ? ` + ${acSupportModulesNeeded}× AC Support` : ''}.`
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
        recommendationScore: score,
        verdictNote,
      });
    });
  });

  candidates.sort((a, b) => b.recommendationScore - a.recommendationScore);
  const recommendedOption = candidates[0];
  const fitsDay1Mandate = candidates.some((c) => c.fitsOnNetLand);

  const headlineSummary = fitsDay1Mandate
    ? `Gross ${grossLandAreaM2.toLocaleString()} m² (${grossLandAcres} ac) → Net ${netBuildableComputeAreaM2.toLocaleString()} m² compute buildable. Recommended: ${recommendedOption.day1ModulesNeeded}× ${recommendedOption.moduleLabel} (${recommendedOption.topologyLabel}) + ${recommendedOption.phase2ModulesPlanned} Phase-2 bays.`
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

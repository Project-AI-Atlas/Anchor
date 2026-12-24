import { describe, expect, it } from 'vitest';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  formatCableLengthMatrixText,
} from './networkFabricEngine';
import {
  autoArrangeFacilityRacks,
  createDefaultPhysicalFacilityModel,
  evaluateMdcLandPlan,
  evaluatePhysicalFacility,
} from './physicalFacilityModel';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import {
  updateIntakeLedgerAndSync,
  updatePhysicalFacilityAndSync,
} from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import { evaluateSiteThermalAndPue } from './siteGeographyAshraeEngine';
import { buildLiveTelemetryDigest } from './voiceTelemetryDigest';

describe('Phase B4 Step 2A — Shared PhysicalFacilityModel, 2D Pillar Layout, MDC Land Optimizer & Bandwidth-Driven L1/L2/L3 + 1m..50m BOM', () => {
  it('computes bandwidth-driven breakout usable ports (800G vs 400G), split Switch/Host optics & exact 1m..50m OEM length matrix', () => {
    const ws = createBlankDealWorkspace('Dharamshala AI Factory');
    const branch = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Dharamshala, Himachal',
      totalFacilityMw: 10,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
      slaAllowancePct: 10,
      workloadBuckets: [{ label: 'MaaS', sharePct: 100 }],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });

    const native800 = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      {
        ...createDefaultNetworkFabricInput(branch.strategyPhysics),
        hostPortSpeedGbps: 800,
        ewBreakoutMode: 'auto_by_host_speed',
      },
      branch.intakeLedger,
      branch.physicalFacility,
      STARTER_ANCHOR_PLAYBOOK
    );

    const breakout400 = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      {
        ...createDefaultNetworkFabricInput(branch.strategyPhysics),
        hostPortSpeedGbps: 400,
        ewBreakoutMode: 'auto_by_host_speed',
      },
      branch.intakeLedger,
      branch.physicalFacility,
      STARTER_ANCHOR_PLAYBOOK
    );

    expect(native800.ewBreakoutFactor).toBe(1);
    expect(breakout400.ewBreakoutFactor).toBe(2);
    expect(breakout400.ewUsableLogicalPortsPerSwitch).toBe(128);
    expect(breakout400.planes[0].leafSwitches).toBeLessThan(native800.planes[0].leafSwitches);
    expect(breakout400.breakoutCableCount).toBeGreaterThan(0);

    expect(native800.switchSideOpticalTransceivers).toBeGreaterThan(0);
    expect(native800.hostSideOpticalTransceivers).toBeGreaterThan(0);
    expect(native800.sparesOpticalTransceivers).toBeGreaterThan(0);

    const matrix = formatCableLengthMatrixText(native800);
    expect(matrix).toMatch(/\d+m:/);
    const digest = buildLiveTelemetryDigest(branch, 'stage_4_wave_b2');
    expect(digest).toContain('EXACT LENGTH MATRIX (OEM 1m..50m):');
    expect(digest).toContain('Switch-Side Finned');
  });

  it('couples Separate AC Hall & In-Rack DLC L1 switches cleanly to cabling lengths, optics & bottom-up PUE', () => {
    const ws = createBlankDealWorkspace('AC Hall Coupling Test');
    const branch = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Mumbai',
      totalFacilityMw: 10,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
      slaAllowancePct: 10,
      workloadBuckets: [{ label: 'MaaS', sharePct: 100 }],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });

    const inRackFac = {
      ...createDefaultPhysicalFacilityModel(STARTER_ANCHOR_PLAYBOOK),
      enclosureMode: 'bnm_single_hall' as const,
      inRackSwitchMode: 'in_rack_dlc_l1_leaf' as const,
    };
    const netInRack = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      { ...createDefaultNetworkFabricInput(branch.strategyPhysics), switchCoolingClass: 'dlc_liquid' },
      branch.intakeLedger,
      inRackFac,
      STARTER_ANCHOR_PLAYBOOK
    );

    const acHallFac = {
      ...createDefaultPhysicalFacilityModel(STARTER_ANCHOR_PLAYBOOK),
      enclosureMode: 'bnm_separate_dlc_ac' as const,
      interZoneCorridorMeters: 25,
      inRackSwitchMode: 'dedicated_network_racks' as const,
    };
    const netAcHall = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      { ...createDefaultNetworkFabricInput(branch.strategyPhysics), switchCoolingClass: 'ac_air' },
      branch.intakeLedger,
      acHallFac,
      STARTER_ANCHOR_PLAYBOOK
    );

    expect(netInRack.inRackL1Active).toBe(true);
    expect((netInRack.copperByLengthM[2] || 0) + (netInRack.copperByLengthM[1] || 0)).toBeGreaterThan(0);
    expect(netAcHall.switchesInSeparateAcZone).toBe(true);
    expect(netAcHall.totalCableLinearMeters).toBeGreaterThan(netInRack.totalCableLinearMeters);
    expect(netAcHall.totalOpticalTransceivers).toBeGreaterThan(netInRack.totalOpticalTransceivers);

    const pueInRack = evaluateSiteThermalAndPue({
      locationCity: 'Mumbai',
      intakeLedger: branch.intakeLedger,
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: { ...createDefaultNetworkFabricInput(branch.strategyPhysics), switchCoolingClass: 'dlc_liquid' },
      physicalFacility: inRackFac,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    const pueAcHall = evaluateSiteThermalAndPue({
      locationCity: 'Mumbai',
      intakeLedger: branch.intakeLedger,
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: { ...createDefaultNetworkFabricInput(branch.strategyPhysics), switchCoolingClass: 'ac_air' },
      physicalFacility: acHallFac,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    expect(pueAcHall.engineeredAnnualPue).toBeGreaterThan(pueInRack.engineeredAnnualPue);
  });

  it('auto-refits racks around structural pillars, validates hall fit & optimizes MDC campus container sizes', () => {
    const baseFac = createDefaultPhysicalFacilityModel(STARTER_ANCHOR_PLAYBOOK);
    baseFac.obstructions = [
      { id: 'p1', zoneId: 'dlc_hall', kind: 'pillar', label: 'Pillar-1', xM: 5.0, yM: 3.0, widthM: 0.8, depthM: 0.8 },
    ];
    const arranged = autoArrangeFacilityRacks({
      facility: baseFac,
      computeRackCount: 16,
      storageRackCount: 2,
      networkRackCount: 2,
      cduRackCount: 2,
      switchesAirCooled: false,
      spinePlacement: 'middle_of_row',
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    baseFac.placedRacks = arranged;
    const evalFac = evaluatePhysicalFacility({ facility: baseFac, playbook: STARTER_ANCHOR_PLAYBOOK });
    expect(evalFac.pillarConflictCount).toBe(0);
    expect(evalFac.collisionCount).toBe(0);
    expect(evalFac.fittedDay1Racks).toBeGreaterThanOrEqual(20);

    const landEval = evaluateMdcLandPlan({
      mdcLand: baseFac.mdcLand,
      targetFacilityMw: 10,
      acSupportLoadKw: 350,
    });
    expect(landEval.netBuildableComputeAreaM2).toBeGreaterThan(0);
    expect(landEval.mepUtilityYardAreaM2).toBeGreaterThan(500);
    expect(landEval.candidates.length).toBe(6);
    expect(landEval.recommendedOption.fitsOnNetLand).toBe(true);
    expect(landEval.recommendedOption.moduleSizeId).toBe('dlc_2mw');

    const ws = createBlankDealWorkspace('Layout Sync Deal');
    const updated = updatePhysicalFacilityAndSync(ws.branches[0], {
      enclosureMode: 'bnm_separate_dlc_ac',
      interZoneCorridorMeters: 22,
    });
    expect(updated.physicalFacility?.enclosureMode).toBe('bnm_separate_dlc_ac');
    expect(updated.physicalFacility?.interZoneCorridorMeters).toBe(22);
  });
});

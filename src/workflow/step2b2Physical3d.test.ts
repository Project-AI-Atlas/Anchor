import { describe, expect, it } from 'vitest';
import {
  buildPhysicalFacility3DScene,
  buildRack42UElevation,
  evaluateAvatarClearance,
  WALKTHROUGH_SPECIALIST_BAR,
} from './physicalFacility3dModel';
import { createDefaultPhysicalFacilityModel } from './physicalFacilityModel';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import { updateIntakeLedgerAndSync, updatePhysicalFacilityAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';

describe('Phase B4 Step 2B-2 — Independent Physical DC Hall & MDC 3D Walkthrough (Campus, Cutaway, 6-ft Human Avatar, Rack-Dolly & 42U Explode)', () => {
  it('builds 1:1 3D physical scenes for Separate BnM Halls, Isolated MDC Containers (IP67 bridges) and Mated MDC Bays (Thermal Partition)', () => {
    const ws = createBlankDealWorkspace('Dharamshala Physical 3D');
    let branch = updateIntakeLedgerAndSync(ws.branches[0], {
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

    // 1. BnM Separate DLC + AC Halls
    branch = updatePhysicalFacilityAndSync(branch, {
      enclosureMode: 'bnm_separate_dlc_ac',
      interZoneCorridorMeters: 20,
    });
    const bnmScene = buildPhysicalFacility3DScene({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: branch.networkFabricDesign,
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    expect(bnmScene.shells.length).toBe(2);
    expect(bnmScene.campusPads.length).toBe(2);
    expect(bnmScene.racks.some((r) => r.rack.zoneId === 'ac_hall')).toBe(true);
    expect(bnmScene.cableTrays.length).toBeGreaterThan(0);

    // 2. MDC Isolated Standalone Containers -> multiple right-sized shells + outdoor IP67 fiber bridges!
    branch = updatePhysicalFacilityAndSync(branch, {
      enclosureMode: 'mdc_isolated_containers',
      maxTrailerClass: 3,
    });
    const isoScene = buildPhysicalFacility3DScene({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: branch.networkFabricDesign,
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    expect(isoScene.isMdc).toBe(true);
    expect(isoScene.shells.length).toBeGreaterThanOrEqual(4);
    expect(isoScene.cableTrays.some((t) => t.plane === 'IP67_BRIDGE')).toBe(true);

    // 3. MDC Mated Multi-Module Hall -> side-by-side bays + Insulated Thermal Partition Wall!
    branch = updatePhysicalFacilityAndSync(branch, {
      enclosureMode: 'mdc_mated_multi_module',
      maxTrailerClass: 3,
    });
    const matedScene = buildPhysicalFacility3DScene({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: branch.networkFabricDesign,
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });
    expect(matedScene.thermalPartitionLine).not.toBeNull();
  });

  it('evaluates 6-ft (1.83m) Human Engineer Avatar clearance, Rack-Dolly collision & 42U Inside-Rack Explode', () => {
    const ws = createBlankDealWorkspace('Avatar Clearance Test');
    let branch = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Mumbai',
      totalFacilityMw: 5,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
      slaAllowancePct: 10,
      workloadBuckets: [{ label: 'MaaS', sharePct: 100 }],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });
    branch = updatePhysicalFacilityAndSync(branch, {
      enclosureMode: 'bnm_single_hall',
      inRackSwitchMode: 'in_rack_dlc_l1_leaf',
      cduTopology: 'integrated_in_rack',
    });

    const scene = buildPhysicalFacility3DScene({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: branch.networkFabricDesign,
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
    });

    // Clear aisle position far from racks
    const openClear = evaluateAvatarClearance({
      scene,
      avatarX: 0.4,
      avatarZ: 14.0,
      headingRad: 0,
      carryingDolly: false,
    });
    expect(openClear.pinchSeverity).toBe('clear');
    expect(openClear.overheadClearanceM).toBeGreaterThan(0.5);

    // Colliding directly against rack C01 with 0.9x1.2m Rack-Dolly triggers RED squeeze!
    const c01 = scene.racks.find((r) => r.rack.rackType === 'compute_dlc')!;
    const redCheck = evaluateAvatarClearance({
      scene,
      avatarX: c01.worldX,
      avatarZ: c01.worldZ,
      headingRad: 0,
      carryingDolly: true,
    });
    expect(redCheck.pinchSeverity).toBe('red');
    expect(redCheck.statusHeadline).toContain('Rack-Dolly Blocked');

    // 42U Inside-Rack Explode includes both Integrated In-Rack CDU & In-Rack DLC L1 Leaf!
    const elev = buildRack42UElevation(
      c01,
      branch.physicalFacility ?? createDefaultPhysicalFacilityModel(STARTER_ANCHOR_PLAYBOOK),
      STARTER_ANCHOR_PLAYBOOK
    );
    expect(elev.slots.some((s) => s.subsystem.includes('In-Rack DLC L1 Leaf'))).toBe(true);
    expect(elev.slots.some((s) => s.subsystem.includes('Integrated In-Rack CDU'))).toBe(true);
    expect(WALKTHROUGH_SPECIALIST_BAR.length).toBe(6);
  });
});

import { describe, expect, it } from 'vitest';
import {
  createDefaultMdcDeepConfig,
  evaluateMdcDeepEngineering,
} from './mdcDeepEngineeringEngine';
import { createDefaultNetworkFabricInput } from './networkFabricEngine';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import { updateIntakeLedgerAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';

describe('Phase B4 Drop A — Deep MDC/DC Electrical SLD, Diesel Stock, Water Loop, Container Under-Floor & Closed-Loop PUE', () => {
  it('computes complete electrical SLD (HT, Tx, Switchgear PCC, DG + Bulk Diesel Tanks, UPS + Li-Ion), water pumps, buffer & makeup tanks, and container under-floor specs', () => {
    const ws = createBlankDealWorkspace('Dharamshala Deep MDC');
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

    const res = evaluateMdcDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: createDefaultNetworkFabricInput(branch.strategyPhysics),
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      config: createDefaultMdcDeepConfig(),
    });

    // Electrical SLD & Diesel Stock
    expect(res.electrical.transformerCountTotal).toBeGreaterThanOrEqual(2);
    expect(res.electrical.dgCountTotal).toBeGreaterThanOrEqual(3);
    expect(res.electrical.dieselBulkStockLiters).toBeGreaterThan(20000);
    expect(res.electrical.dieselBulkTankCount).toBeGreaterThanOrEqual(1);
    expect(res.electrical.upsCountTotal).toBeGreaterThanOrEqual(3);
    expect(res.electrical.dualRpduCount).toBeGreaterThan(40);

    // Water Loop, Pumps, Buffer & Makeup Tanks
    expect(res.thermal.primaryPumpDutyCount).toBeGreaterThanOrEqual(2);
    expect(res.thermal.primaryPumpStandbyCount).toBeGreaterThanOrEqual(1);
    expect(res.thermal.totalPrimaryFlowM3PerHr).toBeGreaterThan(100);
    expect(res.thermal.bufferTankLiters).toBeGreaterThanOrEqual(4000);
    expect(res.thermal.makeupWaterStorageM3).toBeGreaterThanOrEqual(10);
    expect(res.thermal.headerPipeDnLabel).toContain('DN');
    expect(res.thermal.leakDetectionRopeMeters).toBeGreaterThan(100);

    // Container Structural & Under-Floor Cutaway
    expect(res.container.falseFloorSpec).toContain('800 mm');
    expect(res.container.underFloorPlenumSpec).toContain('SS316');
    expect(res.container.fireResistanceRating).toContain('EI120');

    // Closed-Loop PUE Reinvestment (Adiabatic W40 beats 1.20 assumed PUE -> frees IT kW!)
    expect(res.pueFeedback.bottomUpEngineeredPue).toBeLessThan(1.2);
    expect(res.pueFeedback.savedItPowerKw).toBeGreaterThan(0);
    expect(res.pueFeedback.downsizedFacilityMwIfGpusFixed).toBeLessThan(10);
  });

  it('proactively flags Cross-Domain Inconsistencies when Tier IV 2N or high-ambient Dry Coolers conflict with workload/site physics', () => {
    const ws = createBlankDealWorkspace('Chennai High Ambient');
    const branch = updateIntakeLedgerAndSync(ws.branches[0], {
      locationCity: 'Chennai',
      totalFacilityMw: 10,
      pueMode: 'pue_ratio',
      pueValue: 1.2,
      slaAllowancePct: 10,
      workloadBuckets: [{ label: 'GPUaaS', sharePct: 100 }],
      acceleratorPresetId: 'vr_nvl4_265kw',
      gpusPerRack: 80,
      kwPerRack: 265,
    });

    const res = evaluateMdcDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: createDefaultNetworkFabricInput(branch.strategyPhysics),
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      config: {
        ...createDefaultMdcDeepConfig(),
        uptimeTier: 'tier_4',
        electricalRedundancy: '2n',
        heatRejectionPlant: 'dry_cooler',
        dlcSupplyTempC: 32,
      },
    });

    expect(res.thermal.ambientExceedsDryCoolerCeiling).toBe(true);
    expect(res.inconsistencies.some((i) => i.id === 'inc-dry-cooler-ambient')).toBe(true);
    expect(res.inconsistencies.some((i) => i.id === 'inc-tier4-ai-capex')).toBe(true);
  });
});

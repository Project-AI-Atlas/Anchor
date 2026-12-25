import { describe, expect, it } from 'vitest';
import {
  createDefaultMdcDeepConfig,
  evaluateMdcDeepEngineering,
} from './mdcDeepEngineeringEngine';
import { createDefaultNetworkFabricInput } from './networkFabricEngine';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import { updateIntakeLedgerAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';
import {
  createDefaultStorageDeepConfig,
  evaluateStorageDeepEngineering,
} from './storageDeepEngineeringEngine';
import {
  resolveViewportIntentFromAgentNarrative,
  resolveViewportIntentFromUtterance,
} from './viewportContextRouter';
import { formatInfraSpecsForTool } from './voiceTelemetryDigest';

describe('Phase B4 Step 1 — Pillar Shell, Deep Storage (WBS-2.2), MDC Acoustic Shield & Universal Infra Sync', () => {
  it('sizes Deep Storage parallel filesystems (WEKA/VAST/DDN Lustre/GPFS/Ceph), checkpoint burst GB/s, RDMA ports & licenses', () => {
    const ws = createBlankDealWorkspace('Dharamshala Infra Complete');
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

    const weka = evaluateStorageDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      intakeLedger: branch.intakeLedger,
      config: createDefaultStorageDeepConfig(),
    });
    expect(weka.deliveredHotReadGbPerSec).toBeGreaterThan(500);
    expect(weka.hotTierRawPb).toBeGreaterThan(weka.hotTierUsablePb);
    expect(weka.totalStorageRackCount).toBeGreaterThanOrEqual(2);
    expect(weka.totalStorageRdmaPorts).toBeGreaterThan(10);

    const ceph = evaluateStorageDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      intakeLedger: branch.intakeLedger,
      config: { ...createDefaultStorageDeepConfig(), filesystemId: 'ceph_minio_object', gpudirectRdmaEnabled: true },
    });
    expect(ceph.inconsistencies.some((x) => x.id === 'sto-inc-gds-unsupported')).toBe(true);

    const toolOut = formatInfraSpecsForTool(branch, 'storage');
    expect(toolOut).toContain('WBS-2.2');
    expect(toolOut).toContain('DWG-09');
  });

  it('models Optional MDC Acoustic Shield (Standard 75 dBA -> Enhanced 65 dBA -> Full 4.5m Barrier Wall 55 dBA) with PUE & compliance alerts', () => {
    const ws = createBlankDealWorkspace('Eco Zone Acoustic Test');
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

    const std = evaluateMdcDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: createDefaultNetworkFabricInput(branch.strategyPhysics),
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      config: { ...createDefaultMdcDeepConfig(), acousticShieldTier: 'standard_75dba', boundaryNoiseLimitDba: 55 },
    });
    expect(std.acoustic.compliant).toBe(false);
    expect(std.acoustic.hasPerimeterBarrierWall).toBe(false);
    expect(std.inconsistencies.some((i) => i.id === 'inc-acoustic-boundary')).toBe(true);

    const shielded = evaluateMdcDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: createDefaultNetworkFabricInput(branch.strategyPhysics),
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      config: { ...createDefaultMdcDeepConfig(), acousticShieldTier: 'full_shield_55dba', boundaryNoiseLimitDba: 55 },
    });
    expect(shielded.acoustic.hasPerimeterBarrierWall).toBe(true);
    expect(shielded.acoustic.boundaryDbaAt10m).toBeLessThan(std.acoustic.boundaryDbaAt10m);
    expect(shielded.pueFeedback.bottomUpEngineeredPue).toBeGreaterThan(std.pueFeedback.bottomUpEngineeredPue);
    expect(formatInfraSpecsForTool(branch, 'mdc', 'acoustic')).toContain('ACOUSTIC SHIELD');
  });

  it('routes spoken & narrative queries across ALL 4 Infrastructure Pillars & Optimization Hub', () => {
    expect(resolveViewportIntentFromUtterance('Show me the WEKA parallel filesystem and checkpoint burst')?.viewKey).toBe('storage_deep');
    expect(resolveViewportIntentFromUtterance('Can we add an acoustic shield wall for 55 dBA noise limit?')?.viewKey).toBe('mdc_acoustic');
    expect(resolveViewportIntentFromUtterance('Open the optimization hub for PUE reinvestment')?.viewKey).toBe('optimization_hub');
    expect(resolveViewportIntentFromAgentNarrative('Meera sized WEKA with GPUDirect Storage and Erasure Coding 8+2 for checkpoint bursts')?.viewKey).toBe('storage_deep');
    expect(resolveViewportIntentFromAgentNarrative('Siddharth added a 4.5m perimeter acoustic barrier for boundary noise limits')?.viewKey).toBe('mdc_acoustic');
  });
});

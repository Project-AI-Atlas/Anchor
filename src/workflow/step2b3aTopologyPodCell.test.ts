import { describe, expect, it } from 'vitest';
import {
  detectSiliconScaleUpProfile,
  evaluateClusterTopologyPlan,
} from './clusterTopologyEngine';
import {
  buildNetworkLogicalTwinGraph,
  simulateLogicalFailure,
  traceLogicalPath,
} from './networkLogicalTwinModel';
import { createDefaultNetworkFabricInput, evaluateNetworkFabricDesign } from './networkFabricEngine';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import { updateIntakeLedgerAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';

describe('Phase B4 Step 2B-3A — 3-Mode Cluster Building Blocks (Modular Rail Blocks, Silicon/Fabric Pods & HPC Dragonfly+ Cells)', () => {
  it('enforces hard 265 kW guardrail (blocking NVL72 SuperPOD SU) while unlocking NVL72 SU and AMD Helios Pod on matching racks', () => {
    const p265 = detectSiliconScaleUpProfile({
      intakeLedger: { acceleratorPresetId: 'vr_nvl4_265kw', acceleratorLabel: '265 kW W40 Liquid' } as never,
      gpusPerRack: 80,
      kwPerRack: 265,
    });
    expect(p265.isHardRestricted265Kw).toBe(true);
    expect(p265.supportsNvidiaSuperPodSu).toBe(false);
    expect(p265.podOptionShortLabel).toContain('Fabric-Agnostic');

    const pNvl72 = detectSiliconScaleUpProfile({
      intakeLedger: { acceleratorPresetId: 'gb300_nvl72_135kw', acceleratorLabel: 'GB300 NVL72' } as never,
      gpusPerRack: 72,
      kwPerRack: 135,
    });
    expect(pNvl72.supportsNvidiaSuperPodSu).toBe(true);
    expect(pNvl72.isHardRestricted265Kw).toBe(false);
    expect(pNvl72.defaultRacksPerUnit).toBe(8);

    const pAmd = detectSiliconScaleUpProfile({
      intakeLedger: { acceleratorPresetId: 'amd_helios_mi455x', acceleratorLabel: 'AMD Helios MI455X' } as never,
      gpusPerRack: 72,
      kwPerRack: 140,
    });
    expect(pAmd.supportsAmdHeliosPod).toBe(true);
    expect(pAmd.vendor).toBe('amd');
  });

  it('detects 2-Tier Clos Cliff on >2,048 GPUs @ 800G native and morphs 3D Logical Twin into zero-L3 Dragonfly+ All-to-All Cell Ring with UGAL reroute', () => {
    const ws = createBlankDealWorkspace('Dharamshala Pod/Cell Test');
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

    const netIn = {
      ...createDefaultNetworkFabricInput(branch.strategyPhysics),
      hostPortSpeedGbps: 800 as const,
      oversubscriptionRatio: 1 as const,
      switchRadixPorts: 64 as const,
    };
    const netRes = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      netIn,
      branch.intakeLedger,
      branch.physicalFacility,
      STARTER_ANCHOR_PLAYBOOK
    );

    // 1. Modular Rail Blocks at 2,240 GPUs @ 800G triggers 2-Tier Clos Cliff (>2,048 ceiling)
    const railPlan = evaluateClusterTopologyPlan({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: netIn,
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      topologyConfig: { mode: 'modular_rail_blocks', racksPerUnit: 7 },
      precomputedNet: netRes,
    });
    expect(railPlan.totalGpus).toBeGreaterThan(2048);
    expect(railPlan.cliffAdvisory.triggered).toBe(true);
    expect(railPlan.ewSuperSpineTotal).toBeGreaterThan(0);
    expect(railPlan.units.length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(railPlan.rackIdToUnitMap).length).toBeGreaterThanOrEqual(railPlan.totalComputeRacks);

    // 2. Switching to HPC Dragonfly+ (`DF+`) Cells eliminates ALL L3 Super-Spines & builds All-to-All Global Trunks!
    const dfPlan = evaluateClusterTopologyPlan({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: branch.computeStorageDesign,
      networkDesign: netIn,
      intakeLedger: branch.intakeLedger,
      physicalFacility: branch.physicalFacility,
      playbook: STARTER_ANCHOR_PLAYBOOK,
      topologyConfig: { mode: 'hpc_dragonfly_plus_cells', racksPerUnit: 7, dfGlobalPortSharePct: 50 },
      precomputedNet: netRes,
    });
    expect(dfPlan.isDragonflyPlus).toBe(true);
    expect(dfPlan.ewSuperSpineTotal).toBe(0);
    expect(dfPlan.dfGlobalOpticalTrunksTotal).toBeGreaterThan(0);
    expect(dfPlan.comparisonRows.length).toBe(3);

    // 3. 3D Network Twin morphs cleanly to DF+ Cell Ring with envelopes, zero L3 nodes, global trunk links & UGAL failover!
    const dfGraph = buildNetworkLogicalTwinGraph({
      net: netRes,
      netInput: netIn,
      facility: branch.physicalFacility,
      topologyPlan: dfPlan,
    });
    expect(dfGraph.isDragonflyPlus).toBe(true);
    expect(dfGraph.nodes.some((n) => n.tier === 'l3_superspine')).toBe(false);
    expect(dfGraph.links.some((l) => l.linkRole === 'df_global_trunk')).toBe(true);
    expect((dfGraph.podEnvelopes || []).length).toBe(dfPlan.units.length);

    const trace = traceLogicalPath(dfGraph, 'ew-pod-1');
    expect(trace).not.toBeNull();
    expect(trace!.title).toContain('Dragonfly+');

    const fail = simulateLogicalFailure(dfGraph, 'ew-l2-1');
    expect(fail).not.toBeNull();
    expect(fail!.engineeringExplanation).toContain('UGAL');
  });
});

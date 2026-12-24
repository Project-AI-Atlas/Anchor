import { describe, expect, it } from 'vitest';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
} from './networkFabricEngine';
import {
  buildNetworkLogicalTwinGraph,
  simulateLogicalFailure,
  traceLogicalPath,
} from './networkLogicalTwinModel';
import { STARTER_ANCHOR_PLAYBOOK } from './playbooksEngine';
import { updateIntakeLedgerAndSync } from './pursuitEngine';
import { createBlankDealWorkspace } from './pursuitScenarios';

describe('Phase B4 Step 2B-1 — Network 3D Logical Digital Twin (4-Plane Clos, Breakout Y-Splits, Path Trace & Failure Domain Sim)', () => {
  it('builds a 4-plane 3D logical Clos graph with auto-L3 Super-Spine escalation and 2x400G breakout Y-splits', () => {
    const ws = createBlankDealWorkspace('Dharamshala 10MW Twin');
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

    // 1. Native 800G (64p radix, 28 racks = 2,240 NICs -> 72 L1 leaves > 64 -> auto 3-Tier L3 Super-Spine!)
    const netIn800 = {
      ...createDefaultNetworkFabricInput(branch.strategyPhysics),
      hostPortSpeedGbps: 800 as const,
      ewBreakoutMode: 'auto_by_host_speed' as const,
    };
    const net800 = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      netIn800,
      branch.intakeLedger,
      branch.physicalFacility,
      STARTER_ANCHOR_PLAYBOOK
    );
    const graph800 = buildNetworkLogicalTwinGraph({
      net: net800,
      netInput: netIn800,
      facility: branch.physicalFacility,
    });

    expect(graph800.ewTierCount).toBe(3);
    expect(graph800.nodes.some((n) => n.tier === 'l3_superspine')).toBe(true);
    expect(graph800.planeCounts.EW.nodes).toBeGreaterThanOrEqual(6);
    expect(graph800.planeCounts.STORAGE_RDMA.nodes).toBeGreaterThanOrEqual(4);
    expect(graph800.planeCounts.NS.nodes).toBeGreaterThanOrEqual(5);
    expect(graph800.planeCounts.OOB.nodes).toBe(3);

    // 2. 400G Breakout (2x400G -> 128 usable logical ports -> stays 2-Tier with Y-split links!)
    const netIn400 = {
      ...createDefaultNetworkFabricInput(branch.strategyPhysics),
      hostPortSpeedGbps: 400 as const,
      ewBreakoutMode: 'auto_by_host_speed' as const,
    };
    const net400 = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      branch.computeStorageDesign,
      netIn400,
      branch.intakeLedger,
      branch.physicalFacility,
      STARTER_ANCHOR_PLAYBOOK
    );
    const graph400 = buildNetworkLogicalTwinGraph({
      net: net400,
      netInput: netIn400,
      facility: branch.physicalFacility,
    });
    expect(graph400.ewBreakoutFactor).toBe(2);
    expect(graph400.links.some((l) => l.plane === 'EW' && l.isBreakoutY)).toBe(true);

    // 3. Click-to-Trace Logical Path returns exact hops, latency (µs) & transceiver SKUs
    const trace3Tier = traceLogicalPath(graph800, 'ew-pod-1');
    expect(trace3Tier).not.toBeNull();
    expect(trace3Tier!.totalHops).toBe(6);
    expect(trace3Tier!.totalLatencyUs).toBeGreaterThan(0);
    expect(trace3Tier!.hops[0].switchSideSku).toContain('OSFP');

    const traceNs = traceLogicalPath(graph800, 'ns-border-a');
    expect(traceNs).not.toBeNull();
    expect(traceNs!.title).toContain('Ethernet-Only');

    // 4. Failure-Domain Simulation: L2 Spine failure = 0% endpoints disconnected, graceful ECMP reroute!
    const failSpine = simulateLogicalFailure(graph800, 'ew-l2-1');
    expect(failSpine).not.toBeNull();
    expect(failSpine!.verdictSeverity).toBe('resilient');
    expect(failSpine!.disconnectedEndpointsPct).toBe(0);
    expect(failSpine!.offlineLinkIds.length).toBeGreaterThan(0);
    expect(failSpine!.survivingBackupLinkIds.length).toBeGreaterThan(0);

    // NS Border L2 failure = Active-Active A/B Zero Outage!
    const failNsBorder = simulateLogicalFailure(graph800, 'ns-border-a');
    expect(failNsBorder!.verdictSeverity).toBe('resilient');
    expect(failNsBorder!.disconnectedEndpointsPct).toBe(0);
  });
});

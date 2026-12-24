import type { Vec3 } from '../platform/viz3d/anchor3dEngine';
import type {
  CableMediumKind,
  CablePlaneTag,
  NetworkFabricDesignInput,
  NetworkFabricDesignResult,
} from './networkFabricEngine';
import type { ClusterTopologyPlan } from './clusterTopologyEngine';
import type { PhysicalFacilityModel } from './physicalFacilityModel';

export type LogicalTierId = 'endpoint' | 'l1_leaf' | 'l2_spine' | 'l3_superspine';

export interface LogicalTwinNode {
  nodeId: string;
  plane: CablePlaneTag;
  tier: LogicalTierId;
  label: string;
  shortTag: string;
  roleTitle: string;
  hardwareSpec: string;
  /** How many physical switches or racks this logical 3D block represents */
  representedCount: number;
  portUtilizationPct: number;
  breakoutFactor: number;
  coolingZoneLabel: string;
  position: Vec3;
  size: Vec3;
  baseColor: string;
  edgeColor: string;
  ledColor: string;
}

export interface LogicalTwinLink {
  linkId: string;
  plane: CablePlaneTag;
  fromNodeId: string;
  toNodeId: string;
  linkRole: 'host_to_l1' | 'l1_to_l2' | 'l2_to_l3' | 'df_global_trunk' | 'border_mmr' | 'oob_drop';
  cableCountRepresented: number;
  standardLengthM: number;
  medium: CableMediumKind;
  mediumLabel: string;
  isBreakoutY: boolean;
  isDualPortAB: boolean;
  switchSideSku: string;
  hostSideSku: string;
  hopLatencyUs: number;
  crossesSeparateAcZone: boolean;
}

export interface LogicalTwinPodEnvelope {
  unitId: string;
  shortLabel: string;
  caption: string;
  accentColor: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseY: number;
  topY: number;
}

export interface LogicalTwinGraph {
  nodes: LogicalTwinNode[];
  links: LogicalTwinLink[];
  ewTierCount: 1 | 2 | 3;
  ewBreakoutFactor: number;
  inRackL1Active: boolean;
  switchesInSeparateAcZone: boolean;
  interZoneCorridorM: number;
  symmetryScorePct: number;
  planeCounts: Record<CablePlaneTag, { nodes: number; links: number }>;
  headlineSummary: string;
  podEnvelopes?: LogicalTwinPodEnvelope[];
  isDragonflyPlus?: boolean;
  topologyModeLabel?: string;
  scaleUpDomainLabel?: string;
}

export interface LogicalPathHopDetail {
  hopIndex: number;
  fromLabel: string;
  toLabel: string;
  linkId: string;
  mediumLabel: string;
  standardLengthM: number;
  isBreakoutY: boolean;
  isDualPortAB: boolean;
  switchSideSku: string;
  hostSideSku: string;
  hopLatencyUs: number;
}

export interface LogicalPathTraceResult {
  plane: CablePlaneTag;
  title: string;
  sourceNodeId: string;
  targetNodeId: string;
  nodeIdsInPath: string[];
  linkIdsInPath: string[];
  totalHops: number;
  totalLatencyUs: number;
  breakoutSummary: string;
  redundancySummary: string;
  hops: LogicalPathHopDetail[];
}

export interface LogicalFailureSimulationResult {
  failedNodeId: string;
  failedNodeLabel: string;
  plane: CablePlaneTag;
  tier: LogicalTierId;
  offlineLinkIds: string[];
  survivingBackupLinkIds: string[];
  bandwidthDegradationPct: number;
  disconnectedEndpointsPct: number;
  verdictSeverity: 'resilient' | 'degraded' | 'critical';
  verdictHeadline: string;
  engineeringExplanation: string;
}

export const MEDIUM_XRAY_COLOR: Record<CableMediumKind, { color: string; label: string }> = {
  copper_dac: { color: '#D97706', label: 'Passive Copper DAC (Gold)' },
  copper_aec: { color: '#0D9488', label: 'Active Copper AEC (Teal)' },
  fiber_smf: { color: '#0284C7', label: 'SMF Optical Fiber (Cyan)' },
  copper_cat6a: { color: '#16A34A', label: 'Cat6A S/FTP Copper (Green)' },
};

export const PLANE_TWIN_STYLE: Record<
  CablePlaneTag,
  { color: string; edge: string; led: string; label: string; zOffset: number }
> = {
  EW: { color: '#EA580C', edge: '#9A3412', led: '#FDE047', label: 'Plane 1 · EW AI Scale-Out', zOffset: 0 },
  STORAGE_RDMA: { color: '#0284C7', edge: '#075985', led: '#38BDF8', label: 'Plane 2 · Storage RDMA (A/B)', zOffset: -4.2 },
  NS: { color: '#7C3AED', edge: '#5B21B6', led: '#C4B5FD', label: 'Plane 3 · NS Border & Ethernet MMR', zOffset: 4.2 },
  OOB: { color: '#15803D', edge: '#166534', led: '#86EFAC', label: 'Plane 4 · Air-Gapped OOB BMC', zOffset: 7.4 },
};

function dominantPlaneRunMetrics(
  net: NetworkFabricDesignResult,
  plane: CablePlaneTag
): {
  medium: CableMediumKind;
  mediumLabel: string;
  stdLenM: number;
  skuHint: string;
} {
  const runs = net.cableRuns.filter((r) => r.plane === plane);
  if (runs.length === 0) {
    return {
      medium: plane === 'OOB' ? 'copper_cat6a' : 'fiber_smf',
      mediumLabel: plane === 'OOB' ? 'Cat6A S/FTP Copper' : 'SMF Optical Fiber',
      stdLenM: plane === 'OOB' ? 10 : 15,
      skuHint: plane === 'OOB' ? 'Cat6A Shielded RJ45 Patch' : '800G OSFP DR8 + OS2 SMF',
    };
  }
  const sorted = [...runs].sort((a, b) => b.cableCount - a.cableCount);
  const top = sorted[0];
  return {
    medium: top.medium,
    mediumLabel: top.mediumLabel,
    stdLenM: top.standardLengthMeters,
    skuHint: top.skuHint,
  };
}

/**
 * Builds the deterministic 4-Plane 3D Logical Clos/Fat-Tree Digital Twin directly from
 * `evaluateNetworkFabricDesign(...)` + `PhysicalFacilityModel` (zero physical wall/MEP clutter!).
 */
export function buildNetworkLogicalTwinGraph(params: {
  net: NetworkFabricDesignResult;
  netInput: NetworkFabricDesignInput;
  facility?: PhysicalFacilityModel;
  topologyPlan?: ClusterTopologyPlan;
}): LogicalTwinGraph {
  const { net, netInput } = params;
  const nodes: LogicalTwinNode[] = [];
  const links: LogicalTwinLink[] = [];

  const p1 = net.planes[0];
  const p2 = net.planes[1];
  const p3 = net.planes[2];
  const p4 = net.planes[3];

  const ewMetrics = dominantPlaneRunMetrics(net, 'EW');
  const stgMetrics = dominantPlaneRunMetrics(net, 'STORAGE_RDMA');
  const nsMetrics = dominantPlaneRunMetrics(net, 'NS');
  const oobMetrics = dominantPlaneRunMetrics(net, 'OOB');

  const swZoneLabel = net.inRackL1Active
    ? 'In-Rack DLC L1 (CDU Loop)'
    : net.switchesInSeparateAcZone
      ? `Separate AC Hall (${net.effectiveInterZoneCorridorM}m bridge)`
      : 'Inline DLC Hall';

  const ewStyle = PLANE_TWIN_STYLE.EW;
  const topo = params.topologyPlan;
  const isDfPlus = Boolean(topo?.isDragonflyPlus);
  const podEnvelopes: LogicalTwinPodEnvelope[] = [];

  const spreadX = (idx: number, count: number, span: number): number =>
    count <= 1 ? 0 : -span * 0.5 + (span * idx) / (count - 1);

  const computeRacksTotal = Math.max(1, net.physicalRacks.filter((r) => r.rackKind === 'compute').length);
  const ewHostMedium: CableMediumKind = net.inRackL1Active ? 'copper_dac' : ewMetrics.medium;
  const ewHostLenM = net.inRackL1Active ? 2 : ewMetrics.stdLenM;
  const ewHostMediumLbl = net.inRackL1Active ? 'Passive Copper DAC (In-Rack)' : ewMetrics.mediumLabel;
  const ewUplinkMedium: CableMediumKind = 'fiber_smf';
  const effectiveEwTierCount: 1 | 2 | 3 = topo ? topo.effectiveTierCount : net.ewTierCount;
  const ewSingleHopUs = Number(
    (
      (topo ? topo.estimatedAllReduceOrGlobalUs : net.estimatedAllReduceHopLatencyUs) /
      (isDfPlus ? 3 : effectiveEwTierCount === 3 ? 5 : effectiveEwTierCount === 2 ? 3 : 1)
    ).toFixed(2)
  );

  let linkSeq = 0;

  if (isDfPlus && topo) {
    // --- DRAGONFLY+ ALL-TO-ALL CELL RING (ZERO L3 SUPER-SPINES!) ---
    const visibleUnits = topo.units.slice(0, 8);
    const cellCount = Math.max(2, visibleUnits.length);
    const radiusX = cellCount <= 3 ? 5.6 : cellCount <= 5 ? 7.2 : 8.4;
    const radiusZ = cellCount <= 3 ? 3.2 : cellCount <= 5 ? 4.4 : 5.2;
    const cellSpineIds: string[] = [];

    visibleUnits.forEach((u, idx) => {
      const angle = (idx / cellCount) * Math.PI * 2 - Math.PI * 0.5;
      const cx = Number((Math.cos(angle) * radiusX).toFixed(2));
      const cz = Number((ewStyle.zOffset + Math.sin(angle) * radiusZ).toFixed(2));

      const podId = `ew-pod-${idx + 1}`;
      const l1Id = `ew-l1-${idx + 1}`;
      const l2Id = `ew-l2-${idx + 1}`;
      cellSpineIds.push(l2Id);

      podEnvelopes.push({
        unitId: u.unitId,
        shortLabel: u.shortLabel,
        caption: `${u.shortLabel} · ${u.gpuCount.toLocaleString()} GPUs · ${u.rackCount}r · ${u.l1LeafSwitches}L1/${u.l2LocalSpineSwitches}L2`,
        accentColor: u.accentColor,
        minX: cx - 1.35,
        maxX: cx + 1.35,
        minZ: cz - 1.15,
        maxZ: cz + 1.15,
        baseY: 0.0,
        topY: 6.1,
      });

      nodes.push({
        nodeId: podId,
        plane: 'EW',
        tier: 'endpoint',
        label: `${u.shortLabel} (${u.gpuCount.toLocaleString()} GPUs · ${u.rackCount} Racks)`,
        shortTag: u.shortLabel,
        roleTitle: `Dragonfly+ Cell ${idx + 1} Compute (${topo.siliconProfile.scaleUpDomainLabel})`,
        hardwareSpec: `${u.rackCount} Racks · ${u.gpuCount.toLocaleString()} GPUs · ${u.nicPorts.toLocaleString()} × ${netInput.hostPortSpeedGbps ?? 800}G NICs · ${u.storageScratchGbPerSec.toLocaleString()} GB/s local scratch`,
        representedCount: u.rackCount,
        portUtilizationPct: 100,
        breakoutFactor: net.ewBreakoutFactor,
        coolingZoneLabel: u.containerOrRowHint,
        position: { x: cx, y: 0.4, z: cz },
        size: { x: 1.75, y: 0.72, z: 1.1 },
        baseColor: u.accentColor,
        edgeColor: '#7C2D12',
        ledColor: '#FEF08A',
      });

      nodes.push({
        nodeId: l1Id,
        plane: 'EW',
        tier: 'l1_leaf',
        label: `${u.shortLabel}-L1 (×${u.l1LeafSwitches})`,
        shortTag: `C${idx + 1}-L1`,
        roleTitle: `DF+ Cell ${idx + 1} Local Bipartite Leaf Switches`,
        hardwareSpec: `${u.l1LeafSwitches}× Local L1 Leaves · ${net.ewUsableLogicalPortsPerSwitch} logical ports/sw (${net.ewBreakoutFactor}x breakout)`,
        representedCount: u.l1LeafSwitches,
        portUtilizationPct: 92,
        breakoutFactor: net.ewBreakoutFactor,
        coolingZoneLabel: swZoneLabel,
        position: { x: cx, y: 2.9, z: cz },
        size: { x: 1.55, y: 0.56, z: 0.92 },
        baseColor: ewStyle.color,
        edgeColor: ewStyle.edge,
        ledColor: ewStyle.led,
      });

      nodes.push({
        nodeId: l2Id,
        plane: 'EW',
        tier: 'l2_spine',
        label: `${u.shortLabel}-L2 (×${u.l2LocalSpineSwitches})`,
        shortTag: `C${idx + 1}-L2`,
        roleTitle: `DF+ Cell ${idx + 1} Local Spine & Global Optical Gateway`,
        hardwareSpec: `${u.l2LocalSpineSwitches}× Local Spines · ${u.globalTrunkLinksOut} Global SMF Trunks to each peer Cell (0 L3 Super-Spines)`,
        representedCount: u.l2LocalSpineSwitches,
        portUtilizationPct: 86,
        breakoutFactor: 1,
        coolingZoneLabel: net.switchesInSeparateAcZone ? `Separate AC Hall (${net.effectiveInterZoneCorridorM}m)` : 'Cell Local Spine',
        position: { x: cx, y: 5.35, z: cz },
        size: { x: 1.65, y: 0.62, z: 0.96 },
        baseColor: '#0F766E',
        edgeColor: '#115E59',
        ledColor: '#99F6E4',
      });

      linkSeq += 1;
      links.push({
        linkId: `lnk-${linkSeq}`,
        plane: 'EW',
        fromNodeId: podId,
        toNodeId: l1Id,
        linkRole: 'host_to_l1',
        cableCountRepresented: Math.max(8, Math.round(u.nicPorts / Math.max(1, net.ewBreakoutFactor))),
        standardLengthM: ewHostLenM,
        medium: ewHostMedium,
        mediumLabel: ewHostMediumLbl,
        isBreakoutY: net.ewBreakoutFactor > 1,
        isDualPortAB: false,
        switchSideSku: net.ewBreakoutFactor > 1 ? `800G Finned OSFP (${net.ewBreakoutFactor}x Breakout)` : '800G Finned OSFP DR8',
        hostSideSku: `${netInput.hostPortSpeedGbps ?? 800}G Flat-Top OSFP`,
        hopLatencyUs: ewSingleHopUs,
        crossesSeparateAcZone: !net.inRackL1Active && net.switchesInSeparateAcZone,
      });

      linkSeq += 1;
      links.push({
        linkId: `lnk-${linkSeq}`,
        plane: 'EW',
        fromNodeId: l1Id,
        toNodeId: l2Id,
        linkRole: 'l1_to_l2',
        cableCountRepresented: Math.max(8, u.l1LeafSwitches * 16),
        standardLengthM: 7,
        medium: 'fiber_smf',
        mediumLabel: 'SMF Optical Fiber (Intra-Cell Bipartite)',
        isBreakoutY: false,
        isDualPortAB: false,
        switchSideSku: '800G Finned OSFP DR8',
        hostSideSku: '800G Finned OSFP DR8',
        hopLatencyUs: ewSingleHopUs,
        crossesSeparateAcZone: false,
      });
    });

    for (let i = 0; i < cellSpineIds.length; i++) {
      for (let j = i + 1; j < cellSpineIds.length; j++) {
        linkSeq += 1;
        links.push({
          linkId: `lnk-${linkSeq}`,
          plane: 'EW',
          fromNodeId: cellSpineIds[i],
          toNodeId: cellSpineIds[j],
          linkRole: 'df_global_trunk',
          cableCountRepresented: Math.max(8, visibleUnits[i]?.globalTrunkLinksOut ?? 16),
          standardLengthM: net.switchesInSeparateAcZone
            ? Math.max(30, net.effectiveInterZoneCorridorM + 15)
            : 20,
          medium: 'fiber_smf',
          mediumLabel: 'DF+ All-to-All Global SMF Optical Trunk',
          isBreakoutY: false,
          isDualPortAB: false,
          switchSideSku: '800G Finned OSFP DR8+ (Global Inter-Cell)',
          hostSideSku: '800G Finned OSFP DR8+ (Global Inter-Cell)',
          hopLatencyUs: Number((ewSingleHopUs + 0.15).toFixed(2)),
          crossesSeparateAcZone: net.switchesInSeparateAcZone,
        });
      }
    }
  } else {
    // --- CLOS / MODULAR RAIL BLOCKS / SILICON REFERENCE PODS ---
    const visibleUnits = topo ? topo.units.slice(0, 8) : null;
    const ewPodCount = visibleUnits
      ? visibleUnits.length
      : Math.min(6, Math.max(2, Math.ceil(computeRacksTotal / 5)));
    const ewL1VisCount = visibleUnits
      ? visibleUnits.length
      : Math.min(6, Math.max(2, Math.min(p1.leafSwitches, 6)));
    const totalL2Switches = topo ? topo.ewSpineTotal : p1.spineSwitches;
    const totalL3Switches = topo ? topo.ewSuperSpineTotal : p1.superSpineSwitches;
    const ewL2VisCount =
      totalL2Switches > 0
        ? visibleUnits && effectiveEwTierCount === 3
          ? visibleUnits.length
          : Math.min(4, Math.max(2, Math.ceil(totalL2Switches / 8)))
        : 0;
    const ewL3VisCount =
      totalL3Switches > 0 ? Math.min(3, Math.max(2, Math.ceil(totalL3Switches / 4))) : 0;

    const spanX = Math.max(11.5, Math.min(18.5, ewPodCount * 2.9));
    const ewPodIds: string[] = [];
    const ewL1Ids: string[] = [];
    const ewL2Ids: string[] = [];
    const ewL3Ids: string[] = [];

    for (let i = 0; i < ewPodCount; i++) {
      const u = visibleUnits ? visibleUnits[i] : null;
      const id = `ew-pod-${i + 1}`;
      ewPodIds.push(id);
      const racksHere = u ? u.rackCount : Math.max(1, Math.round(computeRacksTotal / ewPodCount));
      const gpusHere = u ? u.gpuCount : Math.round(net.totalComputeNicPorts / ewPodCount);
      const px = spreadX(i, ewPodCount, spanX);
      const tag = u ? u.shortLabel : `SU-${i + 1}`;

      nodes.push({
        nodeId: id,
        plane: 'EW',
        tier: 'endpoint',
        label: u
          ? `${u.shortLabel} (${u.gpuCount.toLocaleString()} GPUs · ${u.rackCount}r)`
          : `SU-${i + 1} (${racksHere} Racks)`,
        shortTag: tag,
        roleTitle: u
          ? `${u.displayTitle} · ${topo!.siliconProfile.scaleUpDomainLabel}`
          : `GPU Compute Scalable Unit ${i + 1}`,
        hardwareSpec: u
          ? `${u.rackCount} DLC Racks · ${u.gpuCount.toLocaleString()} GPUs · ${u.l1LeafSwitches} L1 Leaves · ${u.containerOrRowHint}`
          : `${racksHere} DLC Compute Racks · ${gpusHere} × ${netInput.hostPortSpeedGbps ?? 800}G NICs`,
        representedCount: racksHere,
        portUtilizationPct: 100,
        breakoutFactor: net.ewBreakoutFactor,
        coolingZoneLabel: u ? u.containerOrRowHint : 'DLC Compute Zone',
        position: { x: px, y: 0.4, z: ewStyle.zOffset },
        size: { x: 1.55, y: 0.72, z: 1.05 },
        baseColor: u ? u.accentColor : '#FB923C',
        edgeColor: '#9A3412',
        ledColor: '#FEF08A',
      });

      if (u && topo) {
        podEnvelopes.push({
          unitId: u.unitId,
          shortLabel: u.shortLabel,
          caption: `${u.shortLabel} · ${u.gpuCount.toLocaleString()} GPUs · ${u.rackCount}r · ${u.l1LeafSwitches}L1${effectiveEwTierCount === 3 ? `/${u.l2LocalSpineSwitches}L2` : ''}`,
          accentColor: u.accentColor,
          minX: px - 1.15,
          maxX: px + 1.15,
          minZ: ewStyle.zOffset - 0.95,
          maxZ: ewStyle.zOffset + 0.95,
          baseY: 0.0,
          topY: effectiveEwTierCount === 3 ? 6.5 : 3.85,
        });
      }
    }

    for (let i = 0; i < ewL1VisCount; i++) {
      const u = visibleUnits ? visibleUnits[i] : null;
      const id = `ew-l1-${i + 1}`;
      ewL1Ids.push(id);
      const swRep = u ? u.l1LeafSwitches : Math.max(1, Math.round(p1.leafSwitches / ewL1VisCount));
      nodes.push({
        nodeId: id,
        plane: 'EW',
        tier: 'l1_leaf',
        label: u ? `${u.shortLabel}-L1 (×${swRep})` : `EW-L1-${i + 1} (×${swRep})`,
        shortTag: `L1-${i + 1} (×${swRep})`,
        roleTitle: net.inRackL1Active ? `In-Rack DLC L1 Leaf Group ${i + 1}` : `EW L1 Rail Leaf Group ${i + 1}`,
        hardwareSpec: `${swRep}× Leaf Switches · ${net.ewUsableLogicalPortsPerSwitch} usable logical ports/sw (${net.ewBreakoutFactor}x breakout)`,
        representedCount: swRep,
        portUtilizationPct: Math.min(98, Math.round((net.totalComputeNicPorts / Math.max(1, p1.leafSwitches * p1.usableLogicalPortsPerL1)) * 100)),
        breakoutFactor: net.ewBreakoutFactor,
        coolingZoneLabel: swZoneLabel,
        position: { x: spreadX(i, ewL1VisCount, visibleUnits ? spanX : 11.8), y: 3.1, z: ewStyle.zOffset },
        size: { x: 1.45, y: 0.56, z: 0.92 },
        baseColor: ewStyle.color,
        edgeColor: ewStyle.edge,
        ledColor: ewStyle.led,
      });
    }

    for (let i = 0; i < ewL2VisCount; i++) {
      const u = visibleUnits && effectiveEwTierCount === 3 ? visibleUnits[i] : null;
      const id = `ew-l2-${i + 1}`;
      ewL2Ids.push(id);
      const swRep = u
        ? u.l2LocalSpineSwitches
        : Math.max(1, Math.round(totalL2Switches / Math.max(1, ewL2VisCount)));
      nodes.push({
        nodeId: id,
        plane: 'EW',
        tier: 'l2_spine',
        label: u ? `${u.shortLabel}-L2 (×${swRep})` : `EW-L2-${i + 1} (×${swRep})`,
        shortTag: `L2-${i + 1} (×${swRep})`,
        roleTitle: u ? `${u.shortLabel} Pod-Local L2 Spine Group` : `EW L2 Spine Switch Group ${i + 1}`,
        hardwareSpec: `${swRep}× L2 Spines · ${netInput.switchRadixPorts}p High-Radix (${net.oversubscriptionLabel})`,
        representedCount: swRep,
        portUtilizationPct: Math.min(96, Math.round(82 / netInput.oversubscriptionRatio + 12)),
        breakoutFactor: 1,
        coolingZoneLabel: net.switchesInSeparateAcZone ? `Separate AC Hall (${net.effectiveInterZoneCorridorM}m)` : 'Core Spine Row',
        position: { x: spreadX(i, ewL2VisCount, u ? spanX : 9.4), y: 5.9, z: ewStyle.zOffset },
        size: { x: 1.65, y: 0.62, z: 1.0 },
        baseColor: '#C2410C',
        edgeColor: '#7C2D12',
        ledColor: '#FDE047',
      });
    }

    for (let i = 0; i < ewL3VisCount; i++) {
      const id = `ew-l3-${i + 1}`;
      ewL3Ids.push(id);
      const swRep = Math.max(1, Math.round(totalL3Switches / Math.max(1, ewL3VisCount)));
      nodes.push({
        nodeId: id,
        plane: 'EW',
        tier: 'l3_superspine',
        label: `L3-CORE-${i + 1} (×${swRep})`,
        shortTag: `L3-${i + 1} (×${swRep})`,
        roleTitle: `Cluster L3 Inter-Pod Super-Spine Group ${i + 1} (NET-07)`,
        hardwareSpec: `${swRep}× L3 Super-Spines interconnecting ${ewPodCount} Pods (${totalL3Switches} total L3)`,
        representedCount: swRep,
        portUtilizationPct: 78,
        breakoutFactor: 1,
        coolingZoneLabel: net.switchesInSeparateAcZone ? 'Separate AC Hall Core' : 'Core Super-Spine Row',
        position: { x: spreadX(i, ewL3VisCount, 6.4), y: 8.5, z: ewStyle.zOffset },
        size: { x: 1.9, y: 0.68, z: 1.05 },
        baseColor: '#7C2D12',
        edgeColor: '#431407',
        ledColor: '#FDBA74',
      });
    }

    ewPodIds.forEach((podId, pIdx) => {
      const targets = visibleUnits
        ? [ewL1Ids[pIdx % ewL1Ids.length]]
        : [ewL1Ids[pIdx % ewL1Ids.length], ewL1Ids[(pIdx + 1) % ewL1Ids.length]];
      targets.forEach((leafId) => {
        linkSeq += 1;
        links.push({
          linkId: `lnk-${linkSeq}`,
          plane: 'EW',
          fromNodeId: podId,
          toNodeId: leafId,
          linkRole: 'host_to_l1',
          cableCountRepresented: Math.max(8, Math.round(net.totalComputeNicPorts / (ewPodIds.length * targets.length * net.ewBreakoutFactor))),
          standardLengthM: ewHostLenM,
          medium: ewHostMedium,
          mediumLabel: ewHostMediumLbl,
          isBreakoutY: net.ewBreakoutFactor > 1,
          isDualPortAB: false,
          switchSideSku: net.ewBreakoutFactor > 1 ? `800G Finned OSFP (${net.ewBreakoutFactor}x Breakout)` : '800G Finned OSFP DR8',
          hostSideSku: `${netInput.hostPortSpeedGbps ?? 800}G Flat-Top OSFP`,
          hopLatencyUs: ewSingleHopUs,
          crossesSeparateAcZone: !net.inRackL1Active && net.switchesInSeparateAcZone,
        });
      });
    });

    ewL1Ids.forEach((l1Id, idx) => {
      const l2Targets =
        visibleUnits && effectiveEwTierCount === 3 && ewL2Ids.length === ewL1Ids.length
          ? [ewL2Ids[idx]]
          : ewL2Ids;
      l2Targets.forEach((l2Id) => {
        linkSeq += 1;
        links.push({
          linkId: `lnk-${linkSeq}`,
          plane: 'EW',
          fromNodeId: l1Id,
          toNodeId: l2Id,
          linkRole: 'l1_to_l2',
          cableCountRepresented: Math.max(4, Math.round((p1.leafSwitches * 16) / Math.max(1, ewL1Ids.length * l2Targets.length))),
          standardLengthM: net.switchesInSeparateAcZone ? Math.max(15, net.effectiveInterZoneCorridorM + 6) : 10,
          medium: ewUplinkMedium,
          mediumLabel: 'SMF Optical Fiber (L1→L2 Trunk)',
          isBreakoutY: false,
          isDualPortAB: false,
          switchSideSku: '800G Finned OSFP DR8',
          hostSideSku: '800G Finned OSFP DR8 (Switch-to-Switch)',
          hopLatencyUs: ewSingleHopUs,
          crossesSeparateAcZone: net.switchesInSeparateAcZone,
        });
      });
    });

    ewL2Ids.forEach((l2Id) => {
      ewL3Ids.forEach((l3Id) => {
        linkSeq += 1;
        links.push({
          linkId: `lnk-${linkSeq}`,
          plane: 'EW',
          fromNodeId: l2Id,
          toNodeId: l3Id,
          linkRole: 'l2_to_l3',
          cableCountRepresented: Math.max(4, Math.round((totalL2Switches * 16) / Math.max(1, ewL2Ids.length * ewL3Ids.length))),
          standardLengthM: 15,
          medium: ewUplinkMedium,
          mediumLabel: 'SMF Optical Fiber (L2→L3 Inter-Pod Core)',
          isBreakoutY: false,
          isDualPortAB: false,
          switchSideSku: '800G Finned OSFP DR8',
          hostSideSku: '800G Finned OSFP DR8 (Core Trunk)',
          hopLatencyUs: ewSingleHopUs,
          crossesSeparateAcZone: false,
        });
      });
    });
  }

  // --- PLANE 2: DEDICATED STORAGE RDMA (A/B Dual-Ported Active-Active) ---
  const stgStyle = PLANE_TWIN_STYLE.STORAGE_RDMA;
  const stgRackCount = Math.max(1, net.physicalRacks.filter((r) => r.rackKind === 'storage').length);
  const stgEpIds = ['stg-ep-1', 'stg-ep-2'];
  stgEpIds.forEach((id, idx) => {
    nodes.push({
      nodeId: id,
      plane: 'STORAGE_RDMA',
      tier: 'endpoint',
      label: idx === 0 ? `NVMe Tier G1/G2 (${Math.ceil(stgRackCount / 2)}r)` : `Obj/Lake G3–G5 (${Math.max(1, Math.floor(stgRackCount / 2))}r)`,
      shortTag: idx === 0 ? 'NVMe-G1/2' : 'Obj-G3/5',
      roleTitle: idx === 0 ? 'Hot Checkpoint & Scratch NVMe Tier' : 'Warm Dataset & Archive Object Tier',
      hardwareSpec: `400G GPUDirect Storage RDMA · A/B Active-Active Dual-Port`,
      representedCount: Math.max(1, Math.round(stgRackCount / 2)),
      portUtilizationPct: 86,
      breakoutFactor: p2.breakoutFactor || 1,
      coolingZoneLabel: net.switchesInSeparateAcZone ? 'AC Storage Zone' : 'Shared Hall Storage Row',
      position: { x: spreadX(idx, 2, 7.6), y: 0.4, z: stgStyle.zOffset },
      size: { x: 1.7, y: 0.68, z: 0.95 },
      baseColor: '#38BDF8',
      edgeColor: '#075985',
      ledColor: '#E0F2FE',
    });
  });

  const stgL1Ids = ['stg-l1-a', 'stg-l1-b'];
  stgL1Ids.forEach((id, idx) => {
    const swRep = Math.max(1, Math.ceil(Math.max(2, p2.leafSwitches) / 2));
    nodes.push({
      nodeId: id,
      plane: 'STORAGE_RDMA',
      tier: 'l1_leaf',
      label: `STG-L1-${idx === 0 ? 'A' : 'B'} (×${swRep})`,
      shortTag: `STG-L1-${idx === 0 ? 'A' : 'B'}`,
      roleTitle: `Storage RDMA Fabric ${idx === 0 ? 'Plane A' : 'Plane B'} Leaf`,
      hardwareSpec: `${swRep}× 400G RoCEv2 Storage Leaf (${p2.endpointPortsConsumed} RDMA ports)`,
      representedCount: swRep,
      portUtilizationPct: 79,
      breakoutFactor: p2.breakoutFactor || 1,
      coolingZoneLabel: swZoneLabel,
      position: { x: spreadX(idx, 2, 6.4), y: 3.1, z: stgStyle.zOffset },
      size: { x: 1.5, y: 0.56, z: 0.9 },
      baseColor: stgStyle.color,
      edgeColor: stgStyle.edge,
      ledColor: stgStyle.led,
    });
  });

  const stgL2Ids = p2.spineSwitches > 0 ? ['stg-l2-a', 'stg-l2-b'] : [];
  stgL2Ids.forEach((id, idx) => {
    const swRep = Math.max(1, Math.ceil(p2.spineSwitches / 2));
    nodes.push({
      nodeId: id,
      plane: 'STORAGE_RDMA',
      tier: 'l2_spine',
      label: `STG-SPN-${idx === 0 ? 'A' : 'B'} (×${swRep})`,
      shortTag: `STG-L2-${idx === 0 ? 'A' : 'B'}`,
      roleTitle: `Storage RDMA Spine ${idx === 0 ? 'A' : 'B'}`,
      hardwareSpec: `${swRep}× 400G RDMA Spine (Non-Blocking GPUDirect)`,
      representedCount: swRep,
      portUtilizationPct: 72,
      breakoutFactor: 1,
      coolingZoneLabel: swZoneLabel,
      position: { x: spreadX(idx, 2, 4.6), y: 5.9, z: stgStyle.zOffset },
      size: { x: 1.6, y: 0.58, z: 0.92 },
      baseColor: '#0369A1',
      edgeColor: '#0C4A6E',
      ledColor: '#7DD3FC',
    });
  });

  // A/B Dual-Port links from Storage Endpoints -> Fabric A & Fabric B Leaves
  stgEpIds.forEach((epId) => {
    stgL1Ids.forEach((l1Id) => {
      linkSeq += 1;
      links.push({
        linkId: `lnk-${linkSeq}`,
        plane: 'STORAGE_RDMA',
        fromNodeId: epId,
        toNodeId: l1Id,
        linkRole: 'host_to_l1',
        cableCountRepresented: Math.max(4, Math.round(Math.max(16, net.totalStorageRdmaPorts) / 4)),
        standardLengthM: stgMetrics.stdLenM,
        medium: stgMetrics.medium,
        mediumLabel: stgMetrics.mediumLabel,
        isBreakoutY: false,
        isDualPortAB: true,
        switchSideSku: '400G Finned OSFP DR4',
        hostSideSku: '400G Flat-Top QSFP-DD/OSFP (Dual-Port A/B)',
        hopLatencyUs: 1.35,
        crossesSeparateAcZone: false,
      });
    });
  });

  stgL1Ids.forEach((l1Id) => {
    stgL2Ids.forEach((l2Id) => {
      linkSeq += 1;
      links.push({
        linkId: `lnk-${linkSeq}`,
        plane: 'STORAGE_RDMA',
        fromNodeId: l1Id,
        toNodeId: l2Id,
        linkRole: 'l1_to_l2',
        cableCountRepresented: 16,
        standardLengthM: 10,
        medium: 'fiber_smf',
        mediumLabel: '400G SMF Optical Fiber',
        isBreakoutY: false,
        isDualPortAB: true,
        switchSideSku: '400G Finned OSFP DR4',
        hostSideSku: '400G Finned OSFP DR4',
        hopLatencyUs: 1.35,
        crossesSeparateAcZone: false,
      });
    });
  });

  // --- PLANE 3: NORTH-SOUTH TENANT & ETHERNET-ONLY TELECOM MMR (Playbook NET-03) ---
  const nsStyle = PLANE_TWIN_STYLE.NS;
  const nsDual = netInput.nsDualPortActiveActive !== false;
  nodes.push({
    nodeId: 'ns-hosts',
    plane: 'NS',
    tier: 'endpoint',
    label: `Tenant Hosts (${p3.endpointPortsConsumed}p)`,
    shortTag: 'HOSTS',
    roleTitle: 'Compute & Storage Front-End Tenant Interfaces',
    hardwareSpec: `${p3.endpointPortsConsumed} × ${netInput.nsPortSpeedGbps ?? 100}G Ethernet (${nsDual ? '2x Active-Active MC-LAG' : '1x Single-Port'})`,
    representedCount: computeRacksTotal,
    portUtilizationPct: 84,
    breakoutFactor: 1,
    coolingZoneLabel: 'All Compute/Storage Racks',
    position: { x: -3.2, y: 0.4, z: nsStyle.zOffset },
    size: { x: 1.9, y: 0.65, z: 0.9 },
    baseColor: '#A78BFA',
    edgeColor: '#5B21B6',
    ledColor: '#EDE9FE',
  });

  const nsL1Ids = ['ns-l1-a', 'ns-l1-b'];
  nsL1Ids.forEach((id, idx) => {
    const swRep = Math.max(1, Math.ceil(p3.leafSwitches / 2));
    nodes.push({
      nodeId: id,
      plane: 'NS',
      tier: 'l1_leaf',
      label: `NS-ToR-${idx === 0 ? 'A' : 'B'} (×${swRep})`,
      shortTag: `NS-L1-${idx === 0 ? 'A' : 'B'}`,
      roleTitle: `North-South L1 Access ToR Pair ${idx === 0 ? 'A' : 'B'}`,
      hardwareSpec: `${swRep}× ${netInput.nsSwitchPorts ?? 48}p ${netInput.nsPortSpeedGbps ?? 100}G EVPN/VXLAN Access Switches`,
      representedCount: swRep,
      portUtilizationPct: 82,
      breakoutFactor: 1,
      coolingZoneLabel: net.inRackL1Active ? 'In-Rack 1U ToR' : swZoneLabel,
      position: { x: -2.4 + idx * 4.4, y: 3.1, z: nsStyle.zOffset },
      size: { x: 1.5, y: 0.54, z: 0.88 },
      baseColor: nsStyle.color,
      edgeColor: nsStyle.edge,
      ledColor: nsStyle.led,
    });
  });

  const nsL2Ids = ['ns-border-a', 'ns-border-b'];
  nsL2Ids.forEach((id, idx) => {
    const swRep = Math.max(1, Math.ceil(p3.spineSwitches / 2));
    nodes.push({
      nodeId: id,
      plane: 'NS',
      tier: 'l2_spine',
      label: `MMR-ETH-${idx === 0 ? 'A' : 'B'} (×${swRep})`,
      shortTag: `MMR-${idx === 0 ? 'A' : 'B'}`,
      roleTitle: `Ethernet-Only Telecom MMR Border ${idx === 0 ? 'A' : 'B'} (NET-03)`,
      hardwareSpec: `${swRep}× 400G Ethernet Border (${netInput.northSouthUplinkGbps} Gbps Carrier Demarc · Zero IB)`,
      representedCount: swRep,
      portUtilizationPct: 68,
      breakoutFactor: 1,
      coolingZoneLabel: 'AC Telecom MMR Cage',
      position: { x: -1.8 + idx * 3.8, y: 5.9, z: nsStyle.zOffset },
      size: { x: 1.65, y: 0.6, z: 0.92 },
      baseColor: '#5B21B6',
      edgeColor: '#3B0764',
      ledColor: '#DDD6FE',
    });
  });

  nsL1Ids.forEach((l1Id) => {
    linkSeq += 1;
    links.push({
      linkId: `lnk-${linkSeq}`,
      plane: 'NS',
      fromNodeId: 'ns-hosts',
      toNodeId: l1Id,
      linkRole: 'host_to_l1',
      cableCountRepresented: Math.max(4, Math.round(p3.endpointPortsConsumed / 2)),
      standardLengthM: nsMetrics.stdLenM,
      medium: nsMetrics.medium,
      mediumLabel: nsMetrics.mediumLabel,
      isBreakoutY: false,
      isDualPortAB: nsDual,
      switchSideSku: `${netInput.nsPortSpeedGbps ?? 100}G SFP/QSFP Ethernet`,
      hostSideSku: `${netInput.nsPortSpeedGbps ?? 100}G Dual-Port Ethernet NIC`,
      hopLatencyUs: 1.8,
      crossesSeparateAcZone: net.switchesInSeparateAcZone,
    });
    nsL2Ids.forEach((l2Id) => {
      linkSeq += 1;
      links.push({
        linkId: `lnk-${linkSeq}`,
        plane: 'NS',
        fromNodeId: l1Id,
        toNodeId: l2Id,
        linkRole: 'border_mmr',
        cableCountRepresented: Math.max(2, p3.leafSwitches),
        standardLengthM: Math.max(10, nsMetrics.stdLenM),
        medium: 'fiber_smf',
        mediumLabel: '400G Ethernet LR4/DR4 SMF (NET-03)',
        isBreakoutY: false,
        isDualPortAB: true,
        switchSideSku: '400G QSFP-DD LR4 Ethernet',
        hostSideSku: '400G QSFP-DD LR4 Carrier Demarc',
        hopLatencyUs: 2.1,
        crossesSeparateAcZone: net.switchesInSeparateAcZone,
      });
    });
  });

  // --- PLANE 4: AIR-GAPPED OOB MANAGEMENT (BMC + 2x rPDU + CDU + Switch Mgmt) ---
  const oobStyle = PLANE_TWIN_STYLE.OOB;
  nodes.push({
    nodeId: 'oob-endpoints',
    plane: 'OOB',
    tier: 'endpoint',
    label: `BMC/rPDU/CDU (${p4.endpointPortsConsumed}p)`,
    shortTag: 'BMC/rPDU',
    roleTitle: 'Air-Gapped Out-of-Band Facility & Server Endpoints',
    hardwareSpec: `${p4.endpointPortsConsumed}× 1G/10G RJ45 (Server BMCs + 2x rPDUs/rack + CDUs + Switch Mgmt)`,
    representedCount: p4.endpointPortsConsumed,
    portUtilizationPct: 88,
    breakoutFactor: 1,
    coolingZoneLabel: 'All Racks & CDUs',
    position: { x: -2.2, y: 0.4, z: oobStyle.zOffset },
    size: { x: 1.9, y: 0.56, z: 0.8 },
    baseColor: '#4ADE80',
    edgeColor: '#166534',
    ledColor: '#DCFCE7',
  });
  nodes.push({
    nodeId: 'oob-l1',
    plane: 'OOB',
    tier: 'l1_leaf',
    label: `OOB-L1 (×${p4.leafSwitches})`,
    shortTag: 'OOB-L1',
    roleTitle: 'OOB Management Access Switches',
    hardwareSpec: `${p4.leafSwitches}× ${netInput.oobSwitchPorts ?? 48}p 1G/10G Copper Mgmt Switches`,
    representedCount: p4.leafSwitches,
    portUtilizationPct: 81,
    breakoutFactor: 1,
    coolingZoneLabel: swZoneLabel,
    position: { x: 0.8, y: 3.1, z: oobStyle.zOffset },
    size: { x: 1.5, y: 0.5, z: 0.8 },
    baseColor: oobStyle.color,
    edgeColor: oobStyle.edge,
    ledColor: oobStyle.led,
  });
  nodes.push({
    nodeId: 'oob-l2',
    plane: 'OOB',
    tier: 'l2_spine',
    label: `OOB-AGG (×${p4.spineSwitches})`,
    shortTag: 'OOB-L2',
    roleTitle: 'Air-Gapped OOB Core Aggregation Pair',
    hardwareSpec: `${p4.spineSwitches}× Redundant 10G Mgmt Core VRF Switches`,
    representedCount: p4.spineSwitches,
    portUtilizationPct: 55,
    breakoutFactor: 1,
    coolingZoneLabel: 'AC Mgmt Bastion Rack',
    position: { x: 3.2, y: 5.9, z: oobStyle.zOffset },
    size: { x: 1.5, y: 0.52, z: 0.82 },
    baseColor: '#166534',
    edgeColor: '#14532D',
    ledColor: '#BBF7D0',
  });

  linkSeq += 1;
  links.push({
    linkId: `lnk-${linkSeq}`,
    plane: 'OOB',
    fromNodeId: 'oob-endpoints',
    toNodeId: 'oob-l1',
    linkRole: 'oob_drop',
    cableCountRepresented: p4.endpointPortsConsumed,
    standardLengthM: oobMetrics.stdLenM,
    medium: oobMetrics.medium,
    mediumLabel: oobMetrics.mediumLabel,
    isBreakoutY: false,
    isDualPortAB: false,
    switchSideSku: '1G/10G RJ45 Copper Port',
    hostSideSku: 'BMC / rPDU / CDU RJ45 Port',
    hopLatencyUs: 12.0,
    crossesSeparateAcZone: false,
  });
  linkSeq += 1;
  links.push({
    linkId: `lnk-${linkSeq}`,
    plane: 'OOB',
    fromNodeId: 'oob-l1',
    toNodeId: 'oob-l2',
    linkRole: 'l1_to_l2',
    cableCountRepresented: p4.leafSwitches * 2,
    standardLengthM: 10,
    medium: 'fiber_smf',
    mediumLabel: '10G SFP+ SMF Mgmt Uplink',
    isBreakoutY: false,
    isDualPortAB: true,
    switchSideSku: '10G SFP+ LR Optical',
    hostSideSku: '10G SFP+ LR Optical',
    hopLatencyUs: 8.0,
    crossesSeparateAcZone: net.switchesInSeparateAcZone,
  });

  const planeCounts: Record<CablePlaneTag, { nodes: number; links: number }> = {
    EW: { nodes: 0, links: 0 },
    STORAGE_RDMA: { nodes: 0, links: 0 },
    NS: { nodes: 0, links: 0 },
    OOB: { nodes: 0, links: 0 },
  };
  nodes.forEach((n) => {
    planeCounts[n.plane].nodes += 1;
  });
  links.forEach((l) => {
    planeCounts[l.plane].links += 1;
  });

  return {
    nodes,
    links,
    ewTierCount: effectiveEwTierCount,
    ewBreakoutFactor: net.ewBreakoutFactor,
    inRackL1Active: net.inRackL1Active,
    switchesInSeparateAcZone: net.switchesInSeparateAcZone,
    interZoneCorridorM: net.effectiveInterZoneCorridorM,
    symmetryScorePct: net.oversubscriptionLabel.includes('1:1') ? 100 : netInput.oversubscriptionRatio === 1.5 ? 88 : 75,
    planeCounts,
    headlineSummary: topo
      ? `${topo.effectiveModeLabel} · ${topo.totalEwSwitches} EW switches (${net.ewBreakoutFactor}x breakout) · ~${topo.estimatedAllReduceOrGlobalUs} µs`
      : `${net.ewTierCount}-Tier Clos (${net.scaleOutTechLabel.split('(')[0].trim()}) · ${net.totalSwitchesAllPlanes} switches across 4 isolated planes · ${net.ewBreakoutFactor}x breakout · ~${net.estimatedAllReduceHopLatencyUs} µs AllReduce`,
    podEnvelopes,
    isDragonflyPlus: isDfPlus,
    topologyModeLabel: topo?.effectiveModeLabel,
    scaleUpDomainLabel: topo?.scaleUpSummary,
  };
}

/**
 * Click-to-Trace Logical Path Validator:
 * Given any selected node (or explicit source + target), traces the exact canonical hop-by-hop
 * Clos/RDMA/MMR/OOB logical path and computes exact hops, latency (µs), medium & transceiver SKUs!
 */
export function traceLogicalPath(
  graph: LogicalTwinGraph,
  selectedNodeId: string
): LogicalPathTraceResult | null {
  const nodeMap = new Map(graph.nodes.map((n) => [n.nodeId, n]));
  const sel = nodeMap.get(selectedNodeId);
  if (!sel) return null;

  const planeLinks = graph.links.filter((l) => l.plane === sel.plane);
  const findLink = (a: string, b: string) =>
    planeLinks.find(
      (l) => (l.fromNodeId === a && l.toNodeId === b) || (l.fromNodeId === b && l.toNodeId === a)
    );

  let orderedNodeIds: string[] = [];
  let title = '';

  if (sel.plane === 'EW') {
    const pods = graph.nodes.filter((n) => n.plane === 'EW' && n.tier === 'endpoint');
    const l1s = graph.nodes.filter((n) => n.plane === 'EW' && n.tier === 'l1_leaf');
    const l2s = graph.nodes.filter((n) => n.plane === 'EW' && n.tier === 'l2_spine');
    const l3s = graph.nodes.filter((n) => n.plane === 'EW' && n.tier === 'l3_superspine');
    const srcPod = sel.tier === 'endpoint' ? sel : pods[0];
    const dstPod = pods[pods.length - 1] !== srcPod ? pods[pods.length - 1] : pods[0];
    const srcL1 =
      sel.tier === 'l1_leaf'
        ? sel
        : l1s.find((l) => Boolean(findLink(srcPod.nodeId, l.nodeId))) || l1s[0];
    const dstL1 =
      l1s.find((l) => l.nodeId !== srcL1?.nodeId && Boolean(findLink(dstPod.nodeId, l.nodeId))) ||
      l1s[l1s.length - 1];
    const spine = sel.tier === 'l2_spine' ? sel : l2s[0];
    const superSpine = sel.tier === 'l3_superspine' ? sel : l3s[0];

    if (graph.isDragonflyPlus && pods.length >= 2 && l1s.length >= 2 && l2s.length >= 2) {
      const srcIdx = Math.max(0, pods.findIndex((p) => p.nodeId === srcPod.nodeId));
      const dstIdx = (srcIdx + 1) % pods.length;
      const sPod = pods[srcIdx];
      const dPod = pods[dstIdx];
      const sL1 = l1s[srcIdx] || l1s[0];
      const sL2 = l2s[srcIdx] || l2s[0];
      const dL2 = l2s[dstIdx] || l2s[l2s.length - 1];
      const dL1 = l1s[dstIdx] || l1s[l1s.length - 1];
      orderedNodeIds = [sPod.nodeId, sL1.nodeId, sL2.nodeId, dL2.nodeId, dL1.nodeId, dPod.nodeId];
      title = 'Dragonfly+ Global Inter-Cell Optical Path (Minimal 3-Switch Hop · Adaptive UGAL)';
    } else if (superSpine && spine && srcL1 && dstL1 && srcPod && dstPod) {
      const spine2 = l2s.find((s) => s.nodeId !== spine.nodeId) || spine;
      orderedNodeIds = [
        srcPod.nodeId,
        srcL1.nodeId,
        spine.nodeId,
        superSpine.nodeId,
        spine2.nodeId,
        dstL1.nodeId,
        dstPod.nodeId,
      ];
      title = '3-Tier East-West AllReduce Path (via L3 Super-Spine)';
    } else if (spine && srcL1 && dstL1 && srcPod && dstPod) {
      orderedNodeIds = [srcPod.nodeId, srcL1.nodeId, spine.nodeId, dstL1.nodeId, dstPod.nodeId];
      title = '2-Tier East-West AllReduce Clos Path (GPU → L1 → L2 → L1 → GPU)';
    } else if (srcL1 && srcPod && dstPod) {
      orderedNodeIds = [srcPod.nodeId, srcL1.nodeId, dstPod.nodeId];
      title = '1-Tier East-West Leaf Switching Path';
    }
  } else if (sel.plane === 'STORAGE_RDMA') {
    const eps = graph.nodes.filter((n) => n.plane === 'STORAGE_RDMA' && n.tier === 'endpoint');
    const l1s = graph.nodes.filter((n) => n.plane === 'STORAGE_RDMA' && n.tier === 'l1_leaf');
    const l2s = graph.nodes.filter((n) => n.plane === 'STORAGE_RDMA' && n.tier === 'l2_spine');
    const ep0 = sel.tier === 'endpoint' ? sel : eps[0];
    const l1 = sel.tier === 'l1_leaf' ? sel : l1s[0];
    const l2 = sel.tier === 'l2_spine' ? sel : l2s[0];
    orderedNodeIds = [ep0?.nodeId, l1?.nodeId, l2?.nodeId].filter(Boolean) as string[];
    title = 'GPUDirect Storage RDMA Path (Active-Active Fabric A/B)';
  } else if (sel.plane === 'NS') {
    const l1 = sel.tier === 'l1_leaf' ? sel : graph.nodes.find((n) => n.nodeId === 'ns-l1-a');
    const l2 = sel.tier === 'l2_spine' ? sel : graph.nodes.find((n) => n.nodeId === 'ns-border-a');
    orderedNodeIds = ['ns-hosts', l1?.nodeId || 'ns-l1-a', l2?.nodeId || 'ns-border-a'];
    title = 'North-South Tenant → Ethernet-Only Carrier MMR Path (Playbook NET-03)';
  } else {
    orderedNodeIds = ['oob-endpoints', 'oob-l1', 'oob-l2'];
    title = 'Air-Gapped Out-of-Band Management Control Path (BMC/rPDU/CDU)';
  }

  // Deduplicate adjacent identical nodes and resolve hop-by-hop link details
  const cleanNodes = orderedNodeIds.filter((id, i) => i === 0 || id !== orderedNodeIds[i - 1]);
  const hops: LogicalPathHopDetail[] = [];
  const linkIdsInPath: string[] = [];

  for (let i = 0; i < cleanNodes.length - 1; i++) {
    const a = cleanNodes[i];
    const b = cleanNodes[i + 1];
    const lnk = findLink(a, b);
    if (!lnk) continue;
    linkIdsInPath.push(lnk.linkId);
    hops.push({
      hopIndex: hops.length + 1,
      fromLabel: nodeMap.get(a)?.label || a,
      toLabel: nodeMap.get(b)?.label || b,
      linkId: lnk.linkId,
      mediumLabel: lnk.mediumLabel,
      standardLengthM: lnk.standardLengthM,
      isBreakoutY: lnk.isBreakoutY,
      isDualPortAB: lnk.isDualPortAB,
      switchSideSku: lnk.switchSideSku,
      hostSideSku: lnk.hostSideSku,
      hopLatencyUs: lnk.hopLatencyUs,
    });
  }

  const totalLatencyUs = Number(
    hops.reduce((acc, h) => acc + h.hopLatencyUs, 0).toFixed(2)
  );

  return {
    plane: sel.plane,
    title,
    sourceNodeId: cleanNodes[0] || sel.nodeId,
    targetNodeId: cleanNodes[cleanNodes.length - 1] || sel.nodeId,
    nodeIdsInPath: cleanNodes,
    linkIdsInPath,
    totalHops: hops.length,
    totalLatencyUs,
    breakoutSummary:
      sel.plane === 'EW' && graph.ewBreakoutFactor > 1
        ? `${graph.ewBreakoutFactor}× Y-Breakout active on Host→L1 links (1× Finned Switch Optic → ${graph.ewBreakoutFactor}× Flat-Top Host Optics)`
        : '1:1 Native Straight-Through Links',
    redundancySummary:
      sel.plane === 'STORAGE_RDMA' || sel.plane === 'NS'
        ? 'Active-Active A/B Dual-Ported (Zero single-switch outage)'
        : sel.plane === 'EW'
          ? 'Multi-Rail ECMP Fat-Tree (Graceful spine/rail reroute)'
          : 'Redundant OOB Aggregation Pair',
    hops,
  };
}

/**
 * Single-Switch / Rail Failure-Domain Simulator:
 * Evaluates exact blast radius, offline links, surviving ECMP / A-B backup paths & bandwidth loss %!
 */
export function simulateLogicalFailure(
  graph: LogicalTwinGraph,
  failedNodeId: string
): LogicalFailureSimulationResult | null {
  const target = graph.nodes.find((n) => n.nodeId === failedNodeId);
  if (!target) return null;

  const planeLinks = graph.links.filter((l) => l.plane === target.plane);
  const offlineLinkIds = planeLinks
    .filter((l) => l.fromNodeId === failedNodeId || l.toNodeId === failedNodeId)
    .map((l) => l.linkId);
  const survivingBackupLinkIds = planeLinks
    .filter((l) => l.fromNodeId !== failedNodeId && l.toNodeId !== failedNodeId)
    .map((l) => l.linkId);

  const peersInTier = graph.nodes.filter(
    (n) => n.plane === target.plane && n.tier === target.tier
  );
  const totalPhysicalInTier = Math.max(
    1,
    peersInTier.reduce((acc, n) => acc + n.representedCount, 0)
  );

  // Simulate losing 1 physical switch in that group (or 1 entire endpoint pod if endpoint clicked)
  if (target.tier === 'l2_spine' || target.tier === 'l3_superspine') {
    const bwLoss = Number((100 / Math.max(1, totalPhysicalInTier)).toFixed(1));
    const isSingle = totalPhysicalInTier <= 1;
    return {
      failedNodeId,
      failedNodeLabel: target.label,
      plane: target.plane,
      tier: target.tier,
      offlineLinkIds,
      survivingBackupLinkIds,
      bandwidthDegradationPct: bwLoss,
      disconnectedEndpointsPct: isSingle ? 100 : 0,
      verdictSeverity: isSingle ? 'critical' : 'resilient',
      verdictHeadline: isSingle
        ? 'CRITICAL SPOF — Single Core Switch Failure'
        : `ZERO OUTAGE · Graceful ECMP Reroute (-${bwLoss}% Bisection BW)`,
      engineeringExplanation: isSingle
        ? `Only 1 switch in tier — add a redundant pair immediately.`
        : graph.isDragonflyPlus
          ? `Dragonfly+ Adaptive UGAL Reroute: losing 1 of ${totalPhysicalInTier} Cell Spines removes ~${bwLoss}% global optical trunk capacity; UGAL non-minimal adaptive routing seamlessly bounces traffic through a sibling peer Cell with 0% disconnected endpoints.`
          : `Losing 1 of ${totalPhysicalInTier} switches in ${target.tier.toUpperCase()} removes only ${bwLoss}% of cross-tier fabric bandwidth. All ${survivingBackupLinkIds.length} surviving ECMP/A-B paths absorb traffic with 0% disconnected endpoints.`,
    };
  }

  if (target.tier === 'l1_leaf') {
    const isDualHomed = target.plane === 'STORAGE_RDMA' || target.plane === 'NS';
    const bwLoss = isDualHomed ? 50 : Number((100 / Math.max(2, totalPhysicalInTier)).toFixed(1));
    const discPct = isDualHomed ? 0 : Number((100 / Math.max(8, totalPhysicalInTier)).toFixed(1));
    return {
      failedNodeId,
      failedNodeLabel: target.label,
      plane: target.plane,
      tier: target.tier,
      offlineLinkIds,
      survivingBackupLinkIds,
      bandwidthDegradationPct: bwLoss,
      disconnectedEndpointsPct: discPct,
      verdictSeverity: isDualHomed ? 'resilient' : 'degraded',
      verdictHeadline: isDualHomed
        ? 'ZERO OUTAGE · Active-Active A/B Failover (50% BW Retained)'
        : `SINGLE-RAIL DEGRADED · Remaining 7 GPU Rails Stay 100% Live`,
      engineeringExplanation: isDualHomed
        ? `Active-active A/B dual-porting shifts 100% of host sessions onto the surviving sibling leaf within sub-second failover (0 hosts isolated).`
        : `Rail-aligned topology isolates a single L1 leaf failure to 1 of 8 GPU rails in that Scalable Unit (~${bwLoss}% local rail bandwidth drop); NCCL/SHARP reroutes across surviving rails without halting the cluster.`,
    };
  }

  // Endpoint Pod / Rack Group Failure
  const podLossPct = Number((100 / Math.max(1, peersInTier.length)).toFixed(1));
  return {
    failedNodeId,
    failedNodeLabel: target.label,
    plane: target.plane,
    tier: target.tier,
    offlineLinkIds,
    survivingBackupLinkIds,
    bandwidthDegradationPct: podLossPct,
    disconnectedEndpointsPct: podLossPct,
    verdictSeverity: 'degraded',
    verdictHeadline: `CONTAINED POD BLAST RADIUS (${podLossPct}% Capacity Isolated)`,
    engineeringExplanation: `Loss of ${target.label} is contained to ${target.representedCount} unit(s); the remaining ${(100 - podLossPct).toFixed(1)}% of compute/storage pods continue uninterrupted via surviving L1/L2 fabric links.`,
  };
}

import type { Box3DSpec, Vec3 } from '../platform/viz3d/anchor3dEngine';
import type { AiFactoryIntakeLedger } from './calculationLedger';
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
import {
  autoArrangeFacilityRacks,
  createDefaultPhysicalFacilityModel,
  designRightSizedMdcContainers,
  ensureFullRackSpecs,
  evaluateMdcLandPlan,
  getEffectiveRackFootprintM,
  getInRackSwitchCascadeImpact,
  resolveEffectiveCduTopology,
  resolveFloorCduRackCount,
  type FacilityRackType,
  type MdcContainerPlanSummary,
  type PhysicalFacilityModel,
  type PlacedFacilityRack,
} from './physicalFacilityModel';
import type { AnchorPlaybookSet } from './playbooksEngine';
import type { StrategyWorkloadInput } from './strategyWorkloadEngine';

export type WalkthroughSpecialistLayerId =
  | 'none'
  | 'role_7_mdc'
  | 'role_6a_compute'
  | 'role_6b_network'
  | 'role_6c_storage'
  | 'role_8_cloud'
  | 'role_3_sovereignty';

export interface Physical3DShellBox {
  id: string;
  label: string;
  role: 'dlc_hall' | 'ac_hall' | 'dlc_container' | 'ac_container';
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  baseY: number;
  heightM: number;
  wallColor: string;
  edgeColor: string;
  dashed: boolean;
}

export interface Physical3DCampusPad {
  id: string;
  label: string;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  fillColor: string;
  strokeColor: string;
  equipmentBoxes: Box3DSpec[];
}

export interface Physical3DCableTray {
  id: string;
  plane: 'EW' | 'STORAGE_RDMA' | 'NS' | 'OOB' | 'IP67_BRIDGE';
  from: Vec3;
  to: Vec3;
  color: string;
  dashed?: boolean;
}

export interface Physical3DRackWorldItem {
  rack: PlacedFacilityRack;
  worldX: number;
  worldZ: number;
  widthM: number;
  depthM: number;
  heightM: number;
  baseY: number;
  estimatedKw: number;
  estimatedKg: number;
}

export interface Physical3DSceneModel {
  enclosureMode: PhysicalFacilityModel['enclosureMode'];
  enclosureLabel: string;
  isMdc: boolean;
  separateAcZone: boolean;
  ceilingHeightM: number;
  cableRoutingMode: PhysicalFacilityModel['cableRoutingMode'];
  plinthHeightM: number;
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  shells: Physical3DShellBox[];
  thermalPartitionLine?: { a: Vec3; b: Vec3; heightM: number } | null;
  campusPads: Physical3DCampusPad[];
  racks: Physical3DRackWorldItem[];
  obstructions: Array<{
    id: string;
    label: string;
    worldX: number;
    worldZ: number;
    widthM: number;
    depthM: number;
    heightM: number;
  }>;
  cableTrays: Physical3DCableTray[];
  mdcContainerPlan: MdcContainerPlanSummary | null;
  defaultAvatarSpawn: { x: number; z: number; headingRad: number };
  acHallSpawn: { x: number; z: number; headingRad: number };
}

export interface AvatarClearanceReading {
  leftClearanceM: number;
  rightClearanceM: number;
  frontClearanceM: number;
  overheadClearanceM: number;
  nearestObstacleLabel: string;
  nearestDistanceM: number;
  pinchSeverity: 'clear' | 'amber' | 'red';
  overheadWarning: boolean;
  statusHeadline: string;
}

export interface Rack42USlotSegment {
  uRange: string;
  uCount: number;
  subsystem: string;
  detail: string;
  color: string;
  powerKw: number;
}

export interface Rack42UElevationDetail {
  rackId: string;
  label: string;
  rackType: FacilityRackType;
  zoneLabel: string;
  dimensionsLabel: string;
  totalKw: number;
  totalKg: number;
  coolingNote: string;
  slots: Rack42USlotSegment[];
}

export const WALKTHROUGH_SPECIALIST_BAR: Array<{
  agentId: Exclude<WalkthroughSpecialistLayerId, 'none'>;
  shortName: string;
  wbs: string;
  layerLabel: string;
  layerDescription: string;
}> = [
  {
    agentId: 'role_7_mdc',
    shortName: 'Siddharth',
    wbs: 'WBS-3.1',
    layerLabel: 'Thermal & MDC Plinths',
    layerDescription: 'Highlights W40 DLC hydronic headers, perimeter AC CRAHs/PACs, dry-cooler yard & seismic plinth elevation.',
  },
  {
    agentId: 'role_6a_compute',
    shortName: 'Arjun',
    wbs: 'WBS-2.1',
    layerLabel: 'Compute Density & CDU',
    layerDescription: 'Highlights DLC Compute racks (kW/rack, weight, integrated CDU & In-Rack L1 U-slots).',
  },
  {
    agentId: 'role_6b_network',
    shortName: 'Vikram',
    wbs: 'WBS-2.3',
    layerLabel: '3D Cable Trays & Bridges',
    layerDescription: 'Activates Overhead vs Under-Floor segregated cable trays & Outdoor IP67 Armoured SMF bridges.',
  },
  {
    agentId: 'role_6c_storage',
    shortName: 'Meera',
    wbs: 'WBS-2.2',
    layerLabel: 'Storage RDMA Zone',
    layerDescription: 'Highlights NVMe/Object Storage racks & GPUDirect RDMA trunk paths into AC/Network rows.',
  },
  {
    agentId: 'role_8_cloud',
    shortName: 'Devika',
    wbs: 'WBS-3.2',
    layerLabel: 'Ops & Maintenance Aisles',
    layerDescription: 'Highlights cold/hot service aisles, rack-dolly turning corridors & Admin/Staging unpacking docks.',
  },
  {
    agentId: 'role_3_sovereignty',
    shortName: 'Rajesh',
    wbs: 'WBS-1.3',
    layerLabel: 'Sovereign Security Demarc',
    layerDescription: 'Highlights Ethernet-only Telecom MMR demarc cage, air-gapped OOB bastion & physical access boundaries.',
  },
];

/**
 * Builds the complete 1:1 3D Physical Facility & Outdoor Campus Scene directly from `PhysicalFacilityModel`!
 * Supports BnM Single Hall, BnM Separate DLC+AC Halls, MDC Isolated Containers & MDC Mated Multi-Module Hall.
 */
export function buildPhysicalFacility3DScene(params: {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
}): Physical3DSceneModel {
  const { strategyPhysics, computeDesign, networkDesign, intakeLedger, playbook } = params;
  const rawFac = params.physicalFacility ?? createDefaultPhysicalFacilityModel(playbook);
  const specs = ensureFullRackSpecs(rawFac.rackSpecs);
  const fac: PhysicalFacilityModel = { ...rawFac, rackSpecs: specs };

  const csIn = computeDesign ?? createDefaultComputeStorageInput(strategyPhysics);
  const netIn = networkDesign ?? createDefaultNetworkFabricInput(strategyPhysics);
  const cs = evaluateComputeStorageDesign(strategyPhysics, csIn, intakeLedger);
  const net = evaluateNetworkFabricDesign(strategyPhysics, csIn, netIn, intakeLedger, fac, playbook);

  const cduTop = resolveEffectiveCduTopology(fac, playbook);
  const floorCduCount = resolveFloorCduRackCount(cs.totalComputeRacks, cduTop);
  const isMdc =
    fac.enclosureMode === 'mdc_isolated_containers' ||
    fac.enclosureMode === 'mdc_mated_multi_module';
  const separateAcZone = fac.enclosureMode === 'bnm_separate_dlc_ac' || isMdc;
  const switchesAc = (netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' || separateAcZone;
  const acHallItKw = cs.totalStorageItKw + (switchesAc ? net.totalNetworkPowerKw : 0);

  const mdcPlan = isMdc
    ? designRightSizedMdcContainers({
        facility: fac,
        computeRackCount: cs.totalComputeRacks,
        storageRackCount: cs.totalStorageRacks,
        networkRackCount: net.networkRackCount,
        floorCduCount,
        acHallItKw,
        switchesAirCooled: switchesAc,
        playbook,
      })
    : null;

  const placedRacks =
    fac.placedRacks.length > 0
      ? fac.placedRacks
      : autoArrangeFacilityRacks({
          facility: fac,
          computeRackCount: cs.totalComputeRacks,
          storageRackCount: cs.totalStorageRacks,
          networkRackCount: net.networkRackCount,
          cduRackCount: floorCduCount,
          acHallItKw,
          switchesAirCooled: switchesAc,
          spinePlacement: netIn.spinePlacement,
          playbook,
        });

  const plinthHeightM = isMdc ? 0.55 : fac.raisedFloorHeightM;
  const shells: Physical3DShellBox[] = [];
  const cableTrays: Physical3DCableTray[] = [];
  let thermalPartitionLine: { a: Vec3; b: Vec3; heightM: number } | null = null;

  // Compute world X offset for BnM Separate AC Hall (kept compact on screen with annotated corridor bridge!)
  const bnmCorridorVisualM = Math.min(10, Math.max(4, fac.interZoneCorridorMeters * 0.45));
  const bnmAcOffsetX = fac.dlcHall.lengthM + bnmCorridorVisualM;

  if (isMdc && mdcPlan) {
    mdcPlan.modules.forEach((m) => {
      const isAc = m.role === 'ac_support';
      shells.push({
        id: m.moduleId,
        label: m.label,
        role: isAc ? 'ac_container' : 'dlc_container',
        minX: m.canvasXM,
        minZ: m.canvasYM,
        maxX: Number((m.canvasXM + m.lengthM).toFixed(2)),
        maxZ: Number((m.canvasYM + m.widthM).toFixed(2)),
        baseY: plinthHeightM,
        heightM: m.heightM,
        wallColor: isAc ? '#0284C7' : '#D8522B',
        edgeColor: isAc ? '#075985' : '#9A3412',
        dashed: m.topology === 'mated',
      });
    });

    if (mdcPlan.topology === 'mated') {
      thermalPartitionLine = {
        a: { x: 0, y: plinthHeightM, z: mdcPlan.matedDlcWidthM },
        b: { x: mdcPlan.matedLengthM, y: plinthHeightM, z: mdcPlan.matedDlcWidthM },
        heightM: 3.5,
      };
    } else {
      const acMod = mdcPlan.modules.find((m) => m.role === 'ac_support');
      if (acMod) {
        mdcPlan.modules
          .filter((m) => m.role === 'dlc_compute')
          .forEach((dm) => {
            cableTrays.push({
              id: `bridge-${dm.moduleId}`,
              plane: 'IP67_BRIDGE',
              from: {
                x: dm.canvasXM + dm.lengthM,
                y: plinthHeightM + 2.6,
                z: dm.canvasYM + dm.widthM * 0.5,
              },
              to: {
                x: acMod.canvasXM,
                y: plinthHeightM + 2.6,
                z: acMod.canvasYM + acMod.widthM * 0.5,
              },
              color: '#0284C7',
              dashed: true,
            });
          });
      }
    }
  } else {
    shells.push({
      id: 'bnm-dlc-hall',
      label: separateAcZone ? 'DLC Liquid Hall' : 'Mixed Data Hall',
      role: 'dlc_hall',
      minX: 0,
      minZ: 0,
      maxX: fac.dlcHall.lengthM,
      maxZ: fac.dlcHall.widthM,
      baseY: plinthHeightM,
      heightM: fac.dlcHall.clearHeightM,
      wallColor: '#D8522B',
      edgeColor: '#9A3412',
      dashed: false,
    });
    if (separateAcZone) {
      shells.push({
        id: 'bnm-ac-hall',
        label: 'AC Support Hall',
        role: 'ac_hall',
        minX: bnmAcOffsetX,
        minZ: 0,
        maxX: Number((bnmAcOffsetX + fac.acHall.lengthM).toFixed(2)),
        maxZ: fac.acHall.widthM,
        baseY: plinthHeightM,
        heightM: fac.acHall.clearHeightM,
        wallColor: '#0284C7',
        edgeColor: '#075985',
        dashed: false,
      });
      cableTrays.push({
        id: 'bnm-corridor-trunk',
        plane: 'EW',
        from: { x: fac.dlcHall.lengthM, y: plinthHeightM + 2.9, z: fac.dlcHall.widthM * 0.5 },
        to: { x: bnmAcOffsetX, y: plinthHeightM + 2.9, z: fac.acHall.widthM * 0.5 },
        color: '#0284C7',
      });
    }
  }

  // Convert placed 2D racks into 3D world items with exact proportional sizes!
  const inRackImpact = getInRackSwitchCascadeImpact(fac.inRackSwitchMode, playbook);
  const kwPerCompute = Math.round(cs.totalComputeItKw / Math.max(1, cs.totalComputeRacks));
  const racks: Physical3DRackWorldItem[] = [];
  const trayHeightY =
    fac.cableRoutingMode === 'underfloor_plenum' && fac.raisedFloorHeightM >= 0.45
      ? 0.25
      : plinthHeightM + 2.85;

  const rowMinMax = new Map<string, { minX: number; maxX: number; z: number }>();

  placedRacks.forEach((r) => {
    if (!isMdc && r.zoneId === 'ac_hall' && !separateAcZone) return;
    const sp = specs[r.rackType] ?? specs.compute_dlc;
    const fp = getEffectiveRackFootprintM(r, specs);
    const offsetX = !isMdc && r.zoneId === 'ac_hall' ? bnmAcOffsetX : 0;
    const wx = Number((offsetX + r.xM + fp.wM * 0.5).toFixed(2));
    const wz = Number((r.yM + fp.dM * 0.5).toFixed(2));
    const estKw =
      r.rackType === 'compute_dlc'
        ? kwPerCompute + Math.round(inRackImpact.addedSwitchKwPerComputeRack)
        : r.rackType === 'network_switch'
          ? Math.round(net.totalNetworkPowerKw / Math.max(1, net.networkRackCount))
          : r.rackType === 'storage_ac'
            ? Math.round(cs.totalStorageItKw / Math.max(1, cs.totalStorageRacks))
            : r.rackType === 'pac_crah'
              ? 18
              : 6;
    const estKg =
      sp.typicalWeightKg +
      (r.rackType === 'compute_dlc' ? inRackImpact.addedSwitchKgPerComputeRack : 0);

    racks.push({
      rack: r,
      worldX: wx,
      worldZ: wz,
      widthM: fp.wM,
      depthM: fp.dM,
      heightM: sp.heightM,
      baseY: plinthHeightM,
      estimatedKw: estKw,
      estimatedKg: estKg,
    });

    if (r.rackType !== 'pac_crah') {
      const rKey = `${r.zoneId}-${Math.round(wz)}`;
      const cur = rowMinMax.get(rKey);
      if (!cur) rowMinMax.set(rKey, { minX: wx - fp.wM * 0.5, maxX: wx + fp.wM * 0.5, z: wz });
      else {
        cur.minX = Math.min(cur.minX, wx - fp.wM * 0.5);
        cur.maxX = Math.max(cur.maxX, wx + fp.wM * 0.5);
      }
    }
  });

  // Add segregated 3D overhead/under-floor cable trays running along every rack row!
  let trayIdx = 0;
  rowMinMax.forEach((span) => {
    trayIdx += 1;
    cableTrays.push({
      id: `tray-ew-${trayIdx}`,
      plane: 'EW',
      from: { x: span.minX, y: trayHeightY, z: span.z - 0.18 },
      to: { x: span.maxX, y: trayHeightY, z: span.z - 0.18 },
      color: '#EA580C',
    });
    cableTrays.push({
      id: `tray-ns-${trayIdx}`,
      plane: 'NS',
      from: { x: span.minX, y: trayHeightY + 0.14, z: span.z + 0.18 },
      to: { x: span.maxX, y: trayHeightY + 0.14, z: span.z + 0.18 },
      color: '#7C3AED',
    });
  });

  // Convert structural pillars & obstructions to 3D columns
  const obstructions = fac.obstructions
    .filter((ob) => !isMdc && (ob.zoneId === 'dlc_hall' || separateAcZone))
    .map((ob) => {
      const offsetX = ob.zoneId === 'ac_hall' ? bnmAcOffsetX : 0;
      return {
        id: ob.id,
        label: ob.label,
        worldX: Number((offsetX + ob.xM + ob.widthM * 0.5).toFixed(2)),
        worldZ: Number((ob.yM + ob.depthM * 0.5).toFixed(2)),
        widthM: ob.widthM,
        depthM: ob.depthM,
        heightM: fac.dlcHall.clearHeightM,
      };
    });

  // Compute overall shell envelope & build Outdoor Campus MEP Utility Yard + Admin/Staging Block!
  let maxShellX = 24;
  let maxShellZ = 16;
  shells.forEach((s) => {
    maxShellX = Math.max(maxShellX, s.maxX);
    maxShellZ = Math.max(maxShellZ, s.maxZ);
  });

  const landEval = evaluateMdcLandPlan({
    mdcLand: fac.mdcLand,
    targetFacilityMw: intakeLedger?.totalFacilityMw || 10,
    acSupportLoadKw: acHallItKw,
  });

  // Outdoor MEP Utility Yard placed cleanly beside/behind halls with dry coolers, water buffer tanks, HT transformers & DG sets!
  const yardMinZ = maxShellZ + 3.2;
  const yardMaxZ = yardMinZ + 8.5;
  const coolerCount = Math.min(6, Math.max(2, Math.ceil((intakeLedger?.totalFacilityMw || 10) / 2)));
  const mepBoxes: Box3DSpec[] = [];
  for (let i = 0; i < coolerCount; i++) {
    mepBoxes.push({
      id: `mep-cooler-${i + 1}`,
      center: { x: 2.5 + i * 3.4, y: 1.35, z: yardMinZ + 2.2 },
      size: { x: 2.8, y: 2.7, z: 2.2 },
      baseColor: '#0EA5E9',
      edgeColor: '#0369A1',
      label: i === 0 ? `Dry/Adiabatic Coolers (×${coolerCount})` : undefined,
      labelPriority: 20,
    });
  }
  mepBoxes.push(
    {
      id: 'mep-water-tank',
      center: { x: 2.6, y: 1.5, z: yardMinZ + 6.2 },
      size: { x: 3.4, y: 3.0, z: 2.6 },
      baseColor: '#38BDF8',
      edgeColor: '#075985',
      label: `Water Buffer (${landEval.mepYardBreakdown.waterTanksAndPumpsM2}m²)`,
      labelPriority: 15,
    },
    {
      id: 'mep-ht-sub',
      center: { x: 8.4, y: 1.4, z: yardMinZ + 6.2 },
      size: { x: 4.2, y: 2.8, z: 2.6 },
      baseColor: '#64748B',
      edgeColor: '#1E293B',
      label: 'HT Sub / UPS Yard',
      labelPriority: 18,
    },
    {
      id: 'mep-dg-sets',
      center: { x: 15.2, y: 1.55, z: yardMinZ + 6.2 },
      size: { x: 5.8, y: 3.1, z: 2.6 },
      baseColor: '#475569',
      edgeColor: '#0F172A',
      label: 'N+1 DG & Fuel Yard',
      labelPriority: 18,
    }
  );

  // Admin, Security Gatehouse, Covered Unloading Dock & Rack-Dressing Staging Block (to the left of the compute zone)
  const adminMinX = -11.5;
  const adminMaxX = -2.8;
  const adminBoxes: Box3DSpec[] = [
    {
      id: 'campus-admin',
      center: { x: -7.2, y: 1.7, z: 3.2 },
      size: { x: 6.8, y: 3.4, z: 4.5 },
      baseColor: '#F59E0B',
      edgeColor: '#92400E',
      label: 'Admin / NOC Block',
      labelPriority: 22,
    },
    {
      id: 'campus-staging',
      center: { x: -7.2, y: 1.6, z: 9.2 },
      size: { x: 6.8, y: 3.2, z: 5.2 },
      baseColor: '#FBBF24',
      edgeColor: '#B45309',
      label: 'Unloading / Unpacking / Staging',
      labelPriority: 22,
    },
  ];

  const campusPads: Physical3DCampusPad[] = [
    {
      id: 'pad-mep-yard',
      label: `OUT-OF-HALL MEP YARD (${landEval.mepUtilityYardAreaM2} m²)`,
      minX: 0,
      minZ: yardMinZ,
      maxX: Math.max(21, maxShellX),
      maxZ: yardMaxZ,
      fillColor: '#E0F2FE',
      strokeColor: '#0284C7',
      equipmentBoxes: mepBoxes,
    },
    {
      id: 'pad-admin-staging',
      label: `ADMIN & STAGING (${landEval.adminStagingAreaM2} m²)`,
      minX: adminMinX,
      minZ: 0,
      maxX: adminMaxX,
      maxZ: Math.max(13, maxShellZ),
      fillColor: '#FEF3C7',
      strokeColor: '#D97706',
      equipmentBoxes: adminBoxes,
    },
  ];

  // Pick a clean cold-aisle spawn point inside DLC Hall/Container AND inside AC Hall/Container!
  const firstDlc = racks.find((r) => r.rack.zoneId === 'dlc_hall' && r.rack.rackType === 'compute_dlc');
  const defaultAvatarSpawn = firstDlc
    ? {
        x: Number(Math.max(0.8, firstDlc.worldX).toFixed(2)),
        z: Number(Math.max(0.7, firstDlc.worldZ - firstDlc.depthM * 0.5 - 0.55).toFixed(2)),
        headingRad: 0,
      }
    : { x: 2.0, z: 1.5, headingRad: 0 };

  const firstAc = racks.find((r) => r.rack.zoneId === 'ac_hall' && r.rack.rackType !== 'pac_crah');
  const acHallSpawn = firstAc
    ? {
        x: Number(firstAc.worldX.toFixed(2)),
        z: Number(Math.max(0.7, firstAc.worldZ - firstAc.depthM * 0.5 - 0.55).toFixed(2)),
        headingRad: 0,
      }
    : defaultAvatarSpawn;

  const modeLabels: Record<PhysicalFacilityModel['enclosureMode'], string> = {
    bnm_single_hall: 'BnM — Single Mixed Hall',
    bnm_separate_dlc_ac: 'BnM — Separate DLC Hall + AC Hall',
    mdc_isolated_containers: 'MDC — Isolated Standalone Containers',
    mdc_mated_multi_module: 'MDC — Mated Multi-Module Hall (Joined Bays)',
  };

  return {
    enclosureMode: fac.enclosureMode,
    enclosureLabel: modeLabels[fac.enclosureMode],
    isMdc,
    separateAcZone,
    ceilingHeightM: isMdc ? (mdcPlan?.modules[0]?.heightM ?? 3.5) : fac.dlcHall.clearHeightM,
    cableRoutingMode: fac.cableRoutingMode,
    plinthHeightM,
    worldBounds: {
      minX: adminMinX - 3,
      maxX: Math.max(24, maxShellX) + 4,
      minZ: -4,
      maxZ: yardMaxZ + 4,
    },
    shells,
    thermalPartitionLine,
    campusPads,
    racks,
    obstructions,
    cableTrays,
    mdcContainerPlan: mdcPlan,
    defaultAvatarSpawn,
    acHallSpawn,
  };
}

/**
 * Live 6-ft (1.83m) Human Engineer Clearance & Pinch-Point Sensor:
 * Measures real-time Left / Right / Front / Overhead distances around the moving avatar
 * (widening footprint when pushing the 0.9x1.2m Rack-Dolly Cart!).
 */
export function evaluateAvatarClearance(params: {
  scene: Physical3DSceneModel;
  avatarX: number;
  avatarZ: number;
  headingRad: number;
  carryingDolly: boolean;
}): AvatarClearanceReading {
  const { scene, avatarX, avatarZ, headingRad, carryingDolly } = params;
  const halfShoulder = carryingDolly ? 0.45 : 0.25;
  const frontReach = carryingDolly ? 1.65 : 0.25;

  const fx = Math.cos(headingRad);
  const fz = Math.sin(headingRad);
  // Right vector in XZ plane (Y up): cross(forward, up) = (-fz, fx)
  const rx = -fz;
  const rz = fx;

  let minLeft = 4.0;
  let minRight = 4.0;
  let minFront = 4.0;
  let nearestDist = 4.0;
  let nearestLabel = 'Open Aisle';

  const checkBox = (cx: number, cz: number, w: number, d: number, label: string) => {
    // Closest point on AABB to avatar center
    const clampedX = Math.max(cx - w * 0.5, Math.min(cx + w * 0.5, avatarX));
    const clampedZ = Math.max(cz - d * 0.5, Math.min(cz + d * 0.5, avatarZ));
    const dx = clampedX - avatarX;
    const dz = clampedZ - avatarZ;
    const distCenter = Math.hypot(dx, dz);
    const bodyGap = Math.max(0, distCenter - halfShoulder);

    if (bodyGap < nearestDist) {
      nearestDist = bodyGap;
      nearestLabel = label;
    }

    const fwdProj = dx * fx + dz * fz;
    const rightProj = dx * rx + dz * rz;

    if (fwdProj > 0.05 && Math.abs(rightProj) < halfShoulder + 0.45) {
      minFront = Math.min(minFront, Math.max(0, fwdProj - frontReach));
    }
    if (Math.abs(fwdProj) < (carryingDolly ? 1.2 : 0.65)) {
      if (rightProj > 0.05) minRight = Math.min(minRight, Math.max(0, rightProj - halfShoulder));
      else if (rightProj < -0.05) minLeft = Math.min(minLeft, Math.max(0, -rightProj - halfShoulder));
    }
  };

  scene.racks.forEach((r) => checkBox(r.worldX, r.worldZ, r.widthM, r.depthM, r.rack.label));
  scene.obstructions.forEach((ob) => checkBox(ob.worldX, ob.worldZ, ob.widthM, ob.depthM, ob.label));

  // Overhead clearance under cable trays (2.85m) vs 6-ft (1.83m) avatar head height!
  const overheadTrayY = scene.cableRoutingMode === 'overhead_tray' ? 2.85 : scene.ceilingHeightM;
  const overheadClearanceM = Number(Math.max(0.2, overheadTrayY - 1.83).toFixed(2));
  const overheadWarning = overheadTrayY < 2.1;

  const effectiveAisleWidth = Number((minLeft + minRight + halfShoulder * 2).toFixed(2));
  const minSide = Math.min(minLeft, minRight, minFront);
  const pinchSeverity: 'clear' | 'amber' | 'red' =
    minSide < 0.25 || effectiveAisleWidth < 0.75
      ? 'red'
      : minSide < 0.55 || effectiveAisleWidth < 1.0
        ? 'amber'
        : 'clear';

  const statusHeadline =
    pinchSeverity === 'red'
      ? `SQUEEZE / COLLISION NEAR ${nearestLabel} (${carryingDolly ? 'Rack-Dolly Blocked!' : '< 0.75m clearance'})`
      : pinchSeverity === 'amber'
        ? `TIGHT AISLE NEAR ${nearestLabel} (${effectiveAisleWidth}m aisle width)`
        : `CLEAR PASSAGE (${effectiveAisleWidth}m aisle · ${overheadClearanceM}m headroom above 6ft)`;

  return {
    leftClearanceM: Number(minLeft.toFixed(2)),
    rightClearanceM: Number(minRight.toFixed(2)),
    frontClearanceM: Number(minFront.toFixed(2)),
    overheadClearanceM,
    nearestObstacleLabel: nearestLabel,
    nearestDistanceM: Number(nearestDist.toFixed(2)),
    pinchSeverity,
    overheadWarning,
    statusHeadline,
  };
}

/**
 * Clickable 42U Inside-Rack Explode Builder:
 * Returns exact vertical U-slot breakdown for any clicked 3D rack (showing GPU sleds,
 * Integrated CDU or In-Rack DLC L1 Leaf switches, rPDUs & thermal notes).
 */
export function buildRack42UElevation(
  item: Physical3DRackWorldItem,
  facility: PhysicalFacilityModel,
  playbook?: AnchorPlaybookSet
): Rack42UElevationDetail {
  const inRack = getInRackSwitchCascadeImpact(facility.inRackSwitchMode, playbook);
  const cduTop = resolveEffectiveCduTopology(facility, playbook);
  const r = item.rack;
  const zoneLabel = r.zoneId === 'ac_hall' ? 'AC Support Hall / Container' : 'DLC Liquid Zone';
  const dimLbl = `${item.widthM}m W × ${item.depthM}m D × ${item.heightM}m H`;

  if (r.rackType === 'compute_dlc') {
    const slots: Rack42USlotSegment[] = [];
    if (inRack.l1LeafInsideComputeRack) {
      slots.push({
        uRange: 'U39–U42',
        uCount: 4,
        subsystem: 'In-Rack DLC L1 Leaf + OOB/NS ToR',
        detail: '1–2m passive copper DAC down to GPU trays (0 host/L1 optics)',
        color: '#0284C7',
        powerKw: 4.6,
      });
    } else if (inRack.oobNsInsideComputeRack) {
      slots.push({
        uRange: 'U41–U42',
        uCount: 2,
        subsystem: 'In-Rack 1U OOB + 1U NS ToR',
        detail: '1–2m intra-rack copper management & tenant links',
        color: '#7C3AED',
        powerKw: 0.9,
      });
    }
    slots.push(
      {
        uRange: 'U19–U38',
        uCount: 20,
        subsystem: 'Upper DLC GPU Compute Sleds (NVLink Domain)',
        detail: 'Direct-to-Chip W40 warm-water cold plates + rear quick-disconnect manifold',
        color: '#EA580C',
        powerKw: Math.round(item.estimatedKw * 0.48),
      },
      {
        uRange: 'U15–U18',
        uCount: 4,
        subsystem: 'NVLink Scale-Up Switch Trays',
        detail: 'High-bandwidth intra-rack copper backplane interconnect',
        color: '#C2410C',
        powerKw: Math.round(item.estimatedKw * 0.08),
      },
      {
        uRange: 'U05–U14',
        uCount: 10,
        subsystem: 'Lower DLC GPU Compute Sleds',
        detail: '48V DC Busbar power shelf + redundant liquid supply/return',
        color: '#FB923C',
        powerKw: Math.round(item.estimatedKw * 0.4),
      }
    );
    if (cduTop === 'integrated_in_rack') {
      slots.push({
        uRange: 'U01–U04',
        uCount: 4,
        subsystem: 'Integrated In-Rack CDU & Power Shelf (MDC-03)',
        detail: 'Built-in secondary loop pumps + heat exchanger (0 floor-standing CDU racks needed)',
        color: '#16A34A',
        powerKw: 2.5,
      });
    } else {
      slots.push({
        uRange: 'U01–U04',
        uCount: 4,
        subsystem: '48V DC Power Shelf + Manifold Entry',
        detail: 'Fed from external In-Row/Plant CDU hydronic header',
        color: '#475569',
        powerKw: 1.5,
      });
    }
    return {
      rackId: r.rackId,
      label: r.label,
      rackType: r.rackType,
      zoneLabel,
      dimensionsLabel: dimLbl,
      totalKw: item.estimatedKw,
      totalKg: item.estimatedKg,
      coolingNote:
        cduTop === 'integrated_in_rack'
          ? 'W40 Warm-Water DLC with Integrated In-Rack CDU (Playbook MDC-03)'
          : 'W40 Warm-Water DLC via External CDU Loop',
      slots,
    };
  }

  if (r.rackType === 'network_switch') {
    return {
      rackId: r.rackId,
      label: r.label,
      rackType: r.rackType,
      zoneLabel,
      dimensionsLabel: dimLbl,
      totalKw: item.estimatedKw,
      totalKg: item.estimatedKg,
      coolingNote: r.coolingClass === 'ac' ? 'Front-to-Rear AC Airflow (CRAH Cooled)' : 'DLC-Assisted Switch Rack',
      slots: [
        { uRange: 'U35–U42', uCount: 8, subsystem: 'High-Density Fiber Patch Panels (MPO-12 / LC)', detail: 'Segregated EW & Storage SMF trunk termination', color: '#38BDF8', powerKw: 0 },
        { uRange: 'U21–U34', uCount: 14, subsystem: 'L2 Spine / Super-Spine Switches', detail: '800G OSFP Finned-Top optics · Dual redundant PSUs', color: '#0284C7', powerKw: Math.round(item.estimatedKw * 0.55) },
        { uRange: 'U09–U20', uCount: 12, subsystem: 'L1 Leaf & Storage RDMA Switches', detail: 'Rail-aligned EW & A/B Storage fabric switching', color: '#0369A1', powerKw: Math.round(item.estimatedKw * 0.4) },
        { uRange: 'U01–U08', uCount: 8, subsystem: 'OOB Mgmt + Vertical Cable Managers + 2× rPDUs', detail: 'Air-gapped BMC/rPDU/CDU switch pair', color: '#15803D', powerKw: Math.max(1, Math.round(item.estimatedKw * 0.05)) },
      ],
    };
  }

  if (r.rackType === 'pac_crah') {
    return {
      rackId: r.rackId,
      label: r.label,
      rackType: r.rackType,
      zoneLabel,
      dimensionsLabel: dimLbl,
      totalKw: item.estimatedKw,
      totalKg: item.estimatedKg,
      coolingNote: 'Perimeter Wall-Mounted 180 kW High-Sensible CRAH / PAC Unit (N+1)',
      slots: [
        { uRange: 'Top', uCount: 14, subsystem: 'EC Plug Fans & Supply Plenum', detail: 'Variable-speed high-efficiency cold-aisle discharge', color: '#0891B2', powerKw: 12 },
        { uRange: 'Mid', uCount: 18, subsystem: 'Chilled-Water / DX Cooling Coil & MERV-13 Filters', detail: '180 kW sensible cooling capacity', color: '#06B6D4', powerKw: 4 },
        { uRange: 'Base', uCount: 10, subsystem: 'Dual-Feed Controls, Condensate Pump & BMS Valve', detail: 'Wired to OOB BMS & leak detection', color: '#155E75', powerKw: 2 },
      ],
    };
  }

  return {
    rackId: r.rackId,
    label: r.label,
    rackType: r.rackType,
    zoneLabel,
    dimensionsLabel: dimLbl,
    totalKw: item.estimatedKw,
    totalKg: item.estimatedKg,
    coolingNote: r.coolingClass === 'ac' ? 'AC Cooled (Front-to-Rear Airflow)' : 'DLC Cooled',
    slots: [
      { uRange: 'U33–U42', uCount: 10, subsystem: 'Top-of-Rack Patch & Redundant Uplinks', detail: 'A/B dual-ported 400G/100G trunks', color: '#7C3AED', powerKw: 2 },
      { uRange: 'U09–U32', uCount: 24, subsystem: r.rackType === 'storage_ac' ? 'All-NVMe & Object Storage Chassis (G1–G5)' : 'Carrier Ethernet MMR / Demarc Hardware (NET-03)', detail: 'Active-active redundant controllers', color: '#6D28D9', powerKw: Math.max(4, item.estimatedKw - 3) },
      { uRange: 'U01–U08', uCount: 8, subsystem: 'Dual rPDUs + Service Slack & Airflow Blanking', detail: 'A+B power feed monitoring', color: '#475569', powerKw: 1 },
    ],
  };
}

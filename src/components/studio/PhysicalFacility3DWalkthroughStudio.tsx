import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCameraBasis,
  buildFirstPersonBasis,
  drawBoxes3D,
  drawCutawayShell3D,
  drawGroundRect3D,
  drawHumanAvatar3D,
  drawLine3D,
  hitTestProjectedBoxes,
  unprojectScreenToFloor,
  type Box3DSpec,
  type CameraBasis,
  type OrbitCamera3D,
  type ProjectedHitBox,
} from '../../platform/viz3d/anchor3dEngine';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import type { ComputeStorageDesignInput } from '../../workflow/computeStorageEngine';
import type { NetworkFabricDesignInput } from '../../workflow/networkFabricEngine';
import {
  buildPhysicalFacility3DScene,
  buildRack42UElevation,
  evaluateAvatarClearance,
  WALKTHROUGH_SPECIALIST_BAR,
  type WalkthroughSpecialistLayerId,
} from '../../workflow/physicalFacility3dModel';
import {
  createDefaultPhysicalFacilityModel,
  type FacilityRackType,
  type PhysicalFacilityModel,
} from '../../workflow/physicalFacilityModel';
import type { ClusterTopologyPlan } from '../../workflow/clusterTopologyEngine';
import { downloadCadBlueprintPng4K } from '../../platform/export/cadBlueprintExporter';
import type { DealBrandingAndIdentity } from '../../workflow/dealBrandingAndRosterStore';
import type { MdcDeepEngineeringResult } from '../../workflow/mdcDeepEngineeringEngine';
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import type { SpecialistAgentId } from '../../workflow/pursuitTypes';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface PhysicalFacility3DWalkthroughStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
  topologyPlan?: ClusterTopologyPlan;
  dealBranding?: DealBrandingAndIdentity;
  mdcDeepResult?: MdcDeepEngineeringResult;
  initialFocusPreset?: 'hall_fit' | 'single_container' | 'under_floor' | 'yard_electrical' | 'yard_cooling' | 'campus_fit' | 'dlc' | 'ac';
  cameraCommand?: { action: string; containerIndex?: number; nonce: number } | null;
  isFullScreen?: boolean;
  onCloseFullScreen?: () => void;
  onSwitchTo2dLayout?: () => void;
  onSummonSpecialistVoice?: (agentId: SpecialistAgentId) => void;
}

type CameraMode3D = 'free_3d' | 'first_person_eye';
type PointerToolMode = 'orbit' | 'pan' | 'walk_human';
type GuideTab = 'none' | 'what' | 'why' | 'how';

const RACK_3D_STYLE: Record<
  FacilityRackType,
  { fill: string; edge: string; led: string }
> = {
  compute_dlc: { fill: '#EA580C', edge: '#7C2D12', led: '#FDE047' },
  network_switch: { fill: '#0284C7', edge: '#075985', led: '#7DD3FC' },
  storage_ac: { fill: '#7C3AED', edge: '#4C1D95', led: '#DDD6FE' },
  cdu_cooling: { fill: '#15803D', edge: '#14532D', led: '#86EFAC' },
  mmr_border: { fill: '#D97706', edge: '#78350F', led: '#FEF08A' },
  pac_crah: { fill: '#0891B2', edge: '#164E63', led: '#A5F3FC' },
};

export const PhysicalFacility3DWalkthroughStudio: React.FC<PhysicalFacility3DWalkthroughStudioProps> = ({
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  playbook,
  topologyPlan,
  dealBranding,
  mdcDeepResult,
  initialFocusPreset,
  cameraCommand,
  isFullScreen = true,
  onCloseFullScreen,
  onSwitchTo2dLayout,
  onSummonSpecialistVoice,
}) => {
  const fac = useMemo(
    () => physicalFacility ?? createDefaultPhysicalFacilityModel(playbook),
    [physicalFacility, playbook]
  );

  const scene = useMemo(
    () =>
      buildPhysicalFacility3DScene({
        strategyPhysics,
        computeDesign,
        networkDesign,
        intakeLedger,
        physicalFacility: fac,
        playbook,
      }),
    [strategyPhysics, computeDesign, networkDesign, intakeLedger, fac, playbook]
  );

  // Default to FREE 3D ARCHITECTURAL CAMERA (Hall/MDC centered — NEVER trapped around the human!)
  const [cameraMode, setCameraMode] = useState<CameraMode3D>('free_3d');
  const [pointerTool, setPointerTool] = useState<PointerToolMode>('orbit');
  const [showRoof, setShowRoof] = useState<boolean>(false);
  const [showCampusYard, setShowCampusYard] = useState<boolean>(true);
  const [underFloorXray, setUnderFloorXray] = useState<boolean>(initialFocusPreset === 'under_floor');
  const [showHuman, setShowHuman] = useState<boolean>(false);
  const [showLegendOverlay, setShowLegendOverlay] = useState<boolean>(false);
  const [carryingDolly, setCarryingDolly] = useState<boolean>(false);
  const [activeSpecialistLayer, setActiveSpecialistLayer] = useState<WalkthroughSpecialistLayerId>('role_7_mdc');
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [guideTab, setGuideTab] = useState<GuideTab>('none');
  const [exportingCad, setExportingCad] = useState<boolean>(false);

  // Independent 6-ft (1.83m) Human Engineer Avatar (walks freely without hijacking camera!)
  const [avatar, setAvatar] = useState<{ x: number; z: number; headingRad: number }>(
    () => scene.defaultAvatarSpawn
  );
  const [walkTarget, setWalkTarget] = useState<{ x: number; z: number } | null>(null);
  const [fpFovScale, setFpFovScale] = useState<number>(1.04);
  const stridePhaseRef = useRef<number>(0);

  // Compute clean initial Fit-to-Hall camera focused squarely on the DLC/AC Halls or MDC Containers
  const hallFitCamera = useMemo<OrbitCamera3D>(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    scene.shells.forEach((s) => {
      minX = Math.min(minX, s.minX);
      maxX = Math.max(maxX, s.maxX);
      minZ = Math.min(minZ, s.minZ);
      maxZ = Math.max(maxZ, s.maxZ);
    });
    if (!Number.isFinite(minX)) {
      minX = 0;
      maxX = 24;
      minZ = 0;
      maxZ = 16;
    }
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const span = Math.max(14, Math.hypot(maxX - minX, maxZ - minZ));
    return {
      yaw: 0.58,
      pitch: 0.54,
      distance: Math.min(62, Math.max(18, Number((span * 0.92).toFixed(1)))),
      target: { x: cx, y: scene.plinthHeightM + 1.1, z: cz },
      fovScale: 1.08,
    };
  }, [scene.plinthHeightM, scene.shells]);

  const campusFitCamera = useMemo<OrbitCamera3D>(() => {
    const cx = (scene.worldBounds.minX + scene.worldBounds.maxX) * 0.5;
    const cz = (scene.worldBounds.minZ + scene.worldBounds.maxZ) * 0.5;
    const span = Math.max(
      24,
      Math.hypot(scene.worldBounds.maxX - scene.worldBounds.minX, scene.worldBounds.maxZ - scene.worldBounds.minZ)
    );
    return {
      yaw: 0.62,
      pitch: 0.58,
      distance: Math.min(82, Math.max(32, Number((span * 0.96).toFixed(1)))),
      target: { x: cx, y: 1.2, z: cz },
      fovScale: 1.06,
    };
  }, [scene.worldBounds]);

  const defaultContainerCam = useMemo<OrbitCamera3D>(() => {
    const firstDlc = scene.shells.find((s) => s.role.includes('dlc')) ?? scene.shells[0];
    if (!firstDlc) return hallFitCamera;
    const cx = (firstDlc.minX + firstDlc.maxX) * 0.5;
    const cz = (firstDlc.minZ + firstDlc.maxZ) * 0.5;
    const span = Math.max(8, Math.hypot(firstDlc.maxX - firstDlc.minX, firstDlc.maxZ - firstDlc.minZ));
    return {
      yaw: 0.56,
      pitch: 0.44,
      distance: Math.max(10.5, Math.min(24, Number((span * 1.15).toFixed(1)))),
      target: { x: cx, y: scene.plinthHeightM + 1.1, z: cz },
      fovScale: 1.08,
    };
  }, [hallFitCamera, scene.plinthHeightM, scene.shells]);

  const [freeCam, setFreeCam] = useState<OrbitCamera3D>(defaultContainerCam);

  useEffect(() => {
    setAvatar(scene.defaultAvatarSpawn);
    setWalkTarget(null);
    setFreeCam(hallFitCamera);
  }, [scene.enclosureMode]);

  const clearance = useMemo(
    () =>
      evaluateAvatarClearance({
        scene,
        avatarX: avatar.x,
        avatarZ: avatar.z,
        headingRad: avatar.headingRad,
        carryingDolly,
      }),
    [scene, avatar, carryingDolly]
  );

  const selectedRackItem = useMemo(
    () => (selectedRackId ? scene.racks.find((r) => r.rack.rackId === selectedRackId) ?? null : null),
    [scene.racks, selectedRackId]
  );

  const rackElevation = useMemo(
    () => (selectedRackItem ? buildRack42UElevation(selectedRackItem, fac, playbook) : null),
    [selectedRackItem, fac, playbook]
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hitBoxesRef = useRef<ProjectedHitBox[]>([]);
  const lastBasisRef = useRef<{ basis: CameraBasis; w: number; h: number; fov: number } | null>(null);
  const pointerRef = useRef<{
    x: number;
    y: number;
    cam: OrbitCamera3D;
    heading: number;
    isPanGesture: boolean;
    moved: boolean;
  } | null>(null);
  const touchPinchPanRef = useRef<{
    startDist: number;
    startCamDist: number;
    midX: number;
    midY: number;
    startTarget: { x: number; y: number; z: number };
    yaw: number;
  } | null>(null);
  const keysHeldRef = useRef<Set<string>>(new Set());

  const stepAvatar = useCallback(
    (forwardDeltaM: number, strafeDeltaM: number, turnDeltaRad: number) => {
      setWalkTarget(null);
      setAvatar((prev) => {
        const nextHeading = prev.headingRad + turnDeltaRad;
        const fx = Math.cos(nextHeading);
        const fz = Math.sin(nextHeading);
        const rx = -fz;
        const rz = fx;
        const nx = Math.max(
          scene.worldBounds.minX,
          Math.min(scene.worldBounds.maxX, prev.x + fx * forwardDeltaM + rx * strafeDeltaM)
        );
        const nz = Math.max(
          scene.worldBounds.minZ,
          Math.min(scene.worldBounds.maxZ, prev.z + fz * forwardDeltaM + rz * strafeDeltaM)
        );
        if (Math.abs(forwardDeltaM) > 0.01 || Math.abs(strafeDeltaM) > 0.01) {
          stridePhaseRef.current += 0.55;
        }
        return { x: Number(nx.toFixed(2)), z: Number(nz.toFixed(2)), headingRad: nextHeading };
      });
    },
    [scene.worldBounds]
  );

  const adjustZoom = useCallback(
    (zoomIn: boolean) => {
      if (cameraMode === 'free_3d') {
        setFreeCam((c) => {
          const factor = zoomIn ? 0.82 : 1.22;
          const next = Math.max(3.5, Math.min(96, Number((c.distance * factor).toFixed(1))));
          return { ...c, distance: next };
        });
      } else {
        setFpFovScale((f) => Math.max(0.7, Math.min(1.65, Number((f + (zoomIn ? 0.12 : -0.12)).toFixed(2)))));
      }
    },
    [cameraMode]
  );

  const panCameraByMeters = useCallback((rightDeltaM: number, forwardDeltaM: number) => {
    setFreeCam((c) => {
      // Right vector in XZ for orbit camera yaw: (cos(yaw), -sin(yaw)); Forward onto ground: (-sin(yaw), -cos(yaw))
      const rx = Math.cos(c.yaw);
      const rz = -Math.sin(c.yaw);
      const fx = -Math.sin(c.yaw);
      const fz = -Math.cos(c.yaw);
      const nx = Math.max(
        scene.worldBounds.minX,
        Math.min(scene.worldBounds.maxX, c.target.x + rx * rightDeltaM + fx * forwardDeltaM)
      );
      const nz = Math.max(
        scene.worldBounds.minZ,
        Math.min(scene.worldBounds.maxZ, c.target.z + rz * rightDeltaM + fz * forwardDeltaM)
      );
      return { ...c, target: { ...c.target, x: Number(nx.toFixed(2)), z: Number(nz.toFixed(2)) } };
    });
  }, [scene.worldBounds]);

  // Focus free camera cleanly on a target zone (DLC Hall, AC Hall, Full Campus, or the 6ft Human)
  const focusZone = useCallback(
    (
      zone:
        | 'hall_fit'
        | 'campus_fit'
        | 'dlc'
        | 'ac'
        | 'human'
        | 'single_container'
        | 'under_floor'
        | 'yard_electrical'
        | 'yard_cooling'
    ) => {
      setCameraMode('free_3d');
      if (zone === 'yard_electrical' || zone === 'yard_cooling') {
        setShowCampusYard(true);
        setUnderFloorXray(false);
        const targetX = zone === 'yard_electrical' ? -11.5 : 10.5;
        const targetZ = scene.worldBounds.minZ + 4.5;
        setFreeCam({
          yaw: zone === 'yard_electrical' ? 0.55 : -0.48,
          pitch: 0.44,
          distance: 19.5,
          target: { x: targetX, y: 1.6, z: targetZ },
          fovScale: 1.08,
        });
        return;
      }
      if (zone === 'single_container' || zone === 'under_floor') {
        const firstDlc = scene.shells.find((s) => s.role.includes('dlc')) ?? scene.shells[0];
        setShowRoof(false);
        setUnderFloorXray(zone === 'under_floor');
        if (firstDlc) {
          const cx = (firstDlc.minX + firstDlc.maxX) * 0.5;
          const cz = (firstDlc.minZ + firstDlc.maxZ) * 0.5;
          setFreeCam({
            yaw: 0.58,
            pitch: zone === 'under_floor' ? 0.24 : 0.42,
            distance: zone === 'under_floor' ? 11.2 : 13.5,
            target: { x: cx, y: zone === 'under_floor' ? scene.plinthHeightM + 0.35 : scene.plinthHeightM + 1.2, z: cz },
            fovScale: 1.12,
          });
        }
        return;
      }
      if (zone === 'hall_fit') {
        setFreeCam(hallFitCamera);
        return;
      }
      if (zone === 'campus_fit') {
        setShowCampusYard(true);
        setFreeCam(campusFitCamera);
        return;
      }
      if (zone === 'human') {
        setShowHuman(true);
        setFreeCam((c) => ({
          ...c,
          distance: 9.5,
          pitch: 0.42,
          target: { x: avatar.x, y: scene.plinthHeightM + 1.0, z: avatar.z },
        }));
        return;
      }
      const targetShell = scene.shells.find((s) =>
        zone === 'ac' ? s.role.includes('ac') : s.role.includes('dlc')
      );
      if (targetShell) {
        const cx = (targetShell.minX + targetShell.maxX) * 0.5;
        const cz = (targetShell.minZ + targetShell.maxZ) * 0.5;
        const span = Math.max(10, Math.hypot(targetShell.maxX - targetShell.minX, targetShell.maxZ - targetShell.minZ));
        setFreeCam({
          yaw: 0.52,
          pitch: 0.48,
          distance: Math.max(12, Math.min(40, Number((span * 0.95).toFixed(1)))),
          target: { x: cx, y: scene.plinthHeightM + 1.1, z: cz },
          fovScale: 1.08,
        });
      }
    },
    [avatar.x, avatar.z, campusFitCamera, hallFitCamera, scene.worldBounds.minZ, scene.plinthHeightM, scene.shells]
  );

  const focusContainerByIndex = useCallback(
    (oneBasedIdx: number, showUnderFloor = false) => {
      const dlcShells = scene.shells.filter((s) => s.role.includes('dlc'));
      const pool = dlcShells.length > 0 ? dlcShells : scene.shells;
      const targetShell = pool[Math.max(0, Math.min(pool.length - 1, oneBasedIdx - 1))];
      setCameraMode('free_3d');
      setShowRoof(false);
      setUnderFloorXray(showUnderFloor);
      if (targetShell) {
        const cx = (targetShell.minX + targetShell.maxX) * 0.5;
        const cz = (targetShell.minZ + targetShell.maxZ) * 0.5;
        setFreeCam({
          yaw: 0.58,
          pitch: showUnderFloor ? 0.24 : 0.42,
          distance: showUnderFloor ? 10.8 : 13.0,
          target: { x: cx, y: showUnderFloor ? scene.plinthHeightM + 0.35 : scene.plinthHeightM + 1.15, z: cz },
          fovScale: 1.1,
        });
      }
    },
    [scene.plinthHeightM, scene.shells]
  );

  useEffect(() => {
    if (initialFocusPreset) {
      focusZone(initialFocusPreset);
    }
  }, [initialFocusPreset, focusZone]);

  useEffect(() => {
    if (!cameraCommand) return;
    const act = cameraCommand.action;
    if (act === 'hall_3d_zoom_in' || act === 'zoom_in') {
      setFreeCam((c) => ({ ...c, distance: Math.max(4.0, Number((c.distance * 0.72).toFixed(1))) }));
    } else if (act === 'hall_3d_zoom_out' || act === 'zoom_out') {
      setFreeCam((c) => ({ ...c, distance: Math.min(96, Number((c.distance * 1.38).toFixed(1))) }));
    } else if (act === 'hall_3d_single_container' || act === 'single_container') {
      focusContainerByIndex(cameraCommand.containerIndex ?? 1, false);
    } else if (act === 'hall_3d_underfloor' || act === 'under_floor') {
      focusContainerByIndex(cameraCommand.containerIndex ?? 1, true);
    } else if (act === 'hall_3d_electrical_yard' || act === 'yard_electrical') {
      focusZone('yard_electrical');
    } else if (act === 'hall_3d_water_yard' || act === 'yard_cooling') {
      focusZone('yard_cooling');
    } else if (act === 'hall_3d_dlc_hall' || act === 'dlc') {
      focusZone('dlc');
    } else if (act === 'hall_3d_ac_hall' || act === 'ac') {
      focusZone('ac');
    } else if (act === 'hall_3d_campus' || act === 'campus_fit') {
      focusZone('campus_fit');
    }
  }, [cameraCommand, focusContainerByIndex, focusZone]);

  // WASD / Arrow keyboard controls (moves 6ft engineer cleanly!) + Escape to exit
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen && onCloseFullScreen) {
        onCloseFullScreen();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysHeldRef.current.add(k);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isFullScreen, onCloseFullScreen]);

  // Smooth avatar walking loop
  useEffect(() => {
    const timer = window.setInterval(() => {
      const held = keysHeldRef.current;
      if (held.size > 0) {
        const fwd =
          (held.has('w') || held.has('arrowup') ? 0.24 : 0) -
          (held.has('s') || held.has('arrowdown') ? 0.24 : 0);
        const turn =
          (held.has('d') || held.has('arrowright') ? 0.08 : 0) -
          (held.has('a') || held.has('arrowleft') ? 0.08 : 0);
        if (fwd !== 0 || turn !== 0) {
          stepAvatar(fwd, 0, turn);
        }
        return;
      }

      if (walkTarget) {
        setAvatar((prev) => {
          const dx = walkTarget.x - prev.x;
          const dz = walkTarget.z - prev.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.22) {
            setWalkTarget(null);
            return prev;
          }
          const step = Math.min(0.26, dist);
          stridePhaseRef.current += 0.48;
          return {
            x: Number((prev.x + (dx / dist) * step).toFixed(2)),
            z: Number((prev.z + (dz / dist) * step).toFixed(2)),
            headingRad: Math.atan2(dz, dx),
          };
        });
      }
    }, 45);
    return () => window.clearInterval(timer);
  }, [stepAvatar, walkTarget]);

  // Main 60 FPS Render Loop
  useEffect(() => {
    let rafId = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(320, container.clientWidth);
      const cssH = Math.max(300, container.clientHeight);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      const bg = ctx.createLinearGradient(0, 0, 0, cssH);
      bg.addColorStop(0, '#EEF2F6');
      bg.addColorStop(0.5, '#F6F4EC');
      bg.addColorStop(1, '#E7E3D7');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      const fov = cameraMode === 'first_person_eye' ? fpFovScale : freeCam.fovScale;
      const basis: CameraBasis =
        cameraMode === 'first_person_eye'
          ? buildFirstPersonBasis(
              { x: avatar.x, y: scene.plinthHeightM + 1.7, z: avatar.z },
              avatar.headingRad,
              -0.05
            )
          : buildCameraBasis(freeCam);

      lastBasisRef.current = { basis, w: cssW, h: cssH, fov };

      // 1. Campus Ground & Outdoor MEP / Admin Pads
      if (showCampusYard) {
        drawGroundRect3D(
          ctx,
          basis,
          cssW,
          cssH,
          fov,
          scene.worldBounds.minX,
          scene.worldBounds.minZ,
          scene.worldBounds.maxX,
          scene.worldBounds.maxZ,
          0,
          '#CBD5E1',
          '#64748B',
          0.5,
          false
        );

        scene.campusPads.forEach((pad) => {
          drawGroundRect3D(
            ctx,
            basis,
            cssW,
            cssH,
            fov,
            pad.minX,
            pad.minZ,
            pad.maxX,
            pad.maxZ,
            0.03,
            pad.fillColor,
            pad.strokeColor,
            0.72,
            false,
            freeCam.distance > 22 ? pad.label : undefined
          );
        });
      }

      // 2. Plinths / Hall Floor Slabs
      scene.shells.forEach((sh) => {
        drawGroundRect3D(
          ctx,
          basis,
          cssW,
          cssH,
          fov,
          sh.minX,
          sh.minZ,
          sh.maxX,
          sh.maxZ,
          sh.baseY,
          sh.role.includes('ac') ? '#F0F9FF' : '#FFFFFF',
          sh.edgeColor,
          0.93,
          sh.dashed
        );
      });

      // 3. 3D Overhead / Under-Floor Cable Trays & Outdoor IP67 Bridges
      const highlightTrays =
        activeSpecialistLayer === 'role_6b_network' ||
        activeSpecialistLayer === 'role_5_runtime_storage';
      scene.cableTrays.forEach((tr) => {
        drawLine3D(
          ctx,
          basis,
          cssW,
          cssH,
          fov,
          tr.from,
          tr.to,
          tr.color,
          tr.plane === 'IP67_BRIDGE' ? 3.8 : highlightTrays ? 3.2 : 1.5,
          Boolean(tr.dashed),
          highlightTrays || tr.plane === 'IP67_BRIDGE' ? 0.95 : 0.42
        );
      });

      // 4. All Solid 3D Equipment & Rack Meshes
      const allBoxes: Box3DSpec[] = [];
      if (showCampusYard) {
        scene.campusPads.forEach((pad) => {
          pad.equipmentBoxes.forEach((eb) => {
            allBoxes.push({
              ...eb,
              highlighted:
                (activeSpecialistLayer === 'role_7_mdc' && pad.id === 'pad-mep-yard') ||
                (activeSpecialistLayer === 'role_8_cloud_fleet' && pad.id === 'pad-admin-staging'),
            });
          });
        });

        // Detailed 3D Outdoor MEP Utility Yard: HT Switchgear, Transformers, DG Sets, Bunded Bulk Diesel Tanks,
        // Primary Water Pump Skid, Thermal Buffer Tank, Makeup Water Storage Tanks & Dry/Adiabatic Coolers!
        const yardZ = scene.worldBounds.minZ + 4.5;
        const elec = mdcDeepResult?.electrical;
        const therm = mdcDeepResult?.thermal;
        const yardBlocks: Box3DSpec[] = [
          {
            id: 'yard-ht-tx',
            center: { x: -15.5, y: 1.5, z: yardZ - 1.5 },
            size: { x: 4.4, y: 3.0, z: 3.2 },
            baseColor: '#DC2626',
            edgeColor: '#7F1D1D',
            ledColor: '#FCA5A5',
            label: elec ? `HT ${mdcDeepResult?.config.htVoltageKv}kV + ${elec.transformerCountTotal}×Tx` : 'HT Switchgear & Tx',
            labelPriority: 60,
            highlighted: activeSpecialistLayer === 'role_7_mdc',
          },
          {
            id: 'yard-dg-sets',
            center: { x: -9.5, y: 1.75, z: yardZ - 1.5 },
            size: { x: 5.8, y: 3.5, z: 3.4 },
            baseColor: '#D97706',
            edgeColor: '#78350F',
            ledColor: '#FDE68A',
            label: elec ? `${elec.dgCountTotal}× ${elec.dgUnitRatingKva}kVA DG Sets` : 'Prime DG Sets',
            labelPriority: 65,
            highlighted: activeSpecialistLayer === 'role_7_mdc',
          },
          {
            id: 'yard-diesel-tanks',
            center: { x: -12.0, y: 1.15, z: yardZ + 3.0 },
            size: { x: 6.4, y: 2.3, z: 2.6 },
            baseColor: '#78350F',
            edgeColor: '#451A03',
            ledColor: '#FDBA74',
            label: elec
              ? `Bunded Diesel ${(elec.dieselBulkStockLiters / 1000).toFixed(0)}kL (${mdcDeepResult?.config.dieselAutonomyHours}h)`
              : 'PESO Bunded Diesel Tanks',
            labelPriority: 70,
            highlighted: activeSpecialistLayer === 'role_7_mdc',
          },
          {
            id: 'yard-water-pumps',
            center: { x: 5.5, y: 1.25, z: yardZ + 2.4 },
            size: { x: 4.2, y: 2.5, z: 2.6 },
            baseColor: '#0F766E',
            edgeColor: '#115E59',
            ledColor: '#99F6E4',
            label: therm
              ? `Water Pumps ${therm.primaryPumpDutyCount}+${therm.primaryPumpStandbyCount} (${therm.totalPrimaryFlowM3PerHr} m³/h)`
              : 'N+1 Primary Water Pumps',
            labelPriority: 68,
            highlighted: activeSpecialistLayer === 'role_7_mdc',
          },
          {
            id: 'yard-water-tanks',
            center: { x: 11.8, y: 1.8, z: yardZ + 2.4 },
            size: { x: 5.2, y: 3.6, z: 3.0 },
            baseColor: '#0284C7',
            edgeColor: '#075985',
            ledColor: '#BAE6FD',
            label: therm
              ? `Water Tanks ${therm.makeupWaterStorageM3}m³ + ${(therm.bufferTankLiters / 1000).toFixed(0)}kL Buf`
              : 'Buffer & Makeup Water Tanks',
            labelPriority: 70,
            highlighted: activeSpecialistLayer === 'role_7_mdc',
          },
          {
            id: 'yard-coolers',
            center: { x: 9.0, y: 1.65, z: yardZ - 2.6 },
            size: { x: 9.8, y: 3.3, z: 3.4 },
            baseColor: '#0891B2',
            edgeColor: '#164E63',
            ledColor: '#A5F3FC',
            label: therm
              ? `${therm.coolingPlantUnitCount}× Coolers (${(therm.totalHeatRejectionKw / 1000).toFixed(1)} MWth)`
              : 'Adiabatic / Dry Coolers',
            labelPriority: 66,
            highlighted: activeSpecialistLayer === 'role_7_mdc',
          },
        ];
        yardBlocks.forEach((yb) => allBoxes.push(yb));
        if (mdcDeepResult?.acoustic.hasPerimeterBarrierWall) {
          // 4.5m High Perforated Galvanized Steel + Rockwool Perimeter Acoustic Barrier Shield Wall enclosing Outdoor MEP Yard!
          const wallH = 4.5;
          const wallY = wallH * 0.5;
          const acousticWalls: Box3DSpec[] = [
            {
              id: 'yard-acoustic-wall-back',
              center: { x: -2.0, y: wallY, z: yardZ - 5.4 },
              size: { x: 35.0, y: wallH, z: 0.35 },
              baseColor: '#475569',
              edgeColor: '#0F172A',
              opacity: 0.72,
              label: `4.5m Acoustic Shield Wall (${mdcDeepResult.acoustic.boundaryDbaAt10m} dBA @ 10m)`,
              labelPriority: 74,
              highlighted: activeSpecialistLayer === 'role_7_mdc',
            },
            {
              id: 'yard-acoustic-wall-left',
              center: { x: -19.4, y: wallY, z: yardZ + 0.1 },
              size: { x: 0.35, y: wallH, z: 11.2 },
              baseColor: '#475569',
              edgeColor: '#0F172A',
              opacity: 0.65,
            },
            {
              id: 'yard-acoustic-wall-right',
              center: { x: 15.4, y: wallY, z: yardZ + 0.1 },
              size: { x: 0.35, y: wallH, z: 11.2 },
              baseColor: '#475569',
              edgeColor: '#0F172A',
              opacity: 0.65,
            },
          ];
          acousticWalls.forEach((aw) => allBoxes.push(aw));
        }
      }

      scene.obstructions.forEach((ob) => {
        allBoxes.push({
          id: ob.id,
          center: { x: ob.worldX, y: scene.plinthHeightM + ob.heightM * 0.5, z: ob.worldZ },
          size: { x: ob.widthM, y: ob.heightM, z: ob.depthM },
          baseColor: '#475569',
          edgeColor: '#0F172A',
          label: ob.label,
          labelPriority: 50,
        });
      });

      scene.racks.forEach((item) => {
        const st = RACK_3D_STYLE[item.rack.rackType] ?? RACK_3D_STYLE.compute_dlc;
        const isSpecFocus =
          (activeSpecialistLayer === 'role_6a_compute' && item.rack.rackType === 'compute_dlc') ||
          (activeSpecialistLayer === 'role_6b_network' && item.rack.rackType === 'network_switch') ||
          (activeSpecialistLayer === 'role_5_runtime_storage' && item.rack.rackType === 'storage_ac') ||
          (activeSpecialistLayer === 'role_7_mdc' &&
            (item.rack.rackType === 'pac_crah' || item.rack.rackType === 'cdu_cooling')) ||
          (activeSpecialistLayer === 'role_3_sovereignty' && item.rack.rackType === 'mmr_border');

        allBoxes.push({
          id: item.rack.rackId,
          center: { x: item.worldX, y: item.baseY + item.heightM * 0.5, z: item.worldZ },
          size: { x: item.widthM, y: item.heightM, z: item.depthM },
          baseColor:
            item.rack.rackType === 'compute_dlc' && topologyPlan?.rackIdToUnitMap[item.rack.label]
              ? topologyPlan.rackIdToUnitMap[item.rack.label].accentColor
              : st.fill,
          edgeColor: st.edge,
          ledColor: st.led,
          selected: item.rack.rackId === selectedRackId,
          highlighted: isSpecFocus,
          label:
            item.rack.rackId === selectedRackId ||
            isSpecFocus ||
            item.rack.rackType !== 'compute_dlc'
              ? item.rack.label
              : item.rack.slotIndexInRow % 3 === 0
                ? item.rack.label
                : undefined,
          opacity: underFloorXray && item.rack.rackType === 'compute_dlc' ? 0.48 : undefined,
          labelPriority: item.rack.rackId === selectedRackId ? 100 : isSpecFocus ? 35 : 5,
        });
      });

      if (scene.thermalPartitionLine) {
        const tp = scene.thermalPartitionLine;
        const len = Math.max(1, Math.abs(tp.b.x - tp.a.x));
        allBoxes.push({
          id: 'mated-thermal-partition',
          center: { x: (tp.a.x + tp.b.x) * 0.5, y: tp.a.y + tp.heightM * 0.5, z: tp.a.z },
          size: { x: len, y: tp.heightM, z: 0.16 },
          baseColor: '#1E293B',
          edgeColor: '#0F172A',
          opacity: 0.52,
          label: 'Thermal Partition Wall',
          labelPriority: 45,
        });
      }

      hitBoxesRef.current = drawBoxes3D(ctx, basis, cssW, cssH, fov, allBoxes);

      // 4B. Under-False-Floor Cutaway X-Ray: 3D SS316 Supply/Return Piping Headers, Pedestals & Leak Rope!
      if (underFloorXray) {
        const pipeY = Math.max(0.25, scene.plinthHeightM - 0.35);
        scene.shells
          .filter((s) => s.role.includes('dlc'))
          .forEach((sh) => {
            const zMid = (sh.minZ + sh.maxZ) * 0.5;
            // Blue Supply Header + Red Return Header + Green Addressable Leak Rope under false floor!
            drawLine3D(ctx, basis, cssW, cssH, fov, { x: sh.minX + 0.4, y: pipeY, z: zMid - 0.35 }, { x: sh.maxX - 0.4, y: pipeY, z: zMid - 0.35 }, '#0284C7', 3.4, false);
            drawLine3D(ctx, basis, cssW, cssH, fov, { x: sh.minX + 0.4, y: pipeY, z: zMid + 0.35 }, { x: sh.maxX - 0.4, y: pipeY, z: zMid + 0.35 }, '#DC2626', 3.4, false);
            drawLine3D(ctx, basis, cssW, cssH, fov, { x: sh.minX + 0.4, y: pipeY - 0.12, z: zMid }, { x: sh.maxX - 0.4, y: pipeY - 0.12, z: zMid }, '#15803D', 1.8, true);
            // Draw vertical SS316 branch whips rising up to each compute rack inside this shell!
            scene.racks
              .filter(
                (rk) =>
                  rk.rack.rackType === 'compute_dlc' &&
                  rk.worldX >= sh.minX &&
                  rk.worldX <= sh.maxX &&
                  rk.worldZ >= sh.minZ &&
                  rk.worldZ <= sh.maxZ
              )
              .forEach((rk) => {
                drawLine3D(ctx, basis, cssW, cssH, fov, { x: rk.worldX - 0.12, y: pipeY, z: rk.worldZ }, { x: rk.worldX - 0.12, y: rk.baseY + 0.2, z: rk.worldZ }, '#0284C7', 2.0, false);
                drawLine3D(ctx, basis, cssW, cssH, fov, { x: rk.worldX + 0.12, y: pipeY, z: rk.worldZ }, { x: rk.worldX + 0.12, y: rk.baseY + 0.2, z: rk.worldZ }, '#DC2626', 2.0, false);
              });
          });
      }

      // 5. Cutaway Hall / Right-Sized MDC Container Shells
      scene.shells.forEach((sh) => {
        drawCutawayShell3D(
          ctx,
          basis,
          cssW,
          cssH,
          fov,
          sh.minX,
          sh.minZ,
          sh.maxX,
          sh.maxZ,
          sh.baseY,
          sh.heightM,
          sh.wallColor,
          sh.edgeColor,
          showRoof,
          sh.dashed,
          sh.label
        );
      });

      // 6. Independent 6-ft (1.83m) Architectural Human Engineer Scale Figure
      if (showHuman && cameraMode !== 'first_person_eye') {
        drawHumanAvatar3D(
          ctx,
          basis,
          cssW,
          cssH,
          fov,
          avatar.x,
          avatar.z,
          avatar.headingRad,
          carryingDolly,
          clearance.pinchSeverity,
          scene.plinthHeightM,
          stridePhaseRef.current
        );
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    activeSpecialistLayer,
    avatar,
    cameraMode,
    carryingDolly,
    clearance.pinchSeverity,
    fpFovScale,
    freeCam,
    scene,
    selectedRackId,
    showCampusYard,
    showHuman,
    showRoof,
    topologyPlan,
    mdcDeepResult,
    underFloorXray,
  ]);

  // Pointer Orbit / Pan / Walk-Human Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const isPanGesture = pointerTool === 'pan' || e.button === 2 || e.shiftKey;
    pointerRef.current = {
      x: e.clientX,
      y: e.clientY,
      cam: { ...freeCam, target: { ...freeCam.target } },
      heading: avatar.headingRad,
      isPanGesture,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (touchPinchPanRef.current) return;
    const down = pointerRef.current;
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 4) down.moved = true;
    if (!down.moved) return;

    if (cameraMode === 'first_person_eye') {
      setAvatar((a) => ({ ...a, headingRad: down.heading + dx * 0.008 }));
      return;
    }

    if (down.isPanGesture) {
      const b = buildCameraBasis(down.cam);
      const rLen = Math.hypot(b.right.x, b.right.z) || 1;
      const rx = b.right.x / rLen;
      const rz = b.right.z / rLen;
      const fLen = Math.hypot(b.forward.x, b.forward.z) || 1;
      const fx = b.forward.x / fLen;
      const fz = b.forward.z / fLen;
      const speed = Math.max(0.014, down.cam.distance * 0.0024);
      const rightMove = -dx * speed;
      const fwdMove = dy * speed;
      const padM = 16;
      const nx = Math.max(
        scene.worldBounds.minX - padM,
        Math.min(scene.worldBounds.maxX + padM, down.cam.target.x + rx * rightMove + fx * fwdMove)
      );
      const nz = Math.max(
        scene.worldBounds.minZ - padM,
        Math.min(scene.worldBounds.maxZ + padM, down.cam.target.z + rz * rightMove + fz * fwdMove)
      );
      setFreeCam((c) => ({
        ...c,
        target: { ...c.target, x: Number(nx.toFixed(2)), z: Number(nz.toFixed(2)) },
      }));
    } else {
      // Smooth Free 3D Orbit around the current hall/campus target (NEVER trapped on the human!)
      setFreeCam((c) => ({
        ...c,
        yaw: down.cam.yaw - dx * 0.0075,
        pitch: Math.max(0.1, Math.min(1.48, down.cam.pitch + dy * 0.0065)),
      }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerRef.current;
    pointerRef.current = null;
    if (!down || down.moved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // 1. Clicking a rack opens 42U Inside-Rack Explode (unless explicitly in Walk-Human tool!)
    if (pointerTool !== 'walk_human') {
      const hitId = hitTestProjectedBoxes(hitBoxesRef.current, sx, sy);
      if (hitId && scene.racks.some((r) => r.rack.rackId === hitId)) {
        setSelectedRackId(hitId);
        return;
      }
    }

    // 2. If in `Walk Human` tool (or floor tapped), walk the 6ft engineer cleanly to that floor spot!
    if (pointerTool === 'walk_human' || cameraMode === 'first_person_eye') {
      const lb = lastBasisRef.current;
      if (lb) {
        const floorPt = unprojectScreenToFloor(sx, sy, lb.basis, lb.w, lb.h, lb.fov, scene.plinthHeightM);
        if (floorPt) {
          setShowHuman(true);
          setWalkTarget({
            x: Math.max(scene.worldBounds.minX, Math.min(scene.worldBounds.maxX, floorPt.x)),
            z: Math.max(scene.worldBounds.minZ, Math.min(scene.worldBounds.maxZ, floorPt.z)),
          });
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.cancelable) e.preventDefault();
    if (cameraMode === 'free_3d' && e.shiftKey) {
      panCameraByMeters(e.deltaX * 0.03, -e.deltaY * 0.03);
      return;
    }
    adjustZoom(e.deltaY < 0);
  };

  // Two-finger Touch Pinch-to-Zoom + Two-finger Pan on iPad / Pixel Fold!
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      pointerRef.current = null;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchPinchPanRef.current = {
        startDist: Math.max(10, dist),
        startCamDist: freeCam.distance,
        midX: (e.touches[0].clientX + e.touches[1].clientX) * 0.5,
        midY: (e.touches[0].clientY + e.touches[1].clientY) * 0.5,
        startTarget: { ...freeCam.target },
        yaw: freeCam.yaw,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && touchPinchPanRef.current) {
      const ref = touchPinchPanRef.current;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const midX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
      const ratio = ref.startDist / Math.max(10, dist);
      const nextDist = Math.max(3.5, Math.min(96, Number((ref.startCamDist * ratio).toFixed(1))));

      const dx = midX - ref.midX;
      const dy = midY - ref.midY;
      const speed = Math.max(0.012, ref.startCamDist * 0.0022);
      const rx = Math.cos(ref.yaw);
      const rz = -Math.sin(ref.yaw);
      const fx = -Math.sin(ref.yaw);
      const fz = -Math.cos(ref.yaw);
      const nx = Math.max(
        scene.worldBounds.minX,
        Math.min(scene.worldBounds.maxX, ref.startTarget.x - dx * speed * rx + dy * speed * fx)
      );
      const nz = Math.max(
        scene.worldBounds.minZ,
        Math.min(scene.worldBounds.maxZ, ref.startTarget.z - dx * speed * rz + dy * speed * fz)
      );

      setFreeCam((c) => ({
        ...c,
        distance: nextDist,
        target: { ...c.target, x: Number(nx.toFixed(2)), z: Number(nz.toFixed(2)) },
      }));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length < 2) {
      touchPinchPanRef.current = null;
    }
  };

  const activeSpecInfo = WALKTHROUGH_SPECIALIST_BAR.find((s) => s.agentId === activeSpecialistLayer) ?? null;

  const handleExport3dPhysicalCad = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExportingCad(true);
    try {
      await downloadCadBlueprintPng4K({
        sourceCanvas: canvas,
        meta: {
          drawingNumber: 'DWG-04',
          drawingTitle: '3D Physical Data Center Hall & MDC Cutaway Perspective',
          drawingSubtitle: `${scene.enclosureLabel} · 1:1 Scale Physical Model${showHuman ? ' with 6ft (1.83m) Scale Engineer' : ''}`,
          wbsCode: 'WBS-3.1',
          clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
          siteLabel: intakeLedger?.locationCity || 'Site TBD',
          modeLabel: topologyPlan ? topologyPlan.effectiveModeLabel : scene.enclosureLabel,
          scaleLabel: '3D Architectural Perspective (1:1)',
          statusStamp: 'PROVISIONAL',
          keyMetricsLine1: `${scene.racks.length} Physical Cabinets & PACs · ${scene.shells.length} Shell/Container Bays`,
          keyMetricsLine2: `${showCampusYard ? 'Outdoor MEP Yard & Staging Active' : 'Interior Hall Cutaway'} · Plinth +${scene.plinthHeightM}m`,
          annotations: [
            topologyPlan ? `Cluster Mapping: ${topologyPlan.agentNegotiationNotes.siddharth}` : 'Synced 1:1 with 2D Hall Blueprint',
          ],
          legendItems: [
            { label: 'DLC Compute Rack (0.9×1.2×2.5m)', color: '#EA580C', shape: 'box' },
            { label: 'Network Switch Rack (0.8×1.2×2.2m)', color: '#0284C7', shape: 'box' },
            { label: 'Storage Rack (0.8×1.2×2.2m)', color: '#7C3AED', shape: 'box' },
            { label: 'Perimeter PAC / CRAH (2.2×1.0×2.3m)', color: '#0891B2', shape: 'box' },
            { label: 'Outer Framed Shell = MDC Container / Hall', color: '#0F172A', shape: 'frame' },
            { label: '3D Overhead / IP67 Cable Trays', color: '#D8522B', shape: 'line' },
          ],
          branding: dealBranding,
          filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_3d_dc_hall_mdc_view`,
        },
      });
    } finally {
      setExportingCad(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: isFullScreen ? '100%' : 'auto',
        minHeight: 0,
        background: '#FAF8F3',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* COMPACT PINNED TOP BAR */}
      <div
        style={{
          background: '#FFFFFF',
          borderBottom: '1px solid var(--anvaya-border)',
          padding: '7px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          flexShrink: 0,
          zIndex: 25,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            {isFullScreen && onCloseFullScreen && (
              <button type="button" className="shell-btn primary" style={{ padding: '4px 10px', fontSize: 11, fontWeight: 700 }} onClick={onCloseFullScreen}>
                ← Back to Deal
              </button>
            )}
            <strong style={{ fontSize: 13.4 }}>
              🏢 3D Physical DC Hall &amp; MDC Studio (WBS-3.1)
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: '#E0F2FE', color: '#075985', fontWeight: 700 }}>
              {scene.enclosureLabel}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {(['what', 'why', 'how'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={'shell-btn ' + (guideTab === t ? 'primary' : '')}
                style={{ padding: '3px 7px', fontSize: 10.2, textTransform: 'capitalize' }}
                onClick={() => setGuideTab((p) => (p === t ? 'none' : t))}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 8px', fontSize: 10.4 }}
              disabled={exportingCad}
              title="Download 4K (3840×2160) CAD PNG of this 3D Physical Hall / MDC view with Legend & Title Block"
              onClick={() => void handleExport3dPhysicalCad()}
            >
              {exportingCad ? '⏳ 4K…' : '⬇ 4K PNG'}
            </button>
            {onSwitchTo2dLayout && (
              <button type="button" className="shell-btn" style={{ padding: '3px 9px', fontSize: 10.6 }} onClick={onSwitchTo2dLayout}>
                📐 Edit 2D Floor Plan
              </button>
            )}
          </div>
        </div>

        {/* Free 3D Orbit/Pan/Walk Controls + Full Zoom (- / + / Fit) + Focus Presets + Optional 1st-Person */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            {/* Pointer Tool Selector (Decoupled from Human!) */}
            <div style={{ display: 'inline-flex', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 7, padding: 1 }}>
              <button
                type="button"
                className={'shell-btn ' + (cameraMode === 'free_3d' && pointerTool === 'orbit' ? 'primary' : '')}
                style={{ padding: '2px 8px', fontSize: 10.4, border: 'none' }}
                title="Drag to orbit freely around the hall/containers"
                onClick={() => {
                  setCameraMode('free_3d');
                  setPointerTool('orbit');
                }}
              >
                🔄 Orbit
              </button>
              <button
                type="button"
                className={'shell-btn ' + (cameraMode === 'free_3d' && pointerTool === 'pan' ? 'primary' : '')}
                style={{ padding: '2px 8px', fontSize: 10.4, border: 'none' }}
                title="Drag to pan/scroll freely across halls, containers & yard"
                onClick={() => {
                  setCameraMode('free_3d');
                  setPointerTool('pan');
                }}
              >
                🖐 Pan / Scroll
              </button>
              <button
                type="button"
                className={'shell-btn ' + (cameraMode === 'free_3d' && pointerTool === 'walk_human' ? 'accent' : '')}
                style={{ padding: '2px 8px', fontSize: 10.4, border: 'none' }}
                title="Tap any aisle spot to walk the 6ft engineer there (camera stays steady!)"
                onClick={() => {
                  setCameraMode('free_3d');
                  setPointerTool('walk_human');
                  setShowHuman(true);
                }}
              >
                🚶 Walk Human
              </button>
            </div>

            <button
              type="button"
              className={'shell-btn ' + (cameraMode === 'first_person_eye' ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              title="Optional: step into 1.70m human eye-level view"
              onClick={() =>
                setCameraMode((m) => (m === 'first_person_eye' ? 'free_3d' : 'first_person_eye'))
              }
            >
              👁 {cameraMode === 'first_person_eye' ? 'Exit 1st-Person' : '1st-Person Eye'}
            </button>

            <button
              type="button"
              className={'shell-btn ' + (showHuman ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setShowHuman((h) => !h)}
            >
              {showHuman ? '6ft Human ON' : '6ft Human OFF'}
            </button>

            {showHuman && (
              <button
                type="button"
                className={'shell-btn ' + (carryingDolly ? 'accent' : '')}
                style={{ padding: '2px 7px', fontSize: 10.2 }}
                onClick={() => setCarryingDolly((d) => !d)}
              >
                {carryingDolly ? '🛒 Dolly ON' : '🛒 Dolly'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('single_container')}>
              📦 1 Container
            </button>
            <button
              type="button"
              className={'shell-btn ' + (underFloorXray ? 'accent' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              title="Inspect under-false-floor SS316 supply/return headers & leak rope"
              onClick={() => focusZone('under_floor')}
            >
              🔍 Under-Floor
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('yard_electrical')}>
              ⚡ Elec/Diesel Yard
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('yard_cooling')}>
              💧 Water/Cool Yard
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('dlc')}>
              DLC Hall
            </button>
            {scene.separateAcZone && (
              <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('ac')}>
                AC Hall
              </button>
            )}
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('campus_fit')}>
              🌍 Campus
            </button>
            {showHuman && (
              <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => focusZone('human')}>
                🎯 Human
              </button>
            )}
            <button
              type="button"
              className={'shell-btn ' + (!showRoof ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setShowRoof((r) => !r)}
            >
              {showRoof ? 'Roof ON' : '✂ Cutaway'}
            </button>
            <button
              type="button"
              className={'shell-btn ' + (showCampusYard ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setShowCampusYard((y) => !y)}
            >
              {showCampusYard ? 'Yard ON' : 'Yard OFF'}
            </button>

            {/* Full-Range Zoom Controls (3.5m aisle close-up .. 96m campus overview!) */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 6, padding: '0 3px', background: '#FAF8F3' }}>
              <button type="button" className="shell-btn" style={{ padding: '1px 7px', fontSize: 12, fontWeight: 700, border: 'none' }} title="Zoom Out" onClick={() => adjustZoom(false)}>−</button>
              <button type="button" className="shell-btn" style={{ padding: '1px 7px', fontSize: 12, fontWeight: 700, border: 'none' }} title="Zoom In" onClick={() => adjustZoom(true)}>+</button>
              <button type="button" className="shell-btn" style={{ padding: '1px 6px', fontSize: 10, border: 'none' }} title="Fit Halls to Screen" onClick={() => focusZone('hall_fit')}>⊡ Fit</button>
            </div>
          </div>
        </div>

        {guideTab !== 'none' && (
          <div style={{ padding: '6px 9px', borderRadius: 8, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', fontSize: 11.2, lineHeight: 1.45 }}>
            {guideTab === 'what' && (
              <div><strong>WHAT:</strong> Free-camera 3D Physical Facility &amp; Campus studio synced 1:1 from your 2D Hall/MDC plan (BnM halls, right-sized shippable MDC containers, outdoor MEP yard, Admin/Staging block, perimeter PACs, overhead/under-floor cable trays &amp; an independent 6-ft human scale figure).</div>
            )}
            {guideTab === 'why' && (
              <div><strong>WHY:</strong> Inspect container seams, thermal partitions, aisle clearances, overhead trays, and real human-to-rack scale freely from full campus down to a single 42U rack — completely separate from Wave B2&apos;s logical network Clos topology.</div>
            )}
            {guideTab === 'how' && (
              <div><strong>HOW:</strong> Use <strong>🔄 Orbit</strong> to rotate around the hall, <strong>🖐 Pan / Scroll</strong> (or two-finger drag / right-click drag) to slide across the floor, and <strong>− / + / Pinch / Wheel</strong> to zoom from campus down into any aisle. Tap any rack for its <strong>42U Explode</strong>, or use <strong>🚶 Walk Human</strong> / D-Pad to move the 6ft engineer independently.</div>
            )}
          </div>
        )}
      </div>

      {/* TRUE 100% FULL-SCREEN 3D PHYSICAL VIEWPORT */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          minHeight: 0,
          position: 'relative',
          overflow: 'hidden',
          background: '#F5F2EA',
        }}
      >
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            touchAction: 'none',
            cursor: pointerTool === 'pan' ? 'move' : pointerTool === 'walk_human' ? 'crosshair' : 'grab',
          }}
        />

        {/* LIVE 6-FT HUMAN CLEARANCE SENSOR HUD (ONLY WHEN HUMAN IS VISIBLE) */}
        {showHuman && (
          <div
            style={{
              position: 'absolute',
              left: 12,
              top: 12,
              background:
                clearance.pinchSeverity === 'red'
                  ? 'rgba(254, 226, 226, 0.95)'
                  : clearance.pinchSeverity === 'amber'
                    ? 'rgba(255, 251, 235, 0.95)'
                    : 'rgba(255, 255, 255, 0.93)',
              border: `1.5px solid ${
                clearance.pinchSeverity === 'red'
                  ? '#DC2626'
                  : clearance.pinchSeverity === 'amber'
                    ? '#D97706'
                    : '#16A34A'
              }`,
              borderRadius: 9,
              padding: '5px 9px',
              maxWidth: 330,
              boxShadow: '0 3px 10px rgba(0,0,0,0.08)',
              pointerEvents: 'none',
            }}
          >
            <div style={{ fontSize: 10.4, fontWeight: 700, color: '#1C1E21' }}>
              🚶 6ft (1.83m) Scale Engineer · {clearance.statusHeadline}
            </div>
            <div className="mono-tag" style={{ fontSize: 9.4, marginTop: 2, opacity: 0.85 }}>
              L: {clearance.leftClearanceM}m · R: {clearance.rightClearanceM}m · Front: {clearance.frontClearanceM}m · Headroom: +{clearance.overheadClearanceM}m
            </div>
          </div>
        )}


        {!rackElevation && (
          <div style={{ position: 'absolute', right: 12, top: 12, zIndex: 14, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 9px', fontSize: 10.2, background: 'rgba(255,255,255,0.92)' }}
              onClick={() => setShowLegendOverlay((v) => !v)}
            >
              {showLegendOverlay ? '▴ Hide Legend' : '▾ Legend'}
            </button>
            {showLegendOverlay && (
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.94)',
                  border: '1px solid var(--anvaya-border)',
                  borderRadius: 8,
                  padding: '6px 10px',
                  fontSize: 9.8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                  boxShadow: '0 4px 14px rgba(0,0,0,0.1)',
                }}
              >
                <div className="mono-tag" style={{ fontWeight: 700, color: '#1C1E21' }}>3D VISUAL KEY</div>
                <div className="mono-tag" style={{ opacity: 0.86 }}>■ Solid Blocks = Racks, PACs &amp; Yard Plant</div>
                <div className="mono-tag" style={{ opacity: 0.86 }}>▭ Outer Shells = {scene.isMdc ? 'MDC Containers / Bays' : 'Data Halls'}</div>
                {topologyPlan && (
                  <div className="mono-tag" style={{ color: '#0F766E', fontWeight: 700 }}>
                    🧩 {topologyPlan.effectiveModeLabel}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* COMPACT HUMAN WALKING D-PAD (ONLY WHEN HUMAN VISIBLE — NEVER MOVES OR SPINS THE FREE CAMERA!) */}
        {showHuman && (
          <div
            style={{
              position: 'absolute',
              left: 12,
              bottom: 12,
              display: 'grid',
              gridTemplateColumns: '32px 32px 32px',
              gap: 3,
              background: 'rgba(255,255,255,0.92)',
              padding: 5,
              borderRadius: 10,
              border: '1px solid var(--anvaya-border)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.09)',
              zIndex: 15,
            }}
          >
            <button type="button" className="shell-btn" style={{ padding: 0, height: 28, fontSize: 11 }} title="Turn Engineer Left" onClick={() => stepAvatar(0, 0, -0.35)}>↺</button>
            <button type="button" className="shell-btn primary" style={{ padding: 0, height: 28, fontSize: 12 }} title="Walk Engineer Forward (W)" onClick={() => stepAvatar(0.8, 0, 0)}>↑</button>
            <button type="button" className="shell-btn" style={{ padding: 0, height: 28, fontSize: 11 }} title="Turn Engineer Right" onClick={() => stepAvatar(0, 0, 0.35)}>↻</button>
            <button type="button" className="shell-btn" style={{ padding: 0, height: 28, fontSize: 12 }} title="Sidestep Left" onClick={() => stepAvatar(0, -0.6, 0)}>←</button>
            <button type="button" className="shell-btn" style={{ padding: 0, height: 28, fontSize: 12 }} title="Walk Backward (S)" onClick={() => stepAvatar(-0.8, 0, 0)}>↓</button>
            <button type="button" className="shell-btn" style={{ padding: 0, height: 28, fontSize: 12 }} title="Sidestep Right" onClick={() => stepAvatar(0, 0.6, 0)}>→</button>
          </div>
        )}

        {/* CLICKABLE 42U INSIDE-RACK EXPLODE SLIDE-OVER DRAWER */}
        {rackElevation && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              bottom: 12,
              width: 'min(360px, calc(100vw - 24px))',
              background: 'rgba(255, 255, 255, 0.98)',
              border: '1px solid var(--anvaya-accent)',
              borderRadius: 12,
              boxShadow: '0 8px 28px rgba(0,0,0,0.16)',
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              padding: 12,
              gap: 9,
              zIndex: 20,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>
                  🗄 42U Inside-Rack Explode · {rackElevation.label}
                </strong>
                <div className="mono-tag" style={{ fontSize: 9.8, opacity: 0.78 }}>
                  {rackElevation.dimensionsLabel} · {rackElevation.totalKw} kW · {rackElevation.totalKg.toLocaleString()} kg
                </div>
              </div>
              <button type="button" className="shell-btn" style={{ padding: '2px 8px', fontSize: 10.4 }} onClick={() => setSelectedRackId(null)}>
                ✕
              </button>
            </div>

            <div style={{ fontSize: 11, padding: '5px 8px', borderRadius: 7, background: '#FAF8F3', border: '1px solid var(--anvaya-border)' }}>
              <strong>Zone:</strong> {rackElevation.zoneLabel} · {rackElevation.coolingNote}
              {topologyPlan?.rackIdToUnitMap[rackElevation.label] && (
                <div className="mono-tag" style={{ marginTop: 3, fontWeight: 700, color: topologyPlan.rackIdToUnitMap[rackElevation.label].accentColor }}>
                  Cluster Unit: {topologyPlan.rackIdToUnitMap[rackElevation.label].shortLabel} ({topologyPlan.effectiveModeLabel})
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {rackElevation.slots.map((sl, idx) => (
                <div
                  key={idx}
                  style={{
                    background: '#F8FAFC',
                    borderRadius: 6,
                    padding: '6px 8px',
                    border: '1px solid #E2E8F0',
                    borderLeftWidth: 5,
                    borderLeftColor: sl.color,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <span className="mono-tag" style={{ fontSize: 9.8, fontWeight: 700, color: sl.color }}>
                      {sl.uRange} ({sl.uCount}U)
                    </span>
                    <span className="mono-tag" style={{ fontSize: 9.8, fontWeight: 700 }}>
                      {sl.powerKw} kW
                    </span>
                  </div>
                  <div style={{ fontSize: 11.4, fontWeight: 700, marginTop: 1 }}>{sl.subsystem}</div>
                  <div style={{ fontSize: 10.4, opacity: 0.78 }}>{sl.detail}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* DOCKED BOTTOM SPECIALIST BAR */}
      <div
        style={{
          flexShrink: 0,
          background: '#FFFFFF',
          borderTop: '1px solid var(--anvaya-border)',
          padding: '6px 12px',
          paddingBottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          zIndex: 25,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <span className="mono-tag" style={{ fontSize: 9.8, fontWeight: 700, opacity: 0.72, marginRight: 2 }}>
            SUMMON TO FLOOR:
          </span>
          {WALKTHROUGH_SPECIALIST_BAR.map((sp) => (
            <button
              key={sp.agentId}
              type="button"
              className={'shell-btn ' + (activeSpecialistLayer === sp.agentId ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10.2 }}
              title={`${sp.shortName} (${sp.wbs}): ${sp.layerDescription}`}
              onClick={() =>
                setActiveSpecialistLayer((cur) => (cur === sp.agentId ? 'none' : sp.agentId))
              }
            >
              {sp.shortName} · {sp.layerLabel.split(' ')[0]}
            </button>
          ))}
        </div>

        {activeSpecInfo && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 10.4, opacity: 0.84 }}>
              <strong>{activeSpecInfo.shortName}:</strong> {activeSpecInfo.layerDescription}
            </span>
            {onSummonSpecialistVoice && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '3px 9px', fontSize: 10.4 }}
                onClick={() => onSummonSpecialistVoice(activeSpecInfo.agentId)}
              >
                🎙 Speak with {activeSpecInfo.shortName}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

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
  isFullScreen?: boolean;
  onCloseFullScreen?: () => void;
  onSwitchTo2dLayout?: () => void;
  onSummonSpecialistVoice?: (agentId: SpecialistAgentId) => void;
}

type CameraMode3D = 'campus_orbit' | 'third_person_human' | 'first_person_eye';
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

  const [cameraMode, setCameraMode] = useState<CameraMode3D>('third_person_human');
  const [showRoof, setShowRoof] = useState<boolean>(false);
  const [showCampusYard, setShowCampusYard] = useState<boolean>(true);
  const [carryingDolly, setCarryingDolly] = useState<boolean>(false);
  const [activeSpecialistLayer, setActiveSpecialistLayer] = useState<WalkthroughSpecialistLayerId>('role_7_mdc');
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [guideTab, setGuideTab] = useState<GuideTab>('none');

  // Movable 6-ft (1.83m) Human Engineer Avatar State + Zoomable 3rd-Person Follow Camera!
  const [avatar, setAvatar] = useState<{ x: number; z: number; headingRad: number }>(
    () => scene.defaultAvatarSpawn
  );
  const [walkTarget, setWalkTarget] = useState<{ x: number; z: number } | null>(null);
  const [followDistM, setFollowDistM] = useState<number>(8.8);
  const [followHeightM, setFollowHeightM] = useState<number>(4.4);
  const [fpFovScale, setFpFovScale] = useState<number>(1.02);
  const stridePhaseRef = useRef<number>(0);
  const pinchRef = useRef<{ startDist: number; startVal: number } | null>(null);

  // Campus orbit camera state (centered cleanly on facility bounds)
  const defaultOrbitCam = useMemo<OrbitCamera3D>(() => {
    const cx = (scene.worldBounds.minX + scene.worldBounds.maxX) * 0.5;
    const cz = (scene.worldBounds.minZ + scene.worldBounds.maxZ) * 0.5;
    const span = Math.max(20, Math.hypot(scene.worldBounds.maxX - scene.worldBounds.minX, scene.worldBounds.maxZ - scene.worldBounds.minZ));
    return {
      yaw: 0.65,
      pitch: 0.52,
      distance: Math.min(72, Math.max(28, Number((span * 0.95).toFixed(1)))),
      target: { x: cx, y: 1.5, z: cz },
      fovScale: 1.08,
    };
  }, [scene.worldBounds]);

  const [orbitCam, setOrbitCam] = useState<OrbitCamera3D>(defaultOrbitCam);

  // Reset avatar spawn if enclosure mode changes
  useEffect(() => {
    setAvatar(scene.defaultAvatarSpawn);
    setWalkTarget(null);
    setOrbitCam(defaultOrbitCam);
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
  const pointerRef = useRef<{ x: number; y: number; yaw: number; pitch: number; heading: number; moved: boolean } | null>(null);
  const keysHeldRef = useRef<Set<string>>(new Set());

  const stepAvatar = useCallback((forwardDeltaM: number, strafeDeltaM: number, turnDeltaRad: number) => {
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
      if (Math.abs(forwardDeltaM) > 0.01 || Math.abs(strafeDeltaM) > 0.01) stridePhaseRef.current += 0.55;
      return { x: Number(nx.toFixed(2)), z: Number(nz.toFixed(2)), headingRad: nextHeading };
    });
  }, [scene.worldBounds]);

  // WASD / Arrow keyboard walking + Escape to close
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

  // Smooth continuous avatar locomotion tick (keyboard + Click-to-Walk waypoint interpolation!)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const held = keysHeldRef.current;
      if (held.size > 0) {
        const fwd = (held.has('w') || held.has('arrowup') ? 0.24 : 0) - (held.has('s') || held.has('arrowdown') ? 0.24 : 0);
        const turn = (held.has('d') || held.has('arrowright') ? 0.08 : 0) - (held.has('a') || held.has('arrowleft') ? 0.08 : 0);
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

  const adjustActiveZoom = useCallback(
    (zoomIn: boolean) => {
      if (cameraMode === 'campus_orbit') {
        setOrbitCam((c) => ({
          ...c,
          distance: Math.max(10, Math.min(95, Number((c.distance + (zoomIn ? -4.5 : 4.5)).toFixed(1)))),
        }));
      } else if (cameraMode === 'third_person_human') {
        setFollowDistM((d) => Math.max(3.6, Math.min(26, Number((d + (zoomIn ? -1.4 : 1.4)).toFixed(1)))));
        setFollowHeightM((h) => Math.max(2.3, Math.min(13, Number((h + (zoomIn ? -0.55 : 0.55)).toFixed(1)))));
      } else {
        setFpFovScale((f) => Math.max(0.7, Math.min(1.65, Number((f + (zoomIn ? 0.12 : -0.12)).toFixed(2)))));
      }
    },
    [cameraMode]
  );

  const resetCameraFit = useCallback(() => {
    if (cameraMode === 'campus_orbit') {
      setOrbitCam(defaultOrbitCam);
    } else if (cameraMode === 'third_person_human') {
      setFollowDistM(8.8);
      setFollowHeightM(4.4);
    } else {
      setFpFovScale(1.02);
    }
  }, [cameraMode, defaultOrbitCam]);

  // Main 60 FPS Physical 3D Walkthrough Render Loop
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
      const cssH = Math.max(320, container.clientHeight);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Subtle architectural sky-to-ground backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, cssH);
      bg.addColorStop(0, '#EEF2F6');
      bg.addColorStop(0.5, '#F6F4EC');
      bg.addColorStop(1, '#E7E3D7');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      // Build active camera basis (Campus Orbit vs 3rd-Person Follow 6-ft Human vs 1st-Person Eye-Level 1.70m!)
      let basis: CameraBasis;
      const fov = cameraMode === 'first_person_eye' ? fpFovScale : 1.04;
      if (cameraMode === 'first_person_eye') {
        basis = buildFirstPersonBasis(
          { x: avatar.x, y: scene.plinthHeightM + 1.7, z: avatar.z },
          avatar.headingRad,
          -0.05
        );
      } else if (cameraMode === 'third_person_human') {
        const backX = avatar.x - Math.cos(avatar.headingRad) * followDistM;
        const backZ = avatar.z - Math.sin(avatar.headingRad) * followDistM;
        const eye: { x: number; y: number; z: number } = {
          x: backX,
          y: scene.plinthHeightM + followHeightM,
          z: backZ,
        };
        const target = {
          x: avatar.x + Math.cos(avatar.headingRad) * 1.4,
          y: scene.plinthHeightM + 1.25,
          z: avatar.z + Math.sin(avatar.headingRad) * 1.4,
        };
        const dx = target.x - eye.x;
        const dy = target.y - eye.y;
        const dz = target.z - eye.z;
        const horiz = Math.hypot(dx, dz) || 1;
        basis = buildFirstPersonBasis(eye, Math.atan2(dz, dx), Math.atan2(dy, horiz));
      } else {
        basis = buildCameraBasis(orbitCam);
      }

      lastBasisRef.current = { basis, w: cssW, h: cssH, fov };

      // 1. Campus Perimeter Fire/Truck Road & Ground Pad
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
          0.52,
          false
        );

        // Draw Outdoor MEP Utility Yard + Admin/Staging Pads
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
            cameraMode === 'campus_orbit' ? pad.label : undefined
          );
        });
      }

      // 2. Concrete Seismic Plinths & Interior Floor Slabs for every Hall / Right-Sized MDC Container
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
          0.92,
          sh.dashed
        );
      });

      // 3. Draw 3D Segregated Overhead / Under-Floor Cable Trays & Outdoor IP67 Armoured Fiber Bridges
      const highlightTrays = activeSpecialistLayer === 'role_6b_network' || activeSpecialistLayer === 'role_5_runtime_storage';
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
          tr.plane === 'IP67_BRIDGE' ? 3.8 : highlightTrays ? 3.2 : 1.6,
          Boolean(tr.dashed),
          highlightTrays || tr.plane === 'IP67_BRIDGE' ? 0.95 : 0.45
        );
      });

      // 4. Assemble All 3D Solid Meshes (IT Racks, Perimeter PACs, Structural Pillars, Campus MEP/Admin Equipment)
      const allBoxes: Box3DSpec[] = [];

      // Outdoor MEP Yard & Admin/Staging 3D Equipment (visible in Campus Orbit or when looking outside)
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
      }

      // Structural Pillars / Obstructions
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

      // Every Physical IT Rack & Perimeter PAC Unit (with Specialist Domain X-Ray Highlighting!)
      scene.racks.forEach((item) => {
        const st = RACK_3D_STYLE[item.rack.rackType] ?? RACK_3D_STYLE.compute_dlc;
        const isSpecFocus =
          (activeSpecialistLayer === 'role_6a_compute' && item.rack.rackType === 'compute_dlc') ||
          (activeSpecialistLayer === 'role_6b_network' && item.rack.rackType === 'network_switch') ||
          (activeSpecialistLayer === 'role_5_runtime_storage' && item.rack.rackType === 'storage_ac') ||
          (activeSpecialistLayer === 'role_7_mdc' && (item.rack.rackType === 'pac_crah' || item.rack.rackType === 'cdu_cooling')) ||
          (activeSpecialistLayer === 'role_3_sovereignty' && item.rack.rackType === 'mmr_border');

        allBoxes.push({
          id: item.rack.rackId,
          center: {
            x: item.worldX,
            y: item.baseY + item.heightM * 0.5,
            z: item.worldZ,
          },
          size: { x: item.widthM, y: item.heightM, z: item.depthM },
          baseColor: st.fill,
          edgeColor: st.edge,
          ledColor: st.led,
          selected: item.rack.rackId === selectedRackId,
          highlighted: isSpecFocus,
          label:
            item.rack.rackId === selectedRackId || isSpecFocus || item.rack.rackType !== 'compute_dlc'
              ? item.rack.label
              : item.rack.slotIndexInRow % 3 === 0
                ? item.rack.label
                : undefined,
          labelPriority: item.rack.rackId === selectedRackId ? 100 : isSpecFocus ? 35 : 5,
        });
      });

      // Insulated Thermal Partition Wall in Mated Multi-Module Hall!
      if (scene.thermalPartitionLine) {
        const tp = scene.thermalPartitionLine;
        const len = Math.max(1, Math.abs(tp.b.x - tp.a.x));
        allBoxes.push({
          id: 'mated-thermal-partition',
          center: { x: (tp.a.x + tp.b.x) * 0.5, y: tp.a.y + tp.heightM * 0.5, z: tp.a.z },
          size: { x: len, y: tp.heightM, z: 0.16 },
          baseColor: '#1E293B',
          edgeColor: '#0F172A',
          opacity: 0.55,
          label: 'Thermal Partition Wall',
          labelPriority: 45,
        });
      }

      hitBoxesRef.current = drawBoxes3D(ctx, basis, cssW, cssH, fov, allBoxes);

      // 5. Render Cutaway Hall / Right-Sized MDC Container Shells (Translucent walls + optional roof!)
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
          sh.dashed
        );
      });

      // 6. Render Movable 6-ft (1.83m) Human Engineer Avatar (visible in Campus Orbit & 3rd-Person Follow!)
      if (cameraMode !== 'first_person_eye') {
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
    followDistM,
    followHeightM,
    fpFovScale,
    orbitCam,
    scene,
    selectedRackId,
    showCampusYard,
    showRoof,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: orbitCam.yaw,
      pitch: orbitCam.pitch,
      heading: avatar.headingRad,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerRef.current;
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 4) down.moved = true;
    if (!down.moved) return;

    if (cameraMode === 'campus_orbit') {
      setOrbitCam((c) => ({
        ...c,
        yaw: down.yaw - dx * 0.007,
        pitch: Math.max(0.12, Math.min(1.45, down.pitch + dy * 0.006)),
      }));
    } else {
      setAvatar((a) => ({ ...a, headingRad: down.heading + dx * 0.008 }));
      if (cameraMode === 'third_person_human') {
        setFollowHeightM((h) => Math.max(2.3, Math.min(13, Number((h + dy * 0.015).toFixed(2)))));
      }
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

    // 1. Check if user clicked a physical IT/PAC rack -> open 42U Inside-Rack Explode!
    const hitId = hitTestProjectedBoxes(hitBoxesRef.current, sx, sy);
    if (hitId && scene.racks.some((r) => r.rack.rackId === hitId)) {
      setSelectedRackId(hitId);
      return;
    }

    // 2. Otherwise Click-to-Walk the 6-ft Human Engineer directly to that floor spot!
    const lb = lastBasisRef.current;
    if (lb) {
      const floorPt = unprojectScreenToFloor(sx, sy, lb.basis, lb.w, lb.h, lb.fov, scene.plinthHeightM);
      if (floorPt) {
        const cx = Math.max(scene.worldBounds.minX, Math.min(scene.worldBounds.maxX, floorPt.x));
        const cz = Math.max(scene.worldBounds.minZ, Math.min(scene.worldBounds.maxZ, floorPt.z));
        setWalkTarget({ x: cx, z: cz });
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    adjustActiveZoom(e.deltaY < 0);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const curVal =
        cameraMode === 'campus_orbit'
          ? orbitCam.distance
          : cameraMode === 'third_person_human'
            ? followDistM
            : fpFovScale;
      pinchRef.current = { startDist: Math.max(10, dist), startVal: curVal };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = pinchRef.current.startDist / Math.max(10, dist);
      if (cameraMode === 'campus_orbit') {
        setOrbitCam((c) => ({
          ...c,
          distance: Math.max(10, Math.min(95, Number((pinchRef.current!.startVal * ratio).toFixed(1)))),
        }));
      } else if (cameraMode === 'third_person_human') {
        setFollowDistM(Math.max(3.6, Math.min(26, Number((pinchRef.current.startVal * ratio).toFixed(1)))));
      } else {
        setFpFovScale(Math.max(0.7, Math.min(1.65, Number((pinchRef.current.startVal / ratio).toFixed(2)))));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  const activeSpecInfo = WALKTHROUGH_SPECIALIST_BAR.find((s) => s.agentId === activeSpecialistLayer) ?? null;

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
      {/* PINNED STICKY TOP TOOLBAR */}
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
              🏢 3D Physical DC Hall &amp; MDC Walkthrough (WBS-3.1)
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
            {onSwitchTo2dLayout && (
              <button type="button" className="shell-btn" style={{ padding: '3px 9px', fontSize: 10.6 }} onClick={onSwitchTo2dLayout}>
                📐 Edit 2D Floor Plan
              </button>
            )}
          </div>
        </div>

        {/* Camera Mode, Zone Teleport (DLC vs AC), Cutaway Roof & 6-ft Engineer Rack-Dolly Toggle */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={'shell-btn ' + (cameraMode === 'third_person_human' ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              onClick={() => setCameraMode('third_person_human')}
            >
              🚶 3rd-Person (6ft Human)
            </button>
            <button
              type="button"
              className={'shell-btn ' + (cameraMode === 'first_person_eye' ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              onClick={() => setCameraMode('first_person_eye')}
            >
              👁 1st-Person (1.7m Eye)
            </button>
            <button
              type="button"
              className={'shell-btn ' + (cameraMode === 'campus_orbit' ? 'primary' : '')}
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              onClick={() => setCameraMode('campus_orbit')}
            >
              🌍 Campus &amp; Cutaway Orbit
            </button>

            <button
              type="button"
              className={'shell-btn ' + (carryingDolly ? 'accent' : '')}
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              title="Attach a 0.9m × 1.2m Server-Lift / Rack-Dolly Cart in front of the 6ft engineer to verify turn & pillar clearances"
              onClick={() => setCarryingDolly((d) => !d)}
            >
              {carryingDolly ? '🛒 Rack-Dolly ON (0.9×1.2m)' : '🛒 Attach Rack-Dolly'}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '2px 8px', fontSize: 10.2 }}
              onClick={() => {
                setAvatar(scene.defaultAvatarSpawn);
                setWalkTarget(null);
              }}
            >
              → DLC Hall/Mod
            </button>
            {scene.separateAcZone && (
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '2px 8px', fontSize: 10.2 }}
                onClick={() => {
                  setAvatar(scene.acHallSpawn);
                  setWalkTarget(null);
                }}
              >
                → AC Hall/Mod
              </button>
            )}
            <button
              type="button"
              className={'shell-btn ' + (!showRoof ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setShowRoof((r) => !r)}
            >
              {showRoof ? 'Roof ON' : '✂ Cutaway Roof'}
            </button>
            <button
              type="button"
              className={'shell-btn ' + (showCampusYard ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setShowCampusYard((y) => !y)}
            >
              {showCampusYard ? 'Yard ON' : 'Yard OFF'}
            </button>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 6, padding: '0 3px', background: '#FAF8F3' }}>
              <button type="button" className="shell-btn" style={{ padding: '1px 7px', fontSize: 12, fontWeight: 700, border: 'none' }} title="Zoom Out" onClick={() => adjustActiveZoom(false)}>−</button>
              <button type="button" className="shell-btn" style={{ padding: '1px 7px', fontSize: 12, fontWeight: 700, border: 'none' }} title="Zoom In" onClick={() => adjustActiveZoom(true)}>+</button>
              <button type="button" className="shell-btn" style={{ padding: '1px 6px', fontSize: 10, border: 'none' }} title="Reset / Fit View" onClick={resetCameraFit}>⊡ Fit</button>
            </div>
          </div>
        </div>

        {guideTab !== 'none' && (
          <div style={{ padding: '6px 9px', borderRadius: 8, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', fontSize: 11.2, lineHeight: 1.45 }}>
            {guideTab === 'what' && (
              <div><strong>WHAT:</strong> True-to-scale 3D Physical Facility &amp; Campus Walkthrough synced 1:1 from your 2D Hall/MDC layout — showing right-sized shippable containers or BnM halls, outdoor MEP utility yard, Admin/Staging block, perimeter PACs, overhead/under-floor cable trays, and a movable <strong>6-ft (1.83 m) Engineer Avatar</strong>.</div>
            )}
            {guideTab === 'why' && (
              <div><strong>WHY:</strong> Lets you physically judge real human height &amp; shoulder proportion against 2.5 m DLC racks, 1.0 m aisles, pillars, and overhead trays, test whether a 0.9×1.2 m Rack-Dolly clears corners, inspect 42U rack internals, and walk any specialist onto the floor.</div>
            )}
            {guideTab === 'how' && (
              <div><strong>HOW:</strong> Move the 6-ft engineer with <strong>WASD / Arrow keys</strong>, the bottom-left <strong>Touch D-Pad</strong>, or <strong>Tap anywhere on the floor to Walk</strong>. Drag to look/orbit, click any rack for its <strong>42U Inside-Rack Explode</strong>, and use the bottom bar to summon any specialist onto the 3D floor.</div>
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
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: 'grab' }}
        />

        {/* LIVE 6-FT HUMAN CLEARANCE & PINCH-POINT SENSOR HUD (TOP-LEFT) */}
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
                  : 'rgba(255, 255, 255, 0.94)',
            border: `1.5px solid ${
              clearance.pinchSeverity === 'red'
                ? '#DC2626'
                : clearance.pinchSeverity === 'amber'
                  ? '#D97706'
                  : '#16A34A'
            }`,
            borderRadius: 9,
            padding: '6px 10px',
            maxWidth: 340,
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            pointerEvents: 'none',
          }}
        >
          <div style={{ fontSize: 10.6, fontWeight: 700, color: '#1C1E21' }}>
            🚶 6ft (1.83m) Engineer · {clearance.statusHeadline}
          </div>
          <div className="mono-tag" style={{ fontSize: 9.6, marginTop: 2, opacity: 0.85 }}>
            L: {clearance.leftClearanceM}m · R: {clearance.rightClearanceM}m · Front: {clearance.frontClearanceM}m · Headroom: +{clearance.overheadClearanceM}m
          </div>
        </div>

        {/* TOUCH-FRIENDLY WALKING D-PAD FOR IPAD / PIXEL FOLD (BOTTOM-LEFT) */}
        <div
          style={{
            position: 'absolute',
            left: 12,
            bottom: 12,
            display: 'grid',
            gridTemplateColumns: '34px 34px 34px',
            gap: 3,
            background: 'rgba(255,255,255,0.9)',
            padding: 5,
            borderRadius: 10,
            border: '1px solid var(--anvaya-border)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.09)',
            zIndex: 15,
          }}
        >
          <button type="button" className="shell-btn" style={{ padding: 0, height: 30, fontSize: 11 }} title="Turn Left" onClick={() => stepAvatar(0, 0, -0.35)}>↺</button>
          <button type="button" className="shell-btn primary" style={{ padding: 0, height: 30, fontSize: 12 }} title="Walk Forward (W)" onClick={() => stepAvatar(0.8, 0, 0)}>↑</button>
          <button type="button" className="shell-btn" style={{ padding: 0, height: 30, fontSize: 11 }} title="Turn Right" onClick={() => stepAvatar(0, 0, 0.35)}>↻</button>
          <button type="button" className="shell-btn" style={{ padding: 0, height: 30, fontSize: 12 }} title="Sidestep Left" onClick={() => stepAvatar(0, -0.6, 0)}>←</button>
          <button type="button" className="shell-btn" style={{ padding: 0, height: 30, fontSize: 12 }} title="Walk Backward (S)" onClick={() => stepAvatar(-0.8, 0, 0)}>↓</button>
          <button type="button" className="shell-btn" style={{ padding: 0, height: 30, fontSize: 12 }} title="Sidestep Right" onClick={() => stepAvatar(0, 0.6, 0)}>→</button>
        </div>

        {/* CLICKABLE 42U INSIDE-RACK EXPLODE SLIDE-OVER DRAWER (RIGHT EDGE) */}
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
            </div>

            {/* Visual 42U Vertical Rack Elevation Stack */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {rackElevation.slots.map((sl, idx) => (
                <div
                  key={idx}
                  style={{
                    borderLeft: `5px solid ${sl.color}`,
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
      {/* DOCKED BOTTOM SPECIALIST BAR — NEVER CUT OFF ON IPAD / MOBILE! */}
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

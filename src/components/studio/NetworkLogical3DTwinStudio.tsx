import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCameraBasis,
  drawBoxes3D,
  drawCurvedLink3D,
  drawTierPlatform3D,
  hitTestProjectedBoxes,
  type Box3DSpec,
  type Link3DSpec,
  type OrbitCamera3D,
  type ProjectedHitBox,
} from '../../platform/viz3d/anchor3dEngine';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import type { ComputeStorageDesignInput } from '../../workflow/computeStorageEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  type BreakoutPolicyMode,
  type CablePlaneTag,
  type FabricOversubscriptionRatio,
  type InterconnectMediaType,
  type NetworkFabricDesignInput,
} from '../../workflow/networkFabricEngine';
import {
  buildNetworkLogicalTwinGraph,
  MEDIUM_XRAY_COLOR,
  PLANE_TWIN_STYLE,
  simulateLogicalFailure,
  traceLogicalPath,
} from '../../workflow/networkLogicalTwinModel';
import type { PhysicalFacilityModel } from '../../workflow/physicalFacilityModel';
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface NetworkLogical3DTwinStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
  isFullScreen?: boolean;
  onCloseFullScreen?: () => void;
  onUpdateNetworkDesign: (patch: Partial<NetworkFabricDesignInput>) => void;
  onHandoffToNetworkSpecialist?: () => void;
}

type PlaneFilter = 'ALL' | CablePlaneTag;
type ColorMode = 'plane_isolation' | 'medium_xray';
type GuideTab = 'none' | 'what' | 'why' | 'how';

const DEFAULT_CAMERA: OrbitCamera3D = {
  yaw: 0.62,
  pitch: 0.42,
  distance: 23.5,
  target: { x: 0, y: 3.3, z: 0.8 },
  fovScale: 1.15,
};

export const NetworkLogical3DTwinStudio: React.FC<NetworkLogical3DTwinStudioProps> = ({
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  playbook,
  isFullScreen = true,
  onCloseFullScreen,
  onUpdateNetworkDesign,
  onHandoffToNetworkSpecialist,
}) => {
  const safeInput = useMemo(
    () => networkDesign ?? createDefaultNetworkFabricInput(strategyPhysics),
    [networkDesign, strategyPhysics]
  );

  const netRes = useMemo(
    () =>
      evaluateNetworkFabricDesign(
        strategyPhysics,
        computeDesign,
        safeInput,
        intakeLedger,
        physicalFacility,
        playbook
      ),
    [strategyPhysics, computeDesign, safeInput, intakeLedger, physicalFacility, playbook]
  );

  const graph = useMemo(
    () =>
      buildNetworkLogicalTwinGraph({
        net: netRes,
        netInput: safeInput,
        facility: physicalFacility,
      }),
    [netRes, safeInput, physicalFacility]
  );

  const [planeFilter, setPlaneFilter] = useState<PlaneFilter>('ALL');
  const [colorMode, setColorMode] = useState<ColorMode>('plane_isolation');
  const [guideTab, setGuideTab] = useState<GuideTab>('none');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('ew-pod-1');
  const [failureSimActive, setFailureSimActive] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [camera, setCamera] = useState<OrbitCamera3D>(DEFAULT_CAMERA);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hitBoxesRef = useRef<ProjectedHitBox[]>([]);
  const animPhaseRef = useRef<number>(0);

  // Pointer orbit / tap distinction
  const pointerDownRef = useRef<{
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{ startDist: number; startCamDist: number } | null>(null);

  // Keep selectedNodeId valid when graph rebuilds
  useEffect(() => {
    if (!graph.nodes.some((n) => n.nodeId === selectedNodeId)) {
      setSelectedNodeId(graph.nodes[0]?.nodeId || 'ew-pod-1');
    }
  }, [graph.nodes, selectedNodeId]);

  // Escape key exits full screen cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen && onCloseFullScreen) {
        onCloseFullScreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullScreen, onCloseFullScreen]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.nodeId === selectedNodeId) ?? graph.nodes[0] ?? null,
    [graph.nodes, selectedNodeId]
  );

  const tracedPath = useMemo(
    () => (selectedNode && !failureSimActive ? traceLogicalPath(graph, selectedNode.nodeId) : null),
    [graph, selectedNode, failureSimActive]
  );

  const failureResult = useMemo(
    () => (selectedNode && failureSimActive ? simulateLogicalFailure(graph, selectedNode.nodeId) : null),
    [graph, selectedNode, failureSimActive]
  );

  const applyCameraPreset = useCallback((preset: 'iso' | 'front_clos' | 'top_matrix') => {
    setAutoOrbit(false);
    if (preset === 'iso') {
      setCamera({ ...DEFAULT_CAMERA, target: { x: 0, y: graph.ewTierCount === 3 ? 4.1 : 3.2, z: 0.8 } });
    } else if (preset === 'front_clos') {
      setCamera({
        yaw: 0.0,
        pitch: 0.14,
        distance: 22.5,
        target: { x: 0, y: graph.ewTierCount === 3 ? 4.3 : 3.2, z: 0 },
        fovScale: 1.15,
      });
    } else {
      setCamera({
        yaw: 0.0,
        pitch: 1.38,
        distance: 25.0,
        target: { x: 0, y: 1.0, z: 1.0 },
        fovScale: 1.12,
      });
    }
  }, [graph.ewTierCount]);

  const adjustZoom = useCallback((deltaDist: number) => {
    setCamera((c) => ({
      ...c,
      distance: Math.max(10, Math.min(44, Number((c.distance + deltaDist).toFixed(1)))),
    }));
  }, []);

  // Main 3D animation & render loop (60 FPS retina `<canvas>`)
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

      animPhaseRef.current = (animPhaseRef.current + 0.008) % 1000;
      const activeCam: OrbitCamera3D = autoOrbit
        ? { ...camera, yaw: camera.yaw + animPhaseRef.current * 0.45 }
        : camera;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Clean warm architectural studio backdrop (matches Anchor Shweta/Ivory aesthetic)
      const grad = ctx.createLinearGradient(0, 0, 0, cssH);
      grad.addColorStop(0, '#F7F4EC');
      grad.addColorStop(1, '#EFECE3');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cssW, cssH);

      const basis = buildCameraBasis(activeCam);
      const fov = activeCam.fovScale;

      // 1. Draw 3D Tier Elevation Platforms (Ground Endpoints -> L1 Leaf -> L2 Spine [-> L3 Super-Spine])
      drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 0.0, 8.2, 8.8, '#64748B', 'TIER 0 · COMPUTE GPU RAILS, STORAGE & OOB ENDPOINTS');
      drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 2.75, 7.6, 8.4, '#D8522B', `TIER 1 · L1 LEAF / ACCESS (${netRes.totalLeafSwitches} SWITCHES · ${graph.ewBreakoutFactor}x BREAKOUT)`);
      drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 5.55, 6.4, 8.2, '#0284C7', `TIER 2 · L2 SPINE & BORDER MMR (${netRes.totalSpineSwitches} SWITCHES)`);
      if (graph.ewTierCount === 3) {
        drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 8.15, 4.6, 2.6, '#7C2D12', `TIER 3 · AUTO-ESCALATED L3 SUPER-SPINE (${netRes.totalSuperSpineSwitches} SWITCHES · NET-07)`);
      }

      const nodeMap = new Map(graph.nodes.map((n) => [n.nodeId, n]));
      const visibleNodes = graph.nodes.filter((n) => planeFilter === 'ALL' || n.plane === planeFilter);
      const visibleNodeSet = new Set(visibleNodes.map((n) => n.nodeId));
      const visibleLinks = graph.links.filter(
        (l) => visibleNodeSet.has(l.fromNodeId) && visibleNodeSet.has(l.toNodeId)
      );

      const tracedLinkSet = new Set(tracedPath?.linkIdsInPath || []);
      const tracedNodeSet = new Set(tracedPath?.nodeIdsInPath || []);
      const offlineLinkSet = new Set(failureResult?.offlineLinkIds || []);
      const backupLinkSet = new Set(failureResult?.survivingBackupLinkIds || []);

      // 2. Draw 3D Curved Interconnect Links (Breakout Y-Splits, A/B Dual-Port Parallel Tracks, X-Ray Colors!)
      visibleLinks.forEach((lnk) => {
        const a = nodeMap.get(lnk.fromNodeId);
        const b = nodeMap.get(lnk.toNodeId);
        if (!a || !b) return;

        const isOffline = offlineLinkSet.has(lnk.linkId);
        const isBackup = failureSimActive && backupLinkSet.has(lnk.linkId);
        const isTraced = !failureSimActive && tracedLinkSet.has(lnk.linkId);
        const dimmed =
          (!failureSimActive && tracedLinkSet.size > 0 && !isTraced) ||
          (failureSimActive && !isOffline && !isBackup);

        const baseColor =
          colorMode === 'medium_xray'
            ? MEDIUM_XRAY_COLOR[lnk.medium].color
            : PLANE_TWIN_STYLE[lnk.plane].color;

        const strokeColor = isOffline
          ? '#DC2626'
          : isBackup
            ? '#16A34A'
            : isTraced
              ? '#F59E0B'
              : baseColor;

        const strokeWidth = isTraced ? 3.2 : isOffline ? 2.4 : isBackup ? 2.2 : 1.5;
        const opacity = dimmed ? 0.16 : isOffline ? 0.92 : 0.88;

        // Render A/B dual-porting as parallel dual-rail arcs, or Breakout Y-split as twin fanned cables!
        const subOffsets = lnk.isDualPortAB
          ? [-0.14, 0.14]
          : lnk.isBreakoutY
            ? [-0.18, 0.18]
            : [0];

        subOffsets.forEach((offX, subIdx) => {
          const spec: Link3DSpec = {
            id: `${lnk.linkId}-${subIdx}`,
            from: lnk.isBreakoutY
              ? { x: a.position.x + offX * 2.1, y: a.position.y + a.size.y * 0.45, z: a.position.z }
              : { x: a.position.x, y: a.position.y + a.size.y * 0.45, z: a.position.z },
            to: { x: b.position.x, y: b.position.y - b.size.y * 0.45, z: b.position.z },
            color: strokeColor,
            width: strokeWidth,
            arcLift: lnk.linkRole === 'l1_to_l2' ? 0.4 : 0.25,
            dashed: isOffline || lnk.crossesSeparateAcZone,
            opacity,
            animatedPulse: isTraced || isBackup,
            pulseColor: isBackup ? '#BBF7D0' : '#FEF3C7',
            parallelOffsetX: lnk.isBreakoutY ? 0 : offX,
          };
          drawCurvedLink3D(ctx, basis, cssW, cssH, fov, spec, animPhaseRef.current + subIdx * 0.35);
        });
      });

      // 3. Draw Depth-Sorted 3D Directional-Lit Switch & Pod Meshes + Capture Hit Boxes!
      const boxes: Box3DSpec[] = visibleNodes.map((n) => ({
        id: n.nodeId,
        center: n.position,
        size: n.size,
        baseColor: n.baseColor,
        edgeColor: n.edgeColor,
        ledColor: n.ledColor,
        selected: n.nodeId === selectedNodeId,
        failed: failureSimActive && n.nodeId === selectedNodeId,
        highlighted: !failureSimActive && tracedNodeSet.has(n.nodeId),
        label: n.label,
        opacity:
          !failureSimActive && tracedNodeSet.size > 0 && !tracedNodeSet.has(n.nodeId) ? 0.52 : 0.96,
      }));

      hitBoxesRef.current = drawBoxes3D(ctx, basis, cssW, cssH, fov, boxes);

      // Subtle bottom-left 3D navigation hint
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(28, 30, 33, 0.65)';
      ctx.textAlign = 'left';
      ctx.fillText(
        'Drag to Orbit 3D · Pinch / Wheel to Zoom · Tap any 3D Switch/Pod to Trace Path or Simulate Failure',
        12,
        cssH - 12
      );
      ctx.restore();

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    autoOrbit,
    camera,
    colorMode,
    failureResult,
    failureSimActive,
    graph,
    netRes.totalLeafSwitches,
    netRes.totalSpineSwitches,
    netRes.totalSuperSpineSwitches,
    planeFilter,
    selectedNodeId,
    tracedPath,
  ]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setAutoOrbit(false);
    pointerDownRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: camera.yaw,
      pitch: camera.pitch,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerDownRef.current;
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 4) {
      down.moved = true;
    }
    if (down.moved) {
      setCamera((c) => ({
        ...c,
        yaw: down.yaw - dx * 0.0085,
        pitch: Math.max(0.08, Math.min(1.46, down.pitch + dy * 0.007)),
      }));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!down || down.moved) return;

    // Clean click/tap -> 3D screen-space raycast selection!
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hitId = hitTestProjectedBoxes(hitBoxesRef.current, x, y);
    if (hitId) {
      setSelectedNodeId(hitId);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    adjustZoom(e.deltaY > 0 ? 1.8 : -1.8);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchRef.current = { startDist: Math.max(10, dist), startCamDist: camera.distance };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = pinchRef.current.startDist / Math.max(10, dist);
      setCamera((c) => ({
        ...c,
        distance: Math.max(10, Math.min(44, Number((pinchRef.current!.startCamDist * ratio).toFixed(1)))),
      }));
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: isFullScreen ? '100%' : 'auto',
        minHeight: 0,
        background: '#FAF8F3',
      }}
    >
      {/* PINNED STICKY TOP TOOLBAR (NEVER SCROLLS AWAY) */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 25,
          background: '#FFFFFF',
          borderBottom: '1px solid var(--anvaya-border)',
          padding: '8px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          flexShrink: 0,
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
        }}
      >
        {/* Row 1: Back, Title, What/Why/How, Vikram Handoff */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {isFullScreen && onCloseFullScreen && (
              <button
                type="button"
                className="shell-btn primary"
                style={{ padding: '4px 10px', fontSize: 11.2, fontWeight: 700 }}
                onClick={onCloseFullScreen}
              >
                ← Back to Deal
              </button>
            )}
            <strong style={{ fontSize: 13.8 }}>
              🧊 3D Network Logical Digital Twin (WBS-2.3 · 4-Plane Clos Validator)
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: '#FFEDD5', color: '#9A3412', fontWeight: 700 }}>
              {graph.ewTierCount}-Tier · {graph.ewBreakoutFactor}x Breakout · {netRes.totalSwitchesAllPlanes} Switches
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {/* What · Why · How Pedagogical Explainer Buttons */}
            {(['what', 'why', 'how'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={'shell-btn ' + (guideTab === t ? 'primary' : '')}
                style={{ padding: '3px 8px', fontSize: 10.4, textTransform: 'capitalize' }}
                onClick={() => setGuideTab((prev) => (prev === t ? 'none' : t))}
              >
                {t === 'what' ? 'What' : t === 'why' ? 'Why' : 'How'}
              </button>
            ))}
            {onHandoffToNetworkSpecialist && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '4px 10px', fontSize: 10.8 }}
                onClick={onHandoffToNetworkSpecialist}
              >
                🎙 Talk to Vikram
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Plane Isolation Pills, X-Ray Mode, Camera Presets, Zoom & Failure Simulator */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 5, borderTop: '1px solid #F1EFE9' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            {(['ALL', 'EW', 'STORAGE_RDMA', 'NS', 'OOB'] as PlaneFilter[]).map((p) => (
              <button
                key={p}
                type="button"
                className={'shell-btn ' + (planeFilter === p ? 'primary' : '')}
                style={{ padding: '2px 8px', fontSize: 10.4 }}
                onClick={() => setPlaneFilter(p)}
              >
                {p === 'ALL' ? 'All 4 Planes' : p === 'STORAGE_RDMA' ? 'Storage RDMA' : p}
              </button>
            ))}

            <button
              type="button"
              className={'shell-btn ' + (colorMode === 'medium_xray' ? 'accent' : '')}
              style={{ padding: '2px 8px', fontSize: 10.4 }}
              onClick={() =>
                setColorMode((m) => (m === 'plane_isolation' ? 'medium_xray' : 'plane_isolation'))
              }
            >
              {colorMode === 'medium_xray' ? '⚡ Medium X-Ray ON (Cu/Fiber)' : '🎨 Plane Colors'}
            </button>

            <button
              type="button"
              className={'shell-btn ' + (failureSimActive ? 'accent' : '')}
              style={{
                padding: '2px 9px',
                fontSize: 10.4,
                background: failureSimActive ? '#DC2626' : undefined,
                borderColor: failureSimActive ? '#991B1B' : undefined,
                color: failureSimActive ? '#FFFFFF' : undefined,
              }}
              onClick={() => setFailureSimActive((s) => !s)}
            >
              {failureSimActive ? '🛑 Failure Sim ON (Click Switch)' : '⚡ Simulate Switch Failure'}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => applyCameraPreset('iso')}>
              3D Iso
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => applyCameraPreset('front_clos')}>
              Clos Front
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => applyCameraPreset('top_matrix')}>
              Top Rails
            </button>
            <button
              type="button"
              className={'shell-btn ' + (autoOrbit ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setAutoOrbit((a) => !a)}
            >
              {autoOrbit ? '⏸ Orbit' : '↻ Orbit'}
            </button>
            <div style={{ display: 'inline-flex', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 6, padding: '0 2px' }}>
              <button type="button" className="shell-btn" style={{ padding: '1px 6px', fontSize: 11.5, border: 'none' }} onClick={() => adjustZoom(2.5)}>−</button>
              <button type="button" className="shell-btn" style={{ padding: '1px 6px', fontSize: 11.5, border: 'none' }} onClick={() => adjustZoom(-2.5)}>+</button>
            </div>
          </div>
        </div>

        {/* Optional What · Why · How Explainer Drawer */}
        {guideTab !== 'none' && (
          <div style={{ padding: '7px 10px', borderRadius: 8, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', fontSize: 11.4, lineHeight: 1.5 }}>
            {guideTab === 'what' && (
              <div>
                <strong>WHAT THIS 3D TWIN SHOWS:</strong> A pure logical 3D Clos/Fat-Tree model of your 4 isolated AI Factory network planes (<strong>EW Scale-Out</strong>, <strong>Storage RDMA</strong>, <strong>North-South Ethernet MMR</strong>, and <strong>OOB BMC</strong>) with zero walls or MEP clutter — visualizing exact tier depth ({graph.ewTierCount}-Tier), breakout Y-splits ({graph.ewBreakoutFactor}x), A/B dual-porting, and copper vs. optical media.
              </div>
            )}
            {guideTab === 'why' && (
              <div>
                <strong>WHY VALIDATE LOGICALLY SEPARATE FROM FLOOR LAYOUT:</strong> Before signing off a multi-million-dollar switch &amp; optics BOM, architects must prove Clos bisection symmetry, confirm zero InfiniBand leakage into the external Ethernet MMR (Playbook NET-03), verify breakout transceiver pairings (Finned vs. Flat-Top), and stress-test single-switch failure blast radius without physical hall clutter.
              </div>
            )}
            {guideTab === 'how' && (
              <div>
                <strong>HOW TO USE IT:</strong> Drag to orbit 3D or switch between <em>3D Iso / Clos Front / Top Rails</em>. Click any 3D GPU pod or switch to trace its exact end-to-end hops, latency (µs), cable length &amp; transceiver SKUs. Toggle <strong>Medium X-Ray</strong> to see Copper DAC/AEC vs. SMF Fiber, or turn on <strong>Simulate Switch Failure</strong> and click any L1/L2/L3 switch to verify ECMP / A-B failover resilience.
              </div>
            )}
          </div>
        )}
      </div>

      {/* MAIN SPLIT WORKSPACE: LEFT 3D CANVAS + RIGHT PATH/FAILURE/LIVE-TUNER INSPECTOR */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 10,
          padding: 10,
          overflowY: 'auto',
        }}
      >
        {/* 3D CANVAS VIEWPORT */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            minHeight: isFullScreen ? 460 : 400,
            gridColumn: 'span 1',
          }}
        >
          {/* Color Legend Strip */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 10, padding: '2px 4px' }}>
            {colorMode === 'plane_isolation'
              ? (['EW', 'STORAGE_RDMA', 'NS', 'OOB'] as CablePlaneTag[]).map((p) => (
                  <span key={p} className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: PLANE_TWIN_STYLE[p].color, display: 'inline-block' }} />
                    {PLANE_TWIN_STYLE[p].label}
                  </span>
                ))
              : (Object.keys(MEDIUM_XRAY_COLOR) as Array<keyof typeof MEDIUM_XRAY_COLOR>).map((mk) => (
                  <span key={mk} className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: MEDIUM_XRAY_COLOR[mk].color, display: 'inline-block' }} />
                    {MEDIUM_XRAY_COLOR[mk].label}
                  </span>
                ))}
          </div>

          <div
            ref={containerRef}
            style={{
              flex: 1,
              minHeight: isFullScreen ? 440 : 380,
              borderRadius: 12,
              border: '1px solid var(--anvaya-border)',
              overflow: 'hidden',
              position: 'relative',
              background: '#F5F2EA',
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onWheel={handleCanvasWheel}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                touchAction: 'none',
                cursor: 'grab',
              }}
            />
          </div>
        </div>

        {/* RIGHT INSPECTOR: LIVE 3D FABRIC TUNER + CLICK-TO-TRACE PATH / FAILURE DOMAIN PANEL */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          {/* Live 3D Fabric Controls (Instant 3D Topology Feedback!) */}
          <div className="visual-panel-card" style={{ gap: 8 }}>
            <strong style={{ fontSize: 12.6 }}>Live 3D Fabric Controls (Instant Topology Update)</strong>
            <div className="intake-form-grid" style={{ gap: 6 }}>
              <label className="intake-field">
                <span>Host NIC Speed / Breakout</span>
                <select
                  className="shell-input"
                  value={String(safeInput.hostPortSpeedGbps ?? 800)}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      hostPortSpeedGbps: Number(e.target.value) as 200 | 400 | 800,
                      ewBreakoutMode: 'auto_by_host_speed' as BreakoutPolicyMode,
                    })
                  }
                >
                  <option value="800">800G Native (1:1)</option>
                  <option value="400">400G (2x400G Y-Breakout)</option>
                  <option value="200">200G (4x200G Quad)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Oversubscription</span>
                <select
                  className="shell-input"
                  value={String(safeInput.oversubscriptionRatio)}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      oversubscriptionRatio: Number(e.target.value) as FabricOversubscriptionRatio,
                    })
                  }
                >
                  <option value="1">1:1 Non-Blocking</option>
                  <option value="1.5">1.5:1 Balanced</option>
                  <option value="2">2:1 Oversubscribed</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Media Policy</span>
                <select
                  className="shell-input"
                  value={safeInput.interconnectMedia}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      interconnectMedia: e.target.value as InterconnectMediaType,
                    })
                  }
                >
                  <option value="auto_reach_hybrid">Auto-Reach Hybrid</option>
                  <option value="dac_copper_short">DAC Copper + Optical</option>
                  <option value="osfp_dr8_optical">100% SMF Optical</option>
                </select>
              </label>
            </div>
          </div>

          {/* Selected Node Card */}
          {selectedNode && (
            <div className="visual-panel-card" style={{ gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 13 }}>{selectedNode.roleTitle}</strong>
                  <div style={{ fontSize: 11, opacity: 0.78 }}>{selectedNode.hardwareSpec}</div>
                </div>
                <span className="mono-tag" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: '#F1F5F9', fontWeight: 700 }}>
                  {selectedNode.portUtilizationPct}% Port Util · {selectedNode.coolingZoneLabel}
                </span>
              </div>
            </div>
          )}

          {/* Mode 1: Failure-Domain Blast Radius Panel */}
          {failureSimActive && failureResult && (
            <div
              className="visual-panel-card"
              style={{
                gap: 8,
                borderColor:
                  failureResult.verdictSeverity === 'critical'
                    ? '#DC2626'
                    : failureResult.verdictSeverity === 'degraded'
                      ? '#F59E0B'
                      : '#16A34A',
                background:
                  failureResult.verdictSeverity === 'critical'
                    ? '#FEF2F2'
                    : failureResult.verdictSeverity === 'degraded'
                      ? '#FFFBEB'
                      : '#F0FDF4',
              }}
            >
              <strong style={{ fontSize: 13 }}>
                ⚡ Failure-Domain Simulation: {failureResult.failedNodeLabel} Offline
              </strong>
              <div style={{ fontSize: 12, fontWeight: 700 }}>{failureResult.verdictHeadline}</div>
              <div style={{ fontSize: 11.4, lineHeight: 1.48 }}>{failureResult.engineeringExplanation}</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span className="mono-tag" style={{ fontSize: 10.4, fontWeight: 700, color: '#B91C1C' }}>
                  Offline Links: {failureResult.offlineLinkIds.length} (Red Dashed)
                </span>
                <span className="mono-tag" style={{ fontSize: 10.4, fontWeight: 700, color: '#15803D' }}>
                  Surviving ECMP/A-B Links: {failureResult.survivingBackupLinkIds.length} (Emerald)
                </span>
                <span className="mono-tag" style={{ fontSize: 10.4, fontWeight: 700 }}>
                  BW Impact: -{failureResult.bandwidthDegradationPct}% · Isolated Hosts: {failureResult.disconnectedEndpointsPct}%
                </span>
              </div>
            </div>
          )}

          {/* Mode 2: Click-to-Trace End-to-End Logical Path Inspector */}
          {!failureSimActive && tracedPath && (
            <div className="visual-panel-card" style={{ gap: 8, overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 12.8 }}>🔍 Click-to-Trace Logical Path</strong>
                <span className="mono-tag" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--anvaya-accent)' }}>
                  {tracedPath.totalHops} Hops · ~{tracedPath.totalLatencyUs} µs Total
                </span>
              </div>
              <div style={{ fontSize: 11.2, opacity: 0.85 }}>
                <strong>{tracedPath.title}</strong>
                <div>{tracedPath.breakoutSummary} · {tracedPath.redundancySummary}</div>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hop</th>
                    <th>Segment</th>
                    <th>Medium &amp; Len</th>
                    <th>Switch / Host Transceiver SKU</th>
                    <th>µs</th>
                  </tr>
                </thead>
                <tbody>
                  {tracedPath.hops.map((h) => (
                    <tr key={h.hopIndex}>
                      <td className="mono-tag" style={{ fontWeight: 700 }}>#{h.hopIndex}</td>
                      <td style={{ fontSize: 10.8 }}>{h.fromLabel} → {h.toLabel}</td>
                      <td className="mono-tag" style={{ fontSize: 10 }}>
                        {h.standardLengthM}m · {h.mediumLabel}
                        {h.isBreakoutY ? ' (Y-Split)' : h.isDualPortAB ? ' (A/B)' : ''}
                      </td>
                      <td style={{ fontSize: 10.2 }}>
                        <div>Sw: {h.switchSideSku}</div>
                        <div style={{ opacity: 0.78 }}>Host: {h.hostSideSku}</div>
                      </td>
                      <td className="mono-tag">{h.hopLatencyUs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

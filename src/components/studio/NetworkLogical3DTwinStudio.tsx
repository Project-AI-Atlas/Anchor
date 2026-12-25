import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCameraBasis,
  drawBoxes3D,
  drawCurvedLink3D,
  drawCutawayShell3D,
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
  type LogicalTwinNode,
} from '../../workflow/networkLogicalTwinModel';
import {
  evaluateClusterTopologyPlan,
  type ClusterTopologyConfig,
  type ClusterTopologyMode,
  type ClusterTopologyPlan,
} from '../../workflow/clusterTopologyEngine';
import { downloadCadBlueprintPng4K } from '../../platform/export/cadBlueprintExporter';
import type { DealBrandingAndIdentity } from '../../workflow/dealBrandingAndRosterStore';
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
  topologyConfig?: ClusterTopologyConfig;
  topologyPlan?: ClusterTopologyPlan;
  dealBranding?: DealBrandingAndIdentity;
  onUpdateTopologyConfig?: (patch: Partial<ClusterTopologyConfig>, changeReason?: string) => void;
  onUpdateNetworkDesign: (patch: Partial<NetworkFabricDesignInput>) => void;
  onHandoffToNetworkSpecialist?: () => void;
}

type PlaneFilter = 'ALL' | CablePlaneTag;
type ColorMode = 'plane_isolation' | 'medium_xray';
type GuideTab = 'none' | 'what' | 'why' | 'how';

function computeAutoFitCamera(
  nodes: LogicalTwinNode[],
  preset: 'iso' | 'front_clos' | 'top_matrix'
): OrbitCamera3D {
  if (nodes.length === 0) {
    return { yaw: 0.48, pitch: 0.34, distance: 26, target: { x: 0, y: 3.5, z: 0 }, fovScale: 1.08 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  nodes.forEach((n) => {
    minX = Math.min(minX, n.position.x - n.size.x);
    maxX = Math.max(maxX, n.position.x + n.size.x);
    minY = Math.min(minY, n.position.y - n.size.y);
    maxY = Math.max(maxY, n.position.y + n.size.y);
    minZ = Math.min(minZ, n.position.z - n.size.z);
    maxZ = Math.max(maxZ, n.position.z + n.size.z);
  });
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(10, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ));
  const dist = Math.max(17, Math.min(44, Number((span * 1.48).toFixed(1))));

  if (preset === 'front_clos') {
    return { yaw: 0.0, pitch: 0.12, distance: dist, target: { x: cx, y: cy, z: cz }, fovScale: 1.08 };
  }
  if (preset === 'top_matrix') {
    return { yaw: 0.0, pitch: 1.38, distance: dist * 1.05, target: { x: cx, y: cy * 0.4, z: cz }, fovScale: 1.06 };
  }
  return { yaw: 0.48, pitch: 0.34, distance: dist, target: { x: cx, y: cy, z: cz }, fovScale: 1.08 };
}

export const NetworkLogical3DTwinStudio: React.FC<NetworkLogical3DTwinStudioProps> = ({
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  playbook,
  isFullScreen = true,
  onCloseFullScreen,
  topologyConfig,
  topologyPlan,
  dealBranding,
  onUpdateTopologyConfig,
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

  const effectiveTopologyPlan = useMemo(
    () =>
      topologyPlan ??
      evaluateClusterTopologyPlan({
        strategyPhysics,
        computeDesign,
        networkDesign: safeInput,
        intakeLedger,
        physicalFacility,
        playbook,
        topologyConfig,
        precomputedNet: netRes,
      }),
    [
      topologyPlan,
      strategyPhysics,
      computeDesign,
      safeInput,
      intakeLedger,
      physicalFacility,
      playbook,
      topologyConfig,
      netRes,
    ]
  );

  const graph = useMemo(
    () =>
      buildNetworkLogicalTwinGraph({
        net: netRes,
        netInput: safeInput,
        facility: physicalFacility,
        topologyPlan: effectiveTopologyPlan,
      }),
    [netRes, safeInput, physicalFacility, effectiveTopologyPlan]
  );

  // Open cleanly on Plane 1 (EW Scale-Out) by default so zero planes overlap on first load!
  const [planeFilter, setPlaneFilter] = useState<PlaneFilter>('EW');
  const [colorMode, setColorMode] = useState<ColorMode>('plane_isolation');
  const [guideTab, setGuideTab] = useState<GuideTab>('none');
  const [exportingCad, setExportingCad] = useState<boolean>(false);
  const [pointerTool, setPointerTool] = useState<'orbit' | 'pan'>('orbit');
  const [showTierLegend, setShowTierLegend] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('ew-pod-1');
  const [failureSimActive, setFailureSimActive] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);

  const visibleNodes = useMemo(
    () => graph.nodes.filter((n) => planeFilter === 'ALL' || n.plane === planeFilter),
    [graph.nodes, planeFilter]
  );

  const [camera, setCamera] = useState<OrbitCamera3D>(() =>
    computeAutoFitCamera(
      graph.nodes.filter((n) => n.plane === 'EW'),
      'iso'
    )
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hitBoxesRef = useRef<ProjectedHitBox[]>([]);
  const animPhaseRef = useRef<number>(0);

  const pointerDownRef = useRef<{
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    target: { x: number; y: number; z: number };
    distance: number;
    isPan: boolean;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{ startDist: number; startCamDist: number } | null>(null);

  // Auto-fit camera cleanly whenever plane filter or 2-tier/3-tier count changes!
  useEffect(() => {
    setCamera(computeAutoFitCamera(visibleNodes, 'iso'));
    if (visibleNodes.length > 0 && !visibleNodes.some((n) => n.nodeId === selectedNodeId)) {
      setSelectedNodeId(visibleNodes[0].nodeId);
    }
  }, [planeFilter, graph.ewTierCount, graph.isDragonflyPlus, effectiveTopologyPlan.units.length]);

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
    () => graph.nodes.find((n) => n.nodeId === selectedNodeId) ?? visibleNodes[0] ?? null,
    [graph.nodes, selectedNodeId, visibleNodes]
  );

  const tracedPath = useMemo(
    () => (selectedNode && !failureSimActive ? traceLogicalPath(graph, selectedNode.nodeId) : null),
    [graph, selectedNode, failureSimActive]
  );

  const failureResult = useMemo(
    () => (selectedNode && failureSimActive ? simulateLogicalFailure(graph, selectedNode.nodeId) : null),
    [graph, selectedNode, failureSimActive]
  );

  const applyCameraPreset = useCallback(
    (preset: 'iso' | 'front_clos' | 'top_matrix') => {
      setAutoOrbit(false);
      setCamera(computeAutoFitCamera(visibleNodes, preset));
    },
    [visibleNodes]
  );

  const adjustZoom = useCallback((deltaDist: number) => {
    setCamera((c) => ({
      ...c,
      distance: Math.max(7, Math.min(58, Number((c.distance + deltaDist).toFixed(1)))),
    }));
  }, []);

  // Main 60 FPS Retina 3D Render Loop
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

      animPhaseRef.current = (animPhaseRef.current + 0.008) % 1000;
      const activeCam: OrbitCamera3D = autoOrbit
        ? { ...camera, yaw: camera.yaw + animPhaseRef.current * 0.45 }
        : camera;

      ctx.save();
      ctx.scale(dpr, dpr);

      const grad = ctx.createLinearGradient(0, 0, 0, cssH);
      grad.addColorStop(0, '#F7F4EC');
      grad.addColorStop(1, '#EFECE3');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cssW, cssH);

      const basis = buildCameraBasis(activeCam);
      const fov = activeCam.fovScale;

      const platHalfZ = planeFilter === 'ALL' ? 8.8 : 2.6;
      const platHalfX = planeFilter === 'ALL' ? 8.2 : 7.6;

      // Subtle architectural tier planes (NO overlapping text printed inside the 3D scene — tier ruler lives cleanly on left edge!)
      drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 0.0, platHalfX, platHalfZ, '#64748B');
      drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 2.75, platHalfX * 0.94, platHalfZ, '#D8522B');
      drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 5.55, platHalfX * 0.84, platHalfZ, '#0284C7');
      if (!graph.isDragonflyPlus && graph.ewTierCount === 3 && (planeFilter === 'ALL' || planeFilter === 'EW')) {
        drawTierPlatform3D(ctx, basis, cssW, cssH, fov, 8.15, 4.8, 2.0, '#7C2D12');
      }

      // Draw crisp 3D Pod / Rail-Block / Dragonfly+ Cell bounding frames with exact GPUs·Racks·L1·L2 labels!
      if ((planeFilter === 'EW' || planeFilter === 'ALL') && graph.podEnvelopes && graph.podEnvelopes.length > 0) {
        graph.podEnvelopes.forEach((env) => {
          drawCutawayShell3D(
            ctx,
            basis,
            cssW,
            cssH,
            fov,
            env.minX,
            env.minZ,
            env.maxX,
            env.maxZ,
            env.baseY,
            env.topY - env.baseY,
            env.accentColor,
            env.accentColor,
            false,
            true,
            env.caption
          );
        });
      }

      const nodeMap = new Map(graph.nodes.map((n) => [n.nodeId, n]));
      const visibleNodeSet = new Set(visibleNodes.map((n) => n.nodeId));
      const visibleLinks = graph.links.filter(
        (l) => visibleNodeSet.has(l.fromNodeId) && visibleNodeSet.has(l.toNodeId)
      );

      const tracedLinkSet = new Set(tracedPath?.linkIdsInPath || []);
      const tracedNodeSet = new Set(tracedPath?.nodeIdsInPath || []);
      const offlineLinkSet = new Set(failureResult?.offlineLinkIds || []);
      const backupLinkSet = new Set(failureResult?.survivingBackupLinkIds || []);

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
            : lnk.linkRole === 'df_global_trunk'
              ? '#0D9488'
              : PLANE_TWIN_STYLE[lnk.plane].color;

        const strokeColor = isOffline
          ? '#DC2626'
          : isBackup
            ? '#16A34A'
            : isTraced
              ? '#F59E0B'
              : baseColor;

        const strokeWidth = isTraced ? 3.2 : isOffline ? 2.4 : isBackup ? 2.2 : 1.45;
        const opacity = dimmed ? 0.16 : isOffline ? 0.92 : 0.88;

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
            arcLift: lnk.linkRole === 'df_global_trunk' ? 1.85 : lnk.linkRole === 'l1_to_l2' ? 0.35 : 0.22,
            dashed: isOffline || lnk.crossesSeparateAcZone,
            opacity,
            animatedPulse: isTraced || isBackup,
            pulseColor: isBackup ? '#BBF7D0' : '#FEF3C7',
            parallelOffsetX: lnk.isBreakoutY ? 0 : offX,
          };
          drawCurvedLink3D(ctx, basis, cssW, cssH, fov, spec, animPhaseRef.current + subIdx * 0.35);
        });
      });

      // Short crisp labels (`SU-1`, `L1-1`, `L2-1`, `L3-1`) with built-in screen-space collision filter!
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
        label: n.shortTag,
        opacity:
          !failureSimActive && tracedNodeSet.size > 0 && !tracedNodeSet.has(n.nodeId) ? 0.52 : 0.96,
      }));

      hitBoxesRef.current = drawBoxes3D(ctx, basis, cssW, cssH, fov, boxes);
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
    planeFilter,
    selectedNodeId,
    tracedPath,
    visibleNodes,
  ]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setAutoOrbit(false);
    const isPan = pointerTool === 'pan' || e.button === 2 || e.shiftKey;
    pointerDownRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: camera.yaw,
      pitch: camera.pitch,
      target: { ...camera.target },
      distance: camera.distance,
      isPan,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pinchRef.current) return;
    const down = pointerDownRef.current;
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 4) down.moved = true;
    if (down.moved) {
      if (down.isPan) {
        const b = buildCameraBasis({ ...camera, yaw: down.yaw, pitch: down.pitch, distance: down.distance, target: down.target });
        const speed = Math.max(0.012, down.distance * 0.0022);
        const nx = down.target.x - dx * speed * b.right.x + dy * speed * b.up.x;
        const ny = Math.max(-2, Math.min(14, down.target.y - dx * speed * b.right.y + dy * speed * b.up.y));
        const nz = down.target.z - dx * speed * b.right.z + dy * speed * b.up.z;
        setCamera((c) => ({
          ...c,
          target: { x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)), z: Number(nz.toFixed(2)) },
        }));
      } else {
        const nextYaw = down.yaw - dx * 0.0085;
        const nextPitch = Math.max(0.08, Math.min(1.46, down.pitch + dy * 0.007));
        setCamera((c) => ({
          ...c,
          yaw: nextYaw,
          pitch: nextPitch,
        }));
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!down || down.moved || pinchRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const hitId = hitTestProjectedBoxes(
      hitBoxesRef.current,
      e.clientX - rect.left,
      e.clientY - rect.top
    );
    if (hitId) {
      setSelectedNodeId(hitId);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.cancelable) e.preventDefault();
    adjustZoom(e.deltaY > 0 ? 1.8 : -1.8);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      // Cancel single-finger orbit cleanly when starting a 2-finger pinch!
      pointerDownRef.current = null;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchRef.current = { startDist: Math.max(10, dist), startCamDist: camera.distance };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const pinch = pinchRef.current;
    if (e.touches.length === 2 && pinch) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = pinch.startDist / Math.max(10, dist);
      // Compute primitive distance synchronously BEFORE queuing React state update (prevents null-ref crash on touchend!)
      const nextDistance = Math.max(7, Math.min(58, Number((pinch.startCamDist * ratio).toFixed(1))));
      if (Number.isFinite(nextDistance)) {
        setCamera((c) => ({
          ...c,
          distance: nextDistance,
        }));
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
  };

  const handleExport3dNetworkCad = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExportingCad(true);
    try {
      await downloadCadBlueprintPng4K({
        sourceCanvas: canvas,
        meta: {
          drawingNumber: 'DWG-03',
          drawingTitle: graph.isDragonflyPlus
            ? '3D Logical Network Digital Twin — HPC Dragonfly+ All-to-All Cells'
            : '3D Logical Network Digital Twin — Multi-Tier Clos / Pod Fabric',
          drawingSubtitle: `${effectiveTopologyPlan.effectiveModeLabel} · Active Plane: ${planeFilter}`,
          wbsCode: 'WBS-2.3',
          clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
          siteLabel: intakeLedger?.locationCity || 'Site TBD',
          modeLabel: `${graph.ewBreakoutFactor}x Breakout · ${netRes.oversubscriptionLabel}`,
          scaleLabel: '3D Isometric Logical Twin',
          statusStamp: effectiveTopologyPlan.config.locked ? 'LOCKED' : 'PROVISIONAL',
          keyMetricsLine1: `${effectiveTopologyPlan.totalEwSwitches} EW Sw (${effectiveTopologyPlan.ewLeafTotal} L1 · ${effectiveTopologyPlan.ewSpineTotal} L2${graph.isDragonflyPlus ? ` · 0 L3 · ${effectiveTopologyPlan.dfGlobalOpticalTrunksTotal.toLocaleString()} Global Trunks` : effectiveTopologyPlan.ewSuperSpineTotal > 0 ? ` · ${effectiveTopologyPlan.ewSuperSpineTotal} L3` : ' · 0 L3'})`,
          keyMetricsLine2: `${effectiveTopologyPlan.totalGpus.toLocaleString()} GPUs across ${effectiveTopologyPlan.units.length} Units · ~${effectiveTopologyPlan.estimatedAllReduceOrGlobalUs} µs`,
          annotations: [
            `Scale-Up: ${effectiveTopologyPlan.scaleUpSummary}`,
            `Color Mode: ${colorMode === 'medium_xray' ? 'Medium X-Ray (Cu/SMF)' : '4-Plane Isolation'}`,
          ],
          legendItems: [
            { label: 'Tier 0: GPU Compute Pod / Cell', color: '#EA580C', shape: 'box' },
            { label: 'Tier 1: L1 Rail / Local Leaf', color: '#D8522B', shape: 'box' },
            { label: 'Tier 2: L2 Spine / Cell Spine', color: '#0F766E', shape: 'box' },
            { label: graph.isDragonflyPlus ? 'All-to-All Global SMF Optical Trunk' : 'Tier 3: L3 Super-Spine Trunk', color: graph.isDragonflyPlus ? '#0D9488' : '#7C2D12', shape: 'line' },
            { label: 'Pod / Rail Block / Cell Envelope', color: '#EA580C', shape: 'frame' },
            { label: 'Storage RDMA / NS / OOB Planes', color: '#0284C7', shape: 'line', dashed: true },
          ],
          branding: dealBranding,
          filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_3d_network_logical_twin`,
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
              <button
                type="button"
                className="shell-btn primary"
                style={{ padding: '4px 10px', fontSize: 11, fontWeight: 700 }}
                onClick={onCloseFullScreen}
              >
                ← Back to Deal
              </button>
            )}
            <strong style={{ fontSize: 13.4 }}>
              🧊 3D Network Logical Twin (WBS-2.3)
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: graph.isDragonflyPlus ? '#CCFBF1' : '#FFEDD5', color: graph.isDragonflyPlus ? '#115E59' : '#9A3412', fontWeight: 700 }}>
              {effectiveTopologyPlan.effectiveModeLabel} · {graph.ewBreakoutFactor}x Breakout · {effectiveTopologyPlan.totalEwSwitches} EW Sw
            </span>
            {onUpdateTopologyConfig && (
              <div style={{ display: 'inline-flex', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 7, padding: 1 }}>
                {(
                  [
                    { id: 'modular_rail_blocks', lbl: 'Rail Blocks' },
                    { id: 'silicon_reference_pod', lbl: effectiveTopologyPlan.siliconProfile.podOptionShortLabel.split(' ')[0] + ' Pod' },
                    { id: 'hpc_dragonfly_plus_cells', lbl: 'DF+ Cells' },
                  ] as Array<{ id: ClusterTopologyMode; lbl: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={'shell-btn ' + (effectiveTopologyPlan.config.mode === m.id ? 'primary' : '')}
                    style={{ padding: '1px 7px', fontSize: 9.8, border: 'none' }}
                    onClick={() => onUpdateTopologyConfig({ mode: m.id, locked: false }, `Switched 3D Twin topology to ${m.lbl}`)}
                  >
                    {m.lbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
            {(['what', 'why', 'how'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={'shell-btn ' + (guideTab === t ? 'primary' : '')}
                style={{ padding: '3px 7px', fontSize: 10.2, textTransform: 'capitalize' }}
                onClick={() => setGuideTab((prev) => (prev === t ? 'none' : t))}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 8px', fontSize: 10.4 }}
              disabled={exportingCad}
              title="Download 4K (3840×2160) CAD PNG of this 3D Logical Network Twin with Legend & Title Block"
              onClick={() => void handleExport3dNetworkCad()}
            >
              {exportingCad ? '⏳ 4K…' : '⬇ 4K PNG'}
            </button>
            <button
              type="button"
              className={'shell-btn ' + (inspectorOpen ? 'primary' : '')}
              style={{ padding: '3px 9px', fontSize: 10.6 }}
              onClick={() => setInspectorOpen((o) => !o)}
            >
              🔍 {inspectorOpen ? 'Hide Inspector' : 'Path, Failure & Fabric Controls'}
            </button>
            {onHandoffToNetworkSpecialist && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '3px 9px', fontSize: 10.6 }}
                onClick={onHandoffToNetworkSpecialist}
              >
                🎙 Vikram
              </button>
            )}
          </div>
        </div>

        {/* Single Clean Control Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            {(
              [
                { id: 'EW', lbl: '1 · EW Scale-Out' },
                { id: 'STORAGE_RDMA', lbl: '2 · Storage RDMA' },
                { id: 'NS', lbl: '3 · NS / Eth MMR' },
                { id: 'OOB', lbl: '4 · OOB BMC' },
                { id: 'ALL', lbl: 'All 4 Planes' },
              ] as Array<{ id: PlaneFilter; lbl: string }>
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                className={'shell-btn ' + (planeFilter === p.id ? 'primary' : '')}
                style={{ padding: '2px 8px', fontSize: 10.4 }}
                onClick={() => setPlaneFilter(p.id)}
              >
                {p.lbl}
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
              {colorMode === 'medium_xray' ? '⚡ Cu/Fiber X-Ray ON' : '🎨 Plane Colors'}
            </button>

            <button
              type="button"
              className={'shell-btn ' + (failureSimActive ? 'accent' : '')}
              style={{
                padding: '2px 8px',
                fontSize: 10.4,
                background: failureSimActive ? '#DC2626' : undefined,
                borderColor: failureSimActive ? '#991B1B' : undefined,
                color: failureSimActive ? '#FFFFFF' : undefined,
              }}
              onClick={() => {
                setFailureSimActive((s) => !s);
                setInspectorOpen(true);
              }}
            >
              {failureSimActive ? '🛑 Failure Sim ON' : '⚡ Simulate Failure'}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', gap: 1, border: '1px solid var(--anvaya-border)', borderRadius: 6, padding: 1 }}>
              <button type="button" className={'shell-btn ' + (pointerTool === 'orbit' ? 'primary' : '')} style={{ padding: '1px 7px', fontSize: 10, border: 'none' }} onClick={() => setPointerTool('orbit')}>🔄 Orbit</button>
              <button type="button" className={'shell-btn ' + (pointerTool === 'pan' ? 'primary' : '')} style={{ padding: '1px 7px', fontSize: 10, border: 'none' }} onClick={() => setPointerTool('pan')}>🖐 Pan</button>
            </div>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => applyCameraPreset('iso')}>
              ⊡ Fit Iso
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => applyCameraPreset('front_clos')}>
              Clos Front
            </button>
            <button type="button" className="shell-btn" style={{ padding: '2px 7px', fontSize: 10.2 }} onClick={() => applyCameraPreset('top_matrix')}>
              Top
            </button>
            <button
              type="button"
              className={'shell-btn ' + (autoOrbit ? 'primary' : '')}
              style={{ padding: '2px 7px', fontSize: 10.2 }}
              onClick={() => setAutoOrbit((a) => !a)}
            >
              {autoOrbit ? '⏸' : '↻'}
            </button>
            <div style={{ display: 'inline-flex', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 6, padding: '0 2px' }}>
              <button type="button" className="shell-btn" style={{ padding: '1px 6px', fontSize: 11.5, border: 'none' }} onClick={() => adjustZoom(2.5)}>−</button>
              <button type="button" className="shell-btn" style={{ padding: '1px 6px', fontSize: 11.5, border: 'none' }} onClick={() => adjustZoom(-2.5)}>+</button>
            </div>
          </div>
        </div>

        {guideTab !== 'none' && (
          <div style={{ padding: '6px 9px', borderRadius: 8, background: '#FAF8F3', border: '1px solid var(--anvaya-border)', fontSize: 11.2, lineHeight: 1.45 }}>
            {guideTab === 'what' && (
              <div><strong>WHAT:</strong> Pure logical 3D Clos/Fat-Tree network fabric validator across 4 isolated planes (zero walls/MEP clutter — Physical DC Halls &amp; MDC Containers live in Wave C&apos;s separate 3D Walkthrough).</div>
            )}
            {guideTab === 'why' && (
              <div><strong>WHY:</strong> Proves Clos symmetry, verifies 2-Tier vs. Auto-L3 Super-Spine escalation, checks breakout Finned/Flat-Top optics pairings, and stress-tests single-switch failure blast radius before locking the network BOM.</div>
            )}
            {guideTab === 'how' && (
              <div><strong>HOW:</strong> Switch planes cleanly along the top bar, drag to orbit 3D, pinch/scroll to zoom, click any 3D switch/pod to trace hops &amp; latency, or open the right-hand Inspector drawer for live 800G/400G breakout tuning and hop tables.</div>
            )}
          </div>
        )}
      </div>

      {/* TRUE 100% FULL-SCREEN 3D VIEWPORT */}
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
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onWheel={handleCanvasWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: 'grab' }}
        />

        {/* CLEAN LEFT-EDGE TIER ELEVATION RULER (NEVER OVERLAPS 3D BOXES!) */}
        <div
          style={{
            position: 'absolute',
            left: 12,
            top: 12,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 4,
            zIndex: 14,
          }}
        >
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 8px', fontSize: 10, background: 'rgba(255,255,255,0.92)' }}
            onClick={() => setShowTierLegend((v) => !v)}
          >
            {showTierLegend ? '▴ Hide Tier Key' : '▾ Tier Legend'}
          </button>
          {showTierLegend && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, pointerEvents: 'none' }}>
          {graph.isDragonflyPlus && (planeFilter === 'ALL' || planeFilter === 'EW') ? (
            <>
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(15,118,110,0.92)', color: '#FFFFFF' }}>
                GLOBAL ALL-TO-ALL · {effectiveTopologyPlan.dfGlobalOpticalTrunksTotal.toLocaleString()} SMF Trunks (0 L3)
              </div>
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(2,132,199,0.9)', color: '#FFFFFF' }}>
                CELL L2 · Local Spines ({effectiveTopologyPlan.ewSpineTotal})
              </div>
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(216,82,43,0.9)', color: '#FFFFFF' }}>
                CELL L1 · Local Leaves ({effectiveTopologyPlan.ewLeafTotal})
              </div>
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(71,85,105,0.88)', color: '#FFFFFF' }}>
                TIER 0 · {effectiveTopologyPlan.units.length} DF+ Cells ({effectiveTopologyPlan.totalGpus.toLocaleString()} GPUs)
              </div>
            </>
          ) : (
            <>
              {graph.ewTierCount === 3 && (planeFilter === 'ALL' || planeFilter === 'EW') && (
                <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(124,45,18,0.9)', color: '#FFFFFF' }}>
                  TIER 3 · L3 Super-Spine ({effectiveTopologyPlan.ewSuperSpineTotal})
                </div>
              )}
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(2,132,199,0.9)', color: '#FFFFFF' }}>
                TIER 2 · L2 Spine ({effectiveTopologyPlan.ewSpineTotal} EW)
              </div>
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(216,82,43,0.9)', color: '#FFFFFF' }}>
                TIER 1 · L1 Leaf ({effectiveTopologyPlan.ewLeafTotal} EW)
              </div>
              <div className="mono-tag" style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 7px', borderRadius: 6, background: 'rgba(71,85,105,0.88)', color: '#FFFFFF' }}>
                TIER 0 · {effectiveTopologyPlan.units.length} Units ({effectiveTopologyPlan.totalGpus.toLocaleString()} GPUs)
              </div>
            </>
          )}
          </div>
          )}
        </div>

        {/* FLOATING BOTTOM SELECTION HUD BAR (FULL DETAILS WITHOUT TAKING HALF THE SCREEN!) */}
        {selectedNode && (
          <div
            style={{
              position: 'absolute',
              left: 12,
              right: inspectorOpen ? 390 : 12,
              bottom: 12,
              background: 'rgba(255, 255, 255, 0.95)',
              border: '1px solid var(--anvaya-border)',
              borderRadius: 10,
              padding: '8px 12px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
              zIndex: 15,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.2, fontWeight: 700 }}>
                {selectedNode.label} — {selectedNode.roleTitle}
              </div>
              <div style={{ fontSize: 10.8, opacity: 0.82 }}>
                {failureSimActive && failureResult
                  ? `${failureResult.verdictHeadline} · Offline Links: ${failureResult.offlineLinkIds.length} · Surviving: ${failureResult.survivingBackupLinkIds.length}`
                  : tracedPath
                    ? `${tracedPath.totalHops} Hops (~${tracedPath.totalLatencyUs} µs) · ${selectedNode.hardwareSpec}`
                    : selectedNode.hardwareSpec}
              </div>
            </div>
            <button
              type="button"
              className="shell-btn primary"
              style={{ padding: '4px 10px', fontSize: 10.6 }}
              onClick={() => setInspectorOpen((o) => !o)}
            >
              {inspectorOpen ? 'Close Details' : '🔍 Hop Table & Controls'}
            </button>
          </div>
        )}

        {/* COLLAPSIBLE RIGHT SLIDE-OVER INSPECTOR DRAWER */}
        {inspectorOpen && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              bottom: 10,
              width: 'min(370px, calc(100vw - 24px))',
              background: 'rgba(255, 255, 255, 0.97)',
              border: '1px solid var(--anvaya-border)',
              borderRadius: 12,
              boxShadow: '0 8px 28px rgba(0,0,0,0.14)',
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              padding: 12,
              gap: 10,
              zIndex: 20,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>Logical Fabric Inspector</strong>
              <button type="button" className="shell-btn" style={{ padding: '2px 8px', fontSize: 10.6 }} onClick={() => setInspectorOpen(false)}>
                ✕ Close
              </button>
            </div>

            <div className="intake-form-grid" style={{ gap: 6 }}>
              <label className="intake-field">
                <span>Host Speed / Breakout</span>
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
                    onUpdateNetworkDesign({ interconnectMedia: e.target.value as InterconnectMediaType })
                  }
                >
                  <option value="auto_reach_hybrid">Auto-Reach Hybrid</option>
                  <option value="dac_copper_short">DAC Copper + Optical</option>
                  <option value="osfp_dr8_optical">100% SMF Optical</option>
                </select>
              </label>
            </div>

            {failureSimActive && failureResult && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: `1px solid ${failureResult.verdictSeverity === 'critical' ? '#DC2626' : failureResult.verdictSeverity === 'degraded' ? '#F59E0B' : '#16A34A'}`,
                  background: failureResult.verdictSeverity === 'critical' ? '#FEF2F2' : failureResult.verdictSeverity === 'degraded' ? '#FFFBEB' : '#F0FDF4',
                  fontSize: 11.2,
                  display: 'grid',
                  gap: 5,
                }}
              >
                <strong>⚡ {failureResult.failedNodeLabel} Offline</strong>
                <div style={{ fontWeight: 700 }}>{failureResult.verdictHeadline}</div>
                <div>{failureResult.engineeringExplanation}</div>
              </div>
            )}

            {!failureSimActive && tracedPath && (
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12 }}>Hop-by-Hop Trace</strong>
                  <span className="mono-tag" style={{ fontSize: 10.2, fontWeight: 700, color: 'var(--anvaya-accent)' }}>
                    {tracedPath.totalHops} Hops · ~{tracedPath.totalLatencyUs} µs
                  </span>
                </div>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Segment</th>
                      <th>Len / Medium</th>
                      <th>µs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tracedPath.hops.map((h) => (
                      <tr key={h.hopIndex}>
                        <td className="mono-tag">{h.hopIndex}</td>
                        <td style={{ fontSize: 10.4 }}>
                          <strong>{h.fromLabel} → {h.toLabel}</strong>
                          <div style={{ fontSize: 9.6, opacity: 0.78 }}>{h.switchSideSku}</div>
                        </td>
                        <td className="mono-tag" style={{ fontSize: 9.8 }}>
                          {h.standardLengthM}m · {h.mediumLabel.split(' ')[0]}
                        </td>
                        <td className="mono-tag">{h.hopLatencyUs}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

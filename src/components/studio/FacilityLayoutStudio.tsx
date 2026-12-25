import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from '../../workflow/computeStorageEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  type NetworkFabricDesignInput,
} from '../../workflow/networkFabricEngine';
import {
  autoArrangeFacilityRacks,
  createDefaultPhysicalFacilityModel,
  DC_TILE_GRID_M,
  designRightSizedMdcContainers,
  ensureFullRackSpecs,
  evaluateMdcLandPlan,
  evaluatePhysicalFacility,
  getEffectiveRackFootprintM,
  MDC_MODULE_CATALOG,
  resolveEffectiveCduTopology,
  resolveEffectiveTrailerClass,
  resolveFloorCduRackCount,
  TRAILER_COMPATIBILITY_CATALOG,
  validateRackDrop,
  type CableRoutingPathMode,
  type CduDeploymentTopology,
  type FacilityEnclosureMode,
  type FacilityObstruction,
  type FacilityRackType,
  type FacilityZoneId,
  type HallRackPattern,
  type InRackSwitchMountingMode,
  type MdcModuleSizeId,
  type PhysicalFacilityModel,
  type PlacedFacilityRack,
  type TrailerClassId,
} from '../../workflow/physicalFacilityModel';
import {
  downloadCadBlueprintPng4K,
  downloadCadBlueprintVectorSvg,
  type CadBlueprintMetadata,
} from '../../platform/export/cadBlueprintExporter';
import type { ClusterTopologyPlan } from '../../workflow/clusterTopologyEngine';
import type { DealBrandingAndIdentity } from '../../workflow/dealBrandingAndRosterStore';
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface FacilityLayoutStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
  topologyPlan?: ClusterTopologyPlan;
  dealBranding?: DealBrandingAndIdentity;
  externalSubView?: 'rack_floor' | 'mdc_land';
  isFullScreen?: boolean;
  onOpenFullScreen2d?: () => void;
  onCloseFullScreen?: () => void;
  onLaunch3dWalkthrough?: () => void;
  onUpdateFacility: (
    patchOrUpdater:
      | Partial<PhysicalFacilityModel>
      | ((prev: PhysicalFacilityModel) => PhysicalFacilityModel),
    changeNote?: string
  ) => void;
  onSyncNetworkSwitchCooling?: (cooling: 'dlc_liquid' | 'ac_air') => void;
  onHandoffToMdcSpecialist?: () => void;
}

const RACK_COLORS: Record<
  FacilityRackType,
  { fill: string; stroke: string; ink: string; short: string }
> = {
  compute_dlc: { fill: '#FFF7ED', stroke: '#D8522B', ink: '#9A3412', short: 'DLC Compute (0.9m)' },
  network_switch: { fill: '#E0F2FE', stroke: '#0284C7', ink: '#075985', short: 'Network (0.8m)' },
  storage_ac: { fill: '#F3E8FF', stroke: '#7C3AED', ink: '#6B21A8', short: 'Storage (0.8m)' },
  cdu_cooling: { fill: '#DCFCE7', stroke: '#15803D', ink: '#166534', short: 'Floor CDU (0.9m)' },
  mmr_border: { fill: '#FEF3C7', stroke: '#D97706', ink: '#92400E', short: 'MMR (0.6m)' },
  pac_crah: { fill: '#CFFAFE', stroke: '#0891B2', ink: '#155E75', short: 'Perimeter PAC (2.2m)' },
};

const OBS_COLORS: Record<FacilityObstruction['kind'], { fill: string; stroke: string; label: string }> = {
  pillar: { fill: '#334155', stroke: '#0F172A', label: 'Structural Pillar' },
  freight_door: { fill: '#DBEAFE', stroke: '#1D4ED8', label: 'Freight Door' },
  riser_shaft: { fill: '#FCE7F3', stroke: '#BE185D', label: 'Riser Shaft' },
  mep_panel: { fill: '#FEF9C3', stroke: '#A16207', label: 'MEP Panel' },
  keepout: { fill: '#FEE2E2', stroke: '#B91C1C', label: 'Keep-Out Zone' },
};

function cloneFacilitySnap(m: PhysicalFacilityModel): PhysicalFacilityModel {
  return JSON.parse(JSON.stringify(m)) as PhysicalFacilityModel;
}

function compactRackLabel(r: PlacedFacilityRack): string {
  if (r.label.startsWith('EXP-')) return r.label.replace('EXP-0', 'E').replace('EXP-', 'E');
  if (r.label.startsWith('NET-')) return r.label.replace('NET-', 'N');
  if (r.label.startsWith('STG-')) return r.label.replace('STG-', 'S');
  if (r.label === 'MMR-01') return 'MMR';
  return r.label;
}

export const FacilityLayoutStudio: React.FC<FacilityLayoutStudioProps> = ({
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  playbook,
  topologyPlan,
  dealBranding,
  externalSubView,
  isFullScreen = false,
  onOpenFullScreen2d,
  onCloseFullScreen,
  onLaunch3dWalkthrough,
  onUpdateFacility,
  onSyncNetworkSwitchCooling,
  onHandoffToMdcSpecialist,
}) => {
  const fac = useMemo(() => {
    const raw = physicalFacility ?? createDefaultPhysicalFacilityModel(playbook);
    return {
      ...raw,
      rackSpecs: ensureFullRackSpecs(raw.rackSpecs),
    };
  }, [physicalFacility, playbook]);

  const csIn = useMemo(
    () => computeDesign ?? createDefaultComputeStorageInput(strategyPhysics),
    [computeDesign, strategyPhysics]
  );
  const netIn = useMemo(
    () => networkDesign ?? createDefaultNetworkFabricInput(strategyPhysics),
    [networkDesign, strategyPhysics]
  );

  const cs = useMemo(
    () => evaluateComputeStorageDesign(strategyPhysics, csIn, intakeLedger),
    [strategyPhysics, csIn, intakeLedger]
  );
  const net = useMemo(
    () => evaluateNetworkFabricDesign(strategyPhysics, csIn, netIn, intakeLedger, fac, playbook),
    [strategyPhysics, csIn, netIn, intakeLedger, fac, playbook]
  );

  const cduTopology = resolveEffectiveCduTopology(fac, playbook);
  const maxTrailerClass = resolveEffectiveTrailerClass(fac, playbook);
  const floorCduCount = resolveFloorCduRackCount(cs.totalComputeRacks, cduTopology);
  const isMdc =
    fac.enclosureMode === 'mdc_isolated_containers' ||
    fac.enclosureMode === 'mdc_mated_multi_module';
  const separateAcZone = fac.enclosureMode === 'bnm_separate_dlc_ac' || isMdc;
  const switchesAirCooled =
    (netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' || separateAcZone;
  const acHallItKw = cs.totalStorageItKw + (switchesAirCooled ? net.totalNetworkPowerKw : 0);

  const mdcContainerPlan = useMemo(
    () =>
      isMdc
        ? designRightSizedMdcContainers({
            facility: fac,
            computeRackCount: cs.totalComputeRacks,
            storageRackCount: cs.totalStorageRacks,
            networkRackCount: net.networkRackCount,
            floorCduCount,
            acHallItKw,
            switchesAirCooled,
            playbook,
          })
        : null,
    [
      isMdc,
      fac,
      cs.totalComputeRacks,
      cs.totalStorageRacks,
      net.networkRackCount,
      floorCduCount,
      acHallItKw,
      switchesAirCooled,
      playbook,
    ]
  );

  const effectiveRacks: PlacedFacilityRack[] = useMemo(() => {
    if (fac.placedRacks.length > 0) return fac.placedRacks;
    return autoArrangeFacilityRacks({
      facility: fac,
      computeRackCount: cs.totalComputeRacks,
      storageRackCount: cs.totalStorageRacks,
      networkRackCount: net.networkRackCount,
      cduRackCount: floorCduCount,
      acHallItKw,
      switchesAirCooled,
      spinePlacement: netIn.spinePlacement,
      playbook,
    });
  }, [
    fac,
    cs.totalComputeRacks,
    cs.totalStorageRacks,
    net.networkRackCount,
    floorCduCount,
    acHallItKw,
    switchesAirCooled,
    netIn.spinePlacement,
    playbook,
  ]);

  const effectiveFac = useMemo(
    () => (fac.placedRacks.length > 0 ? fac : { ...fac, placedRacks: effectiveRacks }),
    [fac, effectiveRacks]
  );

  const evalRes = useMemo(
    () => evaluatePhysicalFacility({ facility: effectiveFac, playbook }),
    [effectiveFac, playbook]
  );

  const mdcLandEval = useMemo(
    () =>
      evaluateMdcLandPlan({
        mdcLand: fac.mdcLand,
        targetFacilityMw: intakeLedger?.totalFacilityMw || 10,
        acSupportLoadKw: acHallItKw,
      }),
    [fac.mdcLand, intakeLedger?.totalFacilityMw, acHallItKw]
  );

  const [subView, setSubView] = useState<'rack_floor' | 'mdc_land'>('rack_floor');
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [showClearanceZones, setShowClearanceZones] = useState<boolean>(true);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState<boolean>(false);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(!isFullScreen);
  const [exportingCad, setExportingCad] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<'none' | 'design' | 'export'>('none');
  const panDragRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number; active: boolean } | null>(null);

  useEffect(() => {
    if (externalSubView) {
      setSubView(externalSubView);
    }
  }, [externalSubView]);
  const [showSiteGates, setShowSiteGates] = useState<boolean>(false);
  const [showRackSpecsEditor, setShowRackSpecsEditor] = useState<boolean>(false);
  const [interactionMode, setInteractionMode] = useState<'pan' | 'move_racks'>('pan');

  // Zoom Engine: `fitMode = true` fits the entire single/dual hall or MDC campus cleanly inside viewport!
  // Zoom scale supports 25% .. 300% via `- / + / Fit`, pinch-to-zoom, and Cmd/Ctrl+Wheel!
  const [fitMode, setFitMode] = useState<boolean>(true);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [viewportWidthPx, setViewportWidthPx] = useState<number>(920);
  const [dropWarning, setDropWarning] = useState<string | null>(null);

  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(100);

  useEffect(() => {
    const measure = () => {
      if (canvasScrollRef.current) {
        setViewportWidthPx(Math.max(320, canvasScrollRef.current.clientWidth - 20));
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isFullScreen, subView]);

  // 20-Step Undo / Redo History Stack
  const [undoStack, setUndoStack] = useState<PhysicalFacilityModel[]>([]);
  const [redoStack, setRedoStack] = useState<PhysicalFacilityModel[]>([]);

  const pushUndoSnapshot = useCallback((snap: PhysicalFacilityModel) => {
    setUndoStack((prev) => [...prev.slice(-19), cloneFacilitySnap(snap)]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previousState = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-19), cloneFacilitySnap(effectiveFac)]);
      onUpdateFacility(() => previousState, 'Undo 2D layout change');
      return prev.slice(0, -1);
    });
  }, [effectiveFac, onUpdateFacility]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const nextState = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-19), cloneFacilitySnap(effectiveFac)]);
      onUpdateFacility(() => nextState, 'Redo 2D layout change');
      return prev.slice(0, -1);
    });
  }, [effectiveFac, onUpdateFacility]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen && onCloseFullScreen) {
        onCloseFullScreen();
        return;
      }
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.shiftKey) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      } else if (undoStack.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo, isFullScreen, onCloseFullScreen, redoStack.length, undoStack.length]);

  const [calibrating, setCalibrating] = useState<boolean>(false);
  const [calPts, setCalPts] = useState<Array<{ xPx: number; yPx: number }>>([]);
  const [calRealMeters, setCalRealMeters] = useState<number>(24);

  const [newObsKind, setNewObsKind] = useState<FacilityObstruction['kind']>('pillar');
  const [newObsZone, setNewObsZone] = useState<FacilityZoneId>('dlc_hall');

  const svgRef = useRef<SVGSVGElement>(null);
  const landSvgRef = useRef<SVGSVGElement>(null);
  const [draggingRackId, setDraggingRackId] = useState<string | null>(null);
  const dragPreSnapshotRef = useRef<PhysicalFacilityModel | null>(null);
  const dragOffsetRef = useRef<{ dxM: number; dyM: number }>({ dxM: 0, dyM: 0 });

  // Fixed high-resolution internal SVG coordinate system (24 world-units per meter);
  // Zoom scales rendered CSS width/height smoothly without recalculating layout geometry!
  const worldPxPerM = 24;
  const padPx = 28;
  const corridorGapPx = separateAcZone && !isMdc ? 74 : 0;

  let viewW = 720;
  let viewH = 400;
  const dlcOriginX = padPx;
  const dlcOriginY = padPx + 22;
  let acOriginX = padPx + fac.dlcHall.lengthM * worldPxPerM + corridorGapPx;
  const acOriginY = padPx + 22;

  if (isMdc && mdcContainerPlan) {
    let maxX = 14;
    let maxY = 10;
    mdcContainerPlan.modules.forEach((m) => {
      maxX = Math.max(maxX, m.canvasXM + m.lengthM);
      maxY = Math.max(maxY, m.canvasYM + m.widthM);
    });
    viewW = Math.max(660, padPx * 2 + Math.ceil(maxX * worldPxPerM) + 20);
    viewH = Math.max(360, padPx * 2 + Math.ceil(maxY * worldPxPerM) + 44);
    acOriginX = dlcOriginX;
  } else {
    const dlcW = fac.dlcHall.lengthM * worldPxPerM;
    const dlcH = fac.dlcHall.widthM * worldPxPerM;
    const acW = separateAcZone ? fac.acHall.lengthM * worldPxPerM : 0;
    const acH = separateAcZone ? fac.acHall.widthM * worldPxPerM : 0;
    viewW = Math.max(660, padPx * 2 + dlcW + corridorGapPx + acW);
    viewH = Math.max(360, padPx * 2 + Math.max(dlcH, acH) + 44);
  }

  const fitZoomPct = Math.max(
    25,
    Math.min(180, Math.floor((viewportWidthPx / Math.max(1, viewW)) * 100))
  );
  const effectiveZoomPct = fitMode ? fitZoomPct : zoomPct;
  const renderedSvgW = Math.max(300, Math.round(viewW * (effectiveZoomPct / 100)));
  const renderedSvgH = Math.max(180, Math.round(viewH * (effectiveZoomPct / 100)));

  const adjustZoom = (delta: number) => {
    const base = fitMode ? fitZoomPct : zoomPct;
    const next = Math.max(25, Math.min(300, Math.round(base + delta)));
    setFitMode(false);
    setZoomPct(next);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      adjustZoom(e.deltaY < 0 ? 15 : -15);
    }
  };

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.max(10, Math.hypot(dx, dy));
      pinchStartZoomRef.current = effectiveZoomPct;
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.max(10, Math.hypot(dx, dy));
      const ratio = dist / pinchStartDistRef.current;
      const next = Math.max(25, Math.min(300, Math.round(pinchStartZoomRef.current * ratio)));
      setFitMode(false);
      setZoomPct(next);
    }
  };

  const handleCanvasTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const selectedRack = useMemo(
    () => effectiveRacks.find((r) => r.rackId === selectedRackId) ?? null,
    [effectiveRacks, selectedRackId]
  );

  const commitAutoArrange = (
    overridePatch?: Partial<PhysicalFacilityModel>,
    note?: string,
    overrideSwitchesAc?: boolean
  ) => {
    pushUndoSnapshot(effectiveFac);
    setDropWarning(null);
    onUpdateFacility((prev) => {
      const merged: PhysicalFacilityModel = {
        ...prev,
        rackSpecs: ensureFullRackSpecs(prev.rackSpecs),
        ...(overridePatch || {}),
      };
      const nextCduTop = resolveEffectiveCduTopology(merged, playbook);
      const nextFloorCdu = resolveFloorCduRackCount(cs.totalComputeRacks, nextCduTop);
      const nextSepAc =
        merged.enclosureMode === 'bnm_separate_dlc_ac' ||
        merged.enclosureMode === 'mdc_isolated_containers' ||
        merged.enclosureMode === 'mdc_mated_multi_module';
      const nextSwAc =
        overrideSwitchesAc !== undefined
          ? overrideSwitchesAc
          : (netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' || nextSepAc;

      const arranged = autoArrangeFacilityRacks({
        facility: merged,
        computeRackCount: cs.totalComputeRacks,
        storageRackCount: cs.totalStorageRacks,
        networkRackCount: net.networkRackCount,
        cduRackCount: nextFloorCdu,
        acHallItKw: cs.totalStorageItKw + (nextSwAc ? net.totalNetworkPowerKw : 0),
        switchesAirCooled: nextSwAc,
        spinePlacement: netIn.spinePlacement,
        playbook,
      });
      return {
        ...merged,
        placedRacks: arranged,
        hasManualRackPlacements: false,
      };
    }, note);
  };

  const handleBlueprintUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        pushUndoSnapshot(effectiveFac);
        const defaultMPerPx = fac.dlcHall.lengthM / Math.max(100, img.naturalWidth);
        onUpdateFacility(
          {
            layoutBasis: 'customer_blueprint',
            hallBlueprintUnderlay: {
              fileName: file.name,
              dataUrl,
              imageWidthPx: img.naturalWidth,
              imageHeightPx: img.naturalHeight,
              metersPerPixel: Number(defaultMPerPx.toFixed(5)),
              opacity: 0.42,
              calibratedAt: new Date().toISOString(),
            },
          },
          `Uploaded customer hall blueprint (${file.name})`
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const getSvgWorldPoint = (e: React.PointerEvent<SVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = viewW / Math.max(1, rect.width);
    const scaleY = viewH / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!calibrating) return;
    const pt = getSvgWorldPoint(e);
    const nextPts = [...calPts, { xPx: pt.x, yPx: pt.y }];
    if (nextPts.length >= 2) {
      pushUndoSnapshot(effectiveFac);
      const dx = nextPts[1].xPx - nextPts[0].xPx;
      const dy = nextPts[1].yPx - nextPts[0].yPx;
      const distPx = Math.max(10, Math.hypot(dx, dy));
      const dlcW = fac.dlcHall.lengthM * worldPxPerM;
      const dlcH = fac.dlcHall.widthM * worldPxPerM;
      const newLenM = Number(Math.max(8, (dlcW / distPx) * calRealMeters).toFixed(1));
      const newWidM = Number(Math.max(6, (dlcH / distPx) * calRealMeters).toFixed(1));
      setCalPts([]);
      setCalibrating(false);
      onUpdateFacility(
        (prev) => ({
          ...prev,
          layoutBasis: 'customer_blueprint',
          dlcHall: { ...prev.dlcHall, lengthM: newLenM, widthM: newWidM },
          hallBlueprintUnderlay: prev.hallBlueprintUnderlay
            ? {
                ...prev.hallBlueprintUnderlay,
                metersPerPixel: Number((calRealMeters / distPx).toFixed(5)),
                calibratedAt: new Date().toISOString(),
              }
            : null,
        }),
        `Calibrated blueprint scale (${calRealMeters}m → ${newLenM}m × ${newWidM}m)`
      );
    } else {
      setCalPts(nextPts);
    }
  };

  const handleRackPointerDown = (e: React.PointerEvent<SVGGElement>, rack: PlacedFacilityRack) => {
    if (calibrating) return;
    e.stopPropagation();
    const alreadySelected = selectedRackId === rack.rackId;
    setSelectedRackId(rack.rackId);
    setDropWarning(null);

    // Touch-safe guard: Only initiate dragging if user is in "Move Racks" mode OR grabs an already-selected rack!
    // In "Pan / Scroll" mode, tapping selects the rack cleanly without accidentally nudging it while scrolling!
    if (interactionMode !== 'move_racks' && !alreadySelected) {
      return;
    }

    dragPreSnapshotRef.current = cloneFacilitySnap(effectiveFac);
    const pt = getSvgWorldPoint(e);
    const zoneOriginX = !isMdc && rack.zoneId === 'ac_hall' ? acOriginX : dlcOriginX;
    const zoneOriginY = !isMdc && rack.zoneId === 'ac_hall' ? acOriginY : dlcOriginY;
    dragOffsetRef.current = {
      dxM: (pt.x - zoneOriginX) / worldPxPerM - rack.xM,
      dyM: (pt.y - zoneOriginY) / worldPxPerM - rack.yM,
    };
    setDraggingRackId(rack.rackId);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRackId) return;
    const draggedRack = effectiveRacks.find((r) => r.rackId === draggingRackId);
    if (!draggedRack) return;

    const pt = getSvgWorldPoint(e);
    let targetZone: FacilityZoneId = draggedRack.zoneId;
    let originX = dlcOriginX;
    let originY = dlcOriginY;
    if (!isMdc && separateAcZone) {
      if (pt.x >= acOriginX - 18) {
        targetZone = 'ac_hall';
        originX = acOriginX;
        originY = acOriginY;
      } else {
        targetZone = 'dlc_hall';
      }
    }

    const rawX = Math.max(0, (pt.x - originX) / worldPxPerM - dragOffsetRef.current.dxM);
    const rawY = Math.max(0, (pt.y - originY) / worldPxPerM - dragOffsetRef.current.dyM);

    const check = validateRackDrop({
      facility: effectiveFac,
      rack: draggedRack,
      proposedXM: rawX,
      proposedYM: rawY,
      proposedZoneId: targetZone,
      allRacks: effectiveRacks,
    });

    if (!check.valid) {
      setDropWarning(`Blocked drop for ${draggedRack.label}: ${check.reason}`);
      return;
    }

    setDropWarning(null);
    onUpdateFacility((prev) => {
      const list = prev.placedRacks.length > 0 ? prev.placedRacks : effectiveRacks;
      return {
        ...prev,
        hasManualRackPlacements: true,
        placedRacks: list.map((r) =>
          r.rackId === draggingRackId
            ? { ...r, zoneId: targetZone, xM: check.snappedXM, yM: check.snappedYM }
            : r
        ),
      };
    });
  };

  const handleSvgPointerUp = () => {
    if (draggingRackId) {
      if (dragPreSnapshotRef.current) {
        pushUndoSnapshot(dragPreSnapshotRef.current);
        dragPreSnapshotRef.current = null;
      }
      setDraggingRackId(null);
    }
  };

  const mutateSelectedRack = (patch: Partial<PlacedFacilityRack>, note: string) => {
    if (!selectedRackId) return;
    pushUndoSnapshot(effectiveFac);
    onUpdateFacility((prev) => {
      const list = prev.placedRacks.length > 0 ? prev.placedRacks : effectiveRacks;
      return {
        ...prev,
        hasManualRackPlacements: true,
        placedRacks: list.map((r) => (r.rackId === selectedRackId ? { ...r, ...patch } : r)),
      };
    }, note);
  };

  const addObstruction = () => {
    pushUndoSnapshot(effectiveFac);
    const hall = newObsZone === 'ac_hall' ? fac.acHall : fac.dlcHall;
    const idx = fac.obstructions.length + 1;
    const isPillar = newObsKind === 'pillar';
    const ob: FacilityObstruction = {
      id: `obs-${Date.now()}-${idx}`,
      zoneId: newObsZone,
      kind: newObsKind,
      label: `${OBS_COLORS[newObsKind].label.split(' ')[0]}-${idx}`,
      xM: Number((Math.round((hall.lengthM * 0.35 + (idx % 3) * 2.4) / DC_TILE_GRID_M) * DC_TILE_GRID_M).toFixed(2)),
      yM: Number((Math.round((hall.widthM * 0.35 + (idx % 2) * 2.4) / DC_TILE_GRID_M) * DC_TILE_GRID_M).toFixed(2)),
      widthM: isPillar ? 0.6 : 1.8,
      depthM: isPillar ? 0.6 : 1.2,
    };
    onUpdateFacility(
      (prev) => ({ ...prev, obstructions: [...prev.obstructions, ob] }),
      `Added ${ob.label} obstruction in ${newObsZone}`
    );
  };

  const removeObstruction = (id: string) => {
    pushUndoSnapshot(effectiveFac);
    onUpdateFacility(
      (prev) => ({ ...prev, obstructions: prev.obstructions.filter((o) => o.id !== id) }),
      'Removed floor obstruction'
    );
  };

  const build2dCadMetadata = (): CadBlueprintMetadata => {
    const isLand = subView === 'mdc_land';
    return {
      drawingNumber: isLand ? 'DWG-01B' : 'DWG-01A',
      drawingTitle: isLand
        ? 'MDC Campus Land Master Plan & MEP Utility Yard'
        : isMdc
          ? 'Modular Data Center (MDC) Container & Rack Floor Plan'
          : 'Brick & Mortar Data Hall & Rack Layout Blueprint',
      drawingSubtitle: isLand
        ? 'Plot Setbacks, 6m Fire Loop, MEP Cooling/Power Yard & Admin/Staging Block'
        : '0.6m Tile Grid · Proportional Cabinets · Perimeter PACs & 1.0m Service Aisles',
      wbsCode: 'WBS-3.1',
      clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
      siteLabel: intakeLedger?.locationCity || 'Site TBD',
      modeLabel: fac.enclosureMode.replace(/_/g, ' ').toUpperCase(),
      scaleLabel: isLand ? 'NTS (Plot Envelope)' : `1:50 (${effectiveZoomPct}% View)`,
      statusStamp: evalRes.overflowRackCount === 0 && evalRes.collisionCount === 0 ? 'LOCKED' : 'PROVISIONAL',
      keyMetricsLine1: `${evalRes.fittedDay1Racks}/${evalRes.totalRequiredDay1Racks} IT Racks Fit · ${evalRes.perimeterPacCount} PACs · ${evalRes.floorCduCount} Floor CDUs`,
      keyMetricsLine2: `${evalRes.effectiveSlabLoadKgPerM2.toLocaleString()} kg/m² · ${evalRes.verticalStackAvailableM}m H · ${net.copperSharePct}% Cu / ${net.fiberSharePct}% Fiber`,
      annotations: [
        topologyPlan ? `Cluster Topology: ${topologyPlan.effectiveModeLabel}` : 'Facility Plan',
        `Aisle Clearances: 1.0m Front/Rear · Slab: ${evalRes.effectiveSlabLoadKgPerM2.toLocaleString()} kg/m²`,
      ],
      legendItems: [
        { label: 'DLC Compute Rack (0.9×1.2m)', color: '#D8522B', shape: 'box' },
        { label: 'Network Switch Rack (0.8×1.2m)', color: '#0284C7', shape: 'box' },
        { label: 'Storage Rack (0.8×1.2m)', color: '#7C3AED', shape: 'box' },
        { label: 'Perimeter PAC / CRAH (2.2×1.0m)', color: '#0891B2', shape: 'box' },
        { label: 'MMR Border Rack (0.6×1.0m)', color: '#D97706', shape: 'box' },
        { label: 'Cold/Hot Service Aisle (1.0m)', color: '#38BDF8', shape: 'frame' },
      ],
      branding: dealBranding,
      filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_${isLand ? 'mdc_land_plan' : '2d_hall_blueprint'}`,
    };
  };

  const handleExport2dCad = async (fmt: 'png' | 'svg') => {
    const targetSvg = subView === 'mdc_land' ? landSvgRef.current : svgRef.current;
    if (!targetSvg) return;
    setExportingCad(true);
    try {
      const meta = build2dCadMetadata();
      if (fmt === 'svg') {
        downloadCadBlueprintVectorSvg({ sourceSvg: targetSvg, meta });
      } else {
        await downloadCadBlueprintPng4K({ sourceSvg: targetSvg, meta });
      }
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
        gap: 8,
        background: isFullScreen ? '#FAF8F3' : 'transparent',
      }}
    >
      {/* PINNED STICKY TOP TOOLBAR — ALWAYS VISIBLE (NEVER SCROLLS AWAY!) */}
      <div
        style={{
          position: isFullScreen ? 'sticky' : 'static',
          top: 0,
          zIndex: 25,
          background: '#FFFFFF',
          border: '1px solid var(--anvaya-border)',
          borderRadius: isFullScreen ? 0 : 10,
          padding: '8px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          flexShrink: 0,
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
        }}
      >
        {/* Row 1: Back, View Switcher, Mode Selector, Settings & Specialist */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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

            <div style={{ display: 'inline-flex', gap: 3 }}>
              <button
                type="button"
                className={'shell-btn ' + (subView === 'rack_floor' ? 'primary' : '')}
                style={{ padding: '4px 9px', fontSize: 10.8 }}
                onClick={() => setSubView('rack_floor')}
              >
                📐 2D Hall / Containers
              </button>
              <button
                type="button"
                className={'shell-btn ' + (subView === 'mdc_land' ? 'primary' : '')}
                style={{ padding: '4px 9px', fontSize: 10.8 }}
                onClick={() => setSubView('mdc_land')}
              >
                🗺 MDC Land Optimizer
              </button>
            </div>

            <select
              className="shell-input"
              style={{ padding: '3px 8px', fontSize: 11, maxWidth: 260 }}
              value={fac.enclosureMode}
              onChange={(e) => {
                const nextMode = e.target.value as FacilityEnclosureMode;
                const nextNeedsAc =
                  nextMode === 'bnm_separate_dlc_ac' ||
                  nextMode === 'mdc_isolated_containers' ||
                  nextMode === 'mdc_mated_multi_module';
                if (nextNeedsAc && onSyncNetworkSwitchCooling) {
                  onSyncNetworkSwitchCooling('ac_air');
                }
                commitAutoArrange(
                  { enclosureMode: nextMode },
                  `Switched facility mode to ${nextMode.replace(/_/g, ' ')}`,
                  nextNeedsAc ? true : undefined
                );
                setFitMode(true);
              }}
            >
              <option value="bnm_single_hall">BnM — Single Mixed Hall</option>
              <option value="bnm_separate_dlc_ac">BnM — Separate DLC + AC Halls</option>
              <option value="mdc_isolated_containers">MDC — Isolated Containers (Right-Sized)</option>
              <option value="mdc_mated_multi_module">MDC — Mated Bays + Partition</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', position: 'relative' }}>
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={'shell-btn ' + (openMenu === 'design' || showSettingsDrawer ? 'primary' : '')}
                style={{ padding: '4px 9px', fontSize: 10.5 }}
                onClick={() => setOpenMenu((m) => (m === 'design' ? 'none' : 'design'))}
              >
                ⚙ Design ▾
              </button>
              {openMenu === 'design' && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 4px)',
                    zIndex: 60,
                    minWidth: 205,
                    background: '#FFFFFF',
                    border: '1px solid var(--anvaya-border)',
                    borderRadius: 9,
                    padding: 6,
                    boxShadow: '0 10px 24px rgba(0,0,0,0.14)',
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <button
                    type="button"
                    className="popover-item-btn"
                    onClick={() => {
                      setControlsCollapsed((c) => !c);
                      setOpenMenu('none');
                    }}
                  >
                    <span>{controlsCollapsed ? '▾ Show Zoom, Move & KPIs' : '▴ Hide Zoom, Move & KPIs'}</span>
                  </button>
                  <button
                    type="button"
                    className="popover-item-btn"
                    onClick={() => {
                      setShowSettingsDrawer((s) => !s);
                      setOpenMenu('none');
                    }}
                  >
                    <span>⚙ {showSettingsDrawer ? 'Hide Hall/CDU Settings' : 'Hall / CDU / Trailer Settings'}</span>
                  </button>
                  <button
                    type="button"
                    className="popover-item-btn"
                    onClick={() => {
                      setInteractionMode((m) => (m === 'pan' ? 'move_racks' : 'pan'));
                      setOpenMenu('none');
                    }}
                  >
                    <span>{interactionMode === 'pan' ? '✥ Switch to Move Racks' : '🖐 Switch to Pan Mode'}</span>
                  </button>
                </div>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={'shell-btn ' + (openMenu === 'export' ? 'primary' : '')}
                style={{ padding: '4px 9px', fontSize: 10.5 }}
                disabled={exportingCad}
                onClick={() => setOpenMenu((m) => (m === 'export' ? 'none' : 'export'))}
              >
                {exportingCad ? '⏳ 4K…' : '⬇ Export ▾'}
              </button>
              {openMenu === 'export' && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 4px)',
                    zIndex: 60,
                    minWidth: 185,
                    background: '#FFFFFF',
                    border: '1px solid var(--anvaya-border)',
                    borderRadius: 9,
                    padding: 6,
                    boxShadow: '0 10px 24px rgba(0,0,0,0.14)',
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <button
                    type="button"
                    className="popover-item-btn"
                    onClick={() => {
                      setOpenMenu('none');
                      void handleExport2dCad('png');
                    }}
                  >
                    <span>🖼 4K CAD Blueprint PNG</span>
                  </button>
                  <button
                    type="button"
                    className="popover-item-btn"
                    onClick={() => {
                      setOpenMenu('none');
                      void handleExport2dCad('svg');
                    }}
                  >
                    <span>📐 Vector CAD Sheet SVG</span>
                  </button>
                </div>
              )}
            </div>

            {!isFullScreen && onOpenFullScreen2d && (
              <button
                type="button"
                className="shell-btn primary"
                style={{ padding: '4px 9px', fontSize: 10.5 }}
                onClick={onOpenFullScreen2d}
              >
                ⛶ Full-Screen
              </button>
            )}
            {isFullScreen && onLaunch3dWalkthrough && (
              <button
                type="button"
                className="shell-btn primary"
                style={{ padding: '4px 9px', fontSize: 10.5 }}
                onClick={onLaunch3dWalkthrough}
              >
                🏢 3D View
              </button>
            )}
            {isFullScreen && onHandoffToMdcSpecialist && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '4px 8px', fontSize: 10.4 }}
                onClick={onHandoffToMdcSpecialist}
              >
                🎙 Siddharth
              </button>
            )}
          </div>
        </div>

        {/* Row 2 (Only in 2D Canvas View): Always-Visible Zoom (- / % / + / Fit), Pan vs Move, Undo/Redo, Auto-Refit */}
        {subView === 'rack_floor' && !controlsCollapsed && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', paddingTop: 5, borderTop: '1px solid #F1EFE9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              {/* Zoom In / Zoom Out / Fit to Screen */}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 7, padding: '1px 3px', background: '#FAF8F3' }}>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '2px 7px', fontSize: 12, fontWeight: 700, border: 'none' }}
                  title="Zoom Out"
                  onClick={() => adjustZoom(-20)}
                >
                  −
                </button>
                <span className="mono-tag" style={{ fontSize: 10.4, fontWeight: 700, minWidth: 42, textAlign: 'center' }}>
                  {effectiveZoomPct}%
                </span>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '2px 7px', fontSize: 12, fontWeight: 700, border: 'none' }}
                  title="Zoom In"
                  onClick={() => adjustZoom(20)}
                >
                  +
                </button>
                <button
                  type="button"
                  className={'shell-btn ' + (fitMode ? 'primary' : '')}
                  style={{ padding: '2px 7px', fontSize: 10.2, border: 'none' }}
                  title="Fit entire floor plan cleanly to screen"
                  onClick={() => setFitMode(true)}
                >
                  ⊡ Fit
                </button>
              </div>

              {/* Touch-Safe Pan/Scroll vs Move Racks Toggle */}
              <div style={{ display: 'inline-flex', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 7, padding: 1 }}>
                <button
                  type="button"
                  className={'shell-btn ' + (interactionMode === 'pan' ? 'primary' : '')}
                  style={{ padding: '2px 8px', fontSize: 10.4, border: 'none' }}
                  title="Scroll & pan canvas freely without accidentally nudging racks"
                  onClick={() => setInteractionMode('pan')}
                >
                  🖐 Pan / Scroll
                </button>
                <button
                  type="button"
                  className={'shell-btn ' + (interactionMode === 'move_racks' ? 'accent' : '')}
                  style={{ padding: '2px 8px', fontSize: 10.4, border: 'none' }}
                  title="Drag any rack onto the 0.6m DC tile grid"
                  onClick={() => setInteractionMode('move_racks')}
                >
                  ✥ Move Racks
                </button>
              </div>

              {/* Always-Reachable Undo / Redo */}
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                disabled={undoStack.length === 0}
                onClick={handleUndo}
              >
                ↶ Undo ({undoStack.length})
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                disabled={redoStack.length === 0}
                onClick={handleRedo}
              >
                ↷ Redo ({redoStack.length})
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                onClick={() => commitAutoArrange(undefined, 'Auto-refitted all racks & perimeter PACs cleanly')}
              >
                ⚡ Auto-Refit
              </button>
              {fac.phase2GrowthRacks > 0 && (
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '3px 8px', fontSize: 10.4 }}
                  title="Remove saved Day-2 EXP expansion shells from floor plan"
                  onClick={() => commitAutoArrange({ phase2GrowthRacks: 0 }, 'Cleared Day-2 expansion shells')}
                >
                  ✕ Clear {fac.phase2GrowthRacks} EXP
                </button>
              )}
              <button
                type="button"
                className={'shell-btn ' + (showClearanceZones ? 'primary' : '')}
                style={{ padding: '3px 8px', fontSize: 10.2 }}
                onClick={() => setShowClearanceZones((s) => !s)}
              >
                {showClearanceZones ? '✓ 1m Aisles' : '1m Aisles'}
              </button>
              {!isMdc && (
                <label className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.2, cursor: 'pointer' }}>
                  📤 Blueprint
                  <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleBlueprintUpload} />
                </label>
              )}
              {!isMdc && fac.hallBlueprintUnderlay && (
                <button
                  type="button"
                  className={'shell-btn ' + (calibrating ? 'accent' : '')}
                  style={{ padding: '3px 8px', fontSize: 10.2 }}
                  onClick={() => {
                    setCalibrating((c) => !c);
                    setCalPts([]);
                  }}
                >
                  {calibrating ? `📏 Pt ${calPts.length + 1}/2` : '📏 Scale'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SCROLLABLE WORKSPACE BODY */}
      <div style={{ flex: isFullScreen ? 1 : undefined, minHeight: 0, overflowY: isFullScreen ? 'auto' : 'visible', display: 'grid', gap: 10, padding: isFullScreen ? '0 12px 16px' : 0 }}>
        {/* Compact Status KPI Strip (collapsible to maximize blueprint real estate!) */}
        {!controlsCollapsed && (
        <div className="studio-kpi-strip">
          <div className="studio-kpi-box">
            <span className="mono-tag">FLOOR FIT &amp; PERIMETER PACs</span>
            <strong style={{ color: evalRes.overflowRackCount > 0 || evalRes.collisionCount > 0 ? '#B91C1C' : '#166534' }}>
              {evalRes.fittedDay1Racks} / {evalRes.totalRequiredDay1Racks} IT Fit · {evalRes.collisionCount} Overlaps
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              {evalRes.perimeterPacCount} Perimeter PACs · {evalRes.floorCduCount} Floor CDUs ({cduTopology.replace(/_/g, ' ')})
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">{isMdc ? 'RIGHT-SIZED MDC MODULES' : 'HALL / ZONE ENVELOPE'}</span>
            <strong>
              {isMdc && mdcContainerPlan
                ? `${mdcContainerPlan.dlcModuleCount} DLC + ${mdcContainerPlan.acModuleCount} AC Mods`
                : `${evalRes.dlcHallAreaM2} m² DLC${evalRes.acHallAreaM2 > 0 ? ` + ${evalRes.acHallAreaM2} m² AC` : ''}`}
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              {isMdc && mdcContainerPlan
                ? `${mdcContainerPlan.matedLengthM}m max shell · ${TRAILER_COMPATIBILITY_CATALOG[maxTrailerClass].shortLabel}`
                : evalRes.effectiveInterZoneBridgeMeters > 0
                  ? `Inter-hall corridor: ${evalRes.effectiveInterZoneBridgeMeters} m`
                  : 'Single continuous hall'}
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">SLAB LOAD &amp; CLEAR HEIGHT</span>
            <strong>
              {evalRes.effectiveSlabLoadKgPerM2.toLocaleString()} kg/m² · {evalRes.verticalStackAvailableM}m H
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              Stack needed: {evalRes.verticalStackRequiredM}m · Lift: {evalRes.freightLiftOk ? 'OK' : 'CHECK'}
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">CABLING &amp; SWITCH MOUNT</span>
            <strong>
              {evalRes.inRackImpact.l1LeafInsideComputeRack
                ? 'In-Rack DLC L1'
                : evalRes.inRackImpact.oobNsInsideComputeRack
                  ? 'In-Rack OOB+NS'
                  : 'Dedicated Racks'}
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, color: 'var(--anvaya-accent)' }}>
              {net.copperSharePct}% Cu / {net.fiberSharePct}% Fiber · {net.totalCableLinearMeters.toLocaleString()} m
            </span>
          </div>
        </div>

        )}

        {/* Collapsible Hall / CDU / Trailer / Obstructions Settings Drawer */}
        {showSettingsDrawer && (
          <div className="visual-panel-card" style={{ gap: 10 }}>
            <strong style={{ fontSize: 13 }}>Facility, CDU, Trailer Class, Hall Dimensions &amp; Obstructions</strong>
            <div className="intake-form-grid">
              <label className="intake-field">
                <span>CDU Topology (Playbook MDC-03)</span>
                <select
                  className="shell-input"
                  value={cduTopology}
                  onChange={(e) =>
                    commitAutoArrange(
                      { cduTopology: e.target.value as CduDeploymentTopology },
                      `Changed CDU topology to ${e.target.value}`
                    )
                  }
                >
                  <option value="integrated_in_rack">Integrated In-Rack CDUs (0 Floor CDUs)</option>
                  <option value="in_row_floor_cdu">In-Row Floor-Standing CDU Racks</option>
                  <option value="centralized_plant_skid">Centralized Plant / Corridor Skid</option>
                </select>
              </label>

              <label className="intake-field">
                <span>In-Rack Switch Mounting (WBS-2.1)</span>
                <select
                  className="shell-input"
                  value={fac.inRackSwitchMode}
                  onChange={(e) =>
                    commitAutoArrange(
                      { inRackSwitchMode: e.target.value as InRackSwitchMountingMode },
                      `Changed in-rack switch mode to ${e.target.value}`
                    )
                  }
                >
                  <option value="dedicated_network_racks">Dedicated Network Racks</option>
                  <option value="in_rack_oob_ns_tor">In-Rack OOB + NS ToR (2U)</option>
                  <option value="in_rack_dlc_l1_leaf">In-Rack DLC L1 Leaf (4U · 1–2m Copper)</option>
                </select>
              </label>

              {isMdc ? (
                <label className="intake-field">
                  <span>Max Road Trailer Class (LAY-06)</span>
                  <select
                    className="shell-input"
                    value={String(maxTrailerClass)}
                    onChange={(e) =>
                      commitAutoArrange(
                        { maxTrailerClass: Number(e.target.value) as TrailerClassId },
                        `Updated MDC trailer cap to Class ${e.target.value}`
                      )
                    }
                  >
                    {([1, 2, 3, 4] as TrailerClassId[]).map((cid) => (
                      <option key={cid} value={String(cid)}>
                        {TRAILER_COMPATIBILITY_CATALOG[cid].label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="intake-field">
                  <span>Auto-Layout Rack Pattern</span>
                  <select
                    className="shell-input"
                    value={fac.rackPattern}
                    onChange={(e) =>
                      commitAutoArrange({ rackPattern: e.target.value as HallRackPattern }, 'Updated rack pattern')
                    }
                  >
                    <option value="parallel_rows">Parallel Hot/Cold Aisles (0.6m Grid)</option>
                    <option value="u_shaped">U-Shaped Pod Layout</option>
                    <option value="l_shaped">L-Shaped Hall Layout</option>
                  </select>
                </label>
              )}

              <label className="intake-field">
                <span>Cable Routing Plane</span>
                <select
                  className="shell-input"
                  value={fac.cableRoutingMode}
                  onChange={(e) =>
                    onUpdateFacility({ cableRoutingMode: e.target.value as CableRoutingPathMode })
                  }
                >
                  <option value="overhead_tray">Overhead Segregated Trays</option>
                  <option value="underfloor_plenum">Under-Floor Plenum</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Day-2 Expansion Shells (EXP · Opt-In)</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  className="shell-input"
                  value={fac.phase2GrowthRacks}
                  onChange={(e) =>
                    commitAutoArrange(
                      { phase2GrowthRacks: Math.max(0, Math.min(24, Number(e.target.value) || 0)) },
                      'Updated expansion shells'
                    )
                  }
                />
              </label>

              {!isMdc && (
                <>
                  <label className="intake-field">
                    <span>DLC Hall L × W (m)</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input type="number" className="shell-input" min={8} max={120} value={fac.dlcHall.lengthM} onChange={(e) => commitAutoArrange({ dlcHall: { ...fac.dlcHall, lengthM: Math.max(8, Number(e.target.value) || 16) } }, 'Resized DLC hall')} />
                      <input type="number" className="shell-input" min={6} max={80} value={fac.dlcHall.widthM} onChange={(e) => commitAutoArrange({ dlcHall: { ...fac.dlcHall, widthM: Math.max(6, Number(e.target.value) || 12) } }, 'Resized DLC hall')} />
                    </div>
                  </label>
                  {separateAcZone && (
                    <>
                      <label className="intake-field">
                        <span>AC Hall L × W (m)</span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <input type="number" className="shell-input" min={6} max={80} value={fac.acHall.lengthM} onChange={(e) => commitAutoArrange({ acHall: { ...fac.acHall, lengthM: Math.max(6, Number(e.target.value) || 12) } }, 'Resized AC hall')} />
                          <input type="number" className="shell-input" min={6} max={60} value={fac.acHall.widthM} onChange={(e) => commitAutoArrange({ acHall: { ...fac.acHall, widthM: Math.max(6, Number(e.target.value) || 12) } }, 'Resized AC hall')} />
                        </div>
                      </label>
                      <label className="intake-field">
                        <span>Inter-Hall Corridor (m)</span>
                        <input type="number" className="shell-input" min={4} max={150} value={fac.interZoneCorridorMeters} onChange={(e) => onUpdateFacility({ interZoneCorridorMeters: Math.max(4, Number(e.target.value) || 15) })} />
                      </label>
                    </>
                  )}
                  <label className="intake-field">
                    <span>Add Pillar / Obstruction</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <select className="shell-input" value={newObsKind} onChange={(e) => setNewObsKind(e.target.value as FacilityObstruction['kind'])}>
                        <option value="pillar">Pillar (0.6×0.6m)</option>
                        <option value="freight_door">Freight Door</option>
                        <option value="riser_shaft">Riser Shaft</option>
                        <option value="mep_panel">MEP Panel</option>
                        <option value="keepout">Keep-Out</option>
                      </select>
                      {separateAcZone && (
                        <select className="shell-input" style={{ width: 68 }} value={newObsZone} onChange={(e) => setNewObsZone(e.target.value as FacilityZoneId)}>
                          <option value="dlc_hall">DLC</option>
                          <option value="ac_hall">AC</option>
                        </select>
                      )}
                      <button type="button" className="shell-btn" onClick={addObstruction}>+ Add</button>
                    </div>
                  </label>
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="shell-btn" style={{ padding: '3px 9px', fontSize: 10.6 }} onClick={() => setShowRackSpecsEditor((s) => !s)}>
                {showRackSpecsEditor ? '▴ Hide Per-Rack Clearances' : '✎ Per-Rack Clearances (LAY-01)'}
              </button>
              <button type="button" className="shell-btn" style={{ padding: '3px 9px', fontSize: 10.6 }} onClick={() => setShowSiteGates((s) => !s)}>
                {showSiteGates ? '▴ Hide Clear-Height & Lift' : '✎ Clear-Height, Raised Floor & Lift'}
              </button>
            </div>

            {showRackSpecsEditor && (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Rack / Cooling Unit Type</th>
                      <th>Width (m)</th>
                      <th>Depth (m)</th>
                      <th>Front (m)</th>
                      <th>Rear (m)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Object.keys(fac.rackSpecs) as FacilityRackType[]).map((rt) => {
                      const sp = fac.rackSpecs[rt];
                      const upd = (patch: Partial<typeof sp>) => {
                        pushUndoSnapshot(effectiveFac);
                        onUpdateFacility(
                          (prev) => ({
                            ...prev,
                            rackSpecs: {
                              ...ensureFullRackSpecs(prev.rackSpecs),
                              [rt]: { ...ensureFullRackSpecs(prev.rackSpecs)[rt], ...patch },
                            },
                          }),
                          `Updated ${sp.displayLabel}`
                        );
                      };
                      return (
                        <tr key={rt}>
                          <td><strong>{sp.displayLabel}</strong></td>
                          <td><input type="number" step={0.1} className="shell-input" style={{ width: 62 }} value={sp.widthM} onChange={(e) => upd({ widthM: Math.max(0.6, Number(e.target.value) || 0.8) })} /></td>
                          <td><input type="number" step={0.1} className="shell-input" style={{ width: 62 }} value={sp.depthM} onChange={(e) => upd({ depthM: Math.max(0.8, Number(e.target.value) || 1.2) })} /></td>
                          <td><input type="number" step={0.1} className="shell-input" style={{ width: 62 }} value={sp.frontClearanceM} onChange={(e) => upd({ frontClearanceM: Math.max(0.2, Number(e.target.value) || 1.0) })} /></td>
                          <td><input type="number" step={0.1} className="shell-input" style={{ width: 62 }} value={sp.rearClearanceM} onChange={(e) => upd({ rearClearanceM: Math.max(0.2, Number(e.target.value) || 1.0) })} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {showSiteGates && (
              <div className="intake-form-grid" style={{ paddingTop: 6, borderTop: '1px dashed var(--anvaya-border)' }}>
                <label className="intake-field">
                  <span>Clear Height (m)</span>
                  <input type="number" step={0.1} className="shell-input" value={fac.dlcHall.clearHeightM} onChange={(e) => onUpdateFacility({ dlcHall: { ...fac.dlcHall, clearHeightM: Number(e.target.value) || 4.2 } })} />
                </label>
                <label className="intake-field">
                  <span>Raised Floor (m)</span>
                  <input type="number" step={0.1} className="shell-input" value={fac.raisedFloorHeightM} onChange={(e) => onUpdateFacility({ raisedFloorHeightM: Math.max(0, Number(e.target.value) || 0) })} />
                </label>
                <label className="intake-field">
                  <span>Floor Level</span>
                  <input type="number" min={0} max={40} className="shell-input" value={fac.floorLevel} onChange={(e) => onUpdateFacility({ floorLevel: Math.max(0, Number(e.target.value) || 0) })} />
                </label>
                <label className="intake-field">
                  <span>Freight Lift (kg)</span>
                  <input type="number" step={200} className="shell-input" value={fac.freightLiftCapacityKg} onChange={(e) => onUpdateFacility({ freightLiftCapacityKg: Number(e.target.value) || 2500 })} />
                </label>
              </div>
            )}
          </div>
        )}

        {/* 2A. 2D INTERACTIVE FLOOR / CONTAINER CANVAS */}
        {subView === 'rack_floor' && (
          <div className="visual-panel-card" style={{ gap: 8 }}>
            {dropWarning && (
              <div style={{ padding: '5px 9px', borderRadius: 7, background: '#FEE2E2', border: '1px solid #FCA5A5', color: '#991B1B', fontSize: 11, fontWeight: 600 }}>
                ⚠ {dropWarning} — Rack remains snapped to last valid 0.6m tile slot.
              </div>
            )}

            {calibrating && (
              <div style={{ padding: '7px 10px', borderRadius: 8, background: '#FFFBEB', border: '1px solid #F59E0B', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.4 }}>
                <span><strong>2-Point Scale Calibration:</strong> Click 2 reference points spanning</span>
                <input type="number" className="shell-input" style={{ width: 72, padding: '2px 6px', fontSize: 11.4 }} min={2} max={200} value={calRealMeters} onChange={(e) => setCalRealMeters(Math.max(2, Number(e.target.value) || 10))} />
                <span>meters ({calPts.length}/2 picked).</span>
              </div>
            )}

            {/* Legend Strip */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 10 }}>
              {(Object.keys(RACK_COLORS) as FacilityRackType[]).map((rt) => {
                if (rt === 'cdu_cooling' && floorCduCount === 0) return null;
                const c = RACK_COLORS[rt];
                return (
                  <span key={rt} className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: c.fill, border: `1.5px solid ${c.stroke}`, display: 'inline-block' }} />
                    {c.short}
                  </span>
                );
              })}
              <span className="mono-tag" style={{ opacity: 0.72 }}>
                | {interactionMode === 'pan' ? '🖐 Pan Mode (Tap rack to inspect; scroll freely)' : '✥ Move Mode (Drag racks onto 0.6m grid)'} · Pinch or −/+ to Zoom
              </span>
            </div>

            {/* TOUCH-SAFE SCROLL & PINCH-ZOOM CANVAS VIEWPORT (NEVER FREEZES!) */}
            <div
              ref={canvasScrollRef}
              onWheel={handleCanvasWheel}
              onTouchStart={handleCanvasTouchStart}
              onTouchMove={handleCanvasTouchMove}
              onTouchEnd={handleCanvasTouchEnd}
              onPointerDown={(e) => {
                if (interactionMode !== 'pan' || draggingRackId || calibrating || e.pointerType === 'touch') return;
                const el = canvasScrollRef.current;
                if (!el) return;
                panDragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  scrollLeft: el.scrollLeft,
                  scrollTop: el.scrollTop,
                  active: true,
                };
              }}
              onPointerMove={(e) => {
                const pd = panDragRef.current;
                const el = canvasScrollRef.current;
                if (!pd || !pd.active || !el) return;
                el.scrollLeft = pd.scrollLeft - (e.clientX - pd.startX);
                el.scrollTop = pd.scrollTop - (e.clientY - pd.startY);
              }}
              onPointerUp={() => {
                if (panDragRef.current) panDragRef.current.active = false;
              }}
              onPointerLeave={() => {
                if (panDragRef.current) panDragRef.current.active = false;
              }}
              style={{
                width: '100%',
                overflow: 'auto',
                WebkitOverflowScrolling: 'touch',
                maxHeight: isFullScreen ? 'calc(100vh - 180px)' : '72vh',
                background: '#FAF8F3',
                borderRadius: 10,
                border: '1px solid var(--anvaya-border)',
                padding: 6,
                cursor: interactionMode === 'pan' && !calibrating ? 'grab' : 'default',
              }}
            >
              <svg
                ref={svgRef}
                width={renderedSvgW}
                height={renderedSvgH}
                viewBox={`0 0 ${viewW} ${viewH}`}
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                style={{
                  display: 'block',
                  margin: fitMode ? '0 auto' : 0,
                  touchAction: draggingRackId ? 'none' : 'pan-x pan-y',
                  cursor: calibrating ? 'crosshair' : draggingRackId ? 'grabbing' : interactionMode === 'move_racks' ? 'grab' : 'default',
                }}
              >
                {isMdc && mdcContainerPlan ? (
                  <g>
                    {mdcContainerPlan.topology === 'isolated' &&
                      (() => {
                        const acMod = mdcContainerPlan.modules.find((m) => m.role === 'ac_support');
                        if (!acMod) return null;
                        const acX = dlcOriginX + acMod.canvasXM * worldPxPerM;
                        const acMidY = dlcOriginY + (acMod.canvasYM + acMod.widthM / 2) * worldPxPerM;
                        return mdcContainerPlan.modules
                          .filter((m) => m.role === 'dlc_compute')
                          .map((dm) => {
                            const x1 = dlcOriginX + (dm.canvasXM + dm.lengthM) * worldPxPerM;
                            const y1 = dlcOriginY + (dm.canvasYM + dm.widthM / 2) * worldPxPerM;
                            return (
                              <g key={`br-${dm.moduleId}`}>
                                <line x1={x1} y1={y1} x2={acX} y2={acMidY} stroke="#0284C7" strokeWidth={3} strokeDasharray="6 3" />
                                <text x={(x1 + acX) / 2} y={(y1 + acMidY) / 2 - 5} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#075985" fontFamily="monospace">
                                  {dm.outdoorBridgeMetersToAc}m IP67 SMF
                                </text>
                              </g>
                            );
                          });
                      })()}

                    {mdcContainerPlan.modules.map((m) => {
                      const mx = dlcOriginX + m.canvasXM * worldPxPerM;
                      const my = dlcOriginY + m.canvasYM * worldPxPerM;
                      const mw = m.lengthM * worldPxPerM;
                      const mh = m.widthM * worldPxPerM;
                      const isAc = m.role === 'ac_support';
                      const isMated = m.topology === 'mated';
                      return (
                        <g key={m.moduleId}>
                          <rect
                            x={mx}
                            y={my}
                            width={mw}
                            height={mh}
                            rx={isMated ? 2 : 5}
                            fill={isAc ? '#F0F9FF' : '#FFFFFF'}
                            stroke={isAc ? '#0284C7' : '#D8522B'}
                            strokeWidth={isMated ? 1.6 : 2.2}
                            strokeDasharray={isMated ? '6 3' : undefined}
                          />
                          {[
                            [mx, my],
                            [mx + mw - 5, my],
                            [mx, my + mh - 5],
                            [mx + mw - 5, my + mh - 5],
                          ].map(([px, py], idx) => (
                            <rect key={idx} x={px} y={py} width={5} height={5} fill="#334155" />
                          ))}
                          <text x={mx + 8} y={my + 12} fontSize={8.6} fontWeight={700} fill={isAc ? '#075985' : '#9A3412'} fontFamily="monospace">
                            {m.label} · {m.trailerShortLabel}
                          </text>
                        </g>
                      );
                    })}

                    {mdcContainerPlan.topology === 'mated' && (
                      <g>
                        <line
                          x1={dlcOriginX}
                          y1={dlcOriginY + mdcContainerPlan.matedDlcWidthM * worldPxPerM}
                          x2={dlcOriginX + mdcContainerPlan.matedLengthM * worldPxPerM}
                          y2={dlcOriginY + mdcContainerPlan.matedDlcWidthM * worldPxPerM}
                          stroke="#0F172A"
                          strokeWidth={4}
                        />
                        <rect
                          x={dlcOriginX + (mdcContainerPlan.matedLengthM * worldPxPerM) / 2 - 115}
                          y={dlcOriginY + mdcContainerPlan.matedDlcWidthM * worldPxPerM - 8}
                          width={230}
                          height={16}
                          rx={8}
                          fill="#0F172A"
                        />
                        <text
                          x={dlcOriginX + (mdcContainerPlan.matedLengthM * worldPxPerM) / 2}
                          y={dlcOriginY + mdcContainerPlan.matedDlcWidthM * worldPxPerM + 3}
                          textAnchor="middle"
                          fontSize={8.4}
                          fontWeight={700}
                          fill="#FFFFFF"
                          fontFamily="monospace"
                        >
                          INSULATED THERMAL PARTITION + SEALED TRAY
                        </text>
                      </g>
                    )}
                  </g>
                ) : (
                  <g>
                    <text x={dlcOriginX} y={dlcOriginY - 7} fontSize={10.4} fontWeight={700} fill="#9A3412" fontFamily="monospace">
                      {separateAcZone ? 'DLC LIQUID HALL' : 'MIXED DATA HALL'} ({fac.dlcHall.lengthM}m × {fac.dlcHall.widthM}m)
                    </text>
                    <rect
                      x={dlcOriginX}
                      y={dlcOriginY}
                      width={fac.dlcHall.lengthM * worldPxPerM}
                      height={fac.dlcHall.widthM * worldPxPerM}
                      rx={6}
                      fill="#FFFFFF"
                      stroke="#D8522B"
                      strokeWidth={2}
                    />
                    {fac.hallBlueprintUnderlay && (
                      <image
                        href={fac.hallBlueprintUnderlay.dataUrl}
                        x={dlcOriginX}
                        y={dlcOriginY}
                        width={fac.dlcHall.lengthM * worldPxPerM}
                        height={fac.dlcHall.widthM * worldPxPerM}
                        opacity={fac.hallBlueprintUnderlay.opacity}
                        preserveAspectRatio="none"
                      />
                    )}
                    {Array.from({ length: Math.floor(fac.dlcHall.lengthM / DC_TILE_GRID_M) }, (_, i) => i + 1).map((t) => (
                      <line key={`dx-${t}`} x1={dlcOriginX + t * DC_TILE_GRID_M * worldPxPerM} y1={dlcOriginY} x2={dlcOriginX + t * DC_TILE_GRID_M * worldPxPerM} y2={dlcOriginY + fac.dlcHall.widthM * worldPxPerM} stroke={t % 2 === 0 ? '#E5E1D6' : '#F3F0E8'} strokeWidth={t % 2 === 0 ? 0.9 : 0.6} />
                    ))}
                    {Array.from({ length: Math.floor(fac.dlcHall.widthM / DC_TILE_GRID_M) }, (_, i) => i + 1).map((t) => (
                      <line key={`dy-${t}`} x1={dlcOriginX} y1={dlcOriginY + t * DC_TILE_GRID_M * worldPxPerM} x2={dlcOriginX + fac.dlcHall.lengthM * worldPxPerM} y2={dlcOriginY + t * DC_TILE_GRID_M * worldPxPerM} stroke={t % 2 === 0 ? '#E5E1D6' : '#F3F0E8'} strokeWidth={t % 2 === 0 ? 0.9 : 0.6} />
                    ))}

                    {separateAcZone && (
                      <g>
                        <line
                          x1={dlcOriginX + fac.dlcHall.lengthM * worldPxPerM}
                          y1={dlcOriginY + (Math.min(fac.dlcHall.widthM, fac.acHall.widthM) * worldPxPerM) / 2}
                          x2={acOriginX}
                          y2={acOriginY + (Math.min(fac.dlcHall.widthM, fac.acHall.widthM) * worldPxPerM) / 2}
                          stroke="#0284C7"
                          strokeWidth={4}
                        />
                        <text
                          x={dlcOriginX + fac.dlcHall.lengthM * worldPxPerM + corridorGapPx / 2}
                          y={dlcOriginY + (Math.min(fac.dlcHall.widthM, fac.acHall.widthM) * worldPxPerM) / 2 - 8}
                          textAnchor="middle"
                          fontSize={8.8}
                          fontWeight={700}
                          fill="#075985"
                          fontFamily="monospace"
                        >
                          {evalRes.effectiveInterZoneBridgeMeters}m Corridor
                        </text>
                        <text x={acOriginX} y={acOriginY - 7} fontSize={10.4} fontWeight={700} fill="#075985" fontFamily="monospace">
                          AC HALL ({fac.acHall.lengthM}m × {fac.acHall.widthM}m)
                        </text>
                        <rect
                          x={acOriginX}
                          y={acOriginY}
                          width={fac.acHall.lengthM * worldPxPerM}
                          height={fac.acHall.widthM * worldPxPerM}
                          rx={6}
                          fill="#F8FAFC"
                          stroke="#0284C7"
                          strokeWidth={2}
                        />
                        {Array.from({ length: Math.floor(fac.acHall.lengthM / DC_TILE_GRID_M) }, (_, i) => i + 1).map((t) => (
                          <line key={`ax-${t}`} x1={acOriginX + t * DC_TILE_GRID_M * worldPxPerM} y1={acOriginY} x2={acOriginX + t * DC_TILE_GRID_M * worldPxPerM} y2={acOriginY + fac.acHall.widthM * worldPxPerM} stroke={t % 2 === 0 ? '#E2E8F0' : '#F1F5F9'} strokeWidth={0.8} />
                        ))}
                      </g>
                    )}
                  </g>
                )}

                {!isMdc &&
                  fac.obstructions.map((ob) => {
                    const ox = (ob.zoneId === 'ac_hall' ? acOriginX : dlcOriginX) + ob.xM * worldPxPerM;
                    const oy = (ob.zoneId === 'ac_hall' ? acOriginY : dlcOriginY) + ob.yM * worldPxPerM;
                    const st = OBS_COLORS[ob.kind];
                    return (
                      <g key={ob.id}>
                        <rect x={ox} y={oy} width={ob.widthM * worldPxPerM} height={ob.depthM * worldPxPerM} fill={st.fill} stroke={st.stroke} strokeWidth={1.6} rx={2} />
                        <text x={ox + (ob.widthM * worldPxPerM) / 2} y={oy - 3} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={st.stroke} fontFamily="monospace">
                          {ob.label}
                        </text>
                      </g>
                    );
                  })}

                {/* Proportional Placed Racks & Perimeter PAC Units with Crisp Non-Overlapping Labels */}
                {effectiveRacks.map((r) => {
                  if (!isMdc && r.zoneId === 'ac_hall' && !separateAcZone) return null;
                  const ox = !isMdc && r.zoneId === 'ac_hall' ? acOriginX : dlcOriginX;
                  const oy = !isMdc && r.zoneId === 'ac_hall' ? acOriginY : dlcOriginY;
                  const fp = getEffectiveRackFootprintM(r, fac.rackSpecs);
                  const rx = ox + r.xM * worldPxPerM;
                  const ry = oy + r.yM * worldPxPerM;
                  const rw = fp.wM * worldPxPerM;
                  const rd = fp.dM * worldPxPerM;
                  const style = RACK_COLORS[r.rackType] ?? RACK_COLORS.compute_dlc;
                  const isSel = selectedRackId === r.rackId;
                  const isDay2 = r.phaseTag === 'day2_reserved';
                  const isPac = r.rackType === 'pac_crah';
                  const shortText = compactRackLabel(r);
                  const unitBadge =
                    r.rackType === 'compute_dlc' && topologyPlan
                      ? topologyPlan.rackIdToUnitMap[r.label] ?? topologyPlan.rackIdToUnitMap[r.rackId]
                      : undefined;
                  const cx = rx + rw / 2;
                  const cy = ry + rd / 2;
                  const rotateText = rd > rw * 1.15 && shortText.length > 2;
                  const labelFontPx = isPac ? 8.5 : Math.max(6.2, Math.min(8.2, (rotateText ? rd : rw) / Math.max(2.6, shortText.length * 0.72)));

                  return (
                    <g
                      key={r.rackId}
                      onPointerDown={(e) => handleRackPointerDown(e, r)}
                      style={{ cursor: interactionMode === 'move_racks' || isSel ? 'grab' : 'pointer' }}
                    >
                      {showClearanceZones && !isPac && (
                        <>
                          <rect x={rx} y={ry - fp.frontM * worldPxPerM} width={rw} height={fp.frontM * worldPxPerM} fill="#38BDF8" fillOpacity={0.13} stroke="#38BDF8" strokeOpacity={0.3} strokeDasharray="2 2" />
                          <rect x={rx} y={ry + rd} width={rw} height={fp.rearM * worldPxPerM} fill="#FB923C" fillOpacity={0.13} stroke="#FB923C" strokeOpacity={0.3} strokeDasharray="2 2" />
                        </>
                      )}
                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rd}
                        rx={3}
                        fill={isDay2 ? '#F1F5F9' : style.fill}
                        stroke={isSel ? '#1C1E21' : unitBadge ? unitBadge.accentColor : style.stroke}
                        strokeWidth={isSel ? 2.6 : 1.5}
                        strokeDasharray={isDay2 ? '4 2' : undefined}
                      />
                      <text
                        x={cx}
                        y={cy}
                        textAnchor="middle"
                        dominantBaseline="central"
                        transform={rotateText ? `rotate(-90 ${cx} ${cy})` : undefined}
                        fontSize={labelFontPx}
                        fontWeight={700}
                        fill={isDay2 ? '#64748B' : style.ink}
                        fontFamily="monospace"
                        style={{ pointerEvents: 'none', userSelect: 'none' }}
                      >
                        {shortText}
                      </text>
                      {unitBadge && rw >= 16 && (
                        <rect
                          x={rx + 1}
                          y={ry + 1}
                          width={Math.min(rw - 2, 10)}
                          height={4}
                          rx={1}
                          fill={unitBadge.accentColor}
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                    </g>
                  );
                })}

                {topologyPlan && (
                  <g transform={`translate(${padPx}, ${viewH - 30})`}>
                    <text x={0} y={0} fontSize={8.8} fontWeight={700} fill="#0F766E" fontFamily="monospace">
                      TOPOLOGY SYNC: {topologyPlan.effectiveModeLabel} · {topologyPlan.agentNegotiationNotes.siddharth.slice(0, 108)}
                    </text>
                  </g>
                )}
                <g transform={`translate(${padPx}, ${viewH - 16})`}>
                  <line x1={0} y1={0} x2={5 * worldPxPerM} y2={0} stroke="#1C1E21" strokeWidth={2} />
                  <line x1={0} y1={-4} x2={0} y2={4} stroke="#1C1E21" strokeWidth={1.6} />
                  <line x1={5 * worldPxPerM} y1={-4} x2={5 * worldPxPerM} y2={4} stroke="#1C1E21" strokeWidth={1.6} />
                  <text x={5 * worldPxPerM + 6} y={3} fontSize={9.2} fontWeight={700} fill="#1C1E21" fontFamily="monospace">
                    5.0 m scale ({effectiveZoomPct}% {fitMode ? 'Fit' : 'Zoom'})
                  </text>
                </g>

                {calPts.map((pt, i) => (
                  <circle key={i} cx={pt.xPx} cy={pt.yPx} r={5} fill="#D8522B" stroke="#FFFFFF" strokeWidth={2} />
                ))}
              </svg>
            </div>

            {/* Selected Rack Quick Bar */}
            {selectedRack && (
              <div
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: '#FFFFFF',
                  border: '1px solid var(--anvaya-accent)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                  fontSize: 11.2,
                }}
              >
                <div>
                  <strong>{selectedRack.label}</strong> ({RACK_COLORS[selectedRack.rackType]?.short || selectedRack.rackType}) ·{' '}
                  <span className="mono-tag">
                    ({selectedRack.xM}m, {selectedRack.yM}m) · {selectedRack.rotationDeg}° ·{' '}
                    {selectedRack.moduleId ? `${selectedRack.moduleId} · ` : ''}
                    {selectedRack.zoneId === 'ac_hall' ? 'AC Zone' : 'DLC Zone'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '2px 8px', fontSize: 10.4 }}
                    onClick={() =>
                      mutateSelectedRack(
                        { rotationDeg: (((selectedRack.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270) },
                        `Rotated ${selectedRack.label}`
                      )
                    }
                  >
                    ↻ Rotate 90°
                  </button>
                  {!isMdc && separateAcZone && selectedRack.rackType !== 'pac_crah' && (
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '2px 8px', fontSize: 10.4 }}
                      onClick={() => {
                        const nextZ: FacilityZoneId = selectedRack.zoneId === 'ac_hall' ? 'dlc_hall' : 'ac_hall';
                        mutateSelectedRack(
                          { zoneId: nextZ, xM: 1.2, yM: 1.2 },
                          `Moved ${selectedRack.label} to ${nextZ}`
                        );
                        if (selectedRack.rackType === 'network_switch' && onSyncNetworkSwitchCooling) {
                          onSyncNetworkSwitchCooling(nextZ === 'ac_hall' ? 'ac_air' : 'dlc_liquid');
                        }
                      }}
                    >
                      ⇄ Move to {selectedRack.zoneId === 'ac_hall' ? 'DLC Hall' : 'AC Hall'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="shell-btn"
                    style={{ padding: '2px 7px', fontSize: 10.4 }}
                    onClick={() => setSelectedRackId(null)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {fac.obstructions.length > 0 && !isMdc && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="mono-tag" style={{ fontSize: 10, fontWeight: 700 }}>Obstructions:</span>
                {fac.obstructions.map((ob) => (
                  <span key={ob.id} className="mono-tag" style={{ fontSize: 10, padding: '2px 7px', borderRadius: 99, background: '#F1F5F9', border: '1px solid var(--anvaya-border)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {ob.label} ({ob.xM}m,{ob.yM}m)
                    <button type="button" onClick={() => removeObstruction(ob.id)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontWeight: 700 }}>×</button>
                  </span>
                ))}
              </div>
            )}

            {isMdc && mdcContainerPlan && (
              <div style={{ overflowX: 'auto' }}>
                <strong style={{ fontSize: 12.2, display: 'block', marginBottom: 4 }}>
                  Right-Sized Shipped Containers &amp; Highway Trailer Schedule
                </strong>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Container / Bay</th>
                      <th>Role</th>
                      <th>Right-Sized L×W×H</th>
                      <th>Racks / PACs</th>
                      <th>Empty / Pre-Loaded Wt</th>
                      <th>Smallest Compatible Trailer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mdcContainerPlan.modules.map((m) => (
                      <tr key={m.moduleId}>
                        <td className="mono-tag" style={{ fontWeight: 700 }}>{m.moduleId}</td>
                        <td>{m.role === 'dlc_compute' ? 'DLC Compute' : 'AC Net/Stg/MMR'}</td>
                        <td className="mono-tag" style={{ fontWeight: 700 }}>{m.lengthM}m × {m.widthM}m × {m.heightM}m</td>
                        <td className="mono-tag">{m.rackCount} racks{m.pacUnitCount > 0 ? ` + ${m.pacUnitCount} PACs` : ''}</td>
                        <td className="mono-tag">{m.emptyShellWeightTonnes}T / <strong>{m.preloadedWeightTonnes}T</strong></td>
                        <td style={{ fontSize: 11 }}>{m.trailerPermitNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Live Findings */}
            <div style={{ display: 'grid', gap: 5 }}>
              {evalRes.findings.map((f) => (
                <div
                  key={f.id}
                  style={{
                    padding: '6px 9px',
                    borderRadius: 7,
                    fontSize: 11.2,
                    background: f.severity === 'violation' ? '#FEE2E2' : f.severity === 'warning' ? '#FFFBEB' : '#F0FDF4',
                    border: `1px solid ${f.severity === 'violation' ? '#FCA5A5' : f.severity === 'warning' ? '#FCD34D' : '#86EFAC'}`,
                    color: '#1C1E21',
                  }}
                >
                  <span className="mono-tag" style={{ fontWeight: 700, marginRight: 6 }}>[{f.ruleId}]</span>
                  <strong>{f.headline}</strong> — {f.detail}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2B. MDC CAMPUS LAND MASTER-PLANNER */}
        {subView === 'mdc_land' && (
          <div className="visual-panel-card" style={{ gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 13.8 }}>MDC Campus Land Master-Planner &amp; Automatic Container-Size Optimizer</strong>
                <div style={{ fontSize: 11.4, opacity: 0.8 }}>{mdcLandEval.headlineSummary}</div>
              </div>
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => {
                  const rec = mdcLandEval.recommendedOption;
                  const nextMode: FacilityEnclosureMode =
                    rec.topology === 'mated' ? 'mdc_mated_multi_module' : 'mdc_isolated_containers';
                  const modSpec = MDC_MODULE_CATALOG[rec.moduleSizeId];
                  commitAutoArrange(
                    {
                      enclosureMode: nextMode,
                      dlcHall: {
                        lengthM: modSpec.lengthM,
                        widthM: Number(Math.max(8, modSpec.widthM * Math.max(2, rec.day1ModulesNeeded)).toFixed(1)),
                        clearHeightM: modSpec.heightM,
                      },
                      mdcLand: { ...fac.mdcLand, selectedModuleSize: rec.moduleSizeId },
                    },
                    `Adopted recommended ${rec.day1ModulesNeeded}× ${rec.moduleLabel} (${rec.topologyLabel})`
                  );
                  setFitMode(true);
                  setSubView('rack_floor');
                }}
              >
                ⚡ Adopt Recommended ({mdcLandEval.recommendedOption.day1ModulesNeeded}× {mdcLandEval.recommendedOption.moduleSizeId.replace('_', ' ').toUpperCase()})
              </button>
            </div>

            <div className="intake-form-grid">
              <label className="intake-field">
                <span>Gross Plot Length × Width (m)</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input type="number" className="shell-input" value={fac.mdcLand.landLengthM} onChange={(e) => onUpdateFacility({ mdcLand: { ...fac.mdcLand, landLengthM: Math.max(25, Number(e.target.value) || 60) } })} />
                  <input type="number" className="shell-input" value={fac.mdcLand.landWidthM} onChange={(e) => onUpdateFacility({ mdcLand: { ...fac.mdcLand, landWidthM: Math.max(20, Number(e.target.value) || 40) } })} />
                </div>
              </label>
              <label className="intake-field">
                <span>Fire/Truck Loop Road (m · LAY-04)</span>
                <input type="number" step={0.5} className="shell-input" value={fac.mdcLand.perimeterFireRoadM} onChange={(e) => onUpdateFacility({ mdcLand: { ...fac.mdcLand, perimeterFireRoadM: Math.max(4, Number(e.target.value) || 6) } })} />
              </label>
              <label className="intake-field">
                <span>Admin / Unloading / Staging (m² · LAY-05)</span>
                <input type="number" step={20} className="shell-input" value={fac.mdcLand.adminStagingAreaM2} onChange={(e) => onUpdateFacility({ mdcLand: { ...fac.mdcLand, adminStagingAreaM2: Math.max(80, Number(e.target.value) || 220) } })} />
              </label>
              <label className="intake-field">
                <span>Phase-2 Growth Reserve (%)</span>
                <input type="number" step={10} className="shell-input" value={fac.mdcLand.phase2GrowthPct} onChange={(e) => onUpdateFacility({ mdcLand: { ...fac.mdcLand, phase2GrowthPct: Math.max(0, Number(e.target.value) || 0) } })} />
              </label>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <svg ref={landSvgRef} width="100%" viewBox="0 0 640 220" style={{ display: 'block', maxWidth: 820, margin: '0 auto', background: '#FAF8F3', borderRadius: 10, border: '1px solid var(--anvaya-border)' }}>
                <rect x={14} y={14} width={612} height={192} rx={8} fill="#E2E8F0" stroke="#475569" strokeWidth={2} />
                <text x={24} y={28} fontSize={9.5} fontWeight={700} fill="#334155" fontFamily="monospace">
                  GROSS PLOT: {fac.mdcLand.landLengthM}m × {fac.mdcLand.landWidthM}m ({mdcLandEval.grossLandAreaM2.toLocaleString()} m² / {mdcLandEval.grossLandAcres} ac) · {fac.mdcLand.perimeterFireRoadM}m Fire/Truck Road
                </text>
                <rect x={36} y={40} width={145} height={144} rx={6} fill="#FEF3C7" stroke="#D97706" strokeWidth={1.6} />
                <text x={108} y={76} textAnchor="middle" fontSize={10} fontWeight={700} fill="#92400E" fontFamily="monospace">ADMIN, UNLOADING</text>
                <text x={108} y={91} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#92400E" fontFamily="monospace">&amp; STAGING BLOCK</text>
                <text x={108} y={110} textAnchor="middle" fontSize={9} fill="#78350F" fontFamily="monospace">{mdcLandEval.adminStagingAreaM2} m²</text>
                <text x={108} y={128} textAnchor="middle" fontSize={8.2} fill="#78350F" fontFamily="monospace">Dock · De-Crate · Dress</text>

                <rect x={192} y={40} width={250} height={144} rx={6} fill="#FFF7ED" stroke="#D8522B" strokeWidth={2} />
                <text x={317} y={72} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#9A3412" fontFamily="monospace">NET BUILDABLE COMPUTE ZONE</text>
                <text x={317} y={92} textAnchor="middle" fontSize={12} fontWeight={700} fill="#D8522B" fontFamily="monospace">{mdcLandEval.netBuildableComputeAreaM2.toLocaleString()} m²</text>
                <text x={317} y={112} textAnchor="middle" fontSize={9.2} fill="#9A3412" fontFamily="monospace">Best Fit: {mdcLandEval.recommendedOption.day1ModulesNeeded}× {mdcLandEval.recommendedOption.moduleSizeId.replace('_', ' ').toUpperCase()} ({mdcLandEval.recommendedOption.topology})</text>
                <text x={317} y={130} textAnchor="middle" fontSize={8.5} fill="#7C2D12" fontFamily="monospace">+{mdcLandEval.recommendedOption.phase2ModulesPlanned} Phase-2 Bays · {mdcLandEval.recommendedOption.trailerShortLabel}</text>

                <rect x={452} y={40} width={154} height={144} rx={6} fill="#E0F2FE" stroke="#0284C7" strokeWidth={1.6} />
                <text x={529} y={66} textAnchor="middle" fontSize={10} fontWeight={700} fill="#075985" fontFamily="monospace">OUT-OF-HALL MEP YARD</text>
                <text x={529} y={84} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#0369A1" fontFamily="monospace">{mdcLandEval.mepUtilityYardAreaM2.toLocaleString()} m²</text>
                <text x={529} y={104} textAnchor="middle" fontSize={8.2} fill="#0C4A6E" fontFamily="monospace">Coolers/Chillers: {mdcLandEval.mepYardBreakdown.heatRejectionM2}m²</text>
                <text x={529} y={118} textAnchor="middle" fontSize={8.2} fill="#0C4A6E" fontFamily="monospace">Water Tanks: {mdcLandEval.mepYardBreakdown.waterTanksAndPumpsM2}m²</text>
                <text x={529} y={132} textAnchor="middle" fontSize={8.2} fill="#0C4A6E" fontFamily="monospace">HT Sub/UPS: {mdcLandEval.mepYardBreakdown.electricalSubstationM2}m²</text>
                <text x={529} y={146} textAnchor="middle" fontSize={8.2} fill="#0C4A6E" fontFamily="monospace">DG &amp; Fuel: {mdcLandEval.mepYardBreakdown.dgAndFuelYardM2}m²</text>
              </svg>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Container Size &amp; Topology</th>
                    <th>Day-1 + Ph-2</th>
                    <th>Trailer Class</th>
                    <th>Land Util</th>
                    <th>Verdict</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {mdcLandEval.candidates.map((c, idx) => (
                    <tr key={c.optionId} style={{ background: idx === 0 ? '#FFF7ED' : undefined }}>
                      <td>
                        <strong>{c.moduleLabel}</strong>
                        <div style={{ fontSize: 10.6, opacity: 0.78 }}>{c.topologyLabel}</div>
                      </td>
                      <td className="mono-tag">
                        {c.day1ModulesNeeded} Day-1 + {c.phase2ModulesPlanned} Ph-2
                        {c.acSupportModulesNeeded > 0 ? ` + ${c.acSupportModulesNeeded} AC` : ''}
                      </td>
                      <td className="mono-tag">{c.trailerShortLabel}</td>
                      <td className="mono-tag" style={{ fontWeight: 700, color: c.fitsOnNetLand ? '#166534' : '#B91C1C' }}>
                        {c.landUtilizationPct}%
                      </td>
                      <td style={{ fontSize: 11 }}>{c.verdictNote}</td>
                      <td>
                        <button
                          type="button"
                          className={'shell-btn ' + (idx === 0 ? 'accent' : '')}
                          style={{ padding: '2px 8px', fontSize: 10.2 }}
                          onClick={() => {
                            const nextMode: FacilityEnclosureMode =
                              c.topology === 'mated' ? 'mdc_mated_multi_module' : 'mdc_isolated_containers';
                            commitAutoArrange(
                              {
                                enclosureMode: nextMode,
                                mdcLand: { ...fac.mdcLand, selectedModuleSize: c.moduleSizeId as MdcModuleSizeId },
                              },
                              `Selected ${c.moduleLabel} (${c.topologyLabel})`
                            );
                            setFitMode(true);
                            setSubView('rack_floor');
                          }}
                        >
                          {idx === 0 ? '★ Use Best' : 'Apply'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

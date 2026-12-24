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
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface FacilityLayoutStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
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

export const FacilityLayoutStudio: React.FC<FacilityLayoutStudioProps> = ({
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  playbook,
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
  const [showSiteGates, setShowSiteGates] = useState<boolean>(false);
  const [showRackSpecsEditor, setShowRackSpecsEditor] = useState<boolean>(false);
  const [zoomPct, setZoomPct] = useState<100 | 150 | 200>(100);
  const [dropWarning, setDropWarning] = useState<string | null>(null);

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

  // Keyboard shortcuts Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z inside layout studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [handleRedo, handleUndo, redoStack.length, undoStack.length]);

  const [calibrating, setCalibrating] = useState<boolean>(false);
  const [calPts, setCalPts] = useState<Array<{ xPx: number; yPx: number }>>([]);
  const [calRealMeters, setCalRealMeters] = useState<number>(24);

  const [newObsKind, setNewObsKind] = useState<FacilityObstruction['kind']>('pillar');
  const [newObsZone, setNewObsZone] = useState<FacilityZoneId>('dlc_hall');

  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingRackId, setDraggingRackId] = useState<string | null>(null);
  const dragPreSnapshotRef = useRef<PhysicalFacilityModel | null>(null);
  const dragOffsetRef = useRef<{ dxM: number; dyM: number }>({ dxM: 0, dyM: 0 });

  // Proportional Scale (pixels per meter scaled cleanly by zoomPct!)
  const pxPerM = Math.round(24 * (zoomPct / 100));
  const padPx = 30;
  const corridorGapPx = separateAcZone && !isMdc ? 74 : 0;

  // Compute SVG bounding dimensions dynamically for BnM Halls vs Right-Sized MDC Containers!
  let svgW = 720;
  let svgH = 420;
  const dlcOriginX = padPx;
  const dlcOriginY = padPx + 22;
  let acOriginX = padPx + fac.dlcHall.lengthM * pxPerM + corridorGapPx;
  const acOriginY = padPx + 22;

  if (isMdc && mdcContainerPlan) {
    let maxX = 16;
    let maxY = 12;
    mdcContainerPlan.modules.forEach((m) => {
      maxX = Math.max(maxX, m.canvasXM + m.lengthM);
      maxY = Math.max(maxY, m.canvasYM + m.widthM);
    });
    svgW = Math.max(720, padPx * 2 + Math.ceil(maxX * pxPerM) + 20);
    svgH = Math.max(380, padPx * 2 + Math.ceil(maxY * pxPerM) + 46);
    acOriginX = dlcOriginX;
  } else {
    const dlcW = fac.dlcHall.lengthM * pxPerM;
    const dlcH = fac.dlcHall.widthM * pxPerM;
    const acW = separateAcZone ? fac.acHall.lengthM * pxPerM : 0;
    const acH = separateAcZone ? fac.acHall.widthM * pxPerM : 0;
    svgW = Math.max(720, padPx * 2 + dlcW + corridorGapPx + acW);
    svgH = Math.max(380, padPx * 2 + Math.max(dlcH, acH) + 46);
  }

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

  const getSvgPoint = (e: React.PointerEvent<SVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = svgW / Math.max(1, rect.width);
    const scaleY = svgH / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!calibrating) return;
    const pt = getSvgPoint(e);
    const nextPts = [...calPts, { xPx: pt.x, yPx: pt.y }];
    if (nextPts.length >= 2) {
      pushUndoSnapshot(effectiveFac);
      const dx = nextPts[1].xPx - nextPts[0].xPx;
      const dy = nextPts[1].yPx - nextPts[0].yPx;
      const distPx = Math.max(10, Math.hypot(dx, dy));
      const dlcW = fac.dlcHall.lengthM * pxPerM;
      const dlcH = fac.dlcHall.widthM * pxPerM;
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
    setSelectedRackId(rack.rackId);
    setDropWarning(null);
    dragPreSnapshotRef.current = cloneFacilitySnap(effectiveFac);
    const pt = getSvgPoint(e);
    const zoneOriginX = !isMdc && rack.zoneId === 'ac_hall' ? acOriginX : dlcOriginX;
    const zoneOriginY = !isMdc && rack.zoneId === 'ac_hall' ? acOriginY : dlcOriginY;
    dragOffsetRef.current = {
      dxM: (pt.x - zoneOriginX) / pxPerM - rack.xM,
      dyM: (pt.y - zoneOriginY) / pxPerM - rack.yM,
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

    const pt = getSvgPoint(e);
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

    const rawX = Math.max(0, (pt.x - originX) / pxPerM - dragOffsetRef.current.dxM);
    const rawY = Math.max(0, (pt.y - originY) / pxPerM - dragOffsetRef.current.dyM);

    // Strict 0.6m DC Tile Grid + Row-Lock + Collision/Pillar/Perimeter-PAC Validation!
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

  return (
    <div className="strategy-studio-canvas">
      {/* 1. HEADER & MODE / CDU / TRAILER CONTROLS */}
      <div className="visual-panel-card" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 14.5 }}>
              2D Physical Facility, Blueprint &amp; Grid-Locked Rack Studio (Shared WBS-2.3 / WBS-3.1)
            </strong>
            <div style={{ fontSize: 11.6, opacity: 0.78, marginTop: 2 }}>
              {evalRes.enclosureModeLabel} &middot; {evalRes.cduTopologyLabel} &middot;{' '}
              <strong>0.6 m (600 mm) DC Tile Snap</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={'shell-btn ' + (subView === 'rack_floor' ? 'primary' : '')}
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => setSubView('rack_floor')}
            >
              📐 2D Hall / Containers &amp; Racks
            </button>
            <button
              type="button"
              className={'shell-btn ' + (subView === 'mdc_land' ? 'primary' : '')}
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => setSubView('mdc_land')}
            >
              🗺 MDC Campus Land &amp; Container Optimizer
            </button>
            {onHandoffToMdcSpecialist && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={onHandoffToMdcSpecialist}
              >
                🎙 Talk to Siddharth
              </button>
            )}
          </div>
        </div>

        {/* 4 Live KPIs */}
        <div className="studio-kpi-strip">
          <div className="studio-kpi-box">
            <span className="mono-tag">FLOOR FIT &amp; PERIMETER PACs</span>
            <strong style={{ color: evalRes.overflowRackCount > 0 ? '#B91C1C' : '#166534' }}>
              {evalRes.fittedDay1Racks} / {evalRes.totalRequiredDay1Racks} IT Racks Fit
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              {evalRes.perimeterPacCount} Perimeter PACs · {evalRes.floorCduCount} Floor CDUs
              {evalRes.phase2ReservedRacks > 0 ? ` · +${evalRes.phase2ReservedRacks} EXP` : ''}
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">{isMdc ? 'RIGHT-SIZED MDC MODULES' : 'HALL / ZONE AREA'}</span>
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
            <span className="mono-tag">IN-RACK SWITCHES &amp; CABLING</span>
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

        {/* Core 6-Field Controls: 4 Modes, CDU Topology, Trailer Class, In-Rack Switches, Pattern, EXP Bays */}
        <div className="intake-editor-panel">
          <div className="intake-form-grid">
            <label className="intake-field">
              <span>Facility Enclosure Mode (Auto-Refreshes Layout)</span>
              <select
                className="shell-input"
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
                }}
              >
                <option value="bnm_single_hall">BnM — Single Mixed Hall</option>
                <option value="bnm_separate_dlc_ac">BnM — Separate DLC Hall + AC Hall</option>
                <option value="mdc_isolated_containers">MDC — Isolated Standalone Containers (Right-Sized)</option>
                <option value="mdc_mated_multi_module">MDC — Mated Multi-Module Hall (Side-by-Side Bays + Partition)</option>
              </select>
            </label>

            <label className="intake-field">
              <span>CDU Deployment Topology (Playbook MDC-03)</span>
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
                <option value="integrated_in_rack">Integrated In-Rack CDUs (0 Floor CDU Racks)</option>
                <option value="in_row_floor_cdu">In-Row Floor-Standing CDU Racks</option>
                <option value="centralized_plant_skid">Centralized Plant / Corridor CDU Skid (0 White-Space CDUs)</option>
              </select>
            </label>

            <label className="intake-field">
              <span>In-Rack Switch Mounting (WBS-2.1 → WBS-2.3)</span>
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
                <option value="dedicated_network_racks">Dedicated Network Racks (Pure Compute)</option>
                <option value="in_rack_oob_ns_tor">In-Rack OOB + NS ToR (2U reserved)</option>
                <option value="in_rack_dlc_l1_leaf">In-Rack DLC L1 Leaf + OOB/NS (4U · 1–2m Copper)</option>
              </select>
            </label>

            {isMdc ? (
              <label className="intake-field">
                <span>Max Road Trailer Class (Playbook LAY-06)</span>
                <select
                  className="shell-input"
                  value={String(maxTrailerClass)}
                  onChange={(e) =>
                    commitAutoArrange(
                      { maxTrailerClass: Number(e.target.value) as TrailerClassId },
                      `Updated MDC road trailer cap to Class ${e.target.value}`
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
                    commitAutoArrange(
                      { rackPattern: e.target.value as HallRackPattern },
                      `Auto-arranged racks in ${e.target.value} pattern`
                    )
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
                onChange={(e) => {
                  pushUndoSnapshot(effectiveFac);
                  onUpdateFacility(
                    { cableRoutingMode: e.target.value as CableRoutingPathMode },
                    `Switched cable routing to ${e.target.value}`
                  );
                }}
              >
                <option value="overhead_tray">Overhead Segregated Fiber/Copper Trays</option>
                <option value="underfloor_plenum">Under-Floor Plenum (Raised Floor)</option>
              </select>
            </label>

            <label className="intake-field">
              <span>Day-2 Expansion Shells (EXP-01..N · Opt-In)</span>
              <input
                type="number"
                min={0}
                max={24}
                className="shell-input"
                value={fac.phase2GrowthRacks}
                onChange={(e) =>
                  commitAutoArrange(
                    { phase2GrowthRacks: Math.max(0, Math.min(24, Number(e.target.value) || 0)) },
                    'Updated Day-2 reserved expansion shells'
                  )
                }
              />
            </label>
          </div>
        </div>
      </div>

      {/* 2A. INTERACTIVE 2D FLOOR / CONTAINER CANVAS WITH 0.6M TILE SNAP, ZOOM & UNDO/REDO */}
      {subView === 'rack_floor' && (
        <div className="visual-panel-card" style={{ gap: 10 }}>
          {/* Toolbar: Blueprint, Auto-Refit, Undo/Redo, Zoom, Clearances */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 13.4 }}>
              {isMdc
                ? fac.enclosureMode === 'mdc_mated_multi_module'
                  ? 'Right-Sized Mated Multi-Module Hall (Side-by-Side Bays + Thermal Partition)'
                  : 'Right-Sized Isolated Standalone Containers + Outdoor IP67 Fiber Bridges'
                : 'Proportional 2D Hall Plan (0.6m Tile Snap · Perimeter PACs · Drag to Reposition)'}
            </strong>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.6 }}
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                title="Undo last 2D layout move (Cmd/Ctrl + Z)"
              >
                ↶ Undo ({undoStack.length})
              </button>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.6 }}
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                title="Redo 2D layout move (Cmd/Ctrl + Shift + Z)"
              >
                ↷ Redo ({redoStack.length})
              </button>

              <div style={{ display: 'inline-flex', gap: 2, border: '1px solid var(--anvaya-border)', borderRadius: 6, padding: 1 }}>
                {([100, 150, 200] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    className={'shell-btn ' + (zoomPct === z ? 'primary' : '')}
                    style={{ padding: '2px 6px', fontSize: 10, border: 'none' }}
                    onClick={() => setZoomPct(z)}
                  >
                    {z}%
                  </button>
                ))}
              </div>

              {!isMdc && (
                <label className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4, cursor: 'pointer' }}>
                  📤 Blueprint
                  <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleBlueprintUpload} />
                </label>
              )}

              {!isMdc && fac.hallBlueprintUnderlay && (
                <button
                  type="button"
                  className={'shell-btn ' + (calibrating ? 'accent' : '')}
                  style={{ padding: '3px 8px', fontSize: 10.4 }}
                  onClick={() => {
                    setCalibrating((c) => !c);
                    setCalPts([]);
                  }}
                >
                  {calibrating ? `📏 Pt ${calPts.length + 1}/2...` : '📏 Scale'}
                </button>
              )}

              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                onClick={() => commitAutoArrange(undefined, 'Auto-refitted racks on 0.6m DC tile grid')}
              >
                ⚡ Auto-Refit
              </button>

              <button
                type="button"
                className={'shell-btn ' + (showClearanceZones ? 'primary' : '')}
                style={{ padding: '3px 8px', fontSize: 10.2 }}
                onClick={() => setShowClearanceZones((s) => !s)}
              >
                {showClearanceZones ? '✓ 1m Clearances' : '1m Clearances'}
              </button>
            </div>
          </div>

          {dropWarning && (
            <div
              style={{
                padding: '5px 9px',
                borderRadius: 7,
                background: '#FEE2E2',
                border: '1px solid #FCA5A5',
                color: '#991B1B',
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              ⚠ {dropWarning} — Rack remains snapped to last valid 0.6m tile slot.
            </div>
          )}

          {calibrating && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 8,
                background: '#FFFBEB',
                border: '1px solid #F59E0B',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                fontSize: 11.4,
              }}
            >
              <span><strong>2-Point Scale Calibration:</strong> Click 2 reference points spanning</span>
              <input
                type="number"
                className="shell-input"
                style={{ width: 72, padding: '2px 6px', fontSize: 11.4 }}
                min={2}
                max={200}
                value={calRealMeters}
                onChange={(e) => setCalRealMeters(Math.max(2, Number(e.target.value) || 10))}
              />
              <span>meters ({calPts.length}/2 picked).</span>
            </div>
          )}

          {/* BnM Hall Dimensions + Obstruction Adder (hidden in MDC mode where containers auto-size bottom-up!) */}
          {!isMdc && (
            <div className="intake-form-grid" style={{ fontSize: 11 }}>
              <label className="intake-field">
                <span>DLC Hall L × W (m)</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    type="number"
                    className="shell-input"
                    min={8}
                    max={120}
                    value={fac.dlcHall.lengthM}
                    onChange={(e) =>
                      onUpdateFacility({ dlcHall: { ...fac.dlcHall, lengthM: Math.max(8, Number(e.target.value) || 16) } })
                    }
                  />
                  <input
                    type="number"
                    className="shell-input"
                    min={6}
                    max={80}
                    value={fac.dlcHall.widthM}
                    onChange={(e) =>
                      onUpdateFacility({ dlcHall: { ...fac.dlcHall, widthM: Math.max(6, Number(e.target.value) || 12) } })
                    }
                  />
                </div>
              </label>

              {separateAcZone && (
                <>
                  <label className="intake-field">
                    <span>AC Hall L × W (m)</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input
                        type="number"
                        className="shell-input"
                        min={6}
                        max={80}
                        value={fac.acHall.lengthM}
                        onChange={(e) =>
                          onUpdateFacility({ acHall: { ...fac.acHall, lengthM: Math.max(6, Number(e.target.value) || 10) } })
                        }
                      />
                      <input
                        type="number"
                        className="shell-input"
                        min={6}
                        max={60}
                        value={fac.acHall.widthM}
                        onChange={(e) =>
                          onUpdateFacility({ acHall: { ...fac.acHall, widthM: Math.max(6, Number(e.target.value) || 10) } })
                        }
                      />
                    </div>
                  </label>

                  <label className="intake-field">
                    <span>Inter-Hall Corridor (m)</span>
                    <input
                      type="number"
                      className="shell-input"
                      min={4}
                      max={150}
                      value={fac.interZoneCorridorMeters}
                      onChange={(e) =>
                        onUpdateFacility({ interZoneCorridorMeters: Math.max(4, Number(e.target.value) || 15) })
                      }
                    />
                  </label>
                </>
              )}

              <label className="intake-field">
                <span>Add Obstruction / Pillar</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <select className="shell-input" value={newObsKind} onChange={(e) => setNewObsKind(e.target.value as FacilityObstruction['kind'])}>
                    <option value="pillar">Pillar (0.6×0.6m)</option>
                    <option value="freight_door">Freight Door</option>
                    <option value="riser_shaft">Riser Shaft</option>
                    <option value="mep_panel">MEP Panel</option>
                    <option value="keepout">Keep-Out</option>
                  </select>
                  {separateAcZone && (
                    <select className="shell-input" style={{ width: 72 }} value={newObsZone} onChange={(e) => setNewObsZone(e.target.value as FacilityZoneId)}>
                      <option value="dlc_hall">DLC</option>
                      <option value="ac_hall">AC</option>
                    </select>
                  )}
                  <button type="button" className="shell-btn" onClick={addObstruction}>+ Add</button>
                </div>
              </label>
            </div>
          )}

          {/* Legend Strip (Proportional Rack Sizes + Perimeter PAC + EXP) */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 10.2 }}>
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
            <span className="mono-tag" style={{ opacity: 0.72 }}>| Grid: 0.6m (600mm) DC Tiles</span>
          </div>

          {/* Interactive Proportional SVG Canvas */}
          <div className="network-diagram-scroll">
            <svg
              ref={svgRef}
              width={svgW}
              height={svgH}
              viewBox={`0 0 ${svgW} ${svgH}`}
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              style={{
                display: 'block',
                background: '#FAF8F3',
                borderRadius: 10,
                border: '1px solid var(--anvaya-border)',
                touchAction: 'none',
                cursor: calibrating ? 'crosshair' : draggingRackId ? 'grabbing' : 'default',
              }}
            >
              {/* === MODE A: RIGHT-SIZED MDC CONTAINERS (ISOLATED DISCRETE OR MATED SIDE-BY-SIDE BAYS) === */}
              {isMdc && mdcContainerPlan ? (
                <g>
                  {/* Outdoor IP67 Armoured Fiber Bridges for Isolated Containers */}
                  {mdcContainerPlan.topology === 'isolated' &&
                    (() => {
                      const acMod = mdcContainerPlan.modules.find((m) => m.role === 'ac_support');
                      if (!acMod) return null;
                      const acX = dlcOriginX + acMod.canvasXM * pxPerM;
                      const acMidY = dlcOriginY + (acMod.canvasYM + acMod.widthM / 2) * pxPerM;
                      return mdcContainerPlan.modules
                        .filter((m) => m.role === 'dlc_compute')
                        .map((dm) => {
                          const x1 = dlcOriginX + (dm.canvasXM + dm.lengthM) * pxPerM;
                          const y1 = dlcOriginY + (dm.canvasYM + dm.widthM / 2) * pxPerM;
                          return (
                            <g key={`br-${dm.moduleId}`}>
                              <line x1={x1} y1={y1} x2={acX} y2={acMidY} stroke="#0284C7" strokeWidth={3} strokeDasharray="6 3" />
                              <text
                                x={(x1 + acX) / 2}
                                y={(y1 + acMidY) / 2 - 5}
                                textAnchor="middle"
                                fontSize={8.5}
                                fontWeight={700}
                                fill="#075985"
                                fontFamily="monospace"
                              >
                                {dm.outdoorBridgeMetersToAc}m IP67 SMF
                              </text>
                            </g>
                          );
                        });
                    })()}

                  {/* Render Each Individual Shipped Container / Mated Bay Shell */}
                  {mdcContainerPlan.modules.map((m) => {
                    const mx = dlcOriginX + m.canvasXM * pxPerM;
                    const my = dlcOriginY + m.canvasYM * pxPerM;
                    const mw = m.lengthM * pxPerM;
                    const mh = m.widthM * pxPerM;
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
                        {/* Corner ISO Structural Posts (real physical steel corner castings!) */}
                        {[
                          [mx, my],
                          [mx + mw - 5, my],
                          [mx, my + mh - 5],
                          [mx + mw - 5, my + mh - 5],
                        ].map(([px, py], idx) => (
                          <rect key={idx} x={px} y={py} width={5} height={5} fill="#334155" />
                        ))}

                        {/* Module Header Label + Trailer Class Badge */}
                        <text
                          x={mx + 8}
                          y={my + 12}
                          fontSize={8.6}
                          fontWeight={700}
                          fill={isAc ? '#075985' : '#9A3412'}
                          fontFamily="monospace"
                        >
                          {m.label} · {m.trailerShortLabel}
                        </text>
                      </g>
                    );
                  })}

                  {/* Internal Insulated Thermal Partition Wall separating Mated DLC Bays from Mated AC Bay! */}
                  {mdcContainerPlan.topology === 'mated' && (
                    <g>
                      <line
                        x1={dlcOriginX}
                        y1={dlcOriginY + mdcContainerPlan.matedDlcWidthM * pxPerM}
                        x2={dlcOriginX + mdcContainerPlan.matedLengthM * pxPerM}
                        y2={dlcOriginY + mdcContainerPlan.matedDlcWidthM * pxPerM}
                        stroke="#0F172A"
                        strokeWidth={4}
                      />
                      <rect
                        x={dlcOriginX + (mdcContainerPlan.matedLengthM * pxPerM) / 2 - 115}
                        y={dlcOriginY + mdcContainerPlan.matedDlcWidthM * pxPerM - 8}
                        width={230}
                        height={16}
                        rx={8}
                        fill="#0F172A"
                      />
                      <text
                        x={dlcOriginX + (mdcContainerPlan.matedLengthM * pxPerM) / 2}
                        y={dlcOriginY + mdcContainerPlan.matedDlcWidthM * pxPerM + 3}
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
                /* === MODE B: BnM HALLS WITH 0.6M (600MM) STANDARD DC TILE GRID === */
                <g>
                  <text x={dlcOriginX} y={dlcOriginY - 7} fontSize={10.4} fontWeight={700} fill="#9A3412" fontFamily="monospace">
                    {separateAcZone ? 'DLC LIQUID HALL' : 'MIXED DATA HALL'} ({fac.dlcHall.lengthM}m × {fac.dlcHall.widthM}m)
                  </text>
                  <rect
                    x={dlcOriginX}
                    y={dlcOriginY}
                    width={fac.dlcHall.lengthM * pxPerM}
                    height={fac.dlcHall.widthM * pxPerM}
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
                      width={fac.dlcHall.lengthM * pxPerM}
                      height={fac.dlcHall.widthM * pxPerM}
                      opacity={fac.hallBlueprintUnderlay.opacity}
                      preserveAspectRatio="none"
                    />
                  )}
                  {/* 0.6m DC Tile Grid lines (major lines every 1.2m, subtle every 0.6m) */}
                  {Array.from({ length: Math.floor(fac.dlcHall.lengthM / DC_TILE_GRID_M) }, (_, i) => i + 1).map((t) => (
                    <line
                      key={`dx-${t}`}
                      x1={dlcOriginX + t * DC_TILE_GRID_M * pxPerM}
                      y1={dlcOriginY}
                      x2={dlcOriginX + t * DC_TILE_GRID_M * pxPerM}
                      y2={dlcOriginY + fac.dlcHall.widthM * pxPerM}
                      stroke={t % 2 === 0 ? '#E5E1D6' : '#F3F0E8'}
                      strokeWidth={t % 2 === 0 ? 0.9 : 0.6}
                    />
                  ))}
                  {Array.from({ length: Math.floor(fac.dlcHall.widthM / DC_TILE_GRID_M) }, (_, i) => i + 1).map((t) => (
                    <line
                      key={`dy-${t}`}
                      x1={dlcOriginX}
                      y1={dlcOriginY + t * DC_TILE_GRID_M * pxPerM}
                      x2={dlcOriginX + fac.dlcHall.lengthM * pxPerM}
                      y2={dlcOriginY + t * DC_TILE_GRID_M * pxPerM}
                      stroke={t % 2 === 0 ? '#E5E1D6' : '#F3F0E8'}
                      strokeWidth={t % 2 === 0 ? 0.9 : 0.6}
                    />
                  ))}

                  {separateAcZone && (
                    <g>
                      <line
                        x1={dlcOriginX + fac.dlcHall.lengthM * pxPerM}
                        y1={dlcOriginY + (Math.min(fac.dlcHall.widthM, fac.acHall.widthM) * pxPerM) / 2}
                        x2={acOriginX}
                        y2={acOriginY + (Math.min(fac.dlcHall.widthM, fac.acHall.widthM) * pxPerM) / 2}
                        stroke="#0284C7"
                        strokeWidth={4}
                      />
                      <text
                        x={dlcOriginX + fac.dlcHall.lengthM * pxPerM + corridorGapPx / 2}
                        y={dlcOriginY + (Math.min(fac.dlcHall.widthM, fac.acHall.widthM) * pxPerM) / 2 - 8}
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
                        width={fac.acHall.lengthM * pxPerM}
                        height={fac.acHall.widthM * pxPerM}
                        rx={6}
                        fill="#F8FAFC"
                        stroke="#0284C7"
                        strokeWidth={2}
                      />
                      {Array.from({ length: Math.floor(fac.acHall.lengthM / DC_TILE_GRID_M) }, (_, i) => i + 1).map((t) => (
                        <line
                          key={`ax-${t}`}
                          x1={acOriginX + t * DC_TILE_GRID_M * pxPerM}
                          y1={acOriginY}
                          x2={acOriginX + t * DC_TILE_GRID_M * pxPerM}
                          y2={acOriginY + fac.acHall.widthM * pxPerM}
                          stroke={t % 2 === 0 ? '#E2E8F0' : '#F1F5F9'}
                          strokeWidth={0.8}
                        />
                      ))}
                    </g>
                  )}
                </g>
              )}

              {/* Obstructions (BnM Pillars / Freight Doors / Risers) */}
              {!isMdc &&
                fac.obstructions.map((ob) => {
                  const ox = (ob.zoneId === 'ac_hall' ? acOriginX : dlcOriginX) + ob.xM * pxPerM;
                  const oy = (ob.zoneId === 'ac_hall' ? acOriginY : dlcOriginY) + ob.yM * pxPerM;
                  const st = OBS_COLORS[ob.kind];
                  return (
                    <g key={ob.id}>
                      <rect x={ox} y={oy} width={ob.widthM * pxPerM} height={ob.depthM * pxPerM} fill={st.fill} stroke={st.stroke} strokeWidth={1.6} rx={2} />
                      <text x={ox + (ob.widthM * pxPerM) / 2} y={oy - 3} textAnchor="middle" fontSize={8.5} fontWeight={700} fill={st.stroke} fontFamily="monospace">
                        {ob.label}
                      </text>
                    </g>
                  );
                })}

              {/* Proportional Placed Racks & Perimeter PAC Units */}
              {effectiveRacks.map((r) => {
                if (!isMdc && r.zoneId === 'ac_hall' && !separateAcZone) return null;
                const ox = !isMdc && r.zoneId === 'ac_hall' ? acOriginX : dlcOriginX;
                const oy = !isMdc && r.zoneId === 'ac_hall' ? acOriginY : dlcOriginY;
                const fp = getEffectiveRackFootprintM(r, fac.rackSpecs);
                const rx = ox + r.xM * pxPerM;
                const ry = oy + r.yM * pxPerM;
                const rw = fp.wM * pxPerM;
                const rd = fp.dM * pxPerM;
                const style = RACK_COLORS[r.rackType] ?? RACK_COLORS.compute_dlc;
                const isSel = selectedRackId === r.rackId;
                const isDay2 = r.phaseTag === 'day2_reserved';
                const isPac = r.rackType === 'pac_crah';

                return (
                  <g key={r.rackId} onPointerDown={(e) => handleRackPointerDown(e, r)} style={{ cursor: 'grab' }}>
                    {showClearanceZones && !isPac && (
                      <>
                        <rect x={rx} y={ry - fp.frontM * pxPerM} width={rw} height={fp.frontM * pxPerM} fill="#38BDF8" fillOpacity={0.13} stroke="#38BDF8" strokeOpacity={0.32} strokeDasharray="2 2" />
                        <rect x={rx} y={ry + rd} width={rw} height={fp.rearM * pxPerM} fill="#FB923C" fillOpacity={0.13} stroke="#FB923C" strokeOpacity={0.32} strokeDasharray="2 2" />
                      </>
                    )}
                    <rect
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rd}
                      rx={3}
                      fill={isDay2 ? '#F1F5F9' : style.fill}
                      stroke={isSel ? '#1C1E21' : style.stroke}
                      strokeWidth={isSel ? 2.6 : 1.6}
                      strokeDasharray={isDay2 ? '4 2' : undefined}
                    />
                    <text
                      x={rx + rw / 2}
                      y={ry + rd / 2 + 3}
                      textAnchor="middle"
                      fontSize={isPac ? 8.8 : 7.6}
                      fontWeight={700}
                      fill={isDay2 ? '#64748B' : style.ink}
                      fontFamily="monospace"
                    >
                      {r.label}
                    </text>
                  </g>
                );
              })}

              {/* Scale Bar (Bottom Left) */}
              <g transform={`translate(${padPx}, ${svgH - 16})`}>
                <line x1={0} y1={0} x2={5 * pxPerM} y2={0} stroke="#1C1E21" strokeWidth={2} />
                <line x1={0} y1={-4} x2={0} y2={4} stroke="#1C1E21" strokeWidth={1.6} />
                <line x1={5 * pxPerM} y1={-4} x2={5 * pxPerM} y2={4} stroke="#1C1E21" strokeWidth={1.6} />
                <text x={5 * pxPerM + 6} y={3} fontSize={9.2} fontWeight={700} fill="#1C1E21" fontFamily="monospace">
                  5.0 m scale ({zoomPct}%)
                </text>
              </g>

              {calPts.map((pt, i) => (
                <circle key={i} cx={pt.xPx} cy={pt.yPx} r={5} fill="#D8522B" stroke="#FFFFFF" strokeWidth={2} />
              ))}
            </svg>
          </div>

          {/* Right-Sized MDC Container & Road Trailer Compatibility Schedule (shown in both MDC modes!) */}
          {isMdc && mdcContainerPlan && (
            <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                <strong style={{ fontSize: 12.6 }}>
                  Right-Sized Shipped Containers &amp; Highway Trailer Compatibility Schedule
                </strong>
                <span className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
                  {mdcContainerPlan.summaryLine}
                </span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Container / Bay</th>
                    <th>Role</th>
                    <th>Right-Sized L×W×H</th>
                    <th>Racks / PACs</th>
                    <th>Empty / Pre-Loaded Wt</th>
                    <th>Smallest Compatible Trailer &amp; Transport Note</th>
                  </tr>
                </thead>
                <tbody>
                  {mdcContainerPlan.modules.map((m) => (
                    <tr key={m.moduleId}>
                      <td className="mono-tag" style={{ fontWeight: 700 }}>{m.moduleId}</td>
                      <td>{m.role === 'dlc_compute' ? 'DLC Compute' : 'AC Net/Stg/MMR'}</td>
                      <td className="mono-tag" style={{ fontWeight: 700 }}>
                        {m.lengthM}m × {m.widthM}m × {m.heightM}m
                      </td>
                      <td className="mono-tag">
                        {m.rackCount} racks{m.pacUnitCount > 0 ? ` + ${m.pacUnitCount} PACs` : ''}
                      </td>
                      <td className="mono-tag">
                        {m.emptyShellWeightTonnes}T / <strong>{m.preloadedWeightTonnes}T</strong>
                      </td>
                      <td style={{ fontSize: 11 }}>{m.trailerPermitNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Selected Rack Inspector Bar */}
          {selectedRack && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--anvaya-bg)',
                border: '1px solid var(--anvaya-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                fontSize: 11.4,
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
              </div>
            </div>
          )}

          {fac.obstructions.length > 0 && !isMdc && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="mono-tag" style={{ fontSize: 10, fontWeight: 700 }}>Obstructions:</span>
              {fac.obstructions.map((ob) => (
                <span
                  key={ob.id}
                  className="mono-tag"
                  style={{
                    fontSize: 10,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: '#F1F5F9',
                    border: '1px solid var(--anvaya-border)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  {ob.label} ({ob.xM}m,{ob.yM}m)
                  <button type="button" onClick={() => removeObstruction(ob.id)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, fontWeight: 700 }}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="shell-btn" style={{ padding: '3px 9px', fontSize: 10.6 }} onClick={() => setShowRackSpecsEditor((s) => !s)}>
              {showRackSpecsEditor ? '▴ Hide Per-Rack Dimensions & Clearances' : '✎ Edit Per-Rack Clearances (LAY-01)'}
            </button>
            <button type="button" className="shell-btn" style={{ padding: '3px 9px', fontSize: 10.6 }} onClick={() => setShowSiteGates((s) => !s)}>
              {showSiteGates ? '▴ Hide Clear-Height & Freight Lift Gates' : '✎ Clear-Height, Raised Floor & Freight Lift'}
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
                    <th>Front Clear (m)</th>
                    <th>Rear Clear (m)</th>
                    <th>Weight (kg)</th>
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
                        `Updated ${sp.displayLabel} clearance/size`
                      );
                    };
                    return (
                      <tr key={rt}>
                        <td><strong>{sp.displayLabel}</strong></td>
                        <td><input type="number" step={0.1} className="shell-input" style={{ width: 64 }} value={sp.widthM} onChange={(e) => upd({ widthM: Math.max(0.6, Number(e.target.value) || 0.8) })} /></td>
                        <td><input type="number" step={0.1} className="shell-input" style={{ width: 64 }} value={sp.depthM} onChange={(e) => upd({ depthM: Math.max(0.8, Number(e.target.value) || 1.2) })} /></td>
                        <td><input type="number" step={0.1} className="shell-input" style={{ width: 64 }} value={sp.frontClearanceM} onChange={(e) => upd({ frontClearanceM: Math.max(0.2, Number(e.target.value) || 1.0) })} /></td>
                        <td><input type="number" step={0.1} className="shell-input" style={{ width: 64 }} value={sp.rearClearanceM} onChange={(e) => upd({ rearClearanceM: Math.max(0.2, Number(e.target.value) || 1.0) })} /></td>
                        <td className="mono-tag">{sp.typicalWeightKg} kg</td>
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
                <span>Slab-to-Ceiling Clear Height (m)</span>
                <input type="number" step={0.1} className="shell-input" value={fac.dlcHall.clearHeightM} onChange={(e) => onUpdateFacility({ dlcHall: { ...fac.dlcHall, clearHeightM: Number(e.target.value) || 4.2 } })} />
              </label>
              <label className="intake-field">
                <span>Raised Floor Height (m)</span>
                <input type="number" step={0.1} className="shell-input" value={fac.raisedFloorHeightM} onChange={(e) => onUpdateFacility({ raisedFloorHeightM: Math.max(0, Number(e.target.value) || 0) })} />
              </label>
              <label className="intake-field">
                <span>Floor Level (0 = Ground)</span>
                <input type="number" min={0} max={40} className="shell-input" value={fac.floorLevel} onChange={(e) => onUpdateFacility({ floorLevel: Math.max(0, Number(e.target.value) || 0) })} />
              </label>
              <label className="intake-field">
                <span>Freight Lift Payload (kg)</span>
                <input type="number" step={200} className="shell-input" value={fac.freightLiftCapacityKg} onChange={(e) => onUpdateFacility({ freightLiftCapacityKg: Number(e.target.value) || 2500 })} />
              </label>
            </div>
          )}

          <div style={{ display: 'grid', gap: 5 }}>
            {evalRes.findings.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: '6px 9px',
                  borderRadius: 7,
                  fontSize: 11.4,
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

      {/* 2B. MDC CAMPUS LAND MASTER-PLANNER & AUTO CONTAINER-SIZE OPTIMIZER */}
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
              <span>Phase-2 Future Growth Reserve (%)</span>
              <input type="number" step={10} className="shell-input" value={fac.mdcLand.phase2GrowthPct} onChange={(e) => onUpdateFacility({ mdcLand: { ...fac.mdcLand, phase2GrowthPct: Math.max(0, Number(e.target.value) || 0) } })} />
            </label>
          </div>

          <div className="network-diagram-scroll">
            <svg width={640} height={220} viewBox="0 0 640 220" style={{ display: 'block', background: '#FAF8F3', borderRadius: 10, border: '1px solid var(--anvaya-border)' }}>
              <rect x={14} y={14} width={612} height={192} rx={8} fill="#E2E8F0" stroke="#475569" strokeWidth={2} />
              <text x={24} y={28} fontSize={9.5} fontWeight={700} fill="#334155" fontFamily="monospace">
                GROSS PLOT: {fac.mdcLand.landLengthM}m × {fac.mdcLand.landWidthM}m ({mdcLandEval.grossLandAreaM2.toLocaleString()} m² / {mdcLandEval.grossLandAcres} ac) · {fac.mdcLand.perimeterFireRoadM}m Fire/Truck Road + {fac.mdcLand.trailerTurnRadiusM}m Turn Radius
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
  );
};

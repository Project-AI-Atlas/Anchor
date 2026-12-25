import React, { useMemo, useRef, useState } from 'react';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import type { ComputeStorageDesignInput } from '../../workflow/computeStorageEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  SCALE_OUT_TECH_CATALOG,
  STANDARD_OEM_CABLE_LENGTHS_M,
  type BreakoutPolicyMode,
  type CablePlaneTag,
  type FabricOversubscriptionRatio,
  type InterconnectMediaType,
  type NetworkFabricDesignInput,
  type ScaleOutFabricTechId,
  type SpinePlacementMode,
  type SwitchCoolingClass,
} from '../../workflow/networkFabricEngine';
import type { PhysicalFacilityModel } from '../../workflow/physicalFacilityModel';
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import {
  evaluateClusterTopologyPlan,
  type ClusterTopologyConfig,
  type ClusterTopologyPlan,
} from '../../workflow/clusterTopologyEngine';
import type { SpecialistAgentId } from '../../workflow/pursuitTypes';
import {
  downloadCadBlueprintPng4K,
  downloadCadBlueprintVectorSvg,
  type CadBlueprintMetadata,
} from '../../platform/export/cadBlueprintExporter';
import type { DealBrandingAndIdentity } from '../../workflow/dealBrandingAndRosterStore';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';
import { ClusterTopologyLockInPanel } from './ClusterTopologyLockInPanel';

export interface NetworkFabricStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
  topologyConfig?: ClusterTopologyConfig;
  topologyPlan?: ClusterTopologyPlan;
  dealBranding?: DealBrandingAndIdentity;
  onUpdateTopologyConfig?: (patch: Partial<ClusterTopologyConfig>, changeReason?: string) => void;
  onUpdateNetworkDesign: (patch: Partial<NetworkFabricDesignInput>) => void;
  onHandoffToNetworkSpecialist: () => void;
  onHandoffToSpecialist?: (agentId: SpecialistAgentId) => void;
  onLaunch3dLogicalTwin?: () => void;
}

type PlaneFilterMode = 'ALL' | CablePlaneTag;

const PLANE_COLOR: Record<CablePlaneTag, { stroke: string; badgeBg: string; badgeInk: string; label: string }> = {
  EW: { stroke: '#D8522B', badgeBg: '#FFEDD5', badgeInk: '#9A3412', label: 'EW Scale-Out' },
  STORAGE_RDMA: { stroke: '#0284C7', badgeBg: '#E0F2FE', badgeInk: '#075985', label: 'Storage RDMA' },
  NS: { stroke: '#7C3AED', badgeBg: '#F3E8FF', badgeInk: '#6B21A8', label: 'NS Border/MMR' },
  OOB: { stroke: '#15803D', badgeBg: '#DCFCE7', badgeInk: '#166534', label: 'OOB BMC' },
};

const RACK_STYLE: Record<
  'compute' | 'storage' | 'network_spine' | 'mmr_border',
  { fill: string; stroke: string; tag: string }
> = {
  compute: { fill: '#FFF7ED', stroke: '#D8522B', tag: 'GPU' },
  storage: { fill: '#F0F9FF', stroke: '#0284C7', tag: 'STO' },
  network_spine: { fill: '#1C1E21', stroke: '#D8522B', tag: 'SPINE' },
  mmr_border: { fill: '#FAF5FF', stroke: '#7C3AED', tag: 'MMR' },
};

export const NetworkFabricStudio: React.FC<NetworkFabricStudioProps> = ({
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  playbook,
  topologyConfig,
  topologyPlan,
  dealBranding,
  onUpdateTopologyConfig,
  onUpdateNetworkDesign,
  onHandoffToNetworkSpecialist,
  onHandoffToSpecialist,
  onLaunch3dLogicalTwin,
}) => {
  const safeInput = useMemo(
    () => networkDesign ?? createDefaultNetworkFabricInput(strategyPhysics),
    [networkDesign, strategyPhysics]
  );
  const res = useMemo(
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

  const effectiveTopoPlan = useMemo(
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
        precomputedNet: res,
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
      res,
    ]
  );

  const [planeFilter, setPlaneFilter] = useState<PlaneFilterMode>('ALL');
  const [showFabricParams, setShowFabricParams] = useState<boolean>(false);
  const [exportingCad, setExportingCad] = useState<boolean>(false);
  const svgDiagramRef = useRef<SVGSVGElement>(null);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [showFullSchedule, setShowFullSchedule] = useState<boolean>(false);

  // Compute SVG layout positions for every physical rack across rows
  const svgLayout = useMemo(() => {
    const rackW = 64;
    const rackH = 54;
    const gapX = 12;
    const rowGapY = 104;
    const padX = 24;
    const padTop = 54;

    const maxCols = Math.max(
      4,
      ...res.physicalRacks.map((r) => r.slotIndexInRow + 1)
    );
    const maxRows = Math.max(1, ...res.physicalRacks.map((r) => r.rowIndex + 1));

    const width = Math.max(660, padX * 2 + maxCols * (rackW + gapX) - gapX);
    const height = padTop + maxRows * (rackH + rowGapY) + 28;

    const posById: Record<string, { x: number; y: number; cx: number; cy: number }> = {};
    res.physicalRacks.forEach((rk) => {
      const x = padX + rk.slotIndexInRow * (rackW + gapX);
      const y = padTop + rk.rowIndex * (rackH + rowGapY);
      posById[rk.rackId] = { x, y, cx: x + rackW / 2, cy: y + rackH / 2 };
    });

    return { width, height, rackW, rackH, posById, maxRows };
  }, [res.physicalRacks]);

  const visibleRuns = useMemo(() => {
    return res.cableRuns.filter((run) => {
      if (planeFilter !== 'ALL' && run.plane !== planeFilter) return false;
      if (selectedRackId && run.fromRackId !== selectedRackId && run.toRackId !== selectedRackId) {
        return false;
      }
      return true;
    });
  }, [res.cableRuns, planeFilter, selectedRackId]);

  const selectedRack = useMemo(
    () => (selectedRackId ? res.physicalRacks.find((r) => r.rackId === selectedRackId) || null : null),
    [res.physicalRacks, selectedRackId]
  );

  const selectedRackRuns = useMemo(
    () =>
      selectedRackId
        ? res.cableRuns.filter(
            (r) => r.fromRackId === selectedRackId || r.toRackId === selectedRackId
          )
        : [],
    [res.cableRuns, selectedRackId]
  );

  const handleExportNetworkCad = async (fmt: 'png' | 'svg') => {
    const svg = svgDiagramRef.current;
    if (!svg) return;
    setExportingCad(true);
    try {
      const meta: CadBlueprintMetadata = {
        drawingNumber: 'DWG-02',
        drawingTitle: '4-Plane AI Network Fabric & Rack-to-Rack Cable Topology',
        drawingSubtitle: `${effectiveTopoPlan.effectiveModeLabel} · ${res.scaleOutTechLabel}`,
        wbsCode: 'WBS-2.3',
        clientName: dealBranding?.clientDisplayName || strategyPhysics.clientName || 'AI Factory Deal',
        siteLabel: intakeLedger?.locationCity || 'Site TBD',
        modeLabel: `${res.ewBreakoutFactor}x Breakout · ${res.oversubscriptionLabel}`,
        scaleLabel: 'Logical-Physical Rack Schematic',
        statusStamp: effectiveTopoPlan.config.locked ? 'LOCKED' : 'PROVISIONAL',
        keyMetricsLine1: `${effectiveTopoPlan.totalEwSwitches} EW Sw (${effectiveTopoPlan.ewLeafTotal} L1 / ${effectiveTopoPlan.ewSpineTotal} L2${effectiveTopoPlan.isDragonflyPlus ? ' / 0 L3 DF+' : effectiveTopoPlan.ewSuperSpineTotal > 0 ? ` / ${effectiveTopoPlan.ewSuperSpineTotal} L3` : ' / 0 L3'})`,
        keyMetricsLine2: `${res.totalCableLinearMeters.toLocaleString()} m Cable · ${res.copperSharePct}% Cu / ${res.fiberSharePct}% Fiber · ${res.totalOpticalTransceivers.toLocaleString()} Optics`,
        annotations: [
          `Scale-Up: ${effectiveTopoPlan.scaleUpSummary}`,
          `Switch Cooling: ${res.switchesInSeparateAcZone ? `Separate AC Hall (${res.effectiveInterZoneCorridorM}m corridor)` : 'Inline DLC / In-Rack'}`,
        ],
        legendItems: [
          { label: 'Plane 1: EW Scale-Out (Cu/SMF)', color: '#D8522B', shape: 'line' },
          { label: 'Plane 2: Storage RDMA (A/B)', color: '#0284C7', shape: 'line', dashed: true },
          { label: 'Plane 3: NS Border / MMR (Eth)', color: '#7C3AED', shape: 'line', dashed: true },
          { label: 'Plane 4: OOB BMC Cat6A Copper', color: '#15803D', shape: 'line' },
          { label: 'DLC GPU Compute Rack (Unit Tag)', color: '#D8522B', shape: 'box' },
          { label: 'Network Spine / MMR Rack', color: '#1C1E21', shape: 'box' },
        ],
        branding: dealBranding,
        filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_2d_wired_network_topology`,
      };
      if (fmt === 'svg') {
        downloadCadBlueprintVectorSvg({ sourceSvg: svg, meta });
      } else {
        await downloadCadBlueprintPng4K({ sourceSvg: svg, meta });
      }
    } finally {
      setExportingCad(false);
    }
  };

  return (
    <div className="strategy-studio-canvas">
      {/* 0. INTERACTIVE CLUSTER BUILDING BLOCKS & LOCK-IN Q&A (ARJUN <-> VIKRAM <-> MEERA <-> SIDDHARTH) */}
      {onUpdateTopologyConfig && (
        <ClusterTopologyLockInPanel
          plan={effectiveTopoPlan}
          onUpdateTopologyConfig={onUpdateTopologyConfig}
          onApplyBreakout400g={() =>
            onUpdateNetworkDesign({
              hostPortSpeedGbps: 400,
              ewBreakoutMode: 'auto_by_host_speed',
            })
          }
          onHandoffToSpecialist={onHandoffToSpecialist ?? (() => onHandoffToNetworkSpecialist())}
          onLaunch3dLogicalTwin={onLaunch3dLogicalTwin}
        />
      )}

      {/* 1. HEADER & FABRIC / GEOMETRY CONTROLS */}
      <div className="visual-panel-card" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 11.6, opacity: 0.85 }}>
            <strong>WBS-2.3 Live Fabric:</strong> {res.totalComputeNicPorts.toLocaleString()} Compute NICs + {res.totalStorageRdmaPorts.toLocaleString()} Storage RDMA ports
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {onLaunch3dLogicalTwin && (
              <button
                type="button"
                className="shell-btn primary"
                style={{ padding: '5px 11px', fontSize: 11.2 }}
                onClick={onLaunch3dLogicalTwin}
              >
                🧊 Launch 3D Logical Network Twin
              </button>
            )}
            {!res.isEdgeFleet && showFabricParams && (
              <button
                type="button"
                className={'shell-btn ' + (showFabricParams ? 'primary' : '')}
                style={{ padding: '5px 10px', fontSize: 10.8 }}
                onClick={() => setShowFabricParams((p) => !p)}
              >
                {showFabricParams ? '▴ Hide Parameters' : '▾ Edit Fabric Parameters'}
              </button>
            )}
            <button
              type="button"
              className="shell-btn accent"
              style={{ padding: '5px 11px', fontSize: 11.2 }}
              onClick={onHandoffToNetworkSpecialist}
            >
              🎙 Talk to Network Architect
            </button>
          </div>
        </div>

        {/* 4 Headline KPIs */}
        <div className="studio-kpi-strip">
          <div className="studio-kpi-box">
            <span className="mono-tag">4-PLANE SWITCHES</span>
            <strong>{res.totalSwitchesAllPlanes} Switches</strong>
            <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.78 }}>
              {res.totalLeafSwitches} Leaf · {res.totalSpineSwitches} Spine · ~{res.estimatedAllReduceHopLatencyUs} µs
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">TOTAL CABLE RUNS</span>
            <strong>{res.totalCableLinearMeters.toLocaleString()} m</strong>
            <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.78 }}>
              {(res.totalCopperCables + res.totalFiberCables).toLocaleString()} cables across {res.physicalRacks.length} racks
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">COPPER VS. FIBER SPLIT</span>
            <strong>
              {res.copperSharePct}% Cu / {res.fiberSharePct}% Fiber
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.5, color: 'var(--anvaya-accent)' }}>
              {res.totalOpticalTransceivers.toLocaleString()} Optical Modules
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">NETWORK RACKS &amp; POWER</span>
            <strong>{res.totalNetworkPowerKw} kW IT</strong>
            <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.78 }}>
              {res.networkRackCount} Spine + 1 MMR Rack · {res.opticsAndCablePowerKw} kW optics/AEC
            </span>
          </div>
        </div>

        {/* Editable Fabric & Physical Row Geometry Controls */}
        {!res.isEdgeFleet && (
          <div className="intake-editor-panel">
            <div className="intake-form-grid">
              <label className="intake-field">
                <span>Scale-Out AI Protocol (Plane 1 EW)</span>
                <select
                  className="shell-input"
                  value={safeInput.scaleOutTech}
                  onChange={(e) => {
                    const nextTech = e.target.value as ScaleOutFabricTechId;
                    onUpdateNetworkDesign({
                      scaleOutTech: nextTech,
                      switchRadixPorts: SCALE_OUT_TECH_CATALOG[nextTech].defaultRadix,
                    });
                  }}
                >
                  <option value="infiniband_xdr_800g">800G InfiniBand XDR (64p)</option>
                  <option value="spectrum_x_roce_800g">800G Spectrum-X RoCEv2 (64p)</option>
                  <option value="roce_400g">400G RoCEv2 Ethernet (128p)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Oversubscription Ratio</span>
                <select
                  className="shell-input"
                  value={String(safeInput.oversubscriptionRatio)}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      oversubscriptionRatio: Number(e.target.value) as FabricOversubscriptionRatio,
                    })
                  }
                >
                  <option value="1">1:1 Non-Blocking Fat-Tree</option>
                  <option value="1.5">1.5:1 Balanced AI Fabric</option>
                  <option value="2">2:1 Oversubscribed (Serving)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Copper vs. Fiber Media Policy</span>
                <select
                  className="shell-input"
                  value={safeInput.interconnectMedia}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      interconnectMedia: e.target.value as InterconnectMediaType,
                    })
                  }
                >
                  <option value="auto_reach_hybrid">Auto-Reach Hybrid (&lt;=3m DAC, &lt;=5m AEC, &gt;5m Fiber)</option>
                  <option value="dac_copper_short">DAC Copper (&lt;=3m) + Optical Spine</option>
                  <option value="aec_active_copper">Active Copper AEC (&lt;=5m) + Optical</option>
                  <option value="osfp_dr8_optical">100% Full Optical (OSFP SMF Fiber)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Spine Rack Placement</span>
                <select
                  className="shell-input"
                  value={safeInput.spinePlacement}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      spinePlacement: e.target.value as SpinePlacementMode,
                    })
                  }
                >
                  <option value="middle_of_row">Middle-of-Row (MoR · Shorter Copper)</option>
                  <option value="end_of_row">End-of-Row (EoR · Longer Runs)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Host NIC Speed &amp; Usable Port Breakout</span>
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
                  <option value="800">800G Host (1:1 Native · {res.ewUsableLogicalPortsPerSwitch} ports/sw)</option>
                  <option value="400">400G Host (2x400G Breakout · 2x usable ports)</option>
                  <option value="200">200G Host (4x200G Quad Breakout · max ports)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Switch Cooling &amp; Hall Placement (NET-02)</span>
                <select
                  className="shell-input"
                  value={safeInput.switchCoolingClass ?? 'dlc_liquid'}
                  onChange={(e) =>
                    onUpdateNetworkDesign({
                      switchCoolingClass: e.target.value as SwitchCoolingClass,
                    })
                  }
                >
                  <option value="dlc_liquid">DLC Liquid-Cooled Switches (Inline DLC Hall)</option>
                  <option value="ac_air">AC Air-Cooled Switches (Separate AC Hall / CRAH)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>NS Access Redundancy &amp; Spares %</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={safeInput.nsDualPortActiveActive !== false}
                      onChange={(e) =>
                        onUpdateNetworkDesign({ nsDualPortActiveActive: e.target.checked })
                      }
                    />
                    2x Dual-Port NS
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    className="shell-input"
                    style={{ width: 58, padding: '2px 6px' }}
                    title="Optical Transceiver & Cable Spares Reserve %"
                    value={safeInput.sparesReservePct ?? 5}
                    onChange={(e) =>
                      onUpdateNetworkDesign({ sparesReservePct: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                  <span className="mono-tag" style={{ fontSize: 10 }}>% spares</span>
                </div>
              </label>

              <label className="intake-field">
                <span>Rack Pitch Width (m)</span>
                <input
                  type="number"
                  min={0.6}
                  max={1.4}
                  step={0.1}
                  className="shell-input"
                  value={safeInput.rackPitchMeters}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0.6) onUpdateNetworkDesign({ rackPitchMeters: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>Overhead Tray Rise + Drop (m)</span>
                <input
                  type="number"
                  min={1.5}
                  max={8}
                  step={0.2}
                  className="shell-input"
                  value={safeInput.overheadTrayDropMeters}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1.5)
                      onUpdateNetworkDesign({ overheadTrayDropMeters: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>Racks per Row</span>
                <input
                  type="number"
                  min={4}
                  max={24}
                  step={1}
                  className="shell-input"
                  value={safeInput.racksPerRow}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 4) onUpdateNetworkDesign({ racksPerRow: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>North-South MMR Uplink (Gbps)</span>
                <input
                  type="number"
                  min={200}
                  max={12800}
                  step={200}
                  className="shell-input"
                  value={safeInput.northSouthUplinkGbps}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 200)
                      onUpdateNetworkDesign({ northSouthUplinkGbps: v });
                  }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11.8 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={safeInput.dedicatedStorageFabric}
                  onChange={(e) =>
                    onUpdateNetworkDesign({ dedicatedStorageFabric: e.target.checked })
                  }
                />
                <strong>Dedicated Plane 2 Storage RDMA Fabric</strong> (isolates G3.5 KV &amp; G4 checkpoints)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={safeInput.oobRedundantPairsPerRow}
                  onChange={(e) =>
                    onUpdateNetworkDesign({ oobRedundantPairsPerRow: e.target.checked })
                  }
                />
                <strong>Redundant A/B OOB BMC Switches per Row</strong>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 2. INTERACTIVE FULL RACK-TO-RACK NETWORK CABLE DIAGRAM (EW / STORAGE / NS / OOB) */}
      <div className="visual-panel-card" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 13.8 }}>
              Full Rack-to-Rack Cable Topology Diagram ({res.physicalRacks.length} Racks · EW, Storage RDMA, NS &amp; OOB)
            </strong>
            <div style={{ fontSize: 11.2, opacity: 0.78 }}>
              Solid lines = Copper (DAC / AEC / Cat6A) · Dashed lines = SMF Optical Fiber. Click any rack to inspect its exact cable schedule.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(
              [
                { id: 'ALL', label: 'All Planes' },
                { id: 'EW', label: 'EW Scale-Out' },
                { id: 'STORAGE_RDMA', label: 'Storage RDMA' },
                { id: 'NS', label: 'NS Border/MMR' },
                { id: 'OOB', label: 'OOB BMC' },
              ] as Array<{ id: PlaneFilterMode; label: string }>
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                className={'shell-btn ' + (planeFilter === btn.id ? 'accent' : '')}
                style={{ padding: '3px 8px', fontSize: 10.6 }}
                onClick={() => setPlaneFilter(btn.id)}
              >
                {btn.label}
              </button>
            ))}
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 8px', fontSize: 10.4 }}
              disabled={exportingCad}
              title="Download 4K (3840×2160) CAD PNG of fully wired rack-to-rack network diagram"
              onClick={() => void handleExportNetworkCad('png')}
            >
              {exportingCad ? '⏳ 4K…' : '⬇ 4K PNG'}
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 8px', fontSize: 10.4 }}
              title="Download infinite-zoom Vector SVG CAD sheet of fully wired network diagram"
              onClick={() => void handleExportNetworkCad('svg')}
            >
              ⬇ SVG
            </button>
            {selectedRackId && (
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 10.6 }}
                onClick={() => setSelectedRackId(null)}
              >
                ✕ Show All Racks
              </button>
            )}
          </div>
        </div>

        {/* Interactive SVG Topology Canvas */}
        <div className="network-diagram-scroll">
          <svg
            ref={svgDiagramRef}
            width={svgLayout.width}
            height={svgLayout.height}
            viewBox={`0 0 ${svgLayout.width} ${svgLayout.height}`}
            style={{ display: 'block', background: '#FAF8F3', borderRadius: 10, border: '1px solid var(--anvaya-border)' }}
          >
            {/* Legend Bar */}
            <g transform="translate(18, 18)">
              <line x1={0} y1={0} x2={18} y2={0} stroke="#D8522B" strokeWidth={2.5} />
              <text x={24} y={4} fontSize={10.5} fill="#1C1E21" fontFamily="monospace">EW Copper/Optical</text>
              <line x1={155} y1={0} x2={173} y2={0} stroke="#0284C7" strokeWidth={2.2} strokeDasharray="5 3" />
              <text x={179} y={4} fontSize={10.5} fill="#1C1E21" fontFamily="monospace">Storage RDMA</text>
              <line x1={275} y1={0} x2={293} y2={0} stroke="#7C3AED" strokeWidth={2} strokeDasharray="4 3" />
              <text x={299} y={4} fontSize={10.5} fill="#1C1E21" fontFamily="monospace">NS Fiber (MMR)</text>
              <line x1={405} y1={0} x2={423} y2={0} stroke="#15803D" strokeWidth={1.6} />
              <text x={429} y={4} fontSize={10.5} fill="#1C1E21" fontFamily="monospace">OOB Cat6A Copper</text>
            </g>

            {/* Cable Arcs across Racks */}
            {visibleRuns.map((run, idx) => {
              const pFrom = svgLayout.posById[run.fromRackId];
              const pTo = svgLayout.posById[run.toRackId];
              if (!pFrom || !pTo || run.fromRackId === run.toRackId) return null;

              const color = PLANE_COLOR[run.plane].stroke;
              const isFiber = run.medium === 'fiber_smf';
              const yOff =
                run.plane === 'EW'
                  ? -24 - (idx % 3) * 5
                  : run.plane === 'STORAGE_RDMA'
                    ? -14
                    : run.plane === 'NS'
                      ? 26
                      : 38;
              const startY = run.plane === 'EW' || run.plane === 'STORAGE_RDMA' ? pFrom.y : pFrom.y + svgLayout.rackH;
              const endY = run.plane === 'EW' || run.plane === 'STORAGE_RDMA' ? pTo.y : pTo.y + svgLayout.rackH;
              const ctrlY = Math.min(startY, endY) + yOff;
              const midX = (pFrom.cx + pTo.cx) / 2;

              return (
                <g key={run.runId}>
                  <path
                    d={`M ${pFrom.cx} ${startY} Q ${midX} ${ctrlY} ${pTo.cx} ${endY}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={selectedRackId ? 2.2 : 1.4}
                    strokeOpacity={selectedRackId ? 0.92 : 0.55}
                    strokeDasharray={isFiber ? '5 3' : undefined}
                  />
                  {selectedRackId && (
                    <text
                      x={midX}
                      y={ctrlY + (yOff < 0 ? 6 : -3)}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={700}
                      fill={color}
                      fontFamily="monospace"
                    >
                      {run.plane}: {run.cableCount}×{run.standardLengthMeters}m ({isFiber ? 'SMF' : 'Cu'})
                    </text>
                  )}
                </g>
              );
            })}

            {/* Physical Rack Boxes */}
            {res.physicalRacks.map((rk) => {
              const pos = svgLayout.posById[rk.rackId];
              if (!pos) return null;
              const st = RACK_STYLE[rk.rackKind];
              const isSelected = selectedRackId === rk.rackId;
              const isDark = rk.rackKind === 'network_spine';
              const unitTag = rk.rackKind === 'compute' ? effectiveTopoPlan.rackIdToUnitMap[rk.rackId] : undefined;

              return (
                <g
                  key={rk.rackId}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedRackId((prev) => (prev === rk.rackId ? null : rk.rackId))}
                >
                  <rect
                    width={svgLayout.rackW}
                    height={svgLayout.rackH}
                    rx={7}
                    fill={st.fill}
                    stroke={isSelected ? '#1C1E21' : unitTag ? unitTag.accentColor : st.stroke}
                    strokeWidth={isSelected ? 2.8 : 1.5}
                  />
                  {unitTag && (
                    <g>
                      <rect
                        x={svgLayout.rackW - 34}
                        y={-7}
                        width={34}
                        height={12}
                        rx={4}
                        fill={unitTag.accentColor}
                      />
                      <text
                        x={svgLayout.rackW - 17}
                        y={1}
                        textAnchor="middle"
                        fontSize={7.2}
                        fontWeight={700}
                        fill="#FFFFFF"
                        fontFamily="monospace"
                      >
                        {unitTag.shortLabel}
                      </text>
                    </g>
                  )}
                  <text
                    x={svgLayout.rackW / 2}
                    y={15}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={700}
                    fill={isDark ? '#FAF8F3' : '#1C1E21'}
                    fontFamily="monospace"
                  >
                    {rk.rackId}
                  </text>
                  <text
                    x={svgLayout.rackW / 2}
                    y={29}
                    textAnchor="middle"
                    fontSize={8.5}
                    fill={isDark ? '#FDBA74' : st.stroke}
                    fontWeight={700}
                    fontFamily="monospace"
                  >
                    {rk.rackKind === 'compute'
                      ? `${rk.gpuCount} GPU`
                      : rk.rackKind === 'storage'
                        ? `${rk.storageRdmaPorts || rk.ewPorts}p STO`
                        : rk.rackKind === 'network_spine'
                          ? `${res.totalLeafSwitches}L/${res.totalSpineSwitches}S`
                          : 'NS+OOB'}
                  </text>
                  <text
                    x={svgLayout.rackW / 2}
                    y={44}
                    textAnchor="middle"
                    fontSize={8.2}
                    fill={isDark ? '#CBD5E1' : '#555A60'}
                    fontFamily="monospace"
                  >
                    {rk.nodeCount}n · {rk.powerKw}kW
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Rack Cable Inspector */}
        {selectedRack && (
          <div className="intake-editor-panel" style={{ borderColor: 'var(--anvaya-accent)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <strong style={{ fontSize: 12.6 }}>
                Rack {selectedRack.rackId} ({selectedRack.label}) — {selectedRack.nodeCount} Nodes · {selectedRack.powerKw} kW
              </strong>
              <span className="mono-tag" style={{ fontSize: 10 }}>
                Row {selectedRack.rowIndex + 1}, Slot {selectedRack.slotIndexInRow + 1}
              </span>
            </div>
            <div style={{ display: 'grid', gap: 5 }}>
              {selectedRackRuns.map((r) => (
                <div
                  key={r.runId}
                  className="mono-tag"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                    padding: '5px 8px',
                    borderRadius: 6,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontSize: 10.6,
                  }}
                >
                  <span>
                    <strong style={{ color: PLANE_COLOR[r.plane].stroke }}>[{r.plane}]</strong>{' '}
                    {r.fromRackId} → {r.toRackId} · <strong>{r.cableCount} cables</strong> @{' '}
                    <strong>{r.standardLengthMeters}m</strong> (calc {r.calculatedMeters}m)
                  </span>
                  <span>
                    {r.mediumLabel} · {r.totalLinearMeters.toLocaleString()} m
                    {r.transceiversCount > 0 ? ` · ${r.transceiversCount} optics` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. CONSOLIDATED CABLE LENGTH & COPPER-VS-FIBER BOM TABLE (PRICING-READY FOR WAVE D) */}
      <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: 13.5 }}>
            Consolidated Cable Length, Copper vs. Fiber &amp; Optics BOM Rollup (Feeds Wave D Pricing)
          </strong>
          <button
            type="button"
            className="shell-btn"
            style={{ padding: '3px 8px', fontSize: 10.6 }}
            onClick={() => setShowFullSchedule((s) => !s)}
          >
            {showFullSchedule ? '▾ Hide Per-Rack Cable Runs' : `▸ View All ${res.cableRuns.length} Rack-to-Rack Runs`}
          </button>
        </div>

        <div
          style={{
            padding: '9px 11px',
            borderRadius: 9,
            background: '#FAF8F3',
            border: '1px solid var(--anvaya-border)',
            display: 'grid',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.2 }}>
              OEM Purchasable Cable Length Matrix (Copper vs. SMF Fiber · Playbook NET-06)
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)', fontWeight: 700 }}>
              Switch-Side Finned Optics: {res.switchSideOpticalTransceivers.toLocaleString()} · Host-Side Flat-Top: {res.hostSideOpticalTransceivers.toLocaleString()} · +{res.sparesOpticalTransceivers.toLocaleString()} Spares ({res.sparesReservePct}%)
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STANDARD_OEM_CABLE_LENGTHS_M.map((lenM) => {
              const cu = res.copperByLengthM[lenM] || 0;
              const fi = res.fiberByLengthM[lenM] || 0;
              const active = cu > 0 || fi > 0;
              return (
                <div
                  key={lenM}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 7,
                    border: `1px solid ${active ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                    background: active ? '#FFFFFF' : '#F8FAFC',
                    opacity: active ? 1 : 0.52,
                    minWidth: 74,
                  }}
                >
                  <div className="mono-tag" style={{ fontSize: 10, fontWeight: 700 }}>{lenM} m</div>
                  <div className="mono-tag" style={{ fontSize: 9.4, color: '#9A3412' }}>Cu: {cu.toLocaleString()}</div>
                  <div className="mono-tag" style={{ fontSize: 9.4, color: '#0369A1' }}>SMF: {fi.toLocaleString()}</div>
                </div>
              );
            })}
          </div>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Plane</th>
              <th>Cable / Medium SKU</th>
              <th>Std Len</th>
              <th>Qty</th>
              <th>Linear Meters</th>
              <th>Optical Modules</th>
              <th>Power (W)</th>
            </tr>
          </thead>
          <tbody>
            {res.cableLengthSummary.map((b) => {
              const pc = PLANE_COLOR[b.plane];
              return (
                <tr key={b.bucketKey}>
                  <td>
                    <span
                      className="mono-tag"
                      style={{
                        fontSize: 9.5,
                        padding: '2px 6px',
                        borderRadius: 99,
                        fontWeight: 700,
                        background: pc.badgeBg,
                        color: pc.badgeInk,
                      }}
                    >
                      {pc.label}
                    </span>
                  </td>
                  <td>
                    <strong>{b.skuSpec}</strong>
                    <div style={{ fontSize: 10.5, opacity: 0.75 }}>{b.mediumLabel}</div>
                  </td>
                  <td className="mono-tag" style={{ fontWeight: 700 }}>{b.standardLengthMeters} m</td>
                  <td className="mono-tag" style={{ fontWeight: 700 }}>{b.cableCount.toLocaleString()}</td>
                  <td className="mono-tag">{b.totalLinearMeters.toLocaleString()} m</td>
                  <td className="mono-tag">{b.transceiversCount > 0 ? b.transceiversCount.toLocaleString() : '— (Copper)'}</td>
                  <td className="mono-tag">{b.estimatedWatts.toLocaleString()} W</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {showFullSchedule && (
          <div style={{ marginTop: 8, overflowX: 'auto' }}>
            <strong style={{ fontSize: 12.2, display: 'block', marginBottom: 6 }}>
              Detailed Rack-to-Rack Cable Schedule ({res.cableRuns.length} Runs)
            </strong>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Plane</th>
                  <th>From → To</th>
                  <th>Cables</th>
                  <th>Calc / Std Length</th>
                  <th>Medium</th>
                  <th>Linear m</th>
                </tr>
              </thead>
              <tbody>
                {res.cableRuns.map((r) => (
                  <tr key={r.runId}>
                    <td className="mono-tag" style={{ color: PLANE_COLOR[r.plane].stroke, fontWeight: 700 }}>{r.plane}</td>
                    <td className="mono-tag">{r.fromRackId} → {r.toRackId}</td>
                    <td className="mono-tag">{r.cableCount}</td>
                    <td className="mono-tag">{r.calculatedMeters}m → <strong>{r.standardLengthMeters}m</strong></td>
                    <td style={{ fontSize: 11 }}>{r.mediumLabel}</td>
                    <td className="mono-tag">{r.totalLinearMeters.toLocaleString()} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. AUDITABLE STEP 1 -> STEP 5 NETWORK CALCULATION LEDGER */}
      <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
        <strong style={{ fontSize: 13.5 }}>Auditable Step-by-Step Network &amp; Cabling Derivation</strong>
        <table className="data-table">
          <thead>
            <tr>
              <th>Step</th>
              <th>Derivation Step</th>
              <th>Formula Applied</th>
              <th>Exact Result</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {res.calculationSteps.map((s) => (
              <tr key={s.stepNumber}>
                <td className="mono-tag" style={{ fontWeight: 700 }}>#{s.stepNumber}</td>
                <td>
                  <strong>{s.title}</strong>
                  <div style={{ fontSize: 10.6, opacity: 0.75 }}>{s.note}</div>
                </td>
                <td className="mono-tag" style={{ fontSize: 10.5 }}>{s.formulaDisplay}</td>
                <td className="mono-tag" style={{ fontWeight: 700, color: 'var(--anvaya-accent)' }}>
                  {s.resultDisplay}
                </td>
                <td>
                  <span
                    className="mono-tag"
                    style={{
                      fontSize: 9.2,
                      padding: '1px 6px',
                      borderRadius: 99,
                      fontWeight: 700,
                      background: s.provenance === 'USER_LOCKED' ? '#DCFCE7' : '#FFEDD5',
                      color: s.provenance === 'USER_LOCKED' ? '#166534' : '#9A3412',
                    }}
                  >
                    {s.provenance === 'USER_LOCKED' ? 'LOCKED' : 'STANDARD'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

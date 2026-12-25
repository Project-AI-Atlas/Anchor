import React, { useMemo, useRef, useState } from 'react';
import {
  downloadCadBlueprintPng4K,
  downloadCadBlueprintVectorSvg,
  type CadBlueprintMetadata,
} from '../../platform/export/cadBlueprintExporter';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import type { ClusterTopologyPlan } from '../../workflow/clusterTopologyEngine';
import type { ComputeStorageDesignInput } from '../../workflow/computeStorageEngine';
import type { DealBrandingAndIdentity } from '../../workflow/dealBrandingAndRosterStore';
import {
  evaluateMdcDeepEngineering,
  type AcousticShieldTierId,
  type BatteryChemistryId,
  type ContainerPanelTypeId,
  type ElectricalRedundancyId,
  type HeatRejectionPlantId,
  type MdcDeepEngineeringConfig,
  type PowerDistributionId,
  type UpsArchitectureId,
  type UptimeTierId,
} from '../../workflow/mdcDeepEngineeringEngine';
import type { NetworkFabricDesignInput } from '../../workflow/networkFabricEngine';
import type { PhysicalFacilityModel } from '../../workflow/physicalFacilityModel';
import type { AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import type { SpecialistAgentId } from '../../workflow/pursuitTypes';
import type { SiteMdcDesignInput } from '../../workflow/siteGeographyAshraeEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export type MdcDeepViewMode = 'container_spec' | 'electrical_sld' | 'thermal_water_pue' | 'fire_vesda_ibms';

export interface MdcDeepEngineeringStudioProps {
  activeSubView: MdcDeepViewMode;
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  physicalFacility?: PhysicalFacilityModel;
  siteMdcInput?: SiteMdcDesignInput;
  playbook?: AnchorPlaybookSet;
  topologyPlan?: ClusterTopologyPlan;
  dealBranding?: DealBrandingAndIdentity;
  mdcConfig: MdcDeepEngineeringConfig;
  onUpdateMdcConfig: (patch: Partial<MdcDeepEngineeringConfig>) => void;
  onAdoptEngineeredPue?: (choice: 'keep_contractual' | 'adopt_engineered') => void;
  onLaunch3dPreset?: (preset: 'single_container' | 'under_floor' | 'yard_electrical' | 'yard_cooling' | 'campus_fit') => void;
  onHandoffToSpecialist?: (agentId: SpecialistAgentId) => void;
}

export const MdcDeepEngineeringStudio: React.FC<MdcDeepEngineeringStudioProps> = ({
  activeSubView,
  strategyPhysics,
  computeDesign,
  networkDesign,
  intakeLedger,
  physicalFacility,
  siteMdcInput,
  playbook,
  topologyPlan,
  dealBranding,
  mdcConfig,
  onUpdateMdcConfig,
  onAdoptEngineeredPue,
  onLaunch3dPreset,
  onHandoffToSpecialist,
}) => {
  const [exporting, setExporting] = useState<boolean>(false);
  const sldSvgRef = useRef<SVGSVGElement>(null);
  const containerSvgRef = useRef<SVGSVGElement>(null);
  const waterLoopSvgRef = useRef<SVGSVGElement>(null);
  const fireIbmsSvgRef = useRef<SVGSVGElement>(null);

  const res = useMemo(
    () =>
      evaluateMdcDeepEngineering({
        strategyPhysics,
        computeDesign,
        networkDesign,
        intakeLedger,
        physicalFacility,
        siteMdcInput,
        playbook,
        topologyPlan,
        config: mdcConfig,
      }),
    [
      strategyPhysics,
      computeDesign,
      networkDesign,
      intakeLedger,
      physicalFacility,
      siteMdcInput,
      playbook,
      topologyPlan,
      mdcConfig,
    ]
  );

  const { electrical, thermal, container, fireAndIbms, acoustic, pueFeedback, inconsistencies } = res;

  const handleExportCad = async (fmt: 'png' | 'svg') => {
    const targetSvg =
      activeSubView === 'electrical_sld'
        ? sldSvgRef.current
        : activeSubView === 'container_spec'
          ? containerSvgRef.current
          : activeSubView === 'fire_vesda_ibms'
            ? fireIbmsSvgRef.current
            : waterLoopSvgRef.current;
    if (!targetSvg) return;
    setExporting(true);
    try {
      const meta: CadBlueprintMetadata =
        activeSubView === 'electrical_sld'
          ? {
              drawingNumber: 'DWG-05',
              drawingTitle: 'Electrical Single-Line Diagram (SLD), Switchgear, UPS & Diesel Stock',
              drawingSubtitle: `${electrical.uptimeTierLabel} · ${electrical.redundancyLabel}`,
              wbsCode: 'WBS-3.1',
              clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
              siteLabel: res.siteDisplayName,
              modeLabel: `${mdcConfig.htVoltageKv}kV HT · ${electrical.dgCountTotal}×DG (${mdcConfig.dieselAutonomyHours}h Diesel)`,
              scaleLabel: 'Schematic (NTS)',
              statusStamp: 'PROVISIONAL',
              keyMetricsLine1: `Demand: ${electrical.totalFacilityDemandKva.toLocaleString()} kVA · ${electrical.transformerCountTotal}×${electrical.transformerRatingKva}kVA Tx · ${electrical.upsCountTotal}×${electrical.upsUnitRatingKva}kVA UPS`,
              keyMetricsLine2: `Bulk Diesel: ${electrical.dieselBulkStockLiters.toLocaleString()} L (${electrical.dieselBulkTankCount} Tanks) · Elec Loss: ${electrical.electricalLossPct}%`,
              legendItems: [
                { label: `${mdcConfig.htVoltageKv}kV Utility HT Intake & RMU`, color: '#DC2626', shape: 'line' },
                { label: '415V Main LT PCC / ACB / ATS', color: '#D97706', shape: 'box' },
                { label: 'DG Sets + PESO Bunded Diesel Tanks', color: '#78350F', shape: 'box' },
                { label: 'Modular UPS + Li-Ion/VRLA Battery', color: '#0284C7', shape: 'box' },
                { label: 'Dual-Feed A+B Busway & Rack rPDUs', color: '#15803D', shape: 'line' },
              ],
              branding: dealBranding,
              filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_electrical_sld`,
            }
          : activeSubView === 'container_spec'
            ? {
                drawingNumber: 'DWG-06',
                drawingTitle: 'MDC Container Structural Cutaway & Under-False-Floor Utility Section',
                drawingSubtitle: `${container.scopeLabel} · ${container.moduleOuterDimensionsM}`,
                wbsCode: 'WBS-3.1',
                clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
                siteLabel: res.siteDisplayName,
                modeLabel: `${mdcConfig.raisedFloorHeightMm}mm Raised Floor · +${mdcConfig.plinthElevationMm}mm RCC Plinth`,
                scaleLabel: 'Cross-Section 1:25',
                statusStamp: 'PROVISIONAL',
                keyMetricsLine1: `${container.fireResistanceRating} · ${container.ingressProtection} · ${container.seismicDesignSpec.split('—')[0].trim()}`,
                keyMetricsLine2: `Floor Load: ${container.floorLoadKgPerM2.toLocaleString()} kg/m² · Under-Floor SS316 ${thermal.headerPipeDnLabel}`,
                legendItems: [
                  { label: '2.5m DLC Compute Rack (265 kW)', color: '#EA580C', shape: 'box' },
                  { label: 'Overhead Segregated Busway & Fiber Trays', color: '#7C3AED', shape: 'line' },
                  { label: 'False Floor Deck (Calcium Sulphate)', color: '#334155', shape: 'box' },
                  { label: `Under-Floor SS316 Supply (${mdcConfig.dlcSupplyTempC}°C)`, color: '#0284C7', shape: 'line' },
                  { label: `Under-Floor SS316 Return (${mdcConfig.dlcSupplyTempC + mdcConfig.dlcDeltaTC}°C)`, color: '#DC2626', shape: 'line' },
                  { label: 'Leak-Detection Rope & Stainless Drip Tray', color: '#15803D', shape: 'line', dashed: true },
                ],
                branding: dealBranding,
                filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_container_underfloor_section`,
              }
            : activeSubView === 'fire_vesda_ibms'
              ? {
                  drawingNumber: 'DWG-08',
                  drawingTitle: 'VESDA-E Fire Suppression (Novec 1230), IBMS / EPMS & Physical Security',
                  drawingSubtitle: `Protected Volume ${fireAndIbms.protectedVolumeM3.toLocaleString()} m³ · ${fireAndIbms.ibmsTotalIoPoints.toLocaleString()} IBMS I/O Points`,
                  wbsCode: 'WBS-3.1',
                  clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
                  siteLabel: res.siteDisplayName,
                  modeLabel: `${fireAndIbms.vesdaDetectorCount}× VESDA-E · ${fireAndIbms.cleanAgentCylinderCount}×80kg Novec 1230`,
                  scaleLabel: 'Architecture Schematic (NTS)',
                  statusStamp: 'PROVISIONAL' as const,
                  keyMetricsLine1: `VESDA: ${fireAndIbms.vesdaDetectorCount} Detectors (${fireAndIbms.vesdaCapillaryPoints} pts) · Novec: ${fireAndIbms.cleanAgentMassKg} kg (${fireAndIbms.cleanAgentDesignConcPct}%)`,
                  keyMetricsLine2: `IBMS/EPMS: ${fireAndIbms.ibmsTotalIoPoints.toLocaleString()} I/O · ${fireAndIbms.cctvCameraCount} CCTV · ${fireAndIbms.accessControlDoors} Biometric Doors`,
                  legendItems: [
                    { label: 'VESDA-E Laser Aspirating Pipe Network', color: '#DC2626', shape: 'line' as const },
                    { label: 'Novec 1230 Clean-Agent Manifold', color: '#EA580C', shape: 'box' as const },
                    { label: 'HA IBMS / DCIM / EPMS Core', color: '#0284C7', shape: 'box' as const },
                    { label: '2FA Biometric Access & 4K CCTV', color: '#7C3AED', shape: 'box' as const },
                  ],
                  branding: dealBranding,
                  filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_fire_vesda_ibms`,
                }
              : {
                  drawingNumber: 'DWG-07',
                drawingTitle: 'Thermal Heat Rejection, Primary Water Loop, Pumps & Storage Tanks P&ID',
                drawingSubtitle: `${thermal.plantLabel} · Eng. PUE ${pueFeedback.bottomUpEngineeredPue}`,
                wbsCode: 'WBS-3.1',
                clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
                siteLabel: res.siteDisplayName,
                modeLabel: `W${mdcConfig.dlcSupplyTempC} ΔT=${mdcConfig.dlcDeltaTC}K · ${mdcConfig.glycolPct}% PG`,
                scaleLabel: 'Hydronic P&ID (NTS)',
                statusStamp: 'PROVISIONAL',
                keyMetricsLine1: `Flow: ${thermal.totalPrimaryFlowM3PerHr} m³/hr (${thermal.primaryPumpDutyCount}+${thermal.primaryPumpStandbyCount} Pumps) · Buffer: ${thermal.bufferTankLiters.toLocaleString()} L`,
                keyMetricsLine2: `Makeup Storage: ${thermal.makeupWaterStorageM3} m³ (${mdcConfig.waterMakeupAutonomyHours}h) · Cooling Parasitic: ${thermal.coolingParasiticKw} kW`,
                legendItems: [
                  { label: `Cold/Warm Supply Header (${thermal.headerPipeDnLabel})`, color: '#0284C7', shape: 'line' },
                  { label: 'Warm Return Header to Coolers', color: '#DC2626', shape: 'line' },
                  { label: 'N+1 Primary VFD Water Pump Skid', color: '#0F766E', shape: 'box' },
                  { label: 'Insulated Thermal Buffer & Makeup Tanks', color: '#0369A1', shape: 'box' },
                  { label: 'In-Rack CDU & Residual Air PACs', color: '#EA580C', shape: 'box' },
                ],
                branding: dealBranding,
                filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_thermal_water_loop_pid`,
              };

      if (fmt === 'svg') {
        downloadCadBlueprintVectorSvg({ sourceSvg: targetSvg, meta });
      } else {
        await downloadCadBlueprintPng4K({ sourceSvg: targetSvg, meta });
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {/* PROACTIVE CROSS-DOMAIN INCONSISTENCY & CLOSED-LOOP PUE BANNER (ALWAYS VISIBLE WHEN RELEVANT!) */}
      {inconsistencies.length > 0 && (
        <div
          className="visual-panel-card"
          style={{
            gap: 7,
            padding: '9px 12px',
            borderColor: inconsistencies.some((x) => x.severity === 'critical') ? '#DC2626' : '#F59E0B',
            background: '#FFFBEB',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.2, color: '#92400E' }}>
              ⚠ Cross-Domain Engineering Checks &amp; Decisions Needed ({inconsistencies.length})
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, color: '#0F172A', fontWeight: 700 }}>
              Assumed PUE {pueFeedback.assumedContractualPue} vs. Engineered PUE {pueFeedback.bottomUpEngineeredPue}
            </span>
          </div>
          <div style={{ display: 'grid', gap: 5 }}>
            {inconsistencies.map((inc) => (
              <div
                key={inc.id}
                style={{
                  padding: '6px 9px',
                  borderRadius: 7,
                  background: '#FFFFFF',
                  border: `1px solid ${inc.severity === 'critical' ? '#FCA5A5' : '#FDE68A'}`,
                  fontSize: 11,
                  display: 'grid',
                  gap: 3,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong>
                    {inc.severity === 'critical' ? '🔴 ' : '🟡 '}
                    {inc.title} <span style={{ opacity: 0.65, fontWeight: 500 }}>({inc.domainPair})</span>
                  </strong>
                  {onHandoffToSpecialist && (
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '1px 7px', fontSize: 9.8 }}
                      onClick={() => onHandoffToSpecialist(inc.ownerAgentId)}
                    >
                      🎙 Discuss w/ Specialist
                    </button>
                  )}
                </div>
                <div style={{ opacity: 0.85 }}>{inc.detail}</div>
                <div style={{ color: '#0369A1', fontWeight: 600 }}>Decision Ask: {inc.questionForUser}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 1: INDIVIDUAL CONTAINER STRUCTURAL & UNDER-FALSE-FLOOR CUTAWAY
         ===================================================================== */}
      {activeSubView === 'container_spec' && (
        <div className="visual-panel-card" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 13.8 }}>
                📦 Container Structural Engineering &amp; Under-False-Floor Cutaway (DWG-06)
              </strong>
              <div style={{ fontSize: 11.2, opacity: 0.8 }}>
                {container.scopeLabel} · {container.moduleOuterDimensionsM} · Loaded Weight ~{container.moduleWeightLoadedTons} T
              </div>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={'shell-btn ' + (mdcConfig.inspectionScope === 'single_container' ? 'primary' : '')}
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                onClick={() => onUpdateMdcConfig({ inspectionScope: 'single_container' })}
              >
                Single Container
              </button>
              <button
                type="button"
                className={'shell-btn ' + (mdcConfig.inspectionScope === 'full_hall' ? 'primary' : '')}
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                onClick={() => onUpdateMdcConfig({ inspectionScope: 'full_hall' })}
              >
                Full Hall
              </button>
              <button
                type="button"
                className={'shell-btn ' + (mdcConfig.underFloorCutaway ? 'accent' : '')}
                style={{ padding: '3px 8px', fontSize: 10.4 }}
                onClick={() => onUpdateMdcConfig({ underFloorCutaway: !mdcConfig.underFloorCutaway })}
              >
                {mdcConfig.underFloorCutaway ? '✂ Under-Floor Cutaway ON' : 'Show Under-Floor'}
              </button>
              {onLaunch3dPreset && (
                <button
                  type="button"
                  className="shell-btn primary"
                  style={{ padding: '3px 9px', fontSize: 10.4 }}
                  onClick={() => onLaunch3dPreset(mdcConfig.underFloorCutaway ? 'under_floor' : 'single_container')}
                >
                  🏢 Open in 3D Cutaway
                </button>
              )}
              <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} disabled={exporting} onClick={() => void handleExportCad('png')}>
                ⬇ 4K PNG
              </button>
              <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} onClick={() => void handleExportCad('svg')}>
                ⬇ SVG
              </button>
            </div>
          </div>

          {/* Interactive Container & False-Floor Parameter Controls */}
          <div className="intake-form-grid">
            <label className="intake-field">
              <span>Wall / Roof Envelope Panel</span>
              <select
                className="shell-input"
                value={mdcConfig.containerPanelType}
                onChange={(e) => onUpdateMdcConfig({ containerPanelType: e.target.value as ContainerPanelTypeId })}
              >
                <option value="rockwool_ei120">120mm Rockwool EI120 (2-Hr Fire Rated)</option>
                <option value="puf_pir_insulated">100mm PIR/PUF Insulated (EI60)</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Raised False-Floor Height</span>
              <select
                className="shell-input"
                value={String(mdcConfig.raisedFloorHeightMm)}
                onChange={(e) => onUpdateMdcConfig({ raisedFloorHeightMm: Number(e.target.value) as 0 | 600 | 800 | 1000 })}
              >
                <option value="1000">1,000 mm Deep Hydronic + Air Plenum</option>
                <option value="800">800 mm Heavy-Duty Hydronic Plenum (Recommended)</option>
                <option value="600">600 mm Standard Raised Floor</option>
                <option value="0">0 mm Slab-on-Grade (Overhead Piping Only)</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Acoustic Shield Option (Noise Mgmt)</span>
              <select
                className="shell-input"
                value={mdcConfig.acousticShieldTier}
                onChange={(e) => onUpdateMdcConfig({ acousticShieldTier: e.target.value as AcousticShieldTierId })}
              >
                <option value="standard_75dba">Standard Industrial (Off · ~75–81 dBA)</option>
                <option value="enhanced_65dba">Enhanced Acoustic Louvers &amp; Isolators (≤ 65 dBA)</option>
                <option value="full_shield_55dba">Full 4.5m Perimeter Acoustic Shield Wall (≤ 55 dBA)</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Site Boundary Noise Limit (@ 10m)</span>
              <select
                className="shell-input"
                value={String(mdcConfig.boundaryNoiseLimitDba)}
                onChange={(e) => onUpdateMdcConfig({ boundaryNoiseLimitDba: Number(e.target.value) as 55 | 65 | 75 })}
              >
                <option value="55">≤ 55 dBA (Urban / Night-Strict / Eco-Zone)</option>
                <option value="65">≤ 65 dBA (Commercial / Campus Standard)</option>
                <option value="75">≤ 75 dBA (Industrial Park Zone)</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Elevated RCC Plinth (Monsoon/Flood)</span>
              <select
                className="shell-input"
                value={String(mdcConfig.plinthElevationMm)}
                onChange={(e) => onUpdateMdcConfig({ plinthElevationMm: Number(e.target.value) as 600 | 800 | 1000 | 1200 })}
              >
                <option value="1200">+1,200 mm High-Flood Plinth</option>
                <option value="1000">+1,000 mm Monsoon Plinth (Standard)</option>
                <option value="800">+800 mm Elevated Plinth</option>
                <option value="600">+600 mm Low Plinth</option>
              </select>
            </label>
          </div>

          {/* 2D STRUCTURAL & UNDER-FALSE-FLOOR CROSS-SECTION BLUEPRINT SVG */}
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--anvaya-border)', background: '#FAF8F3', padding: 8 }}>
            <svg ref={containerSvgRef} width="100%" viewBox="0 0 980 430" style={{ display: 'block', minWidth: 740, background: '#FFFFFF', borderRadius: 8 }}>
              {/* Tropical Shed Roof */}
              <polygon points="80,48 900,32 900,58 80,68" fill="#334155" stroke="#0F172A" strokeWidth={2} />
              <text x={490} y={24} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A" fontFamily="monospace">
                2.5° TROPICAL MONSOON ROOF · {mdcConfig.containerPanelType === 'rockwool_ei120' ? '120mm ROCKWOOL EI120 (2-HR FIRE)' : '100mm PIR/PUF (EI60)'} · IP55
              </text>

              {/* Outer Structural Corten / IS 2062 Walls */}
              <rect x={90} y={64} width={800} height={268} fill="#F8FAFC" stroke="#0F172A" strokeWidth={3} />
              <rect x={90} y={64} width={14} height={268} fill="#64748B" />
              <rect x={876} y={64} width={14} height={268} fill="#64748B" />

              {/* 3-Tier Segregated Overhead Containment (Busway, Fiber Raceway, Copper Trays + VESDA) */}
              <rect x={125} y={76} width={730} height={14} rx={3} fill="#FEF3C7" stroke="#D97706" strokeWidth={1.6} />
              <text x={490} y={86} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#92400E" fontFamily="monospace">
                TIER 1 OVERHEAD: 415V DUAL A+B ALUMINUM BUSWAY + TAP-OFF BOXES (SEGREGATED 0.3m)
              </text>
              <rect x={125} y={96} width={730} height={13} rx={3} fill="#F3E8FF" stroke="#7C3AED" strokeWidth={1.4} />
              <text x={490} y={105} textAnchor="middle" fontSize={9} fontWeight={700} fill="#5B21B6" fontFamily="monospace">
                TIER 2 OVERHEAD: YELLOW SMF FIBER RACEWAY + COPPER DAC/AEC &amp; OOB TRAYS · VESDA LASER SAMPLING PIPES
              </text>

              {/* Cold Aisle & Rear Hot Aisle + Two 2.5m DLC Compute Racks facing Cold Aisle + 6ft Human Scale */}
              <rect x={140} y={120} width={175} height={140} rx={5} fill="#FFF7ED" stroke="#EA580C" strokeWidth={2.2} />
              <text x={227} y={152} textAnchor="middle" fontSize={12} fontWeight={800} fill="#9A3412" fontFamily="monospace">DLC RACK A</text>
              <text x={227} y={170} textAnchor="middle" fontSize={10} fill="#7C2D12" fontFamily="monospace">2.5m H × 1.2m D</text>
              <text x={227} y={188} textAnchor="middle" fontSize={10} fill="#7C2D12" fontFamily="monospace">Integrated In-Rack CDU</text>
              <text x={227} y={206} textAnchor="middle" fontSize={9.5} fill="#0284C7" fontWeight={700} fontFamily="monospace">Dual A+B rPDUs</text>

              {/* Center Cold Service Aisle (1.2m - 1.5m) with 6-ft Scale Engineer Silhouette */}
              <rect x={315} y={120} width={350} height={140} fill="#E0F2FE" fillOpacity={0.35} stroke="#38BDF8" strokeDasharray="4 3" />
              <text x={490} y={140} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0369A1" fontFamily="monospace">
                COLD SERVICE AISLE (≥ 1.2m CLEAR · 1,800 kg RACK-DOLLY RATED)
              </text>
              {/* Simple 6ft human scale figure */}
              <circle cx={490} cy={176} r={9} fill="#F59E0B" stroke="#0F172A" strokeWidth={1.4} />
              <rect x={480} y={187} width={20} height={34} rx={4} fill="#EAB308" stroke="#0F172A" strokeWidth={1.3} />
              <line x1={485} y1={221} x2={483} y2={258} stroke="#1E293B" strokeWidth={4} />
              <line x1={495} y1={221} x2={497} y2={258} stroke="#1E293B" strokeWidth={4} />
              <text x={520} y={214} fontSize={9.5} fontWeight={700} fill="#334155" fontFamily="monospace">6-ft (1.83m) Engineer</text>

              <rect x={665} y={120} width={175} height={140} rx={5} fill="#FFF7ED" stroke="#EA580C" strokeWidth={2.2} />
              <text x={752} y={152} textAnchor="middle" fontSize={12} fontWeight={800} fill="#9A3412" fontFamily="monospace">DLC RACK B</text>
              <text x={752} y={170} textAnchor="middle" fontSize={10} fill="#7C2D12" fontFamily="monospace">Rear Liquid Manifold</text>
              <text x={752} y={188} textAnchor="middle" fontSize={10} fill="#7C2D12" fontFamily="monospace">Quick-Disconnect Whips</text>
              <text x={752} y={206} textAnchor="middle" fontSize={9.5} fill="#0891B2" fontWeight={700} fontFamily="monospace">Perimeter PAC Air</text>

              {/* FALSE FLOOR DECK & UNDER-FALSE-FLOOR CUTAWAY PLENUM */}
              <rect x={104} y={260} width={772} height={12} fill="#475569" stroke="#0F172A" strokeWidth={1.5} />
              <text x={490} y={269} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#FFFFFF" fontFamily="monospace">
                {mdcConfig.raisedFloorHeightMm > 0
                  ? `CALCIUM-SULPHATE RAISED FLOOR DECK (${mdcConfig.raisedFloorHeightMm}mm PEDESTALS · 2,000 kg/m²)`
                  : 'DIRECT SLAB-ON-GRADE STRUCTURAL DECK (0mm RAISED FLOOR)'}
              </text>

              {mdcConfig.raisedFloorHeightMm > 0 && mdcConfig.underFloorCutaway && (
                <g>
                  <rect x={104} y={272} width={772} height={60} fill="#F1F5F9" stroke="#64748B" strokeDasharray="5 3" />
                  {/* Heavy-Duty Bolted Pedestal Stems */}
                  {[150, 260, 370, 490, 610, 720, 830].map((px) => (
                    <g key={px}>
                      <line x1={px} y1={272} x2={px} y2={332} stroke="#475569" strokeWidth={4} />
                      <rect x={px - 8} y={327} width={16} height={5} fill="#1E293B" />
                    </g>
                  ))}
                  {/* Under-Floor Insulated SS316 Supply (Blue) & Return (Red) Hydronic Headers */}
                  <line x1={115} y1={290} x2={865} y2={290} stroke="#0284C7" strokeWidth={7} />
                  <line x1={115} y1={308} x2={865} y2={308} stroke="#DC2626" strokeWidth={7} />
                  {/* Branch Whips Rising Up Into DLC Racks A & B */}
                  <line x1={215} y1={260} x2={215} y2={290} stroke="#0284C7" strokeWidth={3.5} />
                  <line x1={235} y1={260} x2={235} y2={308} stroke="#DC2626" strokeWidth={3.5} />
                  <line x1={740} y1={260} x2={740} y2={290} stroke="#0284C7" strokeWidth={3.5} />
                  <line x1={760} y1={260} x2={760} y2={308} stroke="#DC2626" strokeWidth={3.5} />
                  {/* Continuous Stainless Drip Tray + Addressable Green Leak-Detection Rope */}
                  <line x1={115} y1={322} x2={865} y2={322} stroke="#15803D" strokeWidth={2.5} strokeDasharray="6 4" />
                  <rect x={295} y={278} width={390} height={48} rx={5} fill="rgba(255,255,255,0.9)" stroke="#0284C7" strokeWidth={1.2} />
                  <text x={490} y={295} textAnchor="middle" fontSize={9.6} fontWeight={700} fill="#0369A1" fontFamily="monospace">
                    UNDER-FLOOR PLENUM: SS316 SUPPLY ({mdcConfig.dlcSupplyTempC}°C) &amp; RETURN ({mdcConfig.dlcSupplyTempC + mdcConfig.dlcDeltaTC}°C)
                  </text>
                  <text x={490} y={310} textAnchor="middle" fontSize={9} fontWeight={700} fill="#166534" fontFamily="monospace">
                    HEADER: {thermal.headerPipeDnLabel} · DRIP TRAYS + {thermal.leakDetectionRopeMeters}m LEAK ROPE
                  </text>
                  <text x={490} y={322} textAnchor="middle" fontSize={8.5} fill="#334155" fontFamily="monospace">
                    EPDM Quick-Disconnect Whips + Seismic Isolation Pedestals
                  </text>
                </g>
              )}

              {/* Structural Steel Base Skid + Elevated RCC Plinth & Seismic Anchors */}
              <rect x={85} y={332} width={810} height={18} fill="#1E293B" />
              <text x={490} y={344} textAnchor="middle" fontSize={9} fontWeight={700} fill="#F8FAFC" fontFamily="monospace">
                IS 2062 STRUCTURAL STEEL BASE SKID + M16 SEISMIC ANCHORS ({res.seismicZone})
              </text>
              <rect x={120} y={350} width={90} height={50} fill="#CBD5E1" stroke="#475569" strokeWidth={2} />
              <rect x={445} y={350} width={90} height={50} fill="#CBD5E1" stroke="#475569" strokeWidth={2} />
              <rect x={770} y={350} width={90} height={50} fill="#CBD5E1" stroke="#475569" strokeWidth={2} />
              <line x1={40} y1={400} x2={940} y2={400} stroke="#0F172A" strokeWidth={2.5} />
              <text x={490} y={418} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#334155" fontFamily="monospace">
                ELEVATED RCC MONSOON / FLOOD PLINTH (+{mdcConfig.plinthElevationMm} mm ABOVE FINISHED GROUND LEVEL)
              </text>
            </svg>
          </div>

          {/* Complete Container Structural, Material, Fire, Seismic & Interior Spec Matrix */}
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '24%' }}>Engineering Subsystem</th>
                  <th>Locked Engineering Specification</th>
                </tr>
              </thead>
              <tbody>
                <tr><td><strong>Structural Frame</strong></td><td>{container.structuralFrameSpec}</td></tr>
                <tr><td><strong>Wall &amp; Roof Envelope</strong></td><td>{container.wallRoofPanelSpec}</td></tr>
                <tr><td><strong>Fire Rating &amp; IP</strong></td><td>{container.fireResistanceRating} · {container.ingressProtection}</td></tr>
                <tr><td><strong>Seismic &amp; Monsoon Roof</strong></td><td>{container.seismicDesignSpec} · {container.windAndRainRoofSpec}</td></tr>
                <tr><td><strong>Foundation Plinth</strong></td><td>{container.plinthFoundationSpec}</td></tr>
                <tr><td><strong>False Floor &amp; Load</strong></td><td>{container.falseFloorSpec} (Active Rack Load: {container.floorLoadKgPerM2.toLocaleString()} kg/m²)</td></tr>
                <tr><td><strong>Under-Floor Plenum</strong></td><td>{container.underFloorPlenumSpec}</td></tr>
                <tr><td><strong>Overhead Trays</strong></td><td>{container.overheadTraySegregationSpec}</td></tr>
                <tr><td><strong>VESDA &amp; Clean Agent</strong></td><td>{container.fireSuppressionSpec}</td></tr>
                <tr><td><strong>Acoustic Shield &amp; Noise</strong></td><td><strong>{acoustic.boundaryDbaAt10m} dBA @ 10m</strong> ({acoustic.compliant ? '✓ COMPLIANT' : `⚠ EXCEEDS ${acoustic.boundaryLimitDba} dBA LIMIT`} · Unmitigated {acoustic.unmitigatedSourceDba} dBA, −{acoustic.attenuationDb} dB attenuation, +{acoustic.acousticPuePenalty} PUE) · {acoustic.barrierWallSpec} · {acoustic.equipmentMitigationSpec}</td></tr>
                <tr><td><strong>BMS / EPMS Telemetry</strong></td><td>{container.bmsEpmsSpec}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 2: ELECTRICAL SLD, SWITCHGEAR, UPS & BULK DIESEL STOCK (DWG-05)
         ===================================================================== */}
      {activeSubView === 'electrical_sld' && (
        <div className="visual-panel-card" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 13.8 }}>
                ⚡ Electrical Single-Line Diagram (SLD), Switchgear, UPS &amp; Diesel Stock (DWG-05)
              </strong>
              <div style={{ fontSize: 11.2, opacity: 0.8 }}>
                {electrical.uptimeTierLabel} · {electrical.redundancyLabel} · Electrical Loss {electrical.electricalLossPct}% (+{electrical.electricalPueContribution} PUE)
              </div>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {onLaunch3dPreset && (
                <button type="button" className="shell-btn primary" style={{ padding: '3px 9px', fontSize: 10.4 }} onClick={() => onLaunch3dPreset('yard_electrical')}>
                  🏢 Inspect 3D Electrical &amp; Diesel Yard
                </button>
              )}
              <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} disabled={exporting} onClick={() => void handleExportCad('png')}>
                ⬇ 4K PNG
              </button>
              <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} onClick={() => void handleExportCad('svg')}>
                ⬇ SVG
              </button>
            </div>
          </div>

          {/* Interactive Electrical Architecture Knobs (Live PUE + CapEx Cascade!) */}
          <div className="intake-form-grid">
            <label className="intake-field">
              <span>Uptime Tier</span>
              <select
                className="shell-input"
                value={mdcConfig.uptimeTier}
                onChange={(e) => {
                  const t = e.target.value as UptimeTierId;
                  onUpdateMdcConfig({
                    uptimeTier: t,
                    electricalRedundancy: t === 'tier_4' ? '2n' : t === 'tier_3' ? '4_to_3' : 'n_plus_1',
                  });
                }}
              >
                <option value="tier_2">Tier II (Redundant Components)</option>
                <option value="tier_3">Tier III (Concurrently Maintainable)</option>
                <option value="tier_4">Tier IV (Fault-Tolerant 2N)</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Electrical Redundancy</span>
              <select
                className="shell-input"
                value={mdcConfig.electricalRedundancy}
                onChange={(e) => onUpdateMdcConfig({ electricalRedundancy: e.target.value as ElectricalRedundancyId })}
              >
                <option value="n_plus_1">N+1 Shared Redundant</option>
                <option value="4_to_3">4-to-3 Distributed Catcher</option>
                <option value="2n">2N Dual Active Bus</option>
              </select>
            </label>
            <label className="intake-field">
              <span>UPS Topology &amp; Battery</span>
              <select
                className="shell-input"
                value={`${mdcConfig.upsArchitecture}|${mdcConfig.batteryChemistry}`}
                onChange={(e) => {
                  const [u, b] = e.target.value.split('|');
                  onUpdateMdcConfig({
                    upsArchitecture: u as UpsArchitectureId,
                    batteryChemistry: b as BatteryChemistryId,
                  });
                }}
              >
                <option value="modular_static_double_conv|li_ion">Modular Static UPS + Li-Ion</option>
                <option value="modular_static_double_conv|vrla">Modular Static UPS + VRLA</option>
                <option value="rotary_drups|li_ion">Rotary DRUPS (Kinetic + Li-Ion)</option>
              </select>
            </label>
            <label className="intake-field">
              <span>DG Bulk Diesel Autonomy</span>
              <select
                className="shell-input"
                value={String(mdcConfig.dieselAutonomyHours)}
                onChange={(e) => onUpdateMdcConfig({ dieselAutonomyHours: Number(e.target.value) as 24 | 48 | 72 })}
              >
                <option value="24">24 Hours On-Site Stock</option>
                <option value="48">48 Hours On-Site Stock (Standard)</option>
                <option value="72">72 Hours Sovereign Autonomy</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Inside Hall Power Distribution</span>
              <select
                className="shell-input"
                value={mdcConfig.powerDistribution}
                onChange={(e) => onUpdateMdcConfig({ powerDistribution: e.target.value as PowerDistributionId })}
              >
                <option value="overhead_busway">Overhead 415V Busway + Tap-Offs</option>
                <option value="rpp_whips">Floor RPPs + Armored Whips + STS</option>
              </select>
            </label>
          </div>

          {/* INTERACTIVE ELECTRICAL SINGLE-LINE DIAGRAM (SLD) SVG */}
          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--anvaya-border)', background: '#FAF8F3', padding: 8 }}>
            <svg ref={sldSvgRef} width="100%" viewBox="0 0 1020 350" style={{ display: 'block', minWidth: 780, background: '#FFFFFF', borderRadius: 8 }}>
              {/* Zone Backdrops: OUTSIDE YARD -> INTERMEDIATE POWER ROOM -> INSIDE WHITE SPACE */}
              <rect x={14} y={14} width={455} height={322} rx={8} fill="#FEF2F2" fillOpacity={0.35} stroke="#FCA5A5" strokeDasharray="5 3" />
              <text x={28} y={32} fontSize={10.5} fontWeight={800} fill="#991B1B" fontFamily="monospace">OUTSIDE UTILITY &amp; DIESEL YARD</text>

              <rect x={480} y={14} width={270} height={322} rx={8} fill="#EFF6FF" fillOpacity={0.45} stroke="#93C5FD" strokeDasharray="5 3" />
              <text x={494} y={32} fontSize={10.5} fontWeight={800} fill="#1E40AF" fontFamily="monospace">INTERMEDIATE SWITCHGEAR &amp; UPS</text>

              <rect x={762} y={14} width={244} height={322} rx={8} fill="#F0FDF4" fillOpacity={0.45} stroke="#86EFAC" strokeDasharray="5 3" />
              <text x={776} y={32} fontSize={10.5} fontWeight={800} fill="#166534" fontFamily="monospace">INSIDE HALL / MDC DISTRIBUTION</text>

              {/* Connecting Bus Lines */}
              <line x1={155} y1={95} x2={210} y2={95} stroke="#DC2626" strokeWidth={4} />
              <line x1={355} y1={95} x2={495} y2={95} stroke="#D97706" strokeWidth={4} />
              {/* DG Feeder up into Main LT Switchgear ATS/Sync */}
              <path d="M 355 215 L 430 215 L 430 125 L 495 125" fill="none" stroke="#92400E" strokeWidth={3.5} strokeDasharray="6 3" />
              {/* Bulk Diesel Pipe to DG Sets */}
              <line x1={155} y1={245} x2={210} y2={245} stroke="#78350F" strokeWidth={3.5} />
              {/* Switchgear -> UPS -> Busway -> Dual A+B rPDUs */}
              <line x1={615} y1={142} x2={615} y2={182} stroke="#0284C7" strokeWidth={4} />
              <line x1={735} y1={230} x2={780} y2={115} stroke="#15803D" strokeWidth={3.5} />
              <line x1={735} y1={245} x2={780} y2={245} stroke="#15803D" strokeWidth={3.5} strokeDasharray="5 3" />

              {/* Block 1: HT Utility Intake */}
              <rect x={28} y={55} width={127} height={82} rx={6} fill="#FFFFFF" stroke="#DC2626" strokeWidth={2.2} />
              <text x={91} y={76} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#991B1B" fontFamily="monospace">UTILITY HT</text>
              <text x={91} y={94} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A" fontFamily="monospace">{mdcConfig.htVoltageKv} kV RMU/VCB</text>
              <text x={91} y={110} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">{electrical.totalFacilityDemandKva.toLocaleString()} kVA</text>
              <text x={91} y={125} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">{electrical.htFeederAmps} A Dual Feed</text>

              {/* Block 2: Step-Down Transformers */}
              <rect x={210} y={55} width={145} height={82} rx={6} fill="#FFFFFF" stroke="#D97706" strokeWidth={2.2} />
              <text x={282} y={76} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#92400E" fontFamily="monospace">TRANSFORMERS</text>
              <text x={282} y={95} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A" fontFamily="monospace">{electrical.transformerCountTotal}× {electrical.transformerRatingKva} kVA</text>
              <text x={282} y={111} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">{mdcConfig.transformerType === 'dry_cast_resin' ? 'Dry Cast-Resin' : 'Oil ONAF'}</text>
              <text x={282} y={125} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">{mdcConfig.htVoltageKv}kV / 415V Dyn11</text>

              {/* Block 3: Bunded Bulk Diesel Stock Storage */}
              <rect x={28} y={190} width={127} height={116} rx={6} fill="#FEF3C7" stroke="#78350F" strokeWidth={2.2} />
              <text x={91} y={211} textAnchor="middle" fontSize={10} fontWeight={800} fill="#78350F" fontFamily="monospace">DIESEL STOCK</text>
              <text x={91} y={230} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{(electrical.dieselBulkStockLiters / 1000).toFixed(0)}k Liters</text>
              <text x={91} y={248} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">{electrical.dieselBulkTankCount}× {(electrical.dieselTankUnitLiters / 1000).toFixed(0)}kL Tanks</text>
              <text x={91} y={264} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">{mdcConfig.dieselAutonomyHours}h @ {electrical.dieselBurnLitersPerHour} L/h</text>
              <text x={91} y={280} textAnchor="middle" fontSize={8.8} fill="#78350F" fontWeight={700} fontFamily="monospace">PESO Bund {electrical.dieselPesoBundAreaM2}m²</text>
              <text x={91} y={295} textAnchor="middle" fontSize={8.5} fill="#475569" fontFamily="monospace">+{electrical.dieselDayTankLitersEach}L Day Tanks</text>

              {/* Block 4: DG Sets */}
              <rect x={210} y={190} width={145} height={116} rx={6} fill="#FFFFFF" stroke="#92400E" strokeWidth={2.2} />
              <text x={282} y={211} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#92400E" fontFamily="monospace">PRIME DG SETS</text>
              <text x={282} y={232} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{electrical.dgCountTotal}× {electrical.dgUnitRatingKva} kVA</text>
              <text x={282} y={250} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">{electrical.dgCountActive} Duty + {electrical.dgCountTotal - electrical.dgCountActive} Stby</text>
              <text x={282} y={266} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">Auto-Sync ≤ 15s</text>
              <text x={282} y={284} textAnchor="middle" fontSize={8.8} fill="#15803D" fontWeight={700} fontFamily="monospace">Acoustic Enclosure</text>

              {/* Block 5: Main LT Switchgear PCC / ACB / ATS */}
              <rect x={495} y={55} width={240} height={87} rx={6} fill="#FFFFFF" stroke="#1E40AF" strokeWidth={2.4} />
              <text x={615} y={76} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#1E40AF" fontFamily="monospace">MAIN LT SWITCHGEAR (PCC)</text>
              <text x={615} y={96} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0F172A" fontFamily="monospace">415V · {electrical.mainLtPccAmpRating}A Busbar</text>
              <text x={615} y={113} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">{electrical.acbIncomerCount}× Motorized ACBs · {electrical.atsSyncPanelCount}× ATS/Sync</text>
              <text x={615} y={129} textAnchor="middle" fontSize={9} fill="#0369A1" fontWeight={700} fontFamily="monospace">Form 4B Type-Tested IEC 61439</text>

              {/* Block 6: Modular UPS + Battery Bank */}
              <rect x={495} y={182} width={240} height={124} rx={6} fill="#E0F2FE" stroke="#0284C7" strokeWidth={2.4} />
              <text x={615} y={203} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#0369A1" fontFamily="monospace">INTERMEDIATE UPS &amp; BATT</text>
              <text x={615} y={224} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{electrical.upsCountTotal}× {electrical.upsUnitRatingKva} kVA UPS</text>
              <text x={615} y={242} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">{electrical.upsEfficiencyPct}% Eff · {electrical.redundancyLabel.split(' ')[0]}</text>
              <text x={615} y={260} textAnchor="middle" fontSize={9.4} fontWeight={700} fill="#0369A1" fontFamily="monospace">
                {mdcConfig.batteryChemistry === 'li_ion' ? 'Li-Ion' : 'VRLA'} · {mdcConfig.batteryAutonomyMin} min ({electrical.batteryEnergyKwh} kWh)
              </text>
              <text x={615} y={278} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">{electrical.batteryCabinetCount} Battery Cabinets (BMS Monitored)</text>

              {/* Block 7: Inside Distribution Path A & B + Dual rPDUs */}
              <rect x={780} y={55} width={212} height={112} rx={6} fill="#FFFFFF" stroke="#15803D" strokeWidth={2.2} />
              <text x={886} y={76} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#166534" fontFamily="monospace">BUS A + B DISTRIBUTION</text>
              <text x={886} y={96} textAnchor="middle" fontSize={10.4} fontWeight={700} fill="#0F172A" fontFamily="monospace">
                {mdcConfig.powerDistribution === 'overhead_busway' ? 'Overhead 415V Busways' : 'Floor RPPs + STS Whips'}
              </text>
              <text x={886} y={115} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">Hot-Swap Tap-Off Boxes</text>
              <text x={886} y={132} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">Critical IT: {electrical.criticalItLoadKw.toLocaleString()} kW</text>
              <text x={886} y={150} textAnchor="middle" fontSize={9} fontWeight={700} fill="#15803D" fontFamily="monospace">Path A (Primary) + Path B (Stby)</text>

              <rect x={780} y={195} width={212} height={111} rx={6} fill="#FFF7ED" stroke="#EA580C" strokeWidth={2.2} />
              <text x={886} y={216} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#9A3412" fontFamily="monospace">DUAL-FEED RACK rPDUs</text>
              <text x={886} y={237} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{electrical.dualRpduCount}× Intelligent rPDUs</text>
              <text x={886} y={256} textAnchor="middle" fontSize={9.2} fill="#475569" fontFamily="monospace">2× (A+B) Switched/Metered per Rack</text>
              <text x={886} y={274} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">3-Phase 415V 63A/125A Feeds</text>
              <text x={886} y={291} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#EA580C" fontFamily="monospace">EPMS Live kW / PF Telemetry</text>
            </svg>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '25%' }}>UPS / Switchgear / Diesel Subsystem</th>
                  <th>Locked Engineering Specification</th>
                </tr>
              </thead>
              <tbody>
                <tr><td><strong>UPS Frame &amp; Modularity</strong></td><td>{electrical.upsCountTotal}× {electrical.upsUnitRatingKva} kVA ({electrical.upsCountActive} Active) · {electrical.upsInternalModulesPerFrame} · {electrical.upsEfficiencyPct}% Online Eff.</td></tr>
                <tr><td><strong>Rectifier &amp; Bypass</strong></td><td>{electrical.upsInputPfAndThdi} · {electrical.upsBypassTopology}</td></tr>
                <tr><td><strong>Battery Bank &amp; Safety</strong></td><td>{electrical.batteryEnergyKwh.toLocaleString()} kWh ({electrical.batteryCabinetCount} Cabinets @ {electrical.batteryDcBusVoltageV}V DC · {mdcConfig.batteryAutonomyMin} min) · {electrical.batterySafetyAndVentilation}</td></tr>
                <tr><td><strong>UPS Room Cooling Load</strong></td><td>{electrical.upsRoomHeatRejectionKw} kW UPS/Electrical Heat Load → {electrical.upsRoomDedicatedCracCount}× Dedicated Electrical-Room Precision CRACs (N+1)</td></tr>
                <tr><td><strong>HT Intake &amp; Switchgear</strong></td><td>{electrical.htSwitchgearSummary} · {electrical.transformerCountTotal}× {electrical.transformerRatingKva} kVA Tx · {electrical.mainLtPccAmpRating}A Form 4B PCC ({electrical.acbIncomerCount} ACBs, {electrical.atsSyncPanelCount} ATS/Sync)</td></tr>
                <tr><td><strong>DG &amp; PESO Bulk Diesel</strong></td><td>{electrical.dgCountTotal}× {electrical.dgUnitRatingKva} kVA Prime DGs · {electrical.dieselBulkStockLiters.toLocaleString()} L Bulk Stock ({electrical.dieselBulkTankCount}× {(electrical.dieselTankUnitLiters / 1000).toFixed(0)}kL Tanks, {mdcConfig.dieselAutonomyHours}h, PESO Bund {electrical.dieselPesoBundAreaM2} m² + {electrical.dieselDayTankLitersEach}L Day Tanks)</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 3: THERMAL, WATER LOOP, PUMPS, TANKS & CLOSED-LOOP PUE (DWG-07)
         ===================================================================== */}
      {activeSubView === 'thermal_water_pue' && (
        <div style={{ display: 'grid', gap: 10 }}>
          {/* CLOSED-LOOP PUE REINVESTMENT CARD (MDC -> COMPUTE FEEDBACK!) */}
          <div
            className="visual-panel-card"
            style={{
              gap: 8,
              borderColor: pueFeedback.savedItPowerKw >= 120 ? '#15803D' : pueFeedback.savedItPowerKw <= -120 ? '#DC2626' : '#0284C7',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13.4 }}>
                🔄 Closed-Loop PUE Engineering Feedback (MDC Equipment → Compute Power Budget)
              </strong>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {onAdoptEngineeredPue && (
                  <>
                    <button
                      type="button"
                      className="shell-btn primary"
                      style={{ padding: '4px 10px', fontSize: 10.6 }}
                      onClick={() => onAdoptEngineeredPue('adopt_engineered')}
                    >
                      ⚡ Adopt Eng. PUE ({pueFeedback.bottomUpEngineeredPue})
                      {pueFeedback.potentialExtraRacks > 0 ? ` → +${pueFeedback.potentialExtraGpus} GPUs` : ''}
                    </button>
                    <button
                      type="button"
                      className="shell-btn"
                      style={{ padding: '4px 10px', fontSize: 10.6 }}
                      onClick={() => onAdoptEngineeredPue('keep_contractual')}
                    >
                      Keep Assumed PUE ({pueFeedback.assumedContractualPue})
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="studio-kpi-strip">
              <div className="studio-kpi-box">
                <span className="mono-tag">ASSUMED VS. ENGINEERED PUE</span>
                <strong>
                  {pueFeedback.assumedContractualPue} → {pueFeedback.bottomUpEngineeredPue}
                </strong>
                <span className="mono-tag" style={{ fontSize: 9.5 }}>
                  Elec +{electrical.electricalPueContribution} · Cool +{thermal.coolingPueContribution} · BMS +0.008
                </span>
              </div>
              <div className="studio-kpi-box">
                <span className="mono-tag">IT POWER DELTA</span>
                <strong style={{ color: pueFeedback.savedItPowerKw >= 0 ? '#15803D' : '#DC2626' }}>
                  {pueFeedback.savedItPowerKw >= 0 ? '+' : ''}
                  {pueFeedback.savedItPowerKw.toLocaleString()} kW IT
                </strong>
                <span className="mono-tag" style={{ fontSize: 9.5 }}>
                  Option 1: +{pueFeedback.potentialExtraRacks} racks (+{pueFeedback.potentialExtraGpus.toLocaleString()} GPUs)
                </span>
              </div>
              <div className="studio-kpi-box">
                <span className="mono-tag">OPTION 2: DOWNSIZE PLANT</span>
                <strong>{pueFeedback.downsizedFacilityMwIfGpusFixed} MW Total</strong>
                <span className="mono-tag" style={{ fontSize: 9.5 }}>
                  {pueFeedback.savedFacilityMwIfGpusFixed >= 0
                    ? `Saves ${pueFeedback.savedFacilityMwIfGpusFixed} MW utility/DG/cooling`
                    : `Needs +${Math.abs(pueFeedback.savedFacilityMwIfGpusFixed)} MW plant`}
                </span>
              </div>
            </div>
            <div style={{ fontSize: 11.2, opacity: 0.88 }}>{pueFeedback.reinvestmentRecommendation}</div>
          </div>

          {/* HYDRONIC WATER LOOP, PUMPS, BUFFER & MAKEUP TANKS P&ID */}
          <div className="visual-panel-card" style={{ gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 13.8 }}>
                  💧 Thermal Heat Rejection, Primary Water Loop, Pumps, Piping &amp; Storage Tanks (DWG-07)
                </strong>
                <div style={{ fontSize: 11.2, opacity: 0.8 }}>
                  {thermal.plantLabel} · {res.siteDisplayName} ({res.designDryBulbC}°C DB / {res.designWetBulbC}°C WB)
                </div>
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {onLaunch3dPreset && (
                  <button type="button" className="shell-btn primary" style={{ padding: '3px 9px', fontSize: 10.4 }} onClick={() => onLaunch3dPreset('yard_cooling')}>
                    🏢 Inspect 3D Water &amp; Cooling Yard
                  </button>
                )}
                <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} disabled={exporting} onClick={() => void handleExportCad('png')}>
                  ⬇ 4K PNG
                </button>
                <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} onClick={() => void handleExportCad('svg')}>
                  ⬇ SVG
                </button>
              </div>
            </div>

            <div className="intake-form-grid">
              <label className="intake-field">
                <span>Outside Heat Rejection Plant</span>
                <select
                  className="shell-input"
                  value={mdcConfig.heatRejectionPlant}
                  onChange={(e) => onUpdateMdcConfig({ heatRejectionPlant: e.target.value as HeatRejectionPlantId })}
                >
                  <option value="adiabatic_cooler">Adiabatic Dry Coolers (Best PUE + Low Water)</option>
                  <option value="dry_cooler">Pure Dry Coolers (Zero Water Evaporation)</option>
                  <option value="free_cooling_chiller">Free-Cooling Chillers (High-Ambient Trim)</option>
                </select>
              </label>
              <label className="intake-field">
                <span>DLC Supply Water Temp (ASHRAE W-Class)</span>
                <select
                  className="shell-input"
                  value={String(mdcConfig.dlcSupplyTempC)}
                  onChange={(e) => onUpdateMdcConfig({ dlcSupplyTempC: Number(e.target.value) as 32 | 36 | 40 })}
                >
                  <option value="40">W40 Warm Water (40°C Supply · Max Free Cooling)</option>
                  <option value="36">W36 Warm-Mid (36°C Supply)</option>
                  <option value="32">W32 Cool-Water (32°C Supply)</option>
                </select>
              </label>
              <label className="intake-field">
                <span>Water Loop ΔT / Glycol %</span>
                <select
                  className="shell-input"
                  value={`${mdcConfig.dlcDeltaTC}|${mdcConfig.glycolPct}`}
                  onChange={(e) => {
                    const [dt, gl] = e.target.value.split('|').map(Number);
                    onUpdateMdcConfig({ dlcDeltaTC: dt as 8 | 10 | 12, glycolPct: gl as 20 | 25 | 30 });
                  }}
                >
                  <option value="10|25">ΔT = 10°C · 25% Propylene Glycol (Standard)</option>
                  <option value="12|25">ΔT = 12°C · 25% PG (Lower Pump Flow/Power)</option>
                  <option value="8|30">ΔT = 8°C · 30% PG (Cold-Climate Anti-Freeze)</option>
                </select>
              </label>
              <label className="intake-field">
                <span>Makeup Water Tank Autonomy</span>
                <select
                  className="shell-input"
                  value={String(mdcConfig.waterMakeupAutonomyHours)}
                  onChange={(e) => onUpdateMdcConfig({ waterMakeupAutonomyHours: Number(e.target.value) as 24 | 48 | 72 })}
                >
                  <option value="24">24 Hours Makeup Storage</option>
                  <option value="48">48 Hours Makeup Storage (Recommended)</option>
                  <option value="72">72 Hours Drought/Sovereign Buffer</option>
                </select>
              </label>
            </div>

            {/* HYDRONIC WATER LOOP, PUMPS & TANKS P&ID SVG */}
            <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--anvaya-border)', background: '#FAF8F3', padding: 8 }}>
              <svg ref={waterLoopSvgRef} width="100%" viewBox="0 0 1000 320" style={{ display: 'block', minWidth: 760, background: '#FFFFFF', borderRadius: 8 }}>
                {/* Supply Loop (Blue) & Return Loop (Red) */}
                <path d="M 195 105 L 330 105 L 545 105 L 745 105" fill="none" stroke="#0284C7" strokeWidth={5} />
                <path d="M 745 165 L 545 165 L 195 165" fill="none" stroke="#DC2626" strokeWidth={5} />
                {/* Makeup Water Pipe to Coolers */}
                <path d="M 110 215 L 110 175" fill="none" stroke="#0891B2" strokeWidth={3.5} strokeDasharray="5 3" />

                {/* Block 1: Heat Rejection Plant */}
                <rect x={24} y={55} width={175} height={125} rx={7} fill="#E0F2FE" stroke="#0284C7" strokeWidth={2.3} />
                <text x={111} y={76} textAnchor="middle" fontSize={10.2} fontWeight={800} fill="#0369A1" fontFamily="monospace">HEAT REJECTION PLANT</text>
                <text x={111} y={96} textAnchor="middle" fontSize={11} fontWeight={800} fill="#0F172A" fontFamily="monospace">{thermal.coolingPlantUnitCount}× {(thermal.coolingPlantUnitKw / 1000).toFixed(1)} MW Units</text>
                <text x={111} y={114} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">Load: {thermal.totalHeatRejectionKw.toLocaleString()} kWth</text>
                <text x={111} y={131} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">Parasitic: {thermal.coolingParasiticKw} kW</text>
                <text x={111} y={149} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#0369A1" fontFamily="monospace">Supply {mdcConfig.dlcSupplyTempC}°C / Ret {mdcConfig.dlcSupplyTempC + mdcConfig.dlcDeltaTC}°C</text>

                {/* Block 2: Makeup Water Storage Tanks */}
                <rect x={24} y={210} width={175} height={92} rx={7} fill="#ECFEFF" stroke="#0891B2" strokeWidth={2.2} />
                <text x={111} y={230} textAnchor="middle" fontSize={10} fontWeight={800} fill="#155E75" fontFamily="monospace">MAKEUP WATER TANKS</text>
                <text x={111} y={250} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{thermal.makeupWaterStorageM3} m³ ({mdcConfig.waterMakeupAutonomyHours}h)</text>
                <text x={111} y={268} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">{thermal.makeupWaterTankCount}× {thermal.makeupWaterTankUnitM3} m³ Tanks</text>
                <text x={111} y={285} textAnchor="middle" fontSize={9} fill="#155E75" fontFamily="monospace">Daily Draw: {thermal.dailyWaterMakeupM3} m³/day</text>

                {/* Block 3: Primary Water Loop Pumps (Duty + Standby N+1) */}
                <rect x={255} y={55} width={200} height={125} rx={7} fill="#CCFBF1" stroke="#0F766E" strokeWidth={2.3} />
                <text x={355} y={76} textAnchor="middle" fontSize={10.2} fontWeight={800} fill="#115E59" fontFamily="monospace">PRIMARY WATER PUMP SKID</text>
                <text x={355} y={96} textAnchor="middle" fontSize={11.2} fontWeight={800} fill="#0F172A" fontFamily="monospace">{thermal.primaryPumpDutyCount} Duty + {thermal.primaryPumpStandbyCount} Standby</text>
                <text x={355} y={114} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">Total Flow: {thermal.totalPrimaryFlowM3PerHr} m³/hr</text>
                <text x={355} y={131} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">Head: {thermal.primaryPumpHeadBar} bar · VFD {thermal.primaryPumpMotorKwTotal} kW</text>
                <text x={355} y={149} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#115E59" fontFamily="monospace">Unit: {thermal.primaryPumpUnitM3PerHr} m³/hr Centrifugal</text>

                {/* Block 4: Insulated Thermal Buffer Tank + 25µm Filtration + Glycol */}
                <rect x={510} y={55} width={205} height={125} rx={7} fill="#FFFFFF" stroke="#0369A1" strokeWidth={2.3} />
                <text x={612} y={76} textAnchor="middle" fontSize={10} fontWeight={800} fill="#0369A1" fontFamily="monospace">BUFFER TANK &amp; PIPING</text>
                <text x={612} y={96} textAnchor="middle" fontSize={11.2} fontWeight={800} fill="#0F172A" fontFamily="monospace">{thermal.bufferTankLiters.toLocaleString()} L Buffer</text>
                <text x={612} y={114} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">{thermal.bufferRideThroughMin} min DG Thermal Flywheel</text>
                <text x={612} y={131} textAnchor="middle" fontSize={9.2} fontWeight={700} fill="#0F172A" fontFamily="monospace">{thermal.headerPipeDnLabel} ({thermal.pipeVelocityMps} m/s)</text>
                <text x={612} y={149} textAnchor="middle" fontSize={8.8} fill="#475569" fontFamily="monospace">25µm Filter · {thermal.glycolSolutionLiters.toLocaleString()}L PG</text>

                {/* Block 5: Inside Hall In-Rack CDUs + Residual Perimeter PACs */}
                <rect x={745} y={55} width={230} height={125} rx={7} fill="#FFF7ED" stroke="#EA580C" strokeWidth={2.3} />
                <text x={860} y={76} textAnchor="middle" fontSize={10.2} fontWeight={800} fill="#9A3412" fontFamily="monospace">IN-RACK CDUs &amp; AIR PACs</text>
                <text x={860} y={96} textAnchor="middle" fontSize={11} fontWeight={800} fill="#0F172A" fontFamily="monospace">{thermal.dlcLiquidHeatKw.toLocaleString()} kW DLC Liquid</text>
                <text x={860} y={114} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">{thermal.secondaryFlowLpmPerRack} LPM / Compute Rack</text>
                <text x={860} y={131} textAnchor="middle" fontSize={9.2} fill="#0891B2" fontWeight={700} fontFamily="monospace">+ {thermal.airSensibleResidualKw.toLocaleString()} kW Air PAC/CRAH</text>
                <text x={860} y={149} textAnchor="middle" fontSize={8.8} fill="#166534" fontWeight={700} fontFamily="monospace">{thermal.leakDetectionRopeMeters}m Leak Rope + Valves</text>

                {/* Bottom Piping & Material Spec Strip */}
                <rect x={255} y={210} width={720} height={92} rx={7} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.6} />
                <text x={275} y={232} fontSize={10} fontWeight={800} fill="#0F172A" fontFamily="monospace">HYDRONIC PIPING, GLYCOL &amp; FILTRATION SCHEDULE</text>
                <text x={275} y={252} fontSize={9.5} fill="#334155" fontFamily="monospace">• Primary Headers: {thermal.headerPipeMaterial} ({thermal.headerPipeDnLabel} @ {thermal.pipeVelocityMps} m/s)</text>
                <text x={275} y={270} fontSize={9.5} fill="#334155" fontFamily="monospace">• Conditioning: {thermal.filtrationSpec}</text>
                <text x={275} y={288} fontSize={9.5} fill="#334155" fontFamily="monospace">• Containment: Under-floor SS316 manifolds + EPDM quick-disconnect whips + {thermal.leakDetectionRopeMeters}m addressable leak rope</text>
              </svg>
            </div>
          </div>
        </div>
      )}

      {activeSubView === 'fire_vesda_ibms' && (
        <div className="visual-panel-card" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 13.8 }}>
                🔥 VESDA-E Early Smoke, Novec 1230 Clean Agent, IBMS / EPMS &amp; Physical Security (DWG-08)
              </strong>
              <div style={{ fontSize: 11.2, opacity: 0.8 }}>
                Protected Volume {fireAndIbms.protectedVolumeM3.toLocaleString()} m³ · {fireAndIbms.vesdaDetectorCount}× VESDA-E ({fireAndIbms.vesdaCapillaryPoints} pts) · {fireAndIbms.cleanAgentCylinderCount}× {fireAndIbms.cleanAgentCylinderUnitKg} kg Novec 1230 · {fireAndIbms.ibmsTotalIoPoints.toLocaleString()} IBMS I/O Points
              </div>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} disabled={exporting} onClick={() => void handleExportCad('png')}>
                ⬇ 4K PNG
              </button>
              <button type="button" className="shell-btn" style={{ padding: '3px 8px', fontSize: 10.4 }} onClick={() => void handleExportCad('svg')}>
                ⬇ SVG
              </button>
            </div>
          </div>

          <div className="studio-kpi-strip">
            <div className="studio-kpi-box">
              <span className="mono-tag">VESDA-E ASPIRATING</span>
              <strong>{fireAndIbms.vesdaDetectorCount} Detectors</strong>
              <span className="mono-tag" style={{ fontSize: 9.5 }}>{fireAndIbms.vesdaCapillaryPoints} capillary sampling pts</span>
            </div>
            <div className="studio-kpi-box">
              <span className="mono-tag">NOVEC 1230 CLEAN AGENT</span>
              <strong>{fireAndIbms.cleanAgentMassKg.toLocaleString()} kg</strong>
              <span className="mono-tag" style={{ fontSize: 9.5 }}>{fireAndIbms.cleanAgentCylinderCount}× {fireAndIbms.cleanAgentCylinderUnitKg} kg cylinders ({fireAndIbms.cleanAgentDesignConcPct}%)</span>
            </div>
            <div className="studio-kpi-box">
              <span className="mono-tag">IBMS / EPMS TELEMETRY</span>
              <strong>{fireAndIbms.ibmsTotalIoPoints.toLocaleString()} I/O</strong>
              <span className="mono-tag" style={{ fontSize: 9.5 }}>{fireAndIbms.epmsMeteredPoints} EPMS meters · {fireAndIbms.leakRopeZoneCount} leak zones</span>
            </div>
            <div className="studio-kpi-box">
              <span className="mono-tag">CCTV &amp; ACCESS CONTROL</span>
              <strong>{fireAndIbms.cctvCameraCount} Cameras</strong>
              <span className="mono-tag" style={{ fontSize: 9.5 }}>{fireAndIbms.accessControlDoors} 2FA biometric doors · 90d NVR</span>
            </div>
          </div>

          <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--anvaya-border)', background: '#FAF8F3', padding: 8 }}>
            <svg ref={fireIbmsSvgRef} width="100%" viewBox="0 0 980 295" style={{ display: 'block', minWidth: 740, background: '#FFFFFF', borderRadius: 8 }}>
              <line x1={235} y1={95} x2={345} y2={95} stroke="#DC2626" strokeWidth={3.5} />
              <line x1={575} y1={95} x2={685} y2={95} stroke="#0284C7" strokeWidth={3.5} />
              <line x1={460} y1={160} x2={460} y2={200} stroke="#0F766E" strokeWidth={3} strokeDasharray="5 3" />
              <line x1={815} y1={160} x2={815} y2={200} stroke="#7C3AED" strokeWidth={3} strokeDasharray="5 3" />

              <rect x={25} y={32} width={210} height={126} rx={7} fill="#FEF2F2" stroke="#DC2626" strokeWidth={2.2} />
              <text x={130} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#991B1B" fontFamily="monospace">VESDA-E LASER SMOKE</text>
              <text x={130} y={76} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{fireAndIbms.vesdaDetectorCount}× VEP-A10 Units</text>
              <text x={130} y={96} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">{fireAndIbms.vesdaCapillaryPoints} Capillary Points</text>
              <text x={130} y={114} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">Ceiling + Aisle + Under-Floor</text>
              <text x={130} y={132} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#DC2626" fontFamily="monospace">Alert → Action → Fire-1 → Fire-2</text>

              <rect x={345} y={32} width={230} height={126} rx={7} fill="#FFF7ED" stroke="#EA580C" strokeWidth={2.2} />
              <text x={460} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#9A3412" fontFamily="monospace">NOVEC 1230 SUPPRESSION</text>
              <text x={460} y={76} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{fireAndIbms.cleanAgentCylinderCount}× {fireAndIbms.cleanAgentCylinderUnitKg} kg Cylinders</text>
              <text x={460} y={96} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">{fireAndIbms.cleanAgentMassKg.toLocaleString()} kg @ {fireAndIbms.cleanAgentDesignConcPct}% NFPA 2001</text>
              <text x={460} y={114} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">Vol: {fireAndIbms.protectedVolumeM3.toLocaleString()} m³ · 10s Release</text>
              <text x={460} y={132} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#EA580C" fontFamily="monospace">Auto Fire-Damper + Relief Vents</text>

              <rect x={685} y={32} width={265} height={126} rx={7} fill="#E0F2FE" stroke="#0284C7" strokeWidth={2.3} />
              <text x={817} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#0369A1" fontFamily="monospace">HA IBMS / EPMS / DCIM</text>
              <text x={817} y={76} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0F172A" fontFamily="monospace">{fireAndIbms.ibmsTotalIoPoints.toLocaleString()} Live I/O Points</text>
              <text x={817} y={96} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">BACnet/IP · Modbus TCP · SNMPv3</text>
              <text x={817} y={114} textAnchor="middle" fontSize={9} fill="#475569" fontFamily="monospace">{fireAndIbms.epmsMeteredPoints} Power Meters · {fireAndIbms.tempHumiditySensorCount} T/RH Probes</text>
              <text x={817} y={132} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#0369A1" fontFamily="monospace">Air-Gapped OOB + BMS NOC Feed</text>

              <rect x={25} y={198} width={550} height={76} rx={7} fill="#F0FDF4" stroke="#15803D" strokeWidth={1.8} />
              <text x={42} y={220} fontSize={10} fontWeight={800} fill="#166534" fontFamily="monospace">LIQUID LEAK DETECTION &amp; MEP SAFETY INTERLOCKS</text>
              <text x={42} y={240} fontSize={9.3} fill="#334155" fontFamily="monospace">• {thermal.leakDetectionRopeMeters} m Addressable Leak-Detection Rope across {fireAndIbms.leakRopeZoneCount} Zones (CDUs + Under-Floor Manifolds)</text>
              <text x={42} y={258} fontSize={9.3} fill="#334155" fontFamily="monospace">• EPO + Cross-Zone Fire-2 Auto-Shutoff Interlock to PACs, Motorized Dampers &amp; Alarm Strobes</text>

              <rect x={600} y={198} width={350} height={76} rx={7} fill="#F3E8FF" stroke="#7C3AED" strokeWidth={1.8} />
              <text x={618} y={220} fontSize={10} fontWeight={800} fill="#5B21B6" fontFamily="monospace">PHYSICAL SECURITY &amp; ACCESS</text>
              <text x={618} y={240} fontSize={9.3} fill="#334155" fontFamily="monospace">• {fireAndIbms.cctvCameraCount}× 4K PoE CCTV (Aisles + Yard · 90d NVR)</text>
              <text x={618} y={258} fontSize={9.3} fill="#334155" fontFamily="monospace">• {fireAndIbms.accessControlDoors}× 2FA Biometric Mantraps + Rack Locks</text>
            </svg>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '24%' }}>Safety / IBMS Layer</th>
                  <th>Engineering Specification</th>
                </tr>
              </thead>
              <tbody>
                <tr><td><strong>VESDA-E Coverage</strong></td><td>{fireAndIbms.vesdaZoneCoverage}</td></tr>
                <tr><td><strong>Clean Agent Discharge</strong></td><td>{fireAndIbms.cleanAgentName} · {fireAndIbms.dischargeAndInterlockSpec}</td></tr>
                <tr><td><strong>IBMS / DCIM / EPMS</strong></td><td>{fireAndIbms.ibmsGatewaySpec}</td></tr>
                <tr><td><strong>Physical Security</strong></td><td>{fireAndIbms.securityEnvelopeSpec}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

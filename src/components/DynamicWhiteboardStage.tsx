import React, { useMemo, useState } from 'react';
import { PRE_COOKED_MEALS, type PreCookedMealArchetype } from '../data/preCookedMeals';
import {
  compareXdrPlacementTco,
  type TopologyComparisonRow,
} from '../engines/networkEngine';
import {
  evaluateFreezeReadiness,
  getAllBomItems,
  PILLAR_LABELS,
  recommendNorthStarDefaults,
} from '../engines/pillarHealth';
import { formatMoneyInCurrency } from '../infra/formatters';
import type { SpatialBoardAnnotations } from '../platform/canvas/multiCanvasEngine';
import type { CanvasBranch } from '../platform/harness/graphRunner';
import type { MemoryEntry } from '../platform/memory/scopedMemory';
import type {
  AnchorProject,
  CenterObjective,
  DealSnapshotRecord,
  DealViewMode,
  DisplayCurrencyCode,
  MasterCatalog,
  NetworkTopologyOption,
  PillarId,
  PlaybookFile,
  ServingEngineChoice,
  StageArtifactItem,
  StageArtifactKind,
  StageArtifactStatus,
  WorkloadGravity,
  XdrSwitchCoolingDomain,
  XdrSwitchPlacement,
} from '../types/anchorProject';
import {
  MultiOptionComparisonChart,
  PowerThermalWaterfallChart,
  ThroughputLatencyComparisonChart,
  TopologyTradeoffChart,
} from './ArchitectureCharts';
import {
  FinancialGatePanel,
  type FinancialGateState,
} from './FinancialGatePanel';
import { MandalaSpatialBoard } from './MandalaSpatialBoard';
import { Mdc3DStudioCanvas } from './Mdc3DStudioCanvas';
import { MdcVisualBuilder } from './MdcVisualBuilder';
import { SolutionWalkthroughPanel } from './SolutionWalkthroughPanel';

export type StageLayoutMode = 'focus' | 'grid';

export interface DynamicWhiteboardStageProps {
  deal: AnchorProject;
  catalog: MasterCatalog;
  canvases: Array<CanvasBranch<PillarId, AnchorProject>>;
  activeBranch: CanvasBranch<PillarId, AnchorProject>;
  activeAnnotations: SpatialBoardAnnotations;
  onChangeAnnotations: (next: SpatialBoardAnnotations) => void;
  topologyRows: TopologyComparisonRow[];
  memoryEntries: MemoryEntry[];
  playbooks: PlaybookFile[];
  dealViewMode: DealViewMode;
  financialGate: FinancialGateState;
  activeFxRate: number;
  artifacts: StageArtifactItem[];
  layoutMode: StageLayoutMode;
  onChangeLayoutMode: (mode: StageLayoutMode) => void;
  focusedArtifactId: string | null;
  onFocusArtifact: (id: string) => void;
  onSpawnArtifact: (kind: StageArtifactKind) => void;
  onUpdateArtifactStatus: (
    id: string,
    status: StageArtifactStatus,
    rationale?: string
  ) => void;
  onSetArtifactVersion: (id: string, versionIdx: number) => void;
  onStampNewVersion: (id: string, note: string) => void;
  onSetFlipbookPage: (id: string, page: number) => void;
  onLaunchPreCookedMeal: (meal: PreCookedMealArchetype) => void;
  savedSnapshots: DealSnapshotRecord[];
  onCloneSnapshotAsStrawman: (snap: DealSnapshotRecord) => void;
  onMutateDeal: (
    pillar: PillarId,
    mutator: (draft: AnchorProject) => AnchorProject
  ) => void;
  onUnlockFinancials: (params: {
    audienceMode: 'client_indicative' | 'internal_deal_desk';
    currency: DisplayCurrencyCode;
    customFxRate: number | null;
    costAdjustmentPct: number;
    marginPct: number;
    contingencyPct: number;
  }) => void;
  onLockFinancials: () => void;
  onOpenDeepDive: (tabIdx: number) => void;
  onOpenCatalog: () => void;
  onResolveAllRipples: () => void;
  onFreezeBaseline: () => void;
  onExportAcceptedDossier: () => void;
  onDownloadArtifact: (artifact: StageArtifactItem) => void;
  onRunBoundedOptLoop: () => void;
  dockCollapsed?: boolean;
  onToggleDock?: () => void;
}

const SPAWN_OPTIONS: Array<{ kind: StageArtifactKind; label: string; role: string }> = [
  { kind: 'executive_overview', label: 'North Star & Deal Brief', role: 'Role 1 · Vision Partner' },
  { kind: 'compute_rack_blade', label: '2-Tier Rack → Blade & SMP', role: 'Role 6 · Chief Architect' },
  { kind: 'xdr_fabric_tco', label: 'XDR 800G Copper vs Fiber TCO', role: 'Role 6 · Fabric Architect' },
  { kind: 'mdc_flipbook', label: 'MDC 3D Cutout & SLD Flipbook', role: 'Role 7 · MDC & Facility' },
  { kind: 'mandala_strategy', label: 'Mandala Spatial Blueprint', role: 'Role 1 · Vision Partner' },
  { kind: 'optimization_ladder', label: 'Runtime Optimization Ladder', role: 'Role 5 · Runtime Designer' },
  { kind: 'solution_walkthrough', label: 'Requirements → Math Lineage', role: 'Role 9 · Performance Lead' },
  { kind: 'commercial_gate', label: 'Commercials & Unit Floor', role: 'Role 10 · Financial Architect' },
  { kind: 'redteam_freeze', label: 'Red-Team Audit & Freeze', role: 'Role 11 · Chief of Staff' },
];

const MDC_FLIPBOOK_PAGES = [
  '1. 3D Isometric Pod Cutout',
  '2. Electrical SLD',
  '3. Warm-Water Hydronic SLD',
  '4. Guided MDC & 2D Yard',
  '5. Power & Thermal Waterfall',
];

function deepDiveTabForKind(kind: StageArtifactKind): number {
  if (kind === 'compute_rack_blade') return 0;
  if (kind === 'xdr_fabric_tco') return 2;
  if (kind === 'mdc_flipbook') return 3;
  if (kind === 'optimization_ladder') return 4;
  if (kind === 'commercial_gate') return 5;
  return 0;
}

export const DynamicWhiteboardStage: React.FC<DynamicWhiteboardStageProps> = ({
  deal,
  catalog,
  canvases,
  activeBranch,
  activeAnnotations,
  onChangeAnnotations,
  topologyRows,
  memoryEntries,
  playbooks,
  dealViewMode,
  financialGate,
  activeFxRate,
  artifacts,
  layoutMode,
  onChangeLayoutMode,
  focusedArtifactId,
  onFocusArtifact,
  onSpawnArtifact,
  onUpdateArtifactStatus,
  onSetArtifactVersion,
  onStampNewVersion,
  onSetFlipbookPage,
  onLaunchPreCookedMeal,
  savedSnapshots,
  onCloneSnapshotAsStrawman,
  onMutateDeal,
  onUnlockFinancials,
  onLockFinancials,
  onOpenDeepDive,
  onOpenCatalog,
  onResolveAllRipples,
  onFreezeBaseline,
  onExportAcceptedDossier,
  onDownloadArtifact,
  onRunBoundedOptLoop,
  dockCollapsed = false,
  onToggleDock,
}) => {
  const [spawnMenuOpen, setSpawnMenuOpen] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<'active_all' | 'accepted' | 'on_hold' | 'rejected'>('active_all');
  const [showDeepMath, setShowDeepMath] = useState<boolean>(true);
  const [adjustOpenById, setAdjustOpenById] = useState<Record<string, boolean>>({});
  const [walkthroughStep, setWalkthroughStep] = useState<number>(0);

  const visibleArtifacts = useMemo(() => {
    if (statusFilter === 'accepted') return artifacts.filter((a) => a.status === 'accepted');
    if (statusFilter === 'on_hold') return artifacts.filter((a) => a.status === 'on_hold');
    if (statusFilter === 'rejected') return artifacts.filter((a) => a.status === 'rejected');
    return artifacts.filter((a) => a.status !== 'rejected');
  }, [artifacts, statusFilter]);

  const acceptedCount = useMemo(
    () => artifacts.filter((a) => a.status === 'accepted').length,
    [artifacts]
  );
  const onHoldCount = useMemo(
    () => artifacts.filter((a) => a.status === 'on_hold').length,
    [artifacts]
  );
  const rejectedCount = useMemo(
    () => artifacts.filter((a) => a.status === 'rejected').length,
    [artifacts]
  );

  const xdrTcoRows = useMemo(
    () =>
      compareXdrPlacementTco({
        totalNics: deal.sizing.computeSummary?.totalNics ?? 72,
        totalGpus: deal.sizing.computeSummary?.totalGpus ?? 72,
        topology: deal.sizing.networkSummary?.topology ?? 'roce_4rail_balanced',
        extraStoragePorts: deal.sizing.storageSummary?.storageFabricPorts ?? 8,
        catalog,
      }),
    [
      deal.sizing.computeSummary?.totalNics,
      deal.sizing.computeSummary?.totalGpus,
      deal.sizing.networkSummary?.topology,
      deal.sizing.storageSummary?.storageFabricPorts,
      catalog,
    ]
  );

  const allBomItems = useMemo(() => getAllBomItems(deal), [deal]);
  const freezeStatus = useMemo(() => evaluateFreezeReadiness(deal), [deal]);
  const showDealDeskCosts =
    dealViewMode !== 'external' &&
    financialGate.unlocked &&
    financialGate.audienceMode === 'internal_deal_desk';
  const minTopoCapex = useMemo(
    () => Math.max(1, Math.min(...topologyRows.map((r) => r.totalCapexInr))),
    [topologyRows]
  );

  const focusedArtifact =
    visibleArtifacts.find((a) => a.id === focusedArtifactId) ?? visibleArtifacts[0] ?? null;

  function renderMdc3dAndSldFlipbook(artifact: StageArtifactItem): React.ReactNode {
    const page = Math.max(0, Math.min(MDC_FLIPBOOK_PAGES.length - 1, artifact.flipbookPage ?? 0));
    const env = deal.sizing.facilityEnvelope;
    const mdc = deal.sizing.mdcSummary;
    const cmp = deal.sizing.computeSummary;
    const integratedCdu = Boolean(cmp?.integratedInRackCdu);

    return (
      <div style={{ display: 'grid', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
            padding: '6px 10px',
            borderRadius: 8,
            background: 'var(--anvaya-surface-muted)',
            border: '1px solid var(--anvaya-border)',
          }}
        >
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {MDC_FLIPBOOK_PAGES.map((label, idx) => (
              <button
                key={label}
                type="button"
                className={'shell-btn ' + (page === idx ? 'primary' : '')}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => onSetFlipbookPage(artifact.id, idx)}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              disabled={page === 0}
              onClick={() => onSetFlipbookPage(artifact.id, page - 1)}
            >
              ◀ Prev
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              disabled={page === MDC_FLIPBOOK_PAGES.length - 1}
              onClick={() => onSetFlipbookPage(artifact.id, page + 1)}
            >
              Next ▶
            </button>
          </div>
        </div>

        {page === 0 && (
          <Mdc3DStudioCanvas deal={deal} />
        )}

        {page === 1 && (
          <svg
            viewBox="0 0 760 210"
            style={{
              width: '100%',
              height: 'auto',
              background: 'var(--anvaya-surface)',
              borderRadius: 10,
              border: '1px solid var(--anvaya-border)',
            }}
          >
            <text x="20" y="26" fontSize="12.5" fontWeight="bold" fill="var(--anvaya-ink)">
              Electrical Single-Line Diagram (SLD) — {deal.brief.redundancyTier} Critical Power Chain
            </text>
            {[
              { x: 20, title: 'HT GRID FEED', sub: `${mdc?.totalFacilityPowerKw ?? 0} kW`, detail: '11/33 kV Dual Incomer', col: '#1C1E21' },
              { x: 165, title: 'DRY-TYPE XFMR', sub: `${Math.ceil((mdc?.totalFacilityPowerKw ?? 500) / 1000) * 1.25} MVA`, detail: `${deal.brief.redundancyTier} + Backup DG`, col: '#C29B38' },
              { x: 315, title: 'MODULAR LFP UPS', sub: `${deal.brief.redundancyTier} Path`, detail: '10-Min Ride-Through', col: '#4A6B5D' },
              { x: 465, title: 'OVERHEAD BUSWAY', sub: '415V 3-Ph A+B', detail: 'Tap-Off Boxes / Rack', col: '#D8522B' },
              { x: 615, title: 'IT & COOLING', sub: `${env.totalItLoadKw} kW IT`, detail: `${env.dlcRacks} DLC + ${env.airRacks} Air`, col: '#0077B6' },
            ].map((b, idx, arr) => (
              <g key={b.title}>
                <rect x={b.x} y="56" width="125" height="96" rx="8" fill="var(--anvaya-surface-muted)" stroke={b.col} strokeWidth="2" />
                <text x={b.x + 62} y="82" textAnchor="middle" fontSize="10" fontWeight="bold" fill={b.col}>
                  {b.title}
                </text>
                <text x={b.x + 62} y="106" textAnchor="middle" fontSize="12" fontWeight="bold" fill="var(--anvaya-ink)">
                  {b.sub}
                </text>
                <text x={b.x + 62} y="128" textAnchor="middle" fontSize="9.2" fill="var(--anvaya-ink-muted)">
                  {b.detail}
                </text>
                {idx < arr.length - 1 && (
                  <line x1={b.x + 125} y1="104" x2={arr[idx + 1].x} y2="104" stroke="var(--anvaya-ink)" strokeWidth="2" />
                )}
              </g>
            ))}
            <text x="20" y="185" fontSize="10" fill="var(--anvaya-ink-muted)">
              Protection: Dual A+B PDUs per rack, EPO interlock, VESDA + Clean-Agent suppression, and Modbus/SNMP DCIM power metering.
            </text>
          </svg>
        )}

        {page === 2 && (
          <svg
            viewBox="0 0 760 210"
            style={{
              width: '100%',
              height: 'auto',
              background: 'var(--anvaya-surface)',
              borderRadius: 10,
              border: '1px solid var(--anvaya-border)',
            }}
          >
            <text x="20" y="26" fontSize="12.5" fontWeight="bold" fill="var(--anvaya-ink)">
              Hydronic Warm-Water SLD — {env.dlcHeatKw} kW Liquid Loop (≤{env.coolantSupplyTempC ?? 40}°C Supply)
            </text>
            {[
              { x: 20, title: 'OUTDOOR YARD', sub: `${mdc?.designWetBulbC ?? 28}°C WB`, detail: mdc?.dlcHeatRejectionMethod.replace(/_/g, ' ') || 'Adiabatic', col: '#0077B6' },
              { x: 210, title: 'PRIMARY FWS LOOP', sub: 'SS316L Header', detail: `${Math.round(env.dlcHeatKw * 1.3)} LPM Total Flow`, col: '#4A6B5D' },
              {
                x: 400,
                title: integratedCdu ? 'IN-RACK CDU' : 'EXTERNAL ROW CDU',
                sub: integratedCdu ? 'Integrated N+1' : 'Standalone Skid',
                detail: integratedCdu ? 'Inside 265 kW Rack' : 'Row Floor Space Needed',
                col: integratedCdu ? '#2E6B40' : '#C29B38',
              },
              { x: 590, title: 'BLADE COLDPLATES', sub: `${cmp?.totalGpus ?? 0} GPUs`, detail: 'PG25 / Treated Water', col: '#D8522B' },
            ].map((b, idx, arr) => (
              <g key={b.title}>
                <rect x={b.x} y="56" width="150" height="96" rx="8" fill="var(--anvaya-surface-muted)" stroke={b.col} strokeWidth="2" />
                <text x={b.x + 75} y="82" textAnchor="middle" fontSize="10" fontWeight="bold" fill={b.col}>
                  {b.title}
                </text>
                <text x={b.x + 75} y="106" textAnchor="middle" fontSize="12" fontWeight="bold" fill="var(--anvaya-ink)">
                  {b.sub}
                </text>
                <text x={b.x + 75} y="128" textAnchor="middle" fontSize="9.2" fill="var(--anvaya-ink-muted)">
                  {b.detail}
                </text>
                {idx < arr.length - 1 && (
                  <>
                    <line x1={b.x + 150} y1="94" x2={arr[idx + 1].x} y2="94" stroke="#0077B6" strokeWidth="2.4" />
                    <line x1={b.x + 150} y1="114" x2={arr[idx + 1].x} y2="114" stroke="#D8522B" strokeWidth="2" strokeDasharray="5 3" />
                  </>
                )}
              </g>
            ))}
            <text x="20" y="185" fontSize="10" fill="var(--anvaya-ink-muted)">
              Blue = Supply ({env.coolantSupplyTempC ?? 40}°C) · Coral Dashed = Return ({(env.coolantSupplyTempC ?? 40) + 11}°C) · Leak detection rope &amp; automatic pressure-drop isolation valves included.
            </text>
          </svg>
        )}

        {page === 3 && (
          <MdcVisualBuilder
            deal={deal}
            catalog={catalog}
            onUpdateMdc={(mut) => onMutateDeal('mdc', mut)}
          />
        )}

        {page === 4 && (
          <div style={{ display: 'grid', gap: 10 }}>
            <PowerThermalWaterfallChart deal={deal} />
            <div className="card-calm" style={{ marginBottom: 0 }}>
              <strong>Site Thermal &amp; Civil Engineering Notes ({mdc?.cityMatched})</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 12.5, lineHeight: 1.55 }}>
                {(mdc?.notes || []).map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderArtifactBody(artifact: StageArtifactItem): React.ReactNode {
    const cmp = deal.sizing.computeSummary;
    const env = deal.sizing.facilityEnvelope;
    const mdc = deal.sizing.mdcSummary;
    const net = deal.sizing.networkSummary;
    const selectedRackSku =
      catalog.compute.find((c) => c.skuId === (deal.brief.selectedComputeSkuId || cmp?.skuIdUsed)) ??
      catalog.compute[0];
    const compatibleBlades = (catalog.blades || []).filter((b) =>
      b.compatibleRackSkuIds.some((id) => id.toLowerCase() === selectedRackSku.skuId.toLowerCase())
    );

    switch (artifact.kind) {
      case 'executive_overview': {
        const obj: CenterObjective = deal.brief.centerObjective ?? 'sovereign_ai_dc';
        const grav: WorkloadGravity = deal.brief.workloadGravity ?? 'mixed';
        const northStar = recommendNorthStarDefaults(obj, grav);
        const isAdjusting = Boolean(adjustOpenById[artifact.id]);
        return (
          <div style={{ display: 'grid', gap: 12 }}>
            {/* Visual Executive Summary (Click any tile to Deep-Dive) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>
                  {deal.meta.clientName} &middot; {deal.brief.siteCity}
                </div>
                <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.82, marginTop: 2 }}>
                  {obj.replace(/_/g, ' ').toUpperCase()} &times; {grav.replace(/_/g, ' ').toUpperCase()} &middot; View: {dealViewMode.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                className={'shell-btn ' + (isAdjusting ? 'primary' : '')}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() =>
                  setAdjustOpenById((prev) => ({ ...prev, [artifact.id]: !prev[artifact.id] }))
                }
              >
                {isAdjusting ? '✓ Done Adjusting' : '✎ Adjust Mandate'}
              </button>
            </div>

            <div className="kpi-grid">
              <button
                type="button"
                className="kpi-tile-interactive"
                onClick={() => onOpenDeepDive(0)}
              >
                <div className="mono-tag" style={{ opacity: 0.72 }}>COMPUTE &amp; RACKS ↗</div>
                <strong style={{ fontSize: 17 }}>{cmp?.totalGpus ?? 0} GPUs</strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  {env.totalRacks} racks · {cmp?.integratedInRackCdu ? '265 kW In-Rack CDU' : cmp?.skuIdUsed}
                </div>
              </button>
              <button
                type="button"
                className="kpi-tile-interactive"
                onClick={() => onOpenDeepDive(3)}
              >
                <div className="mono-tag" style={{ opacity: 0.72 }}>FACILITY &amp; PUE ↗</div>
                <strong style={{ fontSize: 17 }}>{env.totalItLoadKw} kW IT</strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  Grid {mdc?.totalFacilityPowerKw ?? 0} kW · PUE {mdc?.estimatedPue ?? 1.18} ({mdc?.seismicZone})
                </div>
              </button>
              <button
                type="button"
                className="kpi-tile-interactive"
                onClick={() => onOpenDeepDive(4)}
              >
                <div className="mono-tag" style={{ opacity: 0.72 }}>GOODPUT &amp; SLA ↗</div>
                <strong style={{ fontSize: 17 }}>
                  {deal.sizing.optimizationProfile.optimizedTokensPerSec.toLocaleString()} tok/s
                </strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  {deal.sizing.optimizationProfile.expectedThroughputMultiplier}x · TTFT {deal.sizing.optimizationProfile.optimizedTtftMs}ms
                </div>
              </button>
              <button
                type="button"
                className="kpi-tile-interactive"
                onClick={() => onOpenDeepDive(5)}
              >
                <div className="mono-tag" style={{ opacity: 0.72 }}>
                  {financialGate.unlocked ? `COMMERCIAL (${financialGate.currency}) ↗` : 'ASSURANCE POSTURE ↗'}
                </div>
                <strong style={{ fontSize: 17, color: 'var(--anvaya-accent)' }}>
                  {financialGate.unlocked
                    ? formatMoneyInCurrency(deal.commercial.totalCustomerPriceInclTax, financialGate.currency, activeFxRate)
                    : `${deal.critique.flags.length} Red-Team Flag(s)`}
                </strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  {showDealDeskCosts
                    ? `GM ${deal.commercial.grossMarginPctActual}%`
                    : `Dossier Accepted: ${acceptedCount}`}
                </div>
              </button>
            </div>

            <div className="mono-tag" style={{ fontSize: 11, opacity: 0.85, padding: '7px 10px', borderRadius: 8, background: 'var(--anvaya-surface)', border: '1px solid var(--anvaya-border)' }}>
              North Star Guidance: {northStar.rationale}
            </div>

            {isAdjusting && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <div className="form-grid-2">
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <strong>Client / Program &amp; City</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="shell-input"
                        value={deal.meta.clientName}
                        onChange={(e) =>
                          onMutateDeal('brief', (d) => {
                            d.meta.clientName = e.target.value;
                            return d;
                          })
                        }
                      />
                      <select
                        className="shell-input"
                        style={{ width: '48%' }}
                        value={deal.brief.siteCity}
                        onChange={(e) =>
                          onMutateDeal('brief', (d) => {
                            d.brief.siteCity = e.target.value;
                            return d;
                          })
                        }
                      >
                        {catalog.facility.siteBaselines.map((s) => (
                          <option key={s.city} value={s.city}>
                            {s.city} ({s.designWetBulbC}°C WB)
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>

                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <strong>Center Objective &times; Workload Gravity</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select
                        className="shell-input"
                        value={obj}
                        onChange={(e) => {
                          const nextObj = e.target.value as CenterObjective;
                          const rec = recommendNorthStarDefaults(nextObj, grav);
                          onMutateDeal('brief', (d) => {
                            d.brief.centerObjective = nextObj;
                            d.brief.archetype = rec.archetype;
                            d.brief.useCase.workloadProfile = rec.workloadProfile;
                            d.brief.selectedComputeSkuId = rec.recommendedRackSkuId;
                            d.brief.redundancyTier = rec.redundancyTier;
                            d.sizing.networkTopologyChoice = rec.recommendedTopology;
                            return d;
                          });
                        }}
                      >
                        <option value="sovereign_ai_dc">Sovereign AI DC</option>
                        <option value="commercial_ai_factory">Commercial AI Factory</option>
                        <option value="frontier_ai_lab">Frontier AI Lab</option>
                        <option value="in_department_hub">In-Department Hub</option>
                      </select>
                      <select
                        className="shell-input"
                        value={grav}
                        onChange={(e) => {
                          const nextGrav = e.target.value as WorkloadGravity;
                          const rec = recommendNorthStarDefaults(obj, nextGrav);
                          onMutateDeal('brief', (d) => {
                            d.brief.workloadGravity = nextGrav;
                            d.brief.useCase.workloadProfile = rec.workloadProfile;
                            d.sizing.networkTopologyChoice = rec.recommendedTopology;
                            return d;
                          });
                        }}
                      >
                        <option value="training">Training</option>
                        <option value="inference">Inference</option>
                        <option value="agentic_long_context">Agentic / Long-Context</option>
                        <option value="mixed">Mixed Train + Infer</option>
                      </select>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'compute_rack_blade': {
        const isAdjusting = Boolean(adjustOpenById[artifact.id]);
        const rackFillPct =
          cmp?.bladesPerRackUsed && selectedRackSku.maxBladesPerRack
            ? Math.min(100, Math.round((cmp.bladesPerRackUsed / selectedRackSku.maxBladesPerRack) * 100))
            : 100;
        return (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 15 }}>
                  {cmp?.totalGpus ?? 0} GPUs &middot; {Math.round((cmp?.totalVramGb ?? 0) / 1024)} TB HBM
                </strong>
                <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2, color: cmp?.integratedInRackCdu ? 'var(--status-ok)' : 'var(--anvaya-ink-muted)' }}>
                  {selectedRackSku.name}
                  {cmp?.integratedInRackCdu ? ' · ✓ Integrated In-Rack CDU (External Row CDUs Omitted)' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={'shell-btn ' + (isAdjusting ? 'primary' : '')}
                  style={{ padding: '4px 9px', fontSize: 11 }}
                  onClick={() =>
                    setAdjustOpenById((prev) => ({ ...prev, [artifact.id]: !prev[artifact.id] }))
                  }
                >
                  {isAdjusting ? '✓ Done' : '✎ Adjust Rack / Blades'}
                </button>
                <button
                  type="button"
                  className="shell-btn"
                  style={{ padding: '4px 9px', fontSize: 11 }}
                  onClick={onOpenCatalog}
                >
                  📦 Catalog
                </button>
              </div>
            </div>

            {/* Visual Rack-to-Blade Density Breakdown */}
            <div className="kpi-grid">
              <button type="button" className="kpi-tile-interactive" onClick={() => onOpenDeepDive(0)}>
                <div className="mono-tag">TIER-1 RACK PLATFORM ↗</div>
                <strong style={{ fontSize: 15.5 }}>{env.dlcRacks + env.airRacks} Racks Total</strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  {cmp?.fullRacks ?? env.dlcRacks} full{cmp?.lastRackBlades && cmp?.bladesPerRackUsed && cmp.lastRackBlades < cmp.bladesPerRackUsed ? ` + 1 partial (${cmp.lastRackBlades} blades)` : ''}
                </div>
              </button>
              <button type="button" className="kpi-tile-interactive" onClick={() => onOpenDeepDive(0)}>
                <div className="mono-tag">TIER-2 BLADE PACKING ↗</div>
                <strong style={{ fontSize: 15.5 }}>
                  {cmp?.totalBlades ? `${cmp.totalBlades} Blades` : `${cmp?.totalNodesOrRacks ?? 1} Units`}
                </strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  {cmp?.bladeSkuIdUsed
                    ? `${cmp.bladeSkuIdUsed} (${cmp.bladesPerRackUsed}/rack · ${rackFillPct}% fill)`
                    : `${cmp?.gpusPerRackUsed ?? 72} GPUs/rack`}
                </div>
              </button>
              <button type="button" className="kpi-tile-interactive" onClick={() => onOpenDeepDive(3)}>
                <div className="mono-tag">THERMAL &amp; MASS ↗</div>
                <strong style={{ fontSize: 15.5 }}>{env.dlcHeatKw} kW DLC / {env.airHeatKw} kW Air</strong>
                <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
                  Peak {env.maxSingleRackWeightKg} kg/rack · ≤{env.coolantSupplyTempC ?? 40}°C W40
                </div>
              </button>
            </div>

            {isAdjusting && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <div className="form-grid-2">
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <strong>Tier 1 — Rack Platform / Server SKU</strong>
                    <select
                      className="shell-input"
                      value={deal.brief.selectedComputeSkuId ?? cmp?.skuIdUsed ?? 'CMP-DLC-265KW-WARM'}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const found = catalog.compute.find((c) => c.skuId === nextId);
                        onMutateDeal('compute', (d) => {
                          d.brief.selectedComputeSkuId = nextId;
                          if (found) {
                            d.brief.computeFormFactor =
                              found.category === 'gpu_rack' || found.coolingProfile.dlcSharePct > 0
                                ? 'dlc_rack'
                                : 'air_server';
                            if (found.supportsBladePacking && found.defaultBladeSkuId) {
                              d.brief.selectedBladeSkuId = found.defaultBladeSkuId;
                              d.brief.bladesPerRackOverride = found.defaultBladesPerRack ?? 30;
                            } else {
                              d.brief.selectedBladeSkuId = null;
                              d.brief.bladesPerRackOverride = null;
                            }
                          }
                          return d;
                        });
                      }}
                    >
                      {catalog.compute.map((c) => (
                        <option key={c.skuId} value={c.skuId}>
                          {c.integratedInRackCdu ? '★ ' : ''}
                          {c.name} [{c.powerKwMax} kW]
                        </option>
                      ))}
                    </select>
                  </label>

                  {compatibleBlades.length > 0 ? (
                    <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                      <strong>Tier 2 — Compatible Homogeneous Blade SKU</strong>
                      <select
                        className="shell-input"
                        value={deal.brief.selectedBladeSkuId ?? cmp?.bladeSkuIdUsed ?? compatibleBlades[0].bladeSkuId}
                        onChange={(e) => {
                          const bId = e.target.value;
                          const bObj = compatibleBlades.find((b) => b.bladeSkuId === bId);
                          onMutateDeal('compute', (d) => {
                            d.brief.selectedBladeSkuId = bId;
                            if (bObj) d.brief.bladesPerRackOverride = bObj.defaultBladesPerRack;
                            return d;
                          });
                        }}
                      >
                        {compatibleBlades.map((b) => (
                          <option key={b.bladeSkuId} value={b.bladeSkuId}>
                            {b.name} (Max {b.maxBladesPerRack}/rack = {b.maxBladesPerRack * b.gpusPerBlade} GPUs)
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                      <strong>Target Total GPUs (GPU-First Entry)</strong>
                      <input
                        type="number"
                        min={4}
                        step={4}
                        className="shell-input"
                        value={deal.brief.useCase.overrideGpuCount ?? cmp?.totalGpus ?? 72}
                        onChange={(e) =>
                          onMutateDeal('compute', (d) => {
                            d.brief.targetRackCount = null;
                            d.brief.useCase.overrideGpuCount = Math.max(4, Number(e.target.value) || 72);
                            return d;
                          })
                        }
                      />
                    </label>
                  )}
                </div>

                <div className="form-grid-2">
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <strong>Rack-First Count (Blank = Size From GPUs)</strong>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      className="shell-input"
                      placeholder="Auto from GPU count"
                      value={deal.brief.targetRackCount ?? ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onMutateDeal('compute', (d) => {
                          d.brief.targetRackCount = val >= 1 ? Math.round(val) : null;
                          return d;
                        });
                      }}
                    />
                  </label>

                  {compatibleBlades.length > 0 ? (
                    <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                      <strong>Blades / Rack Override (1–36)</strong>
                      <input
                        type="number"
                        min={1}
                        max={36}
                        className="shell-input"
                        value={deal.brief.bladesPerRackOverride ?? cmp?.bladesPerRackUsed ?? 30}
                        onChange={(e) =>
                          onMutateDeal('compute', (d) => {
                            d.brief.bladesPerRackOverride = Math.max(1, Math.min(36, Number(e.target.value) || 30));
                            return d;
                          })
                        }
                      />
                    </label>
                  ) : (
                    <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                      <strong>GPUs / Rack (Modular Servers)</strong>
                      <input
                        type="number"
                        min={4}
                        max={72}
                        step={4}
                        className="shell-input"
                        value={deal.brief.gpusPerRackOverride ?? cmp?.gpusPerRackUsed ?? 32}
                        onChange={(e) =>
                          onMutateDeal('compute', (d) => {
                            d.brief.gpusPerRackOverride = Math.max(4, Number(e.target.value) || 32);
                            return d;
                          })
                        }
                      />
                    </label>
                  )}
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.2 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(deal.brief.includeScaleUpSmpNodes)}
                    onChange={(e) =>
                      onMutateDeal('compute', (d) => {
                        d.brief.includeScaleUpSmpNodes = e.target.checked;
                        return d;
                      })
                    }
                  />
                  <span>Include 16-Socket Coherent SMP Supernodes (64 TB DDR5 each)</span>
                </label>
              </div>
            )}
          </div>
        );
      }

      case 'xdr_fabric_tco': {
        const minXdrTco = Math.max(1, Math.min(...xdrTcoRows.map((r) => r.totalThreeYearTcoInr)));
        return (
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="form-grid-2">
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Fabric Topology</strong>
                <select
                  className="shell-input"
                  value={net?.topology ?? 'roce_4rail_balanced'}
                  onChange={(e) =>
                    onMutateDeal('network', (d) => {
                      d.sizing.networkTopologyChoice = e.target.value as NetworkTopologyOption;
                      return d;
                    })
                  }
                >
                  <option value="roce_2rail_oversub">2-Rail RoCEv2 (2:1 Oversub)</option>
                  <option value="roce_4rail_balanced">4-Rail Balanced RoCEv2</option>
                  <option value="ib_8rail_fat_tree">8-Rail Non-Blocking InfiniBand</option>
                  <option value="rail_only">Rail-Only (No Spine Tier)</option>
                  <option value="dragonfly">Dragonfly Global Links</option>
                </select>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>XDR Switch Cooling × Hall Placement</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    className="shell-input"
                    value={deal.brief.switchCoolingDomain ?? 'air_19in'}
                    onChange={(e) =>
                      onMutateDeal('network', (d) => {
                        d.brief.switchCoolingDomain = e.target.value as XdrSwitchCoolingDomain;
                        return d;
                      })
                    }
                  >
                    <option value="mgx_dlc_busbar">Liquid MGX Busbar (85% DLC)</option>
                    <option value="air_19in">Air 19&quot; Switch</option>
                  </select>
                  <select
                    className="shell-input"
                    value={deal.brief.switchPlacementDistance ?? 'adjacent_in_row'}
                    onChange={(e) =>
                      onMutateDeal('network', (d) => {
                        d.brief.switchPlacementDistance = e.target.value as XdrSwitchPlacement;
                        return d;
                      })
                    }
                  >
                    <option value="adjacent_in_row">Adjacent In-Row (≤4m Copper)</option>
                    <option value="segregated_air_hall">Segregated Air Hall (&gt;10m Fiber)</option>
                  </select>
                </div>
              </label>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>XDR Placement &amp; Cooling Scenario</th>
                    <th>Air / DLC kW</th>
                    <th>{showDealDeskCosts ? `3-Yr Switch+Cable+Cool TCO (${financialGate.currency})` : 'Relative 3-Yr TCO'}</th>
                    <th>Cabling Architecture</th>
                    <th>Apply</th>
                  </tr>
                </thead>
                <tbody>
                  {xdrTcoRows.map((row) => {
                    const active =
                      (deal.brief.switchCoolingDomain ?? 'air_19in') === row.coolingDomain &&
                      (deal.brief.switchPlacementDistance ?? 'adjacent_in_row') === row.placement;
                    return (
                      <tr key={row.id}>
                        <td><strong>{row.label}</strong></td>
                        <td className="mono-tag">{row.airCoolingOverheadKw} Air / {row.dlcCoolingKw} DLC</td>
                        <td className="mono-tag">
                          {showDealDeskCosts
                            ? formatMoneyInCurrency(row.totalThreeYearTcoInr, financialGate.currency, activeFxRate)
                            : `${(row.totalThreeYearTcoInr / minXdrTco).toFixed(2)}x`}
                        </td>
                        <td style={{ fontSize: 11.5 }}>{row.cablingSummary}</td>
                        <td>
                          <button
                            type="button"
                            className={'shell-btn ' + (active ? 'accent' : '')}
                            style={{ padding: '4px 8px', fontSize: 11 }}
                            onClick={() =>
                              onMutateDeal('network', (d) => {
                                d.brief.switchCoolingDomain = row.coolingDomain;
                                d.brief.switchPlacementDistance = row.placement;
                                return d;
                              })
                            }
                          >
                            {active ? 'Active' : 'Use'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <TopologyTradeoffChart rows={topologyRows} selectedOption={net?.topology} />
            <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.8 }}>
              Topology CapEx Ratio Range: 1.00x – {(Math.max(...topologyRows.map((r) => r.totalCapexInr)) / minTopoCapex).toFixed(2)}x
            </div>
          </div>
        );
      }

      case 'mdc_flipbook':
        return renderMdc3dAndSldFlipbook(artifact);

      case 'mandala_strategy':
        return (
          <div style={{ display: 'grid', gap: 12 }}>
            <MandalaSpatialBoard
              deal={deal}
              canvasId={activeBranch.canvasId}
              canvasLabel={activeBranch.label}
              annotations={activeAnnotations}
              onChangeAnnotations={onChangeAnnotations}
            />
            <MultiOptionComparisonChart canvases={canvases} />
          </div>
        );

      case 'optimization_ladder':
        return (
          <div style={{ display: 'grid', gap: 10 }}>
            <div className="form-grid-2">
              <select
                className="shell-input"
                value={deal.sizing.optimizationProfile.servingEngine ?? 'vllm'}
                onChange={(e) =>
                  onMutateDeal('optimization', (d) => {
                    d.sizing.optimizationProfile.servingEngine = e.target.value as ServingEngineChoice;
                    return d;
                  })
                }
              >
                <option value="vllm">Runtime: vLLM Production</option>
                <option value="sglang">Runtime: SGLang (RadixAttention)</option>
                <option value="tensorrt_llm">Runtime: TensorRT-LLM</option>
                <option value="dynamo">Runtime: Disaggregated Factory (Dynamo)</option>
              </select>

              <select
                className="shell-input"
                value={deal.sizing.optimizationProfile.quantization}
                onChange={(e) =>
                  onMutateDeal('optimization', (d) => {
                    d.sizing.optimizationProfile.quantization = e.target.value as 'fp16' | 'fp8' | 'fp4';
                    return d;
                  })
                }
              >
                <option value="fp16">Precision: FP16 Baseline</option>
                <option value="fp8">Precision: FP8 Calibrated (1.48x)</option>
                <option value="fp4">Precision: FP4 Aggressive (1.85x)</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={onRunBoundedOptLoop}
              >
                Run 2-Turn Bounded Check
              </button>
              <button
                type="button"
                className={'shell-btn ' + (deal.sizing.optimizationProfile.downsizeApplied ? 'accent' : 'primary')}
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={() =>
                  onMutateDeal('optimization', (d) => {
                    d.sizing.optimizationProfile.downsizeApplied = !d.sizing.optimizationProfile.downsizeApplied;
                    return d;
                  })
                }
              >
                {deal.sizing.optimizationProfile.downsizeApplied
                  ? 'GPU Downsize Applied ✓'
                  : `Apply Downsize (${deal.sizing.optimizationProfile.potentialDownsizedGpus} GPUs)`}
              </button>
            </div>

            <ThroughputLatencyComparisonChart deal={deal} />
          </div>
        );

      case 'solution_walkthrough':
        return (
          <SolutionWalkthroughPanel
            deal={deal}
            catalog={catalog}
            topologyRows={topologyRows}
            memoryEntries={memoryEntries}
            playbooks={playbooks}
            showDeepMath={showDeepMath}
            onToggleDeepMath={setShowDeepMath}
            focusedStep={walkthroughStep}
            onSelectStep={setWalkthroughStep}
            financialsUnlocked={financialGate.unlocked}
            financialAudienceMode={dealViewMode === 'external' ? 'client_indicative' : financialGate.audienceMode}
            currency={financialGate.currency}
            fxRate={activeFxRate}
          />
        );

      case 'commercial_gate':
        return (
          <FinancialGatePanel
            deal={deal}
            catalog={catalog}
            gateState={
              dealViewMode === 'external'
                ? { ...financialGate, audienceMode: 'client_indicative' }
                : financialGate
            }
            onUnlockFinancials={onUnlockFinancials}
            onLockFinancials={onLockFinancials}
            onMutateCommercials={(mut) => onMutateDeal('commercials', mut)}
            onNextStage={() => onSpawnArtifact('redteam_freeze')}
          />
        );

      case 'redteam_freeze':
        return (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Red-Team Critique ({deal.critique.flags.length} Flags) &amp; Baseline Freeze</strong>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="shell-btn" onClick={onResolveAllRipples}>
                  Lock All Pillars
                </button>
                <button
                  type="button"
                  className="shell-btn accent"
                  disabled={!freezeStatus.ready}
                  onClick={onFreezeBaseline}
                >
                  {deal.meta.status === 'frozen' ? 'Baseline Frozen ✓' : 'Freeze Baseline'}
                </button>
              </div>
            </div>

            {!freezeStatus.ready && (
              <div className="card-calm" style={{ marginBottom: 0, borderColor: 'var(--anvaya-accent)' }}>
                <strong>Freeze Blockers ({freezeStatus.blockers.length})</strong>
                <ul style={{ margin: '5px 0 0', paddingLeft: 18, fontSize: 12.5 }}>
                  {freezeStatus.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            )}

            {allBomItems.some((i) => i.sourcingTier === 'beyond_catalog_custom') && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                <strong>Tier-3 Beyond-Catalog Custom Acknowledgments</strong>
                {allBomItems
                  .filter((i) => i.sourcingTier === 'beyond_catalog_custom')
                  .map((item) => (
                    <label key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(item.acknowledgedForFreeze)}
                        onChange={(e) => {
                          const ack = e.target.checked;
                          onMutateDeal('mdc', (d) => {
                            const mark = (arr: typeof d.sizing.mdcItems) =>
                              arr.map((x) => (x.id === item.id ? { ...x, acknowledgedForFreeze: ack } : x));
                            d.sizing.computeItems = mark(d.sizing.computeItems);
                            d.sizing.networkItems = mark(d.sizing.networkItems);
                            d.sizing.storageItems = mark(d.sizing.storageItems);
                            d.sizing.mdcItems = mark(d.sizing.mdcItems);
                            d.sizing.platformAndServiceItems = mark(d.sizing.platformAndServiceItems);
                            return d;
                          });
                        }}
                      />
                      <span><strong>{item.name}</strong></span>
                    </label>
                  ))}
              </div>
            )}

            {deal.critique.flags.map((flag) => (
              <div key={flag.id} className="card-calm" style={{ marginBottom: 0 }}>
                <strong>
                  [{flag.severity.toUpperCase()}] {PILLAR_LABELS[flag.pillar]}
                </strong>
                <div style={{ fontSize: 12.5, marginTop: 4 }}>{flag.message}</div>
                <div className="mono-tag" style={{ fontSize: 10.5, color: 'var(--anvaya-accent)', marginTop: 3 }}>
                  Fix: {flag.recommendation}
                </div>
              </div>
            ))}
          </div>
        );

      case 'custom_brief': {
        const ver = artifact.versions[artifact.activeVersionIdx] ?? artifact.versions[0];
        return (
          <div style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {ver?.markdownBody || ver?.dealSnapshotSummary || 'Custom session brief ready.'}
          </div>
        );
      }
    }
  }

  function renderArtifactCard(artifact: StageArtifactItem): React.ReactNode {
    const activeVer = artifact.versions[artifact.activeVersionIdx] ?? artifact.versions[0];
    return (
      <article
        key={artifact.id}
        className={`artifact-card artifact-status-${artifact.status}`}
      >
        <div className="artifact-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="artifact-title-clickable"
                title={
                  layoutMode === 'grid'
                    ? 'Click to focus full-width or inspect Deep-Dive'
                    : 'Click to inspect deterministic equations & provenance'
                }
                onClick={() => {
                  if (layoutMode === 'grid') {
                    onFocusArtifact(artifact.id);
                    onChangeLayoutMode('focus');
                  } else {
                    onOpenDeepDive(deepDiveTabForKind(artifact.kind));
                  }
                }}
              >
                <strong style={{ fontSize: 15 }}>{artifact.title}</strong>
                <span className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
                  {layoutMode === 'grid' ? '↗ Focus' : '∑ Deep-Dive'}
                </span>
              </button>
              <span className="mono-tag" style={{ opacity: 0.78 }}>
                {artifact.ownerRole}
              </span>
              {artifact.isStrawman && (
                <span
                  className="mono-tag"
                  style={{
                    padding: '1px 6px',
                    borderRadius: 99,
                    background: 'rgba(194,155,56,0.2)',
                    color: '#92400E',
                    fontWeight: 700,
                  }}
                >
                  Strawman · v0
                </span>
              )}
              {artifact.status === 'accepted' && (
                <span className="mono-tag" style={{ color: 'var(--status-ok)', fontWeight: 700 }}>
                  ✓ IN DOSSIER
                </span>
              )}
              {artifact.status === 'on_hold' && (
                <span className="mono-tag" style={{ color: '#B45309', fontWeight: 700 }}>
                  ⏸ ON HOLD
                </span>
              )}
              {artifact.status === 'rejected' && (
                <span className="mono-tag" style={{ color: '#B91C1C', fontWeight: 700 }}>
                  ✕ REJECTED
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' }}>
              {artifact.versions.map((v, idx) => (
                <button
                  key={`${artifact.id}-${v.versionTag}-${idx}`}
                  type="button"
                  className={'shell-btn ' + (idx === artifact.activeVersionIdx ? 'primary' : '')}
                  style={{ padding: '2px 7px', fontSize: 10 }}
                  onClick={() => onSetArtifactVersion(artifact.id, idx)}
                >
                  {v.versionTag}
                </button>
              ))}
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '2px 7px', fontSize: 10 }}
                title="Stamp a new version reflecting current deal parameters"
                onClick={() => onStampNewVersion(artifact.id, `Updated @ ${deal.sizing.computeSummary?.totalGpus ?? 0} GPUs / ${deal.brief.siteCity}`)}
              >
                + v{artifact.versions.length}
              </button>
              {activeVer && (
                <span className="mono-tag" style={{ fontSize: 10, opacity: 0.72 }}>
                  {activeVer.note}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={'shell-btn ' + (artifact.status === 'accepted' ? 'primary' : '')}
              style={{
                padding: '4px 8px',
                fontSize: 11,
                borderColor: artifact.status === 'accepted' ? 'var(--status-ok)' : undefined,
                background: artifact.status === 'accepted' ? 'var(--status-ok)' : undefined,
                color: artifact.status === 'accepted' ? '#FFFFFF' : undefined,
              }}
              onClick={() => onUpdateArtifactStatus(artifact.id, 'accepted')}
            >
              ✓ Accept
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{
                padding: '4px 8px',
                fontSize: 11,
                borderColor: artifact.status === 'on_hold' ? '#C29B38' : undefined,
              }}
              onClick={() => onUpdateArtifactStatus(artifact.id, 'on_hold')}
            >
              ⏸ Hold
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 11, color: 'var(--anvaya-accent)' }}
              onClick={() =>
                onUpdateArtifactStatus(
                  artifact.id,
                  'rejected',
                  `Eliminated during ${deal.meta.clientName} session`
                )
              }
            >
              ✕ Reject
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              title="Download this output"
              onClick={() => onDownloadArtifact(artifact)}
            >
              ⬇ Export
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              title="Inspect deterministic equations and provenance"
              onClick={() => onOpenDeepDive(deepDiveTabForKind(artifact.kind))}
            >
              ∑ Deep-Dive
            </button>
          </div>
        </div>

        <div className="artifact-body">{renderArtifactBody(artifact)}</div>

        <div className="artifact-footer-cta">
          <span className="mono-tag" style={{ opacity: 0.75 }}>
            {activeVer?.dealSnapshotSummary || `${deal.meta.clientName} · ${deal.brief.siteCity}`}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {layoutMode === 'grid' && (
              <button
                type="button"
                className="shell-btn"
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => {
                  onFocusArtifact(artifact.id);
                  onChangeLayoutMode('focus');
                }}
              >
                ▣ Expand Full View
              </button>
            )}
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '3px 9px', fontSize: 11, color: 'var(--anvaya-accent)' }}
              onClick={() => onOpenDeepDive(deepDiveTabForKind(artifact.kind))}
            >
              ∑ Inspect Equations &amp; Deep-Dive →
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <section className="whiteboard-stage" onClick={() => spawnMenuOpen && setSpawnMenuOpen(false)}>
      <div className="whiteboard-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {dockCollapsed && onToggleDock && (
            <button
              type="button"
              className="shell-btn accent"
              style={{ padding: '5px 10px', fontSize: 11.5 }}
              onClick={onToggleDock}
            >
              🎙 Show Speaker &amp; Feed
            </button>
          )}
          <div style={{ display: 'inline-flex', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--anvaya-border)' }}>
            <button
              type="button"
              className={'shell-btn ' + (layoutMode === 'focus' ? 'primary' : '')}
              style={{ border: 'none', borderRadius: 0, padding: '5px 10px', fontSize: 11.5 }}
              onClick={() => onChangeLayoutMode('focus')}
            >
              ▣ Focus / Flipbook
            </button>
            <button
              type="button"
              className={'shell-btn ' + (layoutMode === 'grid' ? 'primary' : '')}
              style={{ border: 'none', borderRadius: 0, padding: '5px 10px', fontSize: 11.5 }}
              onClick={() => onChangeLayoutMode('grid')}
            >
              ⊞ Multi-Card Grid
            </button>
          </div>

          <button
            type="button"
            className={'shell-btn ' + (statusFilter === 'active_all' ? 'accent' : '')}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => setStatusFilter('active_all')}
          >
            Stage ({artifacts.filter((a) => a.status !== 'rejected').length})
          </button>
          <button
            type="button"
            className={'shell-btn ' + (statusFilter === 'accepted' ? 'primary' : '')}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => setStatusFilter('accepted')}
          >
            ✓ Dossier ({acceptedCount})
          </button>
          <button
            type="button"
            className={'shell-btn ' + (statusFilter === 'on_hold' ? 'primary' : '')}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => setStatusFilter('on_hold')}
          >
            ⏸ Hold ({onHoldCount})
          </button>
          {rejectedCount > 0 && (
            <button
              type="button"
              className={'shell-btn ' + (statusFilter === 'rejected' ? 'primary' : '')}
              style={{ padding: '5px 9px', fontSize: 11 }}
              onClick={() => setStatusFilter('rejected')}
            >
              ✕ Junk ({rejectedCount})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="tools-menu-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="shell-btn accent"
              style={{ padding: '5px 10px', fontSize: 11.5 }}
              onClick={() => setSpawnMenuOpen((o) => !o)}
            >
              + Generate Output ▾
            </button>
            {spawnMenuOpen && (
              <div className="tools-popover" style={{ minWidth: 265 }}>
                <div className="mono-tag" style={{ padding: '4px 10px', opacity: 0.7 }}>
                  CUSTOM RUNTIME OUTPUTS
                </div>
                {SPAWN_OPTIONS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => {
                      setSpawnMenuOpen(false);
                      setStatusFilter('active_all');
                      onSpawnArtifact(opt.kind);
                    }}
                  >
                    <span>{opt.label}</span>
                    <span className="mono-tag" style={{ fontSize: 9.5, opacity: 0.7 }}>
                      {opt.role.split('·')[0]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="shell-btn primary"
            style={{ padding: '5px 10px', fontSize: 11.5 }}
            title="CoS compiles all Accepted outputs into one formal deliverable"
            onClick={onExportAcceptedDossier}
          >
            ⬇ CoS Dossier ({acceptedCount > 0 ? `${acceptedCount} Accepted` : 'Full'})
          </button>
        </div>
      </div>

      {visibleArtifacts.length === 0 ? (
        <div className="whiteboard-empty">
          <div style={{ maxWidth: 820, margin: '0 auto', display: 'grid', gap: 16 }}>
            <div>
              <h2 className="editorial-title" style={{ fontSize: 28 }}>
                Open Deal Canvas — Blank Sheet or Pre-Cooked Strawman
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--anvaya-ink-muted)', lineHeight: 1.55 }}>
                Speak or message on the left to summon customized visuals live (e.g.{' '}
                <em>&ldquo;Show MDC 3D &amp; SLD flipbook&rdquo;</em>,{' '}
                <em>&ldquo;Compare XDR copper vs fiber&rdquo;</em>, or{' '}
                <em>&ldquo;Size 30 flagship 265 kW racks&rdquo;</em>), start with a{' '}
                <strong>Pre-Cooked Meal (Strawman · v0)</strong> below, or tap{' '}
                <strong>+ Generate Output</strong>.
              </p>
            </div>

            <div style={{ display: 'grid', gap: 8 }}>
              <strong className="mono-tag" style={{ color: 'var(--anvaya-accent)' }}>
                1-TAP PRE-COOKED MEALS (WARM-START STRAWMAN · V0)
              </strong>
              <div className="form-grid-2">
                {PRE_COOKED_MEALS.map((meal) => (
                  <button
                    key={meal.id}
                    type="button"
                    onClick={() => onLaunchPreCookedMeal(meal)}
                    className="meal-card-btn"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 14 }}>{meal.title}</strong>
                      <span className="mono-tag" style={{ color: 'var(--anvaya-accent)', fontWeight: 700 }}>
                        {meal.badge}
                      </span>
                    </div>
                    <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.8, marginTop: 3 }}>
                      {meal.subtitle}
                    </div>
                    <ul style={{ margin: '7px 0 0', paddingLeft: 16, fontSize: 12, lineHeight: 1.45, opacity: 0.9 }}>
                      {meal.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
            </div>

            {savedSnapshots.length > 0 && (
              <div style={{ display: 'grid', gap: 6 }}>
                <strong className="mono-tag">CLONE &amp; ADAPT SAVED SNAPSHOT AS NEW STRAWMAN</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {savedSnapshots.slice(0, 6).map((snap) => (
                    <button
                      key={snap.id}
                      type="button"
                      className="shell-btn"
                      onClick={() => onCloneSnapshotAsStrawman(snap)}
                    >
                      ↺ Clone &ldquo;{snap.label}&rdquo; ({snap.totalGpus}G · {snap.siteCity})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--anvaya-border)' }}>
              <span className="mono-tag" style={{ alignSelf: 'center', opacity: 0.75 }}>
                OR START BLANK WITH:
              </span>
              {SPAWN_OPTIONS.slice(0, 5).map((opt) => (
                <button
                  key={opt.kind}
                  type="button"
                  className="shell-btn"
                  onClick={() => onSpawnArtifact(opt.kind)}
                >
                  + {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : layoutMode === 'focus' && focusedArtifact ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 2 }}>
            {visibleArtifacts.map((art) => {
              const isAct = art.id === focusedArtifact.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  className={'shell-btn ' + (isAct ? 'primary' : '')}
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => onFocusArtifact(art.id)}
                >
                  {art.status === 'accepted' ? '✓ ' : art.status === 'on_hold' ? '⏸ ' : ''}
                  {art.title}
                </button>
              );
            })}
          </div>
          {renderArtifactCard(focusedArtifact)}
        </div>
      ) : (
        <div className="whiteboard-grid">
          {visibleArtifacts.map((art) => renderArtifactCard(art))}
        </div>
      )}
    </section>
  );
};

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
  evaluateStorageDeepEngineering,
  PARALLEL_FILESYSTEM_CATALOG,
  type ParallelFilesystemId,
  type StorageDeepEngineeringConfig,
  type StorageProtectionSchemeId,
} from '../../workflow/storageDeepEngineeringEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface StorageDeepEngineeringStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  computeDesign?: ComputeStorageDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  topologyPlan?: ClusterTopologyPlan;
  dealBranding?: DealBrandingAndIdentity;
  storageConfig: StorageDeepEngineeringConfig;
  onUpdateStorageConfig: (patch: Partial<StorageDeepEngineeringConfig>) => void;
  onHandoffToStorageSpecialist?: () => void;
}

export const StorageDeepEngineeringStudio: React.FC<StorageDeepEngineeringStudioProps> = ({
  strategyPhysics,
  computeDesign,
  intakeLedger,
  topologyPlan,
  dealBranding,
  storageConfig,
  onUpdateStorageConfig,
  onHandoffToStorageSpecialist,
}) => {
  const [showParams, setShowParams] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const res = useMemo(
    () =>
      evaluateStorageDeepEngineering({
        strategyPhysics,
        computeDesign,
        intakeLedger,
        topologyPlan,
        config: storageConfig,
      }),
    [strategyPhysics, computeDesign, intakeLedger, topologyPlan, storageConfig]
  );

  const handleExportCad = async (fmt: 'png' | 'svg') => {
    const svg = svgRef.current;
    if (!svg) return;
    setExporting(true);
    try {
      const meta: CadBlueprintMetadata = {
        drawingNumber: 'DWG-09',
        drawingTitle: 'Parallel Filesystem, GPUDirect RDMA & Multi-Tier AI Storage Architecture',
        drawingSubtitle: `${res.profile.label} · ${res.protectionLabel}`,
        wbsCode: 'WBS-2.2',
        clientName: dealBranding?.clientDisplayName || 'AI Factory Deal',
        siteLabel: intakeLedger?.locationCity || 'Site TBD',
        modeLabel: `${res.hotTierUsablePb} PB Hot NVMe + ${res.warmLakeUsablePb} PB Object Lake`,
        scaleLabel: 'Logical Storage Schematic (NTS)',
        statusStamp: 'PROVISIONAL',
        keyMetricsLine1: `Throughput: ${res.deliveredHotReadGbPerSec.toLocaleString()} GB/s Read · ${res.deliveredHotWriteGbPerSec.toLocaleString()} GB/s Write · Ckpt ${res.actualCheckpointWriteSec}s (${res.checkpointOverheadPct}%)`,
        keyMetricsLine2: `Footprint: ${res.totalStorageRackCount} Racks (${res.totalStorageNodeCount} Nodes · ${res.totalStorageItKw} kW IT) · ${res.totalStorageRdmaPorts}× ${res.rdmaPortSpeedGbps}G RDMA`,
        legendItems: [
          { label: 'Tier G1/G2: GPU HBM + Local NVMe Scratch', color: '#EA580C', shape: 'box' },
          { label: `Tier G3/G4: ${res.profile.shortLabel} Hot NVMe`, color: '#0284C7', shape: 'box' },
          { label: 'Tier G5: Warm S3 Object / Dataset Lake', color: '#7C3AED', shape: 'box' },
          { label: `Plane 2 GPUDirect RDMA (${res.rdmaPortSpeedGbps}G Fabric)`, color: '#0F766E', shape: 'line' },
        ],
        branding: dealBranding,
        filenameSlug: `${dealBranding?.clientDisplayName || 'anchor'}_deep_storage_architecture`,
      };
      if (fmt === 'svg') {
        downloadCadBlueprintVectorSvg({ sourceSvg: svg, meta });
      } else {
        await downloadCadBlueprintPng4K({ sourceSvg: svg, meta });
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {/* PROACTIVE STORAGE INCONSISTENCY ALERTS */}
      {res.inconsistencies.length > 0 && (
        <div
          className="visual-panel-card"
          style={{
            gap: 6,
            padding: '8px 12px',
            borderColor: res.inconsistencies.some((x) => x.severity === 'critical') ? '#DC2626' : '#F59E0B',
            background: '#FFFBEB',
          }}
        >
          <strong style={{ fontSize: 12, color: '#92400E' }}>
            ⚠ Storage &amp; Checkpoint Advisory ({res.inconsistencies.length})
          </strong>
          {res.inconsistencies.map((inc) => (
            <div
              key={inc.id}
              style={{
                padding: '6px 9px',
                borderRadius: 7,
                background: '#FFFFFF',
                border: `1px solid ${inc.severity === 'critical' ? '#FCA5A5' : '#FDE68A'}`,
                fontSize: 11,
                display: 'grid',
                gap: 2,
              }}
            >
              <strong>{inc.severity === 'critical' ? '🔴 ' : '🟡 '}{inc.title}</strong>
              <div style={{ opacity: 0.85 }}>{inc.detail}</div>
              <div style={{ color: '#0369A1', fontWeight: 600 }}>Decision Ask: {inc.questionForUser}</div>
            </div>
          ))}
        </div>
      )}

      {/* MAIN DEEP STORAGE STUDIO PANEL */}
      <div className="visual-panel-card" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 13.8 }}>
              💾 Deep Storage &amp; Parallel Filesystem Studio (WBS-2.2 · DWG-09)
            </strong>
            <div style={{ fontSize: 11.2, opacity: 0.8 }}>
              {res.profile.label} · {res.perPodStripingSummary}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={'shell-btn ' + (showParams ? 'primary' : '')}
              style={{ padding: '4px 9px', fontSize: 10.5 }}
              onClick={() => setShowParams((p) => !p)}
            >
              {showParams ? '▴ Hide Config' : '▾ Edit Storage Config'}
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 10.4 }}
              disabled={exporting}
              onClick={() => void handleExportCad('png')}
            >
              {exporting ? '⏳ 4K…' : '⬇ 4K PNG'}
            </button>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 8px', fontSize: 10.4 }}
              onClick={() => void handleExportCad('svg')}
            >
              ⬇ SVG
            </button>
            {onHandoffToStorageSpecialist && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '4px 9px', fontSize: 10.5 }}
                onClick={onHandoffToStorageSpecialist}
              >
                🎙 Meera
              </button>
            )}
          </div>
        </div>

        {/* 4 HEADLINE STORAGE KPIs */}
        <div className="studio-kpi-strip">
          <div className="studio-kpi-box">
            <span className="mono-tag">HOT NVMe BURST (G3/G4)</span>
            <strong>{res.deliveredHotReadGbPerSec.toLocaleString()} / {res.deliveredHotWriteGbPerSec.toLocaleString()} GB/s</strong>
            <span className="mono-tag" style={{ fontSize: 9.5 }}>
              R/W · {res.bandwidthPerGpuGbPerSec} GB/s/GPU · Ckpt {res.actualCheckpointWriteSec}s ({res.checkpointOverheadPct}%)
            </span>
          </div>
          <div className="studio-kpi-box">
            <span className="mono-tag">USABLE VS. RAW CAPACITY</span>
            <strong>{res.totalUsablePb} PB Usable</strong>
            <span className="mono-tag" style={{ fontSize: 9.5 }}>
              {res.hotTierUsablePb} PB Hot ({res.hotTierRawPb} raw) + {res.warmLakeUsablePb} PB Lake ({res.totalRawPb} PB total raw)
            </span>
          </div>
          <div className="studio-kpi-box">
            <span className="mono-tag">STORAGE RACKS &amp; POWER</span>
            <strong>{res.totalStorageRackCount} Racks · {res.totalStorageItKw} kW</strong>
            <span className="mono-tag" style={{ fontSize: 9.5 }}>
              {res.hotNvmeNodeCount} Hot NVMe + {res.warmObjectNodeCount} Object Nodes (AC Air-Cooled)
            </span>
          </div>
          <div className="studio-kpi-box">
            <span className="mono-tag">RDMA PORTS &amp; LICENSING</span>
            <strong>{res.totalStorageRdmaPorts}× {res.rdmaPortSpeedGbps}G</strong>
            <span className="mono-tag" style={{ fontSize: 9.5 }}>
              {res.licenseTermYears}-Yr Term · {storageConfig.gpudirectRdmaEnabled && res.profile.supportsGpudirect ? 'GPUDirect GDS ON' : 'POSIX/TCP Bounce'}
            </span>
          </div>
        </div>

        {/* COLLAPSIBLE STORAGE DESIGN KNOBS */}
        {showParams && (
          <div className="intake-editor-panel">
            <div className="intake-form-grid">
              <label className="intake-field">
                <span>Parallel Filesystem / Architecture</span>
                <select
                  className="shell-input"
                  value={storageConfig.filesystemId}
                  onChange={(e) => onUpdateStorageConfig({ filesystemId: e.target.value as ParallelFilesystemId })}
                >
                  {(Object.keys(PARALLEL_FILESYSTEM_CATALOG) as ParallelFilesystemId[]).map((id) => (
                    <option key={id} value={id}>
                      {PARALLEL_FILESYSTEM_CATALOG[id].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="intake-field">
                <span>RAID / Erasure Coding Overhead</span>
                <select
                  className="shell-input"
                  value={storageConfig.protectionScheme}
                  onChange={(e) => onUpdateStorageConfig({ protectionScheme: e.target.value as StorageProtectionSchemeId })}
                >
                  <option value="ec_8_2">EC 8+2 (80% Usable · Standard)</option>
                  <option value="ec_16_2">EC 16+2 (88.9% Usable · Large Scale)</option>
                  <option value="raid6_8_2">Hardware RAID-6 8+2 (80% Usable)</option>
                  <option value="mirror_2x">2× Mirror (50% Usable · Ultra-Low Latency)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Target Checkpoint Write Window</span>
                <select
                  className="shell-input"
                  value={String(storageConfig.targetCheckpointWriteSec)}
                  onChange={(e) => onUpdateStorageConfig({ targetCheckpointWriteSec: Number(e.target.value) as 60 | 120 | 180 })}
                >
                  <option value="60">60 sec (Aggressive Burst · Min GPU Idle)</option>
                  <option value="120">120 sec (Balanced AI Factory Target)</option>
                  <option value="180">180 sec (Cost-Optimized Write Tier)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Checkpoint Interval</span>
                <select
                  className="shell-input"
                  value={String(storageConfig.checkpointIntervalMin)}
                  onChange={(e) => onUpdateStorageConfig({ checkpointIntervalMin: Number(e.target.value) as 15 | 30 | 60 })}
                >
                  <option value="15">Every 15 min (High-MTBF Protection)</option>
                  <option value="30">Every 30 min (Standard LLM Training)</option>
                  <option value="60">Every 60 min (Inference / Fine-Tuning)</option>
                </select>
              </label>

              <label className="intake-field">
                <span>Hot NVMe Usable PB (0 = Auto)</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={0.5}
                  className="shell-input"
                  value={storageConfig.hotTierUsablePbOverride}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) onUpdateStorageConfig({ hotTierUsablePbOverride: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>Software License Term</span>
                <select
                  className="shell-input"
                  value={String(storageConfig.softwareLicenseTermYears)}
                  onChange={(e) => onUpdateStorageConfig({ softwareLicenseTermYears: Number(e.target.value) as 1 | 3 | 5 })}
                >
                  <option value="1">1-Year Subscription</option>
                  <option value="3">3-Year Subscription (Standard)</option>
                  <option value="5">5-Year Enterprise Term</option>
                </select>
              </label>
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11.4 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={storageConfig.gpudirectRdmaEnabled}
                  onChange={(e) => onUpdateStorageConfig({ gpudirectRdmaEnabled: e.target.checked })}
                />
                <strong>Enable GPUDirect Storage (GDS) RDMA Bypass</strong>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={storageConfig.perPodStripingAligned}
                  onChange={(e) => onUpdateStorageConfig({ perPodStripingAligned: e.target.checked })}
                />
                <strong>Align Symmetric Per-Pod / Per-Cell RDMA Striping ({res.podOrCellCount} Units)</strong>
              </label>
            </div>
          </div>
        )}

        {/* INTERACTIVE PARALLEL FILESYSTEM & PER-POD GPUDIRECT RDMA DIAGRAM SVG (DWG-09) */}
        <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--anvaya-border)', background: '#FAF8F3', padding: 8 }}>
          <svg ref={svgRef} width="100%" viewBox="0 0 980 285" style={{ display: 'block', minWidth: 740, background: '#FFFFFF', borderRadius: 8 }}>
            {/* Data Path Arrows */}
            <line x1={235} y1={110} x2={325} y2={110} stroke="#0F766E" strokeWidth={4} />
            <line x1={595} y1={110} x2={685} y2={110} stroke="#7C3AED" strokeWidth={3.5} strokeDasharray="6 3" />

            {/* Tier G1/G2 Compute Pods */}
            <rect x={25} y={32} width={210} height={156} rx={8} fill="#FFF7ED" stroke="#EA580C" strokeWidth={2.2} />
            <text x={130} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#9A3412" fontFamily="monospace">COMPUTE PODS (G1/G2)</text>
            <text x={130} y={76} textAnchor="middle" fontSize={12} fontWeight={800} fill="#0F172A" fontFamily="monospace">{res.totalGpus.toLocaleString()} GPUs</text>
            <text x={130} y={96} textAnchor="middle" fontSize={9.6} fill="#334155" fontFamily="monospace">{res.podOrCellCount} Pod / Cell Unit(s)</text>
            <text x={130} y={116} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">Ckpt Size: {res.estimatedCheckpointSizeTb} TB</text>
            <text x={130} y={136} textAnchor="middle" fontSize={9.2} fontWeight={700} fill="#0F766E" fontFamily="monospace">Req Burst: {res.requiredCheckpointWriteGbPerSec} GB/s</text>
            <text x={130} y={156} textAnchor="middle" fontSize={8.8} fill="#475569" fontFamily="monospace">G1 HBM + G2 Local NVMe</text>

            {/* Plane 2 RDMA Label */}
            <rect x={242} y={76} width={76} height={24} rx={4} fill="#CCFBF1" stroke="#0F766E" strokeWidth={1.2} />
            <text x={280} y={91} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#115E59" fontFamily="monospace">{res.rdmaPortSpeedGbps}G RDMA</text>

            {/* Tier G3/G4 Parallel Hot NVMe Tier */}
            <rect x={325} y={32} width={270} height={156} rx={8} fill="#E0F2FE" stroke="#0284C7" strokeWidth={2.4} />
            <text x={460} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#0369A1" fontFamily="monospace">HOT NVMe PARALLEL FS (G3/G4)</text>
            <text x={460} y={76} textAnchor="middle" fontSize={12} fontWeight={800} fill="#0F172A" fontFamily="monospace">{res.profile.shortLabel} · {res.hotTierUsablePb} PB</text>
            <text x={460} y={96} textAnchor="middle" fontSize={9.6} fill="#334155" fontFamily="monospace">{res.hotNvmeNodeCount} NVMe Nodes ({res.hotStorageRackCount} Racks)</text>
            <text x={460} y={116} textAnchor="middle" fontSize={9.8} fontWeight={800} fill="#15803D" fontFamily="monospace">{res.deliveredHotReadGbPerSec.toLocaleString()} GB/s R · {res.deliveredHotWriteGbPerSec.toLocaleString()} GB/s W</text>
            <text x={460} y={136} textAnchor="middle" fontSize={9.2} fill="#334155" fontFamily="monospace">Raw: {res.hotTierRawPb} PB ({res.protectionEfficiencyPct}% Eff)</text>
            <text x={460} y={156} textAnchor="middle" fontSize={8.8} fontWeight={700} fill="#0369A1" fontFamily="monospace">Ckpt Time: {res.actualCheckpointWriteSec}s · Overhead {res.checkpointOverheadPct}%</text>

            {/* Tier G5 Warm Object / Dataset Lake */}
            <rect x={685} y={32} width={270} height={156} rx={8} fill="#F3E8FF" stroke="#7C3AED" strokeWidth={2.2} />
            <text x={820} y={54} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#5B21B6" fontFamily="monospace">WARM S3 DATASET LAKE (G5)</text>
            <text x={820} y={76} textAnchor="middle" fontSize={12} fontWeight={800} fill="#0F172A" fontFamily="monospace">{res.warmLakeUsablePb} PB Usable</text>
            <text x={820} y={96} textAnchor="middle" fontSize={9.6} fill="#334155" fontFamily="monospace">{res.warmObjectNodeCount} Object Nodes ({res.warmStorageRackCount} Racks)</text>
            <text x={820} y={116} textAnchor="middle" fontSize={9.4} fill="#334155" fontFamily="monospace">Raw Capacity: {res.warmLakeRawPb} PB (EC 84%)</text>
            <text x={820} y={136} textAnchor="middle" fontSize={9.2} fill="#5B21B6" fontWeight={700} fontFamily="monospace">Immutable S3 Checkpoints + Corpus</text>
            <text x={820} y={156} textAnchor="middle" fontSize={8.8} fill="#475569" fontFamily="monospace">Auto-Tiering Policy Engine</text>

            {/* Bottom Summary Bar */}
            <rect x={25} y={208} width={930} height={58} rx={7} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.6} />
            <text x={42} y={230} fontSize={10} fontWeight={800} fill="#0F172A" fontFamily="monospace">
              STORAGE PHYSICAL &amp; LICENSING BOM: {res.totalStorageRackCount} AC RACKS · {res.totalStorageItKw} kW IT · {res.totalStorageRdmaPorts}× {res.rdmaPortSpeedGbps}G RDMA PORTS
            </text>
            <text x={42} y={250} fontSize={9.4} fill="#334155" fontFamily="monospace">
              {res.licenseSummary} · {res.profile.architectureNote}
            </text>
          </svg>
        </div>

        {/* DETAILED HARDWARE & SOFTWARE LICENSING SCHEDULE */}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '25%' }}>Storage BOM Subsystem</th>
                <th>Locked Engineering Specification (Feeds Wave D Commercials)</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><strong>Parallel Filesystem</strong></td><td>{res.profile.label} — {res.profile.architectureNote}</td></tr>
              <tr><td><strong>Data Protection &amp; Raw</strong></td><td>{res.protectionLabel} · Total {res.totalUsablePb} PB Usable / {res.totalRawPb} PB Raw</td></tr>
              <tr><td><strong>Hot NVMe Servers (G3/G4)</strong></td><td>{res.hotNvmeNodeCount}× NVMe Storage Nodes ({res.hotStorageRackCount}× 42U AC Racks) · {res.deliveredHotReadGbPerSec.toLocaleString()} GB/s Read / {res.deliveredHotWriteGbPerSec.toLocaleString()} GB/s Write</td></tr>
              <tr><td><strong>Warm Object Lake (G5)</strong></td><td>{res.warmObjectNodeCount}× High-Density S3 Object Nodes ({res.warmStorageRackCount}× 42U AC Racks) · {res.warmLakeUsablePb} PB Usable ({res.warmLakeRawPb} PB Raw)</td></tr>
              <tr><td><strong>Network RDMA Interconnect</strong></td><td>{res.totalStorageRdmaPorts}× {res.rdmaPortSpeedGbps}G RDMA Ports on Plane 2 · {res.perPodStripingSummary}</td></tr>
              <tr><td><strong>Software Licensing BOM</strong></td><td>{res.licenseSummary}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

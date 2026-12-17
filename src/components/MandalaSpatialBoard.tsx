import React, { useEffect, useRef, useState } from 'react';
import type { AnchorProject } from '../types/anchorProject';
import {
  exportSanitizedCustomerAnnotations,
  type CanvasSketchStroke,
  type CanvasStickyCard,
  type FeedbackAuthorLayer,
  type SpatialBoardAnnotations,
} from '../platform/canvas/multiCanvasEngine';

export interface MandalaSpatialBoardProps {
  deal: AnchorProject;
  canvasId: string;
  canvasLabel: string;
  annotations: SpatialBoardAnnotations;
  onChangeAnnotations: (next: SpatialBoardAnnotations) => void;
}

export const MandalaSpatialBoard: React.FC<MandalaSpatialBoardProps> = ({
  deal,
  canvasId,
  canvasLabel,
  annotations,
  onChangeAnnotations,
}) => {
  const [authorLayer, setAuthorLayer] = useState<FeedbackAuthorLayer>('customer_feedback');
  const [sketchActive, setSketchActive] = useState<boolean>(false);
  const [penColor, setPenColor] = useState<string>('#D8522B');
  const [newStickyText, setNewStickyText] = useState<string>('');
  const [draggingStickyId, setDraggingStickyId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const activeStrokeRef = useRef<Array<[number, number]> | null>(null);

  const gpus = deal.sizing.computeSummary?.totalGpus ?? 0;
  const formFactor =
    deal.sizing.computeSummary?.formFactorUsed === 'dlc_rack' ? '72-GPU DLC Rack' : '8-GPU Air Node';
  const netLabel = deal.sizing.networkSummary?.topology.replace(/_/g, ' ').toUpperCase() ?? 'ROCEV2';
  const env = deal.sizing.facilityEnvelope;
  const mdc = deal.sizing.mdcSummary;

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    for (let i = 0; i < annotations.strokes.length; i++) {
      const s = annotations.strokes[i];
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.authorLayer === 'internal_review') {
        ctx.setLineDash([5, 4]);
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0][0], s.points[0][1]);
      for (let p = 1; p < s.points.length; p++) {
        ctx.lineTo(s.points[p][0], s.points[p][1]);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [annotations.strokes]);

  function getRelativeCoords(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / Math.max(1, rect.width);
    const scaleY = e.currentTarget.height / Math.max(1, rect.height);
    return [
      Math.round((e.clientX - rect.left) * scaleX),
      Math.round((e.clientY - rect.top) * scaleY),
    ];
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (!sketchActive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activeStrokeRef.current = [getRelativeCoords(e)];
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (!sketchActive || !activeStrokeRef.current) return;
    const pt = getRelativeCoords(e);
    activeStrokeRef.current.push(pt);
    const cvs = canvasRef.current;
    const ctx = cvs?.getContext('2d');
    const pts = activeStrokeRef.current;
    if (ctx && pts.length >= 2) {
      ctx.strokeStyle = penColor;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[pts.length - 2][0], pts[pts.length - 2][1]);
      ctx.lineTo(pt[0], pt[1]);
      ctx.stroke();
    }
  }

  function handlePointerUp(): void {
    if (!sketchActive || !activeStrokeRef.current) return;
    const pts = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (pts.length < 2) return;
    const stroke: CanvasSketchStroke = {
      id: `sk-${Date.now()}`,
      canvasId,
      authorLayer,
      color: penColor,
      width: 2.6,
      points: pts,
    };
    onChangeAnnotations({
      ...annotations,
      strokes: annotations.strokes.concat([stroke]),
    });
  }

  function handleAddSticky(): void {
    const clean = newStickyText.trim();
    if (!clean) return;
    const offset = (annotations.stickies.length % 4) * 28;
    const sticky: CanvasStickyCard = {
      id: `st-${Date.now()}`,
      canvasId,
      pillarTag: authorLayer === 'customer_feedback' ? 'CLIENT NOTE' : 'INTERNAL NOTE',
      text: clean,
      x: 24 + offset,
      y: 22 + offset,
      accent: authorLayer === 'customer_feedback' ? '#D8522B' : '#4A6B5D',
      authorLayer,
      collapsed: false,
      createdAt: new Date().toISOString(),
    };
    onChangeAnnotations({
      ...annotations,
      stickies: annotations.stickies.concat([sticky]),
    });
    setNewStickyText('');
  }

  function toggleStickyCollapsed(stickyId: string): void {
    onChangeAnnotations({
      ...annotations,
      stickies: annotations.stickies.map((s) =>
        s.id === stickyId ? { ...s, collapsed: !s.collapsed } : s
      ),
    });
  }

  function handleExportSanitizedPacket(): void {
    const packet = exportSanitizedCustomerAnnotations({
      dealId: deal.meta.dealId,
      canvasId,
      canvasLabel,
      annotations,
    });
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deal.meta.dealId}-${canvasId}-customer-feedback.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div
        className="card-calm"
        style={{
          marginBottom: 0,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={'shell-btn ' + (sketchActive ? 'accent' : '')}
            onClick={() => setSketchActive((s) => !s)}
          >
            {sketchActive ? 'Sketch Pen: ON' : 'Sketch Markup'}
          </button>

          <select
            className="shell-input"
            style={{ width: 'auto', padding: '6px 10px' }}
            value={authorLayer}
            onChange={(e) => setAuthorLayer(e.target.value as FeedbackAuthorLayer)}
          >
            <option value="customer_feedback">Layer: Customer Review (Exportable)</option>
            <option value="internal_review">Layer: Internal Deal-Desk (Private)</option>
          </select>

          {sketchActive &&
            ['#D8522B', '#002870', '#2E6B40', '#C29B38'].map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Select pen ${c}`}
                onClick={() => setPenColor(c)}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  background: c,
                  border: penColor === c ? '2px solid var(--anvaya-ink)' : '1px solid transparent',
                  cursor: 'pointer',
                }}
              />
            ))}
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="shell-btn"
            onClick={() =>
              onChangeAnnotations({
                ...annotations,
                zoomPct: Math.max(80, annotations.zoomPct - 10),
              })
            }
          >
            -
          </button>
          <span className="mono-tag">{annotations.zoomPct}%</span>
          <button
            type="button"
            className="shell-btn"
            onClick={() =>
              onChangeAnnotations({
                ...annotations,
                zoomPct: Math.min(125, annotations.zoomPct + 10),
              })
            }
          >
            +
          </button>
          {annotations.strokes.length > 0 && (
            <button
              type="button"
              className="shell-btn"
              onClick={() =>
                onChangeAnnotations({
                  ...annotations,
                  strokes: annotations.strokes.slice(0, -1),
                })
              }
            >
              Undo Stroke
            </button>
          )}
          <button type="button" className="shell-btn" onClick={handleExportSanitizedPacket}>
            Export Customer Notes (.json)
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="shell-input"
          placeholder={`Pin collapsible sticky note on "${canvasLabel}"...`}
          value={newStickyText}
          onChange={(e) => setNewStickyText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAddSticky()}
        />
        <button type="button" className="shell-btn primary" onClick={handleAddSticky}>
          + Pin Note
        </button>
      </div>

      <div
        ref={boardRef}
        onPointerMove={(e) => {
          if (!draggingStickyId || !boardRef.current) return;
          const rect = boardRef.current.getBoundingClientRect();
          const nx = Math.max(8, Math.min(rect.width - 190, e.clientX - rect.left - 80));
          const ny = Math.max(8, Math.min(rect.height - 60, e.clientY - rect.top - 16));
          onChangeAnnotations({
            ...annotations,
            stickies: annotations.stickies.map((s) =>
              s.id === draggingStickyId ? { ...s, x: Math.round(nx), y: Math.round(ny) } : s
            ),
          });
        }}
        onPointerUp={() => setDraggingStickyId(null)}
        style={{
          position: 'relative',
          border: '1px solid var(--anvaya-border)',
          borderRadius: 12,
          background: 'var(--anvaya-surface-muted)',
          overflow: 'hidden',
          padding: 12,
        }}
      >
        <div
          style={{
            transform: `scale(${annotations.zoomPct / 100})`,
            transformOrigin: 'top left',
            width: `${10000 / annotations.zoomPct}%`,
          }}
        >
          <svg
            viewBox="0 0 760 250"
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              borderRadius: 10,
              background: 'var(--anvaya-surface)',
              border: '1px solid var(--anvaya-border)',
            }}
          >
            <rect x="20" y="24" width="165" height="92" rx="8" fill="var(--anvaya-surface-muted)" stroke="var(--anvaya-accent)" strokeWidth="2" />
            <text x="102" y="50" textAnchor="middle" fontSize="13" fontWeight="bold" fill="var(--anvaya-ink)">
              COMPUTE CLUSTER
            </text>
            <text x="102" y="71" textAnchor="middle" fontSize="12" fill="var(--anvaya-accent)">
              {gpus} GPUs ({deal.sizing.computeSummary?.totalNodesOrRacks ?? 0}x {formFactor})
            </text>
            <text x="102" y="90" textAnchor="middle" fontSize="10.5" fill="var(--anvaya-ink-muted)">
              {Math.round((deal.sizing.computeSummary?.totalVramGb ?? 0) / 1024)} TB HBM · {deal.sizing.computeSummary?.totalNics ?? 0}x 400G NICs
            </text>
            <text x="102" y="106" textAnchor="middle" fontSize="10" fill="var(--anvaya-ink-muted)">
              DLC {env.dlcHeatKw} kW | Air {env.contributions?.compute.airHeatKw ?? 0} kW
            </text>

            <line x1="185" y1="70" x2="235" y2="70" stroke="var(--anvaya-accent)" strokeWidth="2.4" />

            <rect x="235" y="24" width="175" height="92" rx="8" fill="var(--anvaya-surface-muted)" stroke="var(--anvaya-ink-muted)" strokeWidth="1.6" />
            <text x="322" y="50" textAnchor="middle" fontSize="13" fontWeight="bold" fill="var(--anvaya-ink)">
              AI FABRIC ({deal.sizing.networkSummary?.protocol.toUpperCase()})
            </text>
            <text x="322" y="70" textAnchor="middle" fontSize="11.5" fill="var(--anvaya-ink)">
              {netLabel}
            </text>
            <text x="322" y="89" textAnchor="middle" fontSize="10.5" fill="var(--anvaya-ink-muted)">
              {deal.sizing.networkSummary?.leafSwitches ?? 0} Leaf / {deal.sizing.networkSummary?.spineSwitches ?? 0} Spine · {deal.sizing.networkSummary?.oversubscriptionRatio}
            </text>
            <text x="322" y="106" textAnchor="middle" fontSize="10" fill="var(--anvaya-ink-muted)">
              {deal.sizing.networkSummary?.opticsCount ?? 0} Optics · {deal.sizing.networkSummary?.switchAndOpticsAirKw ?? 0} kW Air
            </text>

            <line x1="410" y1="70" x2="460" y2="70" stroke="var(--anvaya-ink-muted)" strokeWidth="2.2" />

            <rect x="460" y="24" width="278" height="92" rx="8" fill="var(--anvaya-surface-muted)" stroke="var(--anvaya-ink-muted)" strokeWidth="1.6" />
            <text x="599" y="50" textAnchor="middle" fontSize="13" fontWeight="bold" fill="var(--anvaya-ink)">
              RDMA CONTEXT &amp; DATA STORAGE
            </text>
            <text x="599" y="71" textAnchor="middle" fontSize="11.5" fill="var(--anvaya-ink)">
              G3.5 KV-Cache: {deal.sizing.storageSummary?.kvCacheUsableTb ?? 0} TB | G4 GDS: {deal.sizing.storageSummary?.parallelUsableTb ?? 0} TB
            </text>
            <text x="599" y="90" textAnchor="middle" fontSize="10.5" fill="var(--anvaya-ink-muted)">
              {deal.sizing.storageSummary?.storageFabricPorts ?? 0}x 400G RDMA Ports · {deal.sizing.storageSummary?.storageRacks ?? 0} Rack(s)
            </text>
            <text x="599" y="106" textAnchor="middle" fontSize="10" fill="var(--anvaya-ink-muted)">
              Read Bandwidth: {(deal.sizing.storageSummary?.kvCacheThroughputGbps ?? 0) + (deal.sizing.storageSummary?.parallelThroughputGbps ?? 0)} Gbps
            </text>

            <line x1="380" y1="116" x2="380" y2="144" stroke="var(--anvaya-accent)" strokeWidth="2.4" />

            <rect x="20" y="144" width="718" height="86" rx="8" fill="var(--anvaya-surface)" stroke="var(--anvaya-accent)" strokeWidth="1.8" />
            <text x="379" y="168" textAnchor="middle" fontSize="13" fontWeight="bold" fill="var(--anvaya-ink)">
              CONVERGENT MDC &amp; THERMAL ENVELOPE — {mdc?.cityMatched.toUpperCase() ?? deal.brief.siteCity.toUpperCase()} ({mdc?.seismicZone ?? 'IS 1893'})
            </text>
            <text x="379" y="190" textAnchor="middle" fontSize="11.5" fill="var(--anvaya-ink)">
              IT Load: {env.totalItLoadKw} kW (DLC {env.dlcHeatKw} kW + Air {env.airHeatKw} kW) · Total Facility: {mdc?.totalFacilityPowerKw ?? 0} kW @ PUE {mdc?.estimatedPue ?? 1.3} · {env.totalRacks} Racks ({env.maxSingleRackWeightKg} kg max)
            </text>
            <text x="379" y="211" textAnchor="middle" fontSize="10.5" fill="var(--anvaya-ink-muted)">
              Air: {mdc?.airCoolingMethod.toUpperCase()} | DLC Rejection: {mdc?.dlcHeatRejectionMethod.replace(/_/g, ' ').toUpperCase()} | Runtime: {deal.sizing.optimizationProfile.servingEngine?.toUpperCase()} ({deal.sizing.optimizationProfile.quantization.toUpperCase()}, {deal.sizing.optimizationProfile.expectedThroughputMultiplier}x uplift)
            </text>
          </svg>
        </div>

        <canvas
          ref={canvasRef}
          width={760}
          height={250}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            position: 'absolute',
            inset: 12,
            width: 'calc(100% - 24px)',
            height: 'calc(100% - 24px)',
            pointerEvents: sketchActive ? 'auto' : 'none',
            touchAction: sketchActive ? 'none' : 'auto',
            cursor: sketchActive ? 'crosshair' : 'default',
          }}
        />

        {annotations.stickies.map((sticky) => (
          <div
            key={sticky.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              setDraggingStickyId(sticky.id);
            }}
            style={{
              position: 'absolute',
              left: sticky.x,
              top: sticky.y,
              width: sticky.collapsed ? 148 : 192,
              padding: '7px 10px',
              borderRadius: 8,
              background: 'var(--anvaya-surface)',
              border: `1.5px solid ${sticky.accent}`,
              borderTop: `5px solid ${sticky.accent}`,
              boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
              cursor: 'grab',
              userSelect: 'none',
              zIndex: 5,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
              <span className="mono-tag" style={{ fontSize: 9.5, color: sticky.accent, fontWeight: 700 }}>
                {sticky.pillarTag}
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  title={sticky.collapsed ? 'Unfold note' : 'Fold note'}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleStickyCollapsed(sticky.id);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--anvaya-ink-muted)',
                    cursor: 'pointer',
                    fontSize: 11,
                  }}
                >
                  {sticky.collapsed ? '▾' : '▴'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeAnnotations({
                      ...annotations,
                      stickies: annotations.stickies.filter((s) => s.id !== sticky.id),
                    });
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--anvaya-ink-muted)',
                    cursor: 'pointer',
                    fontSize: 11,
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
            {!sticky.collapsed && (
              <div style={{ fontSize: 12, lineHeight: 1.4, marginTop: 4, color: 'var(--anvaya-ink)' }}>
                {sticky.text}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

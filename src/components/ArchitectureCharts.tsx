import React from 'react';
import type { TopologyComparisonRow } from '../engines/networkEngine';
import { formatMoneyInCurrency } from '../infra/formatters';
import type { CanvasBranch } from '../platform/harness/graphRunner';
import type {
  AnchorProject,
  DisplayCurrencyCode,
  PillarId,
} from '../types/anchorProject';

export const PowerThermalWaterfallChart: React.FC<{ deal: AnchorProject }> = ({ deal }) => {
  const env = deal.sizing.facilityEnvelope;
  const mdc = deal.sizing.mdcSummary;
  const dlcKw = env.dlcHeatKw;
  const compAirKw = env.contributions?.compute.airHeatKw ?? 0;
  const netStorageAirKw = Number(
    ((env.contributions?.network.airHeatKw ?? 0) + (env.contributions?.storage.airHeatKw ?? 0)).toFixed(1)
  );
  const totalItKw = Math.max(1, env.totalItLoadKw);
  const totalFacilityKw = Math.max(totalItKw, mdc?.totalFacilityPowerKw ?? totalItKw * 1.25);
  const coolingElectricalOverheadKw = Number(Math.max(0, totalFacilityKw - totalItKw).toFixed(1));

  const segments = [
    { label: 'DLC Liquid Loop', kw: dlcKw, color: '#0077B6' },
    { label: 'Compute Air', kw: compAirKw, color: '#D8522B' },
    { label: 'Fabric & Storage Air', kw: netStorageAirKw, color: '#4A6B5D' },
    { label: 'Cooling & MEP Loss', kw: coolingElectricalOverheadKw, color: '#C29B38' },
  ];

  let cursorPct = 0;

  return (
    <div className="card-calm" style={{ marginBottom: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <strong>Facility Power &amp; Thermal Rejection Waterfall</strong>
        <span className="mono-tag">
          IT {env.totalItLoadKw} kW → Grid {totalFacilityKw} kW (Design PUE {mdc?.estimatedPue ?? 1.25})
        </span>
      </div>

      <svg
        viewBox="0 0 640 88"
        style={{
          width: '100%',
          height: 'auto',
          marginTop: 8,
          background: 'var(--anvaya-surface)',
          borderRadius: 8,
          border: '1px solid var(--anvaya-border)',
        }}
      >
        {segments.map((seg) => {
          const pct = totalFacilityKw > 0 ? (seg.kw / totalFacilityKw) * 100 : 0;
          const x = 16 + (cursorPct / 100) * 608;
          const w = Math.max(pct > 0 ? 3 : 0, (pct / 100) * 608);
          cursorPct += pct;
          return (
            <g key={seg.label}>
              <rect x={x} y={18} width={w} height={28} fill={seg.color} rx={3} />
              {w >= 58 && (
                <text
                  x={x + w / 2}
                  y={36}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="bold"
                  fill="#FFFFFF"
                >
                  {seg.kw} kW
                </text>
              )}
            </g>
          );
        })}

        {segments.map((seg, idx) => {
          const lx = 18 + idx * 155;
          return (
            <g key={`leg-${seg.label}`}>
              <rect x={lx} y={60} width={10} height={10} rx={2} fill={seg.color} />
              <text x={lx + 15} y={69} fontSize="10" fill="var(--anvaya-ink)">
                {seg.label} ({seg.kw}kW)
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const ThroughputLatencyComparisonChart: React.FC<{ deal: AnchorProject }> = ({ deal }) => {
  const opt = deal.sizing.optimizationProfile;
  const uc = deal.brief.useCase;

  const maxTok = Math.max(1, opt.baselineTokensPerSec, opt.optimizedTokensPerSec);
  const maxTtft = Math.max(1, opt.baselineTtftMs, opt.optimizedTtftMs, uc.targetTtftMs);
  const maxTpot = Math.max(1, opt.baselineTpotMs, opt.optimizedTpotMs, uc.targetTpotMs);

  const baseTokW = Math.round((opt.baselineTokensPerSec / maxTok) * 320);
  const optTokW = Math.round((opt.optimizedTokensPerSec / maxTok) * 320);

  const baseTtftW = Math.round((opt.baselineTtftMs / maxTtft) * 320);
  const optTtftW = Math.round((opt.optimizedTtftMs / maxTtft) * 320);
  const slaTtftX = 165 + Math.round((uc.targetTtftMs / maxTtft) * 320);

  const baseTpotW = Math.round((opt.baselineTpotMs / maxTpot) * 320);
  const optTpotW = Math.round((opt.optimizedTpotMs / maxTpot) * 320);
  const slaTpotX = 165 + Math.round((uc.targetTpotMs / maxTpot) * 320);

  return (
    <div className="card-calm" style={{ marginBottom: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <strong>Runtime Throughput &amp; SLA Latency Uplift ({opt.expectedThroughputMultiplier}x)</strong>
        <span className="mono-tag">
          FP16 Unoptimized vs. {(opt.servingEngine || 'vllm').toUpperCase()} ({opt.quantization.toUpperCase()})
        </span>
      </div>

      <svg
        viewBox="0 0 640 164"
        style={{
          width: '100%',
          height: 'auto',
          marginTop: 8,
          background: 'var(--anvaya-surface)',
          borderRadius: 8,
          border: '1px solid var(--anvaya-border)',
        }}
      >
        {/* Row 1: Aggregate Throughput */}
        <text x="14" y="28" fontSize="11" fontWeight="bold" fill="var(--anvaya-ink)">
          Throughput (tok/s)
        </text>
        <rect x="165" y="14" width={Math.max(6, baseTokW)} height="11" rx="3" fill="var(--anvaya-border)" />
        <text x={172 + baseTokW} y="23" fontSize="10" fill="var(--anvaya-ink-muted)">
          Base {opt.baselineTokensPerSec.toLocaleString()}
        </text>
        <rect x="165" y="28" width={Math.max(6, optTokW)} height="12" rx="3" fill="var(--status-ok)" />
        <text x={172 + optTokW} y="38" fontSize="10.5" fontWeight="bold" fill="var(--status-ok)">
          Opt {opt.optimizedTokensPerSec.toLocaleString()} tok/s
        </text>

        {/* Row 2: TTFT Latency */}
        <text x="14" y="80" fontSize="11" fontWeight="bold" fill="var(--anvaya-ink)">
          TTFT Latency (ms)
        </text>
        <rect x="165" y="66" width={Math.max(6, baseTtftW)} height="11" rx="3" fill="var(--anvaya-border)" />
        <text x={172 + baseTtftW} y="75" fontSize="10" fill="var(--anvaya-ink-muted)">
          Base {opt.baselineTtftMs} ms
        </text>
        <rect x="165" y="80" width={Math.max(6, optTtftW)} height="12" rx="3" fill="var(--anvaya-accent)" />
        <text x={172 + optTtftW} y="90" fontSize="10.5" fontWeight="bold" fill="var(--anvaya-ink)">
          Opt {opt.optimizedTtftMs} ms (SLA ≤ {uc.targetTtftMs}ms)
        </text>
        <line x1={slaTtftX} y1="62" x2={slaTtftX} y2="96" stroke="#0077B6" strokeWidth="1.6" strokeDasharray="3 2" />

        {/* Row 3: TPOT Decode Latency */}
        <text x="14" y="132" fontSize="11" fontWeight="bold" fill="var(--anvaya-ink)">
          TPOT Decode (ms)
        </text>
        <rect x="165" y="118" width={Math.max(6, baseTpotW)} height="11" rx="3" fill="var(--anvaya-border)" />
        <text x={172 + baseTpotW} y="127" fontSize="10" fill="var(--anvaya-ink-muted)">
          Base {opt.baselineTpotMs} ms
        </text>
        <rect x="165" y="132" width={Math.max(6, optTpotW)} height="12" rx="3" fill="#0077B6" />
        <text x={172 + optTpotW} y="142" fontSize="10.5" fontWeight="bold" fill="var(--anvaya-ink)">
          Opt {opt.optimizedTpotMs} ms (SLA ≤ {uc.targetTpotMs}ms)
        </text>
        <line x1={slaTpotX} y1="114" x2={slaTpotX} y2="148" stroke="#0077B6" strokeWidth="1.6" strokeDasharray="3 2" />
      </svg>
    </div>
  );
};

export const TopologyTradeoffChart: React.FC<{
  rows: TopologyComparisonRow[];
  selectedOption?: string;
}> = ({ rows, selectedOption }) => {
  if (rows.length === 0) return null;
  const minCapex = Math.max(1, Math.min(...rows.map((r) => r.totalCapexInr)));
  const maxIndex = Math.max(...rows.map((r) => r.totalCapexInr / minCapex), 1);
  const maxHeat = Math.max(...rows.map((r) => r.switchAirHeatKw), 1);

  return (
    <div className="card-calm" style={{ marginBottom: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <strong>Fabric Topology Trade-Offs (Relative Hardware Index vs. Air Heat)</strong>
        <span className="mono-tag">Privacy-Safe Non-Currency Scale (1.00x = Lowest Fabric Tier)</span>
      </div>

      <svg
        viewBox={`0 0 640 ${24 + rows.length * 38}`}
        style={{
          width: '100%',
          height: 'auto',
          marginTop: 8,
          background: 'var(--anvaya-surface)',
          borderRadius: 8,
          border: '1px solid var(--anvaya-border)',
        }}
      >
        {rows.map((r, i) => {
          const y = 16 + i * 38;
          const relIdx = r.totalCapexInr / minCapex;
          const idxW = Math.round((relIdx / maxIndex) * 210);
          const heatW = Math.round((r.switchAirHeatKw / maxHeat) * 140);
          const isSel = r.option === selectedOption;
          return (
            <g key={r.option}>
              <text
                x="12"
                y={y + 15}
                fontSize="10.8"
                fontWeight={isSel ? 'bold' : 'normal'}
                fill={isSel ? 'var(--anvaya-accent)' : 'var(--anvaya-ink)'}
              >
                {isSel ? '● ' : ''}
                {r.label.slice(0, 26)}
              </text>
              <rect x="205" y={y + 3} width={Math.max(8, idxW)} height="10" rx="3" fill="var(--anvaya-accent)" />
              <text x={212 + idxW} y={y + 12} fontSize="10" fill="var(--anvaya-ink)">
                {relIdx.toFixed(2)}x index
              </text>
              <rect x="205" y={y + 16} width={Math.max(8, heatW)} height="9" rx="3" fill="#4A6B5D" />
              <text x={212 + heatW} y={y + 24} fontSize="9.5" fill="var(--anvaya-ink-muted)">
                {r.switchAirHeatKw} kW air heat
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const MultiOptionComparisonChart: React.FC<{
  canvases: Array<CanvasBranch<PillarId, AnchorProject>>;
}> = ({ canvases }) => {
  if (canvases.length < 2) return null;
  const maxGpus = Math.max(1, ...canvases.map((c) => c.payload.sizing.computeSummary?.totalGpus ?? 0));
  const maxKw = Math.max(
    1,
    ...canvases.map((c) => c.payload.sizing.mdcSummary?.totalFacilityPowerKw ?? 0)
  );
  const maxTok = Math.max(
    1,
    ...canvases.map((c) => c.payload.sizing.optimizationProfile.optimizedTokensPerSec)
  );

  return (
    <div className="card-calm" style={{ marginBottom: 0 }}>
      <strong>Multi-Option Architecture Comparison (GPUs · Grid Power · Throughput)</strong>
      <svg
        viewBox={`0 0 640 ${28 + canvases.length * 46}`}
        style={{
          width: '100%',
          height: 'auto',
          marginTop: 8,
          background: 'var(--anvaya-surface)',
          borderRadius: 8,
          border: '1px solid var(--anvaya-border)',
        }}
      >
        {canvases.map((c, idx) => {
          const y = 16 + idx * 46;
          const gpus = c.payload.sizing.computeSummary?.totalGpus ?? 0;
          const kw = c.payload.sizing.mdcSummary?.totalFacilityPowerKw ?? 0;
          const tok = c.payload.sizing.optimizationProfile.optimizedTokensPerSec;
          const gW = Math.round((gpus / maxGpus) * 140);
          const kWBar = Math.round((kw / maxKw) * 140);
          const tW = Math.round((tok / maxTok) * 140);

          return (
            <g key={c.canvasId}>
              <text x="12" y={y + 18} fontSize="11.5" fontWeight="bold" fill="var(--anvaya-ink)">
                {c.label.slice(0, 20)}
              </text>
              <rect x="160" y={y + 2} width={Math.max(6, gW)} height="9" rx="2" fill="var(--anvaya-accent)" />
              <text x={166 + gW} y={y + 10} fontSize="9.5" fill="var(--anvaya-ink)">
                {gpus} GPUs
              </text>

              <rect x="160" y={y + 14} width={Math.max(6, kWBar)} height="9" rx="2" fill="#0077B6" />
              <text x={166 + kWBar} y={y + 22} fontSize="9.5" fill="var(--anvaya-ink)">
                {kw} kW Grid
              </text>

              <rect x="160" y={y + 26} width={Math.max(6, tW)} height="9" rx="2" fill="var(--status-ok)" />
              <text x={166 + tW} y={y + 34} fontSize="9.5" fill="var(--anvaya-ink)">
                {(tok / 1000).toFixed(1)}k tok/s
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const GatedCommercialCharts: React.FC<{
  deal: AnchorProject;
  audienceMode: 'client_indicative' | 'internal_deal_desk';
  currency: DisplayCurrencyCode;
  fxRate: number;
}> = ({ deal, audienceMode, currency, fxRate }) => {
  const sumItems = (items: AnchorProject['sizing']['computeItems']) =>
    items.reduce((acc, i) => acc + i.qty * i.unitCost, 0);

  const baseTotal = Math.max(1, deal.commercial.baseCostExclTax);
  const sellMultiplier = deal.commercial.sellPriceExclTax / baseTotal;

  const rawPillars = [
    { label: 'Compute', val: sumItems(deal.sizing.computeItems), color: '#D8522B' },
    { label: 'Network Fabric', val: sumItems(deal.sizing.networkItems), color: '#0077B6' },
    { label: 'RDMA Storage', val: sumItems(deal.sizing.storageItems), color: '#4A6B5D' },
    { label: 'MDC & Cooling', val: sumItems(deal.sizing.mdcItems), color: '#C29B38' },
    { label: 'Platform & AMC', val: sumItems(deal.sizing.platformAndServiceItems), color: '#6D597A' },
  ];

  const displayPillars = rawPillars.map((p) => ({
    ...p,
    amount: Math.round(
      audienceMode === 'client_indicative' ? p.val * sellMultiplier : p.val
    ),
  }));
  const pillarSum = Math.max(1, displayPillars.reduce((a, b) => a + b.amount, 0));

  let cursor = 0;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {/* Chart 1: Pillar Spend Share (Safe for both Client Indicative & Deal-Desk) */}
      <div className="card-calm" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
          <strong>
            {audienceMode === 'client_indicative'
              ? 'Indicative Turnkey Investment Mix by Pillar (Excl. Tax)'
              : 'Base Cost Allocation by Pillar'}
          </strong>
          <span className="mono-tag">
            Total: {formatMoneyInCurrency(pillarSum, currency, fxRate)}
          </span>
        </div>

        <svg
          viewBox="0 0 640 94"
          style={{
            width: '100%',
            height: 'auto',
            marginTop: 8,
            background: 'var(--anvaya-surface)',
            borderRadius: 8,
            border: '1px solid var(--anvaya-border)',
          }}
        >
          {displayPillars.map((p) => {
            const pct = (p.amount / pillarSum) * 100;
            const x = 16 + (cursor / 100) * 608;
            const w = Math.max(pct > 0 ? 3 : 0, (pct / 100) * 608);
            cursor += pct;
            return (
              <g key={p.label}>
                <rect x={x} y={16} width={w} height={26} rx={3} fill={p.color} />
                {w >= 48 && (
                  <text x={x + w / 2} y={33} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#FFFFFF">
                    {Math.round(pct)}%
                  </text>
                )}
              </g>
            );
          })}
          {displayPillars.map((p, idx) => {
            const lx = 16 + idx * 124;
            return (
              <g key={`pl-${p.label}`}>
                <rect x={lx} y={56} width={9} height={9} rx={2} fill={p.color} />
                <text x={lx + 13} y={64} fontSize="9.5" fill="var(--anvaya-ink)">
                  {p.label}
                </text>
                <text x={lx + 13} y={78} fontSize="9.5" fontWeight="bold" fill="var(--anvaya-ink-muted)">
                  {formatMoneyInCurrency(p.amount, currency, fxRate)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Chart 2 & 3: STRICTLY Internal Deal-Desk Only */}
      {audienceMode === 'internal_deal_desk' && (
        <>
          <div className="card-calm" style={{ marginBottom: 0 }}>
            <strong>Deal-Desk Cost-to-Price Build-Up Waterfall ({currency})</strong>
            <svg
              viewBox="0 0 640 130"
              style={{
                width: '100%',
                height: 'auto',
                marginTop: 8,
                background: 'var(--anvaya-surface)',
                borderRadius: 8,
                border: '1px solid var(--anvaya-border)',
              }}
            >
              {(() => {
                const maxTotal = Math.max(1, deal.commercial.totalCustomerPriceInclTax);
                const steps = [
                  { label: 'Catalog Base', val: deal.commercial.catalogBaseCostExclTax, color: '#0077B6' },
                  { label: 'Tier-3 Custom', val: deal.commercial.customTier3CostExclTax, color: '#C29B38' },
                  { label: 'Contingency', val: deal.commercial.contingencyAmount, color: '#6D597A' },
                  { label: 'Gross Margin', val: deal.commercial.marginAmount, color: '#2E6B40' },
                  { label: 'Tax (GST/VAT)', val: deal.commercial.gstAmount, color: '#D8522B' },
                ];
                return steps.map((st, idx) => {
                  const x = 22 + idx * 122;
                  const h = Math.max(4, Math.round((st.val / maxTotal) * 72));
                  const y = 92 - h;
                  return (
                    <g key={st.label}>
                      <rect x={x} y={y} width="84" height={h} rx="4" fill={st.color} />
                      <text x={x + 42} y={y - 5} textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="var(--anvaya-ink)">
                        {formatMoneyInCurrency(st.val, currency, fxRate)}
                      </text>
                      <text x={x + 42} y="112" textAnchor="middle" fontSize="9.5" fill="var(--anvaya-ink-muted)">
                        {st.label}
                      </text>
                    </g>
                  );
                });
              })()}
            </svg>
          </div>

          {deal.commercial.cashFlowCurve.length > 0 && (
            <div className="card-calm" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <strong>12-Month Cumulative Working-Capital Trajectory (M0–M11)</strong>
                <span className="mono-tag" style={{ color: 'var(--anvaya-accent)' }}>
                  Peak Trough: {formatMoneyInCurrency(deal.commercial.peakNegativeWorkingCapital, currency, fxRate)} @ M{deal.commercial.peakTroughMonth}
                </span>
              </div>
              <svg
                viewBox="0 0 600 142"
                style={{
                  width: '100%',
                  height: 'auto',
                  marginTop: 8,
                  background: 'var(--anvaya-surface)',
                  borderRadius: 8,
                  border: '1px solid var(--anvaya-border)',
                }}
              >
                <line x1="20" y1="70" x2="580" y2="70" stroke="var(--anvaya-border)" strokeDasharray="4 3" />
                {(() => {
                  const maxAbs = Math.max(
                    1,
                    ...deal.commercial.cashFlowCurve.map((c) => Math.abs(c.cumulativeBalance))
                  );
                  return deal.commercial.cashFlowCurve.map((m, idx) => {
                    const x = 30 + idx * 46;
                    const h = Math.max(3, Math.round((Math.abs(m.cumulativeBalance) / maxAbs) * 52));
                    const isNeg = m.cumulativeBalance < 0;
                    const y = isNeg ? 70 : 70 - h;
                    return (
                      <g key={m.month}>
                        <rect
                          x={x}
                          y={y}
                          width="26"
                          height={h}
                          rx="3"
                          fill={isNeg ? 'var(--anvaya-accent)' : 'var(--status-ok)'}
                        />
                        <text x={x + 13} y="132" textAnchor="middle" fontSize="9.5" fill="var(--anvaya-ink-muted)">
                          M{m.month}
                        </text>
                      </g>
                    );
                  });
                })()}
              </svg>
            </div>
          )}
        </>
      )}
    </div>
  );
};

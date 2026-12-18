import React, { useEffect, useState } from 'react';
import {
  formatMoneyInCurrency,
  formatUnitMoneyInCurrency,
} from '../infra/formatters';
import type { CanvasBranch } from '../platform/harness/graphRunner';
import type {
  AnchorProject,
  DisplayCurrencyCode,
  PillarId,
} from '../types/anchorProject';

export interface SideBySideCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  canvases: Array<CanvasBranch<PillarId, AnchorProject>>;
  initialLeftId?: string;
  initialRightId?: string;
  onSwitchActiveCanvas: (canvasId: string) => void;
  advisorName: string;
  onNarrateComparison: (prompt: string) => void;
  financialsUnlocked: boolean;
  showDealDeskCosts: boolean;
  currency: DisplayCurrencyCode;
  fxRate: number;
}

export const SideBySideCompareModal: React.FC<SideBySideCompareModalProps> = ({
  isOpen,
  onClose,
  canvases,
  initialLeftId,
  initialRightId,
  onSwitchActiveCanvas,
  advisorName,
  onNarrateComparison,
  financialsUnlocked,
  showDealDeskCosts,
  currency,
  fxRate,
}) => {
  const [leftId, setLeftId] = useState<string>(initialLeftId || 'canvas-baseline');
  const [rightId, setRightId] = useState<string>(initialRightId || 'canvas-baseline');

  useEffect(() => {
    if (initialLeftId) setLeftId(initialLeftId);
    if (initialRightId) setRightId(initialRightId);
    else if (canvases.length > 1) setRightId(canvases[canvases.length - 1].canvasId);
  }, [initialLeftId, initialRightId, canvases, isOpen]);

  if (!isOpen || canvases.length === 0) return null;

  const leftBranch = canvases.find((c) => c.canvasId === leftId) ?? canvases[0];
  const rightBranch =
    canvases.find((c) => c.canvasId === rightId) ?? canvases[canvases.length - 1];

  const a = leftBranch.payload;
  const b = rightBranch.payload;

  const aGpus = a.sizing.computeSummary?.totalGpus ?? 0;
  const bGpus = b.sizing.computeSummary?.totalGpus ?? 0;
  const aHbmTb = Math.round(((a.sizing.computeSummary?.totalVramGb ?? 0) / 1024) * 10) / 10;
  const bHbmTb = Math.round(((b.sizing.computeSummary?.totalVramGb ?? 0) / 1024) * 10) / 10;
  const aItKw = a.sizing.facilityEnvelope.totalItLoadKw;
  const bItKw = b.sizing.facilityEnvelope.totalItLoadKw;
  const aGridKw = a.sizing.mdcSummary?.totalFacilityPowerKw ?? 0;
  const bGridKw = b.sizing.mdcSummary?.totalFacilityPowerKw ?? 0;
  const aTok = a.sizing.optimizationProfile.optimizedTokensPerSec;
  const bTok = b.sizing.optimizationProfile.optimizedTokensPerSec;

  const fmtDelta = (valA: number, valB: number, unit: string, lowerIsBetter = false) => {
    const diff = Number((valB - valA).toFixed(2));
    if (diff === 0) return <span className="mono-tag">Same</span>;
    const sign = diff > 0 ? '+' : '';
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    return (
      <span
        className="mono-tag"
        style={{
          fontWeight: 700,
          color: good ? 'var(--status-ok)' : 'var(--anvaya-accent)',
        }}
      >
        {sign}
        {diff.toLocaleString()} {unit}
      </span>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card-lg" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 className="editorial-title" style={{ fontSize: 24 }}>
              ⇄ Side-by-Side Configuration Comparison
            </h2>
            <div className="mono-tag" style={{ opacity: 0.8, marginTop: 2 }}>
              Compare hardware SKUs, GPUs/rack, thermal &amp; hydronic envelopes, PUE, and throughput side by side
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn accent"
              onClick={() =>
                onNarrateComparison(
                  `Compare "${leftBranch.label}" (${aGpus} GPUs on ${a.sizing.computeSummary?.skuIdUsed}, ${aItKw} kW IT, PUE ${a.sizing.mdcSummary?.estimatedPue}) side by side against "${rightBranch.label}" (${bGpus} GPUs on ${b.sizing.computeSummary?.skuIdUsed}, ${bItKw} kW IT, PUE ${b.sizing.mdcSummary?.estimatedPue}) and highlight the key engineering trade-offs.`
                )
              }
            >
              🔊 Have {advisorName} Compare Trade-Offs
            </button>
            <button type="button" className="shell-btn primary" onClick={onClose}>
              Close ✕
            </button>
          </div>
        </div>

        <div className="form-grid-2">
          <div className="card-calm" style={{ marginBottom: 0 }}>
            <div className="mono-tag">LEFT CONFIGURATION (REFERENCE)</div>
            <select
              className="shell-input"
              style={{ marginTop: 4, fontWeight: 700 }}
              value={leftBranch.canvasId}
              onChange={(e) => setLeftId(e.target.value)}
            >
              {canvases.map((c) => (
                <option key={c.canvasId} value={c.canvasId}>
                  {c.label} ({c.payload.sizing.computeSummary?.totalGpus} GPUs · {c.payload.sizing.computeSummary?.skuIdUsed})
                </option>
              ))}
            </select>
          </div>

          <div className="card-calm" style={{ marginBottom: 0, borderColor: 'var(--anvaya-accent)' }}>
            <div className="mono-tag" style={{ color: 'var(--anvaya-accent)' }}>
              RIGHT CONFIGURATION (ALTERNATIVE)
            </div>
            <select
              className="shell-input"
              style={{ marginTop: 4, fontWeight: 700 }}
              value={rightBranch.canvasId}
              onChange={(e) => setRightId(e.target.value)}
            >
              {canvases.map((c) => (
                <option key={c.canvasId} value={c.canvasId}>
                  {c.label} ({c.payload.sizing.computeSummary?.totalGpus} GPUs · {c.payload.sizing.computeSummary?.skuIdUsed})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Architecture Dimension</th>
                <th>{leftBranch.label}</th>
                <th>{rightBranch.label}</th>
                <th>Delta (Right vs. Left)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Deployment Site &amp; Seismic</strong></td>
                <td>{a.brief.siteCity} ({a.sizing.mdcSummary?.seismicZone})</td>
                <td>{b.brief.siteCity} ({b.sizing.mdcSummary?.seismicZone})</td>
                <td className="mono-tag">{a.brief.siteCity === b.brief.siteCity ? 'Same Site' : 'Site Shift'}</td>
              </tr>
              <tr>
                <td><strong>Compute SKU Selected</strong></td>
                <td>
                  <strong>{a.sizing.computeSummary?.skuIdUsed}</strong>
                  <div className="mono-tag" style={{ fontSize: 10 }}>{a.sizing.computeSummary?.skuNameUsed}</div>
                </td>
                <td>
                  <strong>{b.sizing.computeSummary?.skuIdUsed}</strong>
                  <div className="mono-tag" style={{ fontSize: 10 }}>{b.sizing.computeSummary?.skuNameUsed}</div>
                </td>
                <td className="mono-tag">
                  {a.sizing.computeSummary?.skuIdUsed === b.sizing.computeSummary?.skuIdUsed ? 'Same SKU' : 'Hardware Swap'}
                </td>
              </tr>
              <tr>
                <td><strong>Total GPUs &amp; Packing</strong></td>
                <td>{aGpus} GPUs ({a.sizing.computeSummary?.gpusPerRackUsed ?? aGpus} GPUs/rack)</td>
                <td>{bGpus} GPUs ({b.sizing.computeSummary?.gpusPerRackUsed ?? bGpus} GPUs/rack)</td>
                <td>{fmtDelta(aGpus, bGpus, 'GPUs')}</td>
              </tr>
              <tr>
                <td><strong>Aggregate GPU Memory</strong></td>
                <td>{aHbmTb} TB</td>
                <td>{bHbmTb} TB</td>
                <td>{fmtDelta(aHbmTb, bHbmTb, 'TB')}</td>
              </tr>
              <tr>
                <td><strong>Total Racks &amp; Peak Floor Mass</strong></td>
                <td>{a.sizing.facilityEnvelope.totalRacks} racks (Max {a.sizing.facilityEnvelope.maxSingleRackWeightKg} kg)</td>
                <td>{b.sizing.facilityEnvelope.totalRacks} racks (Max {b.sizing.facilityEnvelope.maxSingleRackWeightKg} kg)</td>
                <td>{fmtDelta(a.sizing.facilityEnvelope.totalRacks, b.sizing.facilityEnvelope.totalRacks, 'racks', true)}</td>
              </tr>
              <tr>
                <td><strong>Convergent IT Power (DLC / Air)</strong></td>
                <td>{aItKw} kW ({a.sizing.facilityEnvelope.dlcHeatKw} DLC / {a.sizing.facilityEnvelope.airHeatKw} Air)</td>
                <td>{bItKw} kW ({b.sizing.facilityEnvelope.dlcHeatKw} DLC / {b.sizing.facilityEnvelope.airHeatKw} Air)</td>
                <td>{fmtDelta(aItKw, bItKw, 'kW IT', true)}</td>
              </tr>
              <tr>
                <td><strong>Coolant Inlet Limit &amp; Rejection</strong></td>
                <td>
                  {a.sizing.computeSummary?.maxCoolantInletTempC
                    ? `≤${a.sizing.computeSummary.maxCoolantInletTempC}°C (${a.sizing.mdcSummary?.dlcHeatRejectionMethod})`
                    : `Air (${a.sizing.mdcSummary?.airCoolingMethod.toUpperCase()})`}
                </td>
                <td>
                  {b.sizing.computeSummary?.maxCoolantInletTempC
                    ? `≤${b.sizing.computeSummary.maxCoolantInletTempC}°C (${b.sizing.mdcSummary?.dlcHeatRejectionMethod})`
                    : `Air (${b.sizing.mdcSummary?.airCoolingMethod.toUpperCase()})`}
                </td>
                <td className="mono-tag">
                  {b.sizing.mdcSummary?.thermalSqueezeDetected ? '⚠ Trim Chiller' : '✓ Free-Cool Clear'}
                </td>
              </tr>
              <tr>
                <td><strong>Total Grid Power &amp; Design PUE</strong></td>
                <td>{aGridKw} kW @ PUE {a.sizing.mdcSummary?.estimatedPue}</td>
                <td>{bGridKw} kW @ PUE {b.sizing.mdcSummary?.estimatedPue}</td>
                <td>{fmtDelta(aGridKw, bGridKw, 'kW Grid', true)}</td>
              </tr>
              <tr>
                <td><strong>AI Network Fabric</strong></td>
                <td>{a.sizing.networkSummary?.topology.replace(/_/g, ' ')} ({a.sizing.networkSummary?.leafSwitches}L/{a.sizing.networkSummary?.spineSwitches}S)</td>
                <td>{b.sizing.networkSummary?.topology.replace(/_/g, ' ')} ({b.sizing.networkSummary?.leafSwitches}L/{b.sizing.networkSummary?.spineSwitches}S)</td>
                <td className="mono-tag">{a.sizing.networkSummary?.oversubscriptionRatio} → {b.sizing.networkSummary?.oversubscriptionRatio}</td>
              </tr>
              <tr>
                <td><strong>Serving Throughput &amp; TTFT</strong></td>
                <td>{aTok.toLocaleString()} tok/s (TTFT {a.sizing.optimizationProfile.optimizedTtftMs} ms)</td>
                <td>{bTok.toLocaleString()} tok/s (TTFT {b.sizing.optimizationProfile.optimizedTtftMs} ms)</td>
                <td>{fmtDelta(aTok, bTok, 'tok/s')}</td>
              </tr>

              {financialsUnlocked && (
                <>
                  <tr>
                    <td><strong>Turnkey Investment (Incl. Tax)</strong></td>
                    <td className="mono-tag">
                      <strong>{formatMoneyInCurrency(a.commercial.totalCustomerPriceInclTax, currency, fxRate)}</strong>
                    </td>
                    <td className="mono-tag">
                      <strong>{formatMoneyInCurrency(b.commercial.totalCustomerPriceInclTax, currency, fxRate)}</strong>
                    </td>
                    <td className="mono-tag">
                      {formatMoneyInCurrency(
                        b.commercial.totalCustomerPriceInclTax - a.commercial.totalCustomerPriceInclTax,
                        currency,
                        fxRate
                      )}
                    </td>
                  </tr>
                  {showDealDeskCosts && (
                    <tr>
                      <td><strong>Deal-Desk Base Cost &amp; Trough</strong></td>
                      <td className="mono-tag">
                        Base {formatMoneyInCurrency(a.commercial.baseCostExclTax, currency, fxRate)} · Trough {formatMoneyInCurrency(a.commercial.peakNegativeWorkingCapital, currency, fxRate)}
                      </td>
                      <td className="mono-tag">
                        Base {formatMoneyInCurrency(b.commercial.baseCostExclTax, currency, fxRate)} · Trough {formatMoneyInCurrency(b.commercial.peakNegativeWorkingCapital, currency, fxRate)}
                      </td>
                      <td className="mono-tag">Margin {b.commercial.grossMarginPctActual}%</td>
                    </tr>
                  )}
                  {(a.commercial.unitCostFloor || b.commercial.unitCostFloor) && (
                    <tr>
                      <td><strong>Unit Floor (/GPU-hr · /1M tok)</strong></td>
                      <td className="mono-tag">
                        {a.commercial.unitCostFloor
                          ? `${formatUnitMoneyInCurrency(a.commercial.unitCostFloor.costPerGpuHourInr, currency, fxRate, 2)}/hr · ${formatUnitMoneyInCurrency(a.commercial.unitCostFloor.costPerMillionTokensInr, currency, fxRate, 3)}/1M`
                          : '—'}
                      </td>
                      <td className="mono-tag">
                        {b.commercial.unitCostFloor
                          ? `${formatUnitMoneyInCurrency(b.commercial.unitCostFloor.costPerGpuHourInr, currency, fxRate, 2)}/hr · ${formatUnitMoneyInCurrency(b.commercial.unitCostFloor.costPerMillionTokensInr, currency, fxRate, 3)}/1M`
                          : '—'}
                      </td>
                      <td className="mono-tag">65% Util.</td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="shell-btn"
            onClick={() => {
              onSwitchActiveCanvas(leftBranch.canvasId);
              onClose();
            }}
          >
            Focus &ldquo;{leftBranch.label}&rdquo;
          </button>
          <button
            type="button"
            className="shell-btn accent"
            onClick={() => {
              onSwitchActiveCanvas(rightBranch.canvasId);
              onClose();
            }}
          >
            Focus &ldquo;{rightBranch.label}&rdquo;
          </button>
        </div>
      </div>
    </div>
  );
};

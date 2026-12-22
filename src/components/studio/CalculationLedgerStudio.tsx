import React, { useMemo, useState } from 'react';
import {
  ACCELERATOR_RACK_PRESETS,
  createEmptyIntakeLedger,
  evaluateCalculationLedger,
  type AiFactoryIntakeLedger,
  type IntakeLedgerPatch,
  type PueInputMode,
} from '../../workflow/calculationLedger';

export interface CalculationLedgerStudioProps {
  ledger: AiFactoryIntakeLedger | undefined;
  fallbackClientName: string;
  onUpdateLedger: (patch: IntakeLedgerPatch) => void;
  onApplyExplicitAssumptions: () => void;
}

const BADGE_STYLE: Record<
  'locked' | 'assumed' | 'missing' | 'partial',
  { label: string; bg: string; color: string; border: string }
> = {
  locked: { label: '✓ LOCKED', bg: '#DCFCE7', color: '#166534', border: '#86EFAC' },
  assumed: { label: '🟠 ASSUMED', bg: '#FFEDD5', color: '#9A3412', border: '#FDBA74' },
  partial: { label: '◐ PARTIAL', bg: '#FEF3C7', color: '#92400E', border: '#FCD34D' },
  missing: { label: '○ MISSING', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
};

export const CalculationLedgerStudio: React.FC<CalculationLedgerStudioProps> = ({
  ledger,
  fallbackClientName,
  onUpdateLedger,
  onApplyExplicitAssumptions,
}) => {
  const safeLedger = useMemo(
    () => ledger ?? createEmptyIntakeLedger(fallbackClientName, 'ai_factory'),
    [ledger, fallbackClientName]
  );
  const evalRes = useMemo(() => evaluateCalculationLedger(safeLedger), [safeLedger]);

  const [newBucketLabel, setNewBucketLabel] = useState<string>('');
  const [newBucketPct, setNewBucketPct] = useState<string>('');
  const [showEditor, setShowEditor] = useState<boolean>(evalRes.gateStatus !== 'calculated');

  const canRunManualNow =
    safeLedger.totalFacilityMw !== null &&
    safeLedger.pueValue !== null &&
    safeLedger.slaAllowancePct !== null &&
    safeLedger.gpusPerRack !== null &&
    safeLedger.kwPerRack !== null;

  return (
    <div className="strategy-studio-canvas">
      {/* 1. GATED 6-BLOCK INTAKE STATUS HEADER */}
      <div className="visual-panel-card" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14.5 }}>
                AI Factory Building Blocks &amp; Step-by-Step Calculation Ledger
              </strong>
              <span
                className="mono-tag"
                style={{
                  fontSize: 10,
                  padding: '2px 8px',
                  borderRadius: 99,
                  fontWeight: 700,
                  background: evalRes.gateStatus === 'calculated' ? '#DCFCE7' : '#FEF3C7',
                  color: evalRes.gateStatus === 'calculated' ? '#166534' : '#92400E',
                }}
              >
                {evalRes.gateStatus === 'calculated'
                  ? '✓ CALCULATED FROM LOCKED INPUTS'
                  : `⏳ AWAITING ${evalRes.missingBlocks.length} MISSING INPUT(S)`}
              </span>
            </div>
            <div style={{ fontSize: 11.6, opacity: 0.78, marginTop: 2 }}>
              Zero hidden assumptions: every figure below is strictly locked by you (via voice or direct entry) before math executes.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 9px', fontSize: 11 }}
              onClick={() => setShowEditor((e) => !e)}
            >
              {showEditor ? '▴ Hide Input Controls' : '✎ Edit Building Blocks'}
            </button>
            {evalRes.gateStatus !== 'calculated' && (
              <>
                <button
                  type="button"
                  className="shell-btn primary"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                  disabled={!canRunManualNow}
                  title={
                    canRunManualNow
                      ? 'Execute step-by-step calculation from your locked inputs'
                      : 'Provide Total MW, PUE, SLA %, and Accelerator/Rack GPUs & kW first'
                  }
                  onClick={() => onUpdateLedger({ userConfirmedCalculation: true })}
                >
                  ▶ Run Step-by-Step Math
                </button>
                <button
                  type="button"
                  className="shell-btn accent"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                  title="Opt-in: fill only missing fields with clearly tagged ASSUMED defaults and calculate"
                  onClick={onApplyExplicitAssumptions}
                >
                  ✦ Fill Missing w/ Assumptions
                </button>
              </>
            )}
          </div>
        </div>

        {/* 6-Block Compact Status Checklist Grid */}
        <div className="intake-checklist-grid">
          {evalRes.checklist.map((item) => {
            const st = BADGE_STYLE[item.status];
            return (
              <div
                key={item.blockId}
                className="intake-check-tile"
                style={{ borderColor: st.border }}
                onClick={() => setShowEditor(true)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span className="mono-tag" style={{ fontSize: 9.8, fontWeight: 700 }}>
                    {item.label}
                  </span>
                  <span
                    className="mono-tag"
                    style={{
                      fontSize: 9,
                      padding: '1px 6px',
                      borderRadius: 99,
                      fontWeight: 700,
                      background: st.bg,
                      color: st.color,
                    }}
                  >
                    {st.label}
                  </span>
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, marginTop: 3 }}>
                  {item.displayValue}
                </div>
              </div>
            );
          })}
        </div>

        {/* Direct Engineering Input Form (Strictly User-Driven, Zero Silent Auto-Rescaling) */}
        {showEditor && (
          <div className="intake-editor-panel">
            <div className="intake-form-grid">
              <label className="intake-field">
                <span>Client / Deal Name</span>
                <input
                  className="shell-input"
                  placeholder="e.g. Apex AI Factory"
                  value={safeLedger.clientName || ''}
                  onChange={(e) => onUpdateLedger({ clientName: e.target.value })}
                />
              </label>

              <label className="intake-field">
                <span>Site Location / City (for Thermal &amp; MDC)</span>
                <input
                  className="shell-input"
                  placeholder="e.g. Mumbai, Chennai, Guwahati"
                  value={safeLedger.locationCity || ''}
                  onChange={(e) => onUpdateLedger({ locationCity: e.target.value })}
                />
              </label>

              <label className="intake-field">
                <span>Total Facility Power (MW)</span>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  className="shell-input"
                  placeholder="e.g. 1.5, 2.0, 10"
                  value={safeLedger.totalFacilityMw ?? ''}
                  onChange={(e) => {
                    if (e.target.value.trim() === '') {
                      onUpdateLedger({ totalFacilityMw: null });
                      return;
                    }
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) onUpdateLedger({ totalFacilityMw: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>PUE Deduction Mode &amp; Value</span>
                <div style={{ display: 'flex', gap: 5 }}>
                  <select
                    className="shell-input"
                    style={{ width: 112 }}
                    value={safeLedger.pueMode}
                    onChange={(e) => onUpdateLedger({ pueMode: e.target.value as PueInputMode })}
                  >
                    <option value="pue_ratio">PUE Ratio</option>
                    <option value="deduct_pct">Remove %</option>
                    <option value="deduct_mw">Remove MW</option>
                  </select>
                  <input
                    type="number"
                    min={0.05}
                    step={0.05}
                    className="shell-input"
                    style={{ flex: 1 }}
                    placeholder={
                      safeLedger.pueMode === 'pue_ratio'
                        ? '1.20'
                        : safeLedger.pueMode === 'deduct_pct'
                          ? '16.7%'
                          : '0.25 MW'
                    }
                    value={safeLedger.pueValue ?? ''}
                    onChange={(e) => {
                      if (e.target.value.trim() === '') {
                        onUpdateLedger({ pueValue: null });
                        return;
                      }
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v > 0) onUpdateLedger({ pueValue: v });
                    }}
                  />
                </div>
              </label>

              <label className="intake-field">
                <span>SLA / Redundancy Allowance (% Removed)</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={1}
                  className="shell-input"
                  placeholder="e.g. 10"
                  value={safeLedger.slaAllowancePct ?? ''}
                  onChange={(e) => {
                    if (e.target.value.trim() === '') {
                      onUpdateLedger({ slaAllowancePct: null });
                      return;
                    }
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) onUpdateLedger({ slaAllowancePct: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>Optional Storage/Net Carve-Out % (Default 0%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={1}
                  className="shell-input"
                  placeholder="0 (no hidden carve-out)"
                  value={safeLedger.nonComputeOverheadPct ?? ''}
                  onChange={(e) => {
                    if (e.target.value.trim() === '') {
                      onUpdateLedger({ nonComputeOverheadPct: null });
                      return;
                    }
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0) onUpdateLedger({ nonComputeOverheadPct: v });
                  }}
                />
              </label>
            </div>

            {/* Accelerator & Rack Form Factor Row */}
            <div className="intake-form-grid" style={{ paddingTop: 8, borderTop: '1px dashed var(--anvaya-border)' }}>
              <label className="intake-field" style={{ gridColumn: 'span 2' }}>
                <span>Accelerator &amp; Rack Form Factor</span>
                <select
                  className="shell-input"
                  value={safeLedger.acceleratorPresetId || ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      onUpdateLedger({ acceleratorPresetId: e.target.value });
                    }
                  }}
                >
                  <option value="">— Select Accelerator &amp; Rack Form Factor —</option>
                  {ACCELERATOR_RACK_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="intake-field">
                <span>GPUs per Rack (Exact)</span>
                <input
                  type="number"
                  min={1}
                  max={512}
                  step={1}
                  className="shell-input"
                  placeholder="e.g. 100, 128, 72"
                  value={safeLedger.gpusPerRack ?? ''}
                  onChange={(e) => {
                    if (e.target.value.trim() === '') {
                      onUpdateLedger({ gpusPerRack: null });
                      return;
                    }
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) onUpdateLedger({ gpusPerRack: v });
                  }}
                />
              </label>

              <label className="intake-field">
                <span>Power per Rack (kW · Exact)</span>
                <input
                  type="number"
                  min={5}
                  max={1000}
                  step={1}
                  className="shell-input"
                  placeholder="e.g. 265, 135, 65"
                  value={safeLedger.kwPerRack ?? ''}
                  onChange={(e) => {
                    if (e.target.value.trim() === '') {
                      onUpdateLedger({ kwPerRack: null });
                      return;
                    }
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) onUpdateLedger({ kwPerRack: v });
                  }}
                />
              </label>
            </div>

            {/* Flexible Workload Buckets (Zero Silent Rescaling!) */}
            <div style={{ display: 'grid', gap: 6, paddingTop: 8, borderTop: '1px dashed var(--anvaya-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong style={{ fontSize: 12.2 }}>
                  Workload Allocation Buckets (Total: {evalRes.bucketsTotalPct}%
                  {evalRes.bucketsTotalPct > 0 && !evalRes.bucketsBalanced
                    ? ` · ${Number((100 - evalRes.bucketsTotalPct).toFixed(1))}% unallocated`
                    : ''}
                  )
                </strong>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  <input
                    className="shell-input"
                    style={{ width: 155, padding: '3px 7px', fontSize: 11.5 }}
                    placeholder="Bucket (e.g. MaaS)"
                    value={newBucketLabel}
                    onChange={(e) => setNewBucketLabel(e.target.value)}
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className="shell-input"
                    style={{ width: 68, padding: '3px 7px', fontSize: 11.5 }}
                    placeholder="%"
                    value={newBucketPct}
                    onChange={(e) => setNewBucketPct(e.target.value)}
                  />
                  <button
                    type="button"
                    className="shell-btn primary"
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    disabled={!newBucketLabel.trim() || !Number(newBucketPct)}
                    onClick={() => {
                      onUpdateLedger({
                        upsertBucket: {
                          label: newBucketLabel.trim(),
                          sharePct: Number(newBucketPct),
                        },
                      });
                      setNewBucketLabel('');
                      setNewBucketPct('');
                    }}
                  >
                    + Add Bucket
                  </button>
                </div>
              </div>

              {safeLedger.workloadBuckets.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {safeLedger.workloadBuckets.map((b) => (
                    <span
                      key={b.id}
                      className="mono-tag"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 8px',
                        borderRadius: 99,
                        background: 'var(--anvaya-surface)',
                        border: '1px solid var(--anvaya-border)',
                        fontSize: 11,
                      }}
                    >
                      <strong>{b.label}:</strong> {b.sharePct}%
                      <button
                        type="button"
                        onClick={() => onUpdateLedger({ removeBucketLabel: b.label })}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          color: 'var(--anvaya-accent)',
                          fontWeight: 700,
                          padding: 0,
                        }}
                        title={`Remove ${b.label}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. STEP-BY-STEP AUDITABLE CALCULATION LEDGER (ONLY SHOWN ONCE GATE OPENS!) */}
      {evalRes.gateStatus === 'calculated' && evalRes.computed ? (
        <div style={{ display: 'grid', gap: 10 }}>
          {/* 4 Headline Verified KPIs */}
          <div className="studio-kpi-strip">
            <div className="studio-kpi-box">
              <span className="mono-tag">NET USABLE IT POWER</span>
              <strong>{evalRes.computed.netUsableItMw} MW</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.78 }}>
                {evalRes.computed.netUsableItKw.toLocaleString()} kW (after PUE &amp; SLA)
              </span>
            </div>

            <div className="studio-kpi-box">
              <span className="mono-tag">EXACT RACK COUNT</span>
              <strong>{evalRes.computed.wholeRacks} Full Racks</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.78 }}>
                {evalRes.computed.exactContinuousRacks} continuous @ {evalRes.computed.kwPerRack} kW/rack
              </span>
            </div>

            <div className="studio-kpi-box">
              <span className="mono-tag">TOTAL ACCELERATORS</span>
              <strong>{evalRes.computed.totalGpus.toLocaleString()} GPUs</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, color: 'var(--anvaya-accent)' }}>
                {safeLedger.acceleratorLabel || 'Selected SKU'} ({evalRes.computed.gpusPerRack}/rack)
              </span>
            </div>

            <div className="studio-kpi-box">
              <span className="mono-tag">POWER CONSUMED &amp; HEADROOM</span>
              <strong>{evalRes.computed.actualComputeKwConsumed.toLocaleString()} kW</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.78 }}>
                +{evalRes.computed.unallocatedComputeHeadroomKw.toLocaleString()} kW free · Site: {safeLedger.locationCity || 'TBD'}
              </span>
            </div>
          </div>

          {/* Step-by-Step Auditable Formula Table */}
          <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <strong style={{ fontSize: 13.5 }}>Step-by-Step Auditable Derivation</strong>
              <span className="mono-tag" style={{ fontSize: 10, opacity: 0.75 }}>
                Exact deterministic math from your locked inputs — zero silent adjustments
              </span>
            </div>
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
                {evalRes.computed.steps.map((s) => (
                  <tr key={s.stepNumber}>
                    <td className="mono-tag" style={{ fontWeight: 700 }}>#{s.stepNumber}</td>
                    <td>
                      <strong>{s.title}</strong>
                      <div style={{ fontSize: 10.8, opacity: 0.75 }}>{s.note}</div>
                    </td>
                    <td className="mono-tag" style={{ fontSize: 10.6 }}>{s.formulaDisplay}</td>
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
                        {s.provenance === 'USER_LOCKED' ? 'USER LOCKED' : 'ASSUMED'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Workload Bucket Allocation Breakdown */}
          {evalRes.computed.bucketRows.length > 0 && (
            <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
              <strong style={{ fontSize: 13.5 }}>
                Workload Bucket Allocation ({evalRes.bucketsTotalPct}% Assigned)
              </strong>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Bucket</th>
                    <th>Share %</th>
                    <th>Allocated GPUs</th>
                    <th>Allocated Power</th>
                    <th>Rack Equivalent</th>
                  </tr>
                </thead>
                <tbody>
                  {evalRes.computed.bucketRows.map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.label}</strong></td>
                      <td className="mono-tag">{row.sharePct}%</td>
                      <td className="mono-tag" style={{ fontWeight: 700 }}>
                        {row.allocatedGpus.toLocaleString()} GPUs
                      </td>
                      <td className="mono-tag">
                        {row.allocatedKw.toLocaleString()} kW ({row.allocatedMw} MW)
                      </td>
                      <td className="mono-tag">{row.allocatedRacksExact} racks</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div
          className="visual-panel-card"
          style={{
            borderStyle: 'dashed',
            borderColor: 'var(--anvaya-accent)',
            background: 'rgba(216, 82, 43, 0.04)',
          }}
        >
          <strong style={{ fontSize: 13.5 }}>
            Calculation Held — Listening for Your Remaining Building Blocks
          </strong>
          <div style={{ fontSize: 12.2, lineHeight: 1.5, opacity: 0.86 }}>
            {evalRes.missingSummaryPrompt} Speak or fill the missing inputs above, then ask the advisor to calculate (or click <strong>▶ Run Step-by-Step Math</strong>).
          </div>
        </div>
      )}
    </div>
  );
};

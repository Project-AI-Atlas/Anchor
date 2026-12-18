import React, { useState } from 'react';
import {
  formatMoneyInCurrency,
  formatUnitMoneyInCurrency,
  resolveFxRateInrPerUnit,
} from '../infra/formatters';
import type {
  AnchorProject,
  DisplayCurrencyCode,
  MasterCatalog,
} from '../types/anchorProject';
import { GatedCommercialCharts } from './ArchitectureCharts';

export type FinancialAudienceScope = 'client_indicative' | 'internal_deal_desk';

export interface FinancialGateState {
  unlocked: boolean;
  audienceMode: FinancialAudienceScope;
  currency: DisplayCurrencyCode;
  customFxRate: number | null;
}

export interface FinancialGatePanelProps {
  deal: AnchorProject;
  catalog: MasterCatalog;
  gateState: FinancialGateState;
  onUnlockFinancials: (params: {
    audienceMode: FinancialAudienceScope;
    currency: DisplayCurrencyCode;
    customFxRate: number | null;
    costAdjustmentPct: number;
    marginPct: number;
    contingencyPct: number;
  }) => void;
  onLockFinancials: () => void;
  onMutateCommercials: (mutator: (draft: AnchorProject) => AnchorProject) => void;
  onNextStage: () => void;
}

export const FinancialGatePanel: React.FC<FinancialGatePanelProps> = ({
  deal,
  catalog,
  gateState,
  onUnlockFinancials,
  onLockFinancials,
  onMutateCommercials,
  onNextStage,
}) => {
  const [draftAudience, setDraftAudience] = useState<FinancialAudienceScope>(
    gateState.audienceMode
  );
  const [draftCurrency, setDraftCurrency] = useState<DisplayCurrencyCode>(
    deal.commercial.displayCurrency || gateState.currency || 'INR'
  );
  const [draftFxInput, setDraftFxInput] = useState<string>(() => {
    const cur = deal.commercial.displayCurrency || gateState.currency || 'INR';
    if (cur === 'INR') return '1';
    return String(
      resolveFxRateInrPerUnit(cur, catalog.meta.fxRates, deal.commercial.customFxRate)
    );
  });
  const [draftCostPct, setDraftCostPct] = useState<number>(
    deal.commercial.costAdjustmentPct ?? 100
  );
  const [draftMarginPct, setDraftMarginPct] = useState<number>(deal.commercial.marginPct);
  const [draftContingencyPct, setDraftContingencyPct] = useState<number>(
    deal.commercial.contingencyPct
  );

  function handleCurrencyPick(nextCur: DisplayCurrencyCode): void {
    setDraftCurrency(nextCur);
    if (nextCur === 'INR') {
      setDraftFxInput('1');
    } else {
      setDraftFxInput(
        String(resolveFxRateInrPerUnit(nextCur, catalog.meta.fxRates, null))
      );
    }
  }

  // LOCKED STATE: Prompt for Audience, Currency, Cost Basis & Margin BEFORE rendering any figures!
  if (!gateState.unlocked) {
    return (
      <div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 className="editorial-title" style={{ fontSize: 24 }}>
              5. Commercials &amp; Unit Economics (Confidential Gate)
            </h2>
            <div className="mono-tag" style={{ opacity: 0.8, marginTop: 2 }}>
              Financials are hidden by default to protect costs and margins in client or partner sessions.
            </div>
          </div>
          <button type="button" className="shell-btn" onClick={onNextStage}>
            Skip to 6. Freeze →
          </button>
        </div>

        <div
          className="card-calm"
          style={{
            marginBottom: 0,
            border: '1.5px solid var(--anvaya-accent)',
            display: 'grid',
            gap: 14,
          }}
        >
          <strong>Configure Commercial Parameters Before Revealing Numbers</strong>

          {/* 1. Disclosure Scope */}
          <div className="form-grid-2">
            <button
              type="button"
              onClick={() => setDraftAudience('client_indicative')}
              style={{
                padding: 12,
                borderRadius: 9,
                border: `2px solid ${
                  draftAudience === 'client_indicative'
                    ? 'var(--anvaya-accent)'
                    : 'var(--anvaya-border)'
                }`,
                background: 'var(--anvaya-surface)',
                color: 'var(--anvaya-ink)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong>Client / Partner Safe View (Indicative Price Only)</strong>
              <div style={{ fontSize: 12, marginTop: 4, opacity: 0.84 }}>
                Displays only customer-facing turnkey investment, tax, payment milestones, and unit operating floor. Never renders base cost, margin %, contingency, or cash trough.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDraftAudience('internal_deal_desk')}
              style={{
                padding: 12,
                borderRadius: 9,
                border: `2px solid ${
                  draftAudience === 'internal_deal_desk'
                    ? 'var(--anvaya-accent)'
                    : 'var(--anvaya-border)'
                }`,
                background: 'var(--anvaya-surface)',
                color: 'var(--anvaya-ink)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong>Internal Deal-Desk View (Full Cost, Margin &amp; Cash-Flow)</strong>
              <div style={{ fontSize: 12, marginTop: 4, opacity: 0.84 }}>
                Private internal review: reveals catalog cost, Tier-3 ROM cost, gross margin waterfall, working-capital trough, and SKU unit costs.
              </div>
            </button>
          </div>

          {/* 2. Currency & FX */}
          <div className="form-grid-2">
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
              <strong>Display Currency</strong>
              <select
                className="shell-input"
                value={draftCurrency}
                onChange={(e) => handleCurrencyPick(e.target.value as DisplayCurrencyCode)}
              >
                <option value="INR">INR (₹ Crore / Lakh)</option>
                <option value="USD">USD ($ Million / Thousand)</option>
                <option value="EUR">EUR (€ Million / Thousand)</option>
              </select>
            </label>

            {draftCurrency !== 'INR' && (
              <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
                <strong>FX Conversion Rate (INR per 1 {draftCurrency})</strong>
                <input
                  type="number"
                  step="0.25"
                  min="1"
                  className="shell-input"
                  value={draftFxInput}
                  onChange={(e) => setDraftFxInput(e.target.value)}
                />
              </label>
            )}
          </div>

          {/* 3. Cost Basis, Margin & Contingency Inputs */}
          <div className="form-grid-2">
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
              <strong>Supply / OEM Cost Basis Factor (% of Master Catalog)</strong>
              <input
                type="number"
                min={40}
                max={180}
                step={1}
                className="shell-input"
                value={draftCostPct}
                onChange={(e) => setDraftCostPct(Math.max(40, Number(e.target.value) || 100))}
              />
              <span className="mono-tag" style={{ fontSize: 10 }}>
                100% = Catalog baseline (e.g. 92% = 8% OEM volume discount; 108% = landed duty uplift)
              </span>
            </label>

            <div style={{ display: 'grid', gap: 8 }}>
              <label style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                <strong>Target Gross Margin (%)</strong>
                <input
                  type="number"
                  min={0}
                  max={45}
                  step={0.5}
                  className="shell-input"
                  value={draftMarginPct}
                  onChange={(e) =>
                    setDraftMarginPct(Math.min(45, Math.max(0, Number(e.target.value) || 0)))
                  }
                />
              </label>
              <label style={{ display: 'grid', gap: 3, fontSize: 12.5 }}>
                <strong>Risk Contingency (%)</strong>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={0.5}
                  className="shell-input"
                  value={draftContingencyPct}
                  onChange={(e) =>
                    setDraftContingencyPct(Math.min(25, Math.max(0, Number(e.target.value) || 0)))
                  }
                />
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn accent"
              onClick={() => {
                const parsedFx = Number(draftFxInput);
                onUnlockFinancials({
                  audienceMode: draftAudience,
                  currency: draftCurrency,
                  customFxRate:
                    draftCurrency === 'INR'
                      ? null
                      : parsedFx > 0
                        ? parsedFx
                        : resolveFxRateInrPerUnit(draftCurrency, catalog.meta.fxRates, null),
                  costAdjustmentPct: draftCostPct,
                  marginPct: draftMarginPct,
                  contingencyPct: draftContingencyPct,
                });
              }}
            >
              Reveal {draftAudience === 'client_indicative' ? 'Client Indicative Price' : 'Deal-Desk Financials'} ({draftCurrency})
            </button>
          </div>
        </div>
      </div>
    );
  }

  // UNLOCKED STATE
  const fxRate = resolveFxRateInrPerUnit(
    gateState.currency,
    catalog.meta.fxRates,
    gateState.customFxRate
  );
  const isDealDesk = gateState.audienceMode === 'internal_deal_desk';

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 className="editorial-title" style={{ fontSize: 24 }}>
            5. {isDealDesk ? 'Deal-Desk Commercials & Cash-Flow' : 'Indicative Customer Investment'} ({gateState.currency})
          </h2>
          <div className="mono-tag" style={{ marginTop: 2 }}>
            Scope: {isDealDesk ? 'INTERNAL DEAL-DESK ONLY' : 'CLIENT / PARTNER SAFE'} &middot;{' '}
            {gateState.currency !== 'INR' ? `FX: ₹${fxRate} / ${gateState.currency}` : 'Base INR'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="shell-btn primary" onClick={onLockFinancials}>
            🔒 Lock &amp; Hide Financials
          </button>
          <button type="button" className="shell-btn accent" onClick={onNextStage}>
            Next: 6. Freeze →
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-tile">
          <div className="mono-tag">TURNKEY PRICE (EXCL. TAX)</div>
          <strong style={{ fontSize: 19 }}>
            {formatMoneyInCurrency(deal.commercial.sellPriceExclTax, gateState.currency, fxRate)}
          </strong>
        </div>
        <div className="kpi-tile">
          <div className="mono-tag">
            {gateState.currency === 'EUR' ? 'EST. TAX / VAT' : 'GST'} ({catalog.commercialDefaults.gstHardwarePct}%)
          </div>
          <strong style={{ fontSize: 19 }}>
            {formatMoneyInCurrency(deal.commercial.gstAmount, gateState.currency, fxRate)}
          </strong>
        </div>
        <div className="kpi-tile">
          <div className="mono-tag">TOTAL CUSTOMER INVESTMENT</div>
          <strong style={{ fontSize: 19, color: 'var(--anvaya-accent)' }}>
            {formatMoneyInCurrency(
              deal.commercial.totalCustomerPriceInclTax,
              gateState.currency,
              fxRate
            )}
          </strong>
        </div>
        {isDealDesk && (
          <div className="kpi-tile">
            <div className="mono-tag">GROSS MARGIN / CASH TROUGH</div>
            <strong style={{ fontSize: 17 }}>
              {deal.commercial.grossMarginPctActual}% (
              {formatMoneyInCurrency(deal.commercial.marginAmount, gateState.currency, fxRate)})
            </strong>
            <div className="mono-tag" style={{ fontSize: 10, marginTop: 2 }}>
              Trough:{' '}
              {formatMoneyInCurrency(
                deal.commercial.peakNegativeWorkingCapital,
                gateState.currency,
                fxRate
              )}{' '}
              @ M{deal.commercial.peakTroughMonth}
            </div>
          </div>
        )}
      </div>

      {isDealDesk && (
        <div className="card-calm" style={{ marginBottom: 0 }}>
          <strong>Live Deal-Desk Cost, Margin &amp; Contingency Tuning</strong>
          <div className="form-grid-2" style={{ marginTop: 10 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
              <span>Cost Basis Factor ({deal.commercial.costAdjustmentPct ?? 100}%)</span>
              <input
                type="range"
                min={60}
                max={140}
                step={1}
                value={deal.commercial.costAdjustmentPct ?? 100}
                onChange={(e) =>
                  onMutateCommercials((d) => {
                    d.commercial.costAdjustmentPct = Number(e.target.value);
                    return d;
                  })
                }
              />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
              <span>Target Gross Margin ({deal.commercial.marginPct}%)</span>
              <input
                type="range"
                min={5}
                max={40}
                step={0.5}
                value={deal.commercial.marginPct}
                onChange={(e) =>
                  onMutateCommercials((d) => {
                    d.commercial.marginPct = Number(e.target.value);
                    return d;
                  })
                }
              />
            </label>
          </div>
          <div className="mono-tag" style={{ marginTop: 8 }}>
            Landed Base Cost:{' '}
            {formatMoneyInCurrency(deal.commercial.baseCostExclTax, gateState.currency, fxRate)} &middot;
            Contingency ({deal.commercial.contingencyPct}%):{' '}
            {formatMoneyInCurrency(deal.commercial.contingencyAmount, gateState.currency, fxRate)} &middot;
            WC Financing:{' '}
            {formatMoneyInCurrency(
              deal.commercial.workingCapitalFinancingCost,
              gateState.currency,
              fxRate
            )}
          </div>
        </div>
      )}

      <GatedCommercialCharts
        deal={deal}
        audienceMode={gateState.audienceMode}
        currency={gateState.currency}
        fxRate={fxRate}
      />

      {deal.commercial.unitCostFloor && (
        <div className="card-calm" style={{ marginBottom: 0 }}>
          <strong>
            AI Factory Operating Unit-Cost Floor ({deal.commercial.unitCostFloor.assumedUtilizationPct}% Utilization)
          </strong>
          <div className="form-grid-2" style={{ marginTop: 8 }}>
            <div className="kpi-tile">
              <div className="mono-tag">OPERATING FLOOR / GPU-HOUR</div>
              <strong style={{ fontSize: 18 }}>
                {formatUnitMoneyInCurrency(
                  deal.commercial.unitCostFloor.costPerGpuHourInr,
                  gateState.currency,
                  fxRate,
                  2
                )}{' '}
                / GPU-hr
              </strong>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag">FLOOR / 1M GENERATED TOKENS</div>
              <strong style={{ fontSize: 18 }}>
                {formatUnitMoneyInCurrency(
                  deal.commercial.unitCostFloor.costPerMillionTokensInr,
                  gateState.currency,
                  fxRate,
                  3
                )}{' '}
                / 1M tok
              </strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

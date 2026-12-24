import React, { useMemo, useState } from 'react';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import type { ComputeStorageDesignInput } from '../../workflow/computeStorageEngine';
import type { NetworkFabricDesignInput } from '../../workflow/networkFabricEngine';
import type { PhysicalFacilityModel } from '../../workflow/physicalFacilityModel';
import { getPlaybookRuleValue, type AnchorPlaybookSet } from '../../workflow/playbooksEngine';
import {
  createDefaultSiteMdcInput,
  evaluateSiteThermalAndPue,
  SITE_CLIMATE_CATALOG,
  type CoolingPlantArchitecture,
  type ElectricalRedundancyTopology,
  type SiteMdcDesignInput,
} from '../../workflow/siteGeographyAshraeEngine';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface SiteAshraeStudioProps {
  locationCity?: string | null;
  intakeLedger?: AiFactoryIntakeLedger;
  strategyPhysics: StrategyWorkloadInput;
  computeDesign: ComputeStorageDesignInput;
  networkDesign?: NetworkFabricDesignInput;
  siteMdcDesign?: SiteMdcDesignInput;
  physicalFacility?: PhysicalFacilityModel;
  playbook?: AnchorPlaybookSet;
  onUpdateLocationCity: (city: string) => void;
  onUpdateSiteMdc: (patch: Partial<SiteMdcDesignInput>) => void;
  onApplyPueChoice: (choice: 'keep_contractual' | 'adopt_engineered') => void;
  onHandoffToMdcSpecialist?: () => void;
}

export const SiteAshraeStudio: React.FC<SiteAshraeStudioProps> = ({
  locationCity,
  intakeLedger,
  strategyPhysics,
  computeDesign,
  networkDesign,
  siteMdcDesign,
  physicalFacility,
  playbook,
  onUpdateLocationCity,
  onUpdateSiteMdc,
  onApplyPueChoice,
  onHandoffToMdcSpecialist,
}) => {
  const safeMdc = useMemo(() => siteMdcDesign ?? createDefaultSiteMdcInput(), [siteMdcDesign]);
  const res = useMemo(
    () =>
      evaluateSiteThermalAndPue({
        locationCity: locationCity ?? intakeLedger?.locationCity,
        intakeLedger,
        strategyPhysics,
        computeDesign,
        networkDesign,
        siteMdcInput: safeMdc,
        physicalFacility,
        playbook,
      }),
    [locationCity, intakeLedger, strategyPhysics, computeDesign, networkDesign, safeMdc, physicalFacility, playbook]
  );

  const [showOverrides, setShowOverrides] = useState<boolean>(false);
  const w40CeilingC = getPlaybookRuleValue(playbook, 'MDC-01', 32);

  const chartW = 640;
  const chartH = 210;
  const padL = 38;
  const padR = 18;
  const padT = 22;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const tempToY = (c: number) => padT + plotH - (Math.max(0, Math.min(50, c)) / 50) * plotH;

  return (
    <div className="strategy-studio-canvas">
      <div className="visual-panel-card" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <strong style={{ fontSize: 14.5 }}>
              Site Geography, ASHRAE Climate Profile &amp; Bottom-Up Evolving PUE (WBS-3.1 MDC)
            </strong>
            <div style={{ fontSize: 11.6, opacity: 0.78, marginTop: 2 }}>
              {res.siteProfile.displayName} &middot; {res.siteProfile.regionLabel}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn"
              style={{ padding: '4px 9px', fontSize: 11 }}
              onClick={() => setShowOverrides((s) => !s)}
            >
              {showOverrides ? '▴ Hide Site Survey Overrides' : '✎ Override Site Climate / Tariff'}
            </button>
            {onHandoffToMdcSpecialist && (
              <button
                type="button"
                className="shell-btn accent"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={onHandoffToMdcSpecialist}
              >
                🎙 Talk to MDC &amp; Site Architect
              </button>
            )}
          </div>
        </div>

        <div className="studio-kpi-strip">
          <div className="studio-kpi-box">
            <span className="mono-tag">ASHRAE 0.4% DESIGN</span>
            <strong>
              {res.effectiveDesignDryBulbC}°C DB / {res.effectiveDesignWetBulbC}°C WB
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              Elev {res.effectiveElevationMeters} m (ρ={res.effectiveAirDensityFactor}) · {res.siteProfile.seismicZone}
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">FREE-COOLING HOURS</span>
            <strong>{res.freeCoolingHoursPct}% Dry Free</strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              +{res.adiabaticTrimHoursPct}% Adiabatic · {res.mechanicalChillerHoursPct}% Chiller
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">BOTTOM-UP ENGINEERED PUE</span>
            <strong style={{ color: 'var(--anvaya-accent)' }}>
              {res.engineeredAnnualPue} Annual
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              Peak Summer {res.engineeredPeakSummerPue} · +{res.totalParasiticOverheadKw} kW overhead
            </span>
          </div>

          <div className="studio-kpi-box">
            <span className="mono-tag">DLC VS. AC IT HEAT SPLIT</span>
            <strong>
              {Math.round((res.dlcLiquidItKw / res.totalActiveItKw) * 100)}% DLC /{' '}
              {Math.round((res.airCooledItKw / res.totalActiveItKw) * 100)}% AC
            </strong>
            <span className="mono-tag" style={{ fontSize: 9.4, opacity: 0.78 }}>
              Est. Power OpEx ₹{res.estimatedAnnualPowerCostInrCr} Cr/yr @ ₹{res.effectiveTariffInrPerKwh}/kWh
            </span>
          </div>
        </div>

        {res.contractualTargetPue !== null && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 9,
              border: `1.5px solid ${res.pueDriftExceedsThreshold ? '#F59E0B' : '#86EFAC'}`,
              background: res.pueDriftExceedsThreshold ? '#FFFBEB' : '#F0FDF4',
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 12.8, color: '#1C1E21' }}>
                Expected PUE ({res.contractualTargetPue}) vs. Site-Engineered PUE ({res.engineeredAnnualPue})
              </strong>
              <span
                className="mono-tag"
                style={{
                  fontSize: 9.8,
                  padding: '2px 8px',
                  borderRadius: 99,
                  fontWeight: 700,
                  background:
                    safeMdc.pueDecisionStatus === 'adopted_engineered'
                      ? '#DCFCE7'
                      : safeMdc.pueDecisionStatus === 'keep_contractual'
                        ? '#E0F2FE'
                        : '#FEF3C7',
                  color: '#1C1E21',
                }}
              >
                {safeMdc.pueDecisionStatus === 'adopted_engineered'
                  ? '✓ ADOPTED ENGINEERED PUE'
                  : safeMdc.pueDecisionStatus === 'keep_contractual'
                    ? '✓ KEPT CONTRACTUAL PUE'
                    : '⏳ DECISION PENDING'}
              </span>
            </div>

            <div style={{ fontSize: 12, lineHeight: 1.45, color: '#1C1E21' }}>
              {res.recommendationHeadline}{' '}
              {res.racksAtContractualPue !== null && res.racksAtEngineeredPue !== null && (
                <span>
                  At Contractual PUE ({res.contractualTargetPue}):{' '}
                  <strong>{res.racksAtContractualPue} racks</strong>. At Engineered PUE ({res.engineeredAnnualPue}):{' '}
                  <strong>{res.racksAtEngineeredPue} racks</strong>
                  {res.rackDeltaAtEngineeredPue !== 0 && (
                    <strong>
                      {' '}
                      ({res.rackDeltaAtEngineeredPue! > 0 ? '+' : ''}
                      {res.rackDeltaAtEngineeredPue} racks / {res.gpuDeltaAtEngineeredPue! > 0 ? '+' : ''}
                      {res.gpuDeltaAtEngineeredPue} GPUs)
                    </strong>
                  )}
                  .
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={'shell-btn ' + (safeMdc.pueDecisionStatus === 'keep_contractual' ? 'primary' : '')}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => onApplyPueChoice('keep_contractual')}
              >
                Keep Expected PUE ({res.contractualTargetPue})
              </button>
              <button
                type="button"
                className={'shell-btn ' + (safeMdc.pueDecisionStatus === 'adopted_engineered' ? 'primary' : 'accent')}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => onApplyPueChoice('adopt_engineered')}
              >
                ⚡ Adopt Site-Engineered PUE ({res.engineeredAnnualPue}) &amp; Re-Sync
              </button>
            </div>
          </div>
        )}

        <div className="intake-editor-panel">
          <div className="intake-form-grid">
            <label className="intake-field">
              <span>Quick Site Profile Switcher</span>
              <select
                className="shell-input"
                value={res.isMatchedSiteDb ? res.siteProfile.displayName : ''}
                onChange={(e) => {
                  if (e.target.value) onUpdateLocationCity(e.target.value);
                }}
              >
                <option value="">
                  {res.isMatchedSiteDb ? res.siteProfile.displayName : '— Select Reference City —'}
                </option>
                {SITE_CLIMATE_CATALOG.map((c) => (
                  <option key={c.siteKey} value={c.displayName}>
                    {c.displayName} ({c.ashraeDesign04DryBulbC}°C / {c.seismicZone})
                  </option>
                ))}
              </select>
            </label>

            <label className="intake-field">
              <span>Cooling Plant Architecture</span>
              <select
                className="shell-input"
                value={safeMdc.coolingPlant}
                onChange={(e) =>
                  onUpdateSiteMdc({ coolingPlant: e.target.value as CoolingPlantArchitecture })
                }
              >
                <option value="w40_dry_cooler_adiabatic">W40 Warm-Water Dry Cooler + Adiabatic Trim</option>
                <option value="w30_hybrid_chiller">W30 Direct Liquid + Hybrid Chiller</option>
                <option value="full_mechanical_chiller">Full Mechanical Chiller Plant</option>
              </select>
            </label>

            <label className="intake-field">
              <span>Electrical Redundancy (UPS / Bus)</span>
              <select
                className="shell-input"
                value={safeMdc.electricalRedundancy}
                onChange={(e) =>
                  onUpdateSiteMdc({
                    electricalRedundancy: e.target.value as ElectricalRedundancyTopology,
                  })
                }
              >
                <option value="n_plus_1">N+1 Redundant (~4.8% elec loss)</option>
                <option value="distributed_4_to_3">Distributed 4-to-3 (~5.6% elec loss)</option>
                <option value="two_n">2N / N+N Fault Tolerant (~6.8% elec loss)</option>
              </select>
            </label>

            <label className="intake-field" style={{ justifyContent: 'center' }}>
              <span>Network Switch Thermal Class</span>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.6, cursor: 'pointer', color: 'var(--anvaya-ink)' }}>
                <input
                  type="checkbox"
                  checked={safeMdc.switchesAirCooled}
                  onChange={(e) => onUpdateSiteMdc({ switchesAirCooled: e.target.checked })}
                />
                Air-Cooled Switches (shifts switch kW to AC CRAH)
              </label>
            </label>
          </div>

          {showOverrides && (
            <div className="intake-form-grid" style={{ paddingTop: 8, borderTop: '1px dashed var(--anvaya-border)' }}>
              <label className="intake-field">
                <span>Override Elevation (m)</span>
                <input
                  type="number"
                  className="shell-input"
                  placeholder={String(res.siteProfile.elevationMeters)}
                  value={safeMdc.overrideElevationMeters ?? ''}
                  onChange={(e) =>
                    onUpdateSiteMdc({
                      overrideElevationMeters:
                        e.target.value.trim() === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </label>
              <label className="intake-field">
                <span>Override ASHRAE 0.4% Dry-Bulb (°C)</span>
                <input
                  type="number"
                  step={0.5}
                  className="shell-input"
                  placeholder={String(res.siteProfile.ashraeDesign04DryBulbC)}
                  value={safeMdc.overrideDesignDryBulbC ?? ''}
                  onChange={(e) =>
                    onUpdateSiteMdc({
                      overrideDesignDryBulbC:
                        e.target.value.trim() === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </label>
              <label className="intake-field">
                <span>Override ASHRAE 0.4% Wet-Bulb (°C)</span>
                <input
                  type="number"
                  step={0.5}
                  className="shell-input"
                  placeholder={String(res.siteProfile.ashraeDesign04WetBulbC)}
                  value={safeMdc.overrideDesignWetBulbC ?? ''}
                  onChange={(e) =>
                    onUpdateSiteMdc({
                      overrideDesignWetBulbC:
                        e.target.value.trim() === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </label>
              <label className="intake-field">
                <span>Override Power Tariff (₹/kWh)</span>
                <input
                  type="number"
                  step={0.1}
                  className="shell-input"
                  placeholder={String(res.siteProfile.industrialTariffInrPerKwh)}
                  value={safeMdc.overrideTariffInrPerKwh ?? ''}
                  onChange={(e) =>
                    onUpdateSiteMdc({
                      overrideTariffInrPerKwh:
                        e.target.value.trim() === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </label>
            </div>
          )}
        </div>
      </div>

      <div className="visual-panel-card" style={{ gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: 13.5 }}>
            ASHRAE 12-Month Climate Profile &amp; W40 Free-Cooling Envelope ({res.siteProfile.displayName})
          </strong>
          <span className="mono-tag" style={{ fontSize: 10 }}>
            Playbook MDC-01 W40 Ceiling: {w40CeilingC}°C · Water: {res.siteProfile.waterAvailability.toUpperCase()}
          </span>
        </div>

        <div className="network-diagram-scroll">
          <svg
            width={chartW}
            height={chartH}
            viewBox={`0 0 ${chartW} ${chartH}`}
            style={{ display: 'block', background: '#FAF8F3', borderRadius: 10, border: '1px solid var(--anvaya-border)' }}
          >
            {[10, 20, 30, 40, 50].map((deg) => {
              const y = tempToY(deg);
              return (
                <g key={deg}>
                  <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2DFD7" strokeWidth={1} />
                  <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={9.5} fill="#64748B" fontFamily="monospace">
                    {deg}°C
                  </text>
                </g>
              );
            })}

            <line
              x1={padL}
              y1={tempToY(w40CeilingC)}
              x2={chartW - padR}
              y2={tempToY(w40CeilingC)}
              stroke="#15803D"
              strokeWidth={1.8}
              strokeDasharray="6 4"
            />
            <text
              x={chartW - padR - 4}
              y={tempToY(w40CeilingC) - 4}
              textAnchor="end"
              fontSize={9.5}
              fontWeight={700}
              fill="#15803D"
              fontFamily="monospace"
            >
              W40 Free-Cool Ceiling ({w40CeilingC}°C)
            </text>

            {res.siteProfile.monthlyBins.map((b, idx) => {
              const step = plotW / 12;
              const x = padL + idx * step + step * 0.2;
              const barW = step * 0.6;
              const yPeak = tempToY(b.peakDryBulbC);
              const yMin = tempToY(b.minC);
              const yAvg = tempToY(b.avgC);
              const yWb = tempToY(b.wetBulbC);
              const exceedsFree = b.peakDryBulbC > w40CeilingC;

              return (
                <g key={b.month}>
                  <rect
                    x={x}
                    y={yPeak}
                    width={barW}
                    height={Math.max(4, yMin - yPeak)}
                    rx={4}
                    fill={exceedsFree ? '#FDBA74' : '#BBF7D0'}
                    stroke={exceedsFree ? '#D8522B' : '#15803D'}
                    strokeWidth={1.2}
                  />
                  <line x1={x} y1={yAvg} x2={x + barW} y2={yAvg} stroke="#1C1E21" strokeWidth={2} />
                  <text
                    x={x + barW / 2}
                    y={yPeak - 3}
                    textAnchor="middle"
                    fontSize={8.8}
                    fontWeight={700}
                    fill="#1C1E21"
                    fontFamily="monospace"
                  >
                    {b.peakDryBulbC}°
                  </text>
                  <circle cx={x + barW / 2} cy={yWb} r={3.2} fill="#0284C7" stroke="#FFFFFF" strokeWidth={1} />
                  <text
                    x={x + barW / 2}
                    y={chartH - 10}
                    textAnchor="middle"
                    fontSize={9.5}
                    fill="#475569"
                    fontFamily="monospace"
                  >
                    {b.month}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 11.2, opacity: 0.85 }}>
          <span>
            <strong>Legend:</strong> Green bars = Within W40 free-cooling ceiling · Orange bars = Adiabatic/chiller trim · Black tick = Monthly Mean · Blue dot = Wet-Bulb (°C)
          </span>
          <span className="mono-tag" style={{ fontSize: 10, color: '#9A3412' }}>
            {res.seismicDesignFlag}
          </span>
        </div>
      </div>

      <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
        <strong style={{ fontSize: 13.5 }}>Bottom-Up PUE &amp; Site Thermal Calculation Breakdown</strong>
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
                    {s.provenance === 'USER_LOCKED' ? 'LOCKED' : 'SITE DB'}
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

import React, { useState } from 'react';
import type {
  AnchorProject,
  CoolingStrategyChoice,
  MasterCatalog,
} from '../types/anchorProject';
import { PowerThermalWaterfallChart } from './ArchitectureCharts';

export interface MdcVisualBuilderProps {
  deal: AnchorProject;
  catalog: MasterCatalog;
  onUpdateMdc: (mutator: (draft: AnchorProject) => AnchorProject) => void;
}

const MDC_STEPS = [
  '1. Mode & Pods',
  '2. Climate & Cooling',
  '3. Power & Hydronics',
  '4. Civil & Seismic',
  '5. 2D Yard Layout',
];

export const MdcVisualBuilder: React.FC<MdcVisualBuilderProps> = ({
  deal,
  catalog,
  onUpdateMdc,
}) => {
  const [stepIdx, setStepIdx] = useState<number>(0);

  const env = deal.sizing.facilityEnvelope;
  const mdc = deal.sizing.mdcSummary;
  const mdcEnabled = deal.brief.activePillars.mdc;
  const hasDlc = env.dlcHeatKw > 0;
  const adiabaticSupplyFloorC = (mdc?.designWetBulbC ?? 28) + 6;
  const targetCoolantC = env.coolantSupplyTempC ?? 32;

  const redundancyFactor =
    deal.brief.redundancyTier === '2N'
      ? '2N Dual-Path'
      : deal.brief.redundancyTier === 'N+1'
        ? 'N+1 Concurrent Maintainable'
        : 'N Base Capacity';

  const cduCount = hasDlc
    ? deal.brief.redundancyTier === '2N'
      ? Math.max(1, Math.ceil(env.dlcHeatKw / 1200)) * 2
      : Math.max(1, Math.ceil(env.dlcHeatKw / 1200)) + (deal.brief.redundancyTier === 'N+1' ? 1 : 0)
    : 0;

  const yardFootprintSqm = mdcEnabled
    ? Math.round((mdc?.containerCount ?? 1) * 34 + (hasDlc ? 42 : 22) + 28)
    : Math.round(env.totalFootprintSqm * 2.4 + 25);

  return (
    <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <strong style={{ fontSize: 14.5 }}>
            Guided MDC &amp; Facility Engineering Builder ({mdc?.cityMatched ?? deal.brief.siteCity})
          </strong>
          <div className="mono-tag" style={{ marginTop: 2 }}>
            {mdcEnabled ? `${mdc?.containerCount ?? 1}x Prefab Modular Pod(s)` : 'Brownfield Existing Hall'} &middot;{' '}
            {env.totalRacks} Racks ({env.dlcRacks} DLC / {env.airRacks} Air) &middot; Max {env.maxSingleRackWeightKg} kg/rack
          </div>
        </div>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {MDC_STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              className={'shell-btn ' + (stepIdx === idx ? 'primary' : '')}
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={() => setStepIdx(idx)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* STEP 1: DEPLOYMENT MODE & POD PARTITIONING */}
      {stepIdx === 0 && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="form-grid-2">
            <button
              type="button"
              onClick={() =>
                onUpdateMdc((d) => {
                  d.brief.activePillars.mdc = true;
                  return d;
                })
              }
              style={{
                padding: 12,
                borderRadius: 9,
                border: `2px solid ${mdcEnabled ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                background: 'var(--anvaya-surface)',
                color: 'var(--anvaya-ink)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong>Option A — Prefabricated Modular Pods (Turnkey MDC)</strong>
              <div style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                Factory-integrated 40ft high-cube ISO / heavy-bay shells with pre-piped liquid manifolds, busways, and VESDA. Rapid 16–20 week site deployment.
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateMdc((d) => {
                  d.brief.activePillars.mdc = false;
                  return d;
                })
              }
              style={{
                padding: 12,
                borderRadius: 9,
                border: `2px solid ${!mdcEnabled ? 'var(--anvaya-accent)' : 'var(--anvaya-border)'}`,
                background: 'var(--anvaya-surface)',
                color: 'var(--anvaya-ink)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <strong>Option B — Brownfield White-Space Hall Fit-Out</strong>
              <div style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                Skips outer container shells; retains in-row CDUs, RDHX/In-Row air cooling, and outdoor heat-rejection skids for an existing customer building.
              </div>
            </button>
          </div>

          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="mono-tag">POD CLASS SELECTED</div>
              <strong style={{ fontSize: 14.5 }}>
                {!mdcEnabled
                  ? 'Existing Hall MEP Skid'
                  : hasDlc
                    ? `${mdc?.containerCount ?? 1}x 1.0 MW Hybrid DLC Pod`
                    : `${mdc?.containerCount ?? 1}x 0.5 MW Air/RDHX Pod`}
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                Floor Rating: {hasDlc ? '1,800 kg/rack' : '1,500 kg/rack'} (Peak {env.maxSingleRackWeightKg} kg)
              </div>
            </div>

            <div className="kpi-tile">
              <div className="mono-tag">CONVERGENT RACK BAY</div>
              <strong style={{ fontSize: 14.5 }}>
                {env.dlcRacks} DLC + {env.airRacks} Air = {env.totalRacks} Racks
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                Air Rack Density: {env.airKwPerRack} kW/rack
              </div>
            </div>

            <div className="kpi-tile">
              <div className="mono-tag">HEAT SPLIT (DLC / AIR)</div>
              <strong style={{ fontSize: 14.5 }}>
                {env.dlcHeatKw} kW Liquid / {env.airHeatKw} kW Air
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                Total IT Load: {env.totalItLoadKw} kW
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: CLIMATE & WET-BULB THERMAL REJECTION */}
      {stepIdx === 1 && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="form-grid-2">
            <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
              <strong>Site ASHRAE Climate Baseline</strong>
              <select
                className="shell-input"
                value={deal.brief.siteCity}
                onChange={(e) =>
                  onUpdateMdc((d) => {
                    d.brief.siteCity = e.target.value;
                    return d;
                  })
                }
              >
                {catalog.facility.siteBaselines.map((s) => (
                  <option key={s.city} value={s.city}>
                    {s.city} ({s.designDryBulbC}°C DB / {s.designWetBulbC}°C WB · {s.seismicZoneIS1893})
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: 'grid', gap: 4, fontSize: 12.5 }}>
              <strong>Thermal Rejection Strategy</strong>
              <select
                className="shell-input"
                value={deal.brief.coolingStrategy}
                onChange={(e) =>
                  onUpdateMdc((d) => {
                    d.brief.coolingStrategy = e.target.value as CoolingStrategyChoice;
                    return d;
                  })
                }
              >
                <option value="auto">Auto-Engineer from Wet-Bulb &amp; Rack kW</option>
                <option value="pure_air">Room Hot/Cold Aisle Air (≤ 12 kW/rack)</option>
                <option value="in_row">Close-Coupled In-Row Precision Cooling</option>
                <option value="rdhx">Active Rear-Door Heat Exchanger (RDHX)</option>
                <option value="adiabatic_only">DLC + Adiabatic Dry Cooler Only</option>
                <option value="adiabatic_trim_chiller">DLC + Adiabatic + Peak-Summer Trim Chiller</option>
                <option value="full_mechanical_chiller">DLC + Full Mechanical Chiller Plant</option>
              </select>
            </label>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--anvaya-surface)',
              border: '1px solid var(--anvaya-border)',
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            <strong>ASHRAE Wet-Bulb Physics Check ({mdc?.cityMatched}):</strong> Design Dry-Bulb{' '}
            <strong>{mdc?.designDryBulbC}°C</strong> &middot; Design Wet-Bulb{' '}
            <strong>{mdc?.designWetBulbC}°C</strong> → Adiabatic coolant supply floor (
            <code>WB + 6°C</code>) = <strong>{adiabaticSupplyFloorC}°C</strong> vs. GPU manifold target{' '}
            <strong>{targetCoolantC}°C</strong>.{' '}
            {hasDlc ? (
              mdc?.thermalSqueezeDetected ? (
                <span style={{ color: 'var(--anvaya-accent)', fontWeight: 600 }}>
                  Wet-bulb squeeze detected (+{adiabaticSupplyFloorC - targetCoolantC}°C above manifold limit) — Peak-Summer Trim Chiller inserted to prevent summer GPU throttling.
                </span>
              ) : (
                <span style={{ color: 'var(--status-ok)', fontWeight: 600 }}>
                  Clear margin ({targetCoolantC - adiabaticSupplyFloorC}°C headroom) — year-round adiabatic free-cooling supported.
                </span>
              )
            ) : (
              <span>
                Air-only cluster ({env.airKwPerRack} kW/rack) → using{' '}
                <strong>{mdc?.airCoolingMethod.toUpperCase()}</strong>.
              </span>
            )}
          </div>

          <PowerThermalWaterfallChart deal={deal} />
        </div>
      )}

      {/* STEP 3: POWER, HYDRONICS & REDUNDANCY */}
      {stepIdx === 2 && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 12.5 }}>MEP &amp; Power Redundancy Topology:</strong>
            {(['N', 'N+1', '2N'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                className={'shell-btn ' + (deal.brief.redundancyTier === tier ? 'accent' : '')}
                onClick={() =>
                  onUpdateMdc((d) => {
                    d.brief.redundancyTier = tier;
                    return d;
                  })
                }
              >
                {tier}
              </button>
            ))}
            <span className="mono-tag">{redundancyFactor}</span>
          </div>

          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="mono-tag">LIQUID HYDRONIC LOOP</div>
              <strong style={{ fontSize: 14 }}>
                {hasDlc ? `${cduCount}x 1.2 MW In-Row CDU` : 'Not Required (Air Cluster)'}
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                {hasDlc ? 'SS316L Sanitary Manifolds + Leak Rope' : 'Zero liquid manifolds'}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag">CRITICAL POWER CHAIN</div>
              <strong style={{ fontSize: 14 }}>
                {mdc?.totalFacilityPowerKw ?? 0} kW Grid Feed
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                HT Transformer → Modular LFP UPS ({deal.brief.redundancyTier}) → Overhead Busway
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag">SAFETY &amp; TELEMETRY</div>
              <strong style={{ fontSize: 14 }}>VESDA + Clean-Agent + DCIM</strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                SNMP/Modbus BMS hooks + Dew-Point Radiant Guard
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: SHELL, SEISMIC & CIVIL ENGINEERING */}
      {stepIdx === 3 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="mono-tag">SEISMIC DESIGN ZONE</div>
              <strong style={{ fontSize: 15 }}>{mdc?.seismicZone}</strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                Max Single Rack Mass: {env.maxSingleRackWeightKg} kg
              </div>
            </div>
            <div className="kpi-tile">
              <div className="mono-tag">ENVIRONMENTAL PROFILE</div>
              <strong style={{ fontSize: 14 }}>
                {(mdc?.monsoonProfile || 'standard').replace(/_/g, ' ')}
              </strong>
              <div className="mono-tag" style={{ fontSize: 10, marginTop: 3 }}>
                Plinth, Filtration &amp; Fin Coating Spec
              </div>
            </div>
          </div>

          <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12.8, lineHeight: 1.55 }}>
            {(mdc?.notes || []).map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
            <li>
              Approach road &amp; crane rigging envelope sized for{' '}
              {mdcEnabled ? '40ft High-Cube ISO heavy-bay module placement' : 'freight lift & raised-slab point loading'}.
            </li>
          </ul>
        </div>
      )}

      {/* STEP 5: 2D POD & YARD SCHEMATIC */}
      {stepIdx === 4 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span className="mono-tag">
              Estimated Total Compound / Yard Footprint: <strong>{yardFootprintSqm} sqm</strong>
            </span>
            <span className="mono-tag">
              Design PUE: <strong>{mdc?.estimatedPue ?? 1.25}</strong> (1.00 IT +{' '}
              {((mdc?.estimatedPue ?? 1.25) - 1).toFixed(2)} Cooling/Electrical)
            </span>
          </div>

          <svg
            viewBox="0 0 680 185"
            style={{
              width: '100%',
              height: 'auto',
              background: 'var(--anvaya-surface)',
              borderRadius: 8,
              border: '1px solid var(--anvaya-border)',
            }}
          >
            {/* IT Pod / Hall Zone */}
            <rect x="16" y="18" width="380" height="148" rx="8" fill="var(--anvaya-surface-muted)" stroke="var(--anvaya-accent)" strokeWidth="2" />
            <text x="28" y="38" fontSize="11.5" fontWeight="bold" fill="var(--anvaya-ink)">
              {mdcEnabled
                ? `IT MODULE BAY (${mdc?.containerCount ?? 1}x 40ft Heavy Shell)`
                : 'WHITE-SPACE IT HALL ENVELOPE'}
            </text>

            {/* Racks inside Pod */}
            {Array.from({ length: Math.min(8, Math.max(1, env.totalRacks)) }).map((_, idx) => {
              const isDlcRack = idx < env.dlcRacks;
              const rx = 28 + idx * 43;
              return (
                <g key={idx}>
                  <rect
                    x={rx}
                    y="54"
                    width="36"
                    height="64"
                    rx="4"
                    fill={isDlcRack ? '#0077B6' : '#4A6B5D'}
                  />
                  <text x={rx + 18} y="84" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#FFFFFF">
                    {isDlcRack ? 'DLC' : 'AIR'}
                  </text>
                  <text x={rx + 18} y="98" textAnchor="middle" fontSize="8" fill="#FFFFFF">
                    R{idx + 1}
                  </text>
                </g>
              );
            })}
            <text x="28" y="144" fontSize="10" fill="var(--anvaya-ink-muted)">
              Hot/Cold Containment · {hasDlc ? `${cduCount}x CDU Liquid Loop` : mdc?.airCoolingMethod.toUpperCase()} · Overhead Busway
            </text>

            {/* Outdoor Heat Rejection Yard */}
            <rect x="414" y="18" width="250" height="68" rx="8" fill="var(--anvaya-surface-muted)" stroke="#0077B6" strokeWidth="1.6" />
            <text x="539" y="42" textAnchor="middle" fontSize="11" fontWeight="bold" fill="var(--anvaya-ink)">
              HEAT REJECTION YARD ({deal.brief.redundancyTier})
            </text>
            <text x="539" y="61" textAnchor="middle" fontSize="10" fill="var(--anvaya-ink-muted)">
              {hasDlc
                ? mdc?.dlcHeatRejectionMethod.replace(/_/g, ' ').toUpperCase()
                : `${mdc?.airCoolingMethod.toUpperCase()} CONDENSERS`}
            </text>

            {/* Critical Power & UPS Skid */}
            <rect x="414" y="98" width="250" height="68" rx="8" fill="var(--anvaya-surface-muted)" stroke="#C29B38" strokeWidth="1.6" />
            <text x="539" y="122" textAnchor="middle" fontSize="11" fontWeight="bold" fill="var(--anvaya-ink)">
              ELECTRICAL &amp; LFP UPS SKID ({deal.brief.redundancyTier})
            </text>
            <text x="539" y="141" textAnchor="middle" fontSize="10" fill="var(--anvaya-ink-muted)">
              {mdc?.totalFacilityPowerKw ?? 0} kW HT Feed · Switchgear · Backup DG
            </text>
          </svg>
        </div>
      )}
    </div>
  );
};

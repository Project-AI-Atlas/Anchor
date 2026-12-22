import React, { useMemo, useState } from 'react';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  RACK_ARCHITECTURE_SPECS,
  type ComputeRackArchitectureId,
  type ComputeStorageDesignInput,
  type RuntimeOptimizationLadderConfig,
} from '../../workflow/computeStorageEngine';
import type { AiFactoryIntakeLedger } from '../../workflow/calculationLedger';
import type { StrategyWorkloadInput } from '../../workflow/strategyWorkloadEngine';

export interface ComputeStorageStudioProps {
  strategyPhysics: StrategyWorkloadInput;
  designInput: ComputeStorageDesignInput;
  intakeLedger?: AiFactoryIntakeLedger;
  onUpdateDesign: (patch: Partial<ComputeStorageDesignInput>) => void;
}

const ELEVATION_COLORS: Record<string, { bg: string; border: string; ink: string }> = {
  compute: { bg: 'rgba(216, 82, 43, 0.12)', border: '#D8522B', ink: '#7C2D12' },
  switch: { bg: 'rgba(2, 132, 199, 0.12)', border: '#0284C7', ink: '#0C4A6E' },
  storage: { bg: 'rgba(194, 155, 56, 0.16)', border: '#C29B38', ink: '#713F12' },
  cdu_power: { bg: 'rgba(92, 64, 51, 0.14)', border: '#5C4033', ink: '#3E2723' },
  spare: { bg: 'rgba(148, 163, 184, 0.14)', border: '#94A3B8', ink: '#475569' },
};

export const ComputeStorageStudio: React.FC<ComputeStorageStudioProps> = ({
  strategyPhysics,
  designInput,
  intakeLedger,
  onUpdateDesign,
}) => {
  const safeInput = designInput ?? createDefaultComputeStorageInput(strategyPhysics);
  const res = useMemo(
    () => evaluateComputeStorageDesign(strategyPhysics, safeInput, intakeLedger),
    [strategyPhysics, safeInput, intakeLedger]
  );

  const [selectedBlockIdx, setSelectedBlockIdx] = useState<number>(0);
  const activeBlock =
    res.computeBlocks[Math.min(selectedBlockIdx, Math.max(0, res.computeBlocks.length - 1))] ??
    res.computeBlocks[0];

  function toggleRung(key: keyof RuntimeOptimizationLadderConfig): void {
    if (key === 'continuousBatching') return;
    onUpdateDesign({
      runtimeLadder: {
        ...safeInput.runtimeLadder,
        [key]: !safeInput.runtimeLadder[key],
      },
    });
  }

  return (
    <div className="strategy-studio-canvas">
      {/* 1. CONTROL STRIP: Rack Architecture + Resiliency Spares + G4 Bandwidth */}
      <div className="studio-control-strip">
        {!res.isEdgeFleet ? (
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="mono-tag" style={{ fontSize: 10, opacity: 0.72 }}>PRIMARY RACK:</span>
            {(
              [
                'flagship_265kw_w40_cdu',
                'nvl72_135kw_liquid',
                'rdhx_65kw_modular',
              ] as ComputeRackArchitectureId[]
            ).map((archId) => (
              <button
                key={archId}
                type="button"
                className={'shell-btn ' + (safeInput.rackArchitecture === archId ? 'accent' : '')}
                style={{ padding: '4px 9px', fontSize: 11 }}
                onClick={() => onUpdateDesign({ rackArchitecture: archId })}
              >
                {RACK_ARCHITECTURE_SPECS[archId].shortBadge}
              </button>
            ))}
          </div>
        ) : (
          <span className="mono-tag" style={{ fontSize: 10.5, fontWeight: 700, color: '#0284C7' }}>
            EDGE FLEET MODE · 18U MIL-STD-810H SEALED DX PODS
          </span>
        )}

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
            <span>N+k Spares:</span>
            <select
              className="shell-input"
              style={{ width: 'auto', padding: '3px 7px', fontSize: 11 }}
              value={safeInput.spareReservePct}
              onChange={(e) => onUpdateDesign({ spareReservePct: Number(e.target.value) })}
            >
              <option value={0}>0% (N Baseline)</option>
              <option value={5}>+5% Hot Spares</option>
              <option value={10}>+10% High-Resiliency</option>
            </select>
          </label>

          {!res.isEdgeFleet && (
            <label className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
              <span>G4 BW/GPU:</span>
              <select
                className="shell-input"
                style={{ width: 'auto', padding: '3px 7px', fontSize: 11 }}
                value={safeInput.g4BandwidthGbPerGpu}
                onChange={(e) => onUpdateDesign({ g4BandwidthGbPerGpu: Number(e.target.value) })}
              >
                <option value={1.0}>1.0 GB/s (Inference)</option>
                <option value={1.8}>1.8 GB/s (Balanced)</option>
                <option value={3.0}>3.0 GB/s (Heavy Training)</option>
              </select>
            </label>
          )}
        </div>
      </div>

      {/* 2. FOUR HEADLINE WAVE B1 KPIs */}
      <div className="studio-kpi-strip">
        <div className="studio-kpi-box">
          <span className="mono-tag">PROVISIONED COMPUTE</span>
          <strong>{res.finalProvisionedAccelerators.toLocaleString()} Accelerators</strong>
          <span className="mono-tag" style={{ fontSize: 9.6, color: res.acceleratorsSavedByRuntime > 0 ? '#166534' : 'var(--anvaya-ink-muted)' }}>
            {res.acceleratorsSavedByRuntime > 0
              ? `Saved ${res.acceleratorsSavedByRuntime} via Runtime · +${res.spareAcceleratorsAdded} Spares`
              : `+${res.spareAcceleratorsAdded} Spare Reserve Included`}
          </span>
        </div>

        <div className="studio-kpi-box">
          <span className="mono-tag">PHYSICAL RACK &amp; POWER</span>
          <strong>
            {res.totalRacksCombined} Racks · {res.totalCombinedItKw.toLocaleString()} kW IT
          </strong>
          <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.78 }}>
            {res.totalComputeRacks} Compute + {res.totalStorageRacks} Storage · Max {res.maxRackPointLoadKg} kg
          </span>
        </div>

        <div className="studio-kpi-box">
          <span className="mono-tag">6-RUNG RUNTIME LIFT</span>
          <strong>
            {res.effectiveThroughputMultiplier}× Yield · -{res.effectiveHbmSavingsPct}% HBM
          </strong>
          <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.78 }}>
            {res.runtimeRungs.filter((r) => r.enabled).length} of 6 rungs active
          </span>
        </div>

        <div className="studio-kpi-box">
          <span className="mono-tag">WAVE B2 FABRIC INJECTION</span>
          <strong>
            {(res.totalComputeNicPorts + res.totalStorageRdmaPorts).toLocaleString()} Total Ports
          </strong>
          <span className="mono-tag" style={{ fontSize: 9.6, color: 'var(--anvaya-accent)' }}>
            {res.totalComputeNicPorts.toLocaleString()} Compute NICs + {res.totalStorageRdmaPorts} Storage RDMA
          </span>
        </div>
      </div>

      {/* 3. VISUAL SPLIT: RACK BLOCKS & U-ELEVATION MAP + 6-RUNG RUNTIME LADDER */}
      <div className="b2-dual-grid">
        {/* LEFT: Compute Rack Blocks + Interactive U-Elevation Map */}
        <div className="visual-panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 13.5 }}>Role 6a · Physical Rack Packing &amp; U-Elevation Blueprint</strong>
            <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.75 }}>
              Click any block to inspect rack elevation
            </span>
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            {res.computeBlocks.map((blk, idx) => {
              const isSel = activeBlock?.blockId === blk.blockId;
              return (
                <button
                  key={blk.blockId}
                  type="button"
                  onClick={() => setSelectedBlockIdx(idx)}
                  className={'rack-block-row ' + (isSel ? 'selected' : '')}
                >
                  <div style={{ textAlign: 'left', minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.2 }}>{blk.title}</div>
                    <div className="mono-tag" style={{ fontSize: 9.6, opacity: 0.78 }}>
                      {blk.coolingClass} · {blk.rackCount} rack{blk.rackCount > 1 ? 's' : ''} ({blk.fractionalFillPct}% fill) · {blk.weightPerRackKg} kg
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="mono-tag" style={{ fontWeight: 700, fontSize: 11 }}>
                      {blk.totalItPowerKw} kW IT
                    </div>
                    <div className="mono-tag" style={{ fontSize: 9.5, opacity: 0.76 }}>
                      {blk.nicPortsTotal} NICs
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {activeBlock && (
            <div style={{ display: 'grid', gap: 5, paddingTop: 6, borderTop: '1px dashed var(--anvaya-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mono-tag" style={{ fontWeight: 700, fontSize: 10 }}>
                  RACK ELEVATION ({activeBlock.uUsedPerRack}U / {activeBlock.uTotalPerRack}U · {activeBlock.itPowerPerRackKw} kW/rack)
                </span>
                <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.75 }}>
                  {activeBlock.nicSpeedLabel}
                </span>
              </div>
              <div className="rack-elevation-diagram">
                {activeBlock.elevationTemplate.map((slot) => {
                  const st = ELEVATION_COLORS[slot.subsystem] || ELEVATION_COLORS.compute;
                  return (
                    <div
                      key={slot.uRange}
                      className="rack-u-slot"
                      style={{
                        background: st.bg,
                        borderLeft: `3px solid ${st.border}`,
                        color: st.ink,
                      }}
                    >
                      <span className="mono-tag" style={{ fontWeight: 700, fontSize: 9.6, minWidth: 56 }}>
                        {slot.uRange}
                      </span>
                      <span style={{ flex: 1, fontSize: 11.4, fontWeight: 600 }}>{slot.label}</span>
                      <span className="mono-tag" style={{ fontSize: 9.6 }}>
                        {slot.powerKw > 0 ? `${slot.powerKw} kW` : 'Passive'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: 6-Rung Runtime Optimization Ladder */}
        <div className="visual-panel-card">
          <div>
            <strong style={{ fontSize: 13.5 }}>Role 5 · 6-Rung Runtime Optimization Ladder</strong>
            <div style={{ fontSize: 11.2, opacity: 0.76 }}>
              Toggle runtime capabilities to measure real GPU CapEx avoidance (Demand-Up) or tok/W yield lift (AI Factory).
            </div>
          </div>

          <div style={{ display: 'grid', gap: 6 }}>
            {res.runtimeRungs.map((r) => (
              <label
                key={r.key}
                className={'runtime-rung-row ' + (r.enabled ? 'is-on' : 'is-off')}
                style={{ cursor: r.rung === 1 || res.isEdgeFleet ? 'default' : 'pointer' }}
              >
                <input
                  type="checkbox"
                  checked={r.enabled}
                  disabled={r.rung === 1 || res.isEdgeFleet}
                  onChange={() => toggleRung(r.key)}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                    <strong style={{ fontSize: 12 }}>
                      R{r.rung}. {r.title}
                    </strong>
                    <span className="mono-tag" style={{ fontSize: 9.6, color: r.enabled ? '#166534' : 'var(--anvaya-ink-muted)', fontWeight: 700 }}>
                      {r.throughputLiftPct > 0 ? `+${r.throughputLiftPct}% Tput` : 'Base'}
                      {r.vramReductionPct > 0 ? ` · -${r.vramReductionPct}% HBM` : ''}
                    </span>
                  </div>
                  <div style={{ fontSize: 10.8, opacity: 0.76, marginTop: 1 }}>{r.note}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* 4. 5-TIER STORAGE ARCHITECTURE TABLE (G1 -> G5 + RDMA PORT INJECTION) */}
      <div className="visual-panel-card" style={{ overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 13.5 }}>Role 5 · 5-Tier Storage Matrix &amp; RDMA Port Injection</strong>
          <span className="mono-tag" style={{ fontSize: 10, color: 'var(--anvaya-accent)' }}>
            {res.networkHandoffContract}
          </span>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Tier</th>
              <th>Storage Layer &amp; Media</th>
              <th>Usable / Raw</th>
              <th>Bandwidth</th>
              <th>Endurance</th>
              <th>RDMA Ports</th>
              <th>Racks / kW</th>
            </tr>
          </thead>
          <tbody>
            {res.storageTiers.map((t) => (
              <tr key={t.tierCode} style={{ opacity: t.usableTb === 0 ? 0.55 : 1 }}>
                <td className="mono-tag" style={{ fontWeight: 700 }}>{t.tierCode}</td>
                <td>
                  <strong>{t.tierName}</strong>
                  <div style={{ fontSize: 10.8, opacity: 0.76 }}>{t.mediaTech}</div>
                </td>
                <td className="mono-tag">
                  {t.usableTb.toLocaleString()} / {t.rawTb.toLocaleString()} TB
                </td>
                <td className="mono-tag">{t.aggregateBandwidthGbs.toLocaleString()} GB/s</td>
                <td style={{ fontSize: 11.2 }}>{t.enduranceSpec}</td>
                <td className="mono-tag" style={{ fontWeight: 700 }}>
                  {t.rdmaPortsRequired > 0 ? `${t.rdmaPortsRequired} × 400G` : 'Local'}
                </td>
                <td className="mono-tag">
                  {t.rackCount > 0 ? `${t.rackCount}R · ${t.powerKw} kW` : 'In-Node'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

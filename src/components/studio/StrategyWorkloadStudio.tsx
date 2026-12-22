import React, { useMemo } from 'react';
import type { SizingDirectionMode } from '../../workflow/pursuitTypes';
import {
  evaluateStrategyWorkloadPhysics,
  MODEL_SELECTOR_PROFILES,
  type ModelProfileId,
  type StrategyWorkloadInput,
} from '../../workflow/strategyWorkloadEngine';

export interface StrategyWorkloadStudioProps {
  physics: StrategyWorkloadInput;
  onUpdatePhysics: (patch: Partial<StrategyWorkloadInput>) => void;
  compactMode?: boolean;
  isBlankUnconfigured?: boolean;
}

const POOL_BAR_COLORS: Record<string, string> = {
  pool_rack_scale_liquid_hbm: '#D8522B',
  pool_modular_hbm: '#5C4033',
  pool_pcie_gddr7_inference: '#C29B38',
  pool_rugged_simd_edge: '#0284C7',
  pool_smp_and_agentic_cpu: '#475569',
};

export const StrategyWorkloadStudio: React.FC<StrategyWorkloadStudioProps> = ({
  physics,
  onUpdatePhysics,
  compactMode = false,
  isBlankUnconfigured = false,
}) => {
  const result = useMemo(() => evaluateStrategyWorkloadPhysics(physics), [physics]);
  const ms = result.normalizedModelSelector;
  const aas = result.normalizedAasMix;

  const isEdgeFleet = result.sizingDirection === 'fleet_unit_x_sites';
  const isAif = result.sizingDirection === 'top_down_envelope';

  function handleSwitchDirection(mode: SizingDirectionMode): void {
    if (mode === 'fleet_unit_x_sites') {
      onUpdatePhysics({
        sizingDirection: 'fleet_unit_x_sites',
        workloadRegime: 'classical_ml_realtime',
        spatialTopology: 'mobile_relocatable_fleet',
      });
    } else if (mode === 'top_down_envelope') {
      onUpdatePhysics({
        sizingDirection: 'top_down_envelope',
        workloadRegime: 'multi_tenant_aas',
        spatialTopology: 'single_campus',
      });
    } else {
      onUpdatePhysics({
        sizingDirection: 'bottom_up_demand',
        workloadRegime: 'agentic_multistep',
        spatialTopology: 'single_campus',
      });
    }
  }

  function updateModelProfileWeight(id: ModelProfileId, nextVal: number): void {
    const clean = Math.max(0, Math.min(100, Math.round(nextVal)));
    const cur = { ...physics.modelSelector };
    if (id === 'fast_structured') cur.fastStructuredPct = clean;
    if (id === 'conversational_rag') cur.conversationalRagPct = clean;
    if (id === 'long_context_audit') cur.longContextAuditPct = clean;
    if (id === 'deep_reasoning_agentic') cur.deepReasoningAgenticPct = clean;
    onUpdatePhysics({ modelSelector: cur });
  }

  const profilePctMap: Record<ModelProfileId, number> = {
    fast_structured: ms.fastStructuredPct,
    conversational_rag: ms.conversationalRagPct,
    long_context_audit: ms.longContextAuditPct,
    deep_reasoning_agentic: ms.deepReasoningAgenticPct,
  };

  const totalPoolKw = Math.max(1, result.totalEstimatedItKw);

  return (
    <div className="strategy-studio-canvas">
      <div className="studio-control-strip">
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="mono-tag" style={{ fontSize: 10, opacity: 0.72 }}>SIZING PATH:</span>
          {(
            [
              { id: 'bottom_up_demand', label: 'Demand-Up (Mission / SDC)' },
              { id: 'top_down_envelope', label: 'Envelope-Down (AI Factory)' },
              { id: 'fleet_unit_x_sites', label: 'Fleet Pods (Classical ML)' },
            ] as Array<{ id: SizingDirectionMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              className={'shell-btn ' + (result.sizingDirection === m.id ? 'accent' : '')}
              style={{ padding: '4px 10px', fontSize: 11.2 }}
              onClick={() => handleSwitchDirection(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
            <span>Horizon:</span>
            <select
              className="shell-input"
              style={{ width: 'auto', padding: '3px 7px', fontSize: 11.2 }}
              value={physics.contractHorizonYears}
              onChange={(e) => onUpdatePhysics({ contractHorizonYears: Number(e.target.value) })}
            >
              {[3, 4, 5, 7, 10].map((yr) => (
                <option key={yr} value={yr}>
                  {yr} Years
                </option>
              ))}
            </select>
          </label>

          {!isEdgeFleet && !isAif && (
            <label className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
              <span>Peak Sessions:</span>
              <input
                type="number"
                min={20}
                max={20000}
                step={25}
                className="shell-input"
                style={{ width: 82, padding: '3px 7px', fontSize: 11.5 }}
                value={physics.totalPeakConcurrentSessions}
                onChange={(e) =>
                  onUpdatePhysics({
                    totalPeakConcurrentSessions: Math.max(20, Number(e.target.value) || 200),
                  })
                }
              />
            </label>
          )}

          {isAif && (
            <label className="mono-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
              <span>IT Envelope (MW):</span>
              <input
                type="number"
                min={1}
                max={200}
                step={0.5}
                className="shell-input"
                style={{ width: 72, padding: '3px 7px', fontSize: 11.5 }}
                value={physics.targetItEnvelopeMw}
                onChange={(e) =>
                  onUpdatePhysics({
                    targetItEnvelopeMw: Math.max(1, Number(e.target.value) || 5),
                  })
                }
              />
            </label>
          )}
        </div>
      </div>

      {isBlankUnconfigured ? (
        <div
          className="visual-panel-card"
          style={{
            borderStyle: 'dashed',
            borderColor: 'var(--anvaya-accent)',
            background: 'rgba(216, 82, 43, 0.04)',
          }}
        >
          <strong style={{ fontSize: 13.8 }}>
            Clean Blank Deal — Awaiting Your Sizing Inputs
          </strong>
          <div style={{ fontSize: 12.2, lineHeight: 1.5, opacity: 0.85 }}>
            No assumed GPU counts, MW envelopes, or rack totals are calculated yet. Speak or type your customer mandate on the left (for example: <em>&ldquo;10 MW commercial AI factory, 50% bare metal, 30% MaaS, 20% agentic over 5 years&rdquo;</em>), or pick one of the 3 Sizing Paths above to calculate live hardware pools.
          </div>
          <div className="studio-kpi-strip">
            <div className="studio-kpi-box">
              <span className="mono-tag">MULTI-POOL COMPUTE</span>
              <strong>—</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.7 }}>Awaiting input</span>
            </div>
            <div className="studio-kpi-box">
              <span className="mono-tag">POWER ENVELOPE</span>
              <strong>—</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.7 }}>Awaiting input</span>
            </div>
            <div className="studio-kpi-box">
              <span className="mono-tag">THROUGHPUT / SLA</span>
              <strong>—</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.7 }}>Awaiting input</span>
            </div>
            <div className="studio-kpi-box">
              <span className="mono-tag">KV-CACHE &amp; STORAGE</span>
              <strong>—</strong>
              <span className="mono-tag" style={{ fontSize: 9.6, opacity: 0.7 }}>Awaiting input</span>
            </div>
          </div>
        </div>
      ) : (
        <>
      <div className="studio-kpi-strip">
        <div className="studio-kpi-box">
          <span className="mono-tag">MULTI-POOL COMPUTE</span>
          <strong>{result.totalAccelerators.toLocaleString()} Accelerators</strong>
          <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.78 }}>
            {result.pools.length} specialized pool{result.pools.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="studio-kpi-box">
          <span className="mono-tag">POWER ENVELOPE</span>
          <strong>{result.totalEstimatedItKw.toLocaleString()} kW IT</strong>
          <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.78 }}>
            ~{result.totalFacilityGridMwEst} MW est. grid draw
          </span>
        </div>

        <div className="studio-kpi-box">
          <span className="mono-tag">{result.throughputLabel}</span>
          <strong style={{ fontSize: 14 }}>{result.throughputValue}</strong>
          <span className="mono-tag" style={{ fontSize: 9.5, color: 'var(--anvaya-accent)' }}>
            {result.throughputHonestyBadge.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="studio-kpi-box">
          <span className="mono-tag">
            {isEdgeFleet ? 'OFFLINE RING BUFFER' : 'KV-CACHE & OFFLOAD'}
          </span>
          <strong>
            {isEdgeFleet
              ? `${result.recommendedG4CorpusStorageTb.toLocaleString()} TB Fleet NVMe`
              : `${result.totalResidentKvCacheGb.toLocaleString()} GB KV`}
          </strong>
          <span className="mono-tag" style={{ fontSize: 9.8, opacity: 0.78 }}>
            {isEdgeFleet
              ? `${physics.edgeFleet.offlineRingBufferHours}h disconnected autonomy`
              : result.requiresWarmKvOffloadTier
                ? `G3.5 Offload: ${result.recommendedG35KvStorageTb} TB (${result.agenticKvAmplificationFactor}x amp)`
                : 'Fits in local HBM / DDR5'}
          </span>
        </div>
      </div>

      {isEdgeFleet ? (
        <div className="visual-panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <strong style={{ fontSize: 13.5 }}>
              Real-Time Classical-ML Container Fleet Parameters (Zero LLM Overhead)
            </strong>
            <span className="mono-tag" style={{ fontSize: 10, color: '#0284C7' }}>
              {physics.edgeFleet.ambientTempRangeLabel}
            </span>
          </div>

          <div className="edge-params-grid">
            <label className="slider-metric-item">
              <div className="slider-head">
                <span>Fleet Containers</span>
                <strong>{physics.edgeFleet.fleetContainerCount} Pods</strong>
              </div>
              <input
                type="range"
                min={5}
                max={250}
                step={5}
                value={physics.edgeFleet.fleetContainerCount}
                onChange={(e) =>
                  onUpdatePhysics({
                    edgeFleet: { ...physics.edgeFleet, fleetContainerCount: Number(e.target.value) },
                  })
                }
              />
            </label>

            <label className="slider-metric-item">
              <div className="slider-head">
                <span>p99.9 Latency Ceiling</span>
                <strong>{physics.edgeFleet.latencyCeilingMs} ms</strong>
              </div>
              <input
                type="range"
                min={0.4}
                max={10}
                step={0.1}
                value={physics.edgeFleet.latencyCeilingMs}
                onChange={(e) =>
                  onUpdatePhysics({
                    edgeFleet: { ...physics.edgeFleet, latencyCeilingMs: Number(e.target.value) },
                  })
                }
              />
            </label>

            <label className="slider-metric-item">
              <div className="slider-head">
                <span>Sensor Ingress / Pod</span>
                <strong>{physics.edgeFleet.sensorIngressGbpsPerPod} Gbps</strong>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={physics.edgeFleet.sensorIngressGbpsPerPod}
                onChange={(e) =>
                  onUpdatePhysics({
                    edgeFleet: { ...physics.edgeFleet, sensorIngressGbpsPerPod: Number(e.target.value) },
                  })
                }
              />
            </label>

            <label className="slider-metric-item">
              <div className="slider-head">
                <span>Offline Ring Buffer</span>
                <strong>{physics.edgeFleet.offlineRingBufferHours} hrs</strong>
              </div>
              <input
                type="range"
                min={12}
                max={168}
                step={12}
                value={physics.edgeFleet.offlineRingBufferHours}
                onChange={(e) =>
                  onUpdatePhysics({
                    edgeFleet: { ...physics.edgeFleet, offlineRingBufferHours: Number(e.target.value) },
                  })
                }
              />
            </label>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {isAif && (
            <div className="visual-panel-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong style={{ fontSize: 13.5 }}>
                  AI Factory Service Catalog Split (aaS Allocation Across {physics.targetItEnvelopeMw} MW)
                </strong>
                <span className="mono-tag" style={{ fontSize: 10 }}>
                  BM {aas.bareMetalGpuAasPct}% · FT {aas.fineTuningAasPct}% · MaaS {aas.serverlessMaasPct}% · Agentic {aas.agenticRagAasPct}%
                </span>
              </div>
              <div className="stacked-share-bar">
                <div style={{ width: `${aas.bareMetalGpuAasPct}%`, background: '#1C1E21' }} title="Bare-Metal GPUaaS" />
                <div style={{ width: `${aas.fineTuningAasPct}%`, background: '#5C4033' }} title="Fine-Tuning-aaS" />
                <div style={{ width: `${aas.serverlessMaasPct}%`, background: '#D8522B' }} title="Serverless MaaS" />
                <div style={{ width: `${aas.agenticRagAasPct}%`, background: '#C29B38' }} title="Agentic & RAG-aaS" />
              </div>
              <div className="edge-params-grid">
                {(
                  [
                    { key: 'bareMetalGpuAasPct', label: 'Bare-Metal GPUaaS', val: aas.bareMetalGpuAasPct },
                    { key: 'fineTuningAasPct', label: 'Fine-Tuning-aaS', val: aas.fineTuningAasPct },
                    { key: 'serverlessMaasPct', label: 'Serverless MaaS', val: aas.serverlessMaasPct },
                    { key: 'agenticRagAasPct', label: 'Agentic & RAG-aaS', val: aas.agenticRagAasPct },
                  ] as const
                ).map((item) => (
                  <label key={item.key} className="slider-metric-item">
                    <div className="slider-head">
                      <span>{item.label}</span>
                      <strong>{item.val}%</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={item.val}
                      onChange={(e) =>
                        onUpdatePhysics({
                          aasMix: { ...physics.aasMix, [item.key]: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* INTERACTIVE MODEL SELECTOR */}
          <div className="visual-panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>Model Selector — Workload Mix &amp; Hardware Impact</strong>
                <div style={{ fontSize: 11.4, opacity: 0.76 }}>
                  Adjust how workload demand distributes across execution profiles; GPU tiers, HBM, and KV offload recalculate immediately.
                </div>
              </div>
              {!isAif && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={physics.requiresCoherentSmpMemory}
                    onChange={(e) =>
                      onUpdatePhysics({ requiresCoherentSmpMemory: e.target.checked })
                    }
                  />
                  <span>Include Coherent SMP (64 TB RAM)</span>
                </label>
              )}
            </div>

            <div className="model-selector-grid">
              {MODEL_SELECTOR_PROFILES.map((prof) => {
                const pct = profilePctMap[prof.id];
                return (
                  <div
                    key={prof.id}
                    className={'model-profile-tile ' + (pct > 0 ? 'is-active' : 'is-zero')}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <div>
                        <strong style={{ fontSize: 12.6 }}>{prof.title}</strong>
                        <div className="mono-tag" style={{ fontSize: 9.4, opacity: 0.72, marginTop: 1 }}>
                          {prof.horizonTag} &middot; {prof.regimeTag}
                        </div>
                      </div>
                      <span
                        className="mono-tag"
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: pct > 0 ? 'var(--anvaya-accent)' : 'var(--anvaya-ink-muted)',
                        }}
                      >
                        {pct}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={pct}
                      onChange={(e) => updateModelProfileWeight(prof.id, Number(e.target.value))}
                      style={{ width: '100%' }}
                    />

                    {!compactMode && (
                      <div style={{ fontSize: 11, lineHeight: 1.38, opacity: 0.82 }}>
                        <div><strong>Models:</strong> {prof.typicalModels}</div>
                        <div style={{ marginTop: 2 }}><strong>Target Tier:</strong> {prof.optimalHardware}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!isAif && !compactMode && (
              <div className="edge-params-grid" style={{ paddingTop: 6, borderTop: '1px dashed var(--anvaya-border)' }}>
                <label className="slider-metric-item">
                  <div className="slider-head">
                    <span>Agentic Steps / Task</span>
                    <strong>{physics.avgAgentStepsPerTask} steps</strong>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={40}
                    step={1}
                    value={physics.avgAgentStepsPerTask}
                    onChange={(e) => onUpdatePhysics({ avgAgentStepsPerTask: Number(e.target.value) })}
                  />
                </label>

                <label className="slider-metric-item">
                  <div className="slider-head">
                    <span>Tool-Wait Dwell (KV Pinning)</span>
                    <strong>{physics.toolWaitDwellSec} sec</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={1}
                    value={physics.toolWaitDwellSec}
                    onChange={(e) => onUpdatePhysics({ toolWaitDwellSec: Number(e.target.value) })}
                  />
                </label>

                <label className="slider-metric-item">
                  <div className="slider-head">
                    <span>Sovereign Corpus Size</span>
                    <strong>{physics.corpusSizeTb} TB</strong>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={2000}
                    step={20}
                    value={physics.corpusSizeTb}
                    onChange={(e) => onUpdatePhysics({ corpusSizeTb: Number(e.target.value) })}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="visual-panel-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: 13.5 }}>
            Derived Multi-Pool Compute Mandate (Fed to Wave B1 Compute &amp; Storage)
          </strong>
          <span className="mono-tag" style={{ fontSize: 10, opacity: 0.78 }}>
            {result.requiresDisaggregatedPrefillDecode ? 'Disaggregated Prefill/Decode Required' : 'Unified Serving Pool'}
          </span>
        </div>

        <div className="stacked-share-bar">
          {result.pools.map((p) => (
            <div
              key={p.poolId}
              style={{
                width: `${Math.max(4, Math.round((p.estimatedItPowerKw / totalPoolKw) * 100))}%`,
                background: POOL_BAR_COLORS[p.poolId] || '#1C1E21',
              }}
              title={`${p.poolLabel}: ${p.estimatedItPowerKw} kW`}
            />
          ))}
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          {result.pools.map((p) => (
            <div key={p.poolId} className="pool-mandate-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    background: POOL_BAR_COLORS[p.poolId] || '#1C1E21',
                    flexShrink: 0,
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 12.2 }}>{p.poolLabel}</div>
                  <div style={{ fontSize: 11, opacity: 0.78 }}>{p.targetHardwareClass}</div>
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div className="mono-tag" style={{ fontWeight: 700, fontSize: 11.2 }}>
                  {p.unitCount.toLocaleString()} {p.unitLabel}
                </div>
                <div className="mono-tag" style={{ fontSize: 10, opacity: 0.76 }}>
                  {p.estimatedItPowerKw} kW · {p.estimatedHbmOrRamTb} TB Mem
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ fontSize: 11.6, opacity: 0.84, paddingTop: 4, borderTop: '1px dashed var(--anvaya-border)' }}>
          <strong>Key Trade-Off:</strong> {result.primaryTradeOff}
        </div>
      </div>
        </>
      )}
    </div>
  );
};

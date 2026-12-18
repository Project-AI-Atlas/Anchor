import React from 'react';
import type { TopologyComparisonRow } from '../engines/networkEngine';
import { formatMoneyInCurrency } from '../infra/formatters';
import type { MemoryEntry } from '../platform/memory/scopedMemory';
import type {
  AnchorProject,
  DisplayCurrencyCode,
  MasterCatalog,
  PlaybookFile,
} from '../types/anchorProject';
import {
  PowerThermalWaterfallChart,
  ThroughputLatencyComparisonChart,
  TopologyTradeoffChart,
} from './ArchitectureCharts';

export interface SolutionWalkthroughPanelProps {
  deal: AnchorProject;
  catalog: MasterCatalog;
  topologyRows: TopologyComparisonRow[];
  memoryEntries: MemoryEntry[];
  playbooks: PlaybookFile[];
  showDeepMath: boolean;
  onToggleDeepMath: (show: boolean) => void;
  focusedStep: number;
  onSelectStep: (step: number) => void;
  financialsUnlocked: boolean;
  financialAudienceMode: 'client_indicative' | 'internal_deal_desk';
  currency: DisplayCurrencyCode;
  fxRate: number;
}

const WALKTHROUGH_STEPS = [
  'All Steps',
  '1. Compute Floor',
  '2. RDMA Storage',
  '3. Fabric Trade-Offs',
  '4. Thermal & MDC',
  '5. Runtime Uplift',
];

export const SolutionWalkthroughPanel: React.FC<SolutionWalkthroughPanelProps> = ({
  deal,
  catalog,
  topologyRows,
  memoryEntries,
  playbooks,
  showDeepMath,
  onToggleDeepMath,
  focusedStep,
  onSelectStep,
  financialsUnlocked,
  financialAudienceMode,
  currency,
  fxRate,
}) => {
  const uc = deal.brief.useCase;
  const ucr = deal.sizing.useCaseResult;
  const cmp = deal.sizing.computeSummary;
  const str = deal.sizing.storageSummary;
  const net = deal.sizing.networkSummary;
  const env = deal.sizing.facilityEnvelope;
  const mdc = deal.sizing.mdcSummary;
  const opt = deal.sizing.optimizationProfile;

  // Step-by-step live arithmetic reconstruction (matches useCaseEngine.ts & computeEngine.ts)
  const modelWeightsGb = Number((uc.modelParamsB * 2.4).toFixed(1));
  const kvGbPer1k = Number((0.32 * (uc.modelParamsB / 70)).toFixed(3));
  const kvPerSessionGb = Number(((uc.avgContextTokens / 1000) * kvGbPer1k).toFixed(2));
  const totalActiveKvGb = Number((kvPerSessionGb * uc.concurrentUsers).toFixed(1));
  const vramFloorGb = Math.ceil(modelWeightsGb + totalActiveKvGb * 0.65);
  const gpusByVram = Math.ceil(vramFloorGb / 140);
  const perUserTokDemand = Math.max(12, Math.round(1000 / Math.max(uc.targetTpotMs, 15)));
  const targetAggTokPerSec = uc.concurrentUsers * perUserTokDemand;
  const baselineTokPerGpu = Math.max(45, Math.round((220 * 70) / Math.max(uc.modelParamsB, 7)));
  const gpusByThroughput = Math.ceil(targetAggTokPerSec / baselineTokPerGpu);

  const dlcSku = catalog.compute.find((s) => s.category === 'gpu_rack');
  const airSku = catalog.compute.find((s) => s.category === 'gpu_server');
  const minTopoCapex = Math.max(1, Math.min(...topologyRows.map((r) => r.totalCapexInr)));

  const showStep = (idx: number) => focusedStep === 0 || focusedStep === idx;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 className="editorial-title" style={{ fontSize: 24 }}>
            3. Requirements → Solution Build-Up, Trade-Offs &amp; Math Deep-Dive
          </h2>
          <div className="mono-tag" style={{ opacity: 0.78, marginTop: 2 }}>
            End-to-end engineering lineage from client mandate to SKU &amp; thermal envelope
          </div>
        </div>

        <button
          type="button"
          className={'shell-btn ' + (showDeepMath ? 'accent' : 'primary')}
          onClick={() => onToggleDeepMath(!showDeepMath)}
        >
          {showDeepMath ? '✓ Deep-Dive Math: ON' : '∑ Show Deep-Dive Numbers'}
        </button>
      </div>

      {/* Step Filter Pills */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {WALKTHROUGH_STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            className={'shell-btn ' + (focusedStep === idx ? 'primary' : '')}
            style={{ padding: '5px 10px', fontSize: 11.5 }}
            onClick={() => onSelectStep(idx)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Split View: Original Requirements (Left) + Build-Up & Trade-Offs (Right) */}
      <div className="walkthrough-split">
        {/* LEFT COLUMN: PINNED ORIGINAL REQUIREMENTS & CONSTRAINTS */}
        <aside className="walkthrough-req-col">
          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 13.5, color: 'var(--anvaya-accent)' }}>
              Original Requirements Baseline
            </strong>
            <div style={{ fontSize: 12.5, lineHeight: 1.55, display: 'grid', gap: 5 }}>
              <div>
                <strong>Client:</strong> {deal.meta.clientName}
              </div>
              <div>
                <strong>Archetype:</strong>{' '}
                {catalog.archetypes[deal.brief.archetype]?.label ?? deal.brief.archetype}
              </div>
              <div>
                <strong>Site &amp; Climate:</strong> {deal.brief.siteCity} ({mdc?.designDryBulbC}°C DB /{' '}
                {mdc?.designWetBulbC}°C WB &middot; {mdc?.seismicZone})
              </div>
              <div>
                <strong>Workload:</strong> {uc.workloadProfile.replace(/_/g, ' ')}
              </div>
              <div>
                <strong>Model Scale:</strong> {uc.modelParamsB}B parameters
              </div>
              <div>
                <strong>Concurrency:</strong> {uc.concurrentUsers} active sessions
              </div>
              <div>
                <strong>Context Window:</strong> {uc.avgContextTokens.toLocaleString()} tokens
              </div>
              <div>
                <strong>Latency SLA:</strong> TTFT ≤ {uc.targetTtftMs} ms &middot; TPOT ≤{' '}
                {uc.targetTpotMs} ms
              </div>
              <div>
                <strong>Active Corpus:</strong> {uc.datasetTb} TB
              </div>
              <div>
                <strong>Resilience &amp; Term:</strong> {deal.brief.redundancyTier} MEP &middot;{' '}
                {deal.brief.amcYears}-Year AMC
              </div>
              {uc.overrideGpuCount && (
                <div style={{ color: 'var(--anvaya-accent)' }}>
                  <strong>Architect GPU Override:</strong> {uc.overrideGpuCount} GPUs
                </div>
              )}
            </div>
          </div>

          {memoryEntries.filter((m) => m.status === 'active').length > 0 && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>Captured Stakeholder Decisions</strong>
              {memoryEntries
                .filter((m) => m.status === 'active')
                .slice(0, 5)
                .map((m) => (
                  <div key={m.id} style={{ fontSize: 12, lineHeight: 1.4 }}>
                    &bull; {m.statement}
                  </div>
                ))}
            </div>
          )}

          <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 5 }}>
            <strong style={{ fontSize: 12.5 }}>Engineering Playbook Standards</strong>
            <div className="mono-tag" style={{ fontSize: 10 }}>
              {playbooks.length > 0
                ? `${playbooks.length} Restricted Playbook(s) Active: ${playbooks
                    .map((p) => p.name.replace(/\.md$/i, ''))
                    .slice(0, 3)
                    .join(', ')}`
                : 'Built-in Sovereign AI & ASHRAE Thermal Ruleset v2'}
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: STEP-BY-STEP SOLUTION BUILD-UP, ASSUMPTIONS & DEEP MATH */}
        <div style={{ display: 'grid', gap: 12 }}>
          {/* STEP 1: COMPUTE */}
          {showStep(1) && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong>
                  Step 1 — Workload SLA → Compute Cluster ({cmp?.totalGpus} GPUs · {cmp?.totalNodesOrRacks}x{' '}
                  {cmp?.skuIdUsed})
                </strong>
                <span className="mono-tag">Engine 1 &amp; Engine 2</span>
              </div>
              <div style={{ fontSize: 12.8, lineHeight: 1.5 }}>
                <strong>Selection &amp; Trade-Off Rationale:</strong> Selected{' '}
                <strong>
                  {cmp?.formFactorUsed === 'dlc_rack'
                    ? dlcSku?.name ?? '72-GPU DLC Rack'
                    : airSku?.name ?? '8-GPU Air Server'}
                </strong>
                .{' '}
                {cmp?.formFactorUsed === 'dlc_rack'
                  ? `At ${cmp.totalGpus} GPUs, liquid-cooled 72-GPU racks provide high-bisection NVLink domain density and ~1.18 PUE, trading off a ${dlcSku?.leadTimeWeeks ?? 24}-week factory lead time vs. ${airSku?.leadTimeWeeks ?? 10} weeks for air servers.`
                  : `At ${cmp?.totalGpus} GPUs, 8-GPU air-cooled servers deploy in ${airSku?.leadTimeWeeks ?? 10} weeks without liquid CDU plumbing, trading off slightly higher PUE (~1.32) vs. 72-GPU DLC racks.`}
              </div>

              {showDeepMath && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.2,
                    lineHeight: 1.65,
                  }}
                >
                  <div>1. FP16 Weights + 20% Activation = {uc.modelParamsB}B × 2.4 = <strong>{modelWeightsGb} GB</strong></div>
                  <div>2. Session KV-Cache = ({uc.avgContextTokens} / 1000) × {kvGbPer1k} GB = <strong>{kvPerSessionGb} GB/user</strong></div>
                  <div>3. Active KV Pool ({uc.concurrentUsers} users × 0.65 active overlap) → VRAM Floor = <strong>{vramFloorGb} GB</strong></div>
                  <div>4. GPU Floor by HBM (140 GB usable/GPU) = ⌈{vramFloorGb} / 140⌉ = <strong>{gpusByVram} GPUs</strong></div>
                  <div>5. GPU Floor by Decode SLA ({uc.concurrentUsers} × {perUserTokDemand} tok/s = {targetAggTokPerSec.toLocaleString()} tok/s ÷ {baselineTokPerGpu} tok/s/GPU) = <strong>{gpusByThroughput} GPUs</strong></div>
                  <div>6. Rounded 8-GPU Boundary / Override → Baseline = <strong>{ucr?.baselineGpuCount} GPUs</strong> | Final Allocated = <strong>{cmp?.totalGpus} GPUs</strong> ({Math.round((cmp?.totalVramGb ?? 0) / 1024)} TB total HBM)</div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: STORAGE */}
          {showStep(2) && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong>
                  Step 2 — Context Overflow &amp; Corpus → RDMA Storage ({str?.storageFabricPorts}x 400G Ports)
                </strong>
                <span className="mono-tag">Engine 4 (Upstream of Fabric)</span>
              </div>
              <div style={{ fontSize: 12.8, lineHeight: 1.5 }}>
                <strong>Assumptions &amp; Selection:</strong> {str?.rationale}{' '}
                {str?.includeKvCacheTier
                  ? '3-DWPD high-endurance NVMe prevents prefill recomputation when multi-turn sessions exceed GPU HBM.'
                  : 'Context fits inside local HBM + Tier-0 NVMe, avoiding external KV tier cost and air heat.'}
              </div>
              {showDeepMath && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.2,
                    lineHeight: 1.65,
                  }}
                >
                  <div>• Active KV Pool ({totalActiveKvGb} GB) × 3x warm window = {((totalActiveKvGb * 3) / 1024).toFixed(1)} TB → G3.5 Allocated: <strong>{str?.kvCacheUsableTb} TB</strong> ({str?.kvCacheThroughputGbps} Gbps RDMA read)</div>
                  <div>• Corpus ({uc.datasetTb} TB) × 1.5x checkpoint/index headroom → G4 Allocated: <strong>{str?.parallelUsableTb} TB</strong> ({str?.parallelThroughputGbps} Gbps GDS read)</div>
                  <div>• Storage Switch Port Injection = <strong>{str?.storageFabricPorts}x 400G ports</strong> + <strong>{str?.storageAirKw} kW</strong> air heat across {str?.storageRacks} rack(s)</div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: NETWORK FABRIC */}
          {showStep(3) && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong>
                  Step 3 — Compute NICs + Storage Ports → AI Fabric ({net?.topology.replace(/_/g, ' ')})
                </strong>
                <span className="mono-tag">Engine 3</span>
              </div>
              <div style={{ fontSize: 12.8, lineHeight: 1.5 }}>
                <strong>Trade-Off Analysis:</strong> {net?.rationale}
              </div>

              <TopologyTradeoffChart rows={topologyRows} selectedOption={net?.topology} />

              {showDeepMath && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Candidate Fabric</th>
                        <th>Oversubscription</th>
                        <th>Switch Air Heat</th>
                        <th>
                          {financialsUnlocked && financialAudienceMode === 'internal_deal_desk'
                            ? `Fabric Cost (${currency})`
                            : 'Relative Tier Index'}
                        </th>
                        <th>Primary Trade-Off</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topologyRows.map((r) => (
                        <tr key={r.option}>
                          <td>
                            <strong>{r.label}</strong>
                          </td>
                          <td>{r.oversubscriptionRatio}</td>
                          <td className="mono-tag">{r.switchAirHeatKw} kW</td>
                          <td className="mono-tag">
                            {financialsUnlocked && financialAudienceMode === 'internal_deal_desk'
                              ? formatMoneyInCurrency(r.totalCapexInr, currency, fxRate)
                              : `${(r.totalCapexInr / minTopoCapex).toFixed(2)}x`}
                          </td>
                          <td>{r.bestFor}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* STEP 4: CONVERGENT ENVELOPE & MDC */}
          {showStep(4) && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong>
                  Step 4 — Convergent Facility Envelope → Site Thermal &amp; MDC ({env.totalItLoadKw} kW IT →{' '}
                  {mdc?.totalFacilityPowerKw} kW Grid)
                </strong>
                <span className="mono-tag">Engine 5</span>
              </div>

              <PowerThermalWaterfallChart deal={deal} />

              {showDeepMath && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.2,
                    lineHeight: 1.65,
                  }}
                >
                  <div>• Compute Contribution: {env.contributions?.compute.itLoadKw} kW ({env.contributions?.compute.dlcHeatKw} kW DLC + {env.contributions?.compute.airHeatKw} kW Air) across {env.contributions?.compute.racks} rack(s)</div>
                  <div>• Network Contribution: {env.contributions?.network.itLoadKw} kW Air ({net?.leafSwitches} Leaf + {net?.spineSwitches} Spine + {net?.opticsCount} Optics) across {env.contributions?.network.racks} rack(s)</div>
                  <div>• Storage Contribution: {env.contributions?.storage.itLoadKw} kW Air across {env.contributions?.storage.racks} rack(s)</div>
                  <div>• Convergent Envelope = <strong>{env.totalItLoadKw} kW IT</strong> | Air Density = {env.airHeatKw} kW ÷ {env.airRacks || 1} air racks = <strong>{env.airKwPerRack} kW/rack</strong> → Air Cooling: <strong>{mdc?.airCoolingMethod.toUpperCase()}</strong></div>
                  <div>• Wet-Bulb Check ({mdc?.cityMatched}): {mdc?.designWetBulbC}°C WB + 6°C approach = <strong>{(mdc?.designWetBulbC ?? 28) + 6}°C</strong> adiabatic floor vs. {env.coolantSupplyTempC ?? 32}°C limit → <strong>{mdc?.dlcHeatRejectionMethod}</strong></div>
                </div>
              )}
            </div>
          )}

          {/* STEP 5: RUNTIME OPTIMIZATION */}
          {showStep(5) && (
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong>
                  Step 5 — Inference Runtime Stack &amp; GPU Downsize Loop ({opt.expectedThroughputMultiplier}x Uplift)
                </strong>
                <span className="mono-tag">Engine 6</span>
              </div>
              <ThroughputLatencyComparisonChart deal={deal} />
              {showDeepMath && (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.2,
                    lineHeight: 1.65,
                  }}
                >
                  <div>• Active Levers: Engine={(opt.servingEngine || 'vllm').toUpperCase()} × Precision={opt.quantization.toUpperCase()} × PrefixCache={String(opt.prefixCaching)} × KVOffload={String(opt.kvCacheOffload)} × DisaggPD={String(opt.disaggregatedPrefillDecode)}</div>
                  <div>• Combined Capped Multiplier = <strong>{opt.expectedThroughputMultiplier}x</strong> → {opt.baselineTokensPerSec.toLocaleString()} tok/s rises to <strong>{opt.optimizedTokensPerSec.toLocaleString()} tok/s</strong></div>
                  <div>• Downsize Headroom: Cluster can drop to <strong>{opt.potentialDownsizedGpus} GPUs</strong> ({opt.downsizeApplied ? 'APPLIED TO BOM' : 'HELD AS CAPACITY HEADROOM'})</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

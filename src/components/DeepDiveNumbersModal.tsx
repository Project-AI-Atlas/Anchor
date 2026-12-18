import React from 'react';
import type { TopologyComparisonRow } from '../engines/networkEngine';
import {
  formatMoneyInCurrency,
  formatUnitMoneyInCurrency,
} from '../infra/formatters';
import type {
  AnchorProject,
  DisplayCurrencyCode,
  MasterCatalog,
} from '../types/anchorProject';
import {
  PowerThermalWaterfallChart,
  ThroughputLatencyComparisonChart,
  TopologyTradeoffChart,
} from './ArchitectureCharts';

export interface DeepDiveNumbersModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: AnchorProject;
  catalog: MasterCatalog;
  topologyRows: TopologyComparisonRow[];
  activeStep: number;
  onSelectStep: (step: number) => void;
  advisorName: string;
  onNarrateStep: (stepSummaryPrompt: string) => void;
  financialsUnlocked: boolean;
  financialAudienceMode: 'client_indicative' | 'internal_deal_desk';
  currency: DisplayCurrencyCode;
  fxRate: number;
}

const MODAL_TABS = [
  '1. Compute & VRAM',
  '2. RDMA Storage',
  '3. Fabric & Ports',
  '4. Thermal & PUE',
  '5. Runtime Uplift',
  '6. Unit Economics',
];

export const DeepDiveNumbersModal: React.FC<DeepDiveNumbersModalProps> = ({
  isOpen,
  onClose,
  deal,
  catalog,
  topologyRows,
  activeStep,
  onSelectStep,
  advisorName,
  onNarrateStep,
  financialsUnlocked,
  financialAudienceMode,
  currency,
  fxRate,
}) => {
  if (!isOpen) return null;

  const uc = deal.brief.useCase;
  const ucr = deal.sizing.useCaseResult;
  const cmp = deal.sizing.computeSummary;
  const str = deal.sizing.storageSummary;
  const net = deal.sizing.networkSummary;
  const env = deal.sizing.facilityEnvelope;
  const mdc = deal.sizing.mdcSummary;
  const opt = deal.sizing.optimizationProfile;

  // Live deterministic equation breakdown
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

  const currentTab = Math.max(0, Math.min(5, activeStep));

  function buildStepNarrationPrompt(): string {
    if (currentTab === 0) {
      return `Walk me concisely through the Step 1 Compute & VRAM equations on screen: ${uc.modelParamsB}B model (${modelWeightsGb} GB weights), ${uc.concurrentUsers} sessions at ${uc.avgContextTokens} tokens (${totalActiveKvGb} GB KV pool -> ${vramFloorGb} GB VRAM floor -> ${gpusByVram} GPUs by memory, ${gpusByThroughput} GPUs by decode throughput), leading to ${cmp?.totalGpus} GPUs on ${cmp?.skuIdUsed}.`;
    }
    if (currentTab === 1) {
      return `Walk me concisely through the Step 2 RDMA Storage numbers on screen: ${str?.kvCacheUsableTb} TB G3.5 KV-cache offload, ${str?.parallelUsableTb} TB G4 parallel storage, and why ${str?.storageFabricPorts} 400G RDMA ports feed into the switch fabric.`;
    }
    if (currentTab === 2) {
      return `Walk me concisely through the Step 3 AI Fabric numbers on screen: ${cmp?.totalNics} GPU NICs plus ${str?.storageFabricPorts} storage ports on ${net?.topology} (${net?.leafSwitches} leaf switches, ${net?.spineSwitches} spine switches, ${net?.opticsCount} optics, ${net?.switchAndOpticsAirKw} kW air heat).`;
    }
    if (currentTab === 3) {
      return `Walk me concisely through the Step 4 Thermal, Wet-Bulb, and PUE math on screen for ${mdc?.cityMatched}: ${env.totalItLoadKw} kW IT (${env.dlcHeatKw} kW DLC + ${env.airHeatKw} kW Air), ${mdc?.designWetBulbC}°C wet-bulb + 6°C approach vs ${env.coolantSupplyTempC ?? 32}°C manifold limit, PUE ${mdc?.estimatedPue}, and ${mdc?.totalFacilityPowerKw} kW total grid load.`;
    }
    if (currentTab === 4) {
      return `Walk me concisely through the Step 5 Runtime Optimization uplift on screen: ${opt.servingEngine} at ${opt.quantization.toUpperCase()} giving ${opt.expectedThroughputMultiplier}x throughput (${opt.baselineTokensPerSec} -> ${opt.optimizedTokensPerSec} tok/s), TTFT ${opt.optimizedTtftMs} ms, and potential downsize to ${opt.potentialDownsizedGpus} GPUs.`;
    }
    return `Walk me concisely through the Step 6 Unit Economics and Capacity Utilization floor on screen for ${cmp?.totalGpus} GPUs delivering ${opt.optimizedTokensPerSec} tokens/sec.`;
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card-lg" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 className="editorial-title" style={{ fontSize: 24 }}>
              ∑ Deep-Dive Numbers &amp; Engineering Walkthrough
            </h2>
            <div className="mono-tag" style={{ opacity: 0.8, marginTop: 2 }}>
              {deal.meta.clientName} ({deal.brief.siteCity}) &middot; {cmp?.totalGpus} GPUs &middot;{' '}
              {env.totalItLoadKw} kW IT → {mdc?.totalFacilityPowerKw} kW Grid @ PUE {mdc?.estimatedPue}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="shell-btn accent"
              onClick={() => onNarrateStep(buildStepNarrationPrompt())}
            >
              🔊 Have {advisorName} Walk Through This Step
            </button>
            <button type="button" className="shell-btn primary" onClick={onClose}>
              Close ✕
            </button>
          </div>
        </div>

        {/* Step Navigation Bar */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {MODAL_TABS.map((label, idx) => (
            <button
              key={label}
              type="button"
              className={'shell-btn ' + (currentTab === idx ? 'primary' : '')}
              style={{ padding: '6px 11px', fontSize: 12 }}
              onClick={() => onSelectStep(idx)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Split Layout: Pinned Requirements on Left + Live Equations on Right */}
        <div className="walkthrough-split">
          <aside className="walkthrough-req-col">
            <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6, fontSize: 12.3 }}>
              <strong style={{ color: 'var(--anvaya-accent)', fontSize: 13 }}>
                Input Requirements Baseline
              </strong>
              <div><strong>Site:</strong> {deal.brief.siteCity} ({mdc?.designDryBulbC}°C DB / {mdc?.designWetBulbC}°C WB)</div>
              <div><strong>Seismic:</strong> {mdc?.seismicZone}</div>
              <div><strong>Workload:</strong> {uc.workloadProfile.replace(/_/g, ' ')}</div>
              <div><strong>Model:</strong> {uc.modelParamsB}B parameters</div>
              <div><strong>Concurrency:</strong> {uc.concurrentUsers} users</div>
              <div><strong>Context:</strong> {uc.avgContextTokens.toLocaleString()} tokens</div>
              <div><strong>SLA:</strong> TTFT ≤ {uc.targetTtftMs}ms · TPOT ≤ {uc.targetTpotMs}ms</div>
              <div><strong>Dataset:</strong> {uc.datasetTb} TB</div>
              <div><strong>Resilience:</strong> {deal.brief.redundancyTier} · {deal.brief.amcYears}yr AMC</div>
            </div>
          </aside>

          <div style={{ display: 'grid', gap: 12 }}>
            {currentTab === 0 && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>1. Workload Memory &amp; Throughput → GPU Cluster Sizing</strong>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.8,
                    lineHeight: 1.75,
                  }}
                >
                  <div>1. FP16 Model Weights + 20% Activation = {uc.modelParamsB}B × 2.4 B/param = <strong>{modelWeightsGb} GB</strong></div>
                  <div>2. KV-Cache per 1K Tokens = 0.32 GB × ({uc.modelParamsB} / 70) = <strong>{kvGbPer1k} GB / 1K tok</strong></div>
                  <div>3. Single-Session KV Footprint = ({uc.avgContextTokens.toLocaleString()} / 1000) × {kvGbPer1k} = <strong>{kvPerSessionGb} GB / session</strong></div>
                  <div>4. Gross Concurrent KV Pool = {kvPerSessionGb} GB × {uc.concurrentUsers} users = <strong>{totalActiveKvGb} GB</strong></div>
                  <div>5. Active HBM Floor (0.65 active overlap) = ⌈{modelWeightsGb} + ({totalActiveKvGb} × 0.65)⌉ = <strong>{vramFloorGb} GB VRAM</strong></div>
                  <div>6. GPU Count by HBM (140 GB usable/GPU) = ⌈{vramFloorGb} / 140⌉ = <strong>{gpusByVram} GPUs</strong></div>
                  <div>7. GPU Count by Decode Throughput ({uc.concurrentUsers} × {perUserTokDemand} tok/s = {targetAggTokPerSec.toLocaleString()} tok/s ÷ {baselineTokPerGpu} tok/s/GPU) = <strong>{gpusByThroughput} GPUs</strong></div>
                  <div>8. Engine-1 Baseline ({ucr?.baselineGpuCount ?? cmp?.totalGpus} GPUs) → Allocated SKU Boundary = <strong>{cmp?.totalGpus} GPUs</strong> ({cmp?.totalNodesOrRacks}x <code>{cmp?.skuIdUsed}</code> = {Math.round((cmp?.totalVramGb ?? 0) / 1024)} TB HBM, {cmp?.totalNics}x 400G NICs)</div>
                </div>
                <div style={{ fontSize: 12.8, lineHeight: 1.5 }}>
                  <strong>Trade-Off (DLC Rack vs. 8-GPU Air Server):</strong>{' '}
                  {cmp?.formFactorUsed === 'dlc_rack'
                    ? `72-GPU DLC Rack (${dlcSku?.leadTimeWeeks ?? 24}w lead time, ~1.18 PUE, 1,450 kg/rack) wins at ${cmp.totalGpus} GPUs for unified NVLink memory domain and lower cooling OpEx over ${airSku?.leadTimeWeeks ?? 10}w air servers.`
                    : `8-GPU Air Server (${airSku?.leadTimeWeeks ?? 10}w lead time, zero liquid CDU plumbing) avoids DLC hydronics overhead at ${cmp?.totalGpus} GPUs, accepting ~1.32 PUE.`}
                </div>
              </div>
            )}

            {currentTab === 1 && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>2. Context Overflow &amp; Corpus → G3.5 KV-Cache &amp; G4 GDS Storage</strong>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.8,
                    lineHeight: 1.75,
                  }}
                >
                  <div>1. Warm Multi-Turn KV Window (3× active pool) = ({totalActiveKvGb} GB × 3) ÷ 1024 = <strong>{((totalActiveKvGb * 3) / 1024).toFixed(2)} TB</strong></div>
                  <div>2. G3.5 High-Endurance NVMe (3 DWPD, 120 TB/node) → <strong>{str?.kvCacheUsableTb} TB usable</strong> ({str?.kvCacheThroughputGbps} Gbps RDMA read)</div>
                  <div>3. G4 Parallel / Object Corpus + Checkpoints (1.5× {uc.datasetTb} TB) → <strong>{str?.parallelUsableTb} TB usable</strong> ({str?.parallelThroughputGbps} Gbps GDS read)</div>
                  <div>4. Switch Ports Injected Upstream into Fabric = <strong>{str?.storageFabricPorts}x 400G RDMA ports</strong></div>
                  <div>5. Storage Rack &amp; Thermal Footprint = <strong>{str?.storageRacks} rack(s)</strong> · <strong>{str?.storageAirKw} kW air heat</strong></div>
                </div>
                <div style={{ fontSize: 12.8 }}>{str?.rationale}</div>
              </div>
            )}

            {currentTab === 2 && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>3. Non-Blocking Leaf/Spine Port Math &amp; Fabric Trade-Offs</strong>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.8,
                    lineHeight: 1.75,
                  }}
                >
                  <div>1. Total East-West Endpoints = {cmp?.totalNics} Compute 400G NICs + {str?.storageFabricPorts} Storage 400G Ports = <strong>{(cmp?.totalNics ?? 0) + (str?.storageFabricPorts ?? 0)} ports</strong></div>
                  <div>2. Active Topology = <strong>{net?.topology}</strong> ({net?.protocol.toUpperCase()} · {net?.oversubscriptionRatio})</div>
                  <div>3. Switch Count (64×400G radix) = <strong>{net?.leafSwitches} Leaf</strong> + <strong>{net?.spineSwitches} Spine</strong> switches</div>
                  <div>4. Interconnect Media = <strong>{net?.opticsCount}x 400G Optical Transceivers</strong> + <strong>{net?.dacCount}x Copper DACs</strong></div>
                  <div>5. Fabric Air Cooling Load = <strong>{net?.switchAndOpticsAirKw} kW</strong> across {net?.networkRacks} network rack(s)</div>
                </div>
                <TopologyTradeoffChart rows={topologyRows} selectedOption={net?.topology} />
                <div style={{ fontSize: 12.5 }}>
                  Relative Fabric Tier Range: 1.00x to{' '}
                  {(Math.max(...topologyRows.map((r) => r.totalCapexInr)) / minTopoCapex).toFixed(2)}x across candidate topologies.
                </div>
              </div>
            )}

            {currentTab === 3 && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>4. Convergent Facility Envelope, ASHRAE Wet-Bulb &amp; PUE Math</strong>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.8,
                    lineHeight: 1.75,
                  }}
                >
                  <div>1. IT Load Summation = Compute ({env.contributions?.compute.itLoadKw} kW) + Fabric ({env.contributions?.network.itLoadKw} kW) + Storage ({env.contributions?.storage.itLoadKw} kW) = <strong>{env.totalItLoadKw} kW</strong></div>
                  <div>2. Heat Rejection Split = <strong>{env.dlcHeatKw} kW Liquid (DLC)</strong> + <strong>{env.airHeatKw} kW Air</strong> ({env.airKwPerRack} kW / air rack → <strong>{mdc?.airCoolingMethod.toUpperCase()}</strong>)</div>
                  <div>3. Wet-Bulb Squeeze Equation ({mdc?.cityMatched}): {mdc?.designWetBulbC}°C WB + 6°C adiabatic approach = <strong>{(mdc?.designWetBulbC ?? 28) + 6}°C supply floor</strong> vs. <strong>{env.coolantSupplyTempC ?? 32}°C</strong> manifold limit → <strong>{mdc?.dlcHeatRejectionMethod}</strong></div>
                  <div>4. Total Grid Power = {env.totalItLoadKw} kW × Design PUE <strong>{mdc?.estimatedPue}</strong> = <strong>{mdc?.totalFacilityPowerKw} kW</strong></div>
                  <div>5. Structural Floor &amp; Seismic = {env.totalRacks} racks ({env.maxSingleRackWeightKg} kg peak) in <strong>{mdc?.seismicZone}</strong></div>
                </div>
                <PowerThermalWaterfallChart deal={deal} />
              </div>
            )}

            {currentTab === 4 && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>5. Inference Runtime Multipliers &amp; GPU Downsize Back-Pressure</strong>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.8,
                    lineHeight: 1.75,
                  }}
                >
                  <div>1. Serving Stack = <strong>{(opt.servingEngine || 'vllm').toUpperCase()}</strong> · Precision = <strong>{opt.quantization.toUpperCase()}</strong></div>
                  <div>2. Active Accelerators = PrefixCache ({String(opt.prefixCaching)}) · KV-Offload ({String(opt.kvCacheOffload)}) · Disaggregated P/D ({String(opt.disaggregatedPrefillDecode)})</div>
                  <div>3. Combined Field-Capped Uplift = <strong>{opt.expectedThroughputMultiplier}x</strong> ({opt.baselineTokensPerSec.toLocaleString()} → <strong>{opt.optimizedTokensPerSec.toLocaleString()} tok/s</strong>)</div>
                  <div>4. Latency Shift = TTFT {opt.baselineTtftMs}ms → <strong>{opt.optimizedTtftMs}ms</strong> | TPOT {opt.baselineTpotMs}ms → <strong>{opt.optimizedTpotMs}ms</strong></div>
                  <div>5. Equivalent Downsized Cluster = <strong>{opt.potentialDownsizedGpus} GPUs</strong> ({opt.downsizeApplied ? 'APPLIED TO ACTIVE BOM' : 'RETAINED AS HEADROOM'})</div>
                </div>
                <ThroughputLatencyComparisonChart deal={deal} />
              </div>
            )}

            {currentTab === 5 && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 10 }}>
                <strong>6. Capacity Efficiency &amp; Unit Economics</strong>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--anvaya-surface)',
                    border: '1px solid var(--anvaya-border)',
                    fontFamily: 'var(--anvaya-font-mono)',
                    fontSize: 11.8,
                    lineHeight: 1.75,
                  }}
                >
                  <div>• Annualized Token Production @ 65% Utilization = ({opt.optimizedTokensPerSec.toLocaleString()} tok/s × 3,600 × 8,760 × 0.65) ÷ 10⁹ = <strong>{Math.round((opt.optimizedTokensPerSec * 3600 * 8760 * 0.65) / 1e9).toLocaleString()} Billion tokens / yr</strong></div>
                  <div>• Energy Efficiency = {(opt.optimizedTokensPerSec / Math.max(1, mdc?.totalFacilityPowerKw ?? 1)).toFixed(1)} generated tokens / sec per kW of total grid power</div>
                  {financialsUnlocked ? (
                    <>
                      <div>• Turnkey Customer Investment ({currency}) = <strong>{formatMoneyInCurrency(deal.commercial.totalCustomerPriceInclTax, currency, fxRate)}</strong> (Excl. Tax: {formatMoneyInCurrency(deal.commercial.sellPriceExclTax, currency, fxRate)})</div>
                      {financialAudienceMode === 'internal_deal_desk' && (
                        <div>• Internal Deal-Desk Landed Base = {formatMoneyInCurrency(deal.commercial.baseCostExclTax, currency, fxRate)} | Gross Margin = {deal.commercial.grossMarginPctActual}% | Peak Trough = {formatMoneyInCurrency(deal.commercial.peakNegativeWorkingCapital, currency, fxRate)} @ M{deal.commercial.peakTroughMonth}</div>
                      )}
                      {deal.commercial.unitCostFloor && (
                        <div>• Operating Floor = <strong>{formatUnitMoneyInCurrency(deal.commercial.unitCostFloor.costPerGpuHourInr, currency, fxRate, 2)} / GPU-hr</strong> · <strong>{formatUnitMoneyInCurrency(deal.commercial.unitCostFloor.costPerMillionTokensInr, currency, fxRate, 3)} / 1M tokens</strong></div>
                      )}
                    </>
                  ) : (
                    <div style={{ color: 'var(--anvaya-accent)' }}>
                      • Commercial figures are currently LOCKED for client/partner safety. Unlock Stage 5 (Commercials) or switch to Deal-Desk View to include currency &amp; unit-cost floors here.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

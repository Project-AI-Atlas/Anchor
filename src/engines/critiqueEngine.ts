import type {
  AnchorProject,
  BomLineItem,
  CritiqueFlag,
  PillarId,
} from '../types/anchorProject';

function collectBom(deal: AnchorProject): BomLineItem[] {
  return [
    ...deal.sizing.computeItems,
    ...deal.sizing.networkItems,
    ...deal.sizing.storageItems,
    ...deal.sizing.mdcItems,
    ...deal.sizing.platformAndServiceItems,
  ];
}

/**
 * Pure deterministic Engine 9: Executive & Engineering Red-Team Critique across all 7 pillars.
 */
export function runCritique(deal: AnchorProject): CritiqueFlag[] {
  const flags: CritiqueFlag[] = [];
  const allItems = collectBom(deal);

  // 1. Thermal / ASHRAE Peak-Summer Wet-Bulb Check
  if (
    deal.sizing.mdcSummary?.thermalSqueezeDetected &&
    deal.sizing.mdcSummary.dlcHeatRejectionMethod === 'adiabatic_only'
  ) {
    flags.push({
      id: 'crit-thermal-squeeze',
      severity: 'high',
      pillar: 'mdc',
      message: `Peak-summer wet-bulb squeeze in ${deal.sizing.mdcSummary.cityMatched} (${deal.sizing.mdcSummary.designWetBulbC}°C WB) with Adiabatic-Only cooling risks summer GPU thermal throttling.`,
      recommendation:
        'Switch Pillar 4 cooling strategy to Adiabatic + Peak-Summer Trim Chiller or Full Mechanical Chiller.',
      resolved: false,
    });
  }

  // 2. Network vs. Optimization / Training Coupling Mismatch
  if (
    deal.sizing.networkTopologyChoice === 'roce_2rail_oversub' &&
    (deal.sizing.optimizationProfile.disaggregatedPrefillDecode ||
      deal.brief.useCase.workloadProfile === 'multi_node_training')
  ) {
    flags.push({
      id: 'crit-fabric-bottleneck',
      severity: 'medium',
      pillar: 'network',
      message:
        '2-Rail Oversubscribed RoCEv2 fabric will bottleneck Disaggregated Prefill-Decode KV transfers or multi-node training collectives.',
      recommendation:
        'Upgrade Pillar 3 to at least 4-Rail Balanced RoCEv2 (or 8-Rail InfiniBand for training).',
      resolved: false,
    });
  }

  // 3. Long-Context Workload Missing G3.5 KV-Cache Tier
  if (
    deal.sizing.useCaseResult?.recommendKvCacheTier &&
    !deal.sizing.storageSummary?.includeKvCacheTier
  ) {
    flags.push({
      id: 'crit-missing-kv-tier',
      severity: 'medium',
      pillar: 'storage',
      message: `Workload context (${deal.brief.useCase.avgContextTokens} tokens x ${deal.brief.useCase.concurrentUsers} users) overflows GPU HBM, but G3.5 KV-Cache Offload tier is disabled.`,
      recommendation:
        'Enable G3.5 High-Endurance NVMe Context tier in Pillar 5 to avoid recomputing prefill and protect TTFT.',
      resolved: false,
    });
  }

  // 4. Commercial AI Factory Governance / Multi-Tenancy Check
  if (
    deal.brief.archetype === 'commercial_ai_factory' &&
    !deal.sizing.optimizationProfile.containerBlueprint.multiTenantControlPlane
  ) {
    flags.push({
      id: 'crit-factory-multitenancy',
      severity: 'high',
      pillar: 'commercials',
      message:
        'Commercial AI Factory selected without Multi-Tenant Control Plane & Metering hooks.',
      recommendation:
        'Re-run Pillar 6/7 to include AI Factory Multi-Tenant isolation, quotas, and usage metering.',
      resolved: false,
    });
  }

  // 5. Tier 3 Beyond-Catalog Unacknowledged Custom Items
  const unackTier3 = allItems.filter(
    (i) => i.sourcingTier === 'beyond_catalog_custom' && !i.acknowledgedForFreeze
  );
  if (unackTier3.length > 0) {
    flags.push({
      id: 'crit-tier3-unack',
      severity: 'high',
      pillar: 'commercials',
      message: `${unackTier3.length} Beyond-Catalog (Tier 3) ROM estimate(s) require formal vendor validation or executive acknowledgment before Freeze.`,
      recommendation:
        'Review Tier 3 line items in the BOM table and acknowledge budget ROM ranges before clicking Freeze.',
      resolved: false,
    });
  }

  // 6. Negative Working-Capital Cash-Flow Trough Alert
  if (
    deal.commercial.sellPriceExclTax > 0 &&
    Math.abs(deal.commercial.peakNegativeWorkingCapital) >
      deal.commercial.sellPriceExclTax * 0.25
  ) {
    const troughCr = (Math.abs(deal.commercial.peakNegativeWorkingCapital) / 1e7).toFixed(2);
    flags.push({
      id: 'crit-working-capital',
      severity: 'high',
      pillar: 'commercials',
      message: `Severe working-capital cash trough of INR ${troughCr} Cr in Month ${deal.commercial.peakTroughMonth} (>25% of deal value).`,
      recommendation:
        'Negotiate higher mobilization/dispatch milestones or confirm financing cost is priced into margin.',
      resolved: false,
    });
  }

  // 7. Margin Floor Check
  const minMarginFloor = deal.brief.archetype === 'public_psu_ministry' ? 12 : 15;
  if (
    deal.commercial.sellPriceExclTax > 0 &&
    deal.commercial.grossMarginPctActual < minMarginFloor
  ) {
    flags.push({
      id: 'crit-margin-floor',
      severity: 'medium',
      pillar: 'commercials',
      message: `Projected gross margin (${deal.commercial.grossMarginPctActual}%) is below internal floor (${minMarginFloor}%) for ${deal.brief.archetype}.`,
      recommendation:
        'Raise target margin or use Pillar 6 Serving Optimization to downsize GPU CapEx while holding sell value.',
      resolved: false,
    });
  }

  // 8. Optimization Back-Pressure Opportunity
  if (
    deal.sizing.computeSummary &&
    deal.sizing.optimizationProfile.expectedThroughputMultiplier >= 1.8 &&
    !deal.sizing.optimizationProfile.downsizeApplied &&
    deal.sizing.optimizationProfile.potentialDownsizedGpus <
      deal.sizing.computeSummary.totalGpus
  ) {
    flags.push({
      id: 'crit-opt-downsize-opp',
      severity: 'low',
      pillar: 'optimization',
      message: `Optimization yields ${deal.sizing.optimizationProfile.expectedThroughputMultiplier}x throughput: cluster could downsize from ${deal.sizing.computeSummary.totalGpus} to ${deal.sizing.optimizationProfile.potentialDownsizedGpus} GPUs.`,
      recommendation:
        'Decide explicitly with the client whether to bank the headroom or apply the GPU downsize to cut CapEx.',
      resolved: false,
    });
  }

  // 9. Unresolved Ripple Pillars
  const ripplePillars = (Object.keys(deal.pillars) as PillarId[]).filter(
    (p) => deal.brief.activePillars[p] && deal.pillars[p] === 'ripple'
  );
  if (ripplePillars.length > 0) {
    flags.push({
      id: 'crit-ripples-open',
      severity: 'high',
      pillar: ripplePillars[0],
      message: `${ripplePillars.length} pillar(s) are marked for Ripple Recalculation (${ripplePillars.join(', ')}).`,
      recommendation: 'Run Cascade Recalculate so all BOMs and envelopes reflect the latest change.',
      resolved: false,
    });
  }

  return flags;
}

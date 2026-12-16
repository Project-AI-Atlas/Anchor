import type {
  AnchorProject,
  BomLineItem,
  CustomerArchetype,
  PillarId,
  PillarStatus,
} from '../types/anchorProject';

export const PILLAR_ORDER: PillarId[] = [
  'brief',
  'compute',
  'network',
  'mdc',
  'storage',
  'optimization',
  'commercials',
];

export const PILLAR_LABELS: Record<PillarId, string> = {
  brief: '1. Brief',
  compute: '2. Compute',
  network: '3. Network',
  mdc: '4. MDC & Cooling',
  storage: '5. Storage',
  optimization: '6. Perf & Opt',
  commercials: '7. Containers & Commercials',
};

// Downstream dependency graph including the Optimization back-pressure loop
const RIPPLE_MAP: Record<PillarId, PillarId[]> = {
  brief: ['compute', 'network', 'mdc', 'storage', 'optimization', 'commercials'],
  compute: ['network', 'mdc', 'storage', 'optimization', 'commercials'],
  network: ['mdc', 'commercials'],
  storage: ['network', 'mdc', 'commercials'],
  mdc: ['commercials'],
  optimization: ['compute', 'network', 'mdc', 'storage', 'commercials'],
  commercials: [],
};

export function createBlankDeal(params: {
  clientName: string;
  dealName: string;
  archetype: CustomerArchetype;
  siteCity: string;
  ownerEmail: string;
  catalogVersion: string;
}): AnchorProject {
  const now = new Date().toISOString();
  const idSuffix = now.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

  return {
    schemaVersion: '2.0.0',
    meta: {
      dealId: `ANCHOR-${idSuffix}`,
      dealName: params.dealName.trim() || `${params.clientName} AI Baseline`,
      clientName: params.clientName.trim(),
      ownerEmail: params.ownerEmail,
      createdAt: now,
      updatedAt: now,
      catalogVersionUsed: params.catalogVersion,
      status: 'draft',
      brandSkin: 'corporate',
    },
    pillars: {
      brief: 'active',
      compute: 'pending',
      network: 'pending',
      mdc: 'pending',
      storage: 'pending',
      optimization: 'pending',
      commercials: 'pending',
    },
    brief: {
      archetype: params.archetype,
      siteCity: params.siteCity.trim() || 'Navi Mumbai',
      activePillars: {
        brief: true,
        compute: true,
        network: true,
        mdc: params.archetype === 'commercial_ai_factory',
        storage: true,
        optimization: true,
        commercials: true,
      },
      amcYears: params.archetype === 'public_psu_ministry' ? 5 : 3,
      redundancyTier: 'N+1',
      voiceNotesSummary: '',
    },
    sizing: {
      computeItems: [],
      networkItems: [],
      networkTopologyChoice: null,
      storageItems: [],
      facilityEnvelope: {
        source: 'auto_from_pillars',
        totalItLoadKw: 0,
        dlcHeatKw: 0,
        airHeatKw: 0,
        coolantSupplyTempC: null,
        maxInletTempC: null,
        totalRacks: 0,
        maxSingleRackWeightKg: 0,
        totalFootprintSqm: 0,
      },
      mdcItems: [],
      coolingStrategyChoice: null,
      optimizationProfile: {
        servingEngine: null,
        expectedThroughputMultiplier: 1.0,
        quantization: 'fp16',
        disaggregatedPrefillDecode: false,
      },
      platformAndServiceItems: [],
    },
    commercial: {
      currency: 'INR',
      marginPct: params.archetype === 'public_psu_ministry' ? 15 : 18,
      contingencyPct: params.archetype === 'public_psu_ministry' ? 7 : 5,
      paymentMilestones: [],
      baseCostExclTax: 0,
      sellPriceExclTax: 0,
      gstAmount: 0,
      totalCustomerPriceInclTax: 0,
      peakNegativeWorkingCapital: 0,
    },
    critique: {
      lastRunAt: null,
      flags: [],
    },
    freeze: {
      frozenAt: null,
      frozenBy: null,
      versionTag: null,
      sanitizedExportAllowed: false,
    },
  };
}

export function applyPillarRipple(
  current: Record<PillarId, PillarStatus>,
  changedPillar: PillarId
): Record<PillarId, PillarStatus> {
  const next: Record<PillarId, PillarStatus> = { ...current };
  next[changedPillar] = 'locked';

  for (const target of RIPPLE_MAP[changedPillar]) {
    if (next[target] === 'locked' || next[target] === 'active') {
      next[target] = 'ripple';
    }
  }
  return next;
}

export function getAllBomItems(deal: AnchorProject): BomLineItem[] {
  return [
    ...deal.sizing.computeItems,
    ...deal.sizing.networkItems,
    ...deal.sizing.storageItems,
    ...deal.sizing.mdcItems,
    ...deal.sizing.platformAndServiceItems,
  ];
}

export function evaluateFreezeReadiness(deal: AnchorProject): {
  ready: boolean;
  blockers: string[];
} {
  const blockers: string[] = [];

  for (const pillar of PILLAR_ORDER) {
    if (!deal.brief.activePillars[pillar]) continue;
    const status = deal.pillars[pillar];
    if (status === 'ripple') {
      blockers.push(`${PILLAR_LABELS[pillar]} requires ripple recalculation.`);
    } else if (status !== 'locked') {
      blockers.push(`${PILLAR_LABELS[pillar]} is not locked yet.`);
    }
  }

  const unacknowledgedCustom = getAllBomItems(deal).filter(
    (item) =>
      item.sourcingTier === 'beyond_catalog_custom' && !item.acknowledgedForFreeze
  );
  if (unacknowledgedCustom.length > 0) {
    blockers.push(
      `${unacknowledgedCustom.length} Beyond-Catalog custom item(s) must be acknowledged before Freeze.`
    );
  }

  return {
    ready: blockers.length === 0,
    blockers,
  };
}

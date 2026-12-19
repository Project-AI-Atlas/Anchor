import type {
  AnchorProject,
  BomLineItem,
  CenterObjective,
  CustomerArchetype,
  EnvelopeContribution,
  FacilityEnvelope,
  MasterCatalog,
  NetworkTopologyOption,
  PillarId,
  PillarStatus,
  UseCaseInputs,
  WorkloadGravity,
  WorkloadProfile,
} from '../types/anchorProject';
import { calcCommercials } from './commercialEngine';
import { sizeCompute } from './computeEngine';
import { runCritique } from './critiqueEngine';
import { sizeMdc } from './mdcEngine';
import { recommendDefaultTopology, sizeNetwork } from './networkEngine';
import { modelOptimization, recommendServingEngine } from './optimizationEngine';
import { sizePlatformAndServices } from './platformServicesEngine';
import { sizeStorage } from './storageEngine';
import { sizeUseCase } from './useCaseEngine';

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

const RIPPLE_MAP: Record<PillarId, PillarId[]> = {
  brief: ['compute', 'network', 'mdc', 'storage', 'optimization', 'commercials'],
  compute: ['network', 'mdc', 'storage', 'optimization', 'commercials'],
  network: ['mdc', 'commercials'],
  storage: ['network', 'mdc', 'commercials'],
  mdc: ['commercials'],
  optimization: ['compute', 'network', 'mdc', 'storage', 'commercials'],
  commercials: [],
};

const ZERO_CONTRIB: EnvelopeContribution = {
  itLoadKw: 0,
  dlcHeatKw: 0,
  airHeatKw: 0,
  racks: 0,
  maxSingleRackWeightKg: 0,
  footprintSqm: 0,
};

export interface NorthStarRecommendation {
  archetype: CustomerArchetype;
  workloadProfile: WorkloadProfile;
  recommendedRackSkuId: string;
  recommendedTopology: NetworkTopologyOption;
  redundancyTier: 'N' | 'N+1' | '2N';
  includeKvCacheTier: boolean | 'auto';
  includeParallelTier: boolean | 'auto';
  rationale: string;
}

export function recommendNorthStarDefaults(
  objective: CenterObjective,
  gravity: WorkloadGravity
): NorthStarRecommendation {
  const archetype: CustomerArchetype =
    objective === 'commercial_ai_factory'
      ? 'commercial_ai_factory'
      : objective === 'sovereign_ai_dc'
        ? 'public_psu_ministry'
        : 'private_enterprise';

  const workloadProfile: WorkloadProfile =
    gravity === 'training'
      ? 'multi_node_training'
      : gravity === 'agentic_long_context'
        ? 'agentic_long_context'
        : gravity === 'mixed'
          ? 'hybrid_train_infer'
          : objective === 'commercial_ai_factory'
            ? 'commercial_maas'
            : 'sovereign_rag';

  const recommendedRackSkuId =
    objective === 'in_department_hub' && gravity === 'inference'
      ? 'CMP-RTX6000-BW-8X'
      : 'CMP-DLC-265KW-WARM';

  const recommendedTopology: NetworkTopologyOption =
    gravity === 'training'
      ? objective === 'frontier_ai_lab'
        ? 'rail_only'
        : 'ib_8rail_fat_tree'
      : gravity === 'agentic_long_context' || gravity === 'mixed'
        ? 'roce_4rail_balanced'
        : objective === 'commercial_ai_factory'
          ? 'ib_8rail_fat_tree'
          : 'roce_2rail_oversub';

  const redundancyTier: 'N' | 'N+1' | '2N' =
    objective === 'sovereign_ai_dc' || objective === 'commercial_ai_factory' ? 'N+1' : 'N';

  return {
    archetype,
    workloadProfile,
    recommendedRackSkuId,
    recommendedTopology,
    redundancyTier,
    includeKvCacheTier: gravity === 'agentic_long_context' || gravity === 'inference' ? true : 'auto',
    includeParallelTier: gravity === 'training' || gravity === 'mixed' ? true : 'auto',
    rationale: `${objective.replace(/_/g, ' ')} × ${gravity.replace(/_/g, ' ')} favors ${recommendedRackSkuId} with ${recommendedTopology.replace(/_/g, ' ')} fabric and ${redundancyTier} MEP resilience.`,
  };
}

export function defaultUseCaseForArchetype(archetype: CustomerArchetype): UseCaseInputs {
  if (archetype === 'commercial_ai_factory') {
    return {
      workloadProfile: 'commercial_maas',
      modelParamsB: 70,
      concurrentUsers: 450,
      avgContextTokens: 32000,
      targetTtftMs: 450,
      targetTpotMs: 25,
      datasetTb: 250,
      overrideGpuCount: 144,
    };
  }
  if (archetype === 'public_psu_ministry') {
    return {
      workloadProfile: 'sovereign_rag',
      modelParamsB: 70,
      concurrentUsers: 120,
      avgContextTokens: 16000,
      targetTtftMs: 800,
      targetTpotMs: 40,
      datasetTb: 120,
      overrideGpuCount: 32,
    };
  }
  return {
    workloadProfile: 'agentic_long_context',
    modelParamsB: 70,
    concurrentUsers: 80,
    avgContextTokens: 32000,
    targetTtftMs: 600,
    targetTpotMs: 35,
    datasetTb: 80,
    overrideGpuCount: 16,
  };
}

export function createBlankDeal(params: {
  clientName: string;
  dealName: string;
  archetype: CustomerArchetype;
  siteCity: string;
  ownerEmail: string;
  catalogVersion: string;
}): AnchorProject {
  const now = new Date().toISOString();
  const idSuffix =
    now.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(100 + Math.random() * 900);

  const defaultObj: CenterObjective =
    params.archetype === 'commercial_ai_factory'
      ? 'commercial_ai_factory'
      : params.archetype === 'public_psu_ministry'
        ? 'sovereign_ai_dc'
        : 'in_department_hub';

  const defaultGrav: WorkloadGravity =
    params.archetype === 'commercial_ai_factory'
      ? 'mixed'
      : params.archetype === 'public_psu_ministry'
        ? 'inference'
        : 'agentic_long_context';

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
      centerObjective: defaultObj,
      workloadGravity: defaultGrav,
      siteCity: params.siteCity.trim() || 'Navi Mumbai',
      activePillars: {
        brief: true,
        compute: true,
        network: true,
        mdc: true,
        storage: true,
        optimization: true,
        commercials: true,
      },
      amcYears: params.archetype === 'public_psu_ministry' ? 5 : 3,
      redundancyTier: 'N+1',
      voiceNotesSummary: '',
      useCase: defaultUseCaseForArchetype(params.archetype),
      computeFormFactor: 'auto',
      switchCoolingDomain: 'air_19in',
      switchPlacementDistance: 'adjacent_in_row',
      includeKvCacheTier: 'auto',
      includeParallelTier: 'auto',
      coolingStrategy: 'auto',
    },
    sizing: {
      useCaseResult: null,
      computeItems: [],
      computeSummary: null,
      networkItems: [],
      networkTopologyChoice: null,
      networkSummary: null,
      storageItems: [],
      storageSummary: null,
      facilityEnvelope: {
        source: 'auto_from_pillars',
        totalItLoadKw: 0,
        dlcHeatKw: 0,
        airHeatKw: 0,
        coolantSupplyTempC: null,
        maxInletTempC: null,
        totalRacks: 0,
        airRacks: 0,
        dlcRacks: 0,
        airKwPerRack: 0,
        maxSingleRackWeightKg: 0,
        totalFootprintSqm: 0,
        contributions: {
          compute: { ...ZERO_CONTRIB },
          network: { ...ZERO_CONTRIB },
          storage: { ...ZERO_CONTRIB },
        },
      },
      mdcItems: [],
      coolingStrategyChoice: 'auto',
      mdcSummary: null,
      optimizationProfile: {
        servingEngine: null,
        quantization: 'fp8',
        prefixCaching: true,
        kvCacheOffload: false,
        disaggregatedPrefillDecode: params.archetype === 'commercial_ai_factory',
        baselineTokensPerSec: 0,
        optimizedTokensPerSec: 0,
        baselineTtftMs: 0,
        optimizedTtftMs: 0,
        baselineTpotMs: 0,
        optimizedTpotMs: 0,
        expectedThroughputMultiplier: 1.0,
        potentialDownsizedGpus: 0,
        downsizeApplied: false,
        containerBlueprint: {
          scheduler: 'kubernetes_gpu_operator',
          prefillDecodeSplit: params.archetype === 'commercial_ai_factory',
          kvAwareRouting: true,
          migSlicingRecommended: false,
          multiTenantControlPlane: params.archetype === 'commercial_ai_factory',
          summary: 'Pending Pillar 6 optimization run.',
        },
      },
      platformAndServiceItems: [],
    },
    commercial: {
      currency: 'INR',
      marginPct: params.archetype === 'public_psu_ministry' ? 15 : 18,
      contingencyPct: params.archetype === 'public_psu_ministry' ? 7 : 5,
      paymentMilestones: [],
      catalogBaseCostExclTax: 0,
      customTier3CostExclTax: 0,
      baseCostExclTax: 0,
      contingencyAmount: 0,
      marginAmount: 0,
      sellPriceExclTax: 0,
      gstAmount: 0,
      totalCustomerPriceInclTax: 0,
      grossMarginPctActual: 0,
      peakNegativeWorkingCapital: 0,
      peakTroughMonth: 0,
      workingCapitalFinancingCost: 0,
      bankGuaranteeFeeCost: 0,
      cashFlowCurve: [],
      unitCostFloor: null,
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

export function normalizeDeal(raw: AnchorProject): AnchorProject {
  const fresh = createBlankDeal({
    clientName: raw.meta?.clientName || 'Client',
    dealName: raw.meta?.dealName || 'Anchor Baseline',
    archetype: raw.brief?.archetype || 'public_psu_ministry',
    siteCity: raw.brief?.siteCity || 'Navi Mumbai',
    ownerEmail: raw.meta?.ownerEmail || '',
    catalogVersion: raw.meta?.catalogVersionUsed || '2026-Q4-v3.2-Flagship',
  });

  return {
    ...fresh,
    ...raw,
    meta: { ...fresh.meta, ...raw.meta },
    pillars: { ...fresh.pillars, ...raw.pillars },
    brief: {
      ...fresh.brief,
      ...raw.brief,
      activePillars: { ...fresh.brief.activePillars, ...(raw.brief?.activePillars ?? {}) },
      useCase: { ...fresh.brief.useCase, ...(raw.brief?.useCase ?? {}) },
    },
    sizing: {
      ...fresh.sizing,
      ...raw.sizing,
      facilityEnvelope: {
        ...fresh.sizing.facilityEnvelope,
        ...(raw.sizing?.facilityEnvelope ?? {}),
      },
      optimizationProfile: {
        ...fresh.sizing.optimizationProfile,
        ...(raw.sizing?.optimizationProfile ?? {}),
        containerBlueprint: {
          ...fresh.sizing.optimizationProfile.containerBlueprint,
          ...(raw.sizing?.optimizationProfile?.containerBlueprint ?? {}),
        },
      },
    },
    commercial: { ...fresh.commercial, ...(raw.commercial ?? {}) },
    critique: { ...fresh.critique, ...(raw.critique ?? {}) },
    freeze: { ...fresh.freeze, ...(raw.freeze ?? {}) },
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

export function mergeFacilityEnvelope(params: {
  compute: EnvelopeContribution;
  network: EnvelopeContribution;
  storage: EnvelopeContribution;
  computeAirRacks: number;
  computeDlcRacks: number;
}): FacilityEnvelope {
  const totalItLoadKw = Number(
    (params.compute.itLoadKw + params.network.itLoadKw + params.storage.itLoadKw).toFixed(2)
  );
  const dlcHeatKw = Number(
    (params.compute.dlcHeatKw + params.network.dlcHeatKw + params.storage.dlcHeatKw).toFixed(2)
  );
  const airHeatKw = Number(
    (params.compute.airHeatKw + params.network.airHeatKw + params.storage.airHeatKw).toFixed(2)
  );
  const airRacks = params.computeAirRacks + params.network.racks + params.storage.racks;
  const dlcRacks = params.computeDlcRacks;
  const totalRacks = airRacks + dlcRacks;
  const airKwPerRack = airRacks > 0 ? Number((airHeatKw / airRacks).toFixed(1)) : 0;

  return {
    source: 'auto_from_pillars',
    totalItLoadKw,
    dlcHeatKw,
    airHeatKw,
    coolantSupplyTempC: params.compute.coolantSupplyTempC ?? null,
    maxInletTempC: params.compute.maxInletTempC ?? null,
    totalRacks,
    airRacks,
    dlcRacks,
    airKwPerRack,
    maxSingleRackWeightKg: Math.max(
      params.compute.maxSingleRackWeightKg,
      params.network.maxSingleRackWeightKg,
      params.storage.maxSingleRackWeightKg
    ),
    totalFootprintSqm: Number(
      (
        params.compute.footprintSqm +
        params.network.footprintSqm +
        params.storage.footprintSqm
      ).toFixed(2)
    ),
    contributions: {
      compute: params.compute,
      network: params.network,
      storage: params.storage,
    },
  };
}

export function runFullDealPipeline(
  inputDeal: AnchorProject,
  catalog: MasterCatalog
): AnchorProject {
  const deal = normalizeDeal(inputDeal);

  const priorAckIds = new Set(
    getAllBomItems(deal)
      .filter((i) => i.acknowledgedForFreeze)
      .map((i) => i.id)
  );

  const useCaseResult = sizeUseCase(deal.brief.archetype, deal.brief.useCase);

  const targetGpus =
    deal.sizing.optimizationProfile.downsizeApplied &&
    deal.sizing.optimizationProfile.potentialDownsizedGpus > 0
      ? deal.sizing.optimizationProfile.potentialDownsizedGpus
      : useCaseResult.baselineGpuCount;

  const computeOut = sizeCompute({
    targetGpuCount: targetGpus,
    preferredFormFactor: deal.brief.computeFormFactor,
    recommendedFormFactor: useCaseResult.recommendedFormFactor,
    selectedComputeSkuId: deal.brief.selectedComputeSkuId,
    selectedBladeSkuId: deal.brief.selectedBladeSkuId,
    bladesPerRackOverride: deal.brief.bladesPerRackOverride,
    targetRackCount: deal.brief.targetRackCount,
    computePools: deal.brief.computePools,
    gpusPerRackOverride: deal.brief.gpusPerRackOverride,
    includeStandardCpuNodes: deal.brief.includeStandardCpuNodes,
    includeScaleUpSmpNodes: deal.brief.includeScaleUpSmpNodes,
    scaleUpSmpNodeCount: deal.brief.scaleUpSmpNodeCount,
    workloadProfile: deal.brief.useCase.workloadProfile,
    catalog,
  });

  const includeKv =
    deal.brief.includeKvCacheTier === 'auto'
      ? useCaseResult.recommendKvCacheTier
      : deal.brief.includeKvCacheTier;
  const includeParallel =
    deal.brief.includeParallelTier === 'auto'
      ? useCaseResult.recommendParallelTier
      : deal.brief.includeParallelTier;

  const storageOut = sizeStorage({
    includeKvCacheTier: includeKv,
    targetKvCacheTb: useCaseResult.recommendedKvCacheTb,
    includeParallelTier: includeParallel,
    targetParallelTb: useCaseResult.recommendedParallelTb,
    catalog,
  });

  const chosenTopology =
    deal.sizing.networkTopologyChoice ??
    recommendDefaultTopology(
      deal.brief.archetype,
      deal.brief.useCase.workloadProfile,
      computeOut.summary.totalGpus
    );

  const networkOut = sizeNetwork({
    totalNics: computeOut.summary.totalNics,
    totalGpus: computeOut.summary.totalGpus,
    topology: chosenTopology,
    extraStoragePorts: storageOut.summary.storageFabricPorts,
    switchCoolingDomain: deal.brief.switchCoolingDomain,
    switchPlacementDistance: deal.brief.switchPlacementDistance,
    catalog,
  });

  const facilityEnvelope = mergeFacilityEnvelope({
    compute: computeOut.envelopeContribution,
    network: networkOut.envelopeContribution,
    storage: storageOut.envelopeContribution,
    computeAirRacks: computeOut.airRacks,
    computeDlcRacks: computeOut.dlcRacks,
  });

  const mdcOut = sizeMdc({
    envelope: facilityEnvelope,
    siteCity: deal.brief.siteCity,
    coolingStrategy: deal.brief.coolingStrategy,
    redundancyTier: deal.brief.redundancyTier,
    mdcEnabled: deal.brief.activePillars.mdc,
    selectedContainerSkuId: deal.brief.selectedContainerSkuId,
    maxRackHeightMm: computeOut.maxRackHeightMm,
    maxRackWidthMm: computeOut.maxRackWidthMm,
    integratedInRackCdu: computeOut.integratedInRackCdu,
    catalog,
  });

  const mdcItemsWithAck = mdcOut.items.map((item) =>
    priorAckIds.has(item.id) ? { ...item, acknowledgedForFreeze: true } : item
  );

  const chosenEngine =
    deal.sizing.optimizationProfile.servingEngine ??
    recommendServingEngine(
      deal.brief.archetype,
      deal.brief.useCase,
      computeOut.summary.totalGpus
    );

  const baselineTokPerSecForCluster = Math.round(
    (useCaseResult.estimatedBaselineTokensPerSec / Math.max(1, useCaseResult.baselineGpuCount)) *
      computeOut.summary.totalGpus
  );

  const optProfile = modelOptimization({
    archetype: deal.brief.archetype,
    useCase: deal.brief.useCase,
    currentGpuCount: computeOut.summary.totalGpus,
    baselineTokensPerSec: baselineTokPerSecForCluster,
    servingEngine: chosenEngine,
    quantization: deal.sizing.optimizationProfile.quantization,
    prefixCaching: deal.sizing.optimizationProfile.prefixCaching,
    kvCacheOffload: includeKv,
    disaggregatedPrefillDecode:
      deal.sizing.optimizationProfile.disaggregatedPrefillDecode,
    downsizeApplied: deal.sizing.optimizationProfile.downsizeApplied,
  });

  const infraSubtotal = [
    ...computeOut.items,
    ...networkOut.items,
    ...storageOut.items,
    ...mdcItemsWithAck,
  ].reduce((acc, i) => acc + i.qty * i.unitCost, 0);

  const platformAndServiceItems = sizePlatformAndServices({
    archetype: deal.brief.archetype,
    totalGpus: computeOut.summary.totalGpus,
    deepOptimizationRequested:
      optProfile.disaggregatedPrefillDecode || optProfile.quantization !== 'fp16',
    hardwareAndMdcBaseCost: infraSubtotal,
    amcYears: deal.brief.amcYears,
    catalog,
  });

  const allItems: BomLineItem[] = [
    ...computeOut.items,
    ...networkOut.items,
    ...storageOut.items,
    ...mdcItemsWithAck,
    ...platformAndServiceItems,
  ];

  const archetypeDefaults = catalog.archetypes[deal.brief.archetype];
  const milestones =
    deal.commercial.paymentMilestones.length > 0
      ? deal.commercial.paymentMilestones
      : archetypeDefaults.defaultPaymentMilestones;

  const rawCostAdjPct = deal.commercial.costAdjustmentPct;
  const costFactor =
    typeof rawCostAdjPct === 'number' && rawCostAdjPct > 0 && rawCostAdjPct !== 100
      ? rawCostAdjPct / 100
      : 1;
  const adjustedItemsForCommercials =
    costFactor === 1
      ? allItems
      : allItems.map((item) => ({
          ...item,
          unitCost: Math.round(item.unitCost * costFactor),
        }));

  const commOut = calcCommercials({
    archetype: deal.brief.archetype,
    allItems: adjustedItemsForCommercials,
    marginPct: deal.commercial.marginPct,
    contingencyPct: deal.commercial.contingencyPct,
    paymentMilestones: milestones,
    totalGpus: computeOut.summary.totalGpus,
    optimizedTokensPerSec: optProfile.optimizedTokensPerSec,
    estimatedAnnualPowerCostInr: mdcOut.summary.estimatedAnnualPowerCostInr,
    amcYears: deal.brief.amcYears,
    catalog,
  });

  const nextDeal: AnchorProject = {
    ...deal,
    meta: {
      ...deal.meta,
      updatedAt: new Date().toISOString(),
      catalogVersionUsed: catalog.meta.catalogVersion,
    },
    pillars: {
      brief: 'locked',
      compute: 'locked',
      network: 'locked',
      mdc: 'locked',
      storage: 'locked',
      optimization: 'locked',
      commercials: 'locked',
    },
    sizing: {
      useCaseResult,
      computeItems: computeOut.items,
      computeSummary: computeOut.summary,
      networkItems: networkOut.items,
      networkTopologyChoice: chosenTopology,
      networkSummary: networkOut.summary,
      storageItems: storageOut.items,
      storageSummary: storageOut.summary,
      facilityEnvelope,
      mdcItems: mdcItemsWithAck,
      coolingStrategyChoice: deal.brief.coolingStrategy,
      mdcSummary: mdcOut.summary,
      optimizationProfile: optProfile,
      platformAndServiceItems,
    },
    commercial: {
      ...deal.commercial,
      currency: catalog.meta.baseCurrency,
      paymentMilestones: milestones,
      ...commOut,
    },
  };

  const flags = runCritique(nextDeal);
  nextDeal.critique = {
    lastRunAt: new Date().toISOString(),
    flags,
  };

  return nextDeal;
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

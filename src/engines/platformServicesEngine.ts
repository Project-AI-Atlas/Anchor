import type {
  BomLineItem,
  CustomerArchetype,
  MasterCatalog,
} from '../types/anchorProject';

/**
 * Pure deterministic Engine 7: Platform Control Plane, Optimization Engineering, Commissioning & AMC BOM.
 */
export function sizePlatformAndServices(params: {
  archetype: CustomerArchetype;
  totalGpus: number;
  deepOptimizationRequested: boolean;
  hardwareAndMdcBaseCost: number;
  amcYears: number;
  catalog: MasterCatalog;
}): BomLineItem[] {
  const items: BomLineItem[] = [];
  const needsMultiTenant = params.archetype === 'commercial_ai_factory';

  // 1. Platform Control Plane License
  const platformSku =
    params.catalog.platform.find((p) => p.multiTenantReady === needsMultiTenant) ??
    params.catalog.platform[0];

  if (platformSku) {
    const qty =
      platformSku.pricingModel === 'per_gpu_annual'
        ? Math.max(1, params.totalGpus) * Math.max(1, params.amcYears)
        : 1;
    items.push({
      id: `plt-${platformSku.skuId}`,
      skuId: platformSku.skuId,
      name: `${platformSku.name} (${params.totalGpus} GPUs x ${params.amcYears} yr)`,
      category: 'platform',
      qty,
      unitCost: platformSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: needsMultiTenant
        ? 'Commercial AI Factory requires tenant namespace isolation, quotas, and metering hooks.'
        : 'Sovereign enterprise/PSU governance control plane with RBAC and audit logging.',
    });
  }

  // 2. Optimization Engineering Work-Package
  const deepSku =
    params.catalog.optimization.find((o) => o.skuId.includes('DEEP')) ??
    params.catalog.optimization[params.catalog.optimization.length - 1];
  const stdSku =
    params.catalog.optimization.find((o) => o.skuId.includes('STD')) ??
    params.catalog.optimization[0];

  const optSku =
    needsMultiTenant || params.deepOptimizationRequested ? deepSku : stdSku;
  if (optSku) {
    items.push({
      id: `opt-${optSku.skuId}`,
      skuId: optSku.skuId,
      name: `${optSku.name} (${optSku.effortPersonDays} Person-Days)`,
      category: 'optimization',
      qty: 1,
      unitCost: optSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: `Includes kernel/serving tuning targeting +${optSku.expectedThroughputGainPct}% uplift up to inference handover.`,
    });
  }

  // 3. Turnkey Commissioning & Multi-Year AMC
  const commSku = params.catalog.services.find(
    (s) => s.pricingModel === 'pct_of_hardware_and_mdc'
  );
  if (commSku && params.hardwareAndMdcBaseCost > 0) {
    const commCost = Math.round(params.hardwareAndMdcBaseCost * (commSku.ratePct / 100));
    items.push({
      id: `srv-${commSku.skuId}`,
      skuId: commSku.skuId,
      name: `${commSku.name} (${commSku.ratePct}% of Infra)`,
      category: 'services',
      qty: 1,
      unitCost: commCost,
      sourcingTier: 'catalog_verified',
      rationale: 'Site installation, rack integration, burn-in, and acceptance benchmarking.',
    });
  }

  const amcSku = params.catalog.services.find(
    (s) => s.pricingModel === 'pct_of_hardware_and_mdc_per_year'
  );
  if (amcSku && params.hardwareAndMdcBaseCost > 0 && params.amcYears > 0) {
    const annualAmcCost = Math.round(
      params.hardwareAndMdcBaseCost * (amcSku.ratePct / 100)
    );
    items.push({
      id: `srv-${amcSku.skuId}`,
      skuId: amcSku.skuId,
      name: `${amcSku.name} (${params.amcYears} Years @ ${amcSku.ratePct}%/yr)`,
      category: 'services',
      qty: params.amcYears,
      unitCost: annualAmcCost,
      sourcingTier: 'catalog_verified',
      rationale: `Comprehensive 24x7 L2/L3 hardware & platform support for ${params.amcYears} year(s).`,
    });
  }

  return items;
}

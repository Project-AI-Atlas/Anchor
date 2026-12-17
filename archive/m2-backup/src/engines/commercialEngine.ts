import type {
  BomLineItem,
  CashFlowMonth,
  CustomerArchetype,
  MasterCatalog,
  PaymentMilestone,
  UnitCostFloor,
} from '../types/anchorProject';

export interface CommercialEngineOutput {
  catalogBaseCostExclTax: number;
  customTier3CostExclTax: number;
  baseCostExclTax: number;
  contingencyAmount: number;
  marginAmount: number;
  sellPriceExclTax: number;
  gstAmount: number;
  totalCustomerPriceInclTax: number;
  grossMarginPctActual: number;
  peakNegativeWorkingCapital: number;
  peakTroughMonth: number;
  workingCapitalFinancingCost: number;
  bankGuaranteeFeeCost: number;
  cashFlowCurve: CashFlowMonth[];
  unitCostFloor: UnitCostFloor | null;
}

/**
 * Pure deterministic Engine 8: BOM Roll-Up, Margin/GST, 12-Month Working-Capital Curve
 * & Commercial AI Factory Client Unit-Cost Floor Benchmark.
 */
export function calcCommercials(params: {
  archetype: CustomerArchetype;
  allItems: BomLineItem[];
  marginPct: number;
  contingencyPct: number;
  paymentMilestones: PaymentMilestone[];
  totalGpus: number;
  optimizedTokensPerSec: number;
  estimatedAnnualPowerCostInr: number;
  amcYears: number;
  catalog: MasterCatalog;
}): CommercialEngineOutput {
  let catalogBaseCostExclTax = 0;
  let customTier3CostExclTax = 0;
  let annualAmcSellEstimate = 0;

  for (const item of params.allItems) {
    const lineTotal = item.qty * item.unitCost;
    if (item.sourcingTier === 'beyond_catalog_custom') {
      customTier3CostExclTax += lineTotal;
    } else {
      catalogBaseCostExclTax += lineTotal;
    }
    if (item.skuId.includes('AMC')) {
      annualAmcSellEstimate += item.unitCost; // 1 year unit cost
    }
  }

  const baseCostExclTax = Math.round(catalogBaseCostExclTax + customTier3CostExclTax);
  const contingencyAmount = Math.round(baseCostExclTax * (params.contingencyPct / 100));
  const landedCost = baseCostExclTax + contingencyAmount;

  // Gross margin on sell price: sell = landed / (1 - marginPct/100)
  const clampedMargin = Math.min(45, Math.max(0, params.marginPct));
  const sellPriceExclTax =
    landedCost > 0 ? Math.round(landedCost / (1 - clampedMargin / 100)) : 0;
  const marginAmount = Math.max(0, sellPriceExclTax - landedCost);

  const gstRate = params.catalog.commercialDefaults.gstHardwarePct;
  const gstAmount = Math.round(sellPriceExclTax * (gstRate / 100));
  const totalCustomerPriceInclTax = sellPriceExclTax + gstAmount;
  const grossMarginPctActual =
    sellPriceExclTax > 0 ? Number(((marginAmount / sellPriceExclTax) * 100).toFixed(2)) : 0;

  // 12-Month Working Capital Cash-Flow Model (Months 0..11)
  // Typical OEM/SI outflow schedule: 30% PO advance M0, 40% factory readiness M2, 20% shipment M4, 10% commissioning M6
  const supplierSchedule: Record<number, number> = {
    0: 0.3,
    2: 0.4,
    4: 0.2,
    6: 0.1,
  };

  const milestones =
    params.paymentMilestones.length > 0
      ? params.paymentMilestones
      : params.catalog.archetypes[params.archetype].defaultPaymentMilestones;

  const cashFlowCurve: CashFlowMonth[] = [];
  let cumulativeBalance = 0;
  let peakNegativeWorkingCapital = 0;
  let peakTroughMonth = 0;
  let totalNegativeMonthExposure = 0;

  for (let m = 0; m <= 11; m++) {
    const supplierOutflow = Math.round(landedCost * (supplierSchedule[m] ?? 0));
    const matchingMilestones = milestones.filter((ms) => ms.month === m);
    const inflowPct = matchingMilestones.reduce((acc, ms) => acc + ms.pct, 0);
    const customerInflow = Math.round(sellPriceExclTax * (inflowPct / 100));
    const netCashFlow = customerInflow - supplierOutflow;
    cumulativeBalance += netCashFlow;

    if (cumulativeBalance < peakNegativeWorkingCapital) {
      peakNegativeWorkingCapital = cumulativeBalance;
      peakTroughMonth = m;
    }
    if (cumulativeBalance < 0) {
      totalNegativeMonthExposure += Math.abs(cumulativeBalance);
    }

    cashFlowCurve.push({
      month: m,
      supplierOutflow,
      customerInflow,
      netCashFlow,
      cumulativeBalance,
      milestoneLabel:
        matchingMilestones.length > 0
          ? matchingMilestones.map((ms) => `${ms.stage} (${ms.pct}%)`).join(', ')
          : undefined,
    });
  }

  const monthlyInterestRate =
    params.catalog.commercialDefaults.workingCapitalInterestAnnualPct / 100 / 12;
  const workingCapitalFinancingCost = Math.round(
    totalNegativeMonthExposure * monthlyInterestRate
  );

  // Bank Guarantee fee (typically 10% PBG for PSU/Ministry deals over delivery + AMC)
  const bgPct = params.archetype === 'public_psu_ministry' ? 0.1 : 0.05;
  const bankGuaranteeFeeCost = Math.round(
    sellPriceExclTax *
      bgPct *
      (params.catalog.commercialDefaults.bankGuaranteeFeeAnnualPct / 100) *
      Math.max(1, Math.min(3, params.amcYears))
  );

  // Commercial AI Factory Unit-Cost Floor Benchmark (3-year CapEx amortization)
  let unitCostFloor: UnitCostFloor | null = null;
  if (
    params.catalog.archetypes[params.archetype].requireUnitCostFloor &&
    params.totalGpus > 0
  ) {
    const assumedUtilizationPct = 65;
    const capexExclAmc = Math.max(
      0,
      sellPriceExclTax - annualAmcSellEstimate * Math.max(1, params.amcYears)
    );
    const amortizedCapexAnnualInr = Math.round(capexExclAmc / 3);
    const annualAmcInr = Math.round(annualAmcSellEstimate * (1 + clampedMargin / 100));
    const annualPowerInr = Math.round(params.estimatedAnnualPowerCostInr);
    const totalAnnualOperatingFloorInr =
      amortizedCapexAnnualInr + annualPowerInr + annualAmcInr;

    const billableGpuHoursPerYear =
      params.totalGpus * 8760 * (assumedUtilizationPct / 100);
    const costPerGpuHourInr = Number(
      (totalAnnualOperatingFloorInr / Math.max(1, billableGpuHoursPerYear)).toFixed(2)
    );

    const effectiveTokensPerYear =
      Math.max(100, params.optimizedTokensPerSec) *
      3600 *
      8760 *
      (assumedUtilizationPct / 100);
    const millionTokensPerYear = effectiveTokensPerYear / 1_000_000;
    const costPerMillionTokensInr = Number(
      (totalAnnualOperatingFloorInr / Math.max(1, millionTokensPerYear)).toFixed(2)
    );

    unitCostFloor = {
      amortizedCapexAnnualInr,
      annualPowerInr,
      annualAmcInr,
      totalAnnualOperatingFloorInr,
      costPerGpuHourInr,
      costPerMillionTokensInr,
      assumedUtilizationPct,
    };
  }

  return {
    catalogBaseCostExclTax: Math.round(catalogBaseCostExclTax),
    customTier3CostExclTax: Math.round(customTier3CostExclTax),
    baseCostExclTax,
    contingencyAmount,
    marginAmount,
    sellPriceExclTax,
    gstAmount,
    totalCustomerPriceInclTax,
    grossMarginPctActual,
    peakNegativeWorkingCapital,
    peakTroughMonth,
    workingCapitalFinancingCost,
    bankGuaranteeFeeCost,
    cashFlowCurve,
    unitCostFloor,
  };
}

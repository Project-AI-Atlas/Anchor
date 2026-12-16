import { describe, expect, it } from 'vitest';
import type { MasterCatalog } from '../types/anchorProject';
import { compareNetworkTopologies } from './networkEngine';
import {
  applyPillarRipple,
  createBlankDeal,
  evaluateFreezeReadiness,
  runFullDealPipeline,
} from './pillarHealth';

const TEST_CATALOG: MasterCatalog = {
  schemaVersion: '2.0.0',
  meta: {
    catalogVersion: '2026-Q4-v1',
    effectiveDate: '2026-12-16',
    baseCurrency: 'INR',
    fxRates: { USD_TO_INR: 85.0, EUR_TO_INR: 92.0 },
  },
  compute: [
    {
      skuId: 'CMP-NVL72-DLC',
      name: 'High-Density 72-GPU Liquid-Cooled Rack',
      category: 'gpu_rack',
      gpuModel: 'Blackwell-Class-72',
      gpusPerUnit: 72,
      vramGbPerUnit: 13824,
      nicsPerUnit: 72,
      powerKwMax: 120.0,
      coolingProfile: {
        dlcSharePct: 85,
        airSharePct: 15,
        coolantSupplyTempC: 32,
        coolantReturnTempC: 42,
        maxInletTempC: 40,
      },
      physical: { racksOccupied: 1.0, uHeight: 42, footprintSqm: 1.2, weightKg: 1450 },
      unitCost: 285000000,
      leadTimeWeeks: 24,
      amcAnnualPct: 8.0,
    },
    {
      skuId: 'CMP-8XGPU-AC',
      name: '8-GPU Air-Cooled Enterprise Server (8U)',
      category: 'gpu_server',
      gpuModel: 'Hopper-Blackwell-8x',
      gpusPerUnit: 8,
      vramGbPerUnit: 1128,
      nicsPerUnit: 8,
      powerKwMax: 10.5,
      coolingProfile: {
        dlcSharePct: 0,
        airSharePct: 100,
        coolantSupplyTempC: null,
        coolantReturnTempC: null,
        maxInletTempC: 27,
      },
      physical: { racksOccupied: 0.25, uHeight: 8, footprintSqm: 0.3, weightKg: 135 },
      unitCost: 32000000,
      leadTimeWeeks: 10,
      amcAnnualPct: 7.5,
    },
  ],
  network: {
    switches: [
      {
        skuId: 'NET-SW-64X400G-ROCE',
        name: '64-Port 400G RoCEv2 Ethernet Leaf/Spine Switch (2U)',
        protocol: 'rocev2',
        portCount: 64,
        portSpeedGbps: 400,
        uHeight: 2,
        powerKwMax: 1.8,
        weightKg: 22,
        unitCost: 4200000,
        leadTimeWeeks: 8,
      },
      {
        skuId: 'NET-SW-64X400G-IB',
        name: '64-Port 400G InfiniBand Quantum Switch (2U)',
        protocol: 'infiniband',
        portCount: 64,
        portSpeedGbps: 400,
        uHeight: 2,
        powerKwMax: 1.6,
        weightKg: 20,
        unitCost: 5800000,
        leadTimeWeeks: 12,
      },
    ],
    optics: [
      {
        skuId: 'NET-OPT-400G-DR4',
        name: '400G OSFP Optical Transceiver + Fiber Patch',
        speedGbps: 400,
        powerWatts: 10,
        unitCost: 95000,
      },
      {
        skuId: 'NET-DAC-400G-2M',
        name: '400G Passive Copper DAC (2m Intra-Rack)',
        speedGbps: 400,
        powerWatts: 1,
        unitCost: 28000,
      },
    ],
  },
  storage: [
    {
      skuId: 'STR-G35-KV-NODE',
      name: 'High-Endurance NVMe Context / KV-Cache Offload Node (2U, 120TB, 3 DWPD)',
      tier: 'G3.5_kv_cache',
      usableTb: 120,
      readThroughputGbps: 400,
      dwpd: 3,
      uHeight: 2,
      powerKwMax: 1.4,
      weightKg: 32,
      unitCost: 9200000,
      leadTimeWeeks: 8,
    },
    {
      skuId: 'STR-G4-GDS-250TB',
      name: 'Parallel / Object AI Storage Building Block (4U, 250TB Usable, GDS/RDMA)',
      tier: 'G4_parallel_object',
      usableTb: 250,
      readThroughputGbps: 200,
      dwpd: 1,
      uHeight: 4,
      powerKwMax: 2.2,
      weightKg: 55,
      unitCost: 14500000,
      leadTimeWeeks: 10,
    },
  ],
  facility: {
    containers: [
      {
        skuId: 'MDC-05MW-AC',
        name: '0.5 MW Air / RDHX Modular Data Center Container (40ft)',
        maxItLoadKw: 500,
        maxDlcKw: 0,
        maxAirKw: 500,
        maxRacks: 12,
        maxFloorLoadKgPerRack: 1500,
        pueDesign: 1.32,
        unitCost: 68000000,
        leadTimeWeeks: 16,
      },
      {
        skuId: 'MDC-1MW-DLC',
        name: '1 MW Hybrid DLC / Air Modular Data Center Container (40ft)',
        maxItLoadKw: 1000,
        maxDlcKw: 850,
        maxAirKw: 200,
        maxRacks: 10,
        maxFloorLoadKgPerRack: 1800,
        pueDesign: 1.18,
        unitCost: 115000000,
        leadTimeWeeks: 20,
      },
    ],
    coolingAndPower: [
      {
        skuId: 'MEP-RDHX-45KW',
        name: 'Active Rear Door Heat Exchanger (45 kW per Rack)',
        type: 'rdhx',
        capacityKw: 45,
        unitCost: 2400000,
      },
      {
        skuId: 'MEP-INROW-35KW',
        name: 'In-Row Precision Cooling Unit (35 kW)',
        type: 'in_row',
        capacityKw: 35,
        unitCost: 2800000,
      },
      {
        skuId: 'MEP-CDU-1200',
        name: '1.2 MW In-Row Coolant Distribution Unit (CDU)',
        type: 'cdu',
        capacityKw: 1200,
        unitCost: 18500000,
      },
      {
        skuId: 'MEP-ADIABATIC-1500',
        name: '1.5 MW Adiabatic Dry Cooler Skid',
        type: 'adiabatic_dry_cooler',
        capacityKw: 1500,
        maxAmbientDryBulbC: 48,
        unitCost: 22000000,
      },
    ],
    siteBaselines: [
      {
        city: 'Chennai',
        region: 'Tamil Nadu, IN',
        designDryBulbC: 43,
        designWetBulbC: 30,
        seismicZoneIS1893: 'Zone III',
        monsoonProtection: 'high_coastal_corrosion_cyclone',
        gridTariffPerKwh: 9.2,
      },
      {
        city: 'Guwahati',
        region: 'Assam, IN',
        designDryBulbC: 38,
        designWetBulbC: 29,
        seismicZoneIS1893: 'Zone V',
        monsoonProtection: 'heavy_rainfall_elevated_plinth',
        gridTariffPerKwh: 8.8,
      },
    ],
  },
  platform: [
    {
      skuId: 'PLT-SOV-CORE',
      name: 'Sovereign AI Control Plane (K8s/Slurm + Governance + RBAC)',
      multiTenantReady: false,
      meteringHooksIncluded: false,
      pricingModel: 'per_gpu_annual',
      unitCost: 180000,
    },
    {
      skuId: 'PLT-FACTORY-MT',
      name: 'AI Factory Multi-Tenant Control Plane (Isolation + Quotas + Metering)',
      multiTenantReady: true,
      meteringHooksIncluded: true,
      pricingModel: 'per_gpu_annual',
      unitCost: 340000,
    },
  ],
  optimization: [
    {
      skuId: 'OPT-INF-STD',
      name: 'Standard Inference Engine Setup & Baseline Tuning (vLLM/SGLang)',
      effortPersonDays: 20,
      expectedThroughputGainPct: 30,
      unitCost: 2800000,
    },
    {
      skuId: 'OPT-FACTORY-DEEP',
      name: 'Deep Kernel, Fabric, Quantization & Disaggregated P/D Optimization',
      effortPersonDays: 65,
      expectedThroughputGainPct: 120,
      unitCost: 9500000,
    },
  ],
  services: [
    {
      skuId: 'SRV-COMM-TURNKEY',
      name: 'Turnkey Installation, Commissioning & Acceptance Benchmarking',
      pricingModel: 'pct_of_hardware_and_mdc',
      ratePct: 4.5,
    },
    {
      skuId: 'SRV-AMC-L2L3',
      name: 'Comprehensive 24x7 Hardware & Platform AMC',
      pricingModel: 'pct_of_hardware_and_mdc_per_year',
      ratePct: 8.0,
    },
  ],
  archetypes: {
    commercial_ai_factory: {
      label: 'Commercial AI Factory',
      defaultActiveBlocks: ['compute', 'network', 'mdc', 'storage', 'optimization', 'commercials'],
      requireMultiTenancy: true,
      requireUnitCostFloor: true,
      defaultMarginPct: 18.0,
      defaultContingencyPct: 5.0,
      defaultPaymentMilestones: [
        { stage: 'Contract Signing', pct: 25, month: 0 },
        { stage: 'Hardware Dispatch', pct: 45, month: 4 },
        { stage: 'Commissioning', pct: 20, month: 6 },
        { stage: 'Handover', pct: 10, month: 7 },
      ],
    },
    public_psu_ministry: {
      label: 'Indian PSU / Public Ministry',
      defaultActiveBlocks: ['compute', 'network', 'storage', 'optimization', 'commercials'],
      requireMultiTenancy: false,
      requireUnitCostFloor: false,
      defaultMarginPct: 15.0,
      defaultContingencyPct: 7.0,
      defaultPaymentMilestones: [
        { stage: 'Mobilization (BG)', pct: 10, month: 0 },
        { stage: 'Delivery', pct: 50, month: 5 },
        { stage: 'UAT Go-Live', pct: 30, month: 8 },
        { stage: 'Retention', pct: 10, month: 11 },
      ],
    },
    private_enterprise: {
      label: 'Private Enterprise',
      defaultActiveBlocks: ['compute', 'network', 'storage', 'optimization', 'commercials'],
      requireMultiTenancy: false,
      requireUnitCostFloor: false,
      defaultMarginPct: 20.0,
      defaultContingencyPct: 4.0,
      defaultPaymentMilestones: [
        { stage: 'Advance', pct: 30, month: 0 },
        { stage: 'Delivery', pct: 50, month: 3 },
        { stage: 'Go-Live', pct: 20, month: 5 },
      ],
    },
  },
  commercialDefaults: {
    gstHardwarePct: 18.0,
    gstServicesPct: 18.0,
    workingCapitalInterestAnnualPct: 11.5,
    bankGuaranteeFeeAnnualPct: 1.8,
  },
};

describe('Milestone 2 Reference Deals & Deterministic Engines', () => {
  it('Reference Deal 1: Sovereign PSU / Ministry Build (Guwahati) — Zone V seismic, PSU cash trough & Freeze Gate', () => {
    const draft = createBlankDeal({
      clientName: 'Ministry of DoNER',
      dealName: 'Guwahati Sovereign AI Hub',
      archetype: 'public_psu_ministry',
      siteCity: 'Guwahati',
      ownerEmail: 'architect@example.com',
      catalogVersion: TEST_CATALOG.meta.catalogVersion,
    });

    const solved = runFullDealPipeline(draft, TEST_CATALOG);

    // 32 GPUs -> 4x 8-GPU air-cooled servers
    expect(solved.sizing.computeSummary?.totalGpus).toBe(32);
    expect(solved.sizing.computeSummary?.formFactorUsed).toBe('air_server');

    // Convergent envelope includes Compute + Network + Storage air heat
    expect(solved.sizing.facilityEnvelope.totalItLoadKw).toBeGreaterThan(42);
    expect(solved.sizing.facilityEnvelope.airHeatKw).toBe(
      solved.sizing.facilityEnvelope.totalItLoadKw
    );

    // Guwahati IS 1893 Zone V inserts a Tier 3 custom seismic/plinth item
    expect(solved.sizing.mdcSummary?.seismicZone).toBe('Zone V');
    const seismicItem = solved.sizing.mdcItems.find(
      (i) => i.skuId === 'CUSTOM-CIVIL-SEISMIC'
    );
    expect(seismicItem).toBeDefined();
    expect(seismicItem?.sourcingTier).toBe('beyond_catalog_custom');

    // PSU 10/50/30/10 milestones create a significant negative working capital trough before Month 5
    expect(solved.commercial.peakNegativeWorkingCapital).toBeLessThan(0);
    expect(solved.commercial.peakTroughMonth).toBeGreaterThanOrEqual(2);
    expect(solved.commercial.peakTroughMonth).toBeLessThanOrEqual(4);
    expect(solved.commercial.unitCostFloor).toBeNull();

    // Freeze Gate must block until Tier 3 seismic item is acknowledged
    expect(evaluateFreezeReadiness(solved).ready).toBe(false);
    seismicItem!.acknowledgedForFreeze = true;
    expect(evaluateFreezeReadiness(solved).ready).toBe(true);
  });

  it('Reference Deal 2: Commercial AI Factory (Chennai 144-GPU MaaS) — Thermal Trim Chiller, Dynamo Uplift & Unit-Cost Floor', () => {
    const draft = createBlankDeal({
      clientName: 'Apex Cloud AI Factory',
      dealName: 'Chennai 144-GPU MaaS Factory',
      archetype: 'commercial_ai_factory',
      siteCity: 'Chennai',
      ownerEmail: 'architect@example.com',
      catalogVersion: TEST_CATALOG.meta.catalogVersion,
    });

    const solved = runFullDealPipeline(draft, TEST_CATALOG);

    // 144 GPUs -> 2x 72-GPU DLC racks
    expect(solved.sizing.computeSummary?.totalGpus).toBe(144);
    expect(solved.sizing.computeSummary?.formFactorUsed).toBe('dlc_rack');

    // Chennai 30°C wet-bulb triggers ASHRAE peak-summer squeeze + Tier 3 Trim Chiller
    expect(solved.sizing.mdcSummary?.thermalSqueezeDetected).toBe(true);
    expect(solved.sizing.mdcSummary?.dlcHeatRejectionMethod).toBe('adiabatic_trim_chiller');
    expect(
      solved.sizing.mdcItems.some((i) => i.skuId === 'CUSTOM-TRIM-CHILLER')
    ).toBe(true);

    // G3.5 KV-Cache & G4 Parallel both active for long-context commercial MaaS
    expect(solved.sizing.storageSummary?.includeKvCacheTier).toBe(true);
    expect(solved.sizing.storageSummary?.includeParallelTier).toBe(true);

    // Serving engine Dynamo + FP8 + Disaggregated P/D produces >= 2.0x uplift & downsizing option
    expect(solved.sizing.optimizationProfile.servingEngine).toBe('dynamo');
    expect(solved.sizing.optimizationProfile.expectedThroughputMultiplier).toBeGreaterThanOrEqual(
      2.0
    );
    expect(solved.sizing.optimizationProfile.potentialDownsizedGpus).toBeLessThan(144);

    // Commercial AI Factory generates Unit-Cost Floor per GPU-hr & per 1M tokens
    expect(solved.commercial.unitCostFloor).not.toBeNull();
    expect(solved.commercial.unitCostFloor!.costPerGpuHourInr).toBeGreaterThan(0);
    expect(solved.commercial.unitCostFloor!.costPerMillionTokensInr).toBeGreaterThan(0);

    // Optimization back-pressure loop: applying downsize shrinks GPU count & total CapEx
    const downsizedDraft = {
      ...solved,
      pillars: applyPillarRipple(solved.pillars, 'optimization'),
      sizing: {
        ...solved.sizing,
        optimizationProfile: {
          ...solved.sizing.optimizationProfile,
          downsizeApplied: true,
        },
      },
    };
    const downsizedSolved = runFullDealPipeline(downsizedDraft, TEST_CATALOG);
    expect(downsizedSolved.sizing.computeSummary!.totalGpus).toBeLessThan(144);
    expect(downsizedSolved.commercial.sellPriceExclTax).toBeLessThan(
      solved.commercial.sellPriceExclTax
    );
  });

  it('compares 2-Rail RoCEv2, 4-Rail RoCEv2, and 8-Rail InfiniBand CapEx monotonically', () => {
    const comparison = compareNetworkTopologies({
      totalNics: 144,
      totalGpus: 144,
      extraStoragePorts: 16,
      catalog: TEST_CATALOG,
    });
    expect(comparison.length).toBe(3);
    expect(comparison[0].totalCapexInr).toBeLessThan(comparison[1].totalCapexInr);
    expect(comparison[1].totalCapexInr).toBeLessThan(comparison[2].totalCapexInr);
  });
});

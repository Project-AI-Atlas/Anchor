import { describe, expect, it } from 'vitest';
import { PRE_COOKED_MEALS } from '../data/preCookedMeals';
import { STARTER_MASTER_CATALOG } from '../data/starterCatalog';
import { sizeCompute } from './computeEngine';
import { sizeMdc } from './mdcEngine';
import { compareXdrPlacementTco } from './networkEngine';
import { createBlankDeal, recommendNorthStarDefaults, runFullDealPipeline } from './pillarHealth';
import { KoshVaultBridge } from '../platform/vault/koshVaultBridge';

describe('Wave 1 — Flagship 265 kW 2-Tier Catalog, XDR TCO, Pre-Cooked Meals & Kosh 6+1 Wallet', () => {
  it('sizes 30x Flagship 265 kW Integrated-CDU racks with 30 GB200 NVL4 blades/rack (3,600 GPUs) and omits external row CDUs', () => {
    const draft = createBlankDeal({
      clientName: 'Sovereign Mission',
      dealName: '30-Rack 265kW Build',
      archetype: 'public_psu_ministry',
      siteCity: 'Guwahati',
      ownerEmail: 'architect@example.com',
      catalogVersion: STARTER_MASTER_CATALOG.meta.catalogVersion,
    });
    draft.brief.selectedComputeSkuId = 'CMP-DLC-265KW-WARM';
    draft.brief.selectedBladeSkuId = 'BLD-GB200-NVL4';
    draft.brief.targetRackCount = 30;
    draft.brief.bladesPerRackOverride = 30;

    const solved = runFullDealPipeline(draft, STARTER_MASTER_CATALOG);

    expect(solved.sizing.computeSummary?.totalGpus).toBe(3600);
    expect(solved.sizing.computeSummary?.totalBlades).toBe(900);
    expect(solved.sizing.computeSummary?.integratedInRackCdu).toBe(true);
    expect(solved.sizing.mdcSummary?.externalCdusOmitted).toBe(true);
    expect(solved.sizing.mdcItems.some((i) => i.skuId.includes('CDU'))).toBe(false);
    expect(solved.sizing.mdcItems.some((i) => i.skuId === 'MDC-2MW-HEAVY-BAY')).toBe(true);
  });

  it('calculates fractional last-rack loading accurately on 2-tier 265 kW racks', () => {
    const out = sizeCompute({
      targetGpuCount: 140,
      preferredFormFactor: 'dlc_rack',
      recommendedFormFactor: 'dlc_rack',
      selectedComputeSkuId: 'CMP-DLC-265KW-WARM',
      selectedBladeSkuId: 'BLD-GB200-NVL4',
      bladesPerRackOverride: 30,
      catalog: STARTER_MASTER_CATALOG,
    });

    expect(out.summary.totalBlades).toBe(35);
    expect(out.summary.totalGpus).toBe(140);
    expect(out.summary.fullRacks).toBe(1);
    expect(out.summary.lastRackBlades).toBe(5);
    expect(out.dlcRacks).toBe(2);
    expect(out.integratedInRackCdu).toBe(true);
  });

  it('retains external row CDUs for NVIDIA MGX NVL72 (strictly distinct from Flagship 265 kW)', () => {
    const cmp = sizeCompute({
      targetGpuCount: 144,
      preferredFormFactor: 'dlc_rack',
      recommendedFormFactor: 'dlc_rack',
      selectedComputeSkuId: 'CMP-NVL72-DLC',
      catalog: STARTER_MASTER_CATALOG,
    });
    expect(cmp.integratedInRackCdu).toBe(false);

    const mdc = sizeMdc({
      envelope: {
        source: 'auto_from_pillars',
        totalItLoadKw: cmp.envelopeContribution.itLoadKw,
        dlcHeatKw: cmp.envelopeContribution.dlcHeatKw,
        airHeatKw: cmp.envelopeContribution.airHeatKw,
        coolantSupplyTempC: 32,
        maxInletTempC: 35,
        totalRacks: cmp.dlcRacks + cmp.airRacks,
        airRacks: cmp.airRacks,
        dlcRacks: cmp.dlcRacks,
        airKwPerRack: 10,
        maxSingleRackWeightKg: cmp.envelopeContribution.maxSingleRackWeightKg,
        totalFootprintSqm: cmp.envelopeContribution.footprintSqm,
      },
      siteCity: 'Bengaluru',
      coolingStrategy: 'auto',
      redundancyTier: 'N+1',
      mdcEnabled: true,
      integratedInRackCdu: cmp.integratedInRackCdu,
      catalog: STARTER_MASTER_CATALOG,
    });

    expect(mdc.summary.externalCdusOmitted).toBe(false);
    expect(mdc.items.some((i) => i.skuId.includes('CDU'))).toBe(true);
  });

  it('models XDR 800G Switch Cooling x Hall Placement TCO showing higher optics & air heat in Segregated Air Hall', () => {
    const rows = compareXdrPlacementTco({
      totalNics: 288,
      totalGpus: 288,
      topology: 'ib_8rail_fat_tree',
      extraStoragePorts: 16,
      catalog: STARTER_MASTER_CATALOG,
    });

    expect(rows.length).toBe(3);
    const liquidAdjacent = rows.find((r) => r.id === 'xdr_dlc_adjacent')!;
    const airSegregated = rows.find((r) => r.id === 'xdr_air_segregated')!;
    expect(airSegregated.cablingOpticsCapexInr).toBeGreaterThan(liquidAdjacent.cablingOpticsCapexInr);
    expect(airSegregated.airCoolingOverheadKw).toBeGreaterThan(liquidAdjacent.airCoolingOverheadKw);
  });

  it('builds all 4 Pre-Cooked Meals (Strawman v0) and North Star recommendations cleanly', () => {
    const rec = recommendNorthStarDefaults('frontier_ai_lab', 'training');
    expect(rec.recommendedTopology).toBe('rail_only');
    expect(rec.recommendedRackSkuId).toBe('CMP-DLC-265KW-WARM');

    for (const meal of PRE_COOKED_MEALS) {
      const built = meal.buildDeal(STARTER_MASTER_CATALOG, 'test@example.com');
      expect(built.sizing.computeSummary?.totalGpus ?? 0).toBeGreaterThan(0);
      expect(built.sizing.facilityEnvelope.totalItLoadKw).toBeGreaterThan(0);
    }
  });

  it('verifies Kosh 6+1 Router presets, What-If Cost Simulator & Multi-Currency Wallet', () => {
    const vault = new KoshVaultBridge({ walletCapUsd: 10 });
    vault.applyRoutingPreset('economy');
    const econSim = vault.simulateSessionCost({
      voiceMinutes: 45,
      triageAndTranslateTurns: 50,
      deepAgentTurns: 14,
      visionOcrPages: 4,
      researchQueries: 3,
      ttsNarrations: 6,
    });

    vault.applyRoutingPreset('frontier');
    const frontierSim = vault.simulateSessionCost({
      voiceMinutes: 45,
      triageAndTranslateTurns: 50,
      deepAgentTurns: 14,
      visionOcrPages: 4,
      researchQueries: 3,
      ttsNarrations: 6,
    });

    expect(econSim.bySlot.length).toBe(7);
    expect(frontierSim.totalUsd).toBeGreaterThan(econSim.totalUsd);

    vault.setWalletSettings({ currency: 'INR', fxInrPerUsd: 85, capUsd: 5, hardStopAtCap: true });
    expect(vault.formatUsdInWalletCurrency(1, 0)).toBe('₹85');
    vault.recordWalletLedgerEntry({
      appId: 'anchor',
      capability: 'deep_synthesis',
      providerId: 'google',
      modelId: 'gemini-2.5-pro',
      actualCostUsd: 5.5,
    });
    expect(vault.getProviderWallet('google').exhausted).toBe(true);
  });
});

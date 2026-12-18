import type {
  BomLineItem,
  CoolingStrategyChoice,
  FacilityEnvelope,
  MasterCatalog,
  MdcSummary,
  SiteBaseline,
} from '../types/anchorProject';

export interface MdcEngineOutput {
  items: BomLineItem[];
  summary: MdcSummary;
}

const DEFAULT_SITE_BASELINE: SiteBaseline = {
  city: 'Custom Site (India Baseline)',
  region: 'India',
  designDryBulbC: 42,
  designWetBulbC: 28,
  seismicZoneIS1893: 'Zone III',
  monsoonProtection: 'standard_monsoon',
  gridTariffPerKwh: 9.2,
};

export function findSiteBaseline(city: string, catalog: MasterCatalog): SiteBaseline {
  const normalized = city.trim().toLowerCase();
  const matched = catalog.facility.siteBaselines.find(
    (s) =>
      s.city.toLowerCase() === normalized ||
      s.city.toLowerCase().includes(normalized) ||
      normalized.includes(s.city.toLowerCase())
  );
  return matched ?? { ...DEFAULT_SITE_BASELINE, city: city.trim() || DEFAULT_SITE_BASELINE.city };
}

/**
 * Pure deterministic Engine 5: Convergent Facility Envelope + City ASHRAE Climate -> MDC, Cooling & Civil BOM.
 */
export function sizeMdc(params: {
  envelope: FacilityEnvelope;
  siteCity: string;
  coolingStrategy: CoolingStrategyChoice;
  redundancyTier: 'N' | 'N+1' | '2N';
  mdcEnabled: boolean;
  selectedContainerSkuId?: string | null;
  maxRackHeightMm?: number;
  maxRackWidthMm?: number;
  catalog: MasterCatalog;
}): MdcEngineOutput {
  const site = findSiteBaseline(params.siteCity, params.catalog);
  const notes: string[] = [];
  const items: BomLineItem[] = [];

  const totalItKw = Math.max(0, params.envelope.totalItLoadKw);
  const dlcKw = Math.max(0, params.envelope.dlcHeatKw);
  const airKw = Math.max(0, params.envelope.airHeatKw);
  const hasDlc = dlcKw > 0;
  const hasAir = airKw > 0;

  // 1. Air-Cooled Rack Density Judgment (No rigid form rule)
  let airCoolingMethod: MdcSummary['airCoolingMethod'] = 'none';
  if (hasAir) {
    if (
      params.coolingStrategy === 'pure_air' ||
      params.coolingStrategy === 'in_row' ||
      params.coolingStrategy === 'rdhx'
    ) {
      airCoolingMethod = params.coolingStrategy;
    } else if (params.envelope.airKwPerRack > 25) {
      airCoolingMethod = 'rdhx';
      notes.push(
        `Air rack density (${params.envelope.airKwPerRack} kW/rack > 25 kW) triggers Active RDHX to eliminate hot-spot recirculation.`
      );
    } else if (params.envelope.airKwPerRack > 12) {
      airCoolingMethod = params.mdcEnabled ? 'rdhx' : 'in_row';
      notes.push(
        `Moderate air density (${params.envelope.airKwPerRack} kW/rack): selected ${
          airCoolingMethod === 'rdhx' ? 'Active RDHX (compact MDC footprint)' : 'Close-Coupled In-Row Cooling'
        }.`
      );
    } else {
      airCoolingMethod = 'pure_air';
      notes.push(
        `Low air rack density (${params.envelope.airKwPerRack} kW/rack <= 12 kW): standard hot/cold aisle room air cooling is sufficient.`
      );
    }
  }

  // 2. DLC ASHRAE Wet-Bulb Thermal Squeeze Analysis
  // Adiabatic dry cooler realistic supply floor = designWetBulbC + 6°C (approach + pad efficiency)
  const adiabaticSupplyFloorC = site.designWetBulbC + 6;
  const hardwareCoolantSupplyTargetC = params.envelope.coolantSupplyTempC ?? 32;
  const thermalSqueezeDetected =
    hasDlc && adiabaticSupplyFloorC > hardwareCoolantSupplyTargetC;

  let dlcHeatRejectionMethod: MdcSummary['dlcHeatRejectionMethod'] = 'none';
  if (hasDlc) {
    if (
      params.coolingStrategy === 'adiabatic_only' ||
      params.coolingStrategy === 'adiabatic_trim_chiller' ||
      params.coolingStrategy === 'full_mechanical_chiller'
    ) {
      dlcHeatRejectionMethod = params.coolingStrategy;
    } else if (thermalSqueezeDetected) {
      dlcHeatRejectionMethod = 'adiabatic_trim_chiller';
      notes.push(
        `ASHRAE Peak Summer Alert (${site.city}: ${site.designDryBulbC}°C DB / ${site.designWetBulbC}°C WB): Adiabatic supply floor (~${adiabaticSupplyFloorC}°C) exceeds target ${hardwareCoolantSupplyTargetC}°C coolant supply. Added Peak-Summer Trim Chiller (Tier 3 Custom) to maintain optimal annual PUE without summer de-rating.`
      );
    } else {
      dlcHeatRejectionMethod = 'adiabatic_only';
      notes.push(
        `${site.city} design wet-bulb (${site.designWetBulbC}°C WB) permits year-round adiabatic dry-cooler operation (~${adiabaticSupplyFloorC}°C floor vs ${hardwareCoolantSupplyTargetC}°C target).`
      );
    }
  }

  // 3. Modular Data Center Container Sizing (checks physical rack height/width/weight & explicit container SKU)
  const needsHeavyWideBay =
    (params.maxRackHeightMm ?? 2100) >= 2350 ||
    (params.maxRackWidthMm ?? 600) >= 850 ||
    params.envelope.maxSingleRackWeightKg > 1800;

  const explicitContainer = params.selectedContainerSkuId
    ? params.catalog.facility.containers.find(
        (c) => c.skuId.toLowerCase() === params.selectedContainerSkuId!.trim().toLowerCase()
      )
    : undefined;

  const heavyBaySku = params.catalog.facility.containers.find(
    (c) => c.shellFormat === '13_5m_heavy_bay' || c.maxFloorLoadKgPerRack >= 2000
  );
  const dlcContainerSku =
    explicitContainer && explicitContainer.maxDlcKw > 0
      ? explicitContainer
      : needsHeavyWideBay && heavyBaySku
        ? heavyBaySku
        : params.catalog.facility.containers.find((c) => c.maxDlcKw > 0);
  const acContainerSku =
    explicitContainer && explicitContainer.maxDlcKw === 0
      ? explicitContainer
      : params.catalog.facility.containers.find((c) => c.maxDlcKw === 0);

  let containerCount = 0;
  let basePue = hasDlc ? 1.22 : 1.38;

  if (params.mdcEnabled && totalItKw > 0) {
    if (hasDlc && dlcContainerSku) {
      const byLoad = Math.ceil(totalItKw / dlcContainerSku.maxItLoadKw);
      const byDlc = Math.ceil(dlcKw / dlcContainerSku.maxDlcKw);
      const byRacks = Math.ceil(params.envelope.totalRacks / dlcContainerSku.maxRacks);
      const qty = Math.max(1, byLoad, byDlc, byRacks);
      containerCount += qty;
      basePue = dlcContainerSku.pueDesign;

      items.push({
        id: `mdc-${dlcContainerSku.skuId}`,
        skuId: dlcContainerSku.skuId,
        name: dlcContainerSku.name,
        category: 'mdc',
        qty,
        unitCost: dlcContainerSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `Sized ${qty} hybrid DLC container(s) for ${totalItKw} kW IT load (${dlcKw} kW DLC / ${airKw} kW Air) across ${params.envelope.totalRacks} racks.`,
      });
    } else if (acContainerSku) {
      const byLoad = Math.ceil(totalItKw / acContainerSku.maxItLoadKw);
      const byRacks = Math.ceil(params.envelope.totalRacks / acContainerSku.maxRacks);
      const qty = Math.max(1, byLoad, byRacks);
      containerCount += qty;
      basePue = acContainerSku.pueDesign;

      items.push({
        id: `mdc-${acContainerSku.skuId}`,
        skuId: acContainerSku.skuId,
        name: acContainerSku.name,
        category: 'mdc',
        qty,
        unitCost: acContainerSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `Sized ${qty} air/RDHX container(s) for ${totalItKw} kW IT load across ${params.envelope.totalRacks} racks.`,
      });
    }
  } else if (!params.mdcEnabled) {
    notes.push('MDC Shell skipped (deploying inside customer existing hall / white space).');
  }

  // 4. Air-Side Cooling Equipment (RDHX / In-Row)
  const rdhxSku = params.catalog.facility.coolingAndPower.find((c) => c.type === 'rdhx');
  const inRowSku = params.catalog.facility.coolingAndPower.find((c) => c.type === 'in_row');
  const redundancyAdd = params.redundancyTier === 'N' ? 0 : 1;

  if (airCoolingMethod === 'rdhx' && rdhxSku && airKw > 0) {
    const qty = Math.max(params.envelope.airRacks, Math.ceil(airKw / rdhxSku.capacityKw));
    items.push({
      id: `mep-${rdhxSku.skuId}`,
      skuId: rdhxSku.skuId,
      name: rdhxSku.name,
      category: 'mdc',
      qty,
      unitCost: rdhxSku.unitCost,
      sourcingTier: 'advisory_selection',
      rationale: `Advisory selection: ${qty} Active RDHX doors for ${airKw} kW air-side heat (compute/switches/storage).`,
    });
  } else if (airCoolingMethod === 'in_row' && inRowSku && airKw > 0) {
    const baseUnits = Math.ceil(airKw / inRowSku.capacityKw);
    const qty = params.redundancyTier === '2N' ? baseUnits * 2 : baseUnits + redundancyAdd;
    items.push({
      id: `mep-${inRowSku.skuId}`,
      skuId: inRowSku.skuId,
      name: inRowSku.name,
      category: 'mdc',
      qty,
      unitCost: inRowSku.unitCost,
      sourcingTier: 'advisory_selection',
      rationale: `Advisory selection: ${qty} In-Row cooling units (${params.redundancyTier}) for ${airKw} kW air load.`,
    });
  }

  // 5. DLC CDUs + Heat Rejection Plant (Adiabatic / Trim Chiller / Mechanical Chiller)
  const cduCandidates = params.catalog.facility.coolingAndPower.filter((c) => c.type === 'cdu');
  const cduSku =
    dlcKw > 1200 && cduCandidates.length > 1
      ? cduCandidates.reduce((best, cur) => (cur.capacityKw > best.capacityKw ? cur : best), cduCandidates[0])
      : cduCandidates[0];
  const adiabaticSku = params.catalog.facility.coolingAndPower.find(
    (c) => c.type === 'adiabatic_dry_cooler'
  );

  if (hasDlc) {
    if (cduSku) {
      const baseCdus = Math.max(1, Math.ceil(dlcKw / cduSku.capacityKw));
      const qty = params.redundancyTier === '2N' ? baseCdus * 2 : baseCdus + redundancyAdd;
      items.push({
        id: `mep-${cduSku.skuId}`,
        skuId: cduSku.skuId,
        name: cduSku.name,
        category: 'mdc',
        qty,
        unitCost: cduSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `${qty} CDU(s) covering ${dlcKw} kW liquid loop with ${params.redundancyTier} redundancy.`,
      });
    }

    if (
      (dlcHeatRejectionMethod === 'adiabatic_only' ||
        dlcHeatRejectionMethod === 'adiabatic_trim_chiller') &&
      adiabaticSku
    ) {
      const baseSkids = Math.max(1, Math.ceil(totalItKw / adiabaticSku.capacityKw));
      const qty = params.redundancyTier === '2N' ? baseSkids * 2 : baseSkids + redundancyAdd;
      items.push({
        id: `mep-${adiabaticSku.skuId}`,
        skuId: adiabaticSku.skuId,
        name: adiabaticSku.name,
        category: 'mdc',
        qty,
        unitCost: adiabaticSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `Primary adiabatic heat rejection (${qty} skid(s), ${params.redundancyTier}) for ${site.city}.`,
      });
    }

    // Tier 3 Beyond-Catalog Custom Chiller when ASHRAE peak wet-bulb requires mechanical assist
    if (dlcHeatRejectionMethod === 'adiabatic_trim_chiller') {
      const trimCapacityKw = Math.max(250, Math.ceil((dlcKw * 0.45) / 50) * 50);
      const estimatedUnitCost = trimCapacityKw * 28000; // ROM INR 28k / kW cooling
      basePue += 0.05;
      items.push({
        id: 'custom-trim-chiller',
        skuId: 'CUSTOM-TRIM-CHILLER',
        name: `Peak-Summer Trim Chiller Skid (${trimCapacityKw} kW, Beyond-Catalog ROM)`,
        category: 'mdc',
        qty: 1,
        unitCost: estimatedUnitCost,
        sourcingTier: 'beyond_catalog_custom',
        rationale: `ASHRAE ${site.city} (${site.designWetBulbC}°C WB) exceeds pure adiabatic supply floor during peak summer/monsoon hours. Vendor quote required before procurement.`,
        acknowledgedForFreeze: false,
      });
    } else if (dlcHeatRejectionMethod === 'full_mechanical_chiller') {
      const chillerKw = Math.max(500, Math.ceil((totalItKw * 1.15) / 100) * 100);
      const estimatedUnitCost = chillerKw * 34000;
      basePue += 0.14;
      items.push({
        id: 'custom-mech-chiller',
        skuId: 'CUSTOM-MECH-CHILLER',
        name: `Full Mechanical Air-Cooled Chiller Plant (${chillerKw} kW, Beyond-Catalog ROM)`,
        category: 'mdc',
        qty: 1,
        unitCost: estimatedUnitCost,
        sourcingTier: 'beyond_catalog_custom',
        rationale: `Zero summer de-rating mechanical chiller plant for ${site.city}. Higher PUE (+0.14) and CapEx; vendor quote required.`,
        acknowledgedForFreeze: false,
      });
    }
  }

  // 6. Site Seismic (IS 1893) & Monsoon/Coastal Civil Engineering Allowances (Tier 3 Custom)
  if (
    site.seismicZoneIS1893.includes('Zone IV') ||
    site.seismicZoneIS1893.includes('Zone V')
  ) {
    const isZoneV = site.seismicZoneIS1893.includes('Zone V');
    const civilAllowance = isZoneV ? 16500000 : 9500000;
    items.push({
      id: 'custom-seismic-plinth',
      skuId: 'CUSTOM-CIVIL-SEISMIC',
      name: `IS 1893 ${site.seismicZoneIS1893} Seismic Bracing, Isolators & Elevated Monsoon Plinth (ROM)`,
      category: 'mdc',
      qty: 1,
      unitCost: civilAllowance,
      sourcingTier: 'beyond_catalog_custom',
      rationale: `${site.city} lies in ${site.seismicZoneIS1893} (${site.monsoonProtection}); heavy GPU racks (${params.envelope.maxSingleRackWeightKg} kg) require engineered seismic anchoring and elevated flood plinth.`,
      acknowledgedForFreeze: false,
    });
    notes.push(
      `IS 1893 ${site.seismicZoneIS1893} detected for ${site.city}: inserted Tier 3 structural anchoring & plinth allowance.`
    );
  } else if (site.monsoonProtection.includes('coastal')) {
    items.push({
      id: 'custom-coastal-coat',
      skuId: 'CUSTOM-COASTAL-C5M',
      name: `Coastal C5-M Anti-Corrosion Coating & Cyclone Tie-Down Package (${site.city}, ROM)`,
      category: 'mdc',
      qty: 1,
      unitCost: 5500000,
      sourcingTier: 'beyond_catalog_custom',
      rationale: `Coastal salt-air exposure (${site.monsoonProtection}) requires C5-M heat-exchanger fin coating and hurricane tie-downs.`,
      acknowledgedForFreeze: false,
    });
    notes.push(
      `Coastal corrosion/cyclone profile for ${site.city}: inserted Tier 3 C5-M protection allowance.`
    );
  }

  // Annualized PUE & Power Estimation
  const estimatedPue = Number(basePue.toFixed(2));
  const totalFacilityPowerKw = Number((totalItKw * estimatedPue).toFixed(1));
  // Assume 75% average steady-state load factor across 8,760 hrs/yr
  const estimatedAnnualPowerCostInr = Math.round(
    totalFacilityPowerKw * 0.75 * 8760 * site.gridTariffPerKwh
  );

  return {
    items,
    summary: {
      cityMatched: site.city,
      designDryBulbC: site.designDryBulbC,
      designWetBulbC: site.designWetBulbC,
      seismicZone: site.seismicZoneIS1893,
      monsoonProfile: site.monsoonProtection,
      airCoolingMethod,
      dlcHeatRejectionMethod,
      thermalSqueezeDetected,
      containerCount,
      estimatedPue,
      totalFacilityPowerKw,
      estimatedAnnualPowerCostInr,
      notes,
    },
  };
}

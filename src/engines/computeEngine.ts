import type {
  BomLineItem,
  ComputeFormFactor,
  ComputeSummary,
  EnvelopeContribution,
  MasterCatalog,
} from '../types/anchorProject';

export interface ComputeEngineOutput {
  items: BomLineItem[];
  summary: ComputeSummary;
  envelopeContribution: EnvelopeContribution;
  airRacks: number;
  dlcRacks: number;
}

/**
 * Pure deterministic Engine 2: Target GPU count + form factor -> Compute BOM & initial Facility Envelope.
 */
export function sizeCompute(params: {
  targetGpuCount: number;
  preferredFormFactor: ComputeFormFactor;
  recommendedFormFactor: 'dlc_rack' | 'air_server';
  catalog: MasterCatalog;
}): ComputeEngineOutput {
  const chosenForm: 'dlc_rack' | 'air_server' =
    params.preferredFormFactor === 'auto'
      ? params.recommendedFormFactor
      : params.preferredFormFactor;

  const dlcSku =
    params.catalog.compute.find((s) => s.category === 'gpu_rack') ??
    params.catalog.compute[0];
  const airSku =
    params.catalog.compute.find((s) => s.category === 'gpu_server') ??
    params.catalog.compute[0];

  const selectedSku = chosenForm === 'dlc_rack' ? dlcSku : airSku;
  const qty = Math.max(1, Math.ceil(params.targetGpuCount / selectedSku.gpusPerUnit));

  const totalGpus = qty * selectedSku.gpusPerUnit;
  const totalVramGb = qty * selectedSku.vramGbPerUnit;
  const totalNics = qty * selectedSku.nicsPerUnit;

  const totalItLoadKw = Number((qty * selectedSku.powerKwMax).toFixed(2));
  const dlcHeatKw = Number(
    (totalItLoadKw * (selectedSku.coolingProfile.dlcSharePct / 100)).toFixed(2)
  );
  const airHeatKw = Number((totalItLoadKw - dlcHeatKw).toFixed(2));

  // For 8U air-cooled servers, pack max 4 servers per 42U rack (1.0 rack per 4 servers)
  const rawRacks = qty * selectedSku.physical.racksOccupied;
  const occupiedRacks = Math.max(1, Math.ceil(rawRacks));
  const isDlc = selectedSku.coolingProfile.dlcSharePct > 0;

  const unitsPerRack = isDlc ? 1 : Math.min(qty, Math.max(1, Math.round(1 / selectedSku.physical.racksOccupied)));
  const maxSingleRackWeightKg = Math.round(
    isDlc ? selectedSku.physical.weightKg : unitsPerRack * selectedSku.physical.weightKg + 180
  );

  const items: BomLineItem[] = [
    {
      id: `cmp-${selectedSku.skuId}`,
      skuId: selectedSku.skuId,
      name: selectedSku.name,
      category: 'compute',
      qty,
      unitCost: selectedSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: `Sized ${qty} unit(s) delivering ${totalGpus} GPUs (${Math.round(totalVramGb / 1024)} TB HBM) to satisfy target of ${params.targetGpuCount} GPUs.`,
    },
  ];

  return {
    items,
    summary: {
      totalGpus,
      totalVramGb,
      totalNics,
      totalNodesOrRacks: qty,
      formFactorUsed: chosenForm,
      skuIdUsed: selectedSku.skuId,
    },
    envelopeContribution: {
      itLoadKw: totalItLoadKw,
      dlcHeatKw,
      airHeatKw,
      racks: occupiedRacks,
      maxSingleRackWeightKg,
      footprintSqm: Number((occupiedRacks * 1.2).toFixed(2)),
      coolantSupplyTempC: selectedSku.coolingProfile.coolantSupplyTempC,
      maxInletTempC: selectedSku.coolingProfile.maxInletTempC,
    },
    airRacks: isDlc ? 0 : occupiedRacks,
    dlcRacks: isDlc ? occupiedRacks : 0,
  };
}

import type {
  BomLineItem,
  ComputeCatalogSku,
  ComputeFormFactor,
  ComputeSummary,
  EnvelopeContribution,
  MasterCatalog,
  WorkloadProfile,
} from '../types/anchorProject';

export interface ComputeEngineOutput {
  items: BomLineItem[];
  summary: ComputeSummary;
  envelopeContribution: EnvelopeContribution;
  airRacks: number;
  dlcRacks: number;
  maxRackHeightMm: number;
  maxRackWidthMm: number;
}

export function sizeCompute(params: {
  targetGpuCount: number;
  preferredFormFactor: ComputeFormFactor;
  recommendedFormFactor: 'dlc_rack' | 'air_server';
  selectedComputeSkuId?: string | null;
  gpusPerRackOverride?: number | null;
  includeStandardCpuNodes?: boolean;
  workloadProfile?: WorkloadProfile;
  catalog: MasterCatalog;
}): ComputeEngineOutput {
  let selectedSku: ComputeCatalogSku | undefined;
  if (params.selectedComputeSkuId) {
    selectedSku = params.catalog.compute.find(
      (s) => s.skuId.toLowerCase() === params.selectedComputeSkuId!.trim().toLowerCase()
    );
  }

  const chosenFormFallback: 'dlc_rack' | 'air_server' =
    params.preferredFormFactor === 'auto'
      ? params.recommendedFormFactor
      : params.preferredFormFactor;

  if (!selectedSku) {
    const dlcSku =
      params.catalog.compute.find((s) => s.category === 'gpu_rack') ??
      params.catalog.compute[0];
    const airSku =
      params.catalog.compute.find((s) => s.category === 'gpu_server') ??
      params.catalog.compute[0];
    selectedSku = chosenFormFallback === 'dlc_rack' ? dlcSku : airSku;
  }

  const isDlcDomain = selectedSku.coolingProfile.dlcSharePct > 0;
  const effectiveFormUsed: 'dlc_rack' | 'air_server' =
    selectedSku.category === 'gpu_rack' || isDlcDomain ? 'dlc_rack' : 'air_server';

  const qty = Math.max(1, Math.ceil(params.targetGpuCount / selectedSku.gpusPerUnit));
  const totalGpus = qty * selectedSku.gpusPerUnit;
  const totalVramGb = qty * selectedSku.vramGbPerUnit;
  const totalNics = qty * selectedSku.nicsPerUnit;

  let totalItLoadKw = Number((qty * selectedSku.powerKwMax).toFixed(2));
  const dlcHeatKw = Number(
    (totalItLoadKw * (selectedSku.coolingProfile.dlcSharePct / 100)).toFixed(2)
  );
  let airHeatKw = Number((totalItLoadKw - dlcHeatKw).toFixed(2));

  let gpusPerRackUsed = selectedSku.gpusPerUnit;
  let occupiedRacks = 1;
  let maxSingleRackWeightKg = selectedSku.physical.weightKg;

  if (selectedSku.category === 'gpu_rack') {
    occupiedRacks = Math.max(1, Math.ceil(qty * selectedSku.physical.racksOccupied));
    gpusPerRackUsed = selectedSku.gpusPerUnit;
    maxSingleRackWeightKg = Math.round(selectedSku.physical.weightKg);
  } else {
    const defaultGpusPerRack =
      selectedSku.serverPacking?.defaultGpusPerRack ??
      Math.max(
        selectedSku.gpusPerUnit,
        Math.round(selectedSku.gpusPerUnit / Math.max(0.1, selectedSku.physical.racksOccupied))
      );
    const maxPhysServersByU = Math.max(
      1,
      Math.floor(40 / Math.max(1, selectedSku.physical.uHeight || 4))
    );
    const requestedGpusPerRack =
      params.gpusPerRackOverride && params.gpusPerRackOverride >= selectedSku.gpusPerUnit
        ? params.gpusPerRackOverride
        : defaultGpusPerRack;
    const serversPerRack = Math.max(
      1,
      Math.min(maxPhysServersByU, Math.floor(requestedGpusPerRack / selectedSku.gpusPerUnit))
    );
    gpusPerRackUsed = serversPerRack * selectedSku.gpusPerUnit;
    occupiedRacks = Math.max(1, Math.ceil(qty / serversPerRack));
    const populatedServersInPeakRack = Math.min(qty, serversPerRack);
    maxSingleRackWeightKg = Math.round(
      populatedServersInPeakRack * selectedSku.physical.weightKg + 180
    );
  }

  const items: BomLineItem[] = [
    {
      id: `cmp-${selectedSku.skuId}`,
      skuId: selectedSku.skuId,
      name: selectedSku.name,
      category: 'compute',
      qty,
      unitCost: selectedSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale:
        selectedSku.category === 'gpu_rack'
          ? `Sized ${qty}x rack-scale unit(s) delivering ${totalGpus} GPUs (${Math.round(totalVramGb / 1024)} TB memory, ${selectedSku.powerKwMax} kW/rack).`
          : `Sized ${qty}x server(s) (${gpusPerRackUsed} GPUs/rack across ${occupiedRacks} compute rack(s)) delivering ${totalGpus} GPUs (${Math.round(totalVramGb / 1024)} TB memory).`,
    },
  ];

  let cpuSupportNodesCount = 0;
  let extraCpuAirRacks = 0;
  if (
    params.includeStandardCpuNodes !== false &&
    Array.isArray(params.catalog.cpuNodes) &&
    params.catalog.cpuNodes.length > 0
  ) {
    const masterSku = params.catalog.cpuNodes.find((n) => n.role === 'master_control');
    const gwSku = params.catalog.cpuNodes.find((n) => n.role === 'gateway_service');
    const ingestSku = params.catalog.cpuNodes.find((n) => n.role === 'data_ingestion');

    let cpuTotalU = 0;
    if (masterSku) {
      const masterQty = 3;
      cpuSupportNodesCount += masterQty;
      cpuTotalU += masterQty * masterSku.uHeight;
      const kw = Number((masterQty * masterSku.powerKwMax).toFixed(2));
      totalItLoadKw = Number((totalItLoadKw + kw).toFixed(2));
      airHeatKw = Number((airHeatKw + kw).toFixed(2));
      items.push({
        id: `cpu-${masterSku.skuId}`,
        skuId: masterSku.skuId,
        name: masterSku.name,
        category: 'compute',
        qty: masterQty,
        unitCost: masterSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: '3-node HA control-plane quorum for Kubernetes / Slurm / cluster management.',
      });
    }

    if (gwSku) {
      const gwQty = Math.max(2, Math.ceil(occupiedRacks / 4) * 2);
      cpuSupportNodesCount += gwQty;
      cpuTotalU += gwQty * gwSku.uHeight;
      const kw = Number((gwQty * gwSku.powerKwMax).toFixed(2));
      totalItLoadKw = Number((totalItLoadKw + kw).toFixed(2));
      airHeatKw = Number((airHeatKw + kw).toFixed(2));
      items.push({
        id: `cpu-${gwSku.skuId}`,
        skuId: gwSku.skuId,
        name: gwSku.name,
        category: 'compute',
        qty: gwQty,
        unitCost: gwSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `${gwQty}x north-south API gateway, IAM, telemetry, and bastion service nodes.`,
      });
    }

    if (
      ingestSku &&
      (params.workloadProfile === 'sovereign_rag' ||
        params.workloadProfile === 'agentic_long_context' ||
        params.workloadProfile === 'hybrid_train_infer')
    ) {
      const ingQty = Math.max(1, Math.ceil(totalGpus / 144));
      cpuSupportNodesCount += ingQty;
      cpuTotalU += ingQty * ingestSku.uHeight;
      const kw = Number((ingQty * ingestSku.powerKwMax).toFixed(2));
      totalItLoadKw = Number((totalItLoadKw + kw).toFixed(2));
      airHeatKw = Number((airHeatKw + kw).toFixed(2));
      items.push({
        id: `cpu-${ingestSku.skuId}`,
        skuId: ingestSku.skuId,
        name: ingestSku.name,
        category: 'compute',
        qty: ingQty,
        unitCost: ingestSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `${ingQty}x high-memory CPU node(s) for document parsing, chunking, and vector index prep.`,
      });
    }

    if (cpuTotalU > 12) {
      extraCpuAirRacks = Math.ceil((cpuTotalU - 12) / 36);
    }
  }

  const maxCoolantInlet =
    selectedSku.hydronics?.maxCoolantInletTempC ??
    selectedSku.coolingProfile.coolantSupplyTempC;

  const maxRackHeightMm =
    selectedSku.category === 'gpu_rack'
      ? selectedSku.physical.dimensionsMm?.heightMm ?? 2200
      : 2100;
  const maxRackWidthMm =
    selectedSku.category === 'gpu_rack'
      ? selectedSku.physical.dimensionsMm?.widthMm ?? 600
      : 600;

  const computeDlcRacks = isDlcDomain ? occupiedRacks : 0;
  const computeAirRacks = (isDlcDomain ? 0 : occupiedRacks) + extraCpuAirRacks;
  const totalOccupiedRacks = computeDlcRacks + computeAirRacks;

  return {
    items,
    summary: {
      totalGpus,
      totalVramGb,
      totalNics,
      totalNodesOrRacks: qty,
      formFactorUsed: effectiveFormUsed,
      skuIdUsed: selectedSku.skuId,
      skuNameUsed: selectedSku.name,
      gpusPerRackUsed,
      maxCoolantInletTempC: maxCoolantInlet,
      maxPressureBar: selectedSku.hydronics?.maxPressureBar ?? null,
      cpuSupportNodesCount,
    },
    envelopeContribution: {
      itLoadKw: totalItLoadKw,
      dlcHeatKw,
      airHeatKw,
      racks: totalOccupiedRacks,
      maxSingleRackWeightKg,
      footprintSqm: Number((totalOccupiedRacks * (maxRackWidthMm >= 850 ? 1.5 : 1.2)).toFixed(2)),
      coolantSupplyTempC: maxCoolantInlet,
      maxInletTempC: selectedSku.coolingProfile.maxInletTempC,
    },
    airRacks: computeAirRacks,
    dlcRacks: computeDlcRacks,
    maxRackHeightMm,
    maxRackWidthMm,
  };
}

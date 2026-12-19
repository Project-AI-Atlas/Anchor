import type {
  BomLineItem,
  ComputeBladeSku,
  ComputeCatalogSku,
  ComputeFormFactor,
  ComputePoolSpec,
  ComputePoolSummary,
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
  integratedInRackCdu: boolean;
}

function findBladeForRack(
  rackSku: ComputeCatalogSku,
  requestedBladeSkuId: string | null | undefined,
  catalog: MasterCatalog
): ComputeBladeSku | undefined {
  const blades = catalog.blades || [];
  if (blades.length === 0) return undefined;
  if (requestedBladeSkuId) {
    const exact = blades.find(
      (b) => b.bladeSkuId.toLowerCase() === requestedBladeSkuId.trim().toLowerCase()
    );
    if (exact) return exact;
  }
  if (rackSku.defaultBladeSkuId) {
    const def = blades.find(
      (b) => b.bladeSkuId.toLowerCase() === rackSku.defaultBladeSkuId!.toLowerCase()
    );
    if (def) return def;
  }
  return blades.find((b) =>
    b.compatibleRackSkuIds.some((id) => id.toLowerCase() === rackSku.skuId.toLowerCase())
  );
}

export function sizeCompute(params: {
  targetGpuCount: number;
  preferredFormFactor: ComputeFormFactor;
  recommendedFormFactor: 'dlc_rack' | 'air_server';
  selectedComputeSkuId?: string | null;
  selectedBladeSkuId?: string | null;
  bladesPerRackOverride?: number | null;
  targetRackCount?: number | null;
  computePools?: ComputePoolSpec[];
  gpusPerRackOverride?: number | null;
  includeStandardCpuNodes?: boolean;
  includeScaleUpSmpNodes?: boolean;
  scaleUpSmpNodeCount?: number;
  workloadProfile?: WorkloadProfile;
  catalog: MasterCatalog;
}): ComputeEngineOutput {
  const items: BomLineItem[] = [];
  const poolSummaries: ComputePoolSummary[] = [];

  let totalGpus = 0;
  let totalVramGb = 0;
  let totalNics = 0;
  let totalNodesOrRacks = 0;
  let totalItLoadKw = 0;
  let dlcHeatKw = 0;
  let airHeatKw = 0;
  let computeDlcRacks = 0;
  let computeAirRacks = 0;
  let maxSingleRackWeightKg = 0;
  let maxRackHeightMm = 2100;
  let maxRackWidthMm = 600;
  let primarySku: ComputeCatalogSku | undefined;
  let primaryBlade: ComputeBladeSku | undefined;
  let primaryGpusPerRack = 72;
  let primaryBladesPerRack: number | undefined;
  let primaryTotalBlades: number | undefined;
  let primaryFullRacks: number | undefined;
  let primaryLastRackBlades: number | undefined;
  let primaryLastRackKw: number | undefined;
  let allDlcRacksIntegratedCdu = true;
  let sawAnyDlcRack = false;

  const chosenFormFallback: 'dlc_rack' | 'air_server' =
    params.preferredFormFactor === 'auto'
      ? params.recommendedFormFactor
      : params.preferredFormFactor;

  const resolveRackSku = (skuId?: string | null): ComputeCatalogSku => {
    if (skuId) {
      const hit = params.catalog.compute.find(
        (s) => s.skuId.toLowerCase() === skuId.trim().toLowerCase()
      );
      if (hit) return hit;
    }
    const dlcSku =
      params.catalog.compute.find((s) => s.category === 'gpu_rack' && s.integratedInRackCdu) ??
      params.catalog.compute.find((s) => s.category === 'gpu_rack') ??
      params.catalog.compute[0];
    const airSku =
      params.catalog.compute.find((s) => s.category === 'gpu_server') ??
      params.catalog.compute[0];
    return chosenFormFallback === 'dlc_rack' ? dlcSku : airSku;
  };

  const poolsToSize: ComputePoolSpec[] =
    Array.isArray(params.computePools) && params.computePools.length > 0
      ? params.computePools
      : [
          {
            id: 'pool-primary',
            label: 'Primary Compute Pool',
            rackSkuId: params.selectedComputeSkuId || '',
            bladeSkuId: params.selectedBladeSkuId,
            targetRacks: params.targetRackCount,
            targetGpus: params.targetGpuCount,
            bladesPerRackOverride: params.bladesPerRackOverride,
          },
        ];

  for (let pIdx = 0; pIdx < poolsToSize.length; pIdx++) {
    const pool = poolsToSize[pIdx];
    const selectedSku = resolveRackSku(pool.rackSkuId);
    if (!primarySku) primarySku = selectedSku;

    const isDlcDomain = selectedSku.coolingProfile.dlcSharePct > 0;
    if (isDlcDomain) {
      sawAnyDlcRack = true;
      if (!selectedSku.integratedInRackCdu) {
        allDlcRacksIntegratedCdu = false;
      }
    }

    const blade =
      selectedSku.supportsBladePacking
        ? findBladeForRack(selectedSku, pool.bladeSkuId, params.catalog)
        : undefined;

    if (blade && selectedSku.category === 'gpu_rack') {
      const chassisBaseKw = selectedSku.chassisBasePowerKw ?? 6.5;
      const thermalMaxBlades = Math.max(
        1,
        Math.floor((selectedSku.powerKwMax - chassisBaseKw) / Math.max(0.5, blade.powerKwPerBlade))
      );
      const specMaxBlades = Math.min(
        36,
        selectedSku.maxBladesPerRack ?? blade.maxBladesPerRack,
        blade.maxBladesPerRack
      );
      const requestedBladesPerRack =
        pool.bladesPerRackOverride && pool.bladesPerRackOverride >= 1
          ? Math.min(36, Math.round(pool.bladesPerRackOverride))
          : Math.min(blade.defaultBladesPerRack, specMaxBlades, thermalMaxBlades);
      const bladesPerRack = Math.max(1, requestedBladesPerRack);

      const totalBlades =
        pool.targetRacks && pool.targetRacks > 0
          ? Math.round(pool.targetRacks) * bladesPerRack
          : Math.max(1, Math.ceil((pool.targetGpus ?? params.targetGpuCount) / blade.gpusPerBlade));

      const racksNeeded = Math.max(1, Math.ceil(totalBlades / bladesPerRack));
      const fullRacks = Math.floor(totalBlades / bladesPerRack);
      const remainderBlades = totalBlades % bladesPerRack;
      const lastRackBlades = remainderBlades === 0 ? bladesPerRack : remainderBlades;

      const fullRackKw = Number((chassisBaseKw + bladesPerRack * blade.powerKwPerBlade).toFixed(2));
      const lastRackKw = Number((chassisBaseKw + lastRackBlades * blade.powerKwPerBlade).toFixed(2));
      const poolItKw = Number(
        (remainderBlades === 0 ? racksNeeded * fullRackKw : fullRacks * fullRackKw + lastRackKw).toFixed(2)
      );
      const poolDlcKw = Number(
        (poolItKw * (selectedSku.coolingProfile.dlcSharePct / 100)).toFixed(2)
      );
      const poolAirKw = Number((poolItKw - poolDlcKw).toFixed(2));
      const poolGpus = totalBlades * blade.gpusPerBlade;
      const poolVram = totalBlades * blade.vramGbPerBlade;
      const poolNics = totalBlades * blade.nicsPerBlade;
      const peakBladesInRack = Math.min(totalBlades, bladesPerRack);
      const peakRackKg = Math.round(
        (selectedSku.chassisBaseWeightKg ?? 440) + peakBladesInRack * blade.weightKgPerBlade
      );

      totalGpus += poolGpus;
      totalVramGb += poolVram;
      totalNics += poolNics;
      totalNodesOrRacks += racksNeeded;
      totalItLoadKw = Number((totalItLoadKw + poolItKw).toFixed(2));
      dlcHeatKw = Number((dlcHeatKw + poolDlcKw).toFixed(2));
      airHeatKw = Number((airHeatKw + poolAirKw).toFixed(2));
      computeDlcRacks += racksNeeded;
      maxSingleRackWeightKg = Math.max(maxSingleRackWeightKg, peakRackKg);
      maxRackHeightMm = Math.max(maxRackHeightMm, selectedSku.physical.dimensionsMm?.heightMm ?? 2500);
      maxRackWidthMm = Math.max(maxRackWidthMm, selectedSku.physical.dimensionsMm?.widthMm ?? 900);

      if (pIdx === 0) {
        primaryBlade = blade;
        primaryGpusPerRack = bladesPerRack * blade.gpusPerBlade;
        primaryBladesPerRack = bladesPerRack;
        primaryTotalBlades = totalBlades;
        primaryFullRacks = remainderBlades === 0 ? racksNeeded : fullRacks;
        primaryLastRackBlades = lastRackBlades;
        primaryLastRackKw = lastRackKw;
      }

      const rackChassisUnitCost = selectedSku.chassisBaseCostInr ?? 42000000;
      const fracNote =
        remainderBlades > 0
          ? `${fullRacks} full rack(s) @ ${bladesPerRack} blades + 1 partial rack @ ${lastRackBlades} blades (${lastRackKw} kW)`
          : `${racksNeeded} full rack(s) @ ${bladesPerRack} blades/rack (${fullRackKw} kW/rack)`;

      items.push({
        id: `cmp-rack-${selectedSku.skuId}-${pIdx}`,
        skuId: selectedSku.skuId,
        name: `${selectedSku.name} — Rack Chassis & Integrated CDU`,
        category: 'compute',
        qty: racksNeeded,
        unitCost: rackChassisUnitCost,
        sourcingTier: 'catalog_verified',
        rationale: `${pool.label}: ${fracNote}. Integrated redundant in-rack CDU eliminates external row CDUs.`,
      });
      items.push({
        id: `cmp-blade-${blade.bladeSkuId}-${pIdx}`,
        skuId: blade.bladeSkuId,
        name: `${blade.name} (${pool.label})`,
        category: 'compute',
        qty: totalBlades,
        unitCost: blade.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `${totalBlades} homogeneous blade(s) × ${blade.gpusPerBlade} GPUs = ${poolGpus} GPUs (${Math.round(poolVram / 1024)} TB HBM, ${blade.powerKwPerBlade} kW/blade).`,
      });

      poolSummaries.push({
        id: pool.id,
        label: pool.label,
        rackSkuId: selectedSku.skuId,
        bladeSkuId: blade.bladeSkuId,
        racks: racksNeeded,
        fullRacks: remainderBlades === 0 ? racksNeeded : fullRacks,
        lastRackBlades,
        totalBlades,
        totalGpus: poolGpus,
        itLoadKw: poolItKw,
        integratedInRackCdu: Boolean(selectedSku.integratedInRackCdu),
      });
    } else if (selectedSku.category === 'gpu_rack') {
      const qty =
        pool.targetRacks && pool.targetRacks > 0
          ? Math.round(pool.targetRacks)
          : Math.max(1, Math.ceil((pool.targetGpus ?? params.targetGpuCount) / selectedSku.gpusPerUnit));
      const poolGpus = qty * selectedSku.gpusPerUnit;
      const poolVram = qty * selectedSku.vramGbPerUnit;
      const poolNics = qty * selectedSku.nicsPerUnit;
      const poolItKw = Number((qty * selectedSku.powerKwMax).toFixed(2));
      const poolDlcKw = Number(
        (poolItKw * (selectedSku.coolingProfile.dlcSharePct / 100)).toFixed(2)
      );
      const poolAirKw = Number((poolItKw - poolDlcKw).toFixed(2));
      const occupiedRacks = Math.max(1, Math.ceil(qty * selectedSku.physical.racksOccupied));

      totalGpus += poolGpus;
      totalVramGb += poolVram;
      totalNics += poolNics;
      totalNodesOrRacks += qty;
      totalItLoadKw = Number((totalItLoadKw + poolItKw).toFixed(2));
      dlcHeatKw = Number((dlcHeatKw + poolDlcKw).toFixed(2));
      airHeatKw = Number((airHeatKw + poolAirKw).toFixed(2));
      if (isDlcDomain) computeDlcRacks += occupiedRacks;
      else computeAirRacks += occupiedRacks;

      maxSingleRackWeightKg = Math.max(maxSingleRackWeightKg, Math.round(selectedSku.physical.weightKg));
      maxRackHeightMm = Math.max(maxRackHeightMm, selectedSku.physical.dimensionsMm?.heightMm ?? 2200);
      maxRackWidthMm = Math.max(maxRackWidthMm, selectedSku.physical.dimensionsMm?.widthMm ?? 600);

      if (pIdx === 0) {
        primaryGpusPerRack = selectedSku.gpusPerUnit;
      }

      items.push({
        id: pIdx === 0 ? `cmp-${selectedSku.skuId}` : `cmp-${selectedSku.skuId}-${pIdx}`,
        skuId: selectedSku.skuId,
        name: selectedSku.name,
        category: 'compute',
        qty,
        unitCost: selectedSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `Sized ${qty}x rack-scale unit(s) delivering ${poolGpus} GPUs (${Math.round(poolVram / 1024)} TB memory, ${selectedSku.powerKwMax} kW/rack).`,
      });

      poolSummaries.push({
        id: pool.id,
        label: pool.label,
        rackSkuId: selectedSku.skuId,
        bladeSkuId: null,
        racks: occupiedRacks,
        fullRacks: occupiedRacks,
        lastRackBlades: 1,
        totalBlades: qty,
        totalGpus: poolGpus,
        itLoadKw: poolItKw,
        integratedInRackCdu: Boolean(selectedSku.integratedInRackCdu),
      });
    } else {
      const qty = Math.max(
        1,
        Math.ceil((pool.targetGpus ?? params.targetGpuCount) / selectedSku.gpusPerUnit)
      );
      const poolGpus = qty * selectedSku.gpusPerUnit;
      const poolVram = qty * selectedSku.vramGbPerUnit;
      const poolNics = qty * selectedSku.nicsPerUnit;
      const poolItKw = Number((qty * selectedSku.powerKwMax).toFixed(2));
      const poolDlcKw = Number(
        (poolItKw * (selectedSku.coolingProfile.dlcSharePct / 100)).toFixed(2)
      );
      const poolAirKw = Number((poolItKw - poolDlcKw).toFixed(2));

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
      const gpusPerRackUsed = serversPerRack * selectedSku.gpusPerUnit;
      const occupiedRacks = Math.max(1, Math.ceil(qty / serversPerRack));
      const populatedServersInPeakRack = Math.min(qty, serversPerRack);
      const rackKg = Math.round(populatedServersInPeakRack * selectedSku.physical.weightKg + 180);

      totalGpus += poolGpus;
      totalVramGb += poolVram;
      totalNics += poolNics;
      totalNodesOrRacks += qty;
      totalItLoadKw = Number((totalItLoadKw + poolItKw).toFixed(2));
      dlcHeatKw = Number((dlcHeatKw + poolDlcKw).toFixed(2));
      airHeatKw = Number((airHeatKw + poolAirKw).toFixed(2));
      if (isDlcDomain) computeDlcRacks += occupiedRacks;
      else computeAirRacks += occupiedRacks;

      maxSingleRackWeightKg = Math.max(maxSingleRackWeightKg, rackKg);
      if (pIdx === 0) {
        primaryGpusPerRack = gpusPerRackUsed;
      }

      items.push({
        id: pIdx === 0 ? `cmp-${selectedSku.skuId}` : `cmp-${selectedSku.skuId}-${pIdx}`,
        skuId: selectedSku.skuId,
        name: selectedSku.name,
        category: 'compute',
        qty,
        unitCost: selectedSku.unitCost,
        sourcingTier: 'catalog_verified',
        rationale: `Sized ${qty}x server(s) (${gpusPerRackUsed} GPUs/rack across ${occupiedRacks} compute rack(s)) delivering ${poolGpus} GPUs (${Math.round(poolVram / 1024)} TB memory).`,
      });

      poolSummaries.push({
        id: pool.id,
        label: pool.label,
        rackSkuId: selectedSku.skuId,
        bladeSkuId: null,
        racks: occupiedRacks,
        fullRacks: Math.floor(qty / serversPerRack),
        lastRackBlades: qty % serversPerRack || serversPerRack,
        totalBlades: qty,
        totalGpus: poolGpus,
        itLoadKw: poolItKw,
        integratedInRackCdu: false,
      });
    }
  }

  const occupiedGpuRacks = computeDlcRacks + computeAirRacks;
  let cpuSupportNodesCount = 0;
  let smpNodesCount = 0;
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
      const gwQty = Math.max(2, Math.ceil(occupiedGpuRacks / 4) * 2);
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

    if (params.includeScaleUpSmpNodes) {
      const smpSku =
        params.catalog.cpuNodes.find((n) => n.role === 'scale_up_smp' && n.ramGb >= 65536) ??
        params.catalog.cpuNodes.find((n) => n.role === 'scale_up_smp');
      if (smpSku) {
        const smpQty = Math.max(1, params.scaleUpSmpNodeCount ?? 2);
        smpNodesCount = smpQty;
        cpuSupportNodesCount += smpQty;
        cpuTotalU += smpQty * smpSku.uHeight;
        const kw = Number((smpQty * smpSku.powerKwMax).toFixed(2));
        totalItLoadKw = Number((totalItLoadKw + kw).toFixed(2));
        airHeatKw = Number((airHeatKw + kw).toFixed(2));
        items.push({
          id: `smp-${smpSku.skuId}`,
          skuId: smpSku.skuId,
          name: smpSku.name,
          category: 'compute',
          qty: smpQty,
          unitCost: smpSku.unitCost,
          sourcingTier: 'catalog_verified',
          rationale: `${smpQty}x Scale-Up Coherent SMP node(s) (${Math.round(smpSku.ramGb / 1024)} TB DDR5 each) for geospatial, graph, and in-memory defense/scientific workloads.`,
        });
      }
    }

    if (cpuTotalU > 12) {
      extraCpuAirRacks = Math.ceil((cpuTotalU - 12) / 36);
    }
  }

  const finalPrimary = primarySku ?? params.catalog.compute[0];
  const effectiveFormUsed: 'dlc_rack' | 'air_server' =
    finalPrimary.category === 'gpu_rack' || finalPrimary.coolingProfile.dlcSharePct > 0
      ? 'dlc_rack'
      : 'air_server';

  const maxCoolantInlet =
    finalPrimary.hydronics?.maxCoolantInletTempC ??
    finalPrimary.coolingProfile.coolantSupplyTempC;

  const totalAirRacks = computeAirRacks + extraCpuAirRacks;
  const totalOccupiedRacks = computeDlcRacks + totalAirRacks;
  const integratedInRackCdu = sawAnyDlcRack && allDlcRacksIntegratedCdu;

  return {
    items,
    summary: {
      totalGpus,
      totalVramGb,
      totalNics,
      totalNodesOrRacks,
      formFactorUsed: effectiveFormUsed,
      skuIdUsed: finalPrimary.skuId,
      skuNameUsed: finalPrimary.name,
      gpusPerRackUsed: primaryGpusPerRack,
      maxCoolantInletTempC: maxCoolantInlet,
      maxPressureBar: finalPrimary.hydronics?.maxPressureBar ?? null,
      cpuSupportNodesCount,
      smpNodesCount,
      integratedInRackCdu,
      bladeSkuIdUsed: primaryBlade?.bladeSkuId ?? null,
      bladeNameUsed: primaryBlade?.name ?? null,
      bladesPerRackUsed: primaryBladesPerRack,
      totalBlades: primaryTotalBlades,
      fullRacks: primaryFullRacks,
      lastRackBlades: primaryLastRackBlades,
      lastRackKw: primaryLastRackKw,
      poolBreakdown: poolSummaries,
    },
    envelopeContribution: {
      itLoadKw: totalItLoadKw,
      dlcHeatKw,
      airHeatKw,
      racks: totalOccupiedRacks,
      maxSingleRackWeightKg,
      footprintSqm: Number((totalOccupiedRacks * (maxRackWidthMm >= 850 ? 1.5 : 1.2)).toFixed(2)),
      coolantSupplyTempC: maxCoolantInlet,
      maxInletTempC: finalPrimary.coolingProfile.maxInletTempC,
    },
    airRacks: totalAirRacks,
    dlcRacks: computeDlcRacks,
    maxRackHeightMm,
    maxRackWidthMm,
    integratedInRackCdu,
  };
}

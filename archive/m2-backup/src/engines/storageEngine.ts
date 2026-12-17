import type {
  BomLineItem,
  EnvelopeContribution,
  MasterCatalog,
  StorageSummary,
} from '../types/anchorProject';

export interface StorageEngineOutput {
  items: BomLineItem[];
  summary: StorageSummary;
  envelopeContribution: EnvelopeContribution;
}

/**
 * Pure deterministic Engine 4: Use-Case Tier Flags -> G3.5 KV-Cache & G4 Parallel/Object BOM + Envelope Delta.
 */
export function sizeStorage(params: {
  includeKvCacheTier: boolean;
  targetKvCacheTb: number;
  includeParallelTier: boolean;
  targetParallelTb: number;
  catalog: MasterCatalog;
}): StorageEngineOutput {
  const kvSku = params.catalog.storage.find((s) => s.tier === 'G3.5_kv_cache');
  const parallelSku = params.catalog.storage.find((s) => s.tier === 'G4_parallel_object');

  const items: BomLineItem[] = [];
  let kvUsableTb = 0;
  let kvThroughputGbps = 0;
  let parallelUsableTb = 0;
  let parallelThroughputGbps = 0;
  let totalU = 0;
  let totalAirKw = 0;
  let totalWeightKg = 0;
  let storageFabricPorts = 0;
  const reasons: string[] = [];

  if (params.includeKvCacheTier && kvSku) {
    const qty = Math.max(1, Math.ceil(Math.max(params.targetKvCacheTb, 60) / kvSku.usableTb));
    kvUsableTb = qty * kvSku.usableTb;
    kvThroughputGbps = qty * kvSku.readThroughputGbps;
    totalU += qty * kvSku.uHeight;
    totalAirKw += qty * kvSku.powerKwMax;
    totalWeightKg += qty * kvSku.weightKg;
    storageFabricPorts += qty * 4; // Dual-redundant 400G RDMA ports per context node

    items.push({
      id: `str-${kvSku.skuId}`,
      skuId: kvSku.skuId,
      name: kvSku.name,
      category: 'storage',
      qty,
      unitCost: kvSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: `G3.5 KV-Cache Offload tier (${kvSku.dwpd} DWPD enterprise endurance) delivering ${kvUsableTb} TB usable and ${kvThroughputGbps} Gbps RDMA read bandwidth.`,
    });
    reasons.push(`G3.5 KV-Cache (${qty}x node, ${kvUsableTb} TB)`);
  }

  if (params.includeParallelTier && parallelSku) {
    const qty = Math.max(
      1,
      Math.ceil(Math.max(params.targetParallelTb, 150) / parallelSku.usableTb)
    );
    parallelUsableTb = qty * parallelSku.usableTb;
    parallelThroughputGbps = qty * parallelSku.readThroughputGbps;
    totalU += qty * parallelSku.uHeight;
    totalAirKw += qty * parallelSku.powerKwMax;
    totalWeightKg += qty * parallelSku.weightKg;
    storageFabricPorts += qty * 2;

    items.push({
      id: `str-${parallelSku.skuId}`,
      skuId: parallelSku.skuId,
      name: parallelSku.name,
      category: 'storage',
      qty,
      unitCost: parallelSku.unitCost,
      sourcingTier: 'catalog_verified',
      rationale: `G4 Parallel / Object GDS-RDMA tier delivering ${parallelUsableTb} TB usable for datasets, model registries, and checkpoints.`,
    });
    reasons.push(`G4 Parallel/Object (${qty}x block, ${parallelUsableTb} TB)`);
  }

  const storageRacks = totalU > 0 ? Math.max(1, Math.ceil(totalU / 32)) : 0;
  const roundedAirKw = Number(totalAirKw.toFixed(2));
  const maxSingleRackWeightKg =
    storageRacks > 0 ? Math.round(totalWeightKg / storageRacks + 200) : 0;

  return {
    items,
    summary: {
      includeKvCacheTier: params.includeKvCacheTier,
      kvCacheUsableTb: kvUsableTb,
      kvCacheThroughputGbps: kvThroughputGbps,
      includeParallelTier: params.includeParallelTier,
      parallelUsableTb: parallelUsableTb,
      parallelThroughputGbps: parallelThroughputGbps,
      storageFabricPorts,
      storageRacks,
      storageAirKw: roundedAirKw,
      rationale:
        reasons.length > 0
          ? `Active tiers: ${reasons.join(' + ')} (${storageFabricPorts} RDMA fabric ports).`
          : 'Relying on Tier 0 local node NVMe only.',
    },
    envelopeContribution: {
      itLoadKw: roundedAirKw,
      dlcHeatKw: 0,
      airHeatKw: roundedAirKw,
      racks: storageRacks,
      maxSingleRackWeightKg,
      footprintSqm: Number((storageRacks * 1.2).toFixed(2)),
    },
  };
}

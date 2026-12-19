import React, { useMemo, useState } from 'react';
import {
  countTotalCatalogSkus,
  deleteSkuFromCatalog,
  exportCatalogToCsv,
  previewBatchCatalogImport,
  restoreDefaultCatalogSkus,
  type CatalogBatchPreview,
} from '../infra/catalogManager';
import { formatMoneyInCurrency } from '../infra/formatters';
import type {
  ComputeCatalogSku,
  ComputeCoolingClass,
  DisplayCurrencyCode,
  GpuFormFactorType,
  MasterCatalog,
} from '../types/anchorProject';

export interface MasterCatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  catalog: MasterCatalog;
  canUndoCatalog: boolean;
  onCommitCatalog: (nextCatalog: MasterCatalog, statusNote: string) => void;
  onUndoCatalog: () => void;
  onSyncCatalogToDrive: () => Promise<void>;
  canSyncToDrive: boolean;
  activeComputeSkuId?: string | null;
  activeContainerSkuId?: string | null;
  onSelectComputeSkuForDeal: (skuId: string, gpusPerRack?: number) => void;
  onSelectContainerSkuForDeal: (skuId: string) => void;
  showUnitCosts: boolean;
  currency: DisplayCurrencyCode;
  fxRate: number;
}

type StudioTab = 'browse' | 'builder' | 'batch';
type FamilyFilter =
  | 'all'
  | 'full_dlc'
  | 'semi_dlc'
  | 'air_gpu'
  | 'network'
  | 'cpu_nodes'
  | 'mdc_cooling';

export const MasterCatalogModal: React.FC<MasterCatalogModalProps> = ({
  isOpen,
  onClose,
  catalog,
  canUndoCatalog,
  onCommitCatalog,
  onUndoCatalog,
  onSyncCatalogToDrive,
  canSyncToDrive,
  activeComputeSkuId,
  activeContainerSkuId,
  onSelectComputeSkuForDeal,
  onSelectContainerSkuForDeal,
  showUnitCosts,
  currency,
  fxRate,
}) => {
  const [tab, setTab] = useState<StudioTab>('browse');
  const [filter, setFilter] = useState<FamilyFilter>('all');
  const [search, setSearch] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [protectedMode, setProtectedMode] = useState<boolean>(true);

  const [skuId, setSkuId] = useState<string>('CMP-CUSTOM-SKU-01');
  const [skuName, setSkuName] = useState<string>('Custom 8x RTX PRO 6000 Blackwell Inference Server');
  const [vendor, setVendor] = useState<string>('NVIDIA');
  const [category, setCategory] = useState<'gpu_rack' | 'gpu_server'>('gpu_server');
  const [coolingClass, setCoolingClass] = useState<ComputeCoolingClass>('air_inrow');
  const [gpuFormFactor, setGpuFormFactor] = useState<GpuFormFactorType>('pcie_gen5');
  const [gpuModel, setGpuModel] = useState<string>('RTX PRO 6000 Blackwell (96GB GDDR7)');
  const [gpusPerUnit, setGpusPerUnit] = useState<number>(8);
  const [vramGbPerGpu, setVramGbPerGpu] = useState<number>(96);
  const [nicsPerUnit, setNicsPerUnit] = useState<number>(4);
  const [powerKwMax, setPowerKwMax] = useState<number>(5.6);
  const [dlcSharePct, setDlcSharePct] = useState<number>(0);
  const [maxCoolantInletC, setMaxCoolantInletC] = useState<number>(40);
  const [maxPressureBar, setMaxPressureBar] = useState<number>(3.5);
  const [pressureDropBar, setPressureDropBar] = useState<number>(0.6);
  const [flowLpmPerKw, setFlowLpmPerKw] = useState<number>(1.35);

  const [chassisU, setChassisU] = useState<number>(4);
  const [hostCpuSpec, setHostCpuSpec] = useState<string>('2x 48-Core EPYC / Xeon Gen5');
  const [systemRamGb, setSystemRamGb] = useState<number>(1024);
  const [localNvmeTb, setLocalNvmeTb] = useState<number>(15.36);
  const [gpusPerRack, setGpusPerRack] = useState<number>(32);

  const [heightMm, setHeightMm] = useState<number>(176);
  const [widthMm, setWidthMm] = useState<number>(447);
  const [depthMm, setDepthMm] = useState<number>(840);
  const [weightKg, setWeightKg] = useState<number>(78);

  const [unitCostInr, setUnitCostInr] = useState<number>(11800000);
  const [leadTimeWeeks, setLeadTimeWeeks] = useState<number>(6);

  const [batchRawText, setBatchRawText] = useState<string>('');
  const [batchPreview, setBatchPreview] = useState<CatalogBatchPreview | null>(null);
  const [syncBusy, setSyncBusy] = useState<boolean>(false);

  const q = search.trim().toLowerCase();

  const rackPhysicsVerdict = useMemo(() => {
    if (category === 'gpu_rack') {
      const lpm = Math.round(powerKwMax * (dlcSharePct / 100) * flowLpmPerKw);
      return {
        verdict: `${powerKwMax} kW Rack-Scale (${dlcSharePct}% DLC @ ≤${maxCoolantInletC}°C inlet, ~${lpm} LPM, max ${maxPressureBar} bar) · ${
          heightMm >= 2350 || widthMm >= 850 || weightKg > 1800
            ? 'Requires 13.5m Heavy Wide-Body MDC Bay'
            : 'Fits 40ft High-Cube 1MW DLC Container'
        }`,
      };
    }
    const srvPerRack = Math.max(1, Math.floor(gpusPerRack / Math.max(1, gpusPerUnit)));
    const totalU = srvPerRack * chassisU;
    const rackKw = Number((srvPerRack * powerKwMax).toFixed(1));
    const airKw = Number((rackKw * ((100 - dlcSharePct) / 100)).toFixed(1));
    const totalMassKg = Math.round(srvPerRack * weightKg + 180);

    let coolingAdvice = 'Pure Room Air OK (≤ 12 kW/rack)';
    if (dlcSharePct > 0) {
      coolingAdvice = `Semi-DLC Coldplate (${dlcSharePct}% Liquid @ ≤${maxCoolantInletC}°C) + ${airKw} kW Residual Air`;
    } else if (airKw > 25) {
      coolingAdvice = 'Active RDHX Recommended (> 25 kW air/rack)';
    } else if (airKw > 12) {
      coolingAdvice = 'Close-Coupled In-Row or Passive RDHX Recommended (12–25 kW/rack)';
    }
    if (totalU > 42) {
      coolingAdvice += ` · ⚠ Exceeds 42U (${totalU}U required — reduce GPUs/rack or use 48U rack)`;
    }
    return {
      verdict: `${srvPerRack} servers/rack (${srvPerRack * gpusPerUnit} GPUs/rack, ${totalU}U, ${rackKw} kW/rack, ${totalMassKg} kg/rack) → ${coolingAdvice}`,
    };
  }, [
    category,
    powerKwMax,
    dlcSharePct,
    flowLpmPerKw,
    maxCoolantInletC,
    maxPressureBar,
    heightMm,
    widthMm,
    weightKg,
    gpusPerRack,
    gpusPerUnit,
    chassisU,
  ]);

  if (!isOpen) return null;

  function loadComputeSkuIntoBuilder(c: ComputeCatalogSku): void {
    setSkuId(c.skuId);
    setSkuName(c.name);
    setVendor(c.vendor || 'OEM');
    setCategory(c.category);
    setCoolingClass(
      c.coolingClass ||
        (c.coolingProfile.dlcSharePct >= 80
          ? 'full_dlc_rack'
          : c.coolingProfile.dlcSharePct > 0
            ? 'semi_dlc_coldplate'
            : 'air_rdhx')
    );
    setGpuFormFactor(c.gpuFormFactor || (c.category === 'gpu_rack' ? 'nvl72_rackscale' : 'hgx_8'));
    setGpuModel(c.gpuModel);
    setGpusPerUnit(c.gpusPerUnit);
    setVramGbPerGpu(Math.round(c.vramGbPerUnit / Math.max(1, c.gpusPerUnit)));
    setNicsPerUnit(c.nicsPerUnit);
    setPowerKwMax(c.powerKwMax);
    setDlcSharePct(c.coolingProfile.dlcSharePct);
    setMaxCoolantInletC(
      c.hydronics?.maxCoolantInletTempC ?? c.coolingProfile.coolantSupplyTempC ?? 36
    );
    setMaxPressureBar(c.hydronics?.maxPressureBar ?? 3.5);
    setPressureDropBar(c.hydronics?.pressureDropBar ?? 0.65);
    setFlowLpmPerKw(c.hydronics?.flowRateLpmPerKw ?? 1.35);
    setChassisU(c.serverPacking?.chassisU ?? c.physical.uHeight);
    setHostCpuSpec(c.serverPacking?.hostCpuSpec ?? '2x Enterprise Host CPUs');
    setSystemRamGb(c.serverPacking?.systemRamGb ?? 1024);
    setLocalNvmeTb(c.serverPacking?.localNvmeTb ?? 15.36);
    setGpusPerRack(c.serverPacking?.defaultGpusPerRack ?? c.gpusPerUnit);
    setHeightMm(
      c.physical.dimensionsMm?.heightMm ??
        (c.category === 'gpu_rack' ? 2250 : c.physical.uHeight * 44)
    );
    setWidthMm(c.physical.dimensionsMm?.widthMm ?? (c.category === 'gpu_rack' ? 600 : 448));
    setDepthMm(c.physical.dimensionsMm?.depthMm ?? (c.category === 'gpu_rack' ? 1200 : 860));
    setWeightKg(c.physical.weightKg);
    setUnitCostInr(c.unitCost);
    setLeadTimeWeeks(c.leadTimeWeeks);
    setTab('builder');
  }

  function handleSaveBuilderSku(): void {
    const cleanId = skuId.trim().toUpperCase();
    if (!cleanId || !skuName.trim()) {
      setNotice('SKU ID and Name are required.');
      return;
    }
    const effectiveDlc =
      coolingClass === 'full_dlc_rack' || coolingClass === 'semi_dlc_coldplate'
        ? Math.max(50, dlcSharePct)
        : 0;
    const srvPerRack =
      category === 'gpu_rack'
        ? 1
        : Math.max(1, Math.floor(gpusPerRack / Math.max(1, gpusPerUnit)));
    const newSku: ComputeCatalogSku = {
      skuId: cleanId,
      name: skuName.trim(),
      category,
      vendor: vendor.trim() || 'OEM',
      coolingClass,
      gpuFormFactor,
      gpuModel: gpuModel.trim() || skuName.trim(),
      gpusPerUnit: Math.max(1, gpusPerUnit),
      vramGbPerUnit: Math.max(1, gpusPerUnit * vramGbPerGpu),
      nicsPerUnit: Math.max(1, nicsPerUnit),
      powerKwMax: Math.max(0.5, powerKwMax),
      coolingProfile: {
        dlcSharePct: effectiveDlc,
        airSharePct: 100 - effectiveDlc,
        coolantSupplyTempC: effectiveDlc > 0 ? maxCoolantInletC : null,
        coolantReturnTempC: effectiveDlc > 0 ? maxCoolantInletC + 10 : null,
        maxInletTempC: 35,
      },
      ...(effectiveDlc > 0
        ? {
            hydronics: {
              maxCoolantInletTempC: maxCoolantInletC,
              designDeltaTC: 10,
              flowRateLpmPerKw: flowLpmPerKw,
              maxPressureBar,
              pressureDropBar,
            },
          }
        : {}),
      ...(category === 'gpu_server'
        ? {
            serverPacking: {
              chassisU,
              gpusPerServer: gpusPerUnit,
              hostCpuSpec,
              systemRamGb,
              localNvmeTb,
              defaultGpusPerRack: srvPerRack * gpusPerUnit,
              maxGpusPerRack: Math.max(srvPerRack * gpusPerUnit, gpusPerUnit * 8),
              recommendedAirCooling:
                coolingClass === 'air_rdhx'
                  ? 'rdhx'
                  : coolingClass === 'pure_air'
                    ? 'pure_air'
                    : 'in_row',
            },
          }
        : {}),
      physical: {
        racksOccupied: category === 'gpu_rack' ? 1.0 : Number((1 / srvPerRack).toFixed(3)),
        uHeight: chassisU,
        footprintSqm: category === 'gpu_rack' && widthMm >= 850 ? 1.48 : 1.2,
        weightKg: Math.max(10, weightKg),
        dimensionsMm: { heightMm, widthMm, depthMm },
      },
      unitCost: Math.max(100000, unitCostInr),
      leadTimeWeeks: Math.max(1, leadTimeWeeks),
      amcAnnualPct: 7.5,
    };

    const next: MasterCatalog = JSON.parse(JSON.stringify(catalog)) as MasterCatalog;
    const idx = next.compute.findIndex((x) => x.skuId.toUpperCase() === cleanId);
    if (idx >= 0) {
      next.compute[idx] = newSku;
    } else {
      next.compute.unshift(newSku);
    }
    next.meta.catalogVersion = '2026-Q4-v3-Edited';
    onCommitCatalog(next, `${idx >= 0 ? 'Updated' : 'Added'} SKU ${cleanId} in Master Catalog.`);
    setNotice(`${idx >= 0 ? 'Updated' : 'Added'} ${cleanId} (${newSku.name}).`);
    setTab('browse');
  }

  function handleDownloadFile(content: string, fileName: string, mime: string): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const formatPriceBadge = (costInr: number) =>
    showUnitCosts ? formatMoneyInCurrency(costInr, currency, fxRate) : '🔒 Cost Locked';

  const matchesQuery = (text: string) => !q || text.toLowerCase().indexOf(q) >= 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card-lg" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 className="editorial-title" style={{ fontSize: 24 }}>
              Master Catalog Studio ({countTotalCatalogSkus(catalog)} SKUs)
            </h2>
            <div className="mono-tag" style={{ opacity: 0.8, marginTop: 2 }}>
              {catalog.meta.catalogVersion} &middot; DLC 265kW / NVL72 / Helios &middot; CoolIT Semi-DLC &middot; RTX PRO 6000 / Air &middot; Switches / CPU / MDC
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={'shell-btn ' + (protectedMode ? 'primary' : 'accent')}
              title="Protect built-in reference SKUs from accidental deletion"
              onClick={() => {
                setProtectedMode((p) => !p);
                setNotice(
                  protectedMode
                    ? 'Catalog unlocked for SKU deletion/editing (confirmations still active).'
                    : 'Protected Mode ON — built-in reference SKUs locked against accidental deletion.'
                );
              }}
            >
              {protectedMode ? '🔒 Protected Mode' : '🔓 Unlocked'}
            </button>
            <button
              type="button"
              className="shell-btn"
              title="Restore all built-in flagship 265 kW, NVL72, Blade, and SMP reference SKUs"
              onClick={() => {
                const restored = restoreDefaultCatalogSkus(catalog);
                onCommitCatalog(restored, 'Restored built-in reference SKUs (v3.2 Flagship).');
                setNotice('Restored all built-in reference SKUs (custom SKUs preserved).');
              }}
            >
              ↺ Restore Default SKUs
            </button>
            {canUndoCatalog && (
              <button type="button" className="shell-btn" onClick={onUndoCatalog}>
                ↶ Rollback Catalog
              </button>
            )}
            {canSyncToDrive && (
              <button
                type="button"
                className="shell-btn accent"
                disabled={syncBusy}
                onClick={() => {
                  setSyncBusy(true);
                  void onSyncCatalogToDrive()
                    .then(() => setNotice('Synced Master Catalog v3 to Google Drive (01_Master_Catalog).'))
                    .catch((err: unknown) =>
                      setNotice(err instanceof Error ? err.message : 'Drive sync failed.')
                    )
                    .finally(() => setSyncBusy(false));
                }}
              >
                {syncBusy ? 'Syncing...' : '☁ Sync to Drive'}
              </button>
            )}
            <button type="button" className="shell-btn primary" onClick={onClose}>
              Close ✕
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={'shell-btn ' + (tab === 'browse' ? 'primary' : '')}
            onClick={() => setTab('browse')}
          >
            1. Browse &amp; Select SKUs
          </button>
          <button
            type="button"
            className={'shell-btn ' + (tab === 'builder' ? 'primary' : '')}
            onClick={() => setTab('builder')}
          >
            2. Add / Edit GPU, Rack &amp; Server SKU
          </button>
          <button
            type="button"
            className={'shell-btn ' + (tab === 'batch' ? 'primary' : '')}
            onClick={() => setTab('batch')}
          >
            3. Batch CSV / Excel / JSON Import &amp; Export
          </button>
        </div>

        {notice && (
          <div className="card-calm mono-tag" style={{ marginBottom: 0 }}>
            {notice}
          </div>
        )}

        {tab === 'browse' && (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {(
                [
                  { id: 'all', label: 'All Families' },
                  { id: 'full_dlc', label: 'Full DLC & Rack-Scale (265kW / NVL72 / Helios)' },
                  { id: 'semi_dlc', label: 'Semi-DLC (CoolIT)' },
                  { id: 'air_gpu', label: 'Air GPU (RTX 6000 / RDHX / In-Row / Pure Air)' },
                  { id: 'network', label: 'Switches & Cables (Air + MGX DLC)' },
                  { id: 'cpu_nodes', label: 'CPU Master & Service' },
                  { id: 'mdc_cooling', label: 'MDC Pods & Cooling MEP' },
                ] as Array<{ id: FamilyFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={'shell-btn ' + (filter === f.id ? 'accent' : '')}
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <input
              className="shell-input"
              placeholder="Filter SKUs by ID, GPU (Helios, 265kW, NVL72, RTX PRO 6000, CoolIT, MGX, CDU)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <div style={{ maxHeight: 450, overflowY: 'auto', display: 'grid', gap: 8 }}>
              {(filter === 'all' ||
                filter === 'full_dlc' ||
                filter === 'semi_dlc' ||
                filter === 'air_gpu') &&
                catalog.compute
                  .filter((c) => {
                    if (!matchesQuery(`${c.skuId} ${c.name} ${c.gpuModel} ${c.vendor || ''}`)) return false;
                    const cls =
                      c.coolingClass ||
                      (c.coolingProfile.dlcSharePct >= 80
                        ? 'full_dlc_rack'
                        : c.coolingProfile.dlcSharePct > 0
                          ? 'semi_dlc_coldplate'
                          : 'air_rdhx');
                    if (filter === 'full_dlc') return cls === 'full_dlc_rack';
                    if (filter === 'semi_dlc') return cls === 'semi_dlc_coldplate';
                    if (filter === 'air_gpu') return c.coolingProfile.dlcSharePct === 0;
                    return true;
                  })
                  .map((c) => {
                    const isPinned = activeComputeSkuId === c.skuId;
                    const d = c.physical.dimensionsMm;
                    return (
                      <div
                        key={c.skuId}
                        className="card-calm"
                        style={{
                          marginBottom: 0,
                          borderColor: isPinned ? 'var(--anvaya-accent)' : undefined,
                          display: 'grid',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                          <div>
                            <strong>{c.name}</strong>
                            <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                              {c.skuId} &middot; {c.vendor || 'OEM'} &middot; {c.gpusPerUnit} GPUs ({Math.round((c.vramGbPerUnit / 1024) * 10) / 10} TB) &middot; {c.powerKwMax} kW
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span className="mono-tag" style={{ fontWeight: 700 }}>
                              {formatPriceBadge(c.unitCost)}
                            </span>
                            <button
                              type="button"
                              className={'shell-btn ' + (isPinned ? 'accent' : 'primary')}
                              style={{ padding: '4px 9px', fontSize: 11.5 }}
                              onClick={() => {
                                onSelectComputeSkuForDeal(
                                  c.skuId,
                                  c.serverPacking?.defaultGpusPerRack
                                );
                                setNotice(`Selected ${c.skuId} for active deal.`);
                              }}
                            >
                              {isPinned ? '✓ Active in Deal' : 'Use in Deal'}
                            </button>
                            <button
                              type="button"
                              className="shell-btn"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              onClick={() => loadComputeSkuIntoBuilder(c)}
                            >
                              Edit
                            </button>
                            {catalog.compute.length > 2 && (
                              <button
                                type="button"
                                className="shell-btn"
                                disabled={protectedMode && Boolean(c.isBuiltInReference)}
                                title={
                                  protectedMode && c.isBuiltInReference
                                    ? 'Built-in reference SKU locked (disable Protected Mode to delete)'
                                    : `Delete ${c.skuId}`
                                }
                                style={{ padding: '4px 8px', fontSize: 11, color: 'var(--anvaya-accent)' }}
                                onClick={() => {
                                  if (
                                    typeof window !== 'undefined' &&
                                    !window.confirm(`Delete SKU "${c.skuId}" (${c.name}) from Master Catalog?`)
                                  ) {
                                    return;
                                  }
                                  const res = deleteSkuFromCatalog(catalog, c.skuId);
                                  if (res.removed) {
                                    onCommitCatalog(res.nextCatalog, `Deleted ${c.skuId}`);
                                    setNotice(`Removed ${c.skuId} from Master Catalog.`);
                                  }
                                }}
                              >
                                {protectedMode && c.isBuiltInReference ? '🔒' : '✕'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mono-tag" style={{ fontSize: 10.5, opacity: 0.88 }}>
                          Physical: {d ? `${d.heightMm}×${d.widthMm}×${d.depthMm} mm` : `${c.physical.uHeight}U`} &middot; Weight: <strong>{c.physical.weightKg} kg</strong> &middot;{' '}
                          {c.hydronics
                            ? `DLC ${c.coolingProfile.dlcSharePct}% / Air ${c.coolingProfile.airSharePct}% · Max Inlet ${c.hydronics.maxCoolantInletTempC}°C · Max ${c.hydronics.maxPressureBar} bar (ΔP ${c.hydronics.pressureDropBar} bar, ${c.hydronics.flowRateLpmPerKw} LPM/kW)`
                            : `Air 100% (${c.serverPacking?.recommendedAirCooling?.toUpperCase() || 'AIR'}) · Default ${c.serverPacking?.defaultGpusPerRack ?? c.gpusPerUnit} GPUs/rack (${c.serverPacking?.chassisU ?? c.physical.uHeight}U server)`}
                        </div>
                      </div>
                    );
                  })}

              {(filter === 'all' || filter === 'full_dlc') &&
                (catalog.blades || [])
                  .filter((b) => matchesQuery(`${b.bladeSkuId} ${b.name} ${b.gpuBoardUnit} ${b.vendor}`))
                  .map((b) => (
                    <div
                      key={b.bladeSkuId}
                      className="card-calm"
                      style={{ marginBottom: 0, borderLeft: '4px solid var(--anvaya-accent)' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div>
                          <strong>[Tier-2 Blade] {b.name}</strong>
                          <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                            {b.bladeSkuId} &middot; {b.gpusPerBlade} GPUs/blade ({b.vramGbPerBlade} GB) &middot; {b.powerKwPerBlade} kW/blade &middot; Max {b.maxBladesPerRack} blades/rack ({b.maxBladesPerRack * b.gpusPerBlade} GPUs/rack) &middot; Fits: {b.compatibleRackSkuIds.join(', ')}
                          </div>
                        </div>
                        <span className="mono-tag" style={{ fontWeight: 700 }}>
                          {formatPriceBadge(b.unitCost)}
                        </span>
                      </div>
                    </div>
                  ))}

              {(filter === 'all' || filter === 'network') && (
                <>
                  {catalog.network.switches
                    .filter((s) => matchesQuery(`${s.skuId} ${s.name} ${s.protocol} ${s.coolingDomain || ''}`))
                    .map((s) => (
                      <div key={s.skuId} className="card-calm" style={{ marginBottom: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div>
                            <strong>{s.name}</strong>
                            <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                              {s.skuId} &middot; {s.portCount}×{s.portSpeedGbps}G ({s.protocol.toUpperCase()}) &middot;{' '}
                              {s.coolingDomain === 'mgx_dlc_busbar'
                                ? `MGX Busbar Liquid-Cooled (${s.dlcSharePct ?? 85}% DLC)`
                                : '19-inch Air-Cooled'}{' '}
                              &middot; {s.uHeight}U &middot; {s.powerKwMax} kW &middot; {s.weightKg} kg
                            </div>
                          </div>
                          <span className="mono-tag" style={{ fontWeight: 700 }}>
                            {formatPriceBadge(s.unitCost)}
                          </span>
                        </div>
                      </div>
                    ))}

                  {catalog.network.optics
                    .filter((o) => matchesQuery(`${o.skuId} ${o.name} ${o.mediaType || ''}`))
                    .map((o) => (
                      <div key={o.skuId} className="card-calm" style={{ marginBottom: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div>
                            <strong>{o.name}</strong>
                            <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                              {o.skuId} &middot; {o.speedGbps}G &middot; {o.powerWatts}W &middot; Reach: {o.reachMeters ?? 100}m
                            </div>
                          </div>
                          <span className="mono-tag" style={{ fontWeight: 700 }}>
                            {formatPriceBadge(o.unitCost)}
                          </span>
                        </div>
                      </div>
                    ))}
                </>
              )}

              {(filter === 'all' || filter === 'cpu_nodes') &&
                (catalog.cpuNodes || [])
                  .filter((n) => matchesQuery(`${n.skuId} ${n.name} ${n.role} ${n.cpuSpec}`))
                  .map((n) => (
                    <div key={n.skuId} className="card-calm" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div>
                          <strong>{n.name}</strong>
                          <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                            {n.skuId} &middot; Role: {n.role} &middot; {n.cpuSpec} &middot; {n.ramGb}GB RAM &middot; {n.nvmeTb}TB NVMe &middot; {n.uHeight}U &middot; {n.powerKwMax} kW &middot; {n.weightKg} kg
                          </div>
                        </div>
                        <span className="mono-tag" style={{ fontWeight: 700 }}>
                          {formatPriceBadge(n.unitCost)}
                        </span>
                      </div>
                    </div>
                  ))}

              {(filter === 'all' || filter === 'mdc_cooling') && (
                <>
                  {catalog.facility.containers
                    .filter((m) => matchesQuery(`${m.skuId} ${m.name} ${m.shellFormat || ''}`))
                    .map((m) => {
                      const isPinned = activeContainerSkuId === m.skuId;
                      return (
                        <div key={m.skuId} className="card-calm" style={{ marginBottom: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <div>
                              <strong>{m.name}</strong>
                              <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                                {m.skuId} &middot; Max {m.maxItLoadKw} kW IT ({m.maxDlcKw} kW DLC / {m.maxAirKw} kW Air) &middot; {m.maxRacks} Racks @ {m.maxFloorLoadKgPerRack} kg/rack &middot; Design PUE {m.pueDesign}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <span className="mono-tag" style={{ fontWeight: 700 }}>
                                {formatPriceBadge(m.unitCost)}
                              </span>
                              <button
                                type="button"
                                className={'shell-btn ' + (isPinned ? 'accent' : '')}
                                style={{ padding: '4px 9px', fontSize: 11.5 }}
                                onClick={() => {
                                  onSelectContainerSkuForDeal(m.skuId);
                                  setNotice(`Pinned MDC container ${m.skuId} for active deal.`);
                                }}
                              >
                                {isPinned ? '✓ Pinned Pod' : 'Use Pod'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                  {catalog.facility.coolingAndPower
                    .filter((c) => matchesQuery(`${c.skuId} ${c.name} ${c.type}`))
                    .map((c) => (
                      <div key={c.skuId} className="card-calm" style={{ marginBottom: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div>
                            <strong>{c.name}</strong>
                            <div className="mono-tag" style={{ fontSize: 10.5, marginTop: 2 }}>
                              {c.skuId} &middot; {c.capacityKw} kW{' '}
                              {c.maxPressureBar ? `· Max ${c.maxPressureBar} bar` : ''}{' '}
                              {c.flowCapacityLpm ? `· ${c.flowCapacityLpm} LPM` : ''}
                            </div>
                          </div>
                          <span className="mono-tag" style={{ fontWeight: 700 }}>
                            {formatPriceBadge(c.unitCost)}
                          </span>
                        </div>
                      </div>
                    ))}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'builder' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="card-calm" style={{ marginBottom: 0, borderColor: 'var(--anvaya-accent)' }}>
              <strong>Live Rack &amp; MDC Physics Check</strong>
              <div className="mono-tag" style={{ marginTop: 4, lineHeight: 1.5 }}>
                {rackPhysicsVerdict.verdict}
              </div>
            </div>

            <div className="form-grid-2">
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>SKU ID</strong>
                <input className="shell-input" value={skuId} onChange={(e) => setSkuId(e.target.value)} />
              </label>
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Product / Rack / Server Name</strong>
                <input className="shell-input" value={skuName} onChange={(e) => setSkuName(e.target.value)} />
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Unit Type</strong>
                <select
                  className="shell-input"
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value as 'gpu_rack' | 'gpu_server';
                    setCategory(nextCat);
                    if (nextCat === 'gpu_rack') {
                      setGpusPerUnit(72);
                      setChassisU(48);
                      setCoolingClass('full_dlc_rack');
                      setDlcSharePct(86);
                      setHeightMm(2300);
                      setWidthMm(600);
                      setDepthMm(1200);
                      setWeightKg(1550);
                    } else {
                      setGpusPerUnit(8);
                      setChassisU(4);
                      setHeightMm(176);
                      setWidthMm(448);
                      setDepthMm(850);
                      setWeightKg(85);
                    }
                  }}
                >
                  <option value="gpu_server">Modular GPU Server (Packs Multiple Servers per Rack)</option>
                  <option value="gpu_rack">Integrated Rack-Scale System (NVL72 / Helios / 265kW DLC)</option>
                </select>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Cooling Class</strong>
                <select
                  className="shell-input"
                  value={coolingClass}
                  onChange={(e) => {
                    const cls = e.target.value as ComputeCoolingClass;
                    setCoolingClass(cls);
                    if (cls === 'full_dlc_rack') setDlcSharePct(88);
                    else if (cls === 'semi_dlc_coldplate') setDlcSharePct(75);
                    else setDlcSharePct(0);
                  }}
                >
                  <option value="full_dlc_rack">Full DLC Rack (85–92% Liquid)</option>
                  <option value="semi_dlc_coldplate">Semi-DLC (CoolIT Coldplate 70–80% Liquid + Air)</option>
                  <option value="air_rdhx">Air — Rear-Door Heat Exchanger (RDHX)</option>
                  <option value="air_inrow">Air — Close-Coupled In-Row Cooling</option>
                  <option value="pure_air">Pure Room Air (≤ 12 kW/rack)</option>
                </select>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Vendor &amp; GPU Form Factor</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="shell-input"
                    style={{ width: '42%' }}
                    value={vendor}
                    placeholder="NVIDIA / AMD"
                    onChange={(e) => setVendor(e.target.value)}
                  />
                  <select
                    className="shell-input"
                    value={gpuFormFactor}
                    onChange={(e) => setGpuFormFactor(e.target.value as GpuFormFactorType)}
                  >
                    <option value="pcie_gen5">PCIe Gen5 (RTX PRO 6000 / L40S)</option>
                    <option value="hgx_8">8-GPU HGX Baseboard</option>
                    <option value="oam_8">8-GPU AMD OAM Baseboard</option>
                    <option value="nvl4">NVL4 Coherent Board</option>
                    <option value="nvl8">NVL8 Modular Domain</option>
                    <option value="nvl72_rackscale">NVL72 MGX Rack-Scale</option>
                    <option value="helios_orw_72">AMD Helios Open Rack Wide (72-GPU)</option>
                  </select>
                </div>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>GPUs per Unit &amp; Memory (GB per GPU)</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    min={1}
                    className="shell-input"
                    value={gpusPerUnit}
                    onChange={(e) => setGpusPerUnit(Math.max(1, Number(e.target.value) || 8))}
                  />
                  <input
                    type="number"
                    min={16}
                    className="shell-input"
                    value={vramGbPerGpu}
                    onChange={(e) => setVramGbPerGpu(Math.max(16, Number(e.target.value) || 96))}
                  />
                </div>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Max Electrical Power (kW per Unit) &amp; Scale-Out NICs</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    step={0.2}
                    min={0.5}
                    className="shell-input"
                    value={powerKwMax}
                    onChange={(e) => setPowerKwMax(Math.max(0.5, Number(e.target.value) || 5.6))}
                  />
                  <input
                    type="number"
                    min={1}
                    className="shell-input"
                    value={nicsPerUnit}
                    onChange={(e) => setNicsPerUnit(Math.max(1, Number(e.target.value) || 4))}
                  />
                </div>
              </label>

              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Dimensions H × W × D (mm) &amp; Weight (kg) [For MDC]</strong>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    type="number"
                    className="shell-input"
                    value={heightMm}
                    title="Height mm"
                    onChange={(e) => setHeightMm(Number(e.target.value) || 176)}
                  />
                  <input
                    type="number"
                    className="shell-input"
                    value={widthMm}
                    title="Width mm"
                    onChange={(e) => setWidthMm(Number(e.target.value) || 448)}
                  />
                  <input
                    type="number"
                    className="shell-input"
                    value={depthMm}
                    title="Depth mm"
                    onChange={(e) => setDepthMm(Number(e.target.value) || 850)}
                  />
                  <input
                    type="number"
                    className="shell-input"
                    value={weightKg}
                    title="Weight kg"
                    onChange={(e) => setWeightKg(Number(e.target.value) || 80)}
                  />
                </div>
              </label>
            </div>

            {category === 'gpu_server' && (
              <div className="card-calm" style={{ marginBottom: 0 }}>
                <strong>Server Chassis Details &amp; Target GPUs per Rack</strong>
                <div className="form-grid-2" style={{ marginTop: 8 }}>
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <span>Server Chassis Height (U) &amp; Target GPUs per Rack</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        className="shell-input"
                        value={chassisU}
                        onChange={(e) => setChassisU(Math.max(1, Number(e.target.value) || 4))}
                      />
                      <input
                        type="number"
                        step={gpusPerUnit}
                        min={gpusPerUnit}
                        className="shell-input"
                        value={gpusPerRack}
                        onChange={(e) =>
                          setGpusPerRack(Math.max(gpusPerUnit, Number(e.target.value) || gpusPerUnit))
                        }
                      />
                    </div>
                  </label>
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <span>Host CPUs &amp; System RAM (GB)</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="shell-input"
                        value={hostCpuSpec}
                        onChange={(e) => setHostCpuSpec(e.target.value)}
                      />
                      <input
                        type="number"
                        className="shell-input"
                        style={{ width: 110 }}
                        value={systemRamGb}
                        onChange={(e) => setSystemRamGb(Number(e.target.value) || 512)}
                      />
                    </div>
                  </label>
                </div>
              </div>
            )}

            {(coolingClass === 'full_dlc_rack' || coolingClass === 'semi_dlc_coldplate') && (
              <div className="card-calm" style={{ marginBottom: 0 }}>
                <strong>DLC / Coldplate Hydronic Specifications (Inlet Temp &amp; Water Pressure)</strong>
                <div className="form-grid-2" style={{ marginTop: 8 }}>
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <span>Liquid Heat Capture (%) &amp; Max Coolant Inlet Temp (°C)</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="number"
                        min={40}
                        max={96}
                        className="shell-input"
                        value={dlcSharePct}
                        onChange={(e) => setDlcSharePct(Number(e.target.value) || 85)}
                      />
                      <input
                        type="number"
                        min={20}
                        max={50}
                        className="shell-input"
                        value={maxCoolantInletC}
                        onChange={(e) => setMaxCoolantInletC(Number(e.target.value) || 40)}
                      />
                    </div>
                  </label>
                  <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                    <span>Max Operating Water Pressure (bar) &amp; Rack ΔP (bar)</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="number"
                        step={0.1}
                        className="shell-input"
                        value={maxPressureBar}
                        onChange={(e) => setMaxPressureBar(Number(e.target.value) || 3.5)}
                      />
                      <input
                        type="number"
                        step={0.05}
                        className="shell-input"
                        value={pressureDropBar}
                        onChange={(e) => setPressureDropBar(Number(e.target.value) || 0.65)}
                      />
                    </div>
                  </label>
                </div>
              </div>
            )}

            <div className="form-grid-2">
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Unit Base Cost (INR) {showUnitCosts ? '' : '(Deal-Desk Masked in Browse)'}</strong>
                <input
                  type="number"
                  step={100000}
                  className="shell-input"
                  value={unitCostInr}
                  onChange={(e) => setUnitCostInr(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                <strong>Factory Lead Time (Weeks)</strong>
                <input
                  type="number"
                  min={1}
                  className="shell-input"
                  value={leadTimeWeeks}
                  onChange={(e) => setLeadTimeWeeks(Math.max(1, Number(e.target.value) || 8))}
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="shell-btn accent" onClick={handleSaveBuilderSku}>
                Save SKU to Master Catalog
              </button>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() => {
                  handleSaveBuilderSku();
                  onSelectComputeSkuForDeal(skuId.trim().toUpperCase(), gpusPerRack);
                }}
              >
                Save &amp; Use Immediately in Active Deal
              </button>
            </div>
          </div>
        )}

        {tab === 'batch' && (
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="card-calm" style={{ marginBottom: 0, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() =>
                  handleDownloadFile(
                    exportCatalogToCsv(catalog, showUnitCosts),
                    'anchor-master-catalog-v3.csv',
                    'text/csv'
                  )
                }
              >
                ⬇ Export Catalog (.csv / Excel)
              </button>
              <button
                type="button"
                className="shell-btn"
                onClick={() =>
                  handleDownloadFile(
                    JSON.stringify(catalog, null, 2),
                    'atlas-catalog-v3.json',
                    'application/json'
                  )
                }
              >
                ⬇ Export Full JSON (.json)
              </button>
              <label className="shell-btn accent" style={{ cursor: 'pointer' }}>
                ⬆ Upload .CSV / .TSV / .JSON File
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const txt = String(reader.result || '');
                      setBatchRawText(txt);
                      try {
                        setBatchPreview(previewBatchCatalogImport(catalog, txt));
                        setNotice(`Loaded "${file.name}" — review dry-run preview below.`);
                      } catch (err: unknown) {
                        setNotice(err instanceof Error ? err.message : 'Batch parse error.');
                      }
                    };
                    reader.readAsText(file);
                  }}
                />
              </label>
            </div>

            <textarea
              rows={7}
              className="shell-input"
              style={{ fontFamily: 'var(--anvaya-font-mono)', fontSize: 11.5 }}
              placeholder="Or paste CSV / Excel / Google Sheets rows (starting with the header row from Export Catalog .csv) or JSON here..."
              value={batchRawText}
              onChange={(e) => {
                setBatchRawText(e.target.value);
                setBatchPreview(null);
              }}
            />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="shell-btn primary"
                onClick={() => {
                  try {
                    const prev = previewBatchCatalogImport(catalog, batchRawText);
                    setBatchPreview(prev);
                    setNotice(
                      `Dry-run ready: +${prev.addedCount} new SKU(s), ~${prev.updatedCount} updated SKU(s).`
                    );
                  } catch (err: unknown) {
                    setNotice(err instanceof Error ? err.message : 'Invalid batch format.');
                  }
                }}
              >
                1. Validate &amp; Preview Diff
              </button>

              {batchPreview && (
                <button
                  type="button"
                  className="shell-btn accent"
                  onClick={() => {
                    onCommitCatalog(
                      batchPreview.mergedCatalog,
                      `Batch imported +${batchPreview.addedCount} new / ~${batchPreview.updatedCount} updated SKUs.`
                    );
                    setBatchPreview(null);
                    setBatchRawText('');
                    setTab('browse');
                  }}
                >
                  2. Commit Batch Merge (+{batchPreview.addedCount} / ~{batchPreview.updatedCount})
                </button>
              )}
            </div>

            {batchPreview && (
              <div className="card-calm" style={{ marginBottom: 0, display: 'grid', gap: 6 }}>
                <strong>
                  Batch Dry-Run Summary: +{batchPreview.addedCount} Added &middot; ~
                  {batchPreview.updatedCount} Updated
                </strong>
                {batchPreview.warnings.map((w, idx) => (
                  <div key={idx} className="mono-tag" style={{ color: 'var(--anvaya-accent)' }}>
                    ⚠ {w}
                  </div>
                ))}
                {batchPreview.changeLines.slice(0, 12).map((line, idx) => (
                  <div key={idx} className="mono-tag">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

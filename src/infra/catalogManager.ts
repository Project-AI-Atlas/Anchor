import { STARTER_MASTER_CATALOG } from '../data/starterCatalog';
import type {
  ComputeCatalogSku,
  ComputeCoolingClass,
  CoolingAndPowerSku,
  CpuNodeCatalogSku,
  GpuFormFactorType,
  MasterCatalog,
  MdcContainerSku,
  NetworkOpticSku,
  NetworkSwitchSku,
  StorageCatalogSku,
} from '../types/anchorProject';

export interface CatalogBatchPreview {
  addedCount: number;
  updatedCount: number;
  warnings: string[];
  mergedCatalog: MasterCatalog;
  changeLines: string[];
}

export function cloneCatalog(cat: MasterCatalog): MasterCatalog {
  return JSON.parse(JSON.stringify(cat)) as MasterCatalog;
}

export function upgradeAndMergeCatalog(incoming: Partial<MasterCatalog>): MasterCatalog {
  const base = cloneCatalog(STARTER_MASTER_CATALOG);

  const mergeBySku = <T extends { skuId: string }>(starterList: T[], customList?: T[]): T[] => {
    if (!Array.isArray(customList) || customList.length === 0) return starterList;
    const map = new Map<string, T>();
    for (let i = 0; i < starterList.length; i++) {
      map.set(starterList[i].skuId.toUpperCase(), starterList[i]);
    }
    for (let i = 0; i < customList.length; i++) {
      const item = customList[i];
      if (!item?.skuId) continue;
      const key = item.skuId.toUpperCase();
      const existing = map.get(key);
      map.set(key, existing ? { ...existing, ...item } : item);
    }
    return Array.from(map.values());
  };

  const mergeByBladeSku = <T extends { bladeSkuId: string }>(starterList: T[], customList?: T[]): T[] => {
    if (!Array.isArray(customList) || customList.length === 0) return starterList;
    const map = new Map<string, T>();
    for (let i = 0; i < starterList.length; i++) {
      map.set(starterList[i].bladeSkuId.toUpperCase(), starterList[i]);
    }
    for (let i = 0; i < customList.length; i++) {
      const item = customList[i];
      if (!item?.bladeSkuId) continue;
      const key = item.bladeSkuId.toUpperCase();
      const existing = map.get(key);
      map.set(key, existing ? { ...existing, ...item } : item);
    }
    return Array.from(map.values());
  };

  return {
    ...base,
    schemaVersion: '3.2.0',
    meta: {
      ...base.meta,
      ...(incoming.meta || {}),
      fxRates: {
        ...base.meta.fxRates,
        ...(incoming.meta?.fxRates || {}),
      },
    },
    compute: mergeBySku(base.compute, incoming.compute),
    blades: mergeByBladeSku(base.blades || [], incoming.blades),
    cpuNodes: mergeBySku(base.cpuNodes || [], incoming.cpuNodes),
    network: {
      switches: mergeBySku(base.network.switches, incoming.network?.switches),
      optics: mergeBySku(base.network.optics, incoming.network?.optics),
    },
    storage: mergeBySku(base.storage, incoming.storage),
    facility: {
      containers: mergeBySku(base.facility.containers, incoming.facility?.containers),
      coolingAndPower: mergeBySku(
        base.facility.coolingAndPower,
        incoming.facility?.coolingAndPower
      ),
      siteBaselines: (() => {
        const remoteSites = incoming.facility?.siteBaselines || [];
        const byCity = new Map(base.facility.siteBaselines.map((s) => [s.city.toLowerCase(), s]));
        remoteSites.forEach((s) => {
          if (s?.city) byCity.set(s.city.toLowerCase(), s);
        });
        return Array.from(byCity.values());
      })(),
    },
    platform: mergeBySku(base.platform, incoming.platform),
    optimization: mergeBySku(base.optimization, incoming.optimization),
    services: mergeBySku(base.services, incoming.services),
    archetypes: incoming.archetypes ? { ...base.archetypes, ...incoming.archetypes } : base.archetypes,
    commercialDefaults: incoming.commercialDefaults
      ? { ...base.commercialDefaults, ...incoming.commercialDefaults }
      : base.commercialDefaults,
  };
}

export function countTotalCatalogSkus(catalog: MasterCatalog): number {
  return (
    catalog.compute.length +
    (catalog.blades?.length || 0) +
    (catalog.cpuNodes?.length || 0) +
    catalog.network.switches.length +
    catalog.network.optics.length +
    catalog.storage.length +
    catalog.facility.containers.length +
    catalog.facility.coolingAndPower.length
  );
}

export function summarizeMasterCatalogForAgent(
  catalog: MasterCatalog,
  includeUnitCosts: boolean
): string {
  const cmpLines = catalog.compute.map((c) => {
    const dim = c.physical.dimensionsMm
      ? `${c.physical.dimensionsMm.heightMm}x${c.physical.dimensionsMm.widthMm}x${c.physical.dimensionsMm.depthMm}mm`
      : `${c.physical.uHeight}U`;
    const hyd = c.hydronics
      ? `DLC ${c.coolingProfile.dlcSharePct}% maxInlet=${c.hydronics.maxCoolantInletTempC}C maxP=${c.hydronics.maxPressureBar}bar`
      : `Air ${c.coolingProfile.airSharePct}% (${c.coolingClass || 'air'})`;
    const pack = c.serverPacking ? `default ${c.serverPacking.defaultGpusPerRack} GPUs/rack` : 'rack-scale';
    const cost = includeUnitCosts ? ` cost=INR ${(c.unitCost / 1e7).toFixed(2)}Cr` : '';
    return `${c.skuId}: ${c.name} [${c.gpusPerUnit}G, ${Math.round((c.vramGbPerUnit / 1024) * 10) / 10}TB, ${c.powerKwMax}kW, ${c.physical.weightKg}kg, ${dim}, ${hyd}, ${pack}${cost}]`;
  });

  const swLines = catalog.network.switches.map(
    (s) => `${s.skuId}: ${s.name} (${s.portCount}x${s.portSpeedGbps}G, ${s.coolingDomain || 'air'}, ${s.powerKwMax}kW)`
  );

  const mdcLines = catalog.facility.containers.map(
    (m) => `${m.skuId}: ${m.name} (max ${m.maxItLoadKw}kW IT, ${m.maxDlcKw}kW DLC, ${m.maxRacks} racks, ${m.maxFloorLoadKgPerRack}kg/rack, PUE ${m.pueDesign})`
  );

  return [
    `MASTER CATALOG (${catalog.meta.catalogVersion} · ${countTotalCatalogSkus(catalog)} SKUs):`,
    `Compute SKUs: ${cmpLines.join(' | ')}`,
    `Switch SKUs: ${swLines.join(' | ')}`,
    `MDC Containers: ${mdcLines.join(' | ')}`,
  ].join(' ');
}

export function deleteSkuFromCatalog(
  catalog: MasterCatalog,
  skuId: string
): { nextCatalog: MasterCatalog; removed: boolean } {
  const next = cloneCatalog(catalog);
  const target = skuId.trim().toUpperCase();
  const before = countTotalCatalogSkus(next);

  next.compute = next.compute.filter((x) => x.skuId.toUpperCase() !== target);
  next.cpuNodes = (next.cpuNodes || []).filter((x) => x.skuId.toUpperCase() !== target);
  next.network.switches = next.network.switches.filter((x) => x.skuId.toUpperCase() !== target);
  next.network.optics = next.network.optics.filter((x) => x.skuId.toUpperCase() !== target);
  next.storage = next.storage.filter((x) => x.skuId.toUpperCase() !== target);
  next.facility.containers = next.facility.containers.filter((x) => x.skuId.toUpperCase() !== target);
  next.facility.coolingAndPower = next.facility.coolingAndPower.filter(
    (x) => x.skuId.toUpperCase() !== target
  );

  const after = countTotalCatalogSkus(next);
  return { nextCatalog: next, removed: after < before };
}

export function updateAnySkuUnitPriceInCatalog(
  catalog: MasterCatalog,
  skuId: string,
  newUnitCostInr: number
): { nextCatalog: MasterCatalog; updatedName: string | null } {
  const next = cloneCatalog(catalog);
  const target = skuId.trim().toUpperCase();
  const cost = Math.max(0, Math.round(newUnitCostInr));

  const tryUpdate = <T extends { skuId: string; name: string; unitCost: number }>(arr: T[]): string | null => {
    const found = arr.find((x) => x.skuId.toUpperCase() === target);
    if (found) {
      found.unitCost = cost;
      return found.name;
    }
    return null;
  };

  const hit =
    tryUpdate(next.compute) ||
    tryUpdate(next.cpuNodes || []) ||
    tryUpdate(next.network.switches) ||
    tryUpdate(next.network.optics) ||
    tryUpdate(next.storage) ||
    tryUpdate(next.facility.containers) ||
    tryUpdate(next.facility.coolingAndPower);

  if (hit) {
    next.meta.catalogVersion = '2026-Q4-v3-Priced';
  }
  return { nextCatalog: next, updatedName: hit };
}

export const CATALOG_CSV_HEADERS = [
  'family',
  'skuId',
  'name',
  'vendorOrRole',
  'categoryOrProtocol',
  'coolingClass',
  'gpuFormFactor',
  'gpusOrPortsOrCap',
  'vramGbOrSpeedOrDlcKw',
  'powerKwMax',
  'dlcSharePct',
  'maxCoolantInletTempC',
  'maxPressureBar',
  'uHeight',
  'heightMm',
  'widthMm',
  'depthMm',
  'weightKg',
  'gpusPerRack',
  'unitCostInr',
  'leadTimeWeeks',
];

function csvEscape(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.indexOf(',') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportCatalogToCsv(catalog: MasterCatalog, includeCosts = true): string {
  const rows: string[][] = [CATALOG_CSV_HEADERS];

  catalog.compute.forEach((c) => {
    const d = c.physical.dimensionsMm;
    rows.push([
      'compute',
      c.skuId,
      c.name,
      c.vendor || 'OEM',
      c.category,
      c.coolingClass || (c.coolingProfile.dlcSharePct > 0 ? 'full_dlc_rack' : 'air_rdhx'),
      c.gpuFormFactor || 'hgx_8',
      String(c.gpusPerUnit),
      String(c.vramGbPerUnit),
      String(c.powerKwMax),
      String(c.coolingProfile.dlcSharePct),
      String(c.hydronics?.maxCoolantInletTempC ?? c.coolingProfile.coolantSupplyTempC ?? ''),
      String(c.hydronics?.maxPressureBar ?? ''),
      String(c.physical.uHeight),
      String(d?.heightMm ?? ''),
      String(d?.widthMm ?? ''),
      String(d?.depthMm ?? ''),
      String(c.physical.weightKg),
      String(c.serverPacking?.defaultGpusPerRack ?? c.gpusPerUnit),
      includeCosts ? String(c.unitCost) : '0',
      String(c.leadTimeWeeks),
    ]);
  });

  catalog.network.switches.forEach((s) => {
    const d = s.dimensionsMm;
    rows.push([
      'switch',
      s.skuId,
      cSafe(s.name),
      s.role || 'ai_leaf_spine',
      s.protocol,
      s.coolingDomain || 'air_19in',
      '',
      String(s.portCount),
      String(s.portSpeedGbps),
      String(s.powerKwMax),
      String(s.dlcSharePct ?? 0),
      '',
      '',
      String(s.uHeight),
      String(d?.heightMm ?? ''),
      String(d?.widthMm ?? ''),
      String(d?.depthMm ?? ''),
      String(s.weightKg),
      '',
      includeCosts ? String(s.unitCost) : '0',
      String(s.leadTimeWeeks),
    ]);
  });

  catalog.network.optics.forEach((o) => {
    rows.push([
      'optic',
      o.skuId,
      o.name,
      o.mediaType || 'smf_optic',
      String(o.reachMeters ?? 100),
      '',
      '',
      '1',
      String(o.speedGbps),
      String(o.powerWatts / 1000),
      '0',
      '',
      '',
      '0',
      '',
      '',
      '',
      '0.2',
      '',
      includeCosts ? String(o.unitCost) : '0',
      '4',
    ]);
  });

  (catalog.cpuNodes || []).forEach((n) => {
    const d = n.dimensionsMm;
    rows.push([
      'cpu_node',
      n.skuId,
      n.name,
      n.role,
      n.cpuSpec,
      'pure_air',
      '',
      String(n.ramGb),
      String(n.nvmeTb),
      String(n.powerKwMax),
      '0',
      '',
      '',
      String(n.uHeight),
      String(d?.heightMm ?? ''),
      String(d?.widthMm ?? ''),
      String(d?.depthMm ?? ''),
      String(n.weightKg),
      '',
      includeCosts ? String(n.unitCost) : '0',
      String(n.leadTimeWeeks),
    ]);
  });

  catalog.facility.containers.forEach((m) => {
    const d = m.externalDimensionsMm;
    rows.push([
      'container',
      m.skuId,
      m.name,
      m.shellFormat || '40ft_hc',
      String(m.pueDesign),
      m.maxDlcKw > 0 ? 'full_dlc_rack' : 'air_rdhx',
      '',
      String(m.maxItLoadKw),
      String(m.maxDlcKw),
      String(m.maxAirKw),
      '',
      '',
      '',
      '48',
      String(d?.heightMm ?? ''),
      String(d?.widthMm ?? ''),
      String(d?.depthMm ?? ''),
      String(m.maxFloorLoadKgPerRack),
      String(m.maxRacks),
      includeCosts ? String(m.unitCost) : '0',
      String(m.leadTimeWeeks),
    ]);
  });

  catalog.facility.coolingAndPower.forEach((c) => {
    rows.push([
      'cooling_mep',
      c.skuId,
      c.name,
      c.type,
      '',
      '',
      '',
      String(c.capacityKw),
      String(c.flowCapacityLpm ?? ''),
      '0',
      '',
      String(c.maxAmbientDryBulbC ?? ''),
      String(c.maxPressureBar ?? ''),
      '0',
      '',
      '',
      '',
      String(c.weightKg ?? 250),
      '',
      includeCosts ? String(c.unitCost) : '0',
      '12',
    ]);
  });

  return rows.map((r) => r.map(csvEscape).join(',')).join('\n');
}

function cSafe(val: string): string {
  return val || '';
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function previewBatchCatalogImport(
  currentCatalog: MasterCatalog,
  rawText: string
): CatalogBatchPreview {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Paste CSV / Excel rows or upload a .csv / .json catalog file first.');
  }

  if (trimmed.startsWith('{')) {
    const parsedJson = JSON.parse(trimmed) as Partial<MasterCatalog>;
    const beforeCount = countTotalCatalogSkus(currentCatalog);
    const merged = upgradeAndMergeCatalog({
      ...currentCatalog,
      ...parsedJson,
      compute: [...currentCatalog.compute, ...(parsedJson.compute || [])],
      cpuNodes: [...(currentCatalog.cpuNodes || []), ...(parsedJson.cpuNodes || [])],
      network: {
        switches: [...currentCatalog.network.switches, ...(parsedJson.network?.switches || [])],
        optics: [...currentCatalog.network.optics, ...(parsedJson.network?.optics || [])],
      },
      storage: [...currentCatalog.storage, ...(parsedJson.storage || [])],
      facility: {
        ...currentCatalog.facility,
        containers: [...currentCatalog.facility.containers, ...(parsedJson.facility?.containers || [])],
        coolingAndPower: [
          ...currentCatalog.facility.coolingAndPower,
          ...(parsedJson.facility?.coolingAndPower || []),
        ],
      },
    });
    const afterCount = countTotalCatalogSkus(merged);
    const added = Math.max(0, afterCount - beforeCount);
    return {
      addedCount: added,
      updatedCount: Math.max(0, countTotalCatalogSkus(parsedJson as MasterCatalog) - added),
      warnings: [],
      mergedCatalog: merged,
      changeLines: [`Parsed JSON Master Catalog payload (${afterCount} total active SKUs).`],
    };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('Batch CSV/TSV needs a header row plus at least 1 SKU row.');
  }
  const delimiter = lines[0].indexOf('\t') >= 0 ? '\t' : ',';
  const headers = parseDelimitedLine(lines[0], delimiter).map((h) => h.toLowerCase());

  const col = (row: string[], name: string): string => {
    const idx = headers.indexOf(name.toLowerCase());
    return idx >= 0 && idx < row.length ? row[idx] : '';
  };

  const next = cloneCatalog(currentCatalog);
  let addedCount = 0;
  let updatedCount = 0;
  const warnings: string[] = [];
  const changeLines: string[] = [];

  for (let r = 1; r < lines.length; r++) {
    const row = parseDelimitedLine(lines[r], delimiter);
    const fam = (col(row, 'family') || 'compute').toLowerCase();
    const skuId = col(row, 'skuId').toUpperCase();
    const name = col(row, 'name');
    if (!skuId || !name) {
      warnings.push(`Row ${r + 1}: Skipped because skuId or name is blank.`);
      continue;
    }

    const num = (field: string, fallback = 0): number => {
      const raw = col(row, field).replace(/[^0-9.-]/g, '');
      const n = Number(raw);
      return Number.isFinite(n) && raw !== '' ? n : fallback;
    };

    const hMm = num('heightMm', 0);
    const wMm = num('widthMm', 0);
    const dMm = num('depthMm', 0);
    const dims = hMm > 0 && wMm > 0 && dMm > 0 ? { heightMm: hMm, widthMm: wMm, depthMm: dMm } : undefined;
    const weightKg = num('weightKg', 0);
    const unitCost = num('unitCostInr', 0);
    const leadWeeks = num('leadTimeWeeks', 10);

    if (fam === 'compute') {
      const catRaw = col(row, 'categoryOrProtocol').toLowerCase();
      const category: 'gpu_rack' | 'gpu_server' =
        catRaw === 'gpu_rack' || num('gpusOrPortsOrCap', 8) >= 36 ? 'gpu_rack' : 'gpu_server';
      const dlcPct = num('dlcSharePct', category === 'gpu_rack' ? 85 : 0);
      const gpusPerUnit = Math.max(1, num('gpusOrPortsOrCap', category === 'gpu_rack' ? 72 : 8));
      const inletC = num('maxCoolantInletTempC', dlcPct > 0 ? 36 : 0);
      const maxP = num('maxPressureBar', dlcPct > 0 ? 3.5 : 0);
      const gpusPerRack = Math.max(gpusPerUnit, num('gpusPerRack', category === 'gpu_rack' ? gpusPerUnit : 32));
      const uH = Math.max(1, num('uHeight', category === 'gpu_rack' ? 48 : 4));

      if (weightKg <= 0) {
        warnings.push(`${skuId}: weightKg missing — defaulted to ${category === 'gpu_rack' ? 1500 : 95} kg.`);
      }
      if (dlcPct > 0 && !col(row, 'maxCoolantInletTempC')) {
        warnings.push(`${skuId}: DLC SKU missing maxCoolantInletTempC — defaulted to 36°C.`);
      }

      const skuObj: ComputeCatalogSku = {
        skuId,
        name,
        category,
        vendor: col(row, 'vendorOrRole') || 'OEM',
        coolingClass:
          (col(row, 'coolingClass') as ComputeCoolingClass) ||
          (dlcPct >= 80 ? 'full_dlc_rack' : dlcPct > 0 ? 'semi_dlc_coldplate' : 'air_rdhx'),
        gpuFormFactor:
          (col(row, 'gpuFormFactor') as GpuFormFactorType) ||
          (category === 'gpu_rack' ? 'nvl72_rackscale' : 'pcie_gen5'),
        gpuModel: name,
        gpusPerUnit,
        vramGbPerUnit: Math.max(96, num('vramGbOrSpeedOrDlcKw', gpusPerUnit * 144)),
        nicsPerUnit: gpusPerUnit,
        powerKwMax: Math.max(1, num('powerKwMax', category === 'gpu_rack' ? 140 : 8)),
        coolingProfile: {
          dlcSharePct: dlcPct,
          airSharePct: Math.max(0, 100 - dlcPct),
          coolantSupplyTempC: dlcPct > 0 ? inletC : null,
          coolantReturnTempC: dlcPct > 0 ? inletC + 10 : null,
          maxInletTempC: 35,
        },
        ...(dlcPct > 0
          ? {
              hydronics: {
                maxCoolantInletTempC: inletC,
                designDeltaTC: 10,
                flowRateLpmPerKw: 1.35,
                maxPressureBar: maxP,
                pressureDropBar: 0.65,
              },
            }
          : {}),
        ...(category === 'gpu_server'
          ? {
              serverPacking: {
                chassisU: uH,
                gpusPerServer: gpusPerUnit,
                hostCpuSpec: '2x Enterprise Host CPUs',
                systemRamGb: 1024,
                localNvmeTb: 15.36,
                defaultGpusPerRack: gpusPerRack,
                maxGpusPerRack: Math.max(gpusPerRack, gpusPerUnit * 8),
                recommendedAirCooling:
                  gpusPerRack * (num('powerKwMax', 8) / gpusPerUnit) > 25 ? 'rdhx' : 'in_row',
              },
            }
          : {}),
        physical: {
          racksOccupied: category === 'gpu_rack' ? 1.0 : Number((gpusPerUnit / gpusPerRack).toFixed(3)),
          uHeight: uH,
          footprintSqm: category === 'gpu_rack' && wMm >= 850 ? 1.45 : 1.2,
          weightKg: weightKg > 0 ? weightKg : category === 'gpu_rack' ? 1500 : 95,
          dimensionsMm: dims,
        },
        unitCost: unitCost > 0 ? unitCost : 25000000,
        leadTimeWeeks: leadWeeks,
        amcAnnualPct: 7.5,
      };

      const existingIdx = next.compute.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (existingIdx >= 0) {
        if (unitCost <= 0) skuObj.unitCost = next.compute[existingIdx].unitCost;
        next.compute[existingIdx] = skuObj;
        updatedCount++;
        changeLines.push(`~ Updated Compute SKU ${skuId} (${name})`);
      } else {
        next.compute.push(skuObj);
        addedCount++;
        changeLines.push(`+ Added Compute SKU ${skuId} (${name})`);
      }
    } else if (fam === 'switch') {
      const proto = col(row, 'categoryOrProtocol').toLowerCase() === 'infiniband' ? 'infiniband' : 'rocev2';
      const swObj: NetworkSwitchSku = {
        skuId,
        name,
        protocol: proto,
        role: (col(row, 'vendorOrRole') as NetworkSwitchSku['role']) || 'ai_leaf_spine',
        coolingDomain: col(row, 'coolingClass') === 'mgx_dlc_busbar' ? 'mgx_dlc_busbar' : 'air_19in',
        dlcSharePct: num('dlcSharePct', 0),
        portCount: Math.max(8, num('gpusOrPortsOrCap', 64)),
        portSpeedGbps: Math.max(10, num('vramGbOrSpeedOrDlcKw', 400)),
        uHeight: Math.max(1, num('uHeight', 2)),
        powerKwMax: Math.max(0.2, num('powerKwMax', 1.8)),
        weightKg: weightKg > 0 ? weightKg : 22,
        dimensionsMm: dims,
        unitCost: unitCost > 0 ? unitCost : 4200000,
        leadTimeWeeks: leadWeeks,
      };
      const idx = next.network.switches.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (idx >= 0) {
        if (unitCost <= 0) swObj.unitCost = next.network.switches[idx].unitCost;
        next.network.switches[idx] = swObj;
        updatedCount++;
      } else {
        next.network.switches.push(swObj);
        addedCount++;
      }
      changeLines.push(`${idx >= 0 ? '~ Updated' : '+ Added'} Switch SKU ${skuId}`);
    } else if (fam === 'optic' || fam === 'cable') {
      const opObj: NetworkOpticSku = {
        skuId,
        name,
        mediaType: (col(row, 'vendorOrRole') as NetworkOpticSku['mediaType']) || 'smf_optic',
        reachMeters: num('categoryOrProtocol', 100),
        speedGbps: Math.max(10, num('vramGbOrSpeedOrDlcKw', 400)),
        powerWatts: Math.round(num('powerKwMax', 0.01) * 1000),
        unitCost: unitCost > 0 ? unitCost : 45000,
      };
      const idx = next.network.optics.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (idx >= 0) {
        if (unitCost <= 0) opObj.unitCost = next.network.optics[idx].unitCost;
        next.network.optics[idx] = opObj;
        updatedCount++;
      } else {
        next.network.optics.push(opObj);
        addedCount++;
      }
      changeLines.push(`${idx >= 0 ? '~ Updated' : '+ Added'} Cable/Optic SKU ${skuId}`);
    } else if (fam === 'cpu_node') {
      const cpuObj: CpuNodeCatalogSku = {
        skuId,
        name,
        role: (col(row, 'vendorOrRole') as CpuNodeCatalogSku['role']) || 'gateway_service',
        cpuSpec: col(row, 'categoryOrProtocol') || '2x 48-Core x86 CPU',
        ramGb: Math.max(64, num('gpusOrPortsOrCap', 512)),
        nvmeTb: Math.max(1, num('vramGbOrSpeedOrDlcKw', 15.36)),
        networkPortsDesc: '2x 100G + 2x 25G OOB',
        uHeight: Math.max(1, num('uHeight', 2)),
        powerKwMax: Math.max(0.4, num('powerKwMax', 1.1)),
        weightKg: weightKg > 0 ? weightKg : 24,
        dimensionsMm: dims,
        unitCost: unitCost > 0 ? unitCost : 1850000,
        leadTimeWeeks: leadWeeks,
      };
      const list = next.cpuNodes || [];
      const idx = list.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (idx >= 0) {
        if (unitCost <= 0) cpuObj.unitCost = list[idx].unitCost;
        list[idx] = cpuObj;
        updatedCount++;
      } else {
        list.push(cpuObj);
        addedCount++;
      }
      next.cpuNodes = list;
      changeLines.push(`${idx >= 0 ? '~ Updated' : '+ Added'} CPU Node SKU ${skuId}`);
    } else if (fam === 'storage') {
      const stObj: StorageCatalogSku = {
        skuId,
        name,
        tier: col(row, 'vendorOrRole').indexOf('G3.5') >= 0 ? 'G3.5_kv_cache' : 'G4_parallel_object',
        usableTb: Math.max(20, num('gpusOrPortsOrCap', 120)),
        readThroughputGbps: Math.max(50, num('vramGbOrSpeedOrDlcKw', 200)),
        dwpd: 3,
        uHeight: Math.max(1, num('uHeight', 2)),
        powerKwMax: Math.max(0.5, num('powerKwMax', 1.6)),
        weightKg: weightKg > 0 ? weightKg : 35,
        dimensionsMm: dims,
        unitCost: unitCost > 0 ? unitCost : 9500000,
        leadTimeWeeks: leadWeeks,
      };
      const idx = next.storage.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (idx >= 0) {
        if (unitCost <= 0) stObj.unitCost = next.storage[idx].unitCost;
        next.storage[idx] = stObj;
        updatedCount++;
      } else {
        next.storage.push(stObj);
        addedCount++;
      }
      changeLines.push(`${idx >= 0 ? '~ Updated' : '+ Added'} Storage SKU ${skuId}`);
    } else if (fam === 'container') {
      const cObj: MdcContainerSku = {
        skuId,
        name,
        shellFormat: (col(row, 'vendorOrRole') as MdcContainerSku['shellFormat']) || '40ft_hc',
        externalDimensionsMm: dims,
        maxItLoadKw: Math.max(100, num('gpusOrPortsOrCap', 1000)),
        maxDlcKw: num('vramGbOrSpeedOrDlcKw', 850),
        maxAirKw: Math.max(50, num('powerKwMax', 200)),
        maxRacks: Math.max(2, num('gpusPerRack', 10)),
        maxFloorLoadKgPerRack: weightKg > 0 ? weightKg : 1850,
        pueDesign: Math.max(1.05, Number(col(row, 'categoryOrProtocol')) || 1.18),
        unitCost: unitCost > 0 ? unitCost : 115000000,
        leadTimeWeeks: leadWeeks,
      };
      const idx = next.facility.containers.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (idx >= 0) {
        if (unitCost <= 0) cObj.unitCost = next.facility.containers[idx].unitCost;
        next.facility.containers[idx] = cObj;
        updatedCount++;
      } else {
        next.facility.containers.push(cObj);
        addedCount++;
      }
      changeLines.push(`${idx >= 0 ? '~ Updated' : '+ Added'} MDC Container SKU ${skuId}`);
    } else if (fam === 'cooling_mep') {
      const mepObj: CoolingAndPowerSku = {
        skuId,
        name,
        type: (col(row, 'vendorOrRole') as CoolingAndPowerSku['type']) || 'cdu',
        capacityKw: Math.max(10, num('gpusOrPortsOrCap', 500)),
        flowCapacityLpm: num('vramGbOrSpeedOrDlcKw', 0) || undefined,
        maxAmbientDryBulbC: num('maxCoolantInletTempC', 0) || undefined,
        maxPressureBar: num('maxPressureBar', 0) || undefined,
        weightKg: weightKg > 0 ? weightKg : undefined,
        unitCost: unitCost > 0 ? unitCost : 2500000,
      };
      const idx = next.facility.coolingAndPower.findIndex((x) => x.skuId.toUpperCase() === skuId);
      if (idx >= 0) {
        if (unitCost <= 0) mepObj.unitCost = next.facility.coolingAndPower[idx].unitCost;
        next.facility.coolingAndPower[idx] = mepObj;
        updatedCount++;
      } else {
        next.facility.coolingAndPower.push(mepObj);
        addedCount++;
      }
      changeLines.push(`${idx >= 0 ? '~ Updated' : '+ Added'} Cooling/MEP SKU ${skuId}`);
    }
  }

  next.meta.catalogVersion = `2026-Q4-v3-Batch-${new Date().toISOString().slice(11, 16).replace(':', '')}`;
  return {
    addedCount,
    updatedCount,
    warnings,
    mergedCatalog: next,
    changeLines,
  };
}

export function restoreDefaultCatalogSkus(currentCatalog: MasterCatalog): MasterCatalog {
  const starter = cloneCatalog(STARTER_MASTER_CATALOG);
  const merged = upgradeAndMergeCatalog(currentCatalog);
  const byId = new Map(merged.compute.map((c) => [c.skuId.toUpperCase(), c]));
  starter.compute.forEach((s) => byId.set(s.skuId.toUpperCase(), s));
  merged.compute = [
    ...starter.compute,
    ...Array.from(byId.values()).filter(
      (c) => !starter.compute.some((s) => s.skuId.toUpperCase() === c.skuId.toUpperCase())
    ),
  ];
  merged.blades = starter.blades;
  merged.cpuNodes = starter.cpuNodes;
  merged.meta.catalogVersion = starter.meta.catalogVersion;
  return merged;
}

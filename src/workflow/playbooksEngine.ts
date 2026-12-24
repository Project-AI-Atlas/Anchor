export type PlaybookDomain =
  | 'sizing_governance'
  | 'physical_layout'
  | 'network_cabling'
  | 'mdc_thermal'
  | 'electrical_civil';

export interface AnchorPlaybookRule {
  ruleId: string;
  domain: PlaybookDomain;
  title: string;
  description: string;
  enabled: boolean;
  numericValue?: number;
  numericUnit?: string;
  numericMin?: number;
  numericMax?: number;
  numericStep?: number;
  sourceTag: 'OEM_DEFAULT' | 'USER_MODIFIED';
}

export interface AnchorPlaybookSet {
  versionTag: string;
  updatedAt: string;
  rules: AnchorPlaybookRule[];
}

export interface PlaybookComplianceFinding {
  ruleId: string;
  severity: 'pass' | 'advisory' | 'violation';
  headline: string;
  detail: string;
}

export const STARTER_ANCHOR_PLAYBOOK: AnchorPlaybookSet = {
  versionTag: 'Playbook-v2.1',
  updatedAt: '2026-12-24T00:00:00.000Z',
  rules: [
    {
      ruleId: 'GOV-01',
      domain: 'sizing_governance',
      title: 'Strict PUE Ratio vs. % Separation & Reconciliation',
      description:
        'Never silently convert a PUE ratio (e.g. 1.20 => ÷1.20) into a percentage deduction (-20% => 1.25 PUE). Always compare Expected PUE against Site-Engineered PUE and require explicit user approval before re-baselining racks.',
      enabled: true,
      numericValue: 0.03,
      numericUnit: 'PUE drift alert',
      numericMin: 0.01,
      numericMax: 0.15,
      numericStep: 0.01,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'GOV-02',
      domain: 'sizing_governance',
      title: 'RAG Batch-Queue Retrigger Threshold',
      description:
        'Flag system RAG RED when queued upstream design mutations reach this threshold or invalidate published downstream waves.',
      enabled: true,
      numericValue: 3,
      numericUnit: 'queued changes',
      numericMin: 1,
      numericMax: 10,
      numericStep: 1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'LAY-01',
      domain: 'physical_layout',
      title: 'Per-Rack Front & Rear Service Clearance',
      description:
        'Default front (cold aisle) and rear (hot/manifold) clearance reserved around racks on the 2D floor & 3D walkthrough. Individually editable per rack type.',
      enabled: true,
      numericValue: 1.0,
      numericUnit: 'm front/rear',
      numericMin: 0.75,
      numericMax: 2.0,
      numericStep: 0.1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'LAY-02',
      domain: 'physical_layout',
      title: 'Perimeter Egress & Rack-Dolly Turning Corridor',
      description:
        'Minimum perimeter corridor and turning aisle required to maneuver dense >1,400 kg liquid-cooled racks safely around columns and doorways.',
      enabled: true,
      numericValue: 1.5,
      numericUnit: 'm egress aisle',
      numericMin: 1.0,
      numericMax: 3.0,
      numericStep: 0.1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'LAY-03',
      domain: 'physical_layout',
      title: 'Floor Structural Slab Load Limit (BnM)',
      description:
        'Maximum allowable distributed floor loading (kg/m²) before flagging mandatory slab reinforcement, pedestal stringers, or structural spreaders.',
      enabled: true,
      numericValue: 1500,
      numericUnit: 'kg/m² max',
      numericMin: 800,
      numericMax: 3500,
      numericStep: 100,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'LAY-04',
      domain: 'physical_layout',
      title: 'MDC Perimeter Fire-Tender & Heavy Crane Road',
      description:
        'NBC India perimeter fire-tender and 40-ft flatbed truck loop road width (with 12.5m turning radius and 4.5m crane outrigger strip) deducted before net compute land sizing.',
      enabled: true,
      numericValue: 6.0,
      numericUnit: 'm loop road',
      numericMin: 4.5,
      numericMax: 9.0,
      numericStep: 0.5,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'LAY-05',
      domain: 'physical_layout',
      title: 'MDC Admin, Unloading, Unpacking & Staging Footprint',
      description:
        'Minimum campus footprint reserved for security gatehouse, NOC/admin block, covered truck unloading dock, de-crating/unpacking bay, rack-dressing staging, and spares store.',
      enabled: true,
      numericValue: 220,
      numericUnit: 'm² admin/staging',
      numericMin: 80,
      numericMax: 1200,
      numericStep: 20,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'LAY-06',
      domain: 'physical_layout',
      title: 'MDC Max Road Trailer Compatibility Class (1..4)',
      description:
        'Caps shipped MDC container dimensions & weight to match site approach roads and trailer class: 1=Short Rigid (<=6.5x2.6m), 2=40ft ISO (<=12.2x2.6m), 3=40ft Semi-Low-Bed Light ODC (<=12.2x3.8m, default), 4=Heavy Hydraulic ODC (<=15.0x4.5m). Containers right-size bottom-up and never exceed this cap.',
      enabled: true,
      numericValue: 3,
      numericUnit: 'trailer class (1-4)',
      numericMin: 1,
      numericMax: 4,
      numericStep: 1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-01',
      domain: 'network_cabling',
      title: 'Passive Copper DAC Maximum Reach (400G Baseline)',
      description:
        'Baseline passive copper DAC reach for 400G links; speed-dependent scaling (NET-05) automatically tightens 800G/1.6T passive copper reach.',
      enabled: true,
      numericValue: 3.0,
      numericUnit: 'm max DAC',
      numericMin: 1.5,
      numericMax: 4.0,
      numericStep: 0.5,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-02',
      domain: 'network_cabling',
      title: 'AC Switch & AC Storage Thermal Segregation',
      description:
        'In segregated DLC vs. AC halls or isolated DLC containers, air-cooled switches and air-cooled storage must be placed in an AC zone (never inside zero-CRAC DLC white space).',
      enabled: true,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-03',
      domain: 'network_cabling',
      title: 'Ethernet-Only External Telecom MMR',
      description:
        'External Telecom Meet-Me-Room (MMR) carrier handoffs must use redundant Ethernet LR4/DR4 optics — zero InfiniBand fabric extended outside the AI cluster.',
      enabled: true,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-04',
      domain: 'network_cabling',
      title: 'Optical Transceiver & Cable Spares Reserve',
      description:
        'Include an explicit spares percentage on optical transceivers and high-speed cables in Wave D BOM pricing.',
      enabled: true,
      numericValue: 5,
      numericUnit: '% spares',
      numericMin: 0,
      numericMax: 15,
      numericStep: 1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-05',
      domain: 'network_cabling',
      title: '800G / 224G-SerDes Passive DAC Ceiling',
      description:
        'At 800G (224G/lane SerDes), passive copper DAC maxes out at this reach; Active Copper AEC covers up to +2m beyond it, and all longer runs force SMF Optical Fiber.',
      enabled: true,
      numericValue: 2.0,
      numericUnit: 'm @ 800G DAC',
      numericMin: 1.0,
      numericMax: 3.0,
      numericStep: 0.5,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-06',
      domain: 'network_cabling',
      title: 'Standard Purchasable OEM Cable Length Increments',
      description:
        'Every calculated 3D Manhattan cable length snaps upward to standard orderable OEM increments: 1m, 2m, 3m, 5m, 7m, 10m, 15m, 20m, 30m, 50m (plus 10m steps >50m).',
      enabled: true,
      numericValue: 50,
      numericUnit: 'm max patch bucket',
      numericMin: 30,
      numericMax: 100,
      numericStep: 10,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'NET-07',
      domain: 'network_cabling',
      title: 'In-Rack DLC Switch U-Reservation & Auto-L3 Escalation',
      description:
        'Reserves U-slots inside DLC compute racks when In-Rack L1 switches are enabled, and automatically escalates from 2-Tier Leaf-Spine to 3-Tier L3 Super-Spine whenever L1 Leaf count exceeds L2 Spine radix.',
      enabled: true,
      numericValue: 4,
      numericUnit: 'U reserved (L1 DLC)',
      numericMin: 2,
      numericMax: 8,
      numericStep: 1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'MDC-01',
      domain: 'mdc_thermal',
      title: 'W40 Warm-Water Free-Cooling Ambient Ceiling',
      description:
        'W40 warm-water DLC loops operate in dry-cooler free cooling up to this outdoor dry-bulb temperature before engaging adiabatic or chiller trim.',
      enabled: true,
      numericValue: 32,
      numericUnit: '°C dry-bulb',
      numericMin: 24,
      numericMax: 38,
      numericStep: 1,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'MDC-02',
      domain: 'electrical_civil',
      title: 'IS 1893 Seismic Zone IV/V Plinth & Base Isolation',
      description:
        'Sites in Seismic Zone IV or V (e.g. Himachal / NE India / Delhi NCR) require reinforced seismic plinth anchorage and flexible braided hydronic manifold couplers.',
      enabled: true,
      sourceTag: 'OEM_DEFAULT',
    },
    {
      ruleId: 'MDC-03',
      domain: 'mdc_thermal',
      title: 'Integrated In-Rack CDUs for High-Density DLC Compute Racks',
      description:
        'When enabled, dense DLC compute racks (e.g. NVL4/GB200-class) include integrated in-rack CDUs — placing 0 standalone floor-standing CDU racks in white space. Disable or switch CDU topology in Layout Studio to model In-Row Floor CDUs.',
      enabled: true,
      sourceTag: 'OEM_DEFAULT',
    },
  ],
};

const STORAGE_KEY = 'anchor_playbooks_set_v2';

export function loadSavedPlaybookSet(): AnchorPlaybookSet {
  if (typeof window === 'undefined') {
    return JSON.parse(JSON.stringify(STARTER_ANCHOR_PLAYBOOK)) as AnchorPlaybookSet;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem('anchor_playbooks_set_v1');
    if (!raw) return JSON.parse(JSON.stringify(STARTER_ANCHOR_PLAYBOOK)) as AnchorPlaybookSet;
    const parsed = JSON.parse(raw) as AnchorPlaybookSet;
    if (!parsed || !Array.isArray(parsed.rules)) {
      return JSON.parse(JSON.stringify(STARTER_ANCHOR_PLAYBOOK)) as AnchorPlaybookSet;
    }
    const byId = new Map(parsed.rules.map((r) => [r.ruleId, r]));
    const mergedRules = STARTER_ANCHOR_PLAYBOOK.rules.map((base) => {
      const saved = byId.get(base.ruleId);
      return saved ? { ...base, ...saved } : { ...base };
    });
    return {
      versionTag: STARTER_ANCHOR_PLAYBOOK.versionTag,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      rules: mergedRules,
    };
  } catch {
    return JSON.parse(JSON.stringify(STARTER_ANCHOR_PLAYBOOK)) as AnchorPlaybookSet;
  }
}

export function savePlaybookSet(pb: AnchorPlaybookSet): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pb));
  } catch {
    // ignore quota errors
  }
}

export function getPlaybookRuleValue(
  pb: AnchorPlaybookSet | undefined,
  ruleId: string,
  fallback: number
): number {
  const set = pb ?? STARTER_ANCHOR_PLAYBOOK;
  const r = set.rules.find((x) => x.ruleId === ruleId);
  if (!r || !r.enabled || r.numericValue === undefined) return fallback;
  return r.numericValue;
}

export function isPlaybookRuleEnabled(
  pb: AnchorPlaybookSet | undefined,
  ruleId: string
): boolean {
  const set = pb ?? STARTER_ANCHOR_PLAYBOOK;
  const r = set.rules.find((x) => x.ruleId === ruleId);
  return r ? r.enabled : true;
}

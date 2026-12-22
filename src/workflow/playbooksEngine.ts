export type PlaybookDomain = 'sizing_governance' | 'network_cabling' | 'mdc_thermal' | 'electrical_civil';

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
  versionTag: 'Playbook-v1.0',
  updatedAt: '2026-12-22T00:00:00.000Z',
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
      ruleId: 'NET-01',
      domain: 'network_cabling',
      title: 'Passive Copper DAC Maximum Reach',
      description:
        'Use low-wattage passive copper DAC for runs at or below this length; escalate to Active Copper AEC (<=5m) or SMF Optical Fiber beyond reach.',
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
  ],
};

const STORAGE_KEY = 'anchor_playbooks_set_v1';

export function loadSavedPlaybookSet(): AnchorPlaybookSet {
  if (typeof window === 'undefined') {
    return JSON.parse(JSON.stringify(STARTER_ANCHOR_PLAYBOOK)) as AnchorPlaybookSet;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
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
      versionTag: parsed.versionTag || STARTER_ANCHOR_PLAYBOOK.versionTag,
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

import type { SpecialistAgentId } from './pursuitTypes';

export type EngineeringViewKey =
  | 'intake_brief'
  | 'strategy_workload'
  | 'compute_racks'
  | 'network_2d'
  | 'network_pod_cell_qa'
  | 'network_3d'
  | 'hall_2d'
  | 'mdc_land_plan'
  | 'container_underfloor'
  | 'electrical_sld'
  | 'thermal_water_loop'
  | 'fire_vesda_ibms'
  | 'pue_ashrae_calc'
  | 'hall_3d_single_container'
  | 'hall_3d_underfloor'
  | 'hall_3d_electrical_yard'
  | 'hall_3d_water_yard'
  | 'hall_3d_campus'
  | 'hall_3d_zoom_in'
  | 'hall_3d_zoom_out'
  | 'hall_3d_dlc_hall'
  | 'hall_3d_ac_hall'
  | 'commercials_stage'
  | 'dossier_stage'
  | 'specialist_math';

export interface ResolvedViewportIntent {
  viewKey: EngineeringViewKey;
  targetStageId:
    | 'stage_1_reqs'
    | 'stage_2_wave_a'
    | 'stage_3_wave_b1'
    | 'stage_4_wave_b2'
    | 'stage_5_wave_c'
    | 'stage_6_wave_d'
    | 'stage_7_dossier';
  inspectingAgentId: SpecialistAgentId | null;
  containerIndex?: number;
  humanLabel: string;
}

export const VIEWPORT_REGISTRY_SUMMARY =
  'Available views for focus_engineering_view: intake_brief, strategy_workload, compute_racks, network_2d, network_pod_cell_qa, network_3d, hall_2d, mdc_land_plan, container_underfloor, electrical_sld (Switchgear/Substation/Transformers/UPS/Battery/Diesel/Busway/rPDU), thermal_water_loop (Water Loop/Pumps/Buffer & Makeup Tanks/Piping/Glycol/Adiabatic/Chillers), fire_vesda_ibms (VESDA/Novec 1230 Fire/IBMS/BMS/EPMS/CCTV/Security), pue_ashrae_calc (Site ASHRAE & Bottom-Up PUE 1.14), hall_3d_single_container, hall_3d_underfloor, hall_3d_electrical_yard, hall_3d_water_yard, hall_3d_dlc_hall, hall_3d_ac_hall, hall_3d_campus, hall_3d_zoom_in, hall_3d_zoom_out, commercials_stage, dossier_stage, specialist_math.';

export function resolveCanonicalViewportTarget(
  rawViewKey: string,
  opts?: { containerIndex?: number; fallbackSpecialist?: SpecialistAgentId | null }
): ResolvedViewportIntent {
  const vk = (rawViewKey || 'hall_2d').trim().toLowerCase() as EngineeringViewKey;
  const idx = opts?.containerIndex;

  switch (vk) {
    case 'intake_brief':
      return { viewKey: vk, targetStageId: 'stage_1_reqs', inspectingAgentId: null, humanLabel: 'Brief & 6-Block Intake' };
    case 'strategy_workload':
      return { viewKey: vk, targetStageId: 'stage_2_wave_a', inspectingAgentId: null, humanLabel: 'Wave A · Strategy & Workload' };
    case 'compute_racks':
      return { viewKey: vk, targetStageId: 'stage_3_wave_b1', inspectingAgentId: null, humanLabel: 'Wave B1 · Compute Racks & Storage' };
    case 'network_2d':
      return { viewKey: vk, targetStageId: 'stage_4_wave_b2', inspectingAgentId: null, humanLabel: 'Wave B2 · 2D Wired Network' };
    case 'network_pod_cell_qa':
      return { viewKey: vk, targetStageId: 'stage_4_wave_b2', inspectingAgentId: null, humanLabel: 'Wave B2 · Pod / Rail-Block / DF+ Q&A' };
    case 'network_3d':
      return { viewKey: vk, targetStageId: 'stage_4_wave_b2', inspectingAgentId: null, humanLabel: '3D Logical Network Twin' };
    case 'hall_2d':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '2D Hall & Container Layout' };
    case 'mdc_land_plan':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'MDC Campus Land Optimizer' };
    case 'container_underfloor':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, containerIndex: idx, humanLabel: 'Container Structure & Under-Floor Cutaway' };
    case 'electrical_sld':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Electrical SLD, Switchgear, UPS & Diesel' };
    case 'thermal_water_loop':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Water Loop, Pumps, Tanks & Closed-Loop PUE' };
    case 'fire_vesda_ibms':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'VESDA Fire Suppression, IBMS / EPMS & Security' };
    case 'pue_ashrae_calc':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Site Geography, ASHRAE & Bottom-Up PUE' };
    case 'hall_3d_single_container':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, containerIndex: idx ?? 1, humanLabel: `3D Single Container #${idx ?? 1}` };
    case 'hall_3d_underfloor':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, containerIndex: idx ?? 1, humanLabel: '3D Under-False-Floor Piping Cutaway' };
    case 'hall_3d_electrical_yard':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Outdoor Electrical, DG & Diesel Yard' };
    case 'hall_3d_water_yard':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Outdoor Water Pumps, Tanks & Coolers Yard' };
    case 'hall_3d_dlc_hall':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D DLC Compute Hall View' };
    case 'hall_3d_ac_hall':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Air-Cooled Network/Storage Hall' };
    case 'hall_3d_campus':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Full Campus Overview' };
    case 'hall_3d_zoom_in':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Camera Zoom In' };
    case 'hall_3d_zoom_out':
      return { viewKey: vk, targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Camera Zoom Out' };
    case 'commercials_stage':
      return { viewKey: vk, targetStageId: 'stage_6_wave_d', inspectingAgentId: null, humanLabel: 'Wave D · Commercials & Cashflow' };
    case 'dossier_stage':
      return { viewKey: vk, targetStageId: 'stage_7_dossier', inspectingAgentId: null, humanLabel: 'CoS Proposal Dossier' };
    case 'specialist_math': {
      const sp = opts?.fallbackSpecialist ?? 'role_7_mdc';
      const st =
        sp === 'role_6b_network'
          ? 'stage_4_wave_b2'
          : sp === 'role_6a_compute' || sp === 'role_5_runtime_storage'
            ? 'stage_3_wave_b1'
            : sp === 'role_4_workload' || sp === 'role_12_research' || sp === 'role_3_sovereignty'
              ? 'stage_2_wave_a'
              : sp === 'role_10_finance'
                ? 'stage_6_wave_d'
                : 'stage_5_wave_c';
      return { viewKey: vk, targetStageId: st, inspectingAgentId: sp, humanLabel: 'Specialist Deep-Dive Math' };
    }
    default:
      return { viewKey: 'hall_2d', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '2D Hall & Container Layout' };
  }
}

/** Normalizes dotted/spaced speech-to-text acronyms ("U.P.S.", "U P S", "S.L.D.", "I.B.M.S.") & common Hindi terms */
function normalizeAcronymsForRouting(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\bu[\s.]+p[\s.]+s\b/g, 'ups')
    .replace(/\bs[\s.]+l[\s.]+d\b/g, 'sld')
    .replace(/\bp[\s.]+u[\s.]+e\b/g, 'pue')
    .replace(/\bi[\s.]+b[\s.]+m[\s.]+s\b/g, 'ibms')
    .replace(/\be[\s.]+p[\s.]+m[\s.]+s\b/g, 'epms')
    .replace(/\bb[\s.]+m[\s.]+s\b/g, 'bms')
    .replace(/\bd[\s.]+g\b/g, 'dg')
    .replace(/यूपीएस/g, 'ups')
    .replace(/डीजल/g, 'diesel')
    .replace(/पानी|वाटर\s*लूप/g, 'water loop')
    .replace(/पंप/g, 'water pump')
    .replace(/टैंक/g, 'water tank')
    .replace(/फायर|वेस्डा/g, 'vesda')
    .replace(/फ्लोर/g, 'false floor');
}

export function resolveViewportIntentFromUtterance(
  utterance: string,
  activeSpecialist?: SpecialistAgentId | null
): ResolvedViewportIntent | null {
  const txt = normalizeAcronymsForRouting(utterance).trim();
  if (txt.length < 3) return null;

  const wants3d =
    /\b3d\b|walk\s*through|walkthrough|take me (?:out )?to the yard|zoom\s*(?:in|out)|step inside|inside the hall/i.test(
      txt
    );

  const contNumMatch = txt.match(/\b(?:container|module|bay)\s*#?\s*(\d{1,2})\b/i);
  const containerIndex = contNumMatch ? Math.max(1, Math.min(12, Number(contNumMatch[1]))) : undefined;

  if (/\bzoom\s+in\b|closer look|move closer/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_zoom_in');
  }
  if (/\bzoom\s+out\b|pull back|step back/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_zoom_out');
  }
  if (wants3d && /\b(?:diesel|electrical|generator|dg|substation|transformer|switchgear)\b.*\byard\b|\byard\b.*\b(?:diesel|electrical|dg|substation|transformer)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_electrical_yard');
  }
  if (wants3d && /\b(?:water|pump|tank|cooler|adiabatic|chiller|cooling)\b.*\byard\b|\byard\b.*\b(?:water|pump|tank|cooler|cooling)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_water_yard');
  }
  if (wants3d && /\b(?:under\s*floor|under-floor|false\s*floor|plenum|piping underneath)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_underfloor', { containerIndex });
  }
  if (wants3d && (containerIndex !== undefined || /\bsingle\s+container\b|\bindividual\s+container\b/i.test(txt))) {
    return resolveCanonicalViewportTarget('hall_3d_single_container', { containerIndex: containerIndex ?? 1 });
  }
  if (wants3d && /\bac\s+hall\b|\bair[\s-]*cooled\s+hall\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_ac_hall');
  }
  if (wants3d && /\bdlc\s+hall\b|\bliquid\s+hall\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_dlc_hall');
  }
  if (wants3d && /\b(?:network|clos|dragonfly|spine|leaf|fabric|topology)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('network_3d');
  }
  if (wants3d && /\b(?:yard|outdoor|campus)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_campus');
  }

  if (/\b(?:vesda|novec|fm[\s-]?200|clean\s+agent|fire\s+suppression|fire\s+detection|ibms|epms|bms|building\s+management|cctv|biometric|access\s+control|physical\s+security)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('fire_vesda_ibms');
  }

  if (/\b(?:sld|single[\s-]?line|switchgear|substation|transformer|ups|uninterruptible|battery|batteries|li[\s-]?ion|vrla|drups|igbt|rectifier|static\s+bypass|power\s+backup|electrical\s+(?:distribution|chain|design|power)|diesel|generator|\bdg\b|busway|rpdu|pcc|ats|uptime\s+tier|tier\s*(?:2|3|4|ii|iii|iv))\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('electrical_sld');
  }

  if (/\b(?:water\s+loop|water\s+pump|primary\s+pump|buffer\s+tank|makeup\s+water|water\s+tank|water\s+storage|hydronic|glycol|ss316|piping|pipe\s+size|adiabatic|dry\s+cooler|free[\s-]?cooling\s+chiller|chiller\s+plant|heat\s+rejection)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('thermal_water_loop');
  }

  if (/\b(?:false\s+floor|raised\s+floor|under[\s-]?floor|cutaway|plinth|rockwool|ei120|corten|container\s+(?:design|structure|material|spec|layout|walkthrough)|module\s+structure)\b/i.test(txt) || containerIndex !== undefined) {
    return resolveCanonicalViewportTarget('container_underfloor', { containerIndex });
  }

  if (/\b(?:pue|poe)\b.*\b(?:calc|calculation|deep\s*dive|breakdown|1\.\d+|ashrae|climate|wet[\s-]?bulb|dry[\s-]?bulb)\b|\b(?:ashrae|wet[\s-]?bulb|dry[\s-]?bulb|free\s+cooling\s+hours)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('pue_ashrae_calc');
  }

  if (/\b(?:land\s+plan|land\s+optimizer|plot\s+size|setback|fire\s+loop|campus\s+land)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('mdc_land_plan');
  }

  if (/\b(?:2d\s+hall|floor\s+plan|hall\s+blueprint|rack\s+layout)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_2d');
  }

  if (/\b(?:dragonfly|df\+|superpod|rail\s+block|pod\s+design|cell\s+design|2[\s-]?tier\s+cliff)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('network_pod_cell_qa');
  }
  if (/\b(?:cable\s+diagram|cable\s+bom|transceiver|optics|copper\s+vs\s+fiber|4[\s-]?plane)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('network_2d');
  }

  if (/\b(?:rack\s+elevation|42u|compute\s+rack|gpu\s+rack|storage\s+tier)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('compute_racks');
  }

  if (wants3d) {
    return resolveCanonicalViewportTarget('hall_3d_single_container', { containerIndex: 1 });
  }

  if (/\b(?:step[\s-]?by[\s-]?step\s+math|calculation\s+table|deep\s*dive\s+math)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('specialist_math', { fallbackSpecialist: activeSpecialist ?? 'role_7_mdc' });
  }

  return null;
}


/**
 * High-precision Narrative-to-Screen Follower:
 * Watches the agent's live spoken output transcription so if Siddharth is narrating
 * specific subsystem engineering details (e.g. "1200 kVA modular UPS", "VESDA-E", "Novec 1230",
 * "primary water pumps", "under-floor SS316 headers"), the display flips straight to that exact
 * drawing automatically even if user speech-to-text mangled the keyword!
 */
export function resolveViewportIntentFromAgentNarrative(
  agentText: string
): ResolvedViewportIntent | null {
  const txt = normalizeAcronymsForRouting(agentText).trim();
  if (txt.length < 18) return null;

  // Score specific engineering drawings so generic mentions don't hijack unrelated screens
  const hasStrongVesdaIbms =
    /\b(?:vesda|novec\s*1230|clean\s+agent|ibms|epms|biometric\s+mantrap|capillary\s+points)\b/i.test(txt);
  const hasStrongUpsSld =
    /\b(?:modular\s+ups|double[\s-]?conversion|igbt|battery\s+cabinets?|li[\s-]?ion|vrla|ul\s*9540a|main\s+lt\s+pcc|single[\s-]?line|switchgear|peso\s+bund|bulk\s+diesel|day\s+tank|busway|rpdu)\b/i.test(
      txt
    );
  const hasStrongWaterLoop =
    /\b(?:primary\s+(?:water\s+)?pumps?|buffer\s+tank|makeup\s+water|adiabatic\s+(?:dry\s+)?coolers?|ss316l?|propylene\s+glycol|hydronic\s+loop|heat\s+rejection\s+plant)\b/i.test(
      txt
    );
  const hasStrongContainerFloor =
    /\b(?:under[\s-]?floor\s+plenum|raised\s+floor|false\s+floor|calcium[\s-]?sulphate|rockwool\s+ei120|corten|monsoon\s+plinth|leak[\s-]?detection\s+rope)\b/i.test(
      txt
    );

  // Pick the most specifically discussed technical domain
  const hits: Array<ResolvedViewportIntent> = [];
  if (hasStrongVesdaIbms) hits.push(resolveCanonicalViewportTarget('fire_vesda_ibms'));
  if (hasStrongUpsSld) hits.push(resolveCanonicalViewportTarget('electrical_sld'));
  if (hasStrongWaterLoop) hits.push(resolveCanonicalViewportTarget('thermal_water_loop'));
  if (hasStrongContainerFloor) hits.push(resolveCanonicalViewportTarget('container_underfloor'));

  // Only auto-follow from agent narrative when the agent is clearly focused on 1 specific drawing
  if (hits.length === 1) return hits[0];
  return null;
}

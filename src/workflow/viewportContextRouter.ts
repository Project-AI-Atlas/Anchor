import type { SpecialistAgentId } from './pursuitTypes';

export type BigDomainPillarId =
  | 'vision_strategy'
  | 'infrastructure'
  | 'software'
  | 'use_cases'
  | 'optimization'
  | 'benchmarks'
  | 'services'
  | 'finance'
  | 'workbench_dossier';

export type InfraSubPillarId = 'compute' | 'storage' | 'network' | 'mdc';

export type EngineeringViewKey =
  | 'intake_brief'
  | 'strategy_workload'
  | 'compute_racks'
  | 'storage_deep'
  | 'network_2d'
  | 'network_pod_cell_qa'
  | 'network_3d'
  | 'hall_2d'
  | 'mdc_land_plan'
  | 'container_underfloor'
  | 'electrical_sld'
  | 'thermal_water_loop'
  | 'fire_vesda_ibms'
  | 'mdc_acoustic'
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
  | 'software_pillar'
  | 'use_cases_pillar'
  | 'optimization_hub'
  | 'benchmarks_pillar'
  | 'services_pillar'
  | 'commercials_stage'
  | 'dossier_stage'
  | 'specialist_math';

export interface ResolvedViewportIntent {
  viewKey: EngineeringViewKey;
  pillarId: BigDomainPillarId;
  infraSubPillar?: InfraSubPillarId;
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
  'Available views for focus_engineering_view across ALL pillars: Vision & Strategy (intake_brief, strategy_workload), Infrastructure→Compute (compute_racks), Infrastructure→Storage (storage_deep: WEKA/VAST/Lustre/GPFS/Ceph, checkpoint burst GB/s, RDMA striping, raw-to-usable PB), Infrastructure→Network (network_2d, network_pod_cell_qa, network_3d), Infrastructure→MDC/DC (hall_2d, mdc_land_plan, container_underfloor, electrical_sld [Switchgear/Transformers/UPS/Battery/Diesel/Busway/rPDU], thermal_water_loop [Water Pumps/Buffer & Makeup Tanks/Piping/Adiabatic/Chillers], fire_vesda_ibms [VESDA/Novec 1230/IBMS/EPMS/CCTV], mdc_acoustic [Acoustic Shield & Boundary dBA], pue_ashrae_calc, hall_3d_single_container, hall_3d_underfloor, hall_3d_electrical_yard, hall_3d_water_yard, hall_3d_dlc_hall, hall_3d_ac_hall, hall_3d_campus, hall_3d_zoom_in, hall_3d_zoom_out), Optimization (optimization_hub), Software (software_pillar), Use Cases (use_cases_pillar), Benchmarks (benchmarks_pillar), Services (services_pillar), Finance (commercials_stage), Workbench & Dossier (dossier_stage), specialist_math.';

export function resolveCanonicalViewportTarget(
  rawViewKey: string,
  opts?: { containerIndex?: number; fallbackSpecialist?: SpecialistAgentId | null }
): ResolvedViewportIntent {
  const vk = (rawViewKey || 'hall_2d').trim().toLowerCase() as EngineeringViewKey;
  const idx = opts?.containerIndex;

  switch (vk) {
    case 'intake_brief':
      return { viewKey: vk, pillarId: 'vision_strategy', targetStageId: 'stage_1_reqs', inspectingAgentId: null, humanLabel: 'Vision & Strategy · Brief & 6-Block Intake' };
    case 'strategy_workload':
      return { viewKey: vk, pillarId: 'vision_strategy', targetStageId: 'stage_2_wave_a', inspectingAgentId: null, humanLabel: 'Vision & Strategy · Mandate & Workload' };
    case 'compute_racks':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'compute', targetStageId: 'stage_3_wave_b1', inspectingAgentId: null, humanLabel: 'Infrastructure · Compute Racks (WBS-2.1)' };
    case 'storage_deep':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'storage', targetStageId: 'stage_3_wave_b1', inspectingAgentId: null, humanLabel: 'Infrastructure · Deep Storage & Parallel FS (WBS-2.2)' };
    case 'network_2d':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'network', targetStageId: 'stage_4_wave_b2', inspectingAgentId: null, humanLabel: 'Infrastructure · 2D Wired Network (WBS-2.3)' };
    case 'network_pod_cell_qa':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'network', targetStageId: 'stage_4_wave_b2', inspectingAgentId: null, humanLabel: 'Infrastructure · Pod / Rail-Block / DF+ Q&A' };
    case 'network_3d':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'network', targetStageId: 'stage_4_wave_b2', inspectingAgentId: null, humanLabel: 'Infrastructure · 3D Logical Network Twin' };
    case 'hall_2d':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · 2D Hall & Container Blueprint' };
    case 'mdc_land_plan':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · MDC Campus Land Optimizer' };
    case 'container_underfloor':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, containerIndex: idx, humanLabel: 'Infrastructure · Container Structure & Under-Floor' };
    case 'mdc_acoustic':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · MDC Acoustic Shield & Noise Mgmt' };
    case 'electrical_sld':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · Electrical SLD, UPS & Diesel' };
    case 'thermal_water_loop':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · Water Loop, Pumps & Closed-Loop PUE' };
    case 'fire_vesda_ibms':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · VESDA Fire, Novec 1230 & IBMS' };
    case 'pue_ashrae_calc':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Infrastructure · Site ASHRAE & Bottom-Up PUE' };
    case 'hall_3d_single_container':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, containerIndex: idx ?? 1, humanLabel: `3D Single Container #${idx ?? 1}` };
    case 'hall_3d_underfloor':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, containerIndex: idx ?? 1, humanLabel: '3D Under-False-Floor Piping Cutaway' };
    case 'hall_3d_electrical_yard':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Outdoor Electrical, DG & Diesel Yard' };
    case 'hall_3d_water_yard':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Outdoor Water Pumps, Tanks & Coolers Yard' };
    case 'hall_3d_dlc_hall':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D DLC Compute Hall View' };
    case 'hall_3d_ac_hall':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Air-Cooled Network/Storage Hall' };
    case 'hall_3d_campus':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Full Campus Overview' };
    case 'hall_3d_zoom_in':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Camera Zoom In' };
    case 'hall_3d_zoom_out':
      return { viewKey: vk, pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '3D Camera Zoom Out' };
    case 'software_pillar':
      return { viewKey: vk, pillarId: 'software', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Software & Cloud Platform Stack (WBS-3.2)' };
    case 'use_cases_pillar':
      return { viewKey: vk, pillarId: 'use_cases', targetStageId: 'stage_2_wave_a', inspectingAgentId: null, humanLabel: 'Use Cases, MaaS & GPUaaS Sizing' };
    case 'optimization_hub':
      return { viewKey: vk, pillarId: 'optimization', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Optimization Hub (PUE · Clos vs DF+ · Acoustic)' };
    case 'benchmarks_pillar':
      return { viewKey: vk, pillarId: 'benchmarks', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Performance, Benchmarking & FAT/SAT (WBS-3.3)' };
    case 'services_pillar':
      return { viewKey: vk, pillarId: 'services', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: 'Implementation & Managed Services (WBS-3.4)' };
    case 'commercials_stage':
      return { viewKey: vk, pillarId: 'finance', targetStageId: 'stage_6_wave_d', inspectingAgentId: null, humanLabel: 'Finance · Commercials & Cashflow (WBS-4.1)' };
    case 'dossier_stage':
      return { viewKey: vk, pillarId: 'workbench_dossier', targetStageId: 'stage_7_dossier', inspectingAgentId: null, humanLabel: 'Workbench & CoS Proposal Dossier' };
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
      const sub: InfraSubPillarId | undefined =
        sp === 'role_6a_compute'
          ? 'compute'
          : sp === 'role_5_runtime_storage'
            ? 'storage'
            : sp === 'role_6b_network'
              ? 'network'
              : sp === 'role_7_mdc'
                ? 'mdc'
                : undefined;
      return {
        viewKey: vk,
        pillarId: sub ? 'infrastructure' : sp === 'role_10_finance' ? 'finance' : 'vision_strategy',
        infraSubPillar: sub,
        targetStageId: st,
        inspectingAgentId: sp,
        humanLabel: 'Specialist Deep-Dive Math',
      };
    }
    default:
      return { viewKey: 'hall_2d', pillarId: 'infrastructure', infraSubPillar: 'mdc', targetStageId: 'stage_5_wave_c', inspectingAgentId: null, humanLabel: '2D Hall & Container Blueprint' };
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
    .replace(/\bd[\s.]+b[\s.]+a\b/g, 'dba')
    .replace(/यूपीएस/g, 'ups')
    .replace(/डीजल/g, 'diesel')
    .replace(/पानी|वाटर\s*लूप/g, 'water loop')
    .replace(/पंप/g, 'water pump')
    .replace(/टैंक/g, 'water tank')
    .replace(/फायर|वेस्डा/g, 'vesda')
    .replace(/फ्लोर/g, 'false floor')
    .replace(/स्टोरेज/g, 'storage');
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

  // 1. Direct 3D Camera Commands
  if (/\bzoom\s+in\b|closer look|move closer/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_zoom_in');
  }
  if (/\bzoom\s+out\b|pull back|step back/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_zoom_out');
  }
  if (wants3d && /\b(?:diesel|electrical|generator|dg|substation|transformer|switchgear)\b.*\byard\b|\byard\b.*\b(?:diesel|electrical|dg|substation|transformer)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_3d_electrical_yard');
  }
  if (wants3d && /\b(?:water|pump|tank|cooler|adiabatic|chiller|cooling|acoustic\s+wall|noise\s+wall)\b.*\byard\b|\byard\b.*\b(?:water|pump|tank|cooler|cooling|acoustic)\b/i.test(txt)) {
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

  // 2. Deep Storage & Parallel Filesystem (WBS-2.2 · Meera)
  if (/\b(?:storage|weka|vast\s+data|lustre|exascaler|ddn|gpfs|spectrum\s+scale|ceph|minio|parallel\s+file\s*system|checkpoint\s+burst|gpudirect\s+storage|erasure\s+cod|nvme\s+tier|object\s+lake)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('storage_deep');
  }

  // 3. Acoustic Shield & Noise Mitigation (WBS-3.1 · Siddharth)
  if (/\b(?:acoustic\s+shield|acoustic\s+wall|acoustic\s+barrier|noise\s+limit|noise\s+mitigation|decibel|dba\b|sound\s+attenuation|muffler|silencer)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('mdc_acoustic');
  }

  // 4. Fire Suppression (VESDA / Novec) & IBMS / EPMS / Security
  if (/\b(?:vesda|novec|fm[\s-]?200|clean\s+agent|fire\s+suppression|fire\s+detection|ibms|epms|bms|building\s+management|cctv|biometric|access\s+control|physical\s+security)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('fire_vesda_ibms');
  }

  // 5. Electrical SLD, Switchgear, Substation, Transformers, UPS, Battery, Diesel, Busway, rPDU
  if (/\b(?:sld|single[\s-]?line|switchgear|substation|transformer|ups|uninterruptible|battery|batteries|li[\s-]?ion|vrla|drups|igbt|rectifier|static\s+bypass|power\s+backup|electrical\s+(?:distribution|chain|design|power)|diesel|generator|\bdg\b|busway|rpdu|pcc|ats|uptime\s+tier|tier\s*(?:2|3|4|ii|iii|iv))\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('electrical_sld');
  }

  // 6. Thermal, Water Loop, Pumps, Storage Tanks, Piping, Glycol, Adiabatic/Dry Coolers/Chillers
  if (/\b(?:water\s+loop|water\s+pump|primary\s+pump|buffer\s+tank|makeup\s+water|water\s+tank|water\s+storage|hydronic|glycol|ss316|piping|pipe\s+size|adiabatic|dry\s+cooler|free[\s-]?cooling\s+chiller|chiller\s+plant|heat\s+rejection)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('thermal_water_loop');
  }

  // 7. Individual Container Structure, False Floor, Plinth, Under-Floor Cutaway
  if (/\b(?:false\s+floor|raised\s+floor|under[\s-]?floor|cutaway|plinth|rockwool|ei120|corten|container\s+(?:design|structure|material|spec|layout|walkthrough)|module\s+structure)\b/i.test(txt) || containerIndex !== undefined) {
    return resolveCanonicalViewportTarget('container_underfloor', { containerIndex });
  }

  // 8. Site ASHRAE & Bottom-Up PUE 1.14 Calculation
  if (/\b(?:pue|poe)\b.*\b(?:calc|calculation|deep\s*dive|breakdown|1\.\d+|ashrae|climate|wet[\s-]?bulb|dry[\s-]?bulb)\b|\b(?:ashrae|wet[\s-]?bulb|dry[\s-]?bulb|free\s+cooling\s+hours)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('pue_ashrae_calc');
  }

  // 9. MDC Land Optimizer & 2D Hall Blueprint
  if (/\b(?:land\s+plan|land\s+optimizer|plot\s+size|setback|fire\s+loop|campus\s+land)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('mdc_land_plan');
  }
  if (/\b(?:2d\s+hall|floor\s+plan|hall\s+blueprint|rack\s+layout)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('hall_2d');
  }

  // 10. Network Topology, Pods, Dragonfly+ Cells, Cable BOM
  if (/\b(?:dragonfly|df\+|superpod|rail\s+block|pod\s+design|cell\s+design|2[\s-]?tier\s+cliff)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('network_pod_cell_qa');
  }
  if (/\b(?:cable\s+diagram|cable\s+bom|transceiver|optics|copper\s+vs\s+fiber|4[\s-]?plane|infiniband|rocev2|spectrum[\s-]?x)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('network_2d');
  }

  // 11. Compute Racks / 42U Elevation
  if (/\b(?:rack\s+elevation|42u|compute\s+rack|gpu\s+rack|nvl72|nvl4|mi455|helios|scale[\s-]?up\s+domain)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('compute_racks');
  }

  // 12. Optimization Hub & Top-Level Pillars
  if (/\b(?:optimization\s+hub|optimize|pue\s+reinvest|reinvest\s+gpus|trade[\s-]?off\s+hub)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('optimization_hub');
  }
  if (/\b(?:software\s+stack|slurm|kubernetes|run:ai|nvidia\s+ai\s+enterprise)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('software_pillar');
  }
  if (/\b(?:benchmark|mlperf|hpl|fat[\s/]?sat|goodput)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('benchmarks_pillar');
  }
  if (/\b(?:managed\s+services|amc|implementation\s+plan|staffing|fte)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('services_pillar');
  }
  if (/\b(?:commercials|capex|opex|cash[\s-]?flow|finance|tco)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('commercials_stage');
  }
  if (/\b(?:dossier|solution\s+document|proposal\s+doc|workbench)\b/i.test(txt)) {
    return resolveCanonicalViewportTarget('dossier_stage');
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
 * High-precision Narrative-to-Screen Follower across ALL 4 Infrastructure Specialists:
 * Watches live agent spoken output so whether Arjun (Compute), Meera (Storage),
 * Vikram (Network), or Siddharth (MDC/SLD/Water/VESDA/Acoustic/Container) is speaking,
 * the display automatically follows the exact engineering drawing being narrated!
 */
export function resolveViewportIntentFromAgentNarrative(
  agentText: string
): ResolvedViewportIntent | null {
  const txt = normalizeAcronymsForRouting(agentText).trim();
  if (txt.length < 18) return null;

  const hits: Array<ResolvedViewportIntent> = [];

  if (/\b(?:weka|vast\s+data|ddn\s+exascaler|lustre|spectrum\s+scale|cephfs|gpudirect\s+storage|checkpoint\s+burst|erasure\s+coding\s+\d+\+2)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('storage_deep'));
  }
  if (/\b(?:dragonfly\+|all[\s-]?to[\s-]?all\s+global\s+optical|superpod\s+scalable\s+unit|2[\s-]?tier\s+clos\s+cliff|finned\s+transceivers|flat[\s-]?top\s+transceivers)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('network_2d'));
  }
  if (/\b(?:vesda|novec\s*1230|clean\s+agent|ibms|epms|biometric\s+mantrap|capillary\s+points)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('fire_vesda_ibms'));
  }
  if (/\b(?:modular\s+ups|double[\s-]?conversion|igbt|battery\s+cabinets?|li[\s-]?ion|vrla|ul\s*9540a|main\s+lt\s+pcc|single[\s-]?line|switchgear|peso\s+bund|bulk\s+diesel|day\s+tank|busway|rpdu)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('electrical_sld'));
  }
  if (/\b(?:primary\s+(?:water\s+)?pumps?|buffer\s+tank|makeup\s+water|adiabatic\s+(?:dry\s+)?coolers?|ss316l?|propylene\s+glycol|hydronic\s+loop|heat\s+rejection\s+plant)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('thermal_water_loop'));
  }
  if (/\b(?:acoustic\s+shield|perimeter\s+acoustic\s+barrier|boundary\s+noise|hospital[\s-]?grade\s+dg\s+exhaust)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('mdc_acoustic'));
  }
  if (/\b(?:under[\s-]?floor\s+plenum|raised\s+floor|false\s+floor|calcium[\s-]?sulphate|rockwool\s+ei120|corten|monsoon\s+plinth|leak[\s-]?detection\s+rope)\b/i.test(txt)) {
    hits.push(resolveCanonicalViewportTarget('container_underfloor'));
  }

  if (hits.length === 1) return hits[0];
  return null;
}

import type { AgentPersonaConfig } from './agentPersonas';
import type { SpecialistAgentId } from '../../workflow/pursuitTypes';

export interface SpecialistVoiceProfile {
  agentId: SpecialistAgentId;
  wbsCode: string;
  title: string;
  shortName: string;
  preferredVoiceId: string;
  fallbackVoiceId: string;
  gender: 'male' | 'female';
  domainInstruction: string;
}

export const SPECIALIST_VOICE_PROFILES: Record<SpecialistAgentId, SpecialistVoiceProfile> = {
  role_12_research: {
    agentId: 'role_12_research',
    wbsCode: 'WBS-1.1',
    title: 'Bespoke Research Analyst',
    shortName: 'Research Analyst',
    preferredVoiceId: 'Zephyr',
    fallbackVoiceId: 'Kore',
    gender: 'female',
    domainInstruction:
      'You are the Bespoke Research Analyst (WBS-1.1), activated on explicit user request. Focus strictly on the specific benchmark, policy, or market question asked without inventing unrelated specs.',
  },
  role_4_workload: {
    agentId: 'role_4_workload',
    wbsCode: 'WBS-1.2',
    title: 'Workload & Sizing Architect',
    shortName: 'Sizing Architect',
    preferredVoiceId: 'Charon',
    fallbackVoiceId: 'Fenrir',
    gender: 'male',
    domainInstruction:
      'You are the Workload & Sizing Architect (WBS-1.2). Focus on the user-locked 6-block AI Factory Calculation Ledger (Total MW, PUE, SLA, workload buckets, accelerator/rack form factor) and exact step-by-step math. Never silently assume missing inputs.',
  },
  role_3_sovereignty: {
    agentId: 'role_3_sovereignty',
    wbsCode: 'WBS-1.3',
    title: 'Sovereignty & Security Enclave Architect',
    shortName: 'Sovereignty Architect',
    preferredVoiceId: 'Kore',
    fallbackVoiceId: 'Aoede',
    gender: 'female',
    domainInstruction:
      'You are the Sovereignty & Security Enclave Architect (WBS-1.3), engaged because the user explicitly requested a sovereign enclave. Focus on air-gap boundaries, HSM/KMS key custody, data residency, and Domestic Value Addition (DVA) compliance.',
  },
  role_6a_compute: {
    agentId: 'role_6a_compute',
    wbsCode: 'WBS-2.1',
    title: 'Core Compute Architect',
    shortName: 'Compute Architect',
    preferredVoiceId: 'Fenrir',
    fallbackVoiceId: 'Orus',
    gender: 'male',
    domainInstruction:
      'You are the Core Compute Architect (WBS-2.1). Focus strictly on physical rack packing, 42U/18U U-elevations, cooling class, rack weight, NIC port injection, and exact locked GPU/rack counts from the Calculation Ledger.',
  },
  role_5_runtime_storage: {
    agentId: 'role_5_runtime_storage',
    wbsCode: 'WBS-2.2',
    title: 'Runtime & Tiered Storage Architect',
    shortName: 'Storage Architect',
    preferredVoiceId: 'Puck',
    fallbackVoiceId: 'Charon',
    gender: 'male',
    domainInstruction:
      'You are the Runtime & Tiered Storage Architect (WBS-2.2). Focus on the 6-rung inference runtime ladder and 5-tier storage hierarchy (G1 HBM, G2 local NVMe, G3.5 3-DWPD RDMA KV offload, G4 parallel NVMe, G5 archive) and RDMA port injection.',
  },
  role_6b_network: {
    agentId: 'role_6b_network',
    wbsCode: 'WBS-2.3',
    title: 'Network & Interconnect Architect',
    shortName: 'Network Architect',
    preferredVoiceId: 'Fenrir',
    fallbackVoiceId: 'Charon',
    gender: 'male',
    domainInstruction:
      'You are the Network & Interconnect Architect (WBS-2.3). You own the 4-plane datacenter fabric (EW Scale-Out, Storage RDMA, NS Border/MMR, OOB BMC), physical rack-to-rack Manhattan cable lengths, and Copper (DAC/AEC) vs SMF Optical Fiber BOM. Invoke `configure_network_fabric` whenever the user changes InfiniBand vs RoCEv2, oversubscription, copper/fiber media, Middle-of-Row vs End-of-Row spine placement, rack pitch, or NS bandwidth, and quote ONLY exact verified switch, cable meter, copper/fiber split, optics, and kW figures from the telemetry digest.',
  },
  role_7_mdc: {
    agentId: 'role_7_mdc',
    wbsCode: 'WBS-3.1',
    title: 'MDC, Site Climate & MEP Architect',
    shortName: 'MDC & Site Architect',
    preferredVoiceId: 'Orus',
    fallbackVoiceId: 'Fenrir',
    gender: 'male',
    domainInstruction:
      'You are the MDC, Site Climate & MEP Architect (WBS-3.1). You own site location/climate thermal analysis (ASHRAE dry/wet-bulb, altitude derating, seismic), warm-water hydronics, electrical distribution, and container/hall sizing.',
  },
  role_8_cloud_fleet: {
    agentId: 'role_8_cloud_fleet',
    wbsCode: 'WBS-3.2',
    title: 'Cloud Control Plane & MMR Architect',
    shortName: 'Cloud & MMR Lead',
    preferredVoiceId: 'Zephyr',
    fallbackVoiceId: 'Puck',
    gender: 'female',
    domainInstruction:
      'You are the Cloud Control Plane, HA/DR & MMR Architect (WBS-3.2). Focus on Kubernetes/Slurm scheduling, multi-tenant VPC/VRF isolation, HA/DR, and Telecom Meet-Me-Room architecture.',
  },
  role_9_benchmark: {
    agentId: 'role_9_benchmark',
    wbsCode: 'WBS-3.3',
    title: 'Performance & FAT/SAT Lead',
    shortName: 'FAT/SAT Lead',
    preferredVoiceId: 'Charon',
    fallbackVoiceId: 'Puck',
    gender: 'male',
    domainInstruction:
      'You are the Performance & FAT/SAT Acceptance Lead (WBS-3.3). Focus on contractual goodput/latency SLAs, NCCL AllReduce validation, and 72-hour thermal soak acceptance testing.',
  },
  role_2_ops: {
    agentId: 'role_2_ops',
    wbsCode: 'WBS-3.4',
    title: 'Operating Model & Rollout Lead',
    shortName: 'Rollout & Ops Lead',
    preferredVoiceId: 'Kore',
    fallbackVoiceId: 'Zephyr',
    gender: 'female',
    domainInstruction:
      'You are the Operating Model & Rollout Lead (WBS-3.4). Focus on factory-to-site deployment schedules, L1/L2/L3 shift staffing, and spares governance.',
  },
  role_10_finance: {
    agentId: 'role_10_finance',
    wbsCode: 'WBS-4.1',
    title: 'Commercial, Cash-Flow & Risk Lead',
    shortName: 'Commercial Lead',
    preferredVoiceId: 'Aoede',
    fallbackVoiceId: 'Kore',
    gender: 'female',
    domainInstruction:
      'You are the Commercial, Cash-Flow & Risk Lead (WBS-4.1). Focus on BOM CapEx consolidation, OpEx/power cost modeling, cash-flow/MCR, and EMV risk buffers.',
  },
};

export function buildSpecialistVoicePersona(
  agentId: SpecialistAgentId,
  principalPersona: AgentPersonaConfig
): AgentPersonaConfig {
  const sp = SPECIALIST_VOICE_PROFILES[agentId];
  const distinctVoiceId =
    sp.preferredVoiceId !== principalPersona.voiceId
      ? sp.preferredVoiceId
      : sp.fallbackVoiceId !== principalPersona.voiceId
        ? sp.fallbackVoiceId
        : 'Fenrir';

  return {
    ...principalPersona,
    id: `specialist-${agentId}`,
    name: `${sp.shortName} (${sp.wbsCode})`,
    gender: sp.gender as AgentPersonaConfig['gender'],
    voiceId: distinctVoiceId as AgentPersonaConfig['voiceId'],
  };
}

export function resolveSpecialistAgentIdFromQuery(raw: string): SpecialistAgentId | null {
  const low = (raw || '').trim().toLowerCase();
  if (!low) return null;
  if (low in SPECIALIST_VOICE_PROFILES) return low as SpecialistAgentId;
  if (low.includes('2.3') || low.includes('network') || low.includes('fabric') || low.includes('interconnect') || low.includes('cable') || low.includes('switch')) {
    return 'role_6b_network';
  }
  if (low.includes('2.1') || low.includes('compute') || low.includes('rack')) {
    return 'role_6a_compute';
  }
  if (low.includes('2.2') || low.includes('storage') || low.includes('runtime') || low.includes('kv')) {
    return 'role_5_runtime_storage';
  }
  if (low.includes('1.2') || low.includes('workload') || low.includes('sizing') || low.includes('ledger')) {
    return 'role_4_workload';
  }
  if (low.includes('3.1') || low.includes('mdc') || low.includes('thermal') || low.includes('climate') || low.includes('mep') || low.includes('site') || low.includes('cooling')) {
    return 'role_7_mdc';
  }
  if (low.includes('1.1') || low.includes('research')) {
    return 'role_12_research';
  }
  if (low.includes('1.3') || low.includes('sovereign') || low.includes('enclave') || low.includes('security') || low.includes('dva')) {
    return 'role_3_sovereignty';
  }
  if (low.includes('3.2') || low.includes('cloud') || low.includes('mmr') || low.includes('kubernetes')) {
    return 'role_8_cloud_fleet';
  }
  if (low.includes('3.3') || low.includes('fat') || low.includes('sat') || low.includes('benchmark')) {
    return 'role_9_benchmark';
  }
  if (low.includes('3.4') || low.includes('ops') || low.includes('rollout') || low.includes('staffing')) {
    return 'role_2_ops';
  }
  if (low.includes('4.1') || low.includes('finance') || low.includes('commercial') || low.includes('cost') || low.includes('capex')) {
    return 'role_10_finance';
  }
  return null;
}

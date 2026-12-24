import type { DealViewMode } from '../types/anchorProject';
import {
  applyExplicitAssumptionsForMissing,
  createEmptyIntakeLedger,
  evaluateCalculationLedger,
  mergeIntakeLedgerPatch,
  type IntakeFieldKey,
  type IntakeLedgerPatch,
} from './calculationLedger';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  type NetworkFabricDesignInput,
} from './networkFabricEngine';
import {
  autoArrangeFacilityRacks,
  createDefaultPhysicalFacilityModel,
  evaluatePhysicalFacility,
  type PhysicalFacilityModel,
} from './physicalFacilityModel';
import { getPlaybookRuleValue, type AnchorPlaybookSet } from './playbooksEngine';
import {
  createDefaultSiteMdcInput,
  evaluateSiteThermalAndPue,
  type SiteMdcDesignInput,
} from './siteGeographyAshraeEngine';
import {
  evaluateStrategyWorkloadPhysics,
  type StrategyWorkloadInput,
} from './strategyWorkloadEngine';
import { extractIntakeLedgerPatchFromUtterance, extractPhysicsPatchFromUtterance } from './voiceTelemetryDigest';
import type {
  AgentComponentOutput,
  AgentRuntimeState,
  AgentSpecDefinition,
  AgentWaveId,
  DesignSyncMode,
  ImpactBlastRadiusReport,
  PursuitBranchPayload,
  PursuitCheckpointDiff,
  PursuitCheckpointSnapshot,
  PursuitWorkspaceState,
  SpecialistAgentId,
  StagedChangeProposal,
  SystemSyncRagStatus,
  UpstreamHandoffDigest,
} from './pursuitTypes';

let _pursuitEngineUidSeq = 0;
function nextPursuitUid(prefix: string, suffix?: string): string {
  _pursuitEngineUidSeq += 1;
  return suffix
    ? `${prefix}-${Date.now()}-${_pursuitEngineUidSeq}-${suffix}`
    : `${prefix}-${Date.now()}-${_pursuitEngineUidSeq}`;
}

export const AGENT_DAG_SPECS: AgentSpecDefinition[] = [
  {
    agentId: 'role_12_research',
    roleLabel: 'Bespoke Research Analyst',
    shortTitle: 'Bespoke Research (On-Demand)',
    wbsCode: 'WBS-1.1',
    wave: 'wave_a',
    waveLabel: 'Wave A · Sizing & Optional Intake',
    dependsOn: [],
    responsibilitySummary:
      'On-demand analyst triggered only when the user requests bespoke market, benchmark, or policy research.',
    phaseBTargetBrief:
      'On-demand custom research briefs, sector benchmarks, and policy citations when explicitly requested.',
    optionalSpecialist: true,
    optInHint:
      'Dormant by default — activate only when you want bespoke external research. (Site climate & thermal analysis is handled by WBS-3.1 MDC.)',
  },
  {
    agentId: 'role_4_workload',
    roleLabel: 'Workload & Sizing Architect',
    shortTitle: 'AI Factory Sizing & Calculation Ledger',
    wbsCode: 'WBS-1.2',
    wave: 'wave_a',
    waveLabel: 'Wave A · Sizing & Optional Intake',
    dependsOn: [],
    responsibilitySummary:
      'Owns the zero-assumption 6-block AI Factory Calculation Ledger (Total MW, PUE, SLA, workload buckets, rack/GPU form factor).',
    phaseBTargetBrief:
      'Live Step-by-Step Calculation Ledger & Model Selector (zero hidden assumptions).',
  },
  {
    agentId: 'role_3_sovereignty',
    roleLabel: 'Sovereignty & Security Enclave Architect',
    shortTitle: 'Sovereignty & Enclaves (Opt-In)',
    wbsCode: 'WBS-1.3',
    wave: 'wave_a',
    waveLabel: 'Wave A · Sizing & Optional Intake',
    dependsOn: [],
    responsibilitySummary:
      'Opt-in architect engaged only when the user explicitly requests sovereign enclaves, air-gap boundaries, HSM/KMS, or DVA compliance.',
    phaseBTargetBrief:
      'Enclave trust zones, air-gap diodes, HSM/KMS custody, and Domestic Value Addition (DVA) checklist.',
    optionalSpecialist: true,
    optInHint:
      'Not applicable on standard commercial AI Factories — activate explicitly if this pursuit requires a sovereign enclave or air-gap posture.',
  },
  {
    agentId: 'role_6a_compute',
    roleLabel: 'Core Compute Architect',
    shortTitle: 'Core Compute & Accelerators',
    wbsCode: 'WBS-2.1',
    wave: 'wave_b1',
    waveLabel: 'Wave B1 · Compute & Storage Core',
    dependsOn: ['role_4_workload', 'role_3_sovereignty'],
    responsibilitySummary:
      'Translates locked rack/GPU counts into physical 42U/18U rack packing, U-elevations, cooling class, weight, and NIC ports.',
    phaseBTargetBrief:
      'Live Phase B2 rack packing, U-elevation blueprint, kW, point-load kg, and NIC port handoff.',
  },
  {
    agentId: 'role_5_runtime_storage',
    roleLabel: 'Runtime & Tiered Storage Architect',
    shortTitle: 'Runtime Stack & 5-Tier Storage',
    wbsCode: 'WBS-2.2',
    wave: 'wave_b1',
    waveLabel: 'Wave B1 · Compute & Storage Core',
    dependsOn: ['role_4_workload', 'role_3_sovereignty'],
    responsibilitySummary:
      'Sizes the 6-rung inference runtime ladder and 5-tier storage hierarchy (G1 HBM through G5 archive) with RDMA port injection.',
    phaseBTargetBrief:
      'Live Phase B2 6-rung runtime ladder, 3-DWPD G3.5 KV offload, G4 parallel NVMe, and RDMA port injection.',
  },
  {
    agentId: 'role_6b_network',
    roleLabel: 'Network & Interconnect Architect',
    shortTitle: '4-Plane Fabric, Cable Diagram & Optics BOM',
    wbsCode: 'WBS-2.3',
    wave: 'wave_b2',
    waveLabel: 'Wave B2 · Interconnect & Cabling',
    dependsOn: ['role_6a_compute', 'role_5_runtime_storage'],
    responsibilitySummary:
      'Engineers 4-plane datacenter fabric (EW, Storage RDMA, NS Border/MMR, OOB BMC), full rack-to-rack cable diagram, Manhattan cable lengths, and Copper vs Fiber BOM.',
    phaseBTargetBrief:
      'Live Phase B3 4-Plane Leaf-Spine switch math, full rack/node cable diagram, Copper (DAC/AEC) vs Fiber split, cable lengths & pricing-ready BOM.',
  },
  {
    agentId: 'role_7_mdc',
    roleLabel: 'MDC, Site Climate & MEP Architect',
    shortTitle: 'MDC, Site Climate, Thermal & Civil',
    wbsCode: 'WBS-3.1',
    wave: 'wave_c',
    waveLabel: 'Wave C · Facility, Cloud & Delivery',
    dependsOn: ['role_6a_compute', 'role_5_runtime_storage', 'role_6b_network'],
    responsibilitySummary:
      'Owns site location & climate analysis (ASHRAE dry/wet-bulb, altitude, seismic), MDC/hall layout, warm-water hydronics, UPS/HT electrical, and 3D cutaway.',
    phaseBTargetBrief:
      'Phase B4 Site climate thermal profile, hydronic LPM/CDU loop, electrical SLD, civil plinths & Three.js 3D cutaway.',
  },
  {
    agentId: 'role_8_cloud_fleet',
    roleLabel: 'Cloud Control Plane & MMR Architect',
    shortTitle: 'Control Plane, HA/DR & MMR',
    wbsCode: 'WBS-3.2',
    wave: 'wave_c',
    waveLabel: 'Wave C · Facility, Cloud & Delivery',
    dependsOn: ['role_6a_compute', 'role_6b_network', 'role_3_sovereignty'],
    responsibilitySummary:
      'Architects Kubernetes/Slurm/edge GitOps control plane, multi-tenant isolation, HA/DR, and Telecom Meet-Me-Room (MMR).',
    phaseBTargetBrief:
      'Tenant VRF/PKey isolation, store-and-forward edge GitOps sync, carrier MMR demarcation & firewall BOM.',
  },
  {
    agentId: 'role_9_benchmark',
    roleLabel: 'Performance & FAT/SAT Lead',
    shortTitle: 'SLAs, Burn-In & FAT/SAT Gates',
    wbsCode: 'WBS-3.3',
    wave: 'wave_c',
    waveLabel: 'Wave C · Facility, Cloud & Delivery',
    dependsOn: ['role_4_workload', 'role_6a_compute', 'role_6b_network'],
    responsibilitySummary:
      'Establishes contractual latency/goodput floors, factory & site acceptance test protocols, and 72h thermal soak validation.',
    phaseBTargetBrief:
      'Contractual FAT/SAT test matrix, NCCL/MLPerf/p99 jitter thresholds, and acceptance milestone gates.',
  },
  {
    agentId: 'role_2_ops',
    roleLabel: 'Operating Model & Rollout Lead',
    shortTitle: 'Rollout, Staffing & Sustainment',
    wbsCode: 'WBS-3.4',
    wave: 'wave_c',
    waveLabel: 'Wave C · Facility, Cloud & Delivery',
    dependsOn: ['role_12_research', 'role_6a_compute', 'role_3_sovereignty'],
    responsibilitySummary:
      'Plans factory-to-site deployment schedule, L1/L2/L3 resident or depot spares model, and operational governance.',
    phaseBTargetBrief:
      'Critical-path rollout schedule, regional depot spares stocking, and multi-year sustainment staffing.',
  },
  {
    agentId: 'role_10_finance',
    roleLabel: 'Commercial, Cash-Flow & Risk Lead',
    shortTitle: 'Commercials, MCR & Risk Posture',
    wbsCode: 'WBS-4.1',
    wave: 'wave_d',
    waveLabel: 'Wave D · Consolidated Commercials',
    dependsOn: [
      'role_6a_compute',
      'role_5_runtime_storage',
      'role_6b_network',
      'role_7_mdc',
      'role_8_cloud_fleet',
      'role_9_benchmark',
      'role_2_ops',
    ],
    responsibilitySummary:
      'Consolidates full hardware/cabling/MEP/services BOM, multi-currency pricing, cash-flow/MCR, BGs, IFRS 15, and EMV risk.',
    phaseBTargetBrief:
      '3-currency BOM roll-up, 0-84M MCR cash trough, EMD/ABG/PBG/WBG lifecycle, IFRS 15, and EMV risk %.',
  },
];

export function getAgentSpec(agentId: SpecialistAgentId): AgentSpecDefinition {
  const found = AGENT_DAG_SPECS.find((s) => s.agentId === agentId);
  if (!found) {
    throw new Error(`Unknown specialist agentId: ${agentId}`);
  }
  return found;
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function bumpMinorVersionTag(vTag: string): string {
  const m = vTag.match(/^(.*v)(\d+)\.(\d+)(.*)$/i);
  if (!m) return `${vTag}.1`;
  return `${m[1]}${m[2]}.${Number(m[3]) + 1}${m[4]}`;
}

export function createEmptyAgentRuntimeMap(): Record<SpecialistAgentId, AgentRuntimeState> {
  const map = {} as Record<SpecialistAgentId, AgentRuntimeState>;
  for (let i = 0; i < AGENT_DAG_SPECS.length; i++) {
    const spec = AGENT_DAG_SPECS[i];
    map[spec.agentId] = {
      agentId: spec.agentId,
      status: spec.optionalSpecialist ? 'dormant_opt_in' : 'listening',
      staleReason: null,
      conflictDetail: null,
      memory: {
        agentId: spec.agentId,
        wbsCode: spec.wbsCode,
        componentName: spec.shortTitle,
        dependsOn: [...spec.dependsOn],
        assignedReqIds: [],
        injectedRequirements: [],
        upstreamInputsReceived: [],
        reworkDirective: null,
        lastInjectedAt: null,
      },
      output: null,
    };
  }
  return map;
}

export function getTransitiveDependentAgents(
  seedAgents: SpecialistAgentId[]
): SpecialistAgentId[] {
  const impacted = new Set<SpecialistAgentId>(seedAgents);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < AGENT_DAG_SPECS.length; i++) {
      const spec = AGENT_DAG_SPECS[i];
      if (impacted.has(spec.agentId)) continue;
      if (spec.dependsOn.some((dep) => impacted.has(dep))) {
        impacted.add(spec.agentId);
        changed = true;
      }
    }
  }
  return AGENT_DAG_SPECS.filter((s) => impacted.has(s.agentId)).map((s) => s.agentId);
}

export function syncRequirementsIntoAgentMemory(
  branch: PursuitBranchPayload
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();

  for (let i = 0; i < AGENT_DAG_SPECS.length; i++) {
    const spec = AGENT_DAG_SPECS[i];
    const matchingReqs = next.requirements.filter((r) =>
      r.assignedAgentIds.includes(spec.agentId)
    );
    const agentState = next.agents[spec.agentId];
    agentState.memory = {
      ...agentState.memory,
      wbsCode: spec.wbsCode,
      componentName: spec.shortTitle,
      dependsOn: [...spec.dependsOn],
      assignedReqIds: matchingReqs.map((r) => r.reqId),
      injectedRequirements: matchingReqs.map((r) => ({
        reqId: r.reqId,
        version: r.version,
        title: r.title,
        targetMetric: r.targetMetric,
        statement: r.statement,
        provenance: r.provenance,
      })),
      lastInjectedAt: now,
    };
  }
  return next;
}

export function freezeRequirementsAndInjectMemory(
  branch: PursuitBranchPayload,
  allowProvisionalAssumptions = true
): PursuitBranchPayload {
  let next = deepClone(branch);
  const now = new Date().toISOString();

  let assumedCount = 0;
  next.requirements = next.requirements.map((r) => {
    if (r.provenance === 'open_clarification') {
      if (allowProvisionalAssumptions) {
        assumedCount++;
        return {
          ...r,
          provenance: 'provisional_assumed',
          updatedAt: now,
          lastChangeNote: 'Marked Provisional Assumption to unblock Wave A design pass',
        };
      }
    }
    return r;
  });

  next.provisionalMomentumMode = assumedCount > 0;
  next.stageStatus = 'req_frozen';
  next = syncRequirementsIntoAgentMemory(next);

  const enabledOpt = new Set(next.enabledOptionalSpecialists || []);
  for (let i = 0; i < AGENT_DAG_SPECS.length; i++) {
    const spec = AGENT_DAG_SPECS[i];
    const st = next.agents[spec.agentId];
    if (spec.optionalSpecialist && !enabledOpt.has(spec.agentId)) {
      st.status = 'dormant_opt_in';
      st.output = null;
      st.staleReason = null;
      st.conflictDetail = null;
      continue;
    }
    if (spec.dependsOn.length === 0) {
      st.status = assumedCount > 0 ? 'assumed' : 'running';
    } else {
      st.status = 'waiting_prereq';
    }
    st.staleReason = null;
    st.conflictDetail = null;
  }

  next.commentary.push({
    id: nextPursuitUid('cm', 'freeze'),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'agent_handoff',
    fromActor: 'Principal System Architect',
    toActor: 'All 11 Specialist Agents (Scoped Memory)',
    message:
      assumedCount > 0
        ? `Decomposed Strategy (${next.strategy.versionTag}) into ${next.requirements.length} itemized requirements (${assumedCount} flagged PROVISIONAL ASSUMED) and injected WBS memory packets. Wave A (Research, Workload Physics, Sovereignty) is unblocked immediately; Waves B1, B2, C, and D are holding on upstream prerequisites.`
        : `Requirements frozen (${next.reqSetVersionTag} · ${next.requirements.length} confirmed items). Injected Functional/Technical WBS into each specialist agent's memory. Wave A is starting now; downstream waves are gated on prerequisites.`,
    relatedReqIds: next.requirements.map((r) => r.reqId),
  });

  next.changeLog.unshift({
    id: nextPursuitUid('cl', 'freeze'),
    versionTag: next.pursuitVersionTag,
    timestamp: now,
    layer: 'lifecycle',
    summary: `Requirements locked (${next.reqSetVersionTag}) & WBS memory injected across 11 specialist tracks.`,
    impactedAgents: AGENT_DAG_SPECS.map((s) => s.agentId),
    author: 'Principal System Architect',
  });

  return next;
}

function buildPhaseAPlaceholderOutput(
  spec: AgentSpecDefinition,
  branch: PursuitBranchPayload,
  upstreamDigests: UpstreamHandoffDigest[],
  outputVersionNum: number
): AgentComponentOutput {
  const now = new Date().toISOString();
  const strat = branch.strategy;
  const mem = branch.agents[spec.agentId].memory;
  const isMobileEdge =
    strat.spatialTopology === 'mobile_relocatable_fleet' ||
    strat.spatialTopology === 'distributed_fixed_containers' ||
    strat.workloadRegime === 'classical_ml_realtime';
  const isAif =
    strat.workloadRegime === 'multi_tenant_aas' ||
    strat.sizingDirection === 'top_down_envelope';

  const reqVerMap: Record<string, number> = {};
  mem.injectedRequirements.forEach((r) => {
    reqVerMap[r.reqId] = r.version;
  });

  const upVerMap: Record<string, string> = {};
  upstreamDigests.forEach((u) => {
    upVerMap[u.fromAgentId] = u.fromOutputVersion;
  });

  const outVer = `OUT-v1.${outputVersionNum}`;
  const reqSummaryMetric =
    mem.injectedRequirements[0]?.targetMetric || strat.deploymentFootprintLabel;

  const regimeFocus = isMobileEdge
    ? 'Deterministic Sub-ms Classical ML / Rugged Fleet Pod Lens'
    : isAif
      ? 'Multi-Tenant aaS Pod & MW Envelope Yield Lens'
      : 'Sovereign Use-Case & Model Selector Lens';

  const downstreamDependents = AGENT_DAG_SPECS.filter((s) =>
    s.dependsOn.includes(spec.agentId)
  ).map((s) => s.shortTitle);

  const hasAssumed = mem.injectedRequirements.some(
    (r) => r.provenance === 'provisional_assumed' || r.provenance === 'open_clarification'
  );

  if (spec.agentId === 'role_4_workload' && branch.intakeLedger) {
    const ledgerEval = evaluateCalculationLedger(branch.intakeLedger);
    if (ledgerEval.gateStatus === 'calculated' && ledgerEval.computed) {
      const c = ledgerEval.computed;
      return {
        agentId: spec.agentId,
        outputVersionTag: outVer,
        basedOnStrategyVersion: strat.versionTag,
        basedOnReqSetVersion: branch.reqSetVersionTag,
        basedOnReqVersions: reqVerMap,
        basedOnUpstreamVersions: upVerMap,
        publishedAt: now,
        macro: {
          headline: `${branch.intakeLedger.totalFacilityMw} MW @ ${branch.intakeLedger.locationCity || 'Site'} → ${c.wholeRacks} Racks · ${c.totalGpus.toLocaleString()} ${branch.intakeLedger.acceleratorLabel || 'GPUs'}`,
          kpis: [
            {
              label: 'NET USABLE IT',
              value: `${c.netUsableItMw} MW (${c.netUsableItKw.toLocaleString()} kW)`,
              tag: 'CONFIRMED',
            },
            {
              label: 'RACKS & GPUs',
              value: `${c.wholeRacks} Racks · ${c.totalGpus.toLocaleString()} GPUs`,
              tag: 'CONFIRMED',
            },
            {
              label: 'HEADROOM & PUE',
              value: `${c.unallocatedComputeHeadroomKw} kW Free · PUE ${c.effectivePueRatio}`,
              tag: 'CONFIRMED',
            },
          ],
          primaryTradeOffPlaceholder: `Strict user-locked calculation: ${branch.intakeLedger.totalFacilityMw} MW total → PUE ${c.effectivePueRatio} → -${branch.intakeLedger.slaAllowancePct ?? 0}% SLA → ${c.wholeRacks} racks of ${c.gpusPerRack} GPUs @ ${c.kwPerRack} kW/rack.`,
          openCustomerInput: ledgerEval.bucketsBalanced
            ? 'All 6 AI Factory building blocks confirmed and locked.'
            : `Workload buckets currently sum to ${ledgerEval.bucketsTotalPct}% — confirm remaining allocation.`,
          downstreamInterfaceSummary: `Hands locked ${c.wholeRacks} racks (${c.totalGpus} GPUs, ${c.actualComputeKwConsumed} kW, Site: ${branch.intakeLedger.locationCity || 'TBD'}) directly to Wave B1 Compute & Wave C MDC Thermal.`,
        },
        deepDive: {
          architectureVisualSlotTitle: `Auditable Step-by-Step Calculation Ledger (${c.steps.length} Steps)`,
          architectureLoremPlaceholder: c.steps
            .map((s) => `Step ${s.stepNumber} — ${s.title}\n  Formula: ${s.formulaDisplay}\n  Result:  ${s.resultDisplay} [${s.provenance}]`)
            .join('\n\n'),
          inputProcessOutputContract: {
            inputsConsumed: ledgerEval.checklist.map((i) => `${i.label}: ${i.displayValue}`),
            processEnginePhaseB: 'Zero-Assumption Step-by-Step Calculation Ledger (LIVE)',
            outputsEmitted: [
              `${c.wholeRacks} Full Racks · ${c.totalGpus.toLocaleString()} GPUs (${c.actualComputeKwConsumed.toLocaleString()} kW)`,
              ...c.bucketRows.map((b) => `${b.label} (${b.sharePct}%): ${b.allocatedGpus} GPUs · ${b.allocatedKw} kW`),
            ],
          },
          calculationsLoremPlaceholder: c.steps
            .map((s) => `Step ${s.stepNumber}: ${s.formulaDisplay} => ${s.resultDisplay}`)
            .join('\n'),
          calculationSteps: c.steps,
          tradeOffsPlaceholder: [
            {
              decisionArea: 'Strict User-Locked Math vs Heuristic Auto-Balancing',
              chosenStub: `${c.wholeRacks} Racks × ${c.gpusPerRack} GPUs @ ${c.kwPerRack} kW/rack`,
              alternativeStub: 'Unverified Auto-Estimated Mixed Pools',
              rationalePlaceholder: 'Zero hidden deductions applied; every kW from Total MW through PUE, SLA, and rack form factor is explicitly traceable.',
            },
          ],
          bomStubs: c.bucketRows.map((b, idx) => ({
            slotCode: `WBS-1.2-BKT-0${idx + 1}`,
            subsystem: `Bucket: ${b.label} (${b.sharePct}%)`,
            placeholderSpec: `${branch.intakeLedger?.acceleratorLabel || 'Selected SKU'} Allocation`,
            qtyPlaceholder: `${b.allocatedGpus.toLocaleString()} GPUs · ${b.allocatedKw} kW (~${b.allocatedRacksExact} racks)`,
            sourcingTier: 'Catalog Tier-1',
            phaseBModelingNote: `Allocated directly from locked ${b.sharePct}% bucket share`,
          })),
        },
      };
    }
  }

  if (spec.agentId === 'role_4_workload' && branch.strategyPhysics) {
    const phys = evaluateStrategyWorkloadPhysics(branch.strategyPhysics);
    return {
      agentId: spec.agentId,
      outputVersionTag: outVer,
      basedOnStrategyVersion: strat.versionTag,
      basedOnReqSetVersion: branch.reqSetVersionTag,
      basedOnReqVersions: reqVerMap,
      basedOnUpstreamVersions: upVerMap,
      publishedAt: now,
      macro: {
        headline: phys.headlineSummary,
        kpis: [
          {
            label: 'MULTI-POOL COMPUTE',
            value: `${phys.totalAccelerators.toLocaleString()} Accel · ${phys.pools.length} Pool(s)`,
            tag: hasAssumed ? 'ASSUMED' : 'CONFIRMED',
          },
          {
            label: phys.throughputLabel.includes('ACTUATION') ? 'DETERMINISTIC SLA' : 'GOODPUT / BENCHMARK',
            value: phys.throughputValue,
            tag: phys.throughputHonestyBadge === 'WORKLOAD_DERIVED' || phys.throughputHonestyBadge === 'REALTIME_DETERMINISTIC' ? 'CONFIRMED' : 'ASSUMED',
          },
          {
            label: 'POWER & KV OFFLOAD',
            value: `${phys.totalEstimatedItKw} kW IT · ${phys.recommendedG35KvStorageTb > 0 ? `${phys.recommendedG35KvStorageTb} TB KV` : `${phys.recommendedG4CorpusStorageTb} TB Buffer`}`,
            tag: 'CONFIRMED',
          },
        ],
        primaryTradeOffPlaceholder: phys.primaryTradeOff,
        openCustomerInput:
          phys.openAssumptions[0] ||
          'Model Selector and workload mix confirmed for Wave B1 compute sizing.',
        downstreamInterfaceSummary: phys.handoffBriefForWaveB1,
      },
      deepDive: {
        architectureVisualSlotTitle: `Phase B1 Live Multi-Pool Hardware Mandate (${phys.pools.length} Specialized Pools)`,
        architectureLoremPlaceholder: [
          `LIVE PHASE B1 OUTPUT — ${phys.headlineSummary}`,
          '',
          ...phys.pools.map(
            (p, idx) =>
              `${idx + 1}. ${p.poolLabel}: ${p.unitCount} ${p.unitLabel} | ${p.targetHardwareClass} | ${p.estimatedItPowerKw} kW IT | ${p.estimatedHbmOrRamTb} TB Memory | Fabric: ${p.recommendedFabricClass}\n   Why: ${p.rationale}`
          ),
        ].join('\n'),
        inputProcessOutputContract: {
          inputsConsumed: [
            `Sizing Direction: ${phys.sizingDirection} | Regime: ${phys.workloadRegime}`,
            ...mem.injectedRequirements.map((r) => `${r.reqId} (v${r.version}): ${r.title} [${r.targetMetric}]`),
          ],
          processEnginePhaseB: 'Deterministic Strategy & Model Selector Physics Engine (LIVE)',
          outputsEmitted: [
            phys.handoffBriefForWaveB1,
            `Disaggregated P/D: ${phys.requiresDisaggregatedPrefillDecode ? 'Required' : 'Optional'} | Warm G3.5 KV Offload: ${phys.recommendedG35KvStorageTb} TB`,
          ],
        },
        calculationsLoremPlaceholder: phys.deepDiveEquationsText,
        tradeOffsPlaceholder: [
          {
            decisionArea: 'Heterogeneous Multi-Pool Allocation vs Single Monolithic SKU',
            chosenStub: `${phys.pools.length} Specialized Compute Pools (${phys.totalAccelerators} Accel)`,
            alternativeStub: 'Single Uniform Flagship GPU SKU Across All Traffic',
            rationalePlaceholder: phys.primaryTradeOff,
          },
          {
            decisionArea: 'KV-Cache Offload & Agentic Dwell Strategy',
            chosenStub: phys.requiresWarmKvOffloadTier
              ? `G3.5 RDMA NVMe Warm KV Tier (${phys.recommendedG35KvStorageTb} TB) + Disaggregated P/D`
              : 'Local On-Node Memory / NVMe Ring Buffer',
            alternativeStub: 'Pin All Idle Tool-Wait Context in GPU HBM',
            rationalePlaceholder: `Agentic amplification (${phys.agenticKvAmplificationFactor}x) produces ${phys.totalResidentKvCacheGb.toLocaleString()} GB resident KV pressure; offloading prevents GPU HBM exhaustion.`,
          },
        ],
        bomStubs: phys.pools.map((p, idx) => ({
          slotCode: `WBS-1.2-POOL-0${idx + 1}`,
          subsystem: p.poolLabel,
          placeholderSpec: `${p.targetHardwareClass} (${p.recommendedFabricClass})`,
          qtyPlaceholder: `${p.unitCount} ${p.unitLabel} (~${p.estimatedItPowerKw} kW)`,
          sourcingTier: 'Catalog Tier-1',
          phaseBModelingNote: p.rationale,
        })),
      },
    };
  }

  // Phase B2 Live Deterministic Engine for Role 6a (Core Compute) & Role 5 (Runtime Ladder + 5-Tier Storage)!
  if (
    (spec.agentId === 'role_6a_compute' || spec.agentId === 'role_5_runtime_storage') &&
    branch.strategyPhysics
  ) {
    const csInput =
      branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
    const cs = evaluateComputeStorageDesign(branch.strategyPhysics, csInput, branch.intakeLedger);

    if (spec.agentId === 'role_6a_compute') {
      return {
        agentId: spec.agentId,
        outputVersionTag: outVer,
        basedOnStrategyVersion: strat.versionTag,
        basedOnReqSetVersion: branch.reqSetVersionTag,
        basedOnReqVersions: reqVerMap,
        basedOnUpstreamVersions: upVerMap,
        publishedAt: now,
        macro: {
          headline: cs.computeHeadline,
          kpis: [
            {
              label: 'PROVISIONED ACCEL',
              value: `${cs.finalProvisionedAccelerators.toLocaleString()} (${cs.acceleratorsSavedByRuntime > 0 ? `-${cs.acceleratorsSavedByRuntime} Opt` : `+${cs.spareAcceleratorsAdded} Spare`})`,
              tag: 'CONFIRMED',
            },
            {
              label: 'RACK ENVELOPE',
              value: `${cs.totalComputeRacks} Racks · ${cs.totalComputeItKw.toLocaleString()} kW IT`,
              tag: 'CONFIRMED',
            },
            {
              label: 'MAX POINT LOAD & NICs',
              value: `${cs.maxRackPointLoadKg} kg/rack · ${cs.totalComputeNicPorts.toLocaleString()} NICs`,
              tag: 'CONFIRMED',
            },
          ],
          primaryTradeOffPlaceholder: cs.computeTradeOff,
          openCustomerInput: `Verify slab loading (>= ${cs.maxRackPointLoadKg} kg/rack) and cooling class across ${cs.totalComputeRacks} compute racks.`,
          downstreamInterfaceSummary: `${cs.networkHandoffContract} | ${cs.mdcHandoffContract}`,
        },
        deepDive: {
          architectureVisualSlotTitle: `Phase B2 Live Core Compute Rack Topology (${cs.computeBlocks.length} Hardware Blocks)`,
          architectureLoremPlaceholder: [
            `LIVE PHASE B2 OUTPUT — ${cs.computeHeadline}`,
            '',
            ...cs.computeBlocks.map(
              (b, idx) =>
                `${idx + 1}. ${b.title} [${b.coolingClass}]: ${b.rackCount} rack(s) (${b.fractionalFillPct}% fill, ${b.uUsedPerRack}U/${b.uTotalPerRack}U) | ${b.totalItPowerKw} kW IT | ${b.weightPerRackKg} kg/rack | ${b.nicPortsTotal} × ${b.nicSpeedLabel}`
            ),
          ].join('\n'),
          inputProcessOutputContract: {
            inputsConsumed: [
              'Upstream WBS-1.2 Multi-Pool Compute Mandate + Runtime Ladder Multiplier',
              ...mem.injectedRequirements.map((r) => `${r.reqId} (v${r.version}): ${r.title} [${r.targetMetric}]`),
            ],
            processEnginePhaseB: 'Phase B2 Deterministic Multi-Pool Rack Packing & U-Elevation Engine (LIVE)',
            outputsEmitted: [cs.networkHandoffContract, cs.mdcHandoffContract],
          },
          calculationsLoremPlaceholder: cs.computeEquationsText,
        calculationSteps: [
          {
            stepNumber: 1,
            title: 'Provisioned Accelerator Baseline',
            formulaDisplay: `${cs.baselineAcceleratorsBeforeOpt.toLocaleString()} baseline → ${cs.finalProvisionedAccelerators.toLocaleString()} provisioned (${cs.effectiveThroughputMultiplier}x runtime ladder)`,
            resultDisplay: `${cs.finalProvisionedAccelerators.toLocaleString()} GPUs`,
            provenance: 'USER_LOCKED',
            note: cs.computeTradeOff,
          },
          {
            stepNumber: 2,
            title: 'Physical Rack Packing & Power Load',
            formulaDisplay: `${cs.computeBlocks.map((b) => `${b.rackCount}× ${b.title.split('·').pop()?.trim() || b.title} (${b.totalItPowerKw} kW)`).join(' + ')}`,
            resultDisplay: `${cs.totalComputeRacks} Compute Rack${cs.totalComputeRacks > 1 ? 's' : ''} · ${cs.totalComputeItKw.toLocaleString()} kW IT`,
            provenance: 'USER_LOCKED',
            note: `Max floor loading: ${cs.maxRackPointLoadKg} kg/rack`,
          },
          {
            stepNumber: 3,
            title: 'Compute Scale-Out NIC Port Injection (Wave B2 Handoff)',
            formulaDisplay: `${cs.computeBlocks.map((b) => `${b.nicPortsTotal} (${b.nicSpeedLabel})`).join(' + ')}`,
            resultDisplay: `${cs.totalComputeNicPorts.toLocaleString()} Compute NIC Ports`,
            provenance: 'USER_LOCKED',
            note: 'Passed directly to WBS-2.3 Network & Interconnect Architect',
          },
        ],
          tradeOffsPlaceholder: [
            {
              decisionArea: 'Rack Power Density & Cooling Class',
              chosenStub: cs.computeBlocks[0]?.coolingClass || 'W40 Warm-Water DLC',
              alternativeStub: 'Lower-Density Air-Cooled Racks (3x footprint)',
              rationalePlaceholder: cs.computeTradeOff,
            },
          ],
          bomStubs: cs.computeBomRows.map((row) => ({
            slotCode: row.slotCode,
            subsystem: row.subsystem,
            placeholderSpec: row.spec,
            qtyPlaceholder: row.qty,
            sourcingTier: row.tier,
            phaseBModelingNote: row.note,
          })),
        },
      };
    }

    // Role 5 — Runtime Stack & 5-Tier Storage
    return {
      agentId: spec.agentId,
      outputVersionTag: outVer,
      basedOnStrategyVersion: strat.versionTag,
      basedOnReqSetVersion: branch.reqSetVersionTag,
      basedOnReqVersions: reqVerMap,
      basedOnUpstreamVersions: upVerMap,
      publishedAt: now,
      macro: {
        headline: cs.storageHeadline,
        kpis: [
          {
            label: 'RUNTIME LIFT',
            value: `${cs.effectiveThroughputMultiplier}x · -${cs.effectiveHbmSavingsPct}% HBM`,
            tag: 'CONFIRMED',
          },
          {
            label: 'STORAGE RACKS & KW',
            value: `${cs.totalStorageRacks} Racks · ${cs.totalStorageItKw} kW IT`,
            tag: 'CONFIRMED',
          },
          {
            label: 'RDMA FABRIC PORTS',
            value: `${cs.totalStorageRdmaPorts} Ports Injected`,
            tag: 'CONFIRMED',
          },
        ],
        primaryTradeOffPlaceholder: cs.storageTradeOff,
        openCustomerInput: 'Confirm G3.5 3-DWPD KV endurance budget and sovereign G5 retention horizon.',
        downstreamInterfaceSummary: `Injects ${cs.totalStorageRdmaPorts} RDMA storage ports into WBS-2.3 Network and ${cs.totalStorageRacks} racks (${cs.totalStorageItKw} kW) into WBS-3.1 MDC.`,
      },
      deepDive: {
        architectureVisualSlotTitle: `Phase B2 Live 6-Rung Runtime Ladder & 5-Tier Storage (${cs.storageTiers.length} Tiers)`,
        architectureLoremPlaceholder: [
          `LIVE PHASE B2 OUTPUT — ${cs.storageHeadline}`,
          '',
          ...cs.storageTiers.map(
            (t) =>
              `${t.tierCode} · ${t.tierName}: ${t.usableTb.toLocaleString()} TB Usable (${t.rawTb.toLocaleString()} TB Raw) | ${t.aggregateBandwidthGbs.toLocaleString()} GB/s | ${t.enduranceSpec} | ${t.rdmaPortsRequired} RDMA ports`
          ),
        ].join('\n'),
        inputProcessOutputContract: {
          inputsConsumed: [
            'Upstream WBS-1.2 Agentic KV Pressure & Corpus Size',
            ...mem.injectedRequirements.map((r) => `${r.reqId} (v${r.version}): ${r.title} [${r.targetMetric}]`),
          ],
          processEnginePhaseB: 'Phase B2 Deterministic 6-Rung Runtime & 5-Tier Storage Engine (LIVE)',
          outputsEmitted: [
            `GPU CapEx Savings: ${cs.acceleratorsSavedByRuntime} GPUs avoided (${cs.effectiveThroughputMultiplier}x lift)`,
            `Storage Fabric Injection: ${cs.totalStorageRdmaPorts} RDMA ports -> WBS-2.3 Network`,
          ],
        },
        calculationsLoremPlaceholder: cs.storageEquationsText,
        calculationSteps: cs.storageTiers
          .filter((t) => t.usableTb > 0)
          .map((t, idx) => ({
            stepNumber: idx + 1,
            title: `${t.tierCode} · ${t.tierName}`,
            formulaDisplay: `${t.mediaTech} (${t.enduranceSpec}) → ${t.usableTb.toLocaleString()} TB usable / ${t.rawTb.toLocaleString()} TB raw @ ${t.aggregateBandwidthGbs.toLocaleString()} GB/s`,
            resultDisplay: `${t.rackCount} rack(s) · ${t.powerKw} kW · ${t.rdmaPortsRequired} RDMA ports`,
            provenance: 'CONTAINS_ASSUMPTION' as const,
            note: t.roleNote,
          })),
        tradeOffsPlaceholder: [
          {
            decisionArea: 'Tiered 3-DWPD KV Offload vs Monolithic G4 Pool',
            chosenStub: 'Dedicated G3.5 3-DWPD RDMA KV Tier + 1-DWPD G4 Parallel Corpus',
            alternativeStub: 'Write Ephemeral KV Evictions Directly onto Corpus SSDs',
            rationalePlaceholder: cs.storageTradeOff,
          },
        ],
        bomStubs: cs.storageBomRows.map((row) => ({
          slotCode: row.slotCode,
          subsystem: row.subsystem,
          placeholderSpec: row.spec,
          qtyPlaceholder: row.qty,
          sourcingTier: row.tier,
          phaseBModelingNote: row.note,
        })),
      },
    };
  }

  if (spec.agentId === 'role_7_mdc' && branch.strategyPhysics) {
    const csInput =
      branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
    const netInput =
      branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics);
    const mdcInput = branch.siteMdcDesign ?? createDefaultSiteMdcInput();
    const siteEval = evaluateSiteThermalAndPue({
      locationCity: branch.intakeLedger?.locationCity,
      intakeLedger: branch.intakeLedger,
      strategyPhysics: branch.strategyPhysics,
      computeDesign: csInput,
      networkDesign: netInput,
      siteMdcInput: mdcInput,
      physicalFacility: branch.physicalFacility,
    });

    return {
      agentId: spec.agentId,
      outputVersionTag: outVer,
      basedOnStrategyVersion: strat.versionTag,
      basedOnReqSetVersion: branch.reqSetVersionTag,
      basedOnReqVersions: reqVerMap,
      basedOnUpstreamVersions: upVerMap,
      publishedAt: now,
      macro: {
        headline: `${siteEval.siteProfile.displayName} · Engineered PUE ${siteEval.engineeredAnnualPue} (Peak ${siteEval.engineeredPeakSummerPue}) · ${siteEval.freeCoolingHoursPct}% Free Cooling`,
        kpis: [
          {
            label: 'ENGINEERED PUE',
            value: `${siteEval.engineeredAnnualPue} Annual (Peak ${siteEval.engineeredPeakSummerPue})`,
            tag: siteEval.pueDriftExceedsThreshold ? 'ASSUMED' : 'CONFIRMED',
          },
          {
            label: 'ASHRAE 0.4% SITE',
            value: `${siteEval.effectiveDesignDryBulbC}°C DB / ${siteEval.effectiveDesignWetBulbC}°C WB (${siteEval.effectiveElevationMeters}m)`,
            tag: siteEval.isMatchedSiteDb ? 'CONFIRMED' : 'ASSUMED',
          },
          {
            label: 'DLC / AC HEAT SPLIT',
            value: `${siteEval.dlcLiquidItKw.toLocaleString()} kW DLC · ${siteEval.airCooledItKw.toLocaleString()} kW AC`,
            tag: 'CONFIRMED',
          },
        ],
        primaryTradeOffPlaceholder: siteEval.recommendationHeadline,
        openCustomerInput: siteEval.pueDriftExceedsThreshold
          ? `Site-Engineered PUE (${siteEval.engineeredAnnualPue}) differs from your expected ${siteEval.contractualTargetPue}. Confirm whether to Keep Contractual PUE or Adopt Site-Engineered PUE.`
          : `Confirm BnM (Single vs Separate DLC/AC Hall) or MDC (Isolated vs Cut-and-Joined Containers) enclosure mode.`,
        downstreamInterfaceSummary: `WBS-3.1 Site & Thermal Handoff: ${siteEval.siteProfile.displayName} (${siteEval.siteProfile.seismicZone}), Engineered PUE ${siteEval.engineeredAnnualPue}, ${siteEval.totalParasiticOverheadKw} kW facility overhead, Est. Power OpEx ₹${siteEval.estimatedAnnualPowerCostInrCr} Cr/yr @ ₹${siteEval.effectiveTariffInrPerKwh}/kWh.`,
      },
      deepDive: {
        architectureVisualSlotTitle: `Site Geography, ASHRAE Climate Bins & Evolving PUE Profile (${siteEval.siteProfile.displayName})`,
        architectureLoremPlaceholder: [
          `SITE PROFILE: ${siteEval.siteProfile.displayName} (${siteEval.siteProfile.regionLabel})`,
          `ELEVATION & AIR DENSITY: ${siteEval.effectiveElevationMeters} m (ρ = ${siteEval.effectiveAirDensityFactor}) · ${siteEval.seismicDesignFlag}`,
          `ASHRAE 0.4% / 1% / 2%: ${siteEval.effectiveDesignDryBulbC}°C / ${siteEval.siteProfile.ashraeDesign10DryBulbC}°C / ${siteEval.siteProfile.ashraeDesign20DryBulbC}°C Dry-Bulb (WB ${siteEval.effectiveDesignWetBulbC}°C)`,
          `ANNUAL COOLING HOURS: ${siteEval.freeCoolingHoursPct}% Dry Free-Cooling | ${siteEval.adiabaticTrimHoursPct}% Adiabatic Trim | ${siteEval.mechanicalChillerHoursPct}% Mechanical Chiller`,
          `IT HEAT SPLIT: ${siteEval.dlcLiquidItKw.toLocaleString()} kW DLC Liquid + ${siteEval.airCooledItKw.toLocaleString()} kW Air-Cooled (Storage, CPU & ${mdcInput.switchesAirCooled ? 'AC' : 'DLC-Assisted'} Switches)`,
          `PARASITIC OVERHEAD: ${siteEval.dlcCoolingParasiticKw} kW DLC Cool + ${siteEval.acCoolingParasiticKw} kW AC CRAH + ${siteEval.electricalLossKw} kW Electrical (${mdcInput.electricalRedundancy.replace(/_/g, ' ').toUpperCase()}) + ${siteEval.lightingAndAuxKw} kW Aux = ${siteEval.totalParasiticOverheadKw} kW`,
        ].join('\n'),
        inputProcessOutputContract: {
          inputsConsumed: [
            `Site Location: ${siteEval.siteProfile.displayName} (ASHRAE 0.4% ${siteEval.effectiveDesignDryBulbC}°C DB)`,
            `Wave B1+B2 Active IT Load: ${siteEval.totalActiveItKw.toLocaleString()} kW (${siteEval.dlcLiquidItKw} DLC / ${siteEval.airCooledItKw} AC)`,
            `Cooling Plant: ${mdcInput.coolingPlant.replace(/_/g, ' ')} | Electrical: ${mdcInput.electricalRedundancy.replace(/_/g, ' ')}`,
          ],
          processEnginePhaseB: 'Phase B4A Live Site Geography, ASHRAE Climate & Bottom-Up PUE Engine (LIVE)',
          outputsEmitted: [
            `Engineered Annual PUE ${siteEval.engineeredAnnualPue} (Peak Summer ${siteEval.engineeredPeakSummerPue})`,
            `Site Power OpEx Basis: ₹${siteEval.estimatedAnnualPowerCostInrCr} Cr/yr @ ₹${siteEval.effectiveTariffInrPerKwh}/kWh`,
            siteEval.seismicDesignFlag,
          ],
        },
        calculationsLoremPlaceholder: siteEval.calculationSteps
          .map((s) => `Step ${s.stepNumber} (${s.title}): ${s.formulaDisplay} => ${s.resultDisplay}`)
          .join('\n'),
        calculationSteps: siteEval.calculationSteps,
        tradeOffsPlaceholder: [
          {
            decisionArea: 'Contractual Expected PUE vs. Site-Engineered PUE',
            chosenStub:
              mdcInput.pueDecisionStatus === 'adopted_engineered'
                ? `Adopted Site-Engineered PUE (${siteEval.engineeredAnnualPue})`
                : `Expected / Contractual Baseline (${siteEval.contractualTargetPue ?? siteEval.engineeredAnnualPue})`,
            alternativeStub:
              mdcInput.pueDecisionStatus === 'adopted_engineered'
                ? `Contractual Baseline (${siteEval.contractualTargetPue ?? 'N/A'})`
                : `Site-Engineered PUE (${siteEval.engineeredAnnualPue})`,
            rationalePlaceholder: siteEval.recommendationHeadline,
          },
          {
            decisionArea: 'Electrical Redundancy (N+1 vs. 2N / N+N)',
            chosenStub: mdcInput.electricalRedundancy.replace(/_/g, ' ').toUpperCase(),
            alternativeStub: mdcInput.electricalRedundancy === 'two_n' ? 'N+1 Redundant' : '2N (N+N) Fault Tolerant',
            rationalePlaceholder: `Electrical distribution losses account for ${siteEval.electricalLossKw} kW of facility parasitic load; 2N increases electrical losses ~2% over N+1 in exchange for full dual-bus fault tolerance.`,
          },
        ],
        bomStubs: [
          {
            slotCode: 'WBS-3.1-THM-01',
            subsystem: 'Warm-Water DLC Heat Rejection Plant (Dry Coolers + CDUs)',
            placeholderSpec: `${mdcInput.coolingPlant.replace(/_/g, ' ')} · Sized for ${siteEval.dlcLiquidItKw.toLocaleString()} kW DLC @ ${siteEval.effectiveDesignDryBulbC}°C DB`,
            qtyPlaceholder: `${Math.max(1, Math.ceil(siteEval.dlcLiquidItKw / 1200))} Cooling Skids (${siteEval.dlcCoolingParasiticKw} kW parasitic)`,
            sourcingTier: 'Catalog Tier-1',
            phaseBModelingNote: `${siteEval.freeCoolingHoursPct}% free cooling hours at ${siteEval.effectiveElevationMeters}m elevation`,
          },
          {
            slotCode: 'WBS-3.1-THM-02',
            subsystem: 'Air-Cooled CRAH / Precision DX Cooling (Storage, CPU & AC Switches)',
            placeholderSpec: `Precision Air Cooling sized for ${siteEval.airCooledItKw.toLocaleString()} kW AC IT load`,
            qtyPlaceholder: `${Math.max(1, Math.ceil(siteEval.airCooledItKw / 150))} CRAH/DX Units (${siteEval.acCoolingParasiticKw} kW parasitic)`,
            sourcingTier: 'Catalog Tier-1',
            phaseBModelingNote: mdcInput.switchesAirCooled ? 'Includes air-cooled network switch heat' : 'Covers residual air + storage + CPU nodes',
          },
          {
            slotCode: 'WBS-3.1-ELC-01',
            subsystem: `HT Transformer, Switchgear & Modular UPS (${mdcInput.electricalRedundancy.replace(/_/g, ' ').toUpperCase()})`,
            placeholderSpec: `Sized for ${Math.round(siteEval.totalActiveItKw * siteEval.engineeredPeakSummerPue).toLocaleString()} kW peak facility draw`,
            qtyPlaceholder: `1 Lot (${siteEval.electricalLossKw} kW distribution loss)`,
            sourcingTier: 'Catalog Tier-1',
            phaseBModelingNote: siteEval.seismicDesignFlag,
          },
        ],
      },
    };
  }

  if (spec.agentId === 'role_6b_network' && branch.strategyPhysics) {
    const csInput =
      branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
    const netInput =
      branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics);
    const net = evaluateNetworkFabricDesign(
      branch.strategyPhysics,
      csInput,
      netInput,
      branch.intakeLedger
    );

    return {
      agentId: spec.agentId,
      outputVersionTag: outVer,
      basedOnStrategyVersion: strat.versionTag,
      basedOnReqSetVersion: branch.reqSetVersionTag,
      basedOnReqVersions: reqVerMap,
      basedOnUpstreamVersions: upVerMap,
      publishedAt: now,
      macro: {
        headline: net.headlineSummary,
        kpis: [
          {
            label: '4-PLANE SWITCHES',
            value: `${net.totalSwitchesAllPlanes} Switches (${net.totalLeafSwitches}L / ${net.totalSpineSwitches}S)`,
            tag: 'CONFIRMED',
          },
          {
            label: 'CABLING & COPPER/FIBER',
            value: `${net.totalCableLinearMeters.toLocaleString()} m (${net.copperSharePct}% Cu / ${net.fiberSharePct}% Fiber)`,
            tag: 'CONFIRMED',
          },
          {
            label: 'NET POWER & RACKS',
            value: `${net.totalNetworkPowerKw} kW · ${net.networkRackCount} Spine + 1 MMR Rack`,
            tag: 'CONFIRMED',
          },
        ],
        primaryTradeOffPlaceholder: net.primaryTradeOff,
        openCustomerInput:
          'Confirm Middle-of-Row vs End-of-Row spine placement, rack pitch (m), and Copper vs Optical reach policy in Wave B2.',
        downstreamInterfaceSummary: `${net.mdcHandoffContract} | ${net.cloudHandoffContract}`,
      },
      deepDive: {
        architectureVisualSlotTitle: `4-Plane Leaf-Spine & Rack-to-Rack Cable Schedule (${net.physicalRacks.length} Racks · ${net.totalCableLinearMeters.toLocaleString()} m)`,
        architectureLoremPlaceholder: [
          ...net.planes.map(
            (pl) =>
              `${pl.planeLabel}\n  Protocol: ${pl.protocolSpec}\n  Hardware: ${pl.leafSwitches} Leaf + ${pl.spineSwitches} Spine (${pl.tierCount}-Tier) · ${pl.switchPowerKw} kW · ${pl.latencyNote}`
          ),
          '',
          `CABLE LENGTH BUCKETS (${net.totalCopperCables.toLocaleString()} Copper / ${net.totalFiberCables.toLocaleString()} Fiber / ${net.totalOpticalTransceivers.toLocaleString()} Optics):`,
          ...net.cableLengthSummary.map(
            (b) =>
              `  [${b.plane}] ${b.skuSpec}: ${b.cableCount.toLocaleString()} cables (${b.totalLinearMeters.toLocaleString()} m)${b.transceiversCount > 0 ? ` + ${b.transceiversCount.toLocaleString()} optics` : ''}`
          ),
        ].join('\n'),
        inputProcessOutputContract: {
          inputsConsumed: [
            `Wave B1 Compute NICs: ${net.totalComputeNicPorts.toLocaleString()} ports`,
            `Wave B1 Storage RDMA: ${net.totalStorageRdmaPorts.toLocaleString()} ports`,
            `Row Geometry: ${netInput.rackPitchMeters}m pitch, ${netInput.overheadTrayDropMeters}m drop, ${netInput.spinePlacement.replace(/_/g, ' ')}`,
          ],
          processEnginePhaseB: 'Phase B3 Live 4-Plane Fabric & Rack Cable Length Engine (LIVE)',
          outputsEmitted: [
            `${net.totalSwitchesAllPlanes} switches across 4 planes (${net.totalNetworkPowerKw} kW total)`,
            `${net.totalCableLinearMeters.toLocaleString()} m cabling (${net.totalCopperCables} copper / ${net.totalFiberCables} fiber / ${net.totalOpticalTransceivers} optics)`,
            `${net.bomRows.length} pricing-ready BOM lines forwarded to Wave D Commercials`,
          ],
        },
        calculationsLoremPlaceholder: net.equationsText,
        calculationSteps: net.calculationSteps,
        tradeOffsPlaceholder: net.tradeOffs.map((t) => ({
          decisionArea: t.decisionArea,
          chosenStub: t.chosen,
          alternativeStub: t.alternative,
          rationalePlaceholder: t.rationale,
        })),
        bomStubs: net.bomRows.map((row) => ({
          slotCode: row.slotCode,
          subsystem: row.subsystem,
          placeholderSpec: row.spec,
          qtyPlaceholder: row.qty,
          sourcingTier: row.tier,
          phaseBModelingNote: row.note,
        })),
      },
    };
  }

  if (spec.agentId === 'role_3_sovereignty') {
    const loc = branch.intakeLedger?.locationCity || 'Target Sovereign Jurisdiction';
    return {
      agentId: spec.agentId,
      outputVersionTag: outVer,
      basedOnStrategyVersion: strat.versionTag,
      basedOnReqSetVersion: branch.reqSetVersionTag,
      basedOnReqVersions: reqVerMap,
      basedOnUpstreamVersions: upVerMap,
      publishedAt: now,
      macro: {
        headline: `Sovereign Enclave Activated (${loc}) · FIPS-140-3 HSM + Air-Gapped Registry`,
        kpis: [
          { label: 'DATA RESIDENCY', value: `${loc} · In-Country Keys`, tag: 'CONFIRMED' },
          { label: 'KEY CUSTODY', value: '2× HA FIPS-140-3 HSM', tag: 'ASSUMED' },
          { label: 'ENCLAVE POSTURE', value: 'Zero-Trust VRF + Signed Weights', tag: 'CONFIRMED' },
        ],
        primaryTradeOffPlaceholder:
          'Dedicated hardware HSM key custody and physically isolated OOB/ingestion zone add ~4U management overhead while satisfying sovereign audit controls.',
        openCustomerInput:
          'Confirm required Domestic Value Addition (DVA %) threshold and whether physical optical data diodes are mandatory.',
        downstreamInterfaceSummary:
          'Injects FIPS SED drive requirement into Wave B1 Storage, air-gapped OOB VRF into Wave B2 Network, and sovereign key custody into Wave C Cloud.',
      },
      deepDive: {
        architectureVisualSlotTitle: 'Sovereign Security Enclave & Key Custody Boundaries',
        architectureLoremPlaceholder: [
          `ENCLAVE ZONE 1 (MODEL & WEIGHT VAULT): Cryptographically signed weights + zero external telemetry egress.`,
          `ENCLAVE ZONE 2 (KEY CUSTODY): Dual HA FIPS-140-3 Level-3 Hardware Security Modules (customer-held root keys).`,
          `ENCLAVE ZONE 3 (ATTESTATION & DVA): Hardware root-of-trust measured boot on all compute & management nodes.`,
        ].join('\n\n'),
        inputProcessOutputContract: {
          inputsConsumed: [
            `Explicit Sovereign Opt-In enabled by user (${loc})`,
            `Injected Security Requirements: ${mem.injectedRequirements.length} REQ(s)`,
          ],
          processEnginePhaseB: 'Opt-In Sovereign Enclave Posture Engine (ACTIVE)',
          outputsEmitted: [
            'FIPS-140-3 HSM Pair + Signed Air-Gap Registry Specification',
            'Zero-Trust VRF & Physical OOB Isolation Mandate',
          ],
        },
        calculationsLoremPlaceholder:
          'Step 1: HA HSM Pair = 2× 1U FIPS-140-3 appliances (0.6 kW)\nStep 2: Enclave Bastion & Signing Nodes = 2× 1U hardened servers (0.8 kW)',
        calculationSteps: [
          {
            stepNumber: 1,
            title: 'Customer-Held Key Custody (HSM Pair)',
            formulaDisplay: '2× HA FIPS-140-3 Level-3 Network HSMs (Active-Active)',
            resultDisplay: '2U · 0.6 kW · Zero Vendor Key Access',
            provenance: 'CONTAINS_ASSUMPTION',
            note: 'All model weights & storage encryption keys remain strictly in customer custody',
          },
          {
            stepNumber: 2,
            title: 'Air-Gapped Artifact & Attestation Gate',
            formulaDisplay: '2× Hardened Signing/Bastion Nodes + Immutable Audit Log Store',
            resultDisplay: '2U · 0.8 kW · Verified Supply-Chain Boot',
            provenance: 'CONTAINS_ASSUMPTION',
            note: 'Enforces hardware attestation before any GPU joins a tenant pool',
          },
        ],
        tradeOffsPlaceholder: [
          {
            decisionArea: 'Customer-Hosted FIPS HSM vs Cloud KMS',
            chosenStub: 'On-Premise HA FIPS-140-3 HSM Pair',
            alternativeStub: 'External Hyperscaler KMS',
            rationalePlaceholder: 'Guarantees sovereign key custody with zero external network dependency.',
          },
        ],
        bomStubs: [
          {
            slotCode: 'WBS-1.3-SEC-01',
            subsystem: 'HA FIPS-140-3 Level-3 Hardware Security Modules',
            placeholderSpec: 'Dual Redundant 1U Network HSM + Smartcard Quorum',
            qtyPlaceholder: '2 Units (0.6 kW)',
            sourcingTier: 'Catalog Tier-1',
            phaseBModelingNote: 'Activated via explicit Sovereignty Enclave opt-in',
          },
        ],
      },
    };
  }

  if (spec.agentId === 'role_12_research') {
    const bespokeItems = mem.injectedRequirements.map((r) => `${r.reqId}: ${r.statement}`);
    return {
      agentId: spec.agentId,
      outputVersionTag: outVer,
      basedOnStrategyVersion: strat.versionTag,
      basedOnReqSetVersion: branch.reqSetVersionTag,
      basedOnReqVersions: reqVerMap,
      basedOnUpstreamVersions: upVerMap,
      publishedAt: now,
      macro: {
        headline: `Bespoke Research Brief Active (${bespokeItems.length || 1} Scoped Ask)`,
        kpis: [
          { label: 'RESEARCH MODE', value: 'On-Demand Bespoke', tag: 'CONFIRMED' },
          { label: 'SCOPED TOPICS', value: `${Math.max(1, bespokeItems.length)} Active Brief(s)`, tag: 'CONFIRMED' },
          { label: 'SITE CLIMATE OWNER', value: 'WBS-3.1 MDC (Separated)', tag: 'CONFIRMED' },
        ],
        primaryTradeOffPlaceholder:
          'Scoped strictly to explicit user research questions; site ambient climate & thermal engineering stay owned by WBS-3.1 MDC.',
        openCustomerInput:
          'Add or speak any specific competitor benchmark, policy circular, or sector reference you want researched.',
        downstreamInterfaceSummary:
          'Publishes bespoke benchmark & policy context to Wave C Rollout and Wave D Commercial positioning.',
      },
      deepDive: {
        architectureVisualSlotTitle: 'Bespoke Research Brief & Scoped Citations',
        architectureLoremPlaceholder:
          bespokeItems.length > 0
            ? bespokeItems.join('\n')
            : 'Bespoke Research Analyst activated on demand. Submit a specific benchmark, policy, or market question in Running Commentary or via voice handoff.',
        inputProcessOutputContract: {
          inputsConsumed: bespokeItems.length > 0 ? bespokeItems : ['Explicit user activation'],
          processEnginePhaseB: 'On-Demand Bespoke Research Brief (ACTIVE)',
          outputsEmitted: ['Scoped research brief & reference benchmarks'],
        },
        calculationsLoremPlaceholder:
          'Bespoke qualitative/benchmark research — zero unrequested hardware assumptions generated.',
        tradeOffsPlaceholder: [],
        bomStubs: [],
      },
    };
  }

  return {
    agentId: spec.agentId,
    outputVersionTag: outVer,
    basedOnStrategyVersion: strat.versionTag,
    basedOnReqSetVersion: branch.reqSetVersionTag,
    basedOnReqVersions: reqVerMap,
    basedOnUpstreamVersions: upVerMap,
    publishedAt: now,
    macro: {
      headline: `[Phase A Stub] ${spec.shortTitle} — ${regimeFocus}`,
      kpis: [
        {
          label: 'ANCHOR TARGET',
          value: reqSummaryMetric,
          tag: hasAssumed ? 'ASSUMED' : 'CONFIRMED',
        },
        {
          label: 'UPSTREAM INPUTS',
          value: `${upstreamDigests.length} Prereq(s) · ${mem.injectedRequirements.length} REQ(s)`,
          tag: 'CONFIRMED',
        },
        {
          label: 'PHASE-B ENGINE SLOT',
          value: 'Lorem Ipsum Metric · Pending Domain Math',
          tag: 'LOREM_STUB',
        },
      ],
      primaryTradeOffPlaceholder: `Lorem ipsum trade-off placeholder for ${spec.shortTitle}: balances ${reqSummaryMetric} against ${strat.contractDurationLabel} lifecycle envelope.`,
      openCustomerInput: hasAssumed
        ? `Confirm provisional assumption on ${mem.injectedRequirements.find((r) => r.provenance !== 'confirmed_user')?.reqId || 'active constraint'} before final freeze.`
        : 'All assigned requirements confirmed for current pursuit version.',
      downstreamInterfaceSummary:
        downstreamDependents.length > 0
          ? `Publishes ${spec.wbsCode} interface packet (${outVer}) -> unlocks ${downstreamDependents.join(', ')}.`
          : `Publishes consolidated ${spec.wbsCode} package (${outVer}) -> Principal System Architect & CoS Dossier.`,
    },
    deepDive: {
      architectureVisualSlotTitle: `${spec.wbsCode} Visual Blueprint Slot (${regimeFocus})`,
      architectureLoremPlaceholder: [
        `PHASE A PLACEHOLDER — VISUAL & TOPOLOGY CANVAS FOR ${spec.roleLabel.toUpperCase()}`,
        `Lorem ipsum dolor sit amet, consectetur adipiscing elit. In Phase B, this canvas renders: ${spec.phaseBTargetBrief}`,
        `Active Pursuit Regime: ${strat.pursuitArchetypeLabel} | Topology: ${strat.spatialTopology.replace(/_/g, ' ')} | Horizon: ${strat.contractDurationLabel}.`,
        mem.reworkDirective
          ? `APPLIED PRINCIPAL ARCHITECT REWORK DIRECTIVE: "${mem.reworkDirective}"`
          : 'Coherence Status: Aligned with upstream interface contracts.',
      ].join('\n\n'),
      inputProcessOutputContract: {
        inputsConsumed: [
          ...mem.injectedRequirements.map((r) => `${r.reqId} (v${r.version}): ${r.title} [${r.targetMetric}]`),
          ...upstreamDigests.map((u) => `Upstream ${u.fromRoleLabel} (${u.fromOutputVersion}): ${u.interfaceContractNote}`),
        ],
        processEnginePhaseB: spec.phaseBTargetBrief,
        outputsEmitted: [
          `${spec.wbsCode} Macro Summary Card & Provenance Stamp (${outVer})`,
          downstreamDependents.length > 0
            ? `Downstream handoff contract to: ${downstreamDependents.join(', ')}`
            : 'Final BOM & risk roll-up to Principal System Architect',
        ],
      },
      calculationsLoremPlaceholder: [
        `// Phase A Structured Calculation Stub (${spec.wbsCode} · ${outVer})`,
        `// Replace with verified deterministic domain physics in Phase B`,
        `Input_Anchor = "${reqSummaryMetric}"`,
        `Regime_Mode  = "${strat.workloadRegime}"`,
        `Lorem_Result = f(Injected_Reqs[${mem.injectedRequirements.length}], Upstream_Packets[${upstreamDigests.length}]) -> [PLACEHOLDER_VERIFIED]`,
      ].join('\n'),
      tradeOffsPlaceholder: [
        {
          decisionArea: `${spec.shortTitle} Primary Architecture Choice`,
          chosenStub: `Baseline Option (${regimeFocus})`,
          alternativeStub: 'Alternative Option B (Lorem Ipsum Stub)',
          rationalePlaceholder: 'Lorem ipsum rationale: selected to satisfy injected requirement bounds without violating downstream constraints.',
        },
        {
          decisionArea: `${strat.contractDurationLabel} Sustainment Posture`,
          chosenStub: 'Modular In-Service Upgradeable Path',
          alternativeStub: 'Day-1 Static Fixed Allocation',
          rationalePlaceholder: 'Lorem ipsum sustainment note: preserves headroom across contract duration.',
        },
      ],
      bomStubs: [
        {
          slotCode: `${spec.wbsCode}-SKU-01`,
          subsystem: `${spec.shortTitle} Primary Subsystem`,
          placeholderSpec: `Lorem Ipsum Hardware/Software Spec (${regimeFocus})`,
          qtyPlaceholder: isMobileEdge ? 'N × Fleet Units (Stub)' : 'Cluster Qty (Stub)',
          sourcingTier: 'Catalog Tier-1',
          phaseBModelingNote: spec.phaseBTargetBrief,
        },
        {
          slotCode: `${spec.wbsCode}-SVC-02`,
          subsystem: `${spec.shortTitle} Integration & Sustainment`,
          placeholderSpec: `Turnkey Engineering & ${strat.contractDurationLabel} Support Stub`,
          qtyPlaceholder: '1 Lot (Stub)',
          sourcingTier: 'Advisory Tier-2',
          phaseBModelingNote: 'Itemized in Phase B specialist BOM engine.',
        },
      ],
    },
  };
}

function isAgentSatisfiedForDownstream(st: AgentRuntimeState): boolean {
  if (st.status === 'dormant_opt_in') return true;
  return (st.status === 'published' || st.status === 'finalized') && st.output !== null;
}

export function stepNextAgentWave(branch: PursuitBranchPayload): {
  nextBranch: PursuitBranchPayload;
  executedAgents: SpecialistAgentId[];
} {
  let next = deepClone(branch);
  if (next.stageStatus === 'discovery' || next.stageStatus === 'clarifying') {
    next = freezeRequirementsAndInjectMemory(next, true);
  }
  next = syncRequirementsIntoAgentMemory(next);

  const readySpecs = AGENT_DAG_SPECS.filter((spec) => {
    const st = next.agents[spec.agentId];
    const needsRun =
      st.status === 'running' ||
      st.status === 'assumed' ||
      st.status === 'waiting_prereq' ||
      st.status === 'out_of_sync' ||
      st.status === 'rework_requested';
    if (!needsRun) return false;
    return spec.dependsOn.every((depId) => isAgentSatisfiedForDownstream(next.agents[depId]));
  });

  if (readySpecs.length === 0) {
    return { nextBranch: next, executedAgents: [] };
  }

  const targetWave = readySpecs[0].wave;
  const waveBatch = readySpecs.filter((s) => s.wave === targetWave);
  const now = new Date().toISOString();
  const executed: SpecialistAgentId[] = [];

  for (let i = 0; i < waveBatch.length; i++) {
    const spec = waveBatch[i];
    const st = next.agents[spec.agentId];
    const rememberedDirective = st.memory.reworkDirective;

    const upstreamDigests: UpstreamHandoffDigest[] = spec.dependsOn
      .filter((depId) => next.agents[depId].status !== 'dormant_opt_in' && next.agents[depId].output !== null)
      .map((depId) => {
        const depSpec = getAgentSpec(depId);
        const depOut = next.agents[depId].output!;
        return {
          fromAgentId: depId,
          fromRoleLabel: depSpec.roleLabel,
          fromOutputVersion: depOut.outputVersionTag,
          interfaceContractNote: depOut.macro.downstreamInterfaceSummary,
        };
      });

    st.memory.upstreamInputsReceived = upstreamDigests;
    const prevVerNum = st.output
      ? Number(st.output.outputVersionTag.split('.').pop() || '0') + 1
      : 0;
    st.memory.reworkDirective = rememberedDirective;
    st.output = buildPhaseAPlaceholderOutput(spec, next, upstreamDigests, prevVerNum);
    st.status = 'published';
    st.staleReason = null;
    st.conflictDetail = null;
    st.memory.reworkDirective = null;
    executed.push(spec.agentId);
  }

  const allPublished = AGENT_DAG_SPECS.every((s) =>
    isAgentSatisfiedForDownstream(next.agents[s.agentId])
  );
  const anyConflict = AGENT_DAG_SPECS.some((s) => next.agents[s.agentId].status === 'conflict');

  next.stageStatus = anyConflict
    ? 'rework_in_progress'
    : allPublished
      ? 'principal_review'
      : 'agents_running';

  const waveTitle = waveBatch[0].waveLabel;
  const downstreamWaiting = AGENT_DAG_SPECS.filter(
    (s) => !isAgentSatisfiedForDownstream(next.agents[s.agentId])
  ).map((s) => s.shortTitle);

  next.commentary.push({
    id: nextPursuitUid('cm', targetWave),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'agent_handoff',
    fromActor: `${waveTitle} (${waveBatch.map((w) => w.shortTitle).join(' + ')})`,
    toActor:
      downstreamWaiting.length > 0
        ? `Downstream Prerequisite Queue (${downstreamWaiting.slice(0, 4).join(', ')})`
        : 'Principal System Architect (Deal Design Document Complete)',
    message:
      downstreamWaiting.length > 0
        ? `Completed ${waveBatch.length} track(s) and updated Deal Design Document (${next.pursuitVersionTag}). Published interface outputs to unblock downstream dependent agents.`
        : `All 11 specialist tracks have published outputs to the Deal Design Document (${next.pursuitVersionTag}). Ready for Principal System Architect coherence alignment & sign-off.`,
  });

  if (allPublished && !anyConflict) {
    next = runPrincipalCoherenceAudit(next);
  }

  return { nextBranch: next, executedAgents: executed };
}

export function runAllPendingAgentWaves(branch: PursuitBranchPayload): PursuitBranchPayload {
  let cur = deepClone(branch);
  for (let guard = 0; guard < 8; guard++) {
    const res = stepNextAgentWave(cur);
    cur = res.nextBranch;
    if (res.executedAgents.length === 0) break;
  }
  return cur;
}

export function runPrincipalCoherenceAudit(
  branch: PursuitBranchPayload
): PursuitBranchPayload {
  const next = deepClone(branch);
  const notes: string[] = [];
  const openDeps: string[] = [];

  next.requirements.forEach((r) => {
    if (r.provenance === 'open_clarification' || r.provenance === 'provisional_assumed') {
      openDeps.push(`${r.reqId} (${r.title}): ${r.targetMetric} — currently ${r.provenance.replace(/_/g, ' ')}.`);
    }
    if (r.provenance === 'deviation_flagged') {
      notes.push(`UPWARD REQUIREMENT DEVIATION on ${r.reqId}: ${r.lastChangeNote || r.statement}`);
    }
  });

  const unpublished = AGENT_DAG_SPECS.filter(
    (s) => !isAgentSatisfiedForDownstream(next.agents[s.agentId])
  );
  const conflicts = AGENT_DAG_SPECS.filter(
    (s) => next.agents[s.agentId].status === 'conflict'
  );

  if (conflicts.length > 0 || next.requirements.some((r) => r.provenance === 'deviation_flagged')) {
    next.designDocument.principalCoherenceStatus = 'conflict_blocked';
    notes.push(
      `Principal Architect Block: ${conflicts.length} track conflict(s) / requirement deviation(s) must be resolved or forked before Proposal Finalization.`
    );
  } else if (unpublished.length > 0) {
    next.designDocument.principalCoherenceStatus = 'rework_required';
    notes.push(
      `${unpublished.length} specialist track(s) pending execution or re-sync (${unpublished.map((u) => u.wbsCode).join(', ')}).`
    );
  } else {
    next.designDocument.principalCoherenceStatus = 'coherent_ready';
    notes.push(
      `All 11 WBS components verified coherent against ${next.reqSetVersionTag} (${next.strategy.versionTag}).`
    );
    if (openDeps.length > 0) {
      notes.push(
        `${openDeps.length} provisional assumption(s) tracked transparently for customer confirmation.`
      );
    }
  }

  next.designDocument.documentVersionTag = `DDD-${next.pursuitVersionTag}`;
  next.designDocument.principalAuditNotes = notes;
  next.designDocument.openCustomerDependencies = openDeps;
  return next;
}

export function issuePrincipalReworkDirective(
  branch: PursuitBranchPayload,
  targetAgentId: SpecialistAgentId,
  directiveText: string
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const targetSpec = getAgentSpec(targetAgentId);
  const chain = getTransitiveDependentAgents([targetAgentId]);

  chain.forEach((aid) => {
    const st = next.agents[aid];
    if (aid === targetAgentId) {
      st.status = 'rework_requested';
      st.memory.reworkDirective = directiveText;
      st.staleReason = `Principal Architect Rework: ${directiveText}`;
      st.conflictDetail = null;
    } else if (st.output !== null) {
      st.status = 'out_of_sync';
      st.staleReason = `Waiting for reworked upstream ${targetSpec.wbsCode} (${targetSpec.shortTitle})`;
    }
  });

  // Clear deviation flag on assigned reqs if rework resolves it
  next.requirements = next.requirements.map((r) =>
    r.assignedAgentIds.includes(targetAgentId) && r.provenance === 'deviation_flagged'
      ? { ...r, provenance: 'confirmed_user', lastChangeNote: `Rework ordered: ${directiveText}` }
      : r
  );

  next.stageStatus = 'rework_in_progress';
  next.designDocument.principalCoherenceStatus = 'rework_required';
  next.designDocument.cosCompiledMarkdown = null;

  next.commentary.push({
    id: nextPursuitUid('cm', 'rework'),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'principal_impact',
    fromActor: 'Principal System Architect',
    toActor: `${targetSpec.roleLabel} (+ ${chain.length - 1} downstream dependents)`,
    message: `Issued Rework Directive on ${targetSpec.wbsCode}: "${directiveText}". Downstream tracks (${chain
      .filter((c) => c !== targetAgentId)
      .map((c) => getAgentSpec(c).wbsCode)
      .join(', ') || 'none'}) shifted to OUT_OF_SYNC until ${targetSpec.wbsCode} re-publishes.`,
  });

  return next;
}

export function previewMidPursuitChange(
  branch: PursuitBranchPayload,
  proposal: StagedChangeProposal
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const candidateVer = bumpMinorVersionTag(next.pursuitVersionTag);

  let seedAgents: SpecialistAgentId[] = [];
  let affectedReqIds: string[] = [];
  const upwardConflicts: string[] = [];

  if (proposal.layer === 'strategy') {
    affectedReqIds = next.requirements.slice(0, 3).map((r) => r.reqId);
    seedAgents = ['role_12_research', 'role_4_workload', 'role_3_sovereignty'];
  } else if (proposal.layer === 'requirement') {
    const req =
      next.requirements.find((r) => r.reqId === proposal.targetReqId) ||
      next.requirements[0];
    if (req) {
      affectedReqIds = [req.reqId];
      seedAgents = [...req.assignedAgentIds];
    }
  } else if (proposal.layer === 'design') {
    const dAgent = proposal.designAgentId || 'role_7_mdc';
    seedAgents = [dAgent];
    const assigned = next.agents[dAgent].memory.assignedReqIds;
    if (proposal.createsUpwardDeviation) {
      const breachedReq = proposal.targetReqId || assigned[0] || 'REQ-001';
      affectedReqIds = [breachedReq];
      upwardConflicts.push(
        proposal.upwardDeviationReason ||
          `Proposed ${getAgentSpec(dAgent).shortTitle} design change deviates upward from ${breachedReq}.`
      );
    }
  }

  const invalidatedAgentsInOrder = getTransitiveDependentAgents(seedAgents);
  const untouchedAgents = AGENT_DAG_SPECS.map((s) => s.agentId).filter(
    (id) => !invalidatedAgentsInOrder.includes(id)
  );

  const recommendedAction: ImpactBlastRadiusReport['recommendedAction'] =
    upwardConflicts.length > 0
      ? 'fork_option_branch'
      : 'commit_and_resync';

  const principalAssessment =
    upwardConflicts.length > 0
      ? `Upward Deviation Alert: ${upwardConflicts[0]} Recommend forking as an Alternate Bid Option (Alt-B) or revising the upstream requirement explicitly before re-running ${invalidatedAgentsInOrder.length} impacted tracks.`
      : `Selective Blast-Radius Analysis (${proposal.layer.toUpperCase()} change): ${untouchedAgents.length} specialist track(s) remain VALID and untouched; ${invalidatedAgentsInOrder.length} track(s) transition to OUT_OF_SYNC in DAG sequence (${invalidatedAgentsInOrder.map((a) => getAgentSpec(a).wbsCode).join(' -> ')}).`;

  next.stagedImpactReport = {
    id: nextPursuitUid('imp'),
    createdAt: now,
    proposal,
    basePursuitVersion: next.pursuitVersionTag,
    candidatePursuitVersion: candidateVer,
    affectedReqIds,
    upwardConflicts,
    invalidatedAgentsInOrder,
    untouchedAgents,
    principalAssessment,
    recommendedAction,
  };

  next.commentary.push({
    id: nextPursuitUid('cm', 'impact-preview'),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'principal_impact',
    fromActor: 'Principal System Architect',
    toActor: 'User (Pre-Commit Impact Preview)',
    message: `Staged ${proposal.layer.toUpperCase()} change "${proposal.title}" (${next.pursuitVersionTag} -> ${candidateVer}). ${principalAssessment}`,
    relatedReqIds: affectedReqIds,
  });

  return next;
}

export function applyStagedChangeToBranch(
  branch: PursuitBranchPayload,
  allowDeviationConflict = false
): PursuitBranchPayload {
  let next = deepClone(branch);
  const report = next.stagedImpactReport;
  if (!report) return next;

  const now = new Date().toISOString();
  const { proposal } = report;
  next.pursuitVersionTag = report.candidatePursuitVersion;

  if (proposal.layer === 'strategy') {
    next.strategy = {
      ...next.strategy,
      ...(proposal.strategyPatch || {}),
      versionTag: bumpMinorVersionTag(next.strategy.versionTag),
    };
    if (proposal.newStatement) {
      next.strategy.narrativeVision = proposal.newStatement;
    }
    next.reqSetVersionTag = bumpMinorVersionTag(next.reqSetVersionTag);
  } else if (proposal.layer === 'requirement') {
    next.reqSetVersionTag = bumpMinorVersionTag(next.reqSetVersionTag);
    const idx = next.requirements.findIndex((r) => r.reqId === proposal.targetReqId);
    if (idx >= 0) {
      next.requirements[idx] = {
        ...next.requirements[idx],
        targetMetric: proposal.newMetricOrValue || next.requirements[idx].targetMetric,
        statement: proposal.newStatement || next.requirements[idx].statement,
        provenance: 'confirmed_user',
        version: next.requirements[idx].version + 1,
        updatedAt: now,
        lastChangeNote: `${proposal.title}: ${proposal.description}`,
      };
    } else {
      const newId = `REQ-00${next.requirements.length + 1}`;
      next.requirements.push({
        reqId: newId,
        category: 'workload_latency',
        title: proposal.title,
        statement: proposal.newStatement || proposal.description,
        targetMetric: proposal.newMetricOrValue || 'Updated Target',
        provenance: 'confirmed_user',
        assignedAgentIds: ['role_4_workload', 'role_6a_compute'],
        version: 1,
        updatedAt: now,
        lastChangeNote: 'Added mid-pursuit',
      });
    }
  } else if (proposal.layer === 'design') {
    const dAgent = proposal.designAgentId || 'role_7_mdc';
    next.agents[dAgent].memory.reworkDirective = `${proposal.title}: ${proposal.description}`;
    if (proposal.createsUpwardDeviation && allowDeviationConflict) {
      const rIdx = next.requirements.findIndex((r) => r.reqId === proposal.targetReqId);
      if (rIdx >= 0) {
        next.requirements[rIdx].provenance = 'deviation_flagged';
        next.requirements[rIdx].lastChangeNote =
          proposal.upwardDeviationReason || proposal.description;
      }
    }
  }

  next = syncRequirementsIntoAgentMemory(next);

  report.invalidatedAgentsInOrder.forEach((aid, idx) => {
    const st = next.agents[aid];
    if (
      proposal.layer === 'design' &&
      proposal.createsUpwardDeviation &&
      allowDeviationConflict &&
      idx === 0
    ) {
      st.status = 'conflict';
      st.conflictDetail =
        proposal.upwardDeviationReason || 'Upward requirement deviation flagged by Principal Architect.';
    } else {
      st.status = 'out_of_sync';
      st.staleReason = `Invalidated by ${next.pursuitVersionTag} (${proposal.title})`;
    }
  });

  next.stageStatus =
    proposal.createsUpwardDeviation && allowDeviationConflict
      ? 'rework_in_progress'
      : 'agents_running';
  next.designDocument.principalCoherenceStatus =
    proposal.createsUpwardDeviation && allowDeviationConflict
      ? 'conflict_blocked'
      : 'rework_required';
  next.designDocument.cosCompiledMarkdown = null;
  next.stagedImpactReport = null;

  next.changeLog.unshift({
    id: nextPursuitUid('cl'),
    versionTag: next.pursuitVersionTag,
    timestamp: now,
    layer: proposal.layer,
    summary: `${proposal.title} — ${report.invalidatedAgentsInOrder.length} track(s) invalidated, ${report.untouchedAgents.length} preserved.`,
    impactedAgents: report.invalidatedAgentsInOrder,
    author: 'Pursuit Team / Principal Architect',
  });

  next.commentary.push({
    id: nextPursuitUid('cm', 'commit'),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'agent_handoff',
    fromActor: 'Principal System Architect',
    toActor: report.invalidatedAgentsInOrder.map((a) => getAgentSpec(a).wbsCode).join(', '),
    message: `Committed ${next.pursuitVersionTag} (${proposal.title}). Preserved ${report.untouchedAgents.length} valid component(s); queued ${report.invalidatedAgentsInOrder.length} impacted component(s) for prerequisite-ordered re-sync.`,
    relatedReqIds: report.affectedReqIds,
  });

  return next;
}

export function finalizeProposalWithCoS(
  branch: PursuitBranchPayload,
  viewMode: DealViewMode
): PursuitBranchPayload {
  const next = runPrincipalCoherenceAudit(branch);
  const now = new Date().toISOString();

  const hasBlockers =
    next.designDocument.principalCoherenceStatus === 'conflict_blocked' ||
    AGENT_DAG_SPECS.some((s) => !isAgentSatisfiedForDownstream(next.agents[s.agentId]));

  if (!hasBlockers) {
    AGENT_DAG_SPECS.forEach((s) => {
      if (next.agents[s.agentId].status !== 'dormant_opt_in') {
        next.agents[s.agentId].status = 'finalized';
      }
    });
    next.stageStatus = 'proposal_finalized';
    next.designDocument.principalCoherenceStatus = 'signed_off';
    next.designDocument.finalizedAt = now;
  }

  const lines: string[] = [
    `# ${next.strategy.clientName} — ${next.strategy.mandateTitle}`,
    `**Pursuit Version:** ${next.pursuitVersionTag} (${next.branchLabel}) | **Requirement Baseline:** ${next.reqSetVersionTag} | **Governance View:** ${viewMode.toUpperCase()}`,
    `**Archetype:** ${next.strategy.pursuitArchetypeLabel} | **Topology:** ${next.strategy.spatialTopology.replace(/_/g, ' ')} | **Duration:** ${next.strategy.contractDurationLabel}`,
    `**Lifecycle Status:** ${next.stageStatus.toUpperCase()}`,
    '',
    '## 1. Executive Vision & Strategic Framing',
    next.strategy.narrativeVision,
    '',
    '## 2. Itemized Requirements Register & Provenance',
    ...next.requirements.map(
      (r) =>
        `- **${r.reqId} (v${r.version} · ${r.provenance.toUpperCase()}):** *${r.title}* — ${r.statement} (**Target:** \`${r.targetMetric}\`)`
    ),
    '',
    '## 3. Functional & Technical Component Architecture (Phase A Contract Structure)',
  ];

  AGENT_DAG_SPECS.forEach((spec) => {
    const st = next.agents[spec.agentId];
    if (st.status === 'dormant_opt_in') return;
    if (viewMode === 'external' && spec.agentId === 'role_10_finance') {
      lines.push(
        `### ${spec.wbsCode} — ${spec.shortTitle} [EXTERNAL CLIENT-SAFE MASK]`,
        `- **Status:** ${st.status.toUpperCase()} (${st.output?.outputVersionTag || 'Pending'})`,
        '- *Internal margin, working-capital MCR trough, and contingency buffers withheld in External View.*',
        ''
      );
      return;
    }
    lines.push(
      `### ${spec.wbsCode} — ${spec.shortTitle} (${spec.roleLabel})`,
      `- **Status:** ${st.status.toUpperCase()} | **Output Version:** ${st.output?.outputVersionTag || 'Pending'}`,
      `- **Headline:** ${st.output?.macro.headline || 'Awaiting prerequisite completion'}`,
      `- **Key Metrics:** ${st.output ? st.output.macro.kpis.map((k) => `${k.label}: ${k.value} [${k.tag}]`).join(' · ') : 'Pending'}`,
      `- **Trade-Off Note:** ${st.output?.macro.primaryTradeOffPlaceholder || 'Pending'}`,
      ''
    );
  });

  lines.push(
    '## 4. Principal System Architect Coherence & Open Customer Dependencies',
    ...next.designDocument.principalAuditNotes.map((n) => `- ${n}`),
    ...(next.designDocument.openCustomerDependencies.length > 0
      ? [
          '',
          '### Open Customer Clarifications / Dependencies',
          ...next.designDocument.openCustomerDependencies.map((d) => `- ${d}`),
        ]
      : []),
    '',
    '## 5. Pre-Proposal Pursuit Version & Change Log',
    ...next.changeLog.map(
      (c) => `- **${c.versionTag}** (${c.layer.toUpperCase()} · ${c.timestamp.slice(0, 16).replace('T', ' ')}): ${c.summary}`
    )
  );

  next.designDocument.cosCompiledMarkdown = lines.join('\n');
  next.designDocument.cosCompiledForView = viewMode;

  next.commentary.push({
    id: nextPursuitUid('cm', 'cos'),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'cos_milestone',
    fromActor: 'Role 11 · Chief of Staff (CoS)',
    toActor: 'User (Export Dossier Ready)',
    message: hasBlockers
      ? `Compiled interim Draft Design Document (${next.pursuitVersionTag}, ${viewMode.toUpperCase()} view). Note: resolve remaining open conflicts/unpublished tracks before stamping PROPOSAL_FINALIZED.`
      : `Principal System Architect signed off all 11 WBS tracks. Compiled finalized Proposal Dossier (${next.pursuitVersionTag}, ${viewMode.toUpperCase()} view) ready for download.`,
  });

  return next;
}

export function processUnstructuredCommentaryTurn(
  branch: PursuitBranchPayload,
  userUtterance: string
): PursuitBranchPayload {
  let next = deepClone(branch);
  const clean = userUtterance.trim();
  if (!clean) return next;
  const low = clean.toLowerCase();
  const now = new Date().toISOString();

  const userTurnId = nextPursuitUid('cm', 'user');
  const curLedgerPreview =
    next.intakeLedger ?? createEmptyIntakeLedger(next.strategy.clientName, 'ai_factory');
  const previewExt = extractIntakeLedgerPatchFromUtterance(clean, curLedgerPreview);
  const linkedFieldKeys = deriveLinkedIntakeFields(previewExt.ledgerPatch);

  next.commentary.push({
    id: userTurnId,
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'user_turn',
    fromActor: 'User',
    message: clean,
    linkedFieldKeys: linkedFieldKeys.length > 0 ? linkedFieldKeys : undefined,
    isDecisionSummary: linkedFieldKeys.length > 0,
  });

  const isPostFreeze =
    next.stageStatus !== 'discovery' && next.stageStatus !== 'clarifying';

  if (
    isPostFreeze &&
    (low.includes('change') ||
      low.includes('corrigendum') ||
      low.includes('increase') ||
      low.includes('reduce') ||
      low.includes('cap') ||
      low.includes('shift') ||
      low.includes('instead') ||
      low.includes('containers') ||
      low.includes('mw') ||
      low.includes('ms'))
  ) {
    const isStrategyShift =
      low.includes('strategy') ||
      low.includes('aas') ||
      low.includes('hybrid') ||
      low.includes('mobile') ||
      low.includes('distributed');
    const targetReq = next.requirements[0];
    return previewMidPursuitChange(next, {
      layer: isStrategyShift ? 'strategy' : 'requirement',
      title: isStrategyShift ? 'Mid-Pursuit Strategy Update' : `Mid-Pursuit Update (${targetReq?.reqId || 'REQ-001'})`,
      description: clean,
      targetReqId: targetReq?.reqId,
      newStatement: clean,
      newMetricOrValue: clean.slice(0, 42),
    });
  }

  const extractedIds: string[] = [];

  const curLedger =
    next.intakeLedger ?? createEmptyIntakeLedger(next.strategy.clientName, 'ai_factory');
  const ledgerExt = extractIntakeLedgerPatchFromUtterance(clean, curLedger);
  if (ledgerExt.hasLedgerChange) {
    next = updateIntakeLedgerAndSync(next, ledgerExt.ledgerPatch, {
      provenance: 'user_locked',
      applyExplicitAssumptions: ledgerExt.shouldApplyAssumptions,
    });
  }

  const extracted = extractPhysicsPatchFromUtterance(clean, next);
  if (extracted.hasPhysicsChange) {
    next.strategy = { ...next.strategy, ...extracted.strategyMetaPatch };
    if (
      next.strategy.narrativeVision.startsWith('Start speaking or typing') ||
      next.strategy.narrativeVision.startsWith('Speak or type')
    ) {
      next.strategy.narrativeVision = clean;
    }
    if (Object.keys(extracted.physicsPatch).length > 0) {
      next = updateStrategyPhysicsAndRipple(next, extracted.physicsPatch);
    }
    if (Object.keys(extracted.computePatch).length > 0) {
      next = updateComputeStorageAndRipple(next, extracted.computePatch);
    }
  }

  const isMeaningful =
    ledgerExt.hasLedgerChange ||
    extracted.hasPhysicsChange ||
    isMeaningfulRequirementUtterance(clean);

  const openClarifyIdx = next.requirements.findIndex(
    (r) => r.provenance === 'open_clarification'
  );
  if (isMeaningful) {
    if (openClarifyIdx >= 0 && clean.length >= 10) {
      const item = next.requirements[openClarifyIdx];
      next.requirements[openClarifyIdx] = {
        ...item,
        statement: `${item.statement} (Confirmed: ${clean})`,
        provenance: 'confirmed_user',
        version: item.version + 1,
        updatedAt: now,
        lastChangeNote: 'Confirmed via Running Commentary',
      };
      extractedIds.push(item.reqId);
    } else {
      const newReqId = `REQ-00${next.requirements.length + 1}`;
      const isEnv =
        low.includes('container') ||
        low.includes('cooling') ||
        low.includes('power') ||
        low.includes('mw') ||
        low.includes('pue') ||
        low.includes('rugged');
      next.requirements.push({
        reqId: newReqId,
        category: isEnv ? 'environment_site' : 'workload_latency',
        title: isEnv ? 'Captured Facility / Power Constraint' : 'Captured Architecture Requirement',
        statement: clean,
        targetMetric: clean.slice(0, 42),
        provenance: 'confirmed_user',
        assignedAgentIds: isEnv
          ? ['role_7_mdc', 'role_4_workload', 'role_6a_compute']
          : ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage', 'role_6b_network'],
        version: 1,
        updatedAt: now,
      });
      extractedIds.push(newReqId);
    }
    const uTurn = next.commentary.find((c) => c.id === userTurnId);
    if (uTurn) {
      uTurn.linkedReqIds = [...extractedIds];
      uTurn.isDecisionSummary = true;
    }
  }

  next.stageStatus = 'clarifying';
  next = syncRequirementsIntoAgentMemory(next);

  const remainingOpen = next.requirements.filter(
    (r) => r.provenance === 'open_clarification'
  );

  if (isMeaningful) {
    const ledgerEval = next.intakeLedger ? evaluateCalculationLedger(next.intakeLedger) : null;
    const reqTag = extractedIds.length > 0 ? ` (${extractedIds.join(', ')})` : '';
    const consultativeReply =
      ledgerEval && ledgerEval.gateStatus === 'calculated' && ledgerEval.computed
        ? `Locked inputs${reqTag}. Verified Step-by-Step Result: ${ledgerEval.computed.wholeRacks} full racks · ${ledgerEval.computed.totalGpus.toLocaleString()} GPUs (${ledgerEval.computed.actualComputeKwConsumed.toLocaleString()} kW Compute IT, ${ledgerEval.computed.unallocatedComputeHeadroomKw} kW headroom).`
        : ledgerEval && ledgerEval.missingBlocks.length > 0
          ? `Recorded${reqTag}. ${ledgerEval.missingSummaryPrompt}`
          : remainingOpen.length > 0
            ? `Recorded${reqTag}. Swing clarification on ${remainingOpen[0].reqId}: ${remainingOpen[0].clarificationQuestion || remainingOpen[0].statement}`
            : `Recorded${reqTag}. Ready to run Step-by-Step Calculation or Freeze Requirements.`;

    next.commentary.push({
      id: nextPursuitUid('cm', 'reply'),
      timestamp: now,
      pursuitVersionTag: next.pursuitVersionTag,
      kind: 'agent_consultative',
      fromActor: 'Principal Architect',
      toActor: 'User',
      message: consultativeReply,
      relatedReqIds: extractedIds,
      linkedFieldKeys: linkedFieldKeys.length > 0 ? linkedFieldKeys : undefined,
      linkedReqIds: extractedIds.length > 0 ? extractedIds : undefined,
      isDecisionSummary: true,
      quickReplies:
        remainingOpen.length > 0
          ? [
              'Local edge loop inside each container; intermittent 5G/SATCOM sync',
              '5-Year turnkey sustainment with regional depot spares',
            ]
          : undefined,
    });
  }

  return next;
}

export function createCheckpointSnapshot(
  branch: PursuitBranchPayload,
  label: string
): PursuitCheckpointSnapshot {
  return {
    checkpointId: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    label,
    pursuitVersionTag: branch.pursuitVersionTag,
    branchId: branch.branchId,
    createdAt: new Date().toISOString(),
    payloadSnapshot: deepClone(branch),
  };
}

export function diffPursuitCheckpoints(
  left: PursuitCheckpointSnapshot,
  right: PursuitCheckpointSnapshot
): PursuitCheckpointDiff {
  const a = left.payloadSnapshot;
  const b = right.payloadSnapshot;

  const strategyChanges: string[] = [];
  if (a.strategy.pursuitArchetypeLabel !== b.strategy.pursuitArchetypeLabel) {
    strategyChanges.push(`Archetype: "${a.strategy.pursuitArchetypeLabel}" -> "${b.strategy.pursuitArchetypeLabel}"`);
  }
  if (a.strategy.workloadRegime !== b.strategy.workloadRegime) {
    strategyChanges.push(`Workload Regime: ${a.strategy.workloadRegime} -> ${b.strategy.workloadRegime}`);
  }
  if (a.strategy.spatialTopology !== b.strategy.spatialTopology) {
    strategyChanges.push(`Topology: ${a.strategy.spatialTopology} -> ${b.strategy.spatialTopology}`);
  }
  if (a.strategy.contractDurationLabel !== b.strategy.contractDurationLabel) {
    strategyChanges.push(`Duration: ${a.strategy.contractDurationLabel} -> ${b.strategy.contractDurationLabel}`);
  }

  const requirementChanges: PursuitCheckpointDiff['requirementChanges'] = [];
  const leftReqMap = new Map(a.requirements.map((r) => [r.reqId, r]));
  b.requirements.forEach((r) => {
    const prev = leftReqMap.get(r.reqId);
    if (!prev) {
      requirementChanges.push({
        reqId: r.reqId,
        changeType: 'added',
        detail: `Added: ${r.title} (${r.targetMetric})`,
      });
    } else if (
      prev.version !== r.version ||
      prev.targetMetric !== r.targetMetric ||
      prev.provenance !== r.provenance
    ) {
      requirementChanges.push({
        reqId: r.reqId,
        changeType: 'modified',
        detail: `${prev.targetMetric} [${prev.provenance}] -> ${r.targetMetric} [${r.provenance}] (v${prev.version}->v${r.version})`,
      });
    } else {
      requirementChanges.push({
        reqId: r.reqId,
        changeType: 'unchanged',
        detail: `${r.title} (${r.targetMetric})`,
      });
    }
  });

  const componentChanges: PursuitCheckpointDiff['componentChanges'] = AGENT_DAG_SPECS.map((spec) => {
    const stA = a.agents[spec.agentId];
    const stB = b.agents[spec.agentId];
    return {
      agentId: spec.agentId,
      roleLabel: spec.shortTitle,
      leftStatus: stA.status,
      rightStatus: stB.status,
      versionDelta: `${stA.output?.outputVersionTag || 'none'} -> ${stB.output?.outputVersionTag || 'none'}`,
    };
  });

  return {
    leftLabel: `${left.label} (${left.pursuitVersionTag})`,
    rightLabel: `${right.label} (${right.pursuitVersionTag})`,
    strategyChanges,
    requirementChanges,
    componentChanges,
  };
}

export function forkBranchWithStagedChange(
  workspace: PursuitWorkspaceState,
  customBranchLabel?: string
): PursuitWorkspaceState {
  const nextWs = deepClone(workspace);
  const active =
    nextWs.branches.find((b) => b.branchId === nextWs.activeBranchId) || nextWs.branches[0];
  const altIndex = nextWs.branches.length;
  const newBranchId = `branch-alt-${altIndex}-${Date.now().toString(36).slice(-3)}`;
  const forked = deepClone(active);
  forked.branchId = newBranchId;
  forked.branchLabel = customBranchLabel || `Option ${String.fromCharCode(65 + altIndex)} (Fork)`;
  forked.pursuitVersionTag = `${active.pursuitVersionTag}-Alt${String.fromCharCode(65 + altIndex)}`;

  const applied = forked.stagedImpactReport
    ? applyStagedChangeToBranch(forked, true)
    : forked;

  active.stagedImpactReport = null;

  nextWs.branches.push(applied);
  nextWs.activeBranchId = applied.branchId;
  nextWs.checkpoints.unshift(
    createCheckpointSnapshot(applied, `Forked ${applied.branchLabel}`)
  );
  return nextWs;
}


export function updateStrategyPhysicsAndRipple(
  branch: PursuitBranchPayload,
  patch: Partial<StrategyWorkloadInput>
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();

  next.hasUserConfiguredPhysics = true;
  next.strategyPhysics = {
    ...next.strategyPhysics,
    ...patch,
    modelSelector: patch.modelSelector
      ? { ...next.strategyPhysics.modelSelector, ...patch.modelSelector }
      : next.strategyPhysics.modelSelector,
    aasMix: patch.aasMix
      ? { ...next.strategyPhysics.aasMix, ...patch.aasMix }
      : next.strategyPhysics.aasMix,
    edgeFleet: patch.edgeFleet
      ? { ...next.strategyPhysics.edgeFleet, ...patch.edgeFleet }
      : next.strategyPhysics.edgeFleet,
  };

  next.strategy.sizingDirection = next.strategyPhysics.sizingDirection;
  next.strategy.workloadRegime = next.strategyPhysics.workloadRegime;
  next.strategy.spatialTopology = next.strategyPhysics.spatialTopology;
  next.strategy.contractDurationLabel = `${next.strategyPhysics.contractHorizonYears}-Year Program Horizon`;

  if (next.agents.role_4_workload.output !== null) {
    const role4Spec = getAgentSpec('role_4_workload');
    const prevNum = Number(next.agents.role_4_workload.output.outputVersionTag.split('.').pop() || '0') + 1;
    next.agents.role_4_workload.output = buildPhaseAPlaceholderOutput(
      role4Spec,
      next,
      [],
      prevNum
    );
    next.agents.role_4_workload.status = 'published';

    const downstream = getTransitiveDependentAgents(['role_4_workload']).filter(
      (id) => id !== 'role_4_workload'
    );
    let invalidatedAny = false;
    downstream.forEach((aid) => {
      if (next.agents[aid].output !== null) {
        next.agents[aid].status = 'out_of_sync';
        next.agents[aid].staleReason = 'Updated Model Selector / Strategy Physics in Wave A';
        invalidatedAny = true;
      }
    });
    if (invalidatedAny) {
      next.stageStatus = 'agents_running';
      next.designDocument.principalCoherenceStatus = 'rework_required';
      next.designDocument.cosCompiledMarkdown = null;
      next.changeLog.unshift({
        id: nextPursuitUid('cl', 'phys'),
        versionTag: next.pursuitVersionTag,
        timestamp: now,
        layer: 'strategy',
        summary: 'Adjusted Strategy / Model Selector physics -> refreshed WBS-1.2 & flagged downstream tracks OUT_OF_SYNC.',
        impactedAgents: downstream,
        author: 'User / Role 4 Model Selector',
      });
    }
  }

  return next;
}


export function updateComputeStorageAndRipple(
  branch: PursuitBranchPayload,
  patch: Partial<ComputeStorageDesignInput>
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const baseCs =
    next.computeStorageDesign ?? createDefaultComputeStorageInput(next.strategyPhysics);

  next.hasUserConfiguredPhysics = true;
  next.computeStorageDesign = {
    ...baseCs,
    ...patch,
    runtimeLadder: patch.runtimeLadder
      ? { ...baseCs.runtimeLadder, ...patch.runtimeLadder }
      : baseCs.runtimeLadder,
  };

  // Re-publish Role 6a & Role 5 immediately if Wave B1 already published, and flag Wave B2..D OUT_OF_SYNC!
  const b1Ids = ['role_6a_compute', 'role_5_runtime_storage'] as const;
  let refreshedAny = false;
  b1Ids.forEach((aid) => {
    const st = next.agents[aid];
    if (st.output !== null) {
      const spec = getAgentSpec(aid);
      const prevNum = Number(st.output.outputVersionTag.split('.').pop() || '0') + 1;
      st.output = buildPhaseAPlaceholderOutput(spec, next, st.memory.upstreamInputsReceived, prevNum);
      st.status = 'published';
      st.staleReason = null;
      refreshedAny = true;
    }
  });

  if (refreshedAny) {
    const downstream = getTransitiveDependentAgents(['role_6a_compute', 'role_5_runtime_storage']).filter(
      (id) => id !== 'role_6a_compute' && id !== 'role_5_runtime_storage'
    );
    let invalidatedAny = false;
    downstream.forEach((aid) => {
      if (next.agents[aid].output !== null) {
        next.agents[aid].status = 'out_of_sync';
        next.agents[aid].staleReason = 'Updated Compute Rack / Runtime Ladder / Storage Tiers in Wave B1';
        invalidatedAny = true;
      }
    });
    if (invalidatedAny) {
      next.stageStatus = 'agents_running';
      next.designDocument.principalCoherenceStatus = 'rework_required';
      next.designDocument.cosCompiledMarkdown = null;
      next.changeLog.unshift({
        id: nextPursuitUid('cl', 'b2'),
        versionTag: next.pursuitVersionTag,
        timestamp: now,
        layer: 'design',
        summary: 'Adjusted Wave B1 Compute Rack / Runtime Ladder / Storage Tiers -> refreshed WBS-2.1/2.2 & flagged Wave B2..D OUT_OF_SYNC.',
        impactedAgents: downstream,
        author: 'User / Role 6a & Role 5',
      });
    }
  }

  return next;
}


/**
 * Monotonic Gated Intake Ledger Updater:
 * Merges newly supplied user fields WITHOUT wiping earlier locked fields, syncs client/location
 * metadata, and refreshes Role 4 & Role 6a ONLY when the Calculation Gate opens.
 */
export function updateIntakeLedgerAndSync(
  branch: PursuitBranchPayload,
  patch: IntakeLedgerPatch,
  opts?: {
    provenance?: 'user_locked' | 'assumed_by_request';
    applyExplicitAssumptions?: boolean;
    forceCascadeNow?: boolean;
  }
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const baseLedger =
    next.intakeLedger ?? createEmptyIntakeLedger(next.strategy.clientName, 'ai_factory');

  let updatedLedger = mergeIntakeLedgerPatch(
    baseLedger,
    patch,
    opts?.provenance || 'user_locked'
  );
  if (opts?.applyExplicitAssumptions) {
    updatedLedger = applyExplicitAssumptionsForMissing(updatedLedger);
  }
  next.intakeLedger = updatedLedger;

  if (updatedLedger.clientName) {
    next.strategy.clientName = updatedLedger.clientName;
    if (
      next.strategy.mandateTitle === 'New Architecture Pursuit' ||
      next.strategy.mandateTitle === 'Open Discovery Pursuit'
    ) {
      next.strategy.mandateTitle = `${updatedLedger.clientName} — AI Factory Architecture`;
    }
  }
  if (updatedLedger.locationCity) {
    next.strategy.deploymentFootprintLabel = `${updatedLedger.locationCity} Site · ${
      updatedLedger.totalFacilityMw ? `${updatedLedger.totalFacilityMw} MW Facility` : 'Pending Power Budget'
    }`;
  }
  if (updatedLedger.contractHorizonYears) {
    next.strategy.contractDurationLabel = `${updatedLedger.contractHorizonYears}-Year Program Horizon`;
    next.strategyPhysics.contractHorizonYears = updatedLedger.contractHorizonYears;
  }

  const evalRes = evaluateCalculationLedger(updatedLedger);
  if (evalRes.gateStatus === 'calculated' && evalRes.computed) {
    next.hasUserConfiguredPhysics = true;
    next.strategy.sizingDirection = 'top_down_envelope';
    next.strategy.workloadRegime = 'multi_tenant_aas';
    next.strategy.pursuitArchetypeLabel = `AI Factory (${updatedLedger.totalFacilityMw} MW · ${updatedLedger.locationCity || 'Site TBD'})`;
    next.strategyPhysics.sizingDirection = 'top_down_envelope';
    next.strategyPhysics.workloadRegime = 'multi_tenant_aas';
    next.strategyPhysics.targetItEnvelopeMw = evalRes.computed.netUsableItMw;

    // Sync workload bucket shares into aasMix cleanly so no stale 40/10/30/20 defaults survive anywhere!
    if (updatedLedger.workloadBuckets.length > 0) {
      let bm = 0;
      let ft = 0;
      let maas = 0;
      let ag = 0;
      updatedLedger.workloadBuckets.forEach((b) => {
        const l = b.label.toLowerCase();
        if (l.includes('gpu') || l.includes('bare')) bm += b.sharePct;
        else if (l.includes('fine')) ft += b.sharePct;
        else if (l.includes('maas') || l.includes('mass') || l.includes('token')) maas += b.sharePct;
        else ag += b.sharePct;
      });
      next.strategyPhysics.aasMix = {
        bareMetalGpuAasPct: Math.round(bm),
        fineTuningAasPct: Math.round(ft),
        serverlessMaasPct: Math.round(maas),
        agenticRagAasPct: Math.round(ag),
      };
    }

    // Refresh Wave A immediately; for downstream published waves, respect syncMode ('manual_queue' vs 'auto_cascade')!
    const useManualQueue = next.syncMode === 'manual_queue' && !opts?.forceCascadeNow;
    const orderedWaves: AgentWaveId[] = ['wave_a', 'wave_b1', 'wave_b2', 'wave_c', 'wave_d'];
    const cascadedIds: SpecialistAgentId[] = [];
    const queuedDownstreamWaves = new Set<AgentWaveId>();

    orderedWaves.forEach((wId) => {
      AGENT_DAG_SPECS.filter((s) => s.wave === wId).forEach((spec) => {
        const st = next.agents[spec.agentId];
        if (st.status === 'dormant_opt_in' || st.output === null) return;
        if (useManualQueue && wId !== 'wave_a') {
          st.status = 'out_of_sync';
          st.staleReason = `Queued upstream change (${updatedLedger.totalFacilityMw} MW / PUE ${evalRes.computed!.effectivePueRatio}) — click Recalculate All Waves`;
          queuedDownstreamWaves.add(wId);
          return;
        }
        const freshUpstreams: UpstreamHandoffDigest[] = spec.dependsOn
          .filter((depId) => next.agents[depId].status !== 'dormant_opt_in' && next.agents[depId].output !== null)
          .map((depId) => ({
            fromAgentId: depId,
            fromRoleLabel: getAgentSpec(depId).roleLabel,
            fromOutputVersion: next.agents[depId].output!.outputVersionTag,
            interfaceContractNote: next.agents[depId].output!.macro.downstreamInterfaceSummary,
          }));
        st.memory.upstreamInputsReceived = freshUpstreams;
        const prevNum = Number(st.output.outputVersionTag.split('.').pop() || '0') + 1;
        st.output = buildPhaseAPlaceholderOutput(spec, next, freshUpstreams, prevNum);
        st.status = 'published';
        st.staleReason = null;
        st.conflictDetail = null;
        cascadedIds.push(spec.agentId);
      });
    });

    if (queuedDownstreamWaves.size > 0) {
      next.pendingSyncQueue = (next.pendingSyncQueue || []).concat([
        {
          id: nextPursuitUid('pq'),
          timestamp: now,
          summary: `Refined sizing (${updatedLedger.totalFacilityMw} MW · PUE ${evalRes.computed.effectivePueRatio} → ${evalRes.computed.wholeRacks} Racks)`,
          severity: 'high_impact',
          impactedWaves: Array.from(queuedDownstreamWaves),
        },
      ]);
      next.designDocument.cosCompiledMarkdown = null;
    }

    if (cascadedIds.length > 0) {
      // Clear stale compiled proposal Markdown so old numbers are never displayed in Stage 7!
      next.designDocument.cosCompiledMarkdown = null;
      if (next.stageStatus === 'proposal_finalized') {
        next.stageStatus = 'principal_review';
      }
      next.changeLog.unshift({
        id: nextPursuitUid('cl', 'ledger'),
        versionTag: next.pursuitVersionTag,
        timestamp: now,
        layer: 'strategy',
        summary: `Waterfalled refined parameters (${updatedLedger.totalFacilityMw} MW → ${evalRes.computed.wholeRacks} racks, ${evalRes.computed.totalGpus} GPUs) across ${cascadedIds.length} active track(s).`,
        impactedAgents: cascadedIds,
        author: 'User / Calculation Ledger Waterfall',
      });
    }
  } else {
    // Gate returned to awaiting_inputs (e.g., user cleared a required parameter):
    // WIPE all prior calculated outputs so ZERO numbers derived from old parameters remain on screen!
    next.hasUserConfiguredPhysics = false;
    next.designDocument.cosCompiledMarkdown = null;
    next.designDocument.principalCoherenceStatus = 'pending_waves';
    const enabledOptSet = new Set(next.enabledOptionalSpecialists || []);
    AGENT_DAG_SPECS.forEach((spec) => {
      const st = next.agents[spec.agentId];
      if (spec.optionalSpecialist && !enabledOptSet.has(spec.agentId)) {
        st.output = null;
        st.status = 'dormant_opt_in';
        return;
      }
      if (st.output !== null) {
        st.output = null;
        st.status = spec.dependsOn.length === 0 ? 'listening' : 'waiting_prereq';
        st.staleReason = null;
        st.conflictDetail = null;
        st.memory.upstreamInputsReceived = [];
      }
    });
    if (next.stageStatus !== 'discovery' && next.stageStatus !== 'clarifying') {
      next.stageStatus = 'discovery';
    }
  }

  return next;
}


/**
 * Updates Wave B2 (`WBS-2.3`) Network Fabric & Physical Cabling inputs, refreshes `role_6b_network`,
 * and waterfalls downstream Wave C & Wave D tracks cleanly.
 */
export function updateNetworkFabricAndRipple(
  branch: PursuitBranchPayload,
  patch: Partial<NetworkFabricDesignInput>
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const baseNet =
    next.networkFabricDesign ?? createDefaultNetworkFabricInput(next.strategyPhysics);

  const prevModified = new Set(baseNet.userModifiedFields || []);
  Object.keys(patch).forEach((k) => {
    if (k !== 'userModifiedFields') prevModified.add(k);
  });

  next.networkFabricDesign = {
    ...baseNet,
    ...patch,
    userModifiedFields: Array.from(prevModified),
  };

  const netSpec = getAgentSpec('role_6b_network');
  const netState = next.agents.role_6b_network;
  const freshUpstreams: UpstreamHandoffDigest[] = netSpec.dependsOn
    .filter((depId) => next.agents[depId].status !== 'dormant_opt_in' && next.agents[depId].output !== null)
    .map((depId) => ({
      fromAgentId: depId,
      fromRoleLabel: getAgentSpec(depId).roleLabel,
      fromOutputVersion: next.agents[depId].output!.outputVersionTag,
      interfaceContractNote: next.agents[depId].output!.macro.downstreamInterfaceSummary,
    }));
  netState.memory.upstreamInputsReceived = freshUpstreams;
  const prevNum = netState.output
    ? Number(netState.output.outputVersionTag.split('.').pop() || '0') + 1
    : 0;
  netState.output = buildPhaseAPlaceholderOutput(netSpec, next, freshUpstreams, prevNum);
  netState.status = 'published';
  netState.staleReason = null;
  netState.conflictDetail = null;

  const downstream = getTransitiveDependentAgents(['role_6b_network']).filter(
    (id) => id !== 'role_6b_network'
  );
  const cascaded: SpecialistAgentId[] = ['role_6b_network'];
  downstream.forEach((aid) => {
    const dst = next.agents[aid];
    if (dst.output !== null && dst.status !== 'dormant_opt_in') {
      const dSpec = getAgentSpec(aid);
      const dUp: UpstreamHandoffDigest[] = dSpec.dependsOn
        .filter((d) => next.agents[d].status !== 'dormant_opt_in' && next.agents[d].output !== null)
        .map((d) => ({
          fromAgentId: d,
          fromRoleLabel: getAgentSpec(d).roleLabel,
          fromOutputVersion: next.agents[d].output!.outputVersionTag,
          interfaceContractNote: next.agents[d].output!.macro.downstreamInterfaceSummary,
        }));
      dst.memory.upstreamInputsReceived = dUp;
      const dVer = Number(dst.output.outputVersionTag.split('.').pop() || '0') + 1;
      dst.output = buildPhaseAPlaceholderOutput(dSpec, next, dUp, dVer);
      dst.status = 'published';
      dst.staleReason = null;
      cascaded.push(aid);
    }
  });

  if (cascaded.length > 1) {
    next.designDocument.cosCompiledMarkdown = null;
  }

  const csInput =
    next.computeStorageDesign ?? createDefaultComputeStorageInput(next.strategyPhysics);
  const evalNet = evaluateNetworkFabricDesign(
    next.strategyPhysics,
    csInput,
    next.networkFabricDesign,
    next.intakeLedger
  );

  next.changeLog.unshift({
    id: nextPursuitUid('cl', 'net'),
    versionTag: next.pursuitVersionTag,
    timestamp: now,
    layer: 'design',
    summary: `Updated WBS-2.3 Network & Cabling (${evalNet.headlineSummary}).`,
    impactedAgents: cascaded,
    author: 'Network & Interconnect Architect',
  });

  return next;
}

/**
 * Explicitly activates or deactivates an optional specialist (`role_12_research` Bespoke Research
 * or `role_3_sovereignty` Sovereignty & Security Enclaves) on the active deal.
 */
export function toggleOptionalSpecialist(
  branch: PursuitBranchPayload,
  agentId: SpecialistAgentId,
  enabled: boolean,
  bespokePrompt?: string
): PursuitBranchPayload {
  let next = deepClone(branch);
  const spec = getAgentSpec(agentId);
  if (!spec.optionalSpecialist) return next;
  const now = new Date().toISOString();

  const currentSet = new Set(next.enabledOptionalSpecialists || []);
  if (enabled) currentSet.add(agentId);
  else currentSet.delete(agentId);
  next.enabledOptionalSpecialists = Array.from(currentSet);

  const st = next.agents[agentId];
  if (!enabled) {
    st.status = 'dormant_opt_in';
    st.output = null;
    st.staleReason = null;
    st.conflictDetail = null;
    return next;
  }

  if (bespokePrompt && bespokePrompt.trim()) {
    const newReqId = `REQ-00${next.requirements.length + 1}`;
    next.requirements.push({
      reqId: newReqId,
      category: agentId === 'role_3_sovereignty' ? 'sovereignty_security' : 'strategy',
      title:
        agentId === 'role_3_sovereignty'
          ? 'Explicit Sovereign Enclave Mandate'
          : 'Bespoke Research Request',
      statement: bespokePrompt.trim(),
      targetMetric: bespokePrompt.trim().slice(0, 42),
      provenance: 'confirmed_user',
      assignedAgentIds: [agentId],
      version: 1,
      updatedAt: now,
    });
    next = syncRequirementsIntoAgentMemory(next);
  }

  const activatedState = next.agents[agentId];
  activatedState.output = buildPhaseAPlaceholderOutput(spec, next, [], 0);
  activatedState.status = 'published';
  activatedState.staleReason = null;
  activatedState.conflictDetail = null;

  next.commentary.push({
    id: nextPursuitUid('cm', 'opt-on'),
    timestamp: now,
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'agent_handoff',
    fromActor: 'Principal Architect',
    toActor: `${spec.roleLabel} (${spec.wbsCode})`,
    message: bespokePrompt?.trim()
      ? `Activated ${spec.roleLabel} (${spec.wbsCode}) on this deal for: "${bespokePrompt.trim()}".`
      : `Activated optional specialist ${spec.roleLabel} (${spec.wbsCode}) on this deal.`,
  });

  return next;
}


export function isMeaningfulRequirementUtterance(text: string): boolean {
  const clean = (text || '').trim();
  if (clean.length < 12) return false;
  const low = clean.toLowerCase().replace(/[.?!,]+$/g, '').trim();

  const fillerExact = new Set([
    'understood', 'ok', 'okay', 'got it', 'yes', 'no', 'sure', 'thanks', 'thank you',
    'hello', 'hi', 'are you there', 'can you hear me', 'what next', "what's next",
    'whats next', 'go ahead', 'continue', 'proceed', 'sounds good', 'makes sense',
    'right', 'correct', 'fine', 'strategy know',
  ]);
  if (fillerExact.has(low)) return false;

  if (
    /^(what|how|can you|do you|are you|who|where|why)\b/i.test(low) &&
    !/(\d+|mw|kw|pue|sla|gpu|rack|gb|tb|ms|ghz|gbps|fiber|copper|dac|aec|nvl|mi4|hgx|h200|b200|ashrae|seismic|sovereign|air.?gap|container|bnm|chiller|cdu|ups|2n|n\+1)/i.test(
      low
    )
  ) {
    return false;
  }

  return /(\d+|mw|kw|pue|sla|gpu|rack|storage|network|switch|cable|fiber|copper|infiniband|roce|nvme|kv|maas|gpuaas|agentic|sovereign|enclave|air.?gap|hsm|dva|container|mdc|bnm|hall|cooling|dlc|chiller|ashrae|ups|2n|redundan|seismic|latency|ms|gbps|tb|budget|horizon|year|location|site|mumbai|chennai|dharamshala|himachal|delhi|guwahati|bengaluru|hyderabad|pune)/i.test(
    low
  );
}

function deriveLinkedIntakeFields(patch: IntakeLedgerPatch): IntakeFieldKey[] {
  const keys: IntakeFieldKey[] = [];
  if (patch.clientName !== undefined) keys.push('clientName');
  if (patch.locationCity !== undefined) keys.push('locationCity');
  if (patch.contractHorizonYears !== undefined) keys.push('contractHorizonYears');
  if (patch.totalFacilityMw !== undefined) keys.push('totalFacilityMw');
  if (patch.pueValue !== undefined || patch.pueMode !== undefined) keys.push('pue');
  if (patch.slaAllowancePct !== undefined) keys.push('slaAllowancePct');
  if (patch.nonComputeOverheadPct !== undefined) keys.push('nonComputeOverheadPct');
  if (patch.workloadBuckets !== undefined || patch.upsertBucket !== undefined) {
    keys.push('workloadBuckets');
  }
  if (
    patch.acceleratorPresetId !== undefined ||
    patch.acceleratorLabel !== undefined ||
    patch.gpusPerRack !== undefined ||
    patch.kwPerRack !== undefined
  ) {
    keys.push('acceleratorAndRack');
  }
  return keys;
}

export interface TurnDeletionImpactReport {
  turnId: string;
  turnText: string;
  hasDesignImpact: boolean;
  impactedFields: IntakeFieldKey[];
  impactedReqIds: string[];
  impactedWaveLabels: string[];
  summaryNote: string;
}

export function analyzeTurnDeletionImpact(
  branch: PursuitBranchPayload,
  turnId: string
): TurnDeletionImpactReport {
  const entry = branch.commentary.find((c) => c.id === turnId);
  if (!entry) {
    return {
      turnId,
      turnText: '',
      hasDesignImpact: false,
      impactedFields: [],
      impactedReqIds: [],
      impactedWaveLabels: [],
      summaryNote: 'Entry not found.',
    };
  }

  const fields = new Set<IntakeFieldKey>(entry.linkedFieldKeys || []);
  const reqIds = new Set<string>([...(entry.linkedReqIds || []), ...(entry.relatedReqIds || [])]);

  if (fields.size === 0 && entry.kind === 'user_turn' && branch.intakeLedger) {
    const ext = extractIntakeLedgerPatchFromUtterance(entry.message, branch.intakeLedger);
    deriveLinkedIntakeFields(ext.ledgerPatch).forEach((k) => fields.add(k));
  }

  const activeReqIds = Array.from(reqIds).filter((id) =>
    branch.requirements.some((r) => r.reqId === id)
  );
  const activeFields = Array.from(fields).filter(
    (k) => branch.intakeLedger && branch.intakeLedger.fieldProvenance[k] !== 'missing'
  );

  const hasDesignImpact = activeFields.length > 0 || activeReqIds.length > 0;
  const impactedWaveLabels: string[] = [];
  if (activeFields.length > 0) {
    impactedWaveLabels.push('Wave A (Sizing Ledger)', 'Wave B1 (Compute)', 'Wave B2 (Network)', 'Wave C (MDC/PUE)');
  } else if (activeReqIds.length > 0) {
    impactedWaveLabels.push('Requirements Register & Assigned Specialists');
  }

  return {
    turnId,
    turnText: entry.message,
    hasDesignImpact,
    impactedFields: activeFields,
    impactedReqIds: activeReqIds,
    impactedWaveLabels,
    summaryNote: hasDesignImpact
      ? `Deleting this turn impacts ${[
          activeFields.length > 0 ? `locked field(s): ${activeFields.join(', ')}` : '',
          activeReqIds.length > 0 ? `requirement(s): ${activeReqIds.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join(' and ')}.`
      : 'No active design parameters depend on this turn — safe to delete cleanly.',
  };
}

export function deleteCommentaryTurnWithImpact(
  branch: PursuitBranchPayload,
  turnId: string,
  updateDesign: boolean
): PursuitBranchPayload {
  const report = analyzeTurnDeletionImpact(branch, turnId);
  let next = deepClone(branch);
  next.commentary = next.commentary.filter((c) => c.id !== turnId);

  if (!updateDesign || !report.hasDesignImpact) {
    return next;
  }

  if (report.impactedReqIds.length > 0) {
    const dropSet = new Set(report.impactedReqIds);
    next.requirements = next.requirements.filter((r) => !dropSet.has(r.reqId));
    next = syncRequirementsIntoAgentMemory(next);
  }

  if (report.impactedFields.length > 0 && next.intakeLedger) {
    const clearPatch: IntakeLedgerPatch = {};
    report.impactedFields.forEach((f) => {
      if (f === 'locationCity') clearPatch.locationCity = null;
      if (f === 'contractHorizonYears') clearPatch.contractHorizonYears = null;
      if (f === 'totalFacilityMw') clearPatch.totalFacilityMw = null;
      if (f === 'pue') clearPatch.pueValue = null;
      if (f === 'slaAllowancePct') clearPatch.slaAllowancePct = null;
      if (f === 'nonComputeOverheadPct') clearPatch.nonComputeOverheadPct = null;
      if (f === 'workloadBuckets') clearPatch.workloadBuckets = [];
      if (f === 'acceleratorAndRack') {
        clearPatch.gpusPerRack = null;
        clearPatch.kwPerRack = null;
      }
    });
    next = updateIntakeLedgerAndSync(next, clearPatch, { provenance: 'user_locked' });
  }

  next.pendingSyncQueue = (next.pendingSyncQueue || []).concat([
    {
      id: nextPursuitUid('pq', 'del'),
      timestamp: new Date().toISOString(),
      summary: `Reverted deleted chat inputs (${report.impactedFields.join(', ') || report.impactedReqIds.join(', ')})`,
      severity: 'high_impact',
      impactedWaves: ['wave_a', 'wave_b1', 'wave_b2', 'wave_c'],
    },
  ]);

  return next;
}

export function pruneNonDesignChatter(branch: PursuitBranchPayload): {
  nextBranch: PursuitBranchPayload;
  prunedCount: number;
} {
  const next = deepClone(branch);
  const kept = next.commentary.filter((entry, idx) => {
    if (
      idx === 0 ||
      entry.isDecisionSummary ||
      entry.kind === 'agent_handoff' ||
      entry.kind === 'principal_impact' ||
      entry.kind === 'cos_milestone'
    ) {
      return true;
    }
    const impact = analyzeTurnDeletionImpact(branch, entry.id);
    return impact.hasDesignImpact;
  });
  const prunedCount = next.commentary.length - kept.length;
  next.commentary = kept;
  return { nextBranch: next, prunedCount };
}

export function updateSiteMdcDesignAndSync(
  branch: PursuitBranchPayload,
  patch: Partial<SiteMdcDesignInput>
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const baseMdc = next.siteMdcDesign ?? createDefaultSiteMdcInput();
  next.siteMdcDesign = {
    ...baseMdc,
    ...patch,
    pueDecisionStatus:
      patch.pueDecisionStatus !== undefined ? patch.pueDecisionStatus : 'pending_review',
  };

  const mdcSpec = getAgentSpec('role_7_mdc');
  const mdcState = next.agents.role_7_mdc;
  const freshUp: UpstreamHandoffDigest[] = mdcSpec.dependsOn
    .filter((d) => next.agents[d].status !== 'dormant_opt_in' && next.agents[d].output !== null)
    .map((d) => ({
      fromAgentId: d,
      fromRoleLabel: getAgentSpec(d).roleLabel,
      fromOutputVersion: next.agents[d].output!.outputVersionTag,
      interfaceContractNote: next.agents[d].output!.macro.downstreamInterfaceSummary,
    }));
  const prevVer = mdcState.output
    ? Number(mdcState.output.outputVersionTag.split('.').pop() || '0') + 1
    : 0;
  mdcState.memory.upstreamInputsReceived = freshUp;
  mdcState.output = buildPhaseAPlaceholderOutput(mdcSpec, next, freshUp, prevVer);
  mdcState.status = 'published';
  mdcState.staleReason = null;

  if (next.agents.role_10_finance.output !== null) {
    if (next.syncMode === 'manual_queue') {
      next.agents.role_10_finance.status = 'out_of_sync';
      next.agents.role_10_finance.staleReason = 'Updated Site Thermal / Electrical Plant (WBS-3.1)';
      next.pendingSyncQueue = (next.pendingSyncQueue || []).concat([
        {
          id: nextPursuitUid('pq', 'mdc'),
          timestamp: now,
          summary: `Updated WBS-3.1 Site Cooling/Electrical (${next.siteMdcDesign.coolingPlant.replace(/_/g, ' ')}, ${next.siteMdcDesign.electricalRedundancy.replace(/_/g, ' ')})`,
          severity: 'minor',
          impactedWaves: ['wave_d'],
        },
      ]);
    } else {
      const fSpec = getAgentSpec('role_10_finance');
      const fVer = Number(next.agents.role_10_finance.output.outputVersionTag.split('.').pop() || '0') + 1;
      next.agents.role_10_finance.output = buildPhaseAPlaceholderOutput(
        fSpec,
        next,
        next.agents.role_10_finance.memory.upstreamInputsReceived,
        fVer
      );
      next.agents.role_10_finance.status = 'published';
    }
  }
  return next;
}

export function applyPueReconciliationChoice(
  branch: PursuitBranchPayload,
  choice: 'keep_contractual' | 'adopt_engineered',
  playbook?: AnchorPlaybookSet
): PursuitBranchPayload {
  let next = deepClone(branch);
  const baseMdc = next.siteMdcDesign ?? createDefaultSiteMdcInput();
  const csIn = next.computeStorageDesign ?? createDefaultComputeStorageInput(next.strategyPhysics);
  const netIn = next.networkFabricDesign ?? createDefaultNetworkFabricInput(next.strategyPhysics);

  const siteEval = evaluateSiteThermalAndPue({
    locationCity: next.intakeLedger?.locationCity,
    intakeLedger: next.intakeLedger,
    strategyPhysics: next.strategyPhysics,
    computeDesign: csIn,
    networkDesign: netIn,
    siteMdcInput: baseMdc,
    playbook,
  });

  if (choice === 'keep_contractual') {
    next.siteMdcDesign = { ...baseMdc, pueDecisionStatus: 'keep_contractual' };
    next.commentary.push({
      id: nextPursuitUid('cm', 'pue-keep'),
      timestamp: new Date().toISOString(),
      pursuitVersionTag: next.pursuitVersionTag,
      kind: 'agent_consultative',
      fromActor: 'MDC, Site Climate & MEP Architect (WBS-3.1)',
      message: `Kept Contractual Expected PUE (${siteEval.contractualTargetPue ?? 'Locked'}) as design baseline while logging Site-Engineered PUE (${siteEval.engineeredAnnualPue}) as reference buffer.`,
      isDecisionSummary: true,
    });
    return next;
  }

  next.siteMdcDesign = { ...baseMdc, pueDecisionStatus: 'adopted_engineered' };
  next = updateIntakeLedgerAndSync(
    next,
    {
      pueMode: 'pue_ratio',
      pueValue: siteEval.engineeredAnnualPue,
      userConfirmedCalculation: true,
    },
    { provenance: 'user_locked', forceCascadeNow: true }
  );
  next.pendingSyncQueue = [];
  next.commentary.push({
    id: nextPursuitUid('cm', 'pue-adopt'),
    timestamp: new Date().toISOString(),
    pursuitVersionTag: next.pursuitVersionTag,
    kind: 'agent_consultative',
    fromActor: 'MDC, Site Climate & MEP Architect (WBS-3.1)',
    message: `Adopted Site-Engineered Annual PUE (${siteEval.engineeredAnnualPue} for ${siteEval.siteProfile.displayName}) into Calculation Ledger and re-synced all published waves.`,
    linkedFieldKeys: ['pue'],
    isDecisionSummary: true,
  });
  return next;
}

export function recalculateAllQueuedWaves(branch: PursuitBranchPayload): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const orderedWaves: AgentWaveId[] = ['wave_a', 'wave_b1', 'wave_b2', 'wave_c', 'wave_d'];
  const refreshed: SpecialistAgentId[] = [];

  orderedWaves.forEach((wId) => {
    AGENT_DAG_SPECS.filter((s) => s.wave === wId).forEach((spec) => {
      const st = next.agents[spec.agentId];
      if (st.status === 'dormant_opt_in' || st.output === null) return;
      const freshUp: UpstreamHandoffDigest[] = spec.dependsOn
        .filter((d) => next.agents[d].status !== 'dormant_opt_in' && next.agents[d].output !== null)
        .map((d) => ({
          fromAgentId: d,
          fromRoleLabel: getAgentSpec(d).roleLabel,
          fromOutputVersion: next.agents[d].output!.outputVersionTag,
          interfaceContractNote: next.agents[d].output!.macro.downstreamInterfaceSummary,
        }));
      st.memory.upstreamInputsReceived = freshUp;
      const nextVer = Number(st.output.outputVersionTag.split('.').pop() || '0') + 1;
      st.output = buildPhaseAPlaceholderOutput(spec, next, freshUp, nextVer);
      st.status = 'published';
      st.staleReason = null;
      st.conflictDetail = null;
      refreshed.push(spec.agentId);
    });
  });

  next.pendingSyncQueue = [];
  if (refreshed.length > 0) {
    next.designDocument.cosCompiledMarkdown = null;
    next.changeLog.unshift({
      id: nextPursuitUid('cl', 'resync'),
      versionTag: next.pursuitVersionTag,
      timestamp: now,
      layer: 'design',
      summary: `Recalculated & synchronized ${refreshed.length} published specialist track(s) across Waves A → D.`,
      impactedAgents: refreshed,
      author: 'Principal Architect (System Sync)',
    });
  }
  return next;
}

export function setDesignSyncMode(
  branch: PursuitBranchPayload,
  mode: DesignSyncMode
): PursuitBranchPayload {
  const next = deepClone(branch);
  next.syncMode = mode;
  if (mode === 'auto_cascade' && (next.pendingSyncQueue?.length || 0) > 0) {
    return recalculateAllQueuedWaves(next);
  }
  return next;
}

export function evaluateSystemSyncRag(
  branch: PursuitBranchPayload,
  playbook?: AnchorPlaybookSet
): SystemSyncRagStatus {
  const reasons: string[] = [];
  const queue = branch.pendingSyncQueue || [];
  const redThreshold = getPlaybookRuleValue(playbook, 'GOV-02', 3);

  const outOfSyncAgents = AGENT_DAG_SPECS.filter(
    (s) =>
      branch.agents[s.agentId].status === 'out_of_sync' ||
      branch.agents[s.agentId].status === 'rework_requested'
  );
  const conflictAgents = AGENT_DAG_SPECS.filter(
    (s) => branch.agents[s.agentId].status === 'conflict'
  );

  let needsPueDecision = false;
  if (branch.intakeLedger) {
    const ledgerEval = evaluateCalculationLedger(branch.intakeLedger);
    if (ledgerEval.gateStatus === 'calculated' && ledgerEval.computed) {
      const mdcIn = branch.siteMdcDesign ?? createDefaultSiteMdcInput();
      if (mdcIn.pueDecisionStatus === 'pending_review') {
        const siteEval = evaluateSiteThermalAndPue({
          locationCity: branch.intakeLedger.locationCity,
          intakeLedger: branch.intakeLedger,
          strategyPhysics: branch.strategyPhysics,
          computeDesign:
            branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics),
          networkDesign:
            branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics),
          siteMdcInput: mdcIn,
          playbook,
        });
        if (siteEval.pueDriftExceedsThreshold) {
          needsPueDecision = true;
          reasons.push(
            `Site-Engineered PUE (${siteEval.engineeredAnnualPue}) differs from Expected (${siteEval.contractualTargetPue}) — confirm choice`
          );
        }
      }
    }
  }

  if (conflictAgents.length > 0) {
    reasons.push(
      `${conflictAgents.length} conflict(s): ${conflictAgents.map((a) => a.wbsCode).join(', ')}`
    );
  }
  if (outOfSyncAgents.length > 0) {
    reasons.push(
      `${outOfSyncAgents.length} stale track(s) need recalculation: ${outOfSyncAgents.map((a) => a.wbsCode).join(', ')}`
    );
  }
  if (queue.length > 0) {
    reasons.push(`${queue.length} queued change(s) pending cross-wave sync`);
  }

  const hasHighImpact = queue.some((q) => q.severity === 'high_impact');
  if (
    conflictAgents.length > 0 ||
    outOfSyncAgents.length > 0 ||
    hasHighImpact ||
    queue.length >= redThreshold
  ) {
    return {
      level: 'red',
      label: `Stale (${Math.max(queue.length, outOfSyncAgents.length)} Pending) — Retrigger`,
      reasons,
      queuedCount: Math.max(queue.length, outOfSyncAgents.length),
      needsPueDecision,
      canExportCleanly: false,
    };
  }

  if (needsPueDecision || queue.length > 0) {
    return {
      level: 'amber',
      label: needsPueDecision ? 'Confirm PUE Choice' : `${queue.length} Pending · Review`,
      reasons,
      queuedCount: queue.length + (needsPueDecision ? 1 : 0),
      needsPueDecision,
      canExportCleanly: !needsPueDecision,
    };
  }

  return {
    level: 'green',
    label: 'Synced',
    reasons: ['All active waves, BOM lines & voice memory match your locked inputs.'],
    queuedCount: 0,
    needsPueDecision: false,
    canExportCleanly: true,
  };
}


export function updatePhysicalFacilityAndSync(
  branch: PursuitBranchPayload,
  patchOrUpdater:
    | Partial<PhysicalFacilityModel>
    | ((prev: PhysicalFacilityModel) => PhysicalFacilityModel),
  changeSummaryNote?: string
): PursuitBranchPayload {
  const next = deepClone(branch);
  const now = new Date().toISOString();
  const baseFac = next.physicalFacility ?? createDefaultPhysicalFacilityModel();
  const callerProvidedPlacedRacks =
    typeof patchOrUpdater !== 'function' && patchOrUpdater.placedRacks !== undefined;
  let updatedFac =
    typeof patchOrUpdater === 'function'
      ? patchOrUpdater(baseFac)
      : { ...baseFac, ...patchOrUpdater };

  // Immediately refresh rack placements whenever structural mode / CDU topology / trailer class / pattern changes!
  const structuralChanged =
    updatedFac.enclosureMode !== baseFac.enclosureMode ||
    updatedFac.inRackSwitchMode !== baseFac.inRackSwitchMode ||
    updatedFac.cduTopology !== baseFac.cduTopology ||
    updatedFac.rackPattern !== baseFac.rackPattern ||
    updatedFac.maxTrailerClass !== baseFac.maxTrailerClass ||
    updatedFac.phase2GrowthRacks !== baseFac.phase2GrowthRacks;

  if (structuralChanged && !callerProvidedPlacedRacks && typeof patchOrUpdater !== 'function') {
    const csIn =
      next.computeStorageDesign ?? createDefaultComputeStorageInput(next.strategyPhysics);
    const netIn =
      next.networkFabricDesign ?? createDefaultNetworkFabricInput(next.strategyPhysics);
    const csRes = evaluateComputeStorageDesign(next.strategyPhysics, csIn, next.intakeLedger);
    const netRes = evaluateNetworkFabricDesign(
      next.strategyPhysics,
      csIn,
      netIn,
      next.intakeLedger,
      updatedFac
    );
    const switchesAc =
      (netIn.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' ||
      updatedFac.enclosureMode === 'bnm_separate_dlc_ac' ||
      updatedFac.enclosureMode === 'mdc_isolated_containers' ||
      updatedFac.enclosureMode === 'mdc_mated_multi_module';
    updatedFac = {
      ...updatedFac,
      hasManualRackPlacements: false,
      placedRacks: autoArrangeFacilityRacks({
        facility: updatedFac,
        computeRackCount: csRes.totalComputeRacks,
        storageRackCount: csRes.totalStorageRacks,
        networkRackCount: netRes.networkRackCount,
        acHallItKw: csRes.totalStorageItKw + (switchesAc ? netRes.totalNetworkPowerKw : 0),
        switchesAirCooled: switchesAc,
        spinePlacement: netIn.spinePlacement,
      }),
    };
  }

  next.physicalFacility = updatedFac;

  const facEval = evaluatePhysicalFacility({ facility: updatedFac });
  const isManual = (next.syncMode ?? 'manual_queue') === 'manual_queue';

  const refreshTrack = (agentId: SpecialistAgentId) => {
    const spec = getAgentSpec(agentId);
    const st = next.agents[agentId];
    if (st.status === 'dormant_opt_in' || st.output === null) return;
    if (isManual) {
      st.status = 'out_of_sync';
      st.staleReason =
        changeSummaryNote || `Facility layout updated (${facEval.enclosureModeLabel})`;
      return;
    }
    const freshUp: UpstreamHandoffDigest[] = spec.dependsOn
      .filter((d) => next.agents[d].status !== 'dormant_opt_in' && next.agents[d].output !== null)
      .map((d) => ({
        fromAgentId: d,
        fromRoleLabel: getAgentSpec(d).roleLabel,
        fromOutputVersion: next.agents[d].output!.outputVersionTag,
        interfaceContractNote: next.agents[d].output!.macro.downstreamInterfaceSummary,
      }));
    const prevVer = Number(st.output.outputVersionTag.split('.').pop() || '0') + 1;
    st.memory.upstreamInputsReceived = freshUp;
    st.output = buildPhaseAPlaceholderOutput(spec, next, freshUp, prevVer);
    st.status = 'published';
    st.staleReason = null;
  };

  refreshTrack('role_6b_network');
  refreshTrack('role_7_mdc');
  refreshTrack('role_10_finance');

  if (isManual && (next.agents.role_6b_network.output || next.agents.role_7_mdc.output)) {
    next.pendingSyncQueue = (next.pendingSyncQueue || []).concat([
      {
        id: nextPursuitUid('pq', 'fac'),
        timestamp: now,
        summary:
          changeSummaryNote ||
          `Facility layout refined (${facEval.enclosureModeLabel} · ${updatedFac.inRackSwitchMode.replace(/_/g, ' ')})`,
        severity: 'high_impact',
        impactedWaves: ['wave_b2', 'wave_c', 'wave_d'],
      },
    ]);
    next.designDocument.cosCompiledMarkdown = null;
  }

  return next;
}

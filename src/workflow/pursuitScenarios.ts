import type { DealAdvisorProfileConfig } from '../platform/locale/geoVoiceLocale';
import { createEmptyIntakeLedger, mergeIntakeLedgerPatch, type AiFactoryIntakeLedger } from './calculationLedger';
import { createDefaultComputeStorageInput } from './computeStorageEngine';
import { createDefaultNetworkFabricInput } from './networkFabricEngine';
import { createDefaultPhysicalFacilityModel } from './physicalFacilityModel';
import { createDefaultSiteMdcInput } from './siteGeographyAshraeEngine';
import {
  createCheckpointSnapshot,
  createEmptyAgentRuntimeMap,
  syncRequirementsIntoAgentMemory,
} from './pursuitEngine';
import type {
  MidPursuitChangePreset,
  PursuitBranchPayload,
  PursuitWorkspaceState,
} from './pursuitTypes';

export interface PursuitScenarioDefinition {
  id: string;
  title: string;
  shortBadge: string;
  subtitle: string;
  midPursuitPresets: MidPursuitChangePreset[];
  buildWorkspace: () => PursuitWorkspaceState;
}

function makeWorkspaceFromBranch(
  scenarioId: string,
  branch: Omit<PursuitBranchPayload, 'computeStorageDesign'> & {
    computeStorageDesign?: PursuitBranchPayload['computeStorageDesign'];
  }
): PursuitWorkspaceState {
  const defaultLedger: AiFactoryIntakeLedger =
    scenarioId === 'commercial_aif_10mw'
      ? mergeIntakeLedgerPatch(createEmptyIntakeLedger(branch.strategy.clientName, 'ai_factory'), {
          locationCity: 'Chennai',
          contractHorizonYears: 4,
          totalFacilityMw: 11.5,
          pueMode: 'pue_ratio',
          pueValue: 1.15,
          slaAllowancePct: 10,
          workloadBuckets: [
            { label: 'Bare-Metal GPUaaS', sharePct: 50 },
            { label: 'Serverless MaaS', sharePct: 30 },
            { label: 'Agentic & RAG-aaS', sharePct: 20 },
          ],
          acceleratorPresetId: 'vr_nvl4_265kw',
          gpusPerRack: 120,
          kwPerRack: 265,
          userConfirmedCalculation: true,
        })
      : scenarioId === 'sovereign_dc_mission'
        ? mergeIntakeLedgerPatch(createEmptyIntakeLedger(branch.strategy.clientName, 'sovereign_dc'), {
            locationCity: 'Guwahati',
            contractHorizonYears: 5,
            totalFacilityMw: 3.5,
            pueMode: 'pue_ratio',
            pueValue: 1.16,
            slaAllowancePct: 10,
            workloadBuckets: [
              { label: 'Citizen Multilingual RAG', sharePct: 45 },
              { label: 'Fast OCR & Voice SLMs', sharePct: 20 },
              { label: 'Policy & Tender Audit', sharePct: 20 },
              { label: 'Autonomous Geospatial Agents', sharePct: 15 },
            ],
            acceleratorPresetId: 'vr_nvl4_265kw',
            gpusPerRack: 100,
            kwPerRack: 265,
            userConfirmedCalculation: true,
          })
        : createEmptyIntakeLedger(branch.strategy.clientName, 'ai_factory');

  const enabledOptIns: PursuitBranchPayload['enabledOptionalSpecialists'] =
    branch.enabledOptionalSpecialists ??
    (scenarioId === 'sovereign_dc_mission' ? ['role_3_sovereignty'] : []);

  const normalizedAgents = { ...branch.agents };
  (['role_12_research', 'role_3_sovereignty'] as const).forEach((optId) => {
    if (!enabledOptIns.includes(optId) && normalizedAgents[optId]) {
      normalizedAgents[optId] = {
        ...normalizedAgents[optId],
        status: 'dormant_opt_in',
        output: null,
      };
    }
  });

  const fullBranch: PursuitBranchPayload = {
    ...branch,
    agents: normalizedAgents,
    enabledOptionalSpecialists: enabledOptIns,
    hasUserConfiguredPhysics:
      branch.hasUserConfiguredPhysics !== undefined
        ? branch.hasUserConfiguredPhysics
        : scenarioId !== 'blank_open_discovery',
    intakeLedger: branch.intakeLedger ?? defaultLedger,
    computeStorageDesign:
      branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics),
    networkFabricDesign:
      branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics),
    siteMdcDesign: branch.siteMdcDesign ?? createDefaultSiteMdcInput(),
    physicalFacility: branch.physicalFacility ?? createDefaultPhysicalFacilityModel(),
    syncMode: branch.syncMode ?? 'manual_queue',
    pendingSyncQueue: branch.pendingSyncQueue ?? [],
  };
  const synced = syncRequirementsIntoAgentMemory(fullBranch);
  const initialCheckpoint = createCheckpointSnapshot(
    synced,
    `Meeting 1 Discovery (${synced.pursuitVersionTag})`
  );
  return {
    scenarioId,
    activeBranchId: synced.branchId,
    branches: [synced],
    checkpoints: [initialCheckpoint],
  };
}

export const PURSUIT_SCENARIOS: PursuitScenarioDefinition[] = [
  {
    id: 'sovereign_dc_mission',
    title: '1. Sovereign AI DC (Use-Case + Agentic + Model Selector)',
    shortBadge: 'Sovereign DC',
    subtitle: 'Bottom-up mission applications, multilingual citizen RAG, geospatial EO & 5-year sustainment',
    midPursuitPresets: [
      {
        id: 'sdc_strat_hybrid_maas',
        badge: 'Strategy Shift',
        proposal: {
          layer: 'strategy',
          title: 'Shift Strategy: Open 35% Capacity as Regional Startup MaaS Commons',
          description: 'Ministry expands mandate from internal-only Sovereign DC to hybrid Citizen Mission + commercial metered Startup MaaS APIs.',
          newStatement:
            'Hybrid Sovereign Mission Anchor (65%) + Metered Regional Startup MaaS & Agent-aaS Commons (35%) with hard multi-tenant isolation.',
          strategyPatch: {
            pursuitArchetypeLabel: 'Hybrid Sovereign AI DC + Regional MaaS Commons',
            workloadRegime: 'hybrid_mixed',
          },
        },
      },
      {
        id: 'sdc_req_corrigendum_power',
        badge: 'RFP Corrigendum #2',
        proposal: {
          layer: 'requirement',
          title: 'RFP Corrigendum #2: Utility Grid Cap Tightened to 2.2 MW at Guwahati Site',
          description: 'State utility restricts Day-1 sanctioned HT feed from 3.5 MW down to 2.2 MW.',
          targetReqId: 'REQ-003',
          newMetricOrValue: '<= 2.2 MW Total Facility Grid Draw (Zone V)',
          newStatement:
            'Day-1 sanctioned HT grid feed capped at 2.2 MW in Guwahati (IS 1893 Zone V); requires warm-water PUE <= 1.15 and runtime optimization.',
        },
      },
      {
        id: 'sdc_design_air_hall_deviation',
        badge: 'Design Deviation',
        proposal: {
          layer: 'design',
          title: 'Design Tweak: Move XDR Switches to Segregated Air-Cooled Hall (>25m Fiber)',
          description: 'Facility contractor proposes air-cooled switch room 25m away, adding optical transceivers + CRAH load.',
          designAgentId: 'role_6b_network',
          targetReqId: 'REQ-003',
          createsUpwardDeviation: true,
          upwardDeviationReason:
            'Segregated air-cooled switch hall adds +145 kW optical/CRAH overhead and breaches REQ-003 facility power envelope.',
        },
      },
    ],
    buildWorkspace: () => {
      const now = new Date().toISOString();
      const branch: Omit<PursuitBranchPayload, 'computeStorageDesign'> = {
        branchId: 'branch-baseline',
        branchLabel: 'Baseline',
        pursuitVersionTag: 'Pursuit-v0.1',
        reqSetVersionTag: 'REQ-Set-v0.1',
        stageStatus: 'clarifying',
        provisionalMomentumMode: false,
        strategyPhysics: {
          sizingDirection: 'bottom_up_demand',
          workloadRegime: 'agentic_multistep',
          spatialTopology: 'single_campus',
          contractHorizonYears: 5,
          totalPeakConcurrentSessions: 750,
          avgAgentStepsPerTask: 18,
          toolWaitDwellSec: 6,
          corpusSizeTb: 420,
          requiresCoherentSmpMemory: true,
          targetItEnvelopeMw: 3.0,
          targetUtilizationPct: 70,
          aasMix: { bareMetalGpuAasPct: 10, fineTuningAasPct: 15, serverlessMaasPct: 45, agenticRagAasPct: 30 },
          modelSelector: { fastStructuredPct: 20, conversationalRagPct: 45, longContextAuditPct: 20, deepReasoningAgenticPct: 15 },
          edgeFleet: { fleetContainerCount: 1, sensorIngressGbpsPerPod: 10, latencyCeilingMs: 10, offlineRingBufferHours: 24, maxItPowerKwPerPod: 265, ambientTempRangeLabel: '10C..38C Monsoon', hubRetrainNodes: 0 },
          namedWorkloads: [
            { id: 'wl-1', name: 'Multilingual Citizen Portal & Voice Helpline', profileId: 'conversational_rag', peakConcurrentSessions: 380, avgContextTokens: 8000, agentStepsPerTask: 1, toolWaitDwellSec: 0, corpusTb: 60, targetTtftMs: 450 },
            { id: 'wl-2', name: 'ASR/TTS & Form OCR Routing', profileId: 'fast_structured', peakConcurrentSessions: 170, avgContextTokens: 4000, agentStepsPerTask: 1, toolWaitDwellSec: 0, corpusTb: 20, targetTtftMs: 220 },
            { id: 'wl-3', name: '300-Page Tender & Policy Compliance Audit', profileId: 'long_context_audit', peakConcurrentSessions: 110, avgContextTokens: 128000, agentStepsPerTask: 4, toolWaitDwellSec: 3, corpusTb: 180, targetTtftMs: 1200 },
            { id: 'wl-4', name: 'Autonomous Grievance & Geospatial Agents', profileId: 'deep_reasoning_agentic', peakConcurrentSessions: 90, avgContextTokens: 96000, agentStepsPerTask: 18, toolWaitDwellSec: 6, corpusTb: 160, targetTtftMs: 900 },
          ],
        },
        strategy: {
          mandateTitle: 'North-East Sovereign AI & Geospatial Mission Hub',
          clientName: 'Ministry of DoNER',
          pursuitArchetypeLabel: 'Sovereign AI Data Center (Use-Case + Agentic)',
          narrativeVision:
            'Build a 5-year sovereign AI hub in Guwahati serving multilingual citizen portals, 300-page tender/policy audit, autonomous grievance & research agents, and satellite flood/landslide analytics.',
          sizingDirection: 'bottom_up_demand',
          workloadRegime: 'agentic_multistep',
          spatialTopology: 'single_campus',
          deploymentFootprintLabel: 'Guwahati Campus · Modular Heavy-Bay Compound',
          contractDurationLabel: '5-Year Turnkey + Resident Sustainment',
          versionTag: 'STRAT-v0.1',
        },
        requirements: [
          {
            reqId: 'REQ-001',
            category: 'workload_latency',
            title: 'Model Selector & Agentic Concurrency Mix',
            statement:
              '600 concurrent multilingual RAG & voice sessions + 150 multi-step agentic & long-context policy/EO workflows (64k-128k context, 18 steps/task).',
            targetMetric: '750 Peak Sessions · TTFT <= 650 ms · Agentic KV Offload',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage', 'role_9_benchmark'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-002',
            category: 'sovereignty_security',
            title: 'Air-Gapped Enclave & PPP-MII Domestic Value Addition',
            statement:
              'Strict domestic data residency, hardware HSM key custody, segregated restricted geospatial enclave, and >= 35% Class-II MII DVA.',
            targetMetric: 'Air-Gap KMS + >= 35% Domestic Value Addition',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_3_sovereignty', 'role_8_cloud_fleet', 'role_2_ops', 'role_10_finance'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-003',
            category: 'environment_site',
            title: 'Guwahati Zone V Seismic, Wet-Bulb & Power Envelope',
            statement:
              'Guwahati compound (37C DB / 28C WB, IS 1893 Seismic Zone V, heavy monsoon elevated plinth) within 3.5 MW grid ceiling.',
            targetMetric: '<= 3.5 MW Grid · Zone V Plinth · PUE <= 1.16',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_12_research', 'role_6a_compute', 'role_6b_network', 'role_7_mdc'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-004',
            category: 'scale_topology',
            title: 'In-Memory Geospatial / Graph SMP Requirement (Swing Clarification)',
            statement:
              'Clarify whether hydro-meteorological & land-parcel graph fusion requires coherent 16-socket SMP shared memory (64 TB DDR5) or distributed GPU partition.',
            targetMetric: 'Pending: Coherent SMP vs Distributed GPU Graph',
            provenance: 'open_clarification',
            clarificationQuestion:
              'Does the geospatial/flood-simulation pipeline require a single coherent 16-64 TB RAM image (8/16-socket SMP), or can it shard across GPU nodes?',
            assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_10_finance'],
            version: 1,
            updatedAt: now,
          },
        ],
        agents: createEmptyAgentRuntimeMap(),
        commentary: [
          {
            id: 'cm-init-1',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'user_turn',
            fromActor: 'User',
            message:
              'We are designing a 5-year Guwahati Sovereign AI DC for citizen multilingual services, long-document policy audit, autonomous grievance agents, and geospatial flood analytics under a 3.5 MW grid cap.',
          },
          {
            id: 'cm-init-2',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'agent_consultative',
            fromActor: 'Principal Architect & Vision Partner',
            toActor: 'User',
            message:
              'Captured Strategy (STRAT-v0.1) and decomposed REQ-001..REQ-004. One high-leverage swing question before freezing requirements (REQ-004): Does the geospatial/graph pipeline need a coherent 16-64 TB RAM image (triggering 8/16-socket SMP supernodes), or distributed GPU sharding? You can reply below or Freeze w/ Provisional Assumptions to launch Wave A immediately.',
            relatedReqIds: ['REQ-001', 'REQ-002', 'REQ-003', 'REQ-004'],
            quickReplies: [
              'Yes — include 2x 16-Socket Coherent SMP nodes (64 TB DDR5) for flood graph fusion',
              'No — shard geospatial tiles across standard GPU & CPU ingestion nodes',
            ],
          },
        ],
        stagedImpactReport: null,
        designDocument: {
          documentVersionTag: 'DDD-Pursuit-v0.1',
          principalCoherenceStatus: 'pending_waves',
          principalAuditNotes: ['Waiting for Requirement Freeze and Wave A -> D agent execution.'],
          openCustomerDependencies: ['REQ-004: Confirm coherent SMP memory requirement.'],
          cosCompiledMarkdown: null,
          cosCompiledForView: null,
          finalizedAt: null,
        },
        changeLog: [
          {
            id: 'cl-init-1',
            versionTag: 'Pursuit-v0.1',
            timestamp: now,
            layer: 'lifecycle',
            summary: 'Initialized Sovereign AI DC pursuit from unstructured intake.',
            impactedAgents: [],
            author: 'Role 1 · Vision Partner',
          },
        ],
      };
      return makeWorkspaceFromBranch('sovereign_dc_mission', branch);
    },
  },
  {
    id: 'mobile_classical_ml_fleet',
    title: '2. Nationwide Mobile Classical-ML Container Fleet (<1.5 ms)',
    shortBadge: 'Mobile Classical-ML Fleet',
    subtitle: 'Extreme non-LLM stress-test: 80 moving/distributed single containers, sub-ms classical ML & store-and-forward sync',
    midPursuitPresets: [
      {
        id: 'edge_strat_hub_retrain',
        badge: 'Strategy Shift',
        proposal: {
          layer: 'strategy',
          title: 'Shift Strategy: Add 2 Regional Hub Consolidation Pods for Weekly Fleet Retraining',
          description: 'Customer adds 2 fixed regional aggregation hubs to retrain gradient-boosted & CV models from edge telemetry.',
          newStatement:
            'Hub-and-Spoke Mobile Fleet: 80 moving single-container real-time classical-ML pods (<1.5 ms) + 2 regional retraining/telemetry consolidation hubs.',
          strategyPatch: {
            spatialTopology: 'hub_and_spoke',
            pursuitArchetypeLabel: 'Hub-and-Spoke Mobile Classical-ML Fleet (80 Edge + 2 Hubs)',
          },
        },
      },
      {
        id: 'edge_req_sub_millisecond',
        badge: 'Requirement Tightened',
        proposal: {
          layer: 'requirement',
          title: 'Tighten Real-Time Jitter Ceiling from 1.5 ms down to <= 0.6 ms p99.9',
          description: 'Field sensor team tightens deterministic actuation loop ceiling to 600 microseconds.',
          targetReqId: 'REQ-001',
          newMetricOrValue: '<= 0.6 ms (600 us) p99.9 Deterministic Loop',
          newStatement:
            'Classical gradient-boosted + Kalman/DSP signal pipeline must execute sensor-to-decision under 600 microseconds p99.9 with zero GC or thermal throttling jitter.',
        },
      },
      {
        id: 'edge_design_water_chiller_clash',
        badge: 'Design Deviation',
        proposal: {
          layer: 'design',
          title: 'Design Tweak: Replace Closed-Loop DX Cooling with Open Water-Evaporative Loop',
          description: 'Vendor suggests water-evaporative cooling on moving containers, violating zero-water field mobility rule.',
          designAgentId: 'role_7_mdc',
          targetReqId: 'REQ-003',
          createsUpwardDeviation: true,
          upwardDeviationReason:
            'Water-evaporative loop requires daily field water refill and freezes at -15C high-altitude deployments, violating REQ-003 sealed mobile container mandate.',
        },
      },
    ],
    buildWorkspace: () => {
      const now = new Date().toISOString();
      const branch: Omit<PursuitBranchPayload, 'computeStorageDesign'> = {
        branchId: 'branch-baseline',
        branchLabel: 'Baseline',
        pursuitVersionTag: 'Pursuit-v0.1',
        reqSetVersionTag: 'REQ-Set-v0.1',
        stageStatus: 'clarifying',
        provisionalMomentumMode: false,
        strategyPhysics: {
          sizingDirection: 'fleet_unit_x_sites',
          workloadRegime: 'classical_ml_realtime',
          spatialTopology: 'mobile_relocatable_fleet',
          contractHorizonYears: 7,
          totalPeakConcurrentSessions: 80,
          avgAgentStepsPerTask: 1,
          toolWaitDwellSec: 0,
          corpusSizeTb: 120,
          requiresCoherentSmpMemory: false,
          targetItEnvelopeMw: 1.5,
          targetUtilizationPct: 80,
          aasMix: { bareMetalGpuAasPct: 0, fineTuningAasPct: 0, serverlessMaasPct: 0, agenticRagAasPct: 0 },
          modelSelector: { fastStructuredPct: 100, conversationalRagPct: 0, longContextAuditPct: 0, deepReasoningAgenticPct: 0 },
          edgeFleet: { fleetContainerCount: 80, sensorIngressGbpsPerPod: 40, latencyCeilingMs: 1.5, offlineRingBufferHours: 72, maxItPowerKwPerPod: 18, ambientTempRangeLabel: '-15C to +52C MIL-STD-810H', hubRetrainNodes: 0 },
          namedWorkloads: [],
        },
        strategy: {
          mandateTitle: 'Nationwide Mobile Real-Time Classical-ML & Sensor Pod Fleet',
          clientName: 'National Rail, Grid & Border Telemetry Authority',
          pursuitArchetypeLabel: 'Distributed / Mobile Real-Time Classical-ML System (Zero LLM)',
          narrativeVision:
            'Deploy 80 ruggedized single-container pods mounted on mobile rail/truck platforms and remote border/grid pads nationwide, running classical ML (XGBoost, random forests, Kalman/FFT signal processing, compact CV) under a hard 1.5 ms real-time ceiling over a 7-year field lifecycle.',
          sizingDirection: 'fleet_unit_x_sites',
          workloadRegime: 'classical_ml_realtime',
          spatialTopology: 'mobile_relocatable_fleet',
          deploymentFootprintLabel: '80 × Single 10ft/20ft Mobile Rugged Containers Nationwide',
          contractDurationLabel: '7-Year Field Sustainment & Depot Spares',
          versionTag: 'STRAT-v0.1',
        },
        requirements: [
          {
            reqId: 'REQ-001',
            category: 'workload_latency',
            title: 'Sub-1.5 ms Deterministic Classical ML & Signal Pipeline (No LLM)',
            statement:
              'Ingest 40 Gbps local radar/vibration/optical telemetry per pod; run classical ML & signal classification with p99.9 latency <= 1.5 ms.',
            targetMetric: '<= 1.5 ms p99.9 · 40 Gbps Local Sensor I/O · Zero HBM Bloat',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage', 'role_6b_network', 'role_9_benchmark'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-002',
            category: 'scale_topology',
            title: '80 Moving / Disconnected Single-Container Fleet & GitOps Sync',
            statement:
              '80 autonomous single-container units moving across regions; must operate 72+ hours completely disconnected with local NVMe ring buffer and pull-based signed model updates via 5G/LEO SATCOM.',
            targetMetric: '80 Autonomous Pods · 72h Offline Buffer · Dual 5G/SATCOM',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_5_runtime_storage', 'role_6b_network', 'role_8_cloud_fleet', 'role_2_ops', 'role_10_finance'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-003',
            category: 'environment_site',
            title: 'Ruggedized Shock/Vibration Shelter, Zero-Water Cooling & Genset/Battery Power',
            statement:
              'MIL-STD-810H shock/vibration isolation, -15C to +52C ambient desert-to-altitude envelope, sealed closed-loop DX/conduction cooling (zero external water), <= 18 kW IT per pod.',
            targetMetric: '-15C..+52C · MIL-STD-810H Shock · <= 18 kW/Pod Sealed DX',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_12_research', 'role_6a_compute', 'role_7_mdc', 'role_3_sovereignty'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-004',
            category: 'sovereignty_security',
            title: 'Physical Anti-Tamper Zeroization & Depot Spares SLA (Swing Clarification)',
            statement:
              'Clarify whether mobile pods in contested/unattended zones require hardware intrusion zeroization + encrypted SED self-wipe and 4-hour vs 24-hour regional depot LRU swap.',
            targetMetric: 'Pending: Anti-Tamper Zeroize + Depot Swap SLA',
            provenance: 'open_clarification',
            clarificationQuestion:
              'Do unattended/moving containers require physical door-tamper cryptographic zeroization and regional hot-swap depot pods (N+8 spares)?',
            assignedAgentIds: ['role_3_sovereignty', 'role_8_cloud_fleet', 'role_2_ops', 'role_10_finance'],
            version: 1,
            updatedAt: now,
          },
        ],
        agents: createEmptyAgentRuntimeMap(),
        commentary: [
          {
            id: 'cm-edge-1',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'user_turn',
            message:
              'Customer has zero LLM requirement — pure classical ML and sensor signal processing under 1.5 ms real-time latency across 80 single containers moving across the length and breadth of the country over 7 years.',
            fromActor: 'User',
          },
          {
            id: 'cm-edge-2',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'agent_handoff',
            fromActor: 'Role 1 · Vision Partner',
            toActor: 'Principal System Architect',
            message:
              'Switched workspace out of central LLM datacenter mode into [Fleet Unit × 80 Moving Containers · Sub-1.5 ms Classical ML]. Dropped HBM rack-scale & water-CDU assumptions in favor of high-clock SIMD/PCIe/FPGA edge compute, PTP deterministic sensor I/O, and MIL-STD-810H sealed DX shelters.',
            relatedReqIds: ['REQ-001', 'REQ-002', 'REQ-003'],
          },
          {
            id: 'cm-edge-3',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'agent_consultative',
            fromActor: 'Principal System Architect',
            toActor: 'User',
            message:
              'One swing clarification on REQ-004 before freezing: since these 80 containers move across unattended field routes, do we mandate physical tamper cryptographic zeroization + 10% regional depot hot-swap spares?',
            relatedReqIds: ['REQ-004'],
            quickReplies: [
              'Yes — mandate FIPS HSM tamper-zeroization + 8 regional hot-swap spare pods',
              'Standard SED disk encryption + next-business-day regional field engineer swap',
            ],
          },
        ],
        stagedImpactReport: null,
        designDocument: {
          documentVersionTag: 'DDD-Pursuit-v0.1',
          principalCoherenceStatus: 'pending_waves',
          principalAuditNotes: ['Awaiting Requirement Freeze for 80-container mobile classical-ML fleet.'],
          openCustomerDependencies: ['REQ-004: Confirm anti-tamper zeroization & spare depot ratio.'],
          cosCompiledMarkdown: null,
          cosCompiledForView: null,
          finalizedAt: null,
        },
        changeLog: [
          {
            id: 'cl-edge-1',
            versionTag: 'Pursuit-v0.1',
            timestamp: now,
            layer: 'lifecycle',
            summary: 'Initialized Nationwide Mobile Classical-ML Container Fleet pursuit.',
            impactedAgents: [],
            author: 'Role 1 · Vision Partner',
          },
        ],
      };
      return makeWorkspaceFromBranch('mobile_classical_ml_fleet', branch);
    },
  },
  {
    id: 'commercial_aif_10mw',
    title: '3. Commercial AI Factory (10 MW Envelope -> aaS Mix)',
    shortBadge: '10 MW AI Factory',
    subtitle: 'Top-down 10 MW IT investment allocated across Bare-Metal GPUaaS, Serverless MaaS & Agentic-aaS pods',
    midPursuitPresets: [
      {
        id: 'aif_strat_agentic_pivot',
        badge: 'Strategy Shift',
        proposal: {
          layer: 'strategy',
          title: 'Pivot aaS Mix: Cut Bare-Metal GPUaaS to 20%, Expand Enterprise Agentic-aaS to 45%',
          description: 'Anchor enterprise off-takers request managed multi-step Agentic & RAG APIs instead of raw bare-metal training.',
          newStatement:
            '10 MW Enterprise Token & Agentic Factory: 20% Bare-Metal GPUaaS, 35% Serverless MaaS, 45% Managed Agentic/RAG-aaS (requiring disaggregated P/D + heavy G3.5 KV & CPU sandbox pods).',
        },
      },
      {
        id: 'aif_req_payback_floor',
        badge: 'CFO Requirement',
        proposal: {
          layer: 'requirement',
          title: 'Board Mandate: Enforce 28-Month Payback & Phase 10 MW as 5 MW + 5 MW',
          description: 'Investment committee caps Day-1 capital outlay to 5 MW IT while pre-provisioning 10 MW substation & headers.',
          targetReqId: 'REQ-001',
          newMetricOrValue: '5 MW Day-1 + 5 MW Month-9 (10 MW Spine Ready)',
          newStatement: 'Stage 10 MW factory in two 5 MW IT phases with <= 28-month payback at 65% utilization.',
        },
      },
    ],
    buildWorkspace: () => {
      const now = new Date().toISOString();
      const branch: Omit<PursuitBranchPayload, 'computeStorageDesign'> = {
        branchId: 'branch-baseline',
        branchLabel: 'Baseline',
        pursuitVersionTag: 'Pursuit-v0.1',
        reqSetVersionTag: 'REQ-Set-v0.1',
        stageStatus: 'clarifying',
        provisionalMomentumMode: false,
        strategyPhysics: {
          sizingDirection: 'top_down_envelope',
          workloadRegime: 'multi_tenant_aas',
          spatialTopology: 'single_campus',
          contractHorizonYears: 4,
          totalPeakConcurrentSessions: 2400,
          avgAgentStepsPerTask: 12,
          toolWaitDwellSec: 4,
          corpusSizeTb: 1200,
          requiresCoherentSmpMemory: false,
          targetItEnvelopeMw: 10.0,
          targetUtilizationPct: 68,
          aasMix: { bareMetalGpuAasPct: 50, fineTuningAasPct: 0, serverlessMaasPct: 30, agenticRagAasPct: 20 },
          modelSelector: { fastStructuredPct: 25, conversationalRagPct: 35, longContextAuditPct: 15, deepReasoningAgenticPct: 25 },
          edgeFleet: { fleetContainerCount: 1, sensorIngressGbpsPerPod: 10, latencyCeilingMs: 10, offlineRingBufferHours: 24, maxItPowerKwPerPod: 265, ambientTempRangeLabel: 'Coastal C5-M 30C WB', hubRetrainNodes: 0 },
          namedWorkloads: [],
        },
        strategy: {
          mandateTitle: 'Chennai 10 MW Commercial Multi-Tenant AI Factory',
          clientName: 'Apex Neocloud Infrastructure Pvt Ltd',
          pursuitArchetypeLabel: 'Commercial Multi-Tenant AI Factory (Envelope-Down)',
          narrativeVision:
            'Invest in a 10 MW IT capacity envelope in Chennai allocated across 50% Bare-Metal GPUaaS, 30% Serverless Token MaaS (mixed Model Selector tiers), and 20% Managed Enterprise Agentic/RAG-aaS over a 4-year commercial horizon.',
          sizingDirection: 'top_down_envelope',
          workloadRegime: 'multi_tenant_aas',
          spatialTopology: 'single_campus',
          deploymentFootprintLabel: 'Chennai Coastal Campus · 10 MW IT Envelope',
          contractDurationLabel: '4-Year Commercial Amortization & SLA Horizon',
          versionTag: 'STRAT-v0.1',
        },
        requirements: [
          {
            reqId: 'REQ-001',
            category: 'strategy',
            title: '10 MW IT Envelope & aaS Pod Allocation (50 / 30 / 20%)',
            statement:
              'Partition 10 MW IT load into physically isolated Bare-Metal 8-rail training pods (50%), Disaggregated MaaS HBM+GDDR7 pods (30%), and Agentic/RAG pods (20%).',
            targetMetric: '10.0 MW IT Ceiling · 3 Distinct Pod Topologies',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_4_workload', 'role_6a_compute', 'role_5_runtime_storage', 'role_6b_network', 'role_10_finance'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-002',
            category: 'sovereignty_security',
            title: 'Hard Noisy-Neighbor & Bare-Metal Tenant Isolation',
            statement:
              'Hardware DPU bare-metal tenant isolation (PKey/VRF), per-tenant token/GPU-hr billing telemetry, and dual-carrier MMR.',
            targetMetric: 'Zero Cross-Tenant Jitter · DPU Isolation · Dual MMR',
            provenance: 'confirmed_user',
            assignedAgentIds: ['role_3_sovereignty', 'role_6b_network', 'role_8_cloud_fleet', 'role_9_benchmark'],
            version: 1,
            updatedAt: now,
          },
          {
            reqId: 'REQ-003',
            category: 'environment_site',
            title: 'Chennai 30C Wet-Bulb Warm-Water Free-Cooling & C5-M Coastal Spec',
            statement:
              'Chennai coastal climate (41C DB / 30C WB) requiring W40 warm-water racks or trim chiller assist plus C5-M salt-mist protection.',
            targetMetric: '30C WB · Annualized PUE <= 1.18 · C5-M Protection',
            provenance: 'open_clarification',
            clarificationQuestion:
              'Is this 10 MW deployment greenfield prefabricated 13.5m Heavy Bays on an open plot, or fit-out inside an existing brownfield shell?',
            assignedAgentIds: ['role_12_research', 'role_7_mdc', 'role_2_ops'],
            version: 1,
            updatedAt: now,
          },
        ],
        agents: createEmptyAgentRuntimeMap(),
        commentary: [
          {
            id: 'cm-aif-1',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'user_turn',
            fromActor: 'User',
            message:
              'Investor has 10 MW IT power in Chennai for a commercial AI Factory: 50% bare-metal GPUaaS, 30% serverless MaaS, and 20% enterprise Agentic-aaS.',
          },
          {
            id: 'cm-aif-2',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'agent_consultative',
            fromActor: 'Role 1 · Vision Partner & Principal Architect',
            toActor: 'User',
            message:
              'Framed Top-Down 10 MW Envelope -> 3-Pod aaS topology. Swing clarification on REQ-003: Are we deploying prefabricated 13.5m Heavy-Bay modular pods in a yard, or fitting out an existing brownfield colocation hall?',
            relatedReqIds: ['REQ-001', 'REQ-002', 'REQ-003'],
            quickReplies: [
              'Prefabricated 13.5m Wide-Body Heavy Bays for 20-week time-to-revenue',
              'Brownfield existing colocation hall fit-out (check slab load & lift limits)',
            ],
          },
        ],
        stagedImpactReport: null,
        designDocument: {
          documentVersionTag: 'DDD-Pursuit-v0.1',
          principalCoherenceStatus: 'pending_waves',
          principalAuditNotes: ['Awaiting Requirement Freeze on 10 MW AI Factory envelope.'],
          openCustomerDependencies: ['REQ-003: Confirm prefabricated MDC pods vs brownfield hall.'],
          cosCompiledMarkdown: null,
          cosCompiledForView: null,
          finalizedAt: null,
        },
        changeLog: [
          {
            id: 'cl-aif-1',
            versionTag: 'Pursuit-v0.1',
            timestamp: now,
            layer: 'lifecycle',
            summary: 'Initialized 10 MW Commercial AI Factory pursuit.',
            impactedAgents: [],
            author: 'Role 1 · Vision Partner',
          },
        ],
      };
      return makeWorkspaceFromBranch('commercial_aif_10mw', branch);
    },
  },
  {
    id: 'blank_open_discovery',
    title: '4. Blank Unstructured Discovery Canvas',
    shortBadge: 'Blank Canvas',
    subtitle: 'Zero pre-baked forms or assumptions — start talking or typing freely to build requirements from scratch',
    midPursuitPresets: [
      {
        id: 'blank_req_delta',
        badge: 'Requirement Change',
        proposal: {
          layer: 'requirement',
          title: 'Mid-Pursuit Scope Update on REQ-001',
          description: 'Customer updates primary capacity or latency target mid-pursuit.',
          targetReqId: 'REQ-001',
          newMetricOrValue: 'Updated Customer Target (v2)',
        },
      },
    ],
    buildWorkspace: () => {
      const now = new Date().toISOString();
      const branch: Omit<PursuitBranchPayload, 'computeStorageDesign'> = {
        branchId: 'branch-baseline',
        branchLabel: 'Baseline',
        pursuitVersionTag: 'Pursuit-v0.1',
        reqSetVersionTag: 'REQ-Set-v0.1',
        stageStatus: 'discovery',
        provisionalMomentumMode: false,
        strategyPhysics: {
          sizingDirection: 'bottom_up_demand',
          workloadRegime: 'hybrid_mixed',
          spatialTopology: 'single_campus',
          contractHorizonYears: 5,
          totalPeakConcurrentSessions: 250,
          avgAgentStepsPerTask: 8,
          toolWaitDwellSec: 4,
          corpusSizeTb: 150,
          requiresCoherentSmpMemory: false,
          targetItEnvelopeMw: 5.0,
          targetUtilizationPct: 65,
          aasMix: { bareMetalGpuAasPct: 40, fineTuningAasPct: 10, serverlessMaasPct: 30, agenticRagAasPct: 20 },
          modelSelector: { fastStructuredPct: 25, conversationalRagPct: 40, longContextAuditPct: 20, deepReasoningAgenticPct: 15 },
          edgeFleet: { fleetContainerCount: 20, sensorIngressGbpsPerPod: 25, latencyCeilingMs: 2.0, offlineRingBufferHours: 48, maxItPowerKwPerPod: 16, ambientTempRangeLabel: '-10C to +50C', hubRetrainNodes: 0 },
          namedWorkloads: [],
        },
        strategy: {
          mandateTitle: 'Open Discovery Pursuit',
          clientName: 'New Customer Pursuit',
          pursuitArchetypeLabel: 'Unconstrained Discovery (Adapts to Voice/Text)',
          narrativeVision:
            'Speak or type in the Running Commentary on the left to describe any customer vision — from classical ML edge containers to sovereign AI centers or multi-MW AI factories.',
          sizingDirection: 'bottom_up_demand',
          workloadRegime: 'hybrid_mixed',
          spatialTopology: 'single_campus',
          deploymentFootprintLabel: 'Pending Discovery Intake',
          contractDurationLabel: 'Pending Duration Clarification',
          versionTag: 'STRAT-v0.1',
        },
        requirements: [],
        agents: createEmptyAgentRuntimeMap(),
        commentary: [
          {
            id: 'cm-blank-1',
            timestamp: now,
            pursuitVersionTag: 'Pursuit-v0.1',
            kind: 'agent_consultative',
            fromActor: 'Role 1 · Vision Partner & Principal Architect',
            toActor: 'User',
            message:
              'Blank Discovery Canvas ready — zero rigid forms. Describe what the customer is trying to achieve, their workloads (classical ML, SLMs, LLMs, agentic, or aaS), deployment footprint, and contract horizon, and we will decompose itemized requirements live.',
            quickReplies: [
              'Customer needs 40 rugged containers across border sites running <2 ms classical ML over 5 years',
              'State government wants a 5-year sovereign AI hub for citizen portals and document audit',
              'Investor wants a 15 MW commercial AI factory split between GPUaaS and MaaS',
            ],
          },
        ],
        stagedImpactReport: null,
        designDocument: {
          documentVersionTag: 'DDD-Pursuit-v0.1',
          principalCoherenceStatus: 'pending_waves',
          principalAuditNotes: ['Listening for initial unstructured discovery inputs.'],
          openCustomerDependencies: [],
          cosCompiledMarkdown: null,
          cosCompiledForView: null,
          finalizedAt: null,
        },
        changeLog: [
          {
            id: 'cl-blank-1',
            versionTag: 'Pursuit-v0.1',
            timestamp: now,
            layer: 'lifecycle',
            summary: 'Opened blank unstructured discovery canvas.',
            impactedAgents: [],
            author: 'System',
          },
        ],
      };
      return makeWorkspaceFromBranch('blank_open_discovery', branch);
    },
  },
];


/**
 * Creates a 100% clean, unpopulated blank deal workspace with zero pre-baked archetype data,
 * preserving the user's selected Principal Agent persona & locale.
 */
export function createBlankDealWorkspace(
  customClientName?: string,
  advisorProfile?: DealAdvisorProfileConfig
): PursuitWorkspaceState {
  const blankDef =
    PURSUIT_SCENARIOS.find((s) => s.id === 'blank_open_discovery') ??
    PURSUIT_SCENARIOS[PURSUIT_SCENARIOS.length - 1];
  const ws = blankDef.buildWorkspace();
  const cleanName = (customClientName || '').trim() || 'Untitled Pursuit';
  ws.branches[0].hasUserConfiguredPhysics = false;
  ws.branches[0].intakeLedger = createEmptyIntakeLedger(cleanName, 'ai_factory');
  ws.branches[0].strategy.clientName = cleanName;
  ws.branches[0].strategy.mandateTitle =
    cleanName === 'Untitled Pursuit' ? 'New Architecture Pursuit' : `${cleanName} — AI Infrastructure Pursuit`;
  ws.branches[0].strategy.narrativeVision =
    'Start speaking or typing in the Running Commentary on the left to define the customer mandate, workload mix, topology, and timeline.';
  ws.branches[0].commentary = [
    {
      id: `cm-blank-${Date.now()}`,
      timestamp: new Date().toISOString(),
      pursuitVersionTag: 'Pursuit-v0.1',
      kind: 'agent_consultative',
      fromActor: 'Role 1 · Vision Partner & Principal Architect',
      toActor: 'User',
      message:
        'Clean blank pursuit ready — zero pre-populated assumptions. Tell me about the customer, what workloads or outcomes they need, and any site or timeline constraints.',
    },
  ];
  ws.checkpoints = [
    createCheckpointSnapshot(ws.branches[0], 'Blank Deal Created (Pursuit-v0.1)'),
  ];
  if (advisorProfile) {
    ws.advisorProfile = JSON.parse(JSON.stringify(advisorProfile)) as DealAdvisorProfileConfig;
  }
  return ws;
}

/**
 * Reference sample archetypes tucked away inside the "Load Sample Template" menu
 * so they never clutter or distort real blank deal creation.
 */
export const SAMPLE_TEMPLATE_SCENARIOS: PursuitScenarioDefinition[] = PURSUIT_SCENARIOS.filter(
  (s) => s.id !== 'blank_open_discovery'
);

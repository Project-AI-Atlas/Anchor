import type { MemoryEntry } from '../platform/memory/scopedMemory';
import type { LiveTranscriptTurn } from '../platform/models/liveVoiceAdapter';
import {
  createEmptyIntakeLedger,
  evaluateCalculationLedger,
  findAcceleratorPresetByText,
  type AiFactoryIntakeLedger,
  type IntakeLedgerPatch,
} from './calculationLedger';
import {
  createDefaultNetworkFabricInput,
  evaluateNetworkFabricDesign,
  formatCableLengthMatrixText,
  type BreakoutPolicyMode,
  type FabricOversubscriptionRatio,
  type InterconnectMediaType,
  type NetworkFabricDesignInput,
  type ScaleOutFabricTechId,
  type SpinePlacementMode,
  type SwitchCoolingClass,
} from './networkFabricEngine';
import {
  autoArrangeFacilityRacks,
  createDefaultPhysicalFacilityModel,
  designRightSizedMdcContainers,
  evaluateMdcLandPlan,
  evaluatePhysicalFacility,
  type CduDeploymentTopology,
  type FacilityEnclosureMode,
  type InRackSwitchMountingMode,
  type PhysicalFacilityModel,
  type TrailerClassId,
} from './physicalFacilityModel';
import { evaluateMdcDeepEngineering, loadMdcDeepConfig } from './mdcDeepEngineeringEngine';
import { evaluateStorageDeepEngineering, loadStorageDeepConfig } from './storageDeepEngineeringEngine';
import {
  createDefaultSiteMdcInput,
  evaluateSiteThermalAndPue,
} from './siteGeographyAshraeEngine';
import {
  createDefaultComputeStorageInput,
  evaluateComputeStorageDesign,
  type ComputeRackArchitectureId,
  type ComputeStorageDesignInput,
} from './computeStorageEngine';
import type {
  PursuitBranchPayload,
  SizingDirectionMode,
  SpatialTopologyType,
  WorkloadRegimeType,
} from './pursuitTypes';
import {
  evaluateStrategyWorkloadPhysics,
  type StrategyWorkloadInput,
} from './strategyWorkloadEngine';

/**
 * Normalizes common spoken English numbers ("one point five megawatts", "ten percent",
 * "one hundred GPUs") into digit strings for reliable extraction.
 */
export function normalizeSpokenNumbers(raw: string): string {
  let text = raw;
  const wordPairs: Array<[RegExp, string]> = [
    [/\bpoint\s+five\b/gi, '.5'],
    [/\bpoint\s+two\s+five\b/gi, '.25'],
    [/\bpoint\s+two\b/gi, '.2'],
    [/\bpoint\s+one\s+five\b/gi, '.15'],
    [/\bpoint\s+one\b/gi, '.1'],
    [/\bpoint\s+eight\b/gi, '.8'],
    [/\bpercent\b/gi, '%'],
    [/\bper\s+cent\b/gi, '%'],
    [/\bmegawatts?\b/gi, 'MW'],
    [/\bkilowatts?\b/gi, 'kW'],
    [/\bmilliseconds?\b/gi, 'ms'],
    [/\bterabytes?\b/gi, 'TB'],
    [/\bgigabits?\s+per\s+second\b/gi, 'Gbps'],
    [/\bfive\s+hundred\b/gi, '500'],
    [/\bone\s+thousand\b/gi, '1000'],
    [/\btwo\s+thousand\b/gi, '2000'],
    [/\bthree\s+hundred\b/gi, '300'],
    [/\bfour\s+hundred\b/gi, '400'],
    [/\bsix\s+hundred\b/gi, '600'],
    [/\bseven\s+hundred\b/gi, '700'],
    [/\beight\s+hundred\b/gi, '800'],
    [/\bnine\s+hundred\b/gi, '900'],
    [/\btwo\s+hundred\b/gi, '200'],
    [/\bone\s+hundred\b/gi, '100'],
    [/\beighty\b/gi, '80'],
    [/\bseventy\b/gi, '70'],
    [/\bsixty\b/gi, '60'],
    [/\bfifty\b/gi, '50'],
    [/\bforty\b/gi, '40'],
    [/\bthirty\b/gi, '30'],
    [/\btwenty\b/gi, '20'],
    [/\bfifteen\b/gi, '15'],
    [/\btwelve\b/gi, '12'],
    [/\bten\b/gi, '10'],
    [/\bseven\b/gi, '7'],
    [/\bfive\b/gi, '5'],
    [/\bfour\b/gi, '4'],
    [/\bthree\b/gi, '3'],
    [/\btwo\b/gi, '2'],
    [/\bone\b/gi, '1'],
  ];
  for (let i = 0; i < wordPairs.length; i++) {
    text = text.replace(wordPairs[i][0], wordPairs[i][1]);
  }
  return text.replace(/(\d)\s+\.(\d)/g, '$1.$2');
}

/**
 * Single Authoritative Gated Telemetry Digest:
 * - While required building blocks are missing, strictly locks calculation and tells the Voice Advisor
 *   exactly which inputs are LOCKED vs MISSING so it NEVER improvises numbers.
 * - Once all inputs are present (or user confirms calculation), returns the exact Step 1 -> Step 6
 *   auditable calculation ledger verbatim.
 */
export function buildLiveTelemetryDigest(
  branch: PursuitBranchPayload,
  activeStageLabel = 'stage_1_reqs'
): string {
  const ledger =
    branch.intakeLedger ?? createEmptyIntakeLedger(branch.strategy.clientName, 'ai_factory');
  const evalRes = evaluateCalculationLedger(ledger);

  const lockedList = evalRes.checklist
    .filter((c) => c.status === 'locked' || c.status === 'assumed')
    .map((c) => `${c.label}=${c.displayValue}${c.status === 'assumed' ? ' [ASSUMED]' : ''}`);
  const missingList = evalRes.missingBlocks.map((m) => `${m.label} (${m.missingPrompt})`);

  if (evalRes.gateStatus !== 'calculated' || !evalRes.computed) {
    return [
      `[CALCULATION GATE: LOCKED — DO NOT ESTIMATE OR QUOTE ANY RACK/GPU/KW TOTALS YET]`,
      `Deal: "${ledger.clientName || branch.strategy.clientName}" | Location: ${ledger.locationCity || 'MISSING'} | Stage: ${activeStageLabel} | Reqs: ${branch.requirements.length}.`,
      lockedList.length > 0
        ? `User-Locked Inputs So Far: ${lockedList.join(' ; ')}.`
        : 'User-Locked Inputs So Far: None yet.',
      `MISSING BUILDING BLOCKS REQUIRED BEFORE CALCULATION: ${missingList.join(' ; ')}.`,
      `PROTOCOL: Acknowledge what you just locked, briefly ask the user for the missing building blocks (or ask if they finished giving inputs / want you to suggest explicit assumptions), and wait. NEVER calculate or invent GPU/rack counts before inputs are locked.`,
    ].join(' ');
  }

  const c = evalRes.computed;
  const csInput =
    branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
  const cs = evaluateComputeStorageDesign(branch.strategyPhysics, csInput, ledger);

  const agentValues = Object.values(branch.agents);
  const publishedCount = agentValues.filter(
    (a) => (a.status === 'published' || a.status === 'finalized') && a.output !== null
  ).length;
  const outOfSyncIds = agentValues
    .filter(
      (a) =>
        a.status === 'out_of_sync' ||
        a.status === 'rework_requested' ||
        a.status === 'conflict'
    )
    .map((a) => a.memory.wbsCode);

  const stepLines = c.steps
    .map((s) => `Step ${s.stepNumber} (${s.title}): ${s.formulaDisplay} => ${s.resultDisplay}`)
    .join(' | ');

  const netInput =
    branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics);
  const fac = branch.physicalFacility ?? createDefaultPhysicalFacilityModel();
  const net = evaluateNetworkFabricDesign(
    branch.strategyPhysics,
    csInput,
    netInput,
    ledger,
    fac
  );
  const effectiveFac =
    fac.placedRacks.length > 0
      ? fac
      : {
          ...fac,
          placedRacks: autoArrangeFacilityRacks({
            facility: fac,
            computeRackCount: cs.totalComputeRacks,
            storageRackCount: cs.totalStorageRacks,
            networkRackCount: net.networkRackCount,
            acHallItKw: cs.totalStorageItKw + ((netInput.switchCoolingClass ?? 'dlc_liquid') === 'ac_air' ? net.totalNetworkPowerKw : 0),
            switchesAirCooled: (netInput.switchCoolingClass ?? 'dlc_liquid') === 'ac_air',
            spinePlacement: netInput.spinePlacement,
          }),
        };
  const facEval = evaluatePhysicalFacility({ facility: effectiveFac });
  const lengthMatrix = formatCableLengthMatrixText(net);
  const activeOptionalLabels = (branch.enabledOptionalSpecialists || []).join(', ') || 'None (Bespoke Research & Sovereignty dormant)';

  return [
    `[AUTHORITATIVE VERIFIED STEP-BY-STEP CALCULATION LEDGER — QUOTE ONLY THESE EXACT FIGURES]`,
    `Deal: "${ledger.clientName || branch.strategy.clientName}" | Site Location: ${ledger.locationCity || 'TBD'} | Horizon: ${ledger.contractHorizonYears ?? branch.strategyPhysics.contractHorizonYears} yrs | Screen: ${activeStageLabel} | Published Tracks: ${publishedCount} | Optional Specialists: ${activeOptionalLabels}${outOfSyncIds.length > 0 ? ` | Out-of-Sync: ${outOfSyncIds.join(', ')}` : ''}.`,
    `Locked Inputs: ${lockedList.join(' ; ')}.`,
    `STEP-BY-STEP MATH: ${stepLines}.`,
    `FINAL VERIFIED COMPUTE & STORAGE (WAVE B1): ${c.wholeRacks} Full Racks · ${c.totalGpus.toLocaleString()} ${ledger.acceleratorLabel || 'GPUs'} (${c.actualComputeKwConsumed.toLocaleString()} kW Compute IT · ${c.unallocatedComputeHeadroomKw.toLocaleString()} kW Headroom · Cooling: ${c.coolingClass}) | Storage: ${cs.totalStorageRacks} racks (${cs.totalStorageItKw} kW) · Ports: ${cs.totalComputeNicPorts} Compute NICs + ${cs.totalStorageRdmaPorts} Storage RDMA.`,
    `FINAL VERIFIED NETWORK & CABLING (WAVE B2 · WBS-2.3): ${net.headlineSummary} | Breakout: ${net.ewBreakoutFactor}x (${net.ewUsableLogicalPortsPerSwitch} usable ports/sw, ${net.ewTierCount}-tier) | Copper: ${net.totalCopperCables.toLocaleString()} (${net.copperSharePct}%) | Fiber: ${net.totalFiberCables.toLocaleString()} (${net.fiberSharePct}%) | EXACT LENGTH MATRIX (OEM 1m..50m): [${lengthMatrix}] | Optics Split: ${net.switchSideOpticalTransceivers.toLocaleString()} Switch-Side Finned + ${net.hostSideOpticalTransceivers.toLocaleString()} Host-Side Flat-Top (+${net.sparesOpticalTransceivers.toLocaleString()} spares @ ${net.sparesReservePct}%) | Total Linear Cable: ${net.totalCableLinearMeters.toLocaleString()} m | Optics+AEC Draw: ${net.opticsAndCablePowerKw} kW | AllReduce: ~${net.estimatedAllReduceHopLatencyUs} us | Switch Placement: ${net.inRackL1Active ? 'In-Rack DLC L1 Leaf inside compute racks' : net.switchesInSeparateAcZone ? `Separate AC Hall/Container (${net.effectiveInterZoneCorridorM}m corridor/bridge)` : netInput.spinePlacement.replace(/_/g, ' ')}.`,
    `PHYSICAL FACILITY & LAND LAYOUT (SHARED WBS-2.3/3.1): Mode=${facEval.enclosureModeLabel} (${fac.layoutBasis}) | DLC Hall ${fac.dlcHall.lengthM}x${fac.dlcHall.widthM}x${fac.dlcHall.clearHeightM}m | AC Hall ${fac.acHall.lengthM}x${fac.acHall.widthM}m (corridor ${fac.interZoneCorridorMeters}m) | In-Rack Switches=${fac.inRackSwitchMode} | Fit=${facEval.fittedDay1Racks}/${facEval.totalRequiredDay1Racks} Day-1 racks (overflow=${facEval.overflowRackCount}, pillars=${fac.obstructions.length}, pillarConflicts=${facEval.pillarConflictCount}, AC-in-DLC violations=${facEval.acInDlcViolationCount}) | Clear-Height=${facEval.verticalClearanceOk ? 'OK' : 'SHORTFALL'} | CDU=${facEval.cduTopologyLabel} | Perimeter PACs=${facEval.perimeterPacCount} | Slab=${facEval.effectiveSlabLoadKgPerM2} kg/m2${fac.enclosureMode.startsWith('mdc_') ? ` | Right-Sized MDC Containers: ${designRightSizedMdcContainers({ facility: effectiveFac, computeRackCount: cs.totalComputeRacks, storageRackCount: cs.totalStorageRacks, networkRackCount: net.networkRackCount, floorCduCount: facEval.floorCduCount, acHallItKw: cs.totalStorageItKw + net.totalNetworkPowerKw, switchesAirCooled: true }).summaryLine} | MDC Land: ${evaluateMdcLandPlan({ mdcLand: fac.mdcLand, targetFacilityMw: ledger.totalFacilityMw || 10, acSupportLoadKw: cs.totalStorageItKw + net.totalNetworkPowerKw }).headlineSummary}` : ''}.`,
    `SITE ASHRAE & EVOLVING PUE (WBS-3.1 MDC): ${(() => {
      const siteEval = evaluateSiteThermalAndPue({
        locationCity: ledger.locationCity,
        intakeLedger: ledger,
        strategyPhysics: branch.strategyPhysics,
        computeDesign: csInput,
        networkDesign: netInput,
        siteMdcInput: branch.siteMdcDesign ?? createDefaultSiteMdcInput(),
        physicalFacility: fac,
      });
      return `${siteEval.siteProfile.displayName} (Elev ${siteEval.effectiveElevationMeters}m, ASHRAE 0.4% ${siteEval.effectiveDesignDryBulbC}C DB / ${siteEval.effectiveDesignWetBulbC}C WB, ${siteEval.siteProfile.seismicZone}, ${siteEval.freeCoolingHoursPct}% Free Cooling) | Expected PUE=${c.effectivePueRatio} vs Site-Engineered Annual PUE=${siteEval.engineeredAnnualPue} (Peak ${siteEval.engineeredPeakSummerPue})${siteEval.pueDriftExceedsThreshold ? ` [PUE DRIFT ALERT: ${siteEval.recommendationHeadline} — Ask user whether to keep Expected PUE or adopt Site-Engineered PUE!]` : ''}`;
    })()}.`,
    `DEEP STORAGE & PARALLEL FILESYSTEM (WBS-2.2 · MEERA): ${(() => {
      const stoDeep = evaluateStorageDeepEngineering({
        strategyPhysics: branch.strategyPhysics,
        computeDesign: csInput,
        intakeLedger: ledger,
        config: loadStorageDeepConfig(branch.branchId),
      });
      const stoInc = stoDeep.inconsistencies
        .map((x) => `[${x.severity.toUpperCase()}: ${x.title}]`)
        .join(' ; ');
      return `${stoDeep.headlineSummary} | Protection=${stoDeep.protectionLabel} | Per-Pod=${stoDeep.perPodStripingSummary} | License=${stoDeep.licenseSummary}${stoInc ? ` | STORAGE CHECKS: ${stoInc}` : ''}`;
    })()}.`,
    `DEEP MDC / DC ELECTRICAL SLD, WATER LOOP, CONTAINER & INCONSISTENCY ENGINE (WBS-3.1): ${(() => {
      const mdcDeep = evaluateMdcDeepEngineering({
        strategyPhysics: branch.strategyPhysics,
        computeDesign: csInput,
        networkDesign: netInput,
        intakeLedger: ledger,
        physicalFacility: fac,
        siteMdcInput: branch.siteMdcDesign ?? createDefaultSiteMdcInput(),
        config: loadMdcDeepConfig(branch.branchId),
      });
      const el = mdcDeep.electrical;
      const th = mdcDeep.thermal;
      const ct = mdcDeep.container;
      const fi = mdcDeep.fireAndIbms;
      const pf = mdcDeep.pueFeedback;
      const incTxt = mdcDeep.inconsistencies
        .map((x) => `[${x.severity.toUpperCase()}: ${x.title} -> Ask: ${x.questionForUser}]`)
        .join(' ; ');
      return `SLD & UPS: ${el.uptimeTierLabel} (${el.redundancyLabel}), ${el.htSwitchgearSummary}, ${el.transformerCountTotal}x${el.transformerRatingKva}kVA Tx, ${el.mainLtPccAmpRating}A PCC (${el.acbIncomerCount} ACBs, ${el.atsSyncPanelCount} ATS/Sync), ${el.dgCountTotal}x${el.dgUnitRatingKva}kVA DGs + Bulk Diesel ${el.dieselBulkStockLiters.toLocaleString()}L (${el.dieselBulkTankCount}x${el.dieselTankUnitLiters}L PESO bunded tanks, ${mdcDeep.config.dieselAutonomyHours}h @ ${el.dieselBurnLitersPerHour}L/h), UPS=${el.upsCountTotal}x${el.upsUnitRatingKva}kVA (${el.upsInternalModulesPerFrame}, ${el.upsEfficiencyPct}% eff, ${el.upsInputPfAndThdi}, ${el.upsBypassTopology}, Battery ${el.batteryEnergyKwh}kWh ${mdcDeep.config.batteryChemistry} @ ${el.batteryDcBusVoltageV}VDC / ${el.batteryCabinetCount} cabs, ${el.batterySafetyAndVentilation}, UPS Room Heat ${el.upsRoomHeatRejectionKw}kW -> ${el.upsRoomDedicatedCracCount} CRACs), ${el.distributionSummary}, ${el.dualRpduCount} Dual A+B rPDUs | WATER LOOP & PUMPS: ${th.plantLabel}, ${th.coolingPlantUnitCount}x${(th.coolingPlantUnitKw / 1000).toFixed(1)}MW coolers, Primary Pumps=${th.primaryPumpDutyCount}+${th.primaryPumpStandbyCount} (${th.totalPrimaryFlowM3PerHr} m3/h @ ${th.primaryPumpHeadBar} bar, ${th.primaryPumpMotorKwTotal}kW VFD), Buffer Tank=${th.bufferTankLiters}L (${th.bufferRideThroughMin}min flywheel), Makeup Water Storage=${th.makeupWaterStorageM3}m3 (${th.makeupWaterTankCount}x${th.makeupWaterTankUnitM3}m3 tanks, ${th.dailyWaterMakeupM3} m3/day), Piping=${th.headerPipeDnLabel} SS316L (${th.pipeVelocityMps} m/s, ${th.glycolSolutionLiters}L PG, 25um filter, ${th.leakDetectionRopeMeters}m leak rope) | VESDA FIRE & IBMS: ${fi.vesdaDetectorCount}x VESDA-E (${fi.vesdaCapillaryPoints} pts, ${fi.vesdaZoneCoverage}), ${fi.cleanAgentCylinderCount}x${fi.cleanAgentCylinderUnitKg}kg Novec 1230 (${fi.cleanAgentMassKg}kg @ ${fi.cleanAgentDesignConcPct}% for ${fi.protectedVolumeM3}m3, ${fi.dischargeAndInterlockSpec}), IBMS/EPMS=${fi.ibmsTotalIoPoints} I/O pts (${fi.epmsMeteredPoints} power meters, ${fi.tempHumiditySensorCount} T/RH probes, ${fi.leakRopeZoneCount} leak zones, ${fi.ibmsGatewaySpec}), Security=${fi.cctvCameraCount} 4K CCTV + ${fi.accessControlDoors} 2FA biometric doors | ACOUSTIC SHIELD: ${mdcDeep.acoustic.tierLabel} (${mdcDeep.acoustic.boundaryDbaAt10m} dBA @ 10m vs ${mdcDeep.acoustic.boundaryLimitDba} dBA limit, ${mdcDeep.acoustic.compliant ? 'COMPLIANT' : 'EXCEEDS LIMIT'}, +${mdcDeep.acoustic.acousticPuePenalty} PUE, Wall=${mdcDeep.acoustic.hasPerimeterBarrierWall ? '4.5m Perimeter Barrier ON' : 'OFF'}) | CONTAINER & UNDER-FLOOR: ${ct.scopeLabel}, ${ct.moduleOuterDimensionsM}, ${ct.structuralFrameSpec}, ${ct.wallRoofPanelSpec}, ${ct.fireResistanceRating}, ${ct.plinthFoundationSpec}, ${ct.falseFloorSpec}, ${ct.underFloorPlenumSpec} | CLOSED-LOOP PUE FEEDBACK: Assumed ${pf.assumedContractualPue} vs Bottom-Up ${pf.bottomUpEngineeredPue} (Delta IT=${pf.savedItPowerKw}kW => Option 1: +${pf.potentialExtraRacks} racks/+${pf.potentialExtraGpus} GPUs OR Option 2: downsize plant to ${pf.downsizedFacilityMwIfGpusFixed}MW)${incTxt ? ` | ACTIVE INCONSISTENCIES TO FLAG TO USER: ${incTxt}` : ''}`;
    })()}.`,
  ].join(' ');
}

/**
 * Durable Intra- & Inter-Session Canonical Memory Packet:
 * Injected directly into `liveVoice.setHandlers({ persistentMemory })` so every reconnect,
 * 10-minute WebSocket rollover, deal switch, or next-day reload restores 100% of locked facts,
 * global standing rules, calculation steps, and conversation continuity without sliding-window amnesia.
 */
export function buildCanonicalDealMemoryPacket(params: {
  branch: PursuitBranchPayload;
  activeStageLabel: string;
  globalRules: MemoryEntry[];
  dealNotes: MemoryEntry[];
  savedTranscript?: LiveTranscriptTurn[];
  cumulativeSummary?: string;
}): string {
  const parts: string[] = [];

  if (params.globalRules.length > 0) {
    parts.push(
      `GLOBAL ARCHITECT RULES: ${params.globalRules
        .slice(0, 8)
        .map((r) => r.statement)
        .join(' | ')}`
    );
  }

  parts.push(buildLiveTelemetryDigest(params.branch, params.activeStageLabel));

  if (params.branch.requirements.length > 0) {
    parts.push(
      `LOCKED REQUIREMENTS (${params.branch.requirements.length}): ${params.branch.requirements
        .slice(-10)
        .map((r) => `${r.reqId} ${r.title} [${r.targetMetric}]`)
        .join(' ; ')}`
    );
  }

  if (params.cumulativeSummary && params.cumulativeSummary.trim()) {
    parts.push(`PRIOR SESSION SUMMARY: ${params.cumulativeSummary.trim()}`);
  } else if (params.dealNotes.length > 0) {
    parts.push(
      `RECORDED STAKEHOLDER NOTES: ${params.dealNotes
        .filter((n) => n.status === 'active')
        .slice(-6)
        .map((n) => n.statement)
        .join(' | ')}`
    );
  }

  const visibleTurns = (params.savedTranscript || []).filter((t) => !t.silent);
  if (visibleTurns.length > 0) {
    parts.push(
      `PRIOR CONVERSATION CONTINUITY (${visibleTurns.length} total turns, showing latest): ${visibleTurns
        .slice(-14)
        .map((t) => `${t.speaker.toUpperCase()}: ${t.text}`)
        .join(' | ')}`
    );
  }

  return parts.join('\n');
}

function asFiniteNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.trim().replace(/,/g, '');
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function asBoolean(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === 'yes') return true;
    if (low === 'false' || low === 'no') return false;
  }
  return undefined;
}

/**
 * Converts structured tool or Kosh-extracted JSON fields into a clean `IntakeLedgerPatch`.
 */
export function parseStructuredIntakeToolArgs(
  args: Record<string, unknown>
): {
  ledgerPatch: IntakeLedgerPatch;
  shouldApplyAssumptions: boolean;
  shouldRunCalculation: boolean;
  requirementNote?: string;
} {
  const ledgerPatch: IntakeLedgerPatch = {};

  if (typeof args.clientName === 'string' && args.clientName.trim()) {
    ledgerPatch.clientName = args.clientName.trim();
  }
  if (typeof args.locationCity === 'string' && args.locationCity.trim()) {
    ledgerPatch.locationCity = args.locationCity.trim();
  } else if (typeof args.location === 'string' && args.location.trim()) {
    ledgerPatch.locationCity = args.location.trim();
  }

  const horizon = asFiniteNumber(args.contractHorizonYears);
  if (horizon !== undefined && horizon >= 1 && horizon <= 15) {
    ledgerPatch.contractHorizonYears = Math.round(horizon);
  }

  const totalMw = asFiniteNumber(args.totalFacilityMw ?? args.totalMw ?? args.targetItEnvelopeMw);
  if (totalMw !== undefined && totalMw > 0) {
    ledgerPatch.totalFacilityMw = totalMw;
  }

  const pueRatio = asFiniteNumber(args.pueRatio);
  const puePct = asFiniteNumber(args.pueDeductionPct);
  const pueMw = asFiniteNumber(args.pueDeductionMw);
  // Strict Playbook GOV-01: if pueRatio is provided (1.0..3.0), ALWAYS lock pue_ratio (÷ PUE) and never conflate with %!
  if (pueRatio !== undefined && pueRatio >= 1.0 && pueRatio <= 3.0) {
    ledgerPatch.pueMode = 'pue_ratio';
    ledgerPatch.pueValue = pueRatio;
  } else if (puePct !== undefined && puePct >= 1.0 && puePct <= 2.99) {
    // Defensive guard: if a model mistakenly passed a ratio like 1.2 inside pueDeductionPct, treat as pue_ratio!
    ledgerPatch.pueMode = 'pue_ratio';
    ledgerPatch.pueValue = puePct;
  } else if (puePct !== undefined && puePct >= 3 && puePct < 80) {
    ledgerPatch.pueMode = 'deduct_pct';
    ledgerPatch.pueValue = puePct;
  } else if (pueMw !== undefined && pueMw > 0) {
    ledgerPatch.pueMode = 'deduct_mw';
    ledgerPatch.pueValue = pueMw;
  } else if (typeof args.pueMode === 'string' && asFiniteNumber(args.pueValue) !== undefined) {
    const pm = args.pueMode.trim().toLowerCase();
    if (pm === 'pue_ratio' || pm === 'deduct_pct' || pm === 'deduct_mw') {
      ledgerPatch.pueMode = pm;
      ledgerPatch.pueValue = asFiniteNumber(args.pueValue);
    }
  }

  const slaPct = asFiniteNumber(args.slaAllowancePct ?? args.slaPct);
  if (slaPct !== undefined && slaPct >= 0 && slaPct < 85) {
    ledgerPatch.slaAllowancePct = slaPct;
  }

  const ovhPct = asFiniteNumber(args.nonComputeOverheadPct);
  if (ovhPct !== undefined && ovhPct >= 0 && ovhPct < 70) {
    ledgerPatch.nonComputeOverheadPct = ovhPct;
  }

  // Workload buckets: accepts array of `{ label, sharePct }` OR flat string like `"Use Cases:40, MaaS:30, GPUaaS:30"`
  if (Array.isArray(args.workloadBuckets)) {
    const cleanBuckets: Array<{ label: string; sharePct: number }> = [];
    for (let i = 0; i < args.workloadBuckets.length; i++) {
      const raw = args.workloadBuckets[i] as Record<string, unknown>;
      const lbl = typeof raw?.label === 'string' ? raw.label.trim() : '';
      const pct = asFiniteNumber(raw?.sharePct ?? raw?.pct);
      if (lbl && pct !== undefined && pct >= 0) {
        cleanBuckets.push({ label: lbl, sharePct: pct });
      }
    }
    if (cleanBuckets.length > 0) {
      ledgerPatch.workloadBuckets = cleanBuckets;
    }
  } else if (typeof args.workloadBucketsSpec === 'string' && args.workloadBucketsSpec.trim()) {
    const parsedBuckets: Array<{ label: string; sharePct: number }> = [];
    const segs = args.workloadBucketsSpec.split(/[,;|]+/);
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i].trim();
      const m = seg.match(/^(.+?)[:=\-\s]+(\d+(?:\.\d+)?)\s*%?$/);
      if (m && m[1] && m[2]) {
        parsedBuckets.push({ label: m[1].trim(), sharePct: Number(m[2]) });
      }
    }
    if (parsedBuckets.length > 0) {
      ledgerPatch.workloadBuckets = parsedBuckets;
    }
  }

  if (typeof args.acceleratorLabel === 'string' && args.acceleratorLabel.trim()) {
    ledgerPatch.acceleratorLabel = args.acceleratorLabel.trim();
  } else if (typeof args.accelerator === 'string' && args.accelerator.trim()) {
    ledgerPatch.acceleratorLabel = args.accelerator.trim();
  }
  if (typeof args.acceleratorPresetId === 'string' && args.acceleratorPresetId.trim()) {
    ledgerPatch.acceleratorPresetId = args.acceleratorPresetId.trim();
  }
  if (typeof args.rackFormFactorLabel === 'string' && args.rackFormFactorLabel.trim()) {
    ledgerPatch.rackFormFactorLabel = args.rackFormFactorLabel.trim();
  } else if (typeof args.rackFormFactor === 'string' && args.rackFormFactor.trim()) {
    ledgerPatch.rackFormFactorLabel = args.rackFormFactor.trim();
  }

  const gpr = asFiniteNumber(args.gpusPerRack);
  if (gpr !== undefined && gpr > 0) ledgerPatch.gpusPerRack = gpr;

  const kpr = asFiniteNumber(args.kwPerRack);
  if (kpr !== undefined && kpr > 0) ledgerPatch.kwPerRack = kpr;

  const kpg = asFiniteNumber(args.kwPerGpu);
  if (kpg !== undefined && kpg > 0) ledgerPatch.kwPerGpu = kpg;

  const shouldRunCalculation = asBoolean(args.confirmCalculateNow ?? args.runCalculationNow) === true;
  const shouldApplyAssumptions = asBoolean(args.applyExplicitAssumptions ?? args.useDefaultEstimates) === true;
  if (shouldRunCalculation) {
    ledgerPatch.userConfirmedCalculation = true;
  }

  const requirementNote =
    typeof args.summaryNote === 'string' && args.summaryNote.trim()
      ? args.summaryNote.trim()
      : typeof args.summaryRequirement === 'string' && args.summaryRequirement.trim()
        ? args.summaryRequirement.trim()
        : undefined;

  return {
    ledgerPatch,
    shouldApplyAssumptions,
    shouldRunCalculation,
    requirementNote,
  };
}

/**
 * Deterministic Spoken/Typed Extractor for all 6 AI Factory Building Blocks.
 */
export function extractIntakeLedgerPatchFromUtterance(
  utterance: string,
  currentLedger?: AiFactoryIntakeLedger
): {
  ledgerPatch: IntakeLedgerPatch;
  hasLedgerChange: boolean;
  shouldApplyAssumptions: boolean;
} {
  const clean = normalizeSpokenNumbers(utterance.trim());
  const low = clean.toLowerCase();
  const patch: IntakeLedgerPatch = {};

  // 1. Location detection (cities / explicit "location is X" / "in <City>")
  const knownCities = [
    'Mumbai', 'Navi Mumbai', 'Thane', 'Pune', 'Bengaluru', 'Bangalore', 'Hyderabad',
    'Chennai', 'Delhi', 'New Delhi', 'Noida', 'Gurugram', 'Gurgaon', 'Guwahati',
    'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi', 'Dharamshala', 'Dharamsala', 'Shimla', 'Himachal', 'Nagpur',
    'Singapore', 'Dubai', 'Abu Dhabi', 'Frankfurt', 'London', 'Paris', 'Tokyo', 'Zurich',
  ];
  for (let i = 0; i < knownCities.length; i++) {
    const city = knownCities[i];
    if (new RegExp(`\\b${city.replace(/\s+/g, '\\s+')}\\b`, 'i').test(utterance)) {
      patch.locationCity = city;
      break;
    }
  }
  if (!patch.locationCity) {
    const locMatch = utterance.match(
      /\b(?:location|site|city)\s*(?:is|at|in|:)?\s+([A-Z][A-Za-z\- ]{2,24}?)(?=[,.;]|\s+(?:with|and|for|total|\d)\b|$)/
    );
    if (locMatch && locMatch[1]) {
      patch.locationCity = locMatch[1].trim();
    }
  }

  // Client name if missing
  if (!currentLedger?.clientName) {
    const cMatch = utterance.match(
      /\b(?:deal|pursuit|project|factory|client|customer)\s+(?:for|called|named|is)\s+([A-Z][A-Za-z0-9&.\- ]{1,30}?)(?=[,.;]|\s+(?:in|at|with|running|that|over|\d)\b|$)/i
    );
    if (cMatch && cMatch[1]) {
      patch.clientName = cMatch[1].trim();
    }
  }

  // 2. Total Facility MW (avoid confusing PUE MW deduction with Total Facility MW)
  const pueMwMatch = clean.match(/(?:remove|deduct|minus|subtract)\s+(\d+(?:\.\d+)?)\s*mw\s*(?:for\s*)?pue/i)
    || clean.match(/pue\s*(?:of|is|deduction|removal)?\s*(\d+(?:\.\d+)?)\s*mw\b/i);
  if (pueMwMatch) {
    patch.pueMode = 'deduct_mw';
    patch.pueValue = Number(pueMwMatch[1]);
  }

  const totalMwMatch =
    clean.match(/(?:total|facility|data\s*center|dc|factory|budget|envelope|power)\s*(?:of|is|at|:)?\s*(\d+(?:\.\d+)?)\s*mw\b/i) ||
    clean.match(/(\d+(?:\.\d+)?)\s*mw\s*(?:total|facility|data\s*center|dc|ai\s*factory|power|budget)/i) ||
    (!pueMwMatch ? clean.match(/(\d+(?:\.\d+)?)\s*mw\b/i) : null);
  if (totalMwMatch) {
    patch.totalFacilityMw = Number(totalMwMatch[1]);
  }

  // 3. PUE Ratio or Percentage (Playbook GOV-01: ALWAYS check explicit ratio 1.x/2.x FIRST!)
  if (!pueMwMatch) {
    const pueRatioMatch =
      clean.match(/\bpue\s*(?:ratio\s*)?(?:of|is|at|=|:)?\s*(1\.\d{1,3}|2\.\d{1,3})\b/i) ||
      clean.match(/\b(1\.\d{1,3}|2\.\d{1,3})\s*pue\b/i);
    const puePctMatch =
      clean.match(/(\d+(?:\.\d+)?)\s*%\s*(?:removed\s*|deducted\s*|for\s*)?pue\b/i) ||
      clean.match(/pue\s*(?:deduction|allowance|overhead|removal)\s*(?:of|is|at)?\s*(\d+(?:\.\d+)?)\s*%/i);
    if (pueRatioMatch) {
      patch.pueMode = 'pue_ratio';
      patch.pueValue = Number(pueRatioMatch[1]);
    } else if (puePctMatch) {
      patch.pueMode = 'deduct_pct';
      patch.pueValue = Number(puePctMatch[1]);
    }
  }

  // 4. SLA / Redundancy Allowance %
  const slaMatch =
    clean.match(/(\d+(?:\.\d+)?)\s*%\s*(?:removed\s*|deducted\s*|for\s*)?(?:sla|redundancy|allowance|headroom|maintenance)/i) ||
    clean.match(/(?:sla|redundancy|allowance)\s*(?:of|is|at|=|:)?\s*(\d+(?:\.\d+)?)\s*%/i);
  if (slaMatch) {
    patch.slaAllowancePct = Number(slaMatch[1]);
  }

  // Horizon years
  const durMatch = clean.match(/(\d+)\s*[- ]?\s*year/i);
  if (durMatch) {
    patch.contractHorizonYears = Math.max(1, Math.min(15, Number(durMatch[1])));
  }

  // 5. Workload Buckets (strictly preserve user's exact percentages — NEVER rescale!)
  const pickPct = (pattern: string): number | undefined => {
    const m1 = clean.match(new RegExp(`(\\d{1,3}(?:\\.\\d+)?)\\s*%\\s*(?:for\\s+|to\\s+|in\\s+|of\\s+)?(?:${pattern})`, 'i'));
    if (m1) return Number(m1[1]);
    const m2 = clean.match(new RegExp(`(?:${pattern})\\s*(?:bucket|allocation)?\\s*(?:at|is|to|:|=)?\\s*(\\d{1,3}(?:\\.\\d+)?)\\s*%`, 'i'));
    if (m2) return Number(m2[1]);
    return undefined;
  };

  const detectedBuckets: Array<{ label: string; sharePct: number }> = [];
  const ucPct = pickPct('use[\\s-]?cases?(?:\\s*bucket)?|mission|internal');
  const maasPct = pickPct('(?:serverless\\s*)?maas(?:\\s*bucket)?|mass(?:\\s*bucket)?|model[\\s-]?as[\\s-]?a[\\s-]?service');
  const gpuaasPct = pickPct('(?:bare[\\s-]?metal\\s*)?gpu(?:\\s*as\\s*a\\s*service|aas)(?:\\s*bucket)?|bare[\\s-]?metal');
  const agPct = pickPct('agentic(?:[\\s-]?aas)?(?:\\s*bucket)?');
  const ftPct = pickPct('fine[\\s-]?tun(?:ing|e)(?:[\\s-]?aas)?(?:\\s*bucket)?');

  if (ucPct !== undefined) detectedBuckets.push({ label: 'Use Cases', sharePct: ucPct });
  if (maasPct !== undefined) detectedBuckets.push({ label: 'MaaS', sharePct: maasPct });
  if (gpuaasPct !== undefined) detectedBuckets.push({ label: 'GPUaaS', sharePct: gpuaasPct });
  if (agPct !== undefined) detectedBuckets.push({ label: 'Agentic', sharePct: agPct });
  if (ftPct !== undefined) detectedBuckets.push({ label: 'Fine-Tuning', sharePct: ftPct });

  if (detectedBuckets.length >= 2) {
    patch.workloadBuckets = detectedBuckets;
  } else if (detectedBuckets.length === 1) {
    patch.upsertBucket = detectedBuckets[0];
  }

  // 6. Accelerator & Rack Form Factor (GPUs/rack & kW/rack)
  const gprMatch =
    clean.match(/(\d{1,3})\s*gpus?\s*(?:per|\/)\s*rack/i) ||
    clean.match(/rack\s*(?:of|with|at)\s*(\d{1,3})\s*gpus?/i);
  if (gprMatch) {
    patch.gpusPerRack = Number(gprMatch[1]);
  }

  const kprMatch =
    clean.match(/(\d{2,3}(?:\.\d+)?)\s*kw\s*(?:per|\/)\s*rack/i) ||
    clean.match(/(\d{2,3}(?:\.\d+)?)\s*kw\s*(?:liquid|dlc|rdhx|air)?\s*rack/i);
  if (kprMatch) {
    patch.kwPerRack = Number(kprMatch[1]);
  }

  const kpgMatch = clean.match(/(\d(?:\.\d+)?)\s*kw\s*(?:per|\/)\s*gpu/i);
  if (kpgMatch) {
    patch.kwPerGpu = Number(kpgMatch[1]);
  }

  const preset = findAcceleratorPresetByText(clean);
  if (preset) {
    patch.acceleratorLabel = preset.acceleratorName;
    if (!currentLedger?.acceleratorPresetId || patch.gpusPerRack === undefined) {
      patch.acceleratorPresetId = preset.id;
    }
  }

  // Explicit user confirmation to run calculation or apply assumptions
  if (
    low.includes('do the calculation') ||
    low.includes('run the calculation') ||
    low.includes('calculate now') ||
    low.includes('show me the calculation') ||
    low.includes('finished all inputs') ||
    low.includes('done with inputs')
  ) {
    patch.userConfirmedCalculation = true;
  }

  const shouldApplyAssumptions =
    low.includes('do your own calculation') ||
    low.includes('use your own assumption') ||
    low.includes('suggest defaults') ||
    low.includes('assume defaults') ||
    low.includes('fill the missing');

  const hasLedgerChange = Object.keys(patch).length > 0 || shouldApplyAssumptions;
  return { ledgerPatch: patch, hasLedgerChange, shouldApplyAssumptions };
}

export function parseStructuredStrategyToolArgs(
  args: Record<string, unknown>,
  current: PursuitBranchPayload
): {
  strategyMetaPatch: Partial<PursuitBranchPayload['strategy']>;
  physicsPatch: Partial<StrategyWorkloadInput>;
  clientNameUpdated?: string;
} {
  const strategyMetaPatch: Partial<PursuitBranchPayload['strategy']> = {};
  const physicsPatch: Partial<StrategyWorkloadInput> = {};
  let clientNameUpdated: string | undefined;

  if (typeof args.clientName === 'string' && args.clientName.trim()) {
    const clean = args.clientName.trim();
    strategyMetaPatch.clientName = clean;
    clientNameUpdated = clean;
  }
  if (typeof args.mandateTitle === 'string' && args.mandateTitle.trim()) {
    strategyMetaPatch.mandateTitle = args.mandateTitle.trim();
  }
  if (typeof args.narrativeVision === 'string' && args.narrativeVision.trim()) {
    strategyMetaPatch.narrativeVision = args.narrativeVision.trim();
  }

  const sdRaw =
    typeof args.sizingDirection === 'string' ? args.sizingDirection.trim().toLowerCase() : '';
  if (sdRaw === 'bottom_up_demand' || sdRaw === 'top_down_envelope' || sdRaw === 'fleet_unit_x_sites') {
    physicsPatch.sizingDirection = sdRaw as SizingDirectionMode;
    strategyMetaPatch.sizingDirection = sdRaw as SizingDirectionMode;
  }

  const wrRaw =
    typeof args.workloadRegime === 'string' ? args.workloadRegime.trim().toLowerCase() : '';
  if (
    wrRaw === 'classical_ml_realtime' ||
    wrRaw === 'slm_specialized' ||
    wrRaw === 'llm_moe_frontier' ||
    wrRaw === 'agentic_multistep' ||
    wrRaw === 'multi_tenant_aas' ||
    wrRaw === 'hybrid_mixed'
  ) {
    physicsPatch.workloadRegime = wrRaw as WorkloadRegimeType;
  }

  const stRaw =
    typeof args.spatialTopology === 'string' ? args.spatialTopology.trim().toLowerCase() : '';
  if (
    stRaw === 'single_campus' ||
    stRaw === 'hub_and_spoke' ||
    stRaw === 'distributed_fixed_containers' ||
    stRaw === 'mobile_relocatable_fleet'
  ) {
    physicsPatch.spatialTopology = stRaw as SpatialTopologyType;
  }

  const horizon = asFiniteNumber(args.contractHorizonYears);
  if (horizon !== undefined && horizon >= 1 && horizon <= 15) {
    physicsPatch.contractHorizonYears = Math.round(horizon);
    strategyMetaPatch.contractDurationLabel = `${Math.round(horizon)}-Year Program Horizon`;
  }

  const sessions = asFiniteNumber(args.totalPeakConcurrentSessions);
  if (sessions !== undefined && sessions >= 10) {
    physicsPatch.totalPeakConcurrentSessions = Math.round(sessions);
  }

  const mw = asFiniteNumber(args.targetItEnvelopeMw ?? args.totalFacilityMw);
  if (mw !== undefined && mw >= 0.5) {
    physicsPatch.targetItEnvelopeMw = Number(mw.toFixed(2));
  }

  const smp = asBoolean(args.requiresCoherentSmpMemory);
  if (smp !== undefined) {
    physicsPatch.requiresCoherentSmpMemory = smp;
  }

  const nestedAas = (args.aasMix as Record<string, unknown> | undefined) || {};
  const aasPatch: Partial<StrategyWorkloadInput['aasMix']> = {};
  const bm = asFiniteNumber(args.bareMetalGpuAasPct ?? nestedAas.bareMetalGpuAasPct);
  const ft = asFiniteNumber(args.fineTuningAasPct ?? nestedAas.fineTuningAasPct);
  const maas = asFiniteNumber(args.serverlessMaasPct ?? nestedAas.serverlessMaasPct);
  const ag = asFiniteNumber(args.agenticRagAasPct ?? nestedAas.agenticRagAasPct);
  if (bm !== undefined) aasPatch.bareMetalGpuAasPct = Math.max(0, Math.min(100, Math.round(bm)));
  if (ft !== undefined) aasPatch.fineTuningAasPct = Math.max(0, Math.min(100, Math.round(ft)));
  if (maas !== undefined) aasPatch.serverlessMaasPct = Math.max(0, Math.min(100, Math.round(maas)));
  if (ag !== undefined) aasPatch.agenticRagAasPct = Math.max(0, Math.min(100, Math.round(ag)));
  if (Object.keys(aasPatch).length > 0) {
    physicsPatch.aasMix = { ...current.strategyPhysics.aasMix, ...aasPatch };
  }

  return { strategyMetaPatch, physicsPatch, clientNameUpdated };
}

export function parseStructuredComputeToolArgs(
  args: Record<string, unknown>,
  current: PursuitBranchPayload
): Partial<ComputeStorageDesignInput> {
  const baseCs =
    current.computeStorageDesign ?? createDefaultComputeStorageInput(current.strategyPhysics);
  const patch: Partial<ComputeStorageDesignInput> = {};

  const archRaw =
    typeof args.rackArchitecture === 'string' ? args.rackArchitecture.trim().toLowerCase() : '';
  if (
    archRaw === 'flagship_265kw_w40_cdu' ||
    archRaw === 'nvl72_135kw_liquid' ||
    archRaw === 'rdhx_65kw_modular'
  ) {
    patch.rackArchitecture = archRaw as ComputeRackArchitectureId;
  } else if (archRaw.includes('nvl72') || archRaw.includes('135')) {
    patch.rackArchitecture = 'nvl72_135kw_liquid';
  } else if (archRaw.includes('rdhx') || archRaw.includes('65') || archRaw.includes('modular')) {
    patch.rackArchitecture = 'rdhx_65kw_modular';
  } else if (archRaw.includes('265') || archRaw.includes('w40') || archRaw.includes('flagship')) {
    patch.rackArchitecture = 'flagship_265kw_w40_cdu';
  }

  const spare = asFiniteNumber(args.spareReservePct);
  if (spare !== undefined && spare >= 0 && spare <= 25) {
    patch.spareReservePct = Math.round(spare);
  }

  const bw = asFiniteNumber(args.g4BandwidthGbPerGpu);
  if (bw !== undefined && bw >= 0.5 && bw <= 10) {
    patch.g4BandwidthGbPerGpu = Number(bw.toFixed(1));
  }

  const nestedLadder = (args.runtimeLadder as Record<string, unknown> | undefined) || {};
  const ladderPatch: Partial<ComputeStorageDesignInput['runtimeLadder']> = {};
  const fp8 = asBoolean(args.fp8Fp4Quantization ?? nestedLadder.fp8Fp4Quantization);
  const prefix = asBoolean(args.prefixRadixCaching ?? nestedLadder.prefixRadixCaching);
  const spec = asBoolean(args.speculativeDecoding ?? nestedLadder.speculativeDecoding);
  const disagg = asBoolean(args.disaggregatedPrefillDecode ?? nestedLadder.disaggregatedPrefillDecode);
  const kvOff = asBoolean(args.warmKvRdmaOffload ?? nestedLadder.warmKvRdmaOffload);
  if (fp8 !== undefined) ladderPatch.fp8Fp4Quantization = fp8;
  if (prefix !== undefined) ladderPatch.prefixRadixCaching = prefix;
  if (spec !== undefined) ladderPatch.speculativeDecoding = spec;
  if (disagg !== undefined) ladderPatch.disaggregatedPrefillDecode = disagg;
  if (kvOff !== undefined) ladderPatch.warmKvRdmaOffload = kvOff;
  if (Object.keys(ladderPatch).length > 0) {
    patch.runtimeLadder = { ...baseCs.runtimeLadder, ...ladderPatch };
  }

  return patch;
}

export function extractPhysicsPatchFromUtterance(
  utterance: string,
  current: PursuitBranchPayload
): {
  strategyMetaPatch: Partial<PursuitBranchPayload['strategy']>;
  physicsPatch: Partial<StrategyWorkloadInput>;
  computePatch: Partial<ComputeStorageDesignInput>;
  hasPhysicsChange: boolean;
} {
  const clean = normalizeSpokenNumbers(utterance.trim());
  const low = clean.toLowerCase();
  const strategyMetaPatch: Partial<PursuitBranchPayload['strategy']> = {};
  const physicsPatch: Partial<StrategyWorkloadInput> = {};
  const computePatch: Partial<ComputeStorageDesignInput> = {};

  const durMatch = clean.match(/(\d+)\s*[- ]?\s*year/i);
  if (durMatch) {
    const yrs = Math.max(1, Math.min(15, Number(durMatch[1])));
    physicsPatch.contractHorizonYears = yrs;
    strategyMetaPatch.contractDurationLabel = `${yrs}-Year Program Horizon`;
  }

  const sessMatch = clean.match(/(\d{2,5})\s*(?:peak\s*)?(?:concurrent\s*)?(?:sessions?|users?)\b/i);
  if (sessMatch) {
    physicsPatch.totalPeakConcurrentSessions = Math.max(20, Number(sessMatch[1]));
  }

  const podsMatch = clean.match(
    /(\d{1,4})\s*(?:moving\s*|rugged\s*|single\s*|mobile\s*)?(?:containers?|pods?)\b/i
  );
  const msMatch = clean.match(/(\d+(?:\.\d+)?)\s*ms\b/i);
  const edgePatch: Partial<StrategyWorkloadInput['edgeFleet']> = {};
  if (podsMatch) edgePatch.fleetContainerCount = Math.max(1, Number(podsMatch[1]));
  if (msMatch && Number(msMatch[1]) <= 20) edgePatch.latencyCeilingMs = Number(msMatch[1]);
  if (Object.keys(edgePatch).length > 0) {
    physicsPatch.edgeFleet = { ...current.strategyPhysics.edgeFleet, ...edgePatch };
  }

  if (low.includes('classical ml') || low.includes('sub-ms') || (podsMatch && msMatch && Number(msMatch[1]) <= 5)) {
    physicsPatch.sizingDirection = 'fleet_unit_x_sites';
    physicsPatch.workloadRegime = 'classical_ml_realtime';
    physicsPatch.spatialTopology = 'mobile_relocatable_fleet';
    strategyMetaPatch.sizingDirection = 'fleet_unit_x_sites';
    strategyMetaPatch.workloadRegime = 'classical_ml_realtime';
    strategyMetaPatch.spatialTopology = 'mobile_relocatable_fleet';
    strategyMetaPatch.pursuitArchetypeLabel = 'Distributed / Mobile Real-Time Classical-ML Fleet';
  }

  const hasPhysicsChange =
    Object.keys(physicsPatch).length > 0 ||
    Object.keys(strategyMetaPatch).length > 0 ||
    Object.keys(computePatch).length > 0;
  return { strategyMetaPatch, physicsPatch, computePatch, hasPhysicsChange };
}

export function parseKoshExtractedStateJson(rawText: string): Record<string, unknown> | null {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      return obj as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export const KOSH_STATE_EXTRACTOR_SYSTEM_PROMPT = [
  'You are a strict monotonic JSON input extractor for an AI Factory engineering calculator.',
  'Read the latest user utterance and extract ONLY inputs explicitly stated or modified by the user.',
  'CRITICAL: NEVER invent, estimate, or assume missing values. Omit any key the user did not explicitly state.',
  'Return ONLY a single raw JSON object (no markdown, no prose). Allowed keys:',
  '{',
  '  "clientName": string,',
  '  "locationCity": string,',
  '  "contractHorizonYears": number,',
  '  "totalFacilityMw": number,',
  '  "pueRatio": number (CRITICAL: if user says "PUE 1.2" or "1.20 PUE", ALWAYS set pueRatio=1.2 and NEVER convert it to pueDeductionPct=20!),',
  '  "pueDeductionPct": number (ONLY set if user literally said a percentage sign like "remove 20% for PUE"),',
  '  "pueDeductionMw": number (e.g. 0.25 if user said remove 0.25 MW for PUE),',
  '  "slaAllowancePct": number (e.g. 10 if user said remove 10% for SLA),',
  '  "nonComputeOverheadPct": number,',
  '  "workloadBuckets": [{ "label": string, "sharePct": number }],',
  '  "acceleratorLabel": string (e.g. "VR NVL4", "NVL72", "AMD MI455X", "HGX B200"),',
  '  "rackFormFactorLabel": string,',
  '  "gpusPerRack": number,',
  '  "kwPerRack": number,',
  '  "kwPerGpu": number,',
  '  "confirmCalculateNow": boolean (true ONLY if user explicitly asked to run/show calculation now),',
  '  "applyExplicitAssumptions": boolean (true ONLY if user explicitly asked AI to assume/estimate missing inputs),',
  '  "summaryRequirement": string',
  '}',
  'If the user gave no architectural inputs, return {}.',
].join('\n');

// Keep unused reference helper exported for existing callers
export { evaluateStrategyWorkloadPhysics };


export function parseStructuredNetworkToolArgs(
  args: Record<string, unknown>
): Partial<NetworkFabricDesignInput> {
  const patch: Partial<NetworkFabricDesignInput> = {};

  const techRaw = typeof args.scaleOutTech === 'string' ? args.scaleOutTech.trim().toLowerCase() : '';
  if (techRaw === 'infiniband_xdr_800g' || techRaw.includes('infiniband') || techRaw.includes('xdr') || techRaw === 'ib') {
    patch.scaleOutTech = 'infiniband_xdr_800g' as ScaleOutFabricTechId;
  } else if (techRaw === 'spectrum_x_roce_800g' || techRaw.includes('spectrum') || (techRaw.includes('roce') && techRaw.includes('800')) || (techRaw.includes('ethernet') && techRaw.includes('800'))) {
    patch.scaleOutTech = 'spectrum_x_roce_800g' as ScaleOutFabricTechId;
  } else if (techRaw === 'roce_400g' || techRaw.includes('400')) {
    patch.scaleOutTech = 'roce_400g' as ScaleOutFabricTechId;
  }

  const osNum = asFiniteNumber(args.oversubscriptionRatio);
  if (osNum !== undefined) {
    if (osNum <= 1.2) patch.oversubscriptionRatio = 1.0 as FabricOversubscriptionRatio;
    else if (osNum <= 1.75) patch.oversubscriptionRatio = 1.5 as FabricOversubscriptionRatio;
    else patch.oversubscriptionRatio = 2.0 as FabricOversubscriptionRatio;
  }

  const radixNum = asFiniteNumber(args.switchRadixPorts);
  if (radixNum !== undefined) {
    patch.switchRadixPorts = radixNum >= 96 ? 128 : 64;
  }

  const mediaRaw = typeof args.interconnectMedia === 'string' ? args.interconnectMedia.trim().toLowerCase() : '';
  if (mediaRaw.includes('auto') || mediaRaw.includes('hybrid')) {
    patch.interconnectMedia = 'auto_reach_hybrid' as InterconnectMediaType;
  } else if (mediaRaw.includes('dac') || mediaRaw.includes('passive')) {
    patch.interconnectMedia = 'dac_copper_short' as InterconnectMediaType;
  } else if (mediaRaw.includes('aec') || mediaRaw.includes('active')) {
    patch.interconnectMedia = 'aec_active_copper' as InterconnectMediaType;
  } else if (mediaRaw.includes('opt') || mediaRaw.includes('osfp') || mediaRaw.includes('fiber')) {
    patch.interconnectMedia = 'osfp_dr8_optical' as InterconnectMediaType;
  }

  const dedSto = asBoolean(args.dedicatedStorageFabric);
  if (dedSto !== undefined) patch.dedicatedStorageFabric = dedSto;

  const nsGbps = asFiniteNumber(args.northSouthUplinkGbps);
  if (nsGbps !== undefined && nsGbps >= 100) patch.northSouthUplinkGbps = Math.round(nsGbps);

  const pitch = asFiniteNumber(args.rackPitchMeters);
  if (pitch !== undefined && pitch >= 0.5 && pitch <= 1.6) patch.rackPitchMeters = Number(pitch.toFixed(2));

  const drop = asFiniteNumber(args.overheadTrayDropMeters);
  if (drop !== undefined && drop >= 1.5 && drop <= 8.0) patch.overheadTrayDropMeters = Number(drop.toFixed(1));

  const rpr = asFiniteNumber(args.racksPerRow);
  if (rpr !== undefined && rpr >= 4 && rpr <= 24) patch.racksPerRow = Math.round(rpr);

  const spRaw = typeof args.spinePlacement === 'string' ? args.spinePlacement.trim().toLowerCase() : '';
  if (spRaw.includes('middle') || spRaw === 'mor') {
    patch.spinePlacement = 'middle_of_row' as SpinePlacementMode;
  } else if (spRaw.includes('end') || spRaw === 'eor') {
    patch.spinePlacement = 'end_of_row' as SpinePlacementMode;
  }

  const hostSpd = asFiniteNumber(args.hostPortSpeedGbps);
  if (hostSpd === 200 || hostSpd === 400 || hostSpd === 800) {
    patch.hostPortSpeedGbps = hostSpd;
  }
  const bo = typeof args.ewBreakoutMode === 'string' ? args.ewBreakoutMode.toLowerCase() : '';
  if (bo.includes('2x400') || bo.includes('dual') || bo === '2') {
    patch.ewBreakoutMode = '2x400g_breakout' as BreakoutPolicyMode;
  } else if (bo.includes('4x200') || bo.includes('quad') || bo === '4') {
    patch.ewBreakoutMode = '4x200g_breakout' as BreakoutPolicyMode;
  } else if (bo.includes('1_to_1') || bo.includes('native')) {
    patch.ewBreakoutMode = '1_to_1_native' as BreakoutPolicyMode;
  } else if (bo.includes('auto')) {
    patch.ewBreakoutMode = 'auto_by_host_speed' as BreakoutPolicyMode;
  }
  const swCool = typeof args.switchCoolingClass === 'string' ? args.switchCoolingClass.toLowerCase() : '';
  if (swCool.includes('ac') || swCool.includes('air')) {
    patch.switchCoolingClass = 'ac_air' as SwitchCoolingClass;
  } else if (swCool.includes('dlc') || swCool.includes('liquid')) {
    patch.switchCoolingClass = 'dlc_liquid' as SwitchCoolingClass;
  }
  if (typeof args.nsDualPortActiveActive === 'boolean') {
    patch.nsDualPortActiveActive = args.nsDualPortActiveActive;
  }
  const spares = asFiniteNumber(args.sparesReservePct);
  if (spares !== undefined && spares >= 0 && spares <= 25) {
    patch.sparesReservePct = spares;
  }
  return patch;
}

export function parseStructuredFacilityToolArgs(
  args: Record<string, unknown>,
  prev: PhysicalFacilityModel
): Partial<PhysicalFacilityModel> {
  const patch: Partial<PhysicalFacilityModel> = {};
  const modeStr = typeof args.enclosureMode === 'string' ? args.enclosureMode.toLowerCase() : '';
  if (modeStr.includes('separate') || modeStr.includes('ac_hall') || modeStr.includes('ac hall')) {
    patch.enclosureMode = 'bnm_separate_dlc_ac' as FacilityEnclosureMode;
  } else if (modeStr.includes('isolated')) {
    patch.enclosureMode = 'mdc_isolated_containers' as FacilityEnclosureMode;
  } else if (modeStr.includes('mated') || modeStr.includes('joined') || modeStr.includes('multi')) {
    patch.enclosureMode = 'mdc_mated_multi_module' as FacilityEnclosureMode;
  } else if (modeStr.includes('single') || modeStr.includes('mixed')) {
    patch.enclosureMode = 'bnm_single_hall' as FacilityEnclosureMode;
  }

  const inRackStr = typeof args.inRackSwitchMode === 'string' ? args.inRackSwitchMode.toLowerCase() : '';
  if (inRackStr.includes('dlc') || inRackStr.includes('l1') || inRackStr.includes('leaf')) {
    patch.inRackSwitchMode = 'in_rack_dlc_l1_leaf' as InRackSwitchMountingMode;
  } else if (inRackStr.includes('oob') || inRackStr.includes('ns') || inRackStr.includes('tor')) {
    patch.inRackSwitchMode = 'in_rack_oob_ns_tor' as InRackSwitchMountingMode;
  } else if (inRackStr.includes('dedicated') || inRackStr.includes('pure')) {
    patch.inRackSwitchMode = 'dedicated_network_racks' as InRackSwitchMountingMode;
  }

  const corr = asFiniteNumber(args.interZoneCorridorMeters);
  if (corr !== undefined && corr >= 2 && corr <= 200) {
    patch.interZoneCorridorMeters = corr;
  }

  const lenM = asFiniteNumber(args.hallLengthM);
  const widM = asFiniteNumber(args.hallWidthM);
  if (lenM !== undefined || widM !== undefined) {
    patch.dlcHall = {
      ...prev.dlcHall,
      ...(lenM !== undefined && lenM >= 6 && lenM <= 200 ? { lengthM: lenM } : {}),
      ...(widM !== undefined && widM >= 6 && widM <= 200 ? { widthM: widM } : {}),
    };
  }

  const clearM = asFiniteNumber(args.frontRearClearanceM);
  if (clearM !== undefined && clearM >= 0.7 && clearM <= 2.5) {
    const nextSpecs = { ...prev.rackSpecs };
    (Object.keys(nextSpecs) as Array<keyof typeof nextSpecs>).forEach((k) => {
      nextSpecs[k] = {
        ...nextSpecs[k],
        frontClearanceM: clearM,
        rearClearanceM: clearM,
      };
    });
    patch.rackSpecs = nextSpecs;
  }

  const cduStr = typeof args.cduTopology === 'string' ? args.cduTopology.toLowerCase() : '';
  if (cduStr.includes('integrated') || cduStr.includes('in_rack') || cduStr.includes('built')) {
    patch.cduTopology = 'integrated_in_rack' as CduDeploymentTopology;
  } else if (cduStr.includes('row') || cduStr.includes('floor')) {
    patch.cduTopology = 'in_row_floor_cdu' as CduDeploymentTopology;
  } else if (cduStr.includes('plant') || cduStr.includes('central')) {
    patch.cduTopology = 'centralized_plant_skid' as CduDeploymentTopology;
  }

  const trClass = asFiniteNumber(args.maxTrailerClass);
  if (trClass !== undefined && trClass >= 1 && trClass <= 4) {
    patch.maxTrailerClass = Math.round(trClass) as TrailerClassId;
  }

  return patch;
}


export function formatMdcDeepSpecsForTool(
  branch: PursuitBranchPayload,
  topic: string
): string {
  const ledger =
    branch.intakeLedger ?? createEmptyIntakeLedger(branch.strategy.clientName, 'ai_factory');
  const csIn =
    branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
  const netIn =
    branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics);
  const fac = branch.physicalFacility ?? createDefaultPhysicalFacilityModel();
  const res = evaluateMdcDeepEngineering({
    strategyPhysics: branch.strategyPhysics,
    computeDesign: csIn,
    networkDesign: netIn,
    intakeLedger: ledger,
    physicalFacility: fac,
    siteMdcInput: branch.siteMdcDesign ?? createDefaultSiteMdcInput(),
    config: loadMdcDeepConfig(branch.branchId),
  });
  const t = (topic || 'all').toLowerCase();
  const el = res.electrical;
  const th = res.thermal;
  const ct = res.container;
  const fi = res.fireAndIbms;
  const pf = res.pueFeedback;

  if (t.includes('ups') || t.includes('batt') || t.includes('sld') || t.includes('switchgear') || t.includes('diesel') || t.includes('elec')) {
    return `[MDC ELECTRICAL SLD, UPS & DIESEL SPECS — DWG-05]: Tier=${el.uptimeTierLabel} (${el.redundancyLabel}) | HT Intake=${el.htSwitchgearSummary} (${el.totalFacilityDemandKva} kVA) | Transformers=${el.transformerCountTotal}×${el.transformerRatingKva} kVA (${res.config.transformerType}) | Main LT PCC=${el.mainLtPccAmpRating}A Form 4B (${el.acbIncomerCount} ACBs, ${el.atsSyncPanelCount} ATS/Sync) | Prime DGs=${el.dgCountTotal}×${el.dgUnitRatingKva} kVA + Bulk Diesel=${el.dieselBulkStockLiters.toLocaleString()} L (${el.dieselBulkTankCount}×${el.dieselTankUnitLiters}L PESO bunded tanks, ${res.config.dieselAutonomyHours}h @ ${el.dieselBurnLitersPerHour} L/h, bund ${el.dieselPesoBundAreaM2}m² + ${el.dieselDayTankLitersEach}L day tanks) | UPS=${el.upsCountTotal}×${el.upsUnitRatingKva} kVA (${el.upsCountActive} Active, ${el.upsInternalModulesPerFrame}, ${el.upsEfficiencyPct}% eff, ${el.upsInputPfAndThdi}, ${el.upsBypassTopology}) | Battery Bank=${el.batteryEnergyKwh} kWh ${res.config.batteryChemistry.toUpperCase()} (${res.config.batteryAutonomyMin} min @ ${el.batteryDcBusVoltageV}V DC, ${el.batteryCabinetCount} cabinets; ${el.batterySafetyAndVentilation}) | UPS Room Heat=${el.upsRoomHeatRejectionKw} kW (${el.upsRoomDedicatedCracCount} dedicated CRACs) | Distribution=${el.distributionSummary}, ${el.dualRpduCount} Dual A+B rPDUs | Electrical Loss=${el.electricalLossPct}% (+${el.electricalPueContribution} PUE).`;
  }
  if (t.includes('water') || t.includes('pump') || t.includes('tank') || t.includes('pipe') || t.includes('cool') || t.includes('therm') || t.includes('pue')) {
    return `[MDC WATER LOOP, PUMPS, TANKS & CLOSED-LOOP PUE — DWG-07]: Plant=${th.plantLabel} (${th.coolingPlantUnitCount}×${(th.coolingPlantUnitKw / 1000).toFixed(1)} MW units, ${th.totalHeatRejectionKw} kWth load) | DLC Liquid=${th.dlcLiquidHeatKw} kW (${th.secondaryFlowLpmPerRack} LPM/rack) + Air PACs=${th.airSensibleResidualKw} kW | Primary Water Pumps=${th.primaryPumpDutyCount} Duty + ${th.primaryPumpStandbyCount} Standby (${th.totalPrimaryFlowM3PerHr} m³/hr @ ${th.primaryPumpHeadBar} bar, ${th.primaryPumpMotorKwTotal} kW VFD) | Thermal Buffer Tank=${th.bufferTankLiters.toLocaleString()} L (${th.bufferRideThroughMin}-min DG flywheel) | Makeup Water Storage=${th.makeupWaterStorageM3} m³ (${th.makeupWaterTankCount}×${th.makeupWaterTankUnitM3} m³ tanks, ${res.config.waterMakeupAutonomyHours}h autonomy, ${th.dailyWaterMakeupM3} m³/day draw) | Piping=${th.headerPipeMaterial}, ${th.headerPipeDnLabel} @ ${th.pipeVelocityMps} m/s, ${th.glycolSolutionLiters.toLocaleString()} L propylene glycol, ${th.filtrationSpec}, ${th.leakDetectionRopeMeters} m leak rope | PUE Feedback: Assumed ${pf.assumedContractualPue} vs Bottom-Up ${pf.bottomUpEngineeredPue} (IT Delta ${pf.savedItPowerKw} kW -> +${pf.potentialExtraRacks} racks/+${pf.potentialExtraGpus} GPUs OR downsize plant to ${pf.downsizedFacilityMwIfGpusFixed} MW).`;
  }
  if (t.includes('vesda') || t.includes('fire') || t.includes('novec') || t.includes('ibms') || t.includes('bms') || t.includes('epms') || t.includes('cctv') || t.includes('secur')) {
    return `[MDC VESDA FIRE, NOVEC 1230 & IBMS / EPMS / SECURITY — DWG-08]: Protected Volume=${fi.protectedVolumeM3.toLocaleString()} m³ | VESDA-E=${fi.vesdaDetectorCount}× VEP-A10 aspirating detectors (${fi.vesdaCapillaryPoints} capillary sampling points; ${fi.vesdaZoneCoverage}) | Clean Agent=${fi.cleanAgentName}, ${fi.cleanAgentMassKg.toLocaleString()} kg (${fi.cleanAgentCylinderCount}× ${fi.cleanAgentCylinderUnitKg} kg cylinders @ ${fi.cleanAgentDesignConcPct}% NFPA 2001; ${fi.dischargeAndInterlockSpec}) | IBMS/EPMS=${fi.ibmsTotalIoPoints.toLocaleString()} live I/O points (${fi.epmsMeteredPoints} EPMS power meters, ${fi.tempHumiditySensorCount} T/RH sensors, ${fi.leakRopeZoneCount} leak rope zones; ${fi.ibmsGatewaySpec}) | Physical Security=${fi.cctvCameraCount}× 4K PoE CCTV + ${fi.accessControlDoors}× 2FA biometric mantrap doors (${fi.securityEnvelopeSpec}).`;
  }
  if (t.includes('container') || t.includes('floor') || t.includes('plinth') || t.includes('struct') || t.includes('civil')) {
    return `[MDC CONTAINER STRUCTURE & UNDER-FALSE-FLOOR — DWG-06]: ${ct.scopeLabel} · ${ct.moduleOuterDimensionsM} · Loaded Weight ~${ct.moduleWeightLoadedTons} T | Frame=${ct.structuralFrameSpec} | Panels=${ct.wallRoofPanelSpec} (${ct.fireResistanceRating}, ${ct.ingressProtection}) | Seismic & Roof=${ct.seismicDesignSpec} · ${ct.windAndRainRoofSpec} | Plinth=${ct.plinthFoundationSpec} | False Floor=${ct.falseFloorSpec} (Active Rack Load ${ct.floorLoadKgPerM2} kg/m²) | Under-Floor Plenum=${ct.underFloorPlenumSpec} | Overhead Trays=${ct.overheadTraySegregationSpec}.`;
  }
  return res.headlineSummary;
}


/**
 * Universal On-Demand Spec Reader across ALL 4 Infrastructure Pillars (Compute, Storage, Network, MDC/DC)
 * so Arjun, Meera, Vikram, and Siddharth all share the exact same deterministic read-tool architecture.
 */
export function formatInfraSpecsForTool(
  branch: PursuitBranchPayload,
  domain: string,
  topic = 'all'
): string {
  const d = (domain || 'mdc').toLowerCase();
  const t = (topic || 'all').toLowerCase();
  const ledger =
    branch.intakeLedger ?? createEmptyIntakeLedger(branch.strategy.clientName, 'ai_factory');
  const csIn =
    branch.computeStorageDesign ?? createDefaultComputeStorageInput(branch.strategyPhysics);
  const netIn =
    branch.networkFabricDesign ?? createDefaultNetworkFabricInput(branch.strategyPhysics);
  const fac = branch.physicalFacility ?? createDefaultPhysicalFacilityModel();

  if (d.includes('stor') || d.includes('2.2') || d.includes('meera')) {
    const sto = evaluateStorageDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: csIn,
      intakeLedger: ledger,
      config: loadStorageDeepConfig(branch.branchId),
    });
    const inc = sto.inconsistencies.map((i) => `${i.title} -> Ask: ${i.questionForUser}`).join(' | ');
    return `[INFRA STORAGE SPECS — WBS-2.2 · DWG-09]: Filesystem=${sto.profile.label} | Protection=${sto.protectionLabel} | Capacity=${sto.hotTierUsablePb} PB Hot Usable (${sto.hotTierRawPb} PB Raw) + ${sto.warmLakeUsablePb} PB Warm Lake (${sto.warmLakeRawPb} PB Raw) = ${sto.totalUsablePb} PB Usable / ${sto.totalRawPb} PB Raw | Throughput=${sto.deliveredHotReadGbPerSec.toLocaleString()} GB/s Read / ${sto.deliveredHotWriteGbPerSec.toLocaleString()} GB/s Write (${sto.bandwidthPerGpuGbPerSec} GB/s/GPU) | Checkpoint=${sto.estimatedCheckpointSizeTb} TB in ${sto.actualCheckpointWriteSec}s (${sto.checkpointOverheadPct}% overhead @ ${sto.config.checkpointIntervalMin}m interval) | Hardware=${sto.hotNvmeNodeCount} Hot NVMe + ${sto.warmObjectNodeCount} Object Nodes across ${sto.totalStorageRackCount}× 42U AC Racks (${sto.totalStorageItKw} kW IT) | Network=${sto.totalStorageRdmaPorts}× ${sto.rdmaPortSpeedGbps}G RDMA Ports (${sto.perPodStripingSummary}) | License=${sto.licenseSummary}${inc ? ` | CHECKS: ${inc}` : ''}.`;
  }

  if (d.includes('comp') || d.includes('2.1') || d.includes('arjun')) {
    const cs = evaluateComputeStorageDesign(branch.strategyPhysics, csIn, ledger);
    const ev = evaluateCalculationLedger(ledger);
    const wholeRacks = ev.computed?.wholeRacks ?? cs.totalComputeRacks;
    const totalGpus = ev.computed?.totalGpus ?? (wholeRacks * (ledger.gpusPerRack ?? 80));
    return `[INFRA COMPUTE SPECS — WBS-2.1]: Accelerator=${ledger.acceleratorLabel || csIn.rackArchitecture} | Compute Racks=${wholeRacks} (${totalGpus.toLocaleString()} GPUs @ ${ledger.gpusPerRack ?? 80} GPUs/rack, ${ledger.kwPerRack ?? 265} kW/rack) | Compute IT Power=${cs.totalComputeItKw.toLocaleString()} kW | Compute NICs=${cs.totalComputeNicPorts.toLocaleString()} | In-Rack Switch Mounting=${fac.inRackSwitchMode} | Cooling=${ev.computed?.coolingClass || 'Direct Liquid Cooling (DLC W40)'}.`;
  }

  if (d.includes('net') || d.includes('2.3') || d.includes('vikram')) {
    const net = evaluateNetworkFabricDesign(branch.strategyPhysics, csIn, netIn, ledger, fac);
    return `[INFRA NETWORK SPECS — WBS-2.3 · DWG-02/03]: ${net.headlineSummary} | Breakout=${net.ewBreakoutFactor}x (${net.ewUsableLogicalPortsPerSwitch} usable ports/sw, ${net.ewTierCount}-tier) | Copper=${net.totalCopperCables} (${net.copperSharePct}%) / Fiber=${net.totalFiberCables} (${net.fiberSharePct}%) | Linear Cable=${net.totalCableLinearMeters.toLocaleString()} m | Length Matrix=[${formatCableLengthMatrixText(net)}] | Transceivers=${net.switchSideOpticalTransceivers} Switch-Finned + ${net.hostSideOpticalTransceivers} Host-Flat-Top + ${net.sparesOpticalTransceivers} Spares | Power=${net.totalNetworkPowerKw} kW (Optics=${net.opticsAndCablePowerKw} kW).`;
  }

  // Default: MDC/DC (including new Acoustic Shield topic!)
  if (t.includes('acoust') || t.includes('noise') || t.includes('dba') || t.includes('decibel')) {
    const res = evaluateMdcDeepEngineering({
      strategyPhysics: branch.strategyPhysics,
      computeDesign: csIn,
      networkDesign: netIn,
      intakeLedger: ledger,
      physicalFacility: fac,
      siteMdcInput: branch.siteMdcDesign ?? createDefaultSiteMdcInput(),
      config: loadMdcDeepConfig(branch.branchId),
    });
    const ac = res.acoustic;
    return `[MDC ACOUSTIC SHIELD & NOISE SPECS — WBS-3.1]: Tier=${ac.tierLabel} | Unmitigated Yard Source=${ac.unmitigatedSourceDba} dBA -> Attenuation=-${ac.attenuationDb} dB -> Boundary @ 10m=${ac.boundaryDbaAt10m} dBA vs Limit ${ac.boundaryLimitDba} dBA (${ac.compliant ? 'COMPLIANT' : 'EXCEEDS LIMIT'}) | PUE Impact=+${ac.acousticPuePenalty} (Eng. PUE=${res.pueFeedback.bottomUpEngineeredPue}) | Yard Footprint Adder=+${ac.yardFootprintAdderPct}% | Barrier Wall=${ac.barrierWallSpec} | Equipment Mitigation=${ac.equipmentMitigationSpec}.`;
  }

  return formatMdcDeepSpecsForTool(branch, t);
}

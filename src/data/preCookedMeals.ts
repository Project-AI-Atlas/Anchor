import { createBlankDeal, runFullDealPipeline } from '../engines/pillarHealth';
import type {
  AnchorProject,
  CenterObjective,
  MasterCatalog,
  StageArtifactItem,
  WorkloadGravity,
} from '../types/anchorProject';

export interface PreCookedMealArchetype {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  centerObjective: CenterObjective;
  workloadGravity: WorkloadGravity;
  clientName: string;
  dealName: string;
  siteCity: string;
  highlights: string[];
  buildDeal: (catalog: MasterCatalog, ownerEmail: string) => AnchorProject;
  starterArtifactKinds: StageArtifactItem['kind'][];
}

export const PRE_COOKED_MEALS: PreCookedMealArchetype[] = [
  {
    id: 'sovereign_30rack_265kw',
    title: 'Sovereign State AI DC (30 × 265 kW Flagship)',
    subtitle: 'Guwahati (Zone V) · 2-Tier GB200 NVL4 Blades · Integrated In-Rack CDU · 13.5m Heavy Bays',
    badge: 'Strawman · v0',
    centerObjective: 'sovereign_ai_dc',
    workloadGravity: 'mixed',
    clientName: 'North-East Sovereign AI Mission',
    dealName: 'Guwahati 30-Rack Sovereign AI Hub',
    siteCity: 'Guwahati',
    highlights: [
      '30 × Flagship 265 kW Warm-Water Integrated-CDU racks (3,600 GPUs @ 30 NVL4 blades/rack)',
      'Zero external row CDUs (in-rack redundant CDUs) + 13.5m Wide-Body Heavy 2MW Bays',
      'Zone V seismic & elevated monsoon plinth + 4-Rail Balanced RoCEv2',
    ],
    starterArtifactKinds: [
      'executive_overview',
      'compute_rack_blade',
      'mdc_flipbook',
      'xdr_fabric_tco',
      'mandala_strategy',
    ],
    buildDeal: (catalog, ownerEmail) => {
      const draft = createBlankDeal({
        clientName: 'North-East Sovereign AI Mission',
        dealName: 'Guwahati 30-Rack Sovereign AI Hub',
        archetype: 'public_psu_ministry',
        siteCity: 'Guwahati',
        ownerEmail,
        catalogVersion: catalog.meta.catalogVersion,
      });
      draft.meta.activeMealArchetypeId = 'sovereign_30rack_265kw';
      draft.brief.centerObjective = 'sovereign_ai_dc';
      draft.brief.workloadGravity = 'mixed';
      draft.brief.selectedComputeSkuId = 'CMP-DLC-265KW-WARM';
      draft.brief.selectedBladeSkuId = 'BLD-GB200-NVL4';
      draft.brief.targetRackCount = 30;
      draft.brief.bladesPerRackOverride = 30;
      draft.brief.computeFormFactor = 'dlc_rack';
      draft.brief.switchCoolingDomain = 'mgx_dlc_busbar';
      draft.brief.switchPlacementDistance = 'adjacent_in_row';
      draft.brief.useCase.workloadProfile = 'hybrid_train_infer';
      draft.brief.useCase.concurrentUsers = 1200;
      draft.brief.useCase.avgContextTokens = 32000;
      draft.brief.useCase.datasetTb = 1200;
      draft.sizing.networkTopologyChoice = 'roce_4rail_balanced';
      return runFullDealPipeline(draft, catalog);
    },
  },
  {
    id: 'commercial_maas_factory',
    title: 'Commercial MaaS / GPUaaS AI Factory',
    subtitle: 'Chennai (Coastal / 30°C WB) · 800G XDR Liquid Switches · Disaggregated P/D · Unit Floor',
    badge: 'Strawman · v0',
    centerObjective: 'commercial_ai_factory',
    workloadGravity: 'inference',
    clientName: 'Apex Sovereign Cloud Factory',
    dealName: 'Chennai Commercial Token Factory',
    siteCity: 'Chennai',
    highlights: [
      'Flagship 265 kW Warm-Water W40 racks clear Chennai 30°C wet-bulb without summer throttling',
      '8-Rail InfiniBand / XDR adjacent liquid switches cutting fiber/optics CapEx',
      'Disaggregated Prefill-Decode + Multi-Tenant metering + Unit Cost/GPU-hr floor',
    ],
    starterArtifactKinds: [
      'executive_overview',
      'compute_rack_blade',
      'xdr_fabric_tco',
      'optimization_ladder',
      'mdc_flipbook',
    ],
    buildDeal: (catalog, ownerEmail) => {
      const draft = createBlankDeal({
        clientName: 'Apex Sovereign Cloud Factory',
        dealName: 'Chennai Commercial Token Factory',
        archetype: 'commercial_ai_factory',
        siteCity: 'Chennai',
        ownerEmail,
        catalogVersion: catalog.meta.catalogVersion,
      });
      draft.meta.activeMealArchetypeId = 'commercial_maas_factory';
      draft.brief.centerObjective = 'commercial_ai_factory';
      draft.brief.workloadGravity = 'inference';
      draft.brief.selectedComputeSkuId = 'CMP-DLC-265KW-WARM';
      draft.brief.selectedBladeSkuId = 'BLD-GB200-NVL4';
      draft.brief.targetRackCount = 8;
      draft.brief.bladesPerRackOverride = 30;
      draft.brief.computeFormFactor = 'dlc_rack';
      draft.brief.switchCoolingDomain = 'mgx_dlc_busbar';
      draft.brief.switchPlacementDistance = 'adjacent_in_row';
      draft.brief.useCase.workloadProfile = 'commercial_maas';
      draft.brief.useCase.concurrentUsers = 1800;
      draft.brief.useCase.avgContextTokens = 32000;
      draft.sizing.networkTopologyChoice = 'ib_8rail_fat_tree';
      draft.sizing.optimizationProfile.servingEngine = 'dynamo';
      draft.sizing.optimizationProfile.disaggregatedPrefillDecode = true;
      return runFullDealPipeline(draft, catalog);
    },
  },
  {
    id: 'geospatial_defense_smp',
    title: 'Geospatial / Defense Analytics Hub (+ 16-Socket SMP)',
    subtitle: 'Navi Mumbai · Heterogeneous GPU + 64 TB Coherent SMP · High-Bandwidth G4 Parallel',
    badge: 'Strawman · v0',
    centerObjective: 'sovereign_ai_dc',
    workloadGravity: 'agentic_long_context',
    clientName: 'National Geospatial & Maritime Command',
    dealName: 'Hybrid GPU + 64TB Coherent SMP Hub',
    siteCity: 'Navi Mumbai',
    highlights: [
      '4 × Flagship 265 kW racks (480 GPUs) paired with 2 × 16-Socket 64 TB Coherent SMP Supernodes',
      'High-endurance G3.5 KV-Cache + G4 GDS Parallel storage for EO satellite tiles & graph analytics',
      'Air-gapped Sovereign Kubernetes + Slurm control plane',
    ],
    starterArtifactKinds: [
      'executive_overview',
      'compute_rack_blade',
      'mandala_strategy',
      'mdc_flipbook',
    ],
    buildDeal: (catalog, ownerEmail) => {
      const draft = createBlankDeal({
        clientName: 'National Geospatial & Maritime Command',
        dealName: 'Hybrid GPU + 64TB Coherent SMP Hub',
        archetype: 'public_psu_ministry',
        siteCity: 'Navi Mumbai',
        ownerEmail,
        catalogVersion: catalog.meta.catalogVersion,
      });
      draft.meta.activeMealArchetypeId = 'geospatial_defense_smp';
      draft.brief.centerObjective = 'sovereign_ai_dc';
      draft.brief.workloadGravity = 'agentic_long_context';
      draft.brief.selectedComputeSkuId = 'CMP-DLC-265KW-WARM';
      draft.brief.selectedBladeSkuId = 'BLD-GB200-NVL4';
      draft.brief.targetRackCount = 4;
      draft.brief.bladesPerRackOverride = 30;
      draft.brief.includeScaleUpSmpNodes = true;
      draft.brief.scaleUpSmpNodeCount = 2;
      draft.brief.useCase.workloadProfile = 'agentic_long_context';
      draft.brief.useCase.avgContextTokens = 64000;
      draft.brief.useCase.datasetTb = 800;
      draft.sizing.networkTopologyChoice = 'roce_4rail_balanced';
      return runFullDealPipeline(draft, catalog);
    },
  },
  {
    id: 'frontier_training_lab',
    title: 'Frontier Foundation Training Cluster',
    subtitle: 'Bengaluru (24°C WB Free-Cooling) · 16 × 265 kW Racks · Rail-Only 800G Fabric',
    badge: 'Strawman · v0',
    centerObjective: 'frontier_ai_lab',
    workloadGravity: 'training',
    clientName: 'Indic Frontier Foundation Lab',
    dealName: 'Bengaluru 16-Rack Foundation Training Cluster',
    siteCity: 'Bengaluru',
    highlights: [
      '16 × Flagship 265 kW racks (1,920 GPUs) with year-round adiabatic free-cooling in Bengaluru',
      'Rail-Only InfiniBand / XDR topology eliminating spine switches for 35–55% fabric savings',
      'Slurm HPC scheduler + G4 Parallel checkpoint burst fabric',
    ],
    starterArtifactKinds: [
      'executive_overview',
      'compute_rack_blade',
      'xdr_fabric_tco',
      'mdc_flipbook',
    ],
    buildDeal: (catalog, ownerEmail) => {
      const draft = createBlankDeal({
        clientName: 'Indic Frontier Foundation Lab',
        dealName: 'Bengaluru 16-Rack Foundation Training Cluster',
        archetype: 'private_enterprise',
        siteCity: 'Bengaluru',
        ownerEmail,
        catalogVersion: catalog.meta.catalogVersion,
      });
      draft.meta.activeMealArchetypeId = 'frontier_training_lab';
      draft.brief.centerObjective = 'frontier_ai_lab';
      draft.brief.workloadGravity = 'training';
      draft.brief.selectedComputeSkuId = 'CMP-DLC-265KW-WARM';
      draft.brief.selectedBladeSkuId = 'BLD-NEXTGEN-NVL4';
      draft.brief.targetRackCount = 16;
      draft.brief.bladesPerRackOverride = 24;
      draft.brief.switchCoolingDomain = 'mgx_dlc_busbar';
      draft.brief.switchPlacementDistance = 'adjacent_in_row';
      draft.brief.useCase.workloadProfile = 'multi_node_training';
      draft.brief.useCase.modelParamsB = 405;
      draft.brief.useCase.datasetTb = 2000;
      draft.sizing.networkTopologyChoice = 'rail_only';
      return runFullDealPipeline(draft, catalog);
    },
  },
];

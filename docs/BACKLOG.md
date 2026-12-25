# Anchor — Master Architecture Backlog & Execution Roadmap (Rev 23.0)

Last Updated: 2026-12-24 (Rev 20.0 — Full WBS Engineering & UX Dependency Alignment before Wave D Commercials: Step 2B-3 split cleanly into Step 2B-3A [3-Mode Interactive Pod/SU/Dragonfly+ Cells, Mid-Pursuit Reiteration, Agent Choreography, 2D/3D Pod-Cell Sync & International Accent Mirroring] + Step 2B-3B [4K CAD Diagram Exporter, Per-Deal Client Logo, Editable Names for ALL Agents & Collapsible Right-Side Wave Controls]; Added Step 2C [Deep Storage WBS-2.2, Standard Software/Platform WBS-3.2, Performance & Benchmarking WBS-3.3, Implementation/Managed Services WBS-3.4, Full Specialist Deep-Dives & Unified Pursuit Notes/Sketch/Pending/Feedback Hub]; Phase B5 covers Wave D Commercials WBS-4.1 + Always-Available CoS Living Solution Document [.docx + Print-PDF] + .pptx & .xlsx Export Factory)

---

## 1. Completed Milestones (Phase A → Phase B4 Step 1)

- [x] **Shell, Branding & Persistence:** Official ANCHOR Brand Master v2 SVG/PWA, Shweta White header, Split-Seam Speaker toggle (`Cmd/Ctrl + \`), Safe Top-Bar/Back navigation, Graceful Exit modal, Deal Manager isolation, Master Catalog Studio, Corporate Brand Logo Vault, and Kosh Key Vault.
- [x] **Phase B1–B3 (Gated Ledger, Compute/Storage Base & 4-Plane Network Base):** Zero-assumption 6-block Calculation Ledger, `42U`/`18U` rack elevations, 5-tier storage (`G1–G5`) base sizing, 4-plane Leaf-Spine base engine, SVG cable topology, and dormant opt-in gating for Bespoke Research (`WBS-1.1`) & Sovereignty (`WBS-1.3`).
- [x] **Phase B4A (Governance, PUE Fidelity, Site ASHRAE, Playbooks & Summary-First UX):**
  - Strict PUE Ratio Fidelity (`GOV-01`), Site Geography & 12-Month ASHRAE Climate + Bottom-Up Evolving PUE (`WBS-3.1`) with Keep Expected vs. Adopt Engineered PUE gate, editable OEM Playbooks (`GOV-01..02`, `NET-01..04`, `MDC-01..02`), Summary-First Left Panel + Provenance-Checked Deletion, Sticky 5-Tab Deep-Dive Bar, and persistent System RAG pill (`Manual Queue` vs. `Auto-Cascade`).
- [x] **Phase B4 Step 1 (Named Specialist Team Roster, 4-Part Voice Fingerprints & Dual-Socket Baton Handoff):**
  - 11-specialist region-authentic named roster, 4-part Voice Fingerprints, distinct Gemini Live & Sarvam Bulbul v3 voices, dual-socket `sessionResumption: {}` pre-connect baton pass, and hard ban on silent browser-TTS degradation.

---

## 2. Completed — Drop 1: Phase B4 Step 2A (v1 → v3: Physics Core, Full-Screen 2D Layout, Right-Sized MDC Containers & Bandwidth-Driven Network)

- [x] **Baton Audio Stutter Fix (`liveVoiceAdapter.ts`) & Playbooks Expansion (`LAY-01..06`, `NET-05..07`, `MDC-03`).**
- [x] **Shared `PhysicalFacilityModel` (4 Enclosure Modes, Site Gates & Right-Sized MDC Containers):**
  - BnM Single Mixed Hall, BnM Separate DLC + AC Halls, MDC Isolated Standalone Containers (highway trailer-class capped + outdoor IP67 bridges), and MDC Mated Multi-Module Hall (side-by-side bays + Insulated Thermal Partition).
  - Integrated In-Rack CDUs (`MDC-03`), multi-wall zero-overlap perimeter `PAC-1..N` (`180 kW` CRAH `N+1`), opt-in `EXP` shells, slab load, clear height, and freight lift gates.
- [x] **Full-Screen 2D Hall Blueprint, Drag-Drop Rack Studio & MDC Campus Land Optimizer (`FacilityLayoutStudio.tsx`):**
  - Pinned sticky toolbar, `0.6 m` DC tile grid snap, proportional cabinet sizes, crisp vertical labels, Zoom In/Out (`25%–300%`) + `⊡ Fit` + pinch-to-zoom, touch-safe `🖐 Pan / Scroll` vs. `✥ Move Racks`, 20-step `↶ Undo / ↷ Redo`, Blueprint underlay + 2-point calibration, and MDC Land Optimizer.
- [x] **Bandwidth-Driven `WBS-2.3` Network & Cabling Engine (`networkFabricEngine.ts`, `NetworkFabricStudio.tsx`):**
  - 4-plane switch & cable engine (EW, Storage RDMA, NS Ethernet-only MMR per `NET-03`, Air-Gapped OOB BMC), breakout port derivation (`1:1`, `2×400G`, `4×200G`), auto L3 Super-Spine escalation (`NET-07`), `[1..50]` m Copper vs. SMF Optical SKU matrix, split Finned/Flat-Top optics, and Vikram live telemetry + voice tools.

---

## 3. Completed — Drop 2 & Drop 3: Phase B4 Step 2B-1 & Step 2B-2 (Separated Dual 3D Studios & Shell Polish)

- [x] **Independent Network 3D Logical Digital Twin (`WBS-2.3` · `NetworkLogical3DTwinStudio.tsx`, `anchor3dEngine.ts`, `networkLogicalTwinModel.ts`):**
  - Strictly isolated inside Wave B2 (Network) & Vikram's Deep Dive; zero-dependency Retina `<canvas>` 3D engine; full-screen viewport opening on Plane 1 (`EW Scale-Out`), auto-fit camera, left Tier 0–3 ruler, screen-space label collision suppression, Medium X-Ray, Click-to-Trace Path Inspector, Single-Switch Failure-Domain Simulator, collapsible Inspector drawer, and pinch-to-zoom crash fix.
- [x] **Independent Physical DC Hall & MDC 3D Walkthrough (`WBS-3.1` · `PhysicalFacility3DWalkthroughStudio.tsx`, `physicalFacility3dModel.ts`):**
  - Strictly isolated inside Wave C (MDC & Ops), 2D Hall Studio & Siddharth's Deep Dive; 1:1 sync across all 4 enclosure modes, labeled outer container/hall shells with corner posts vs. inner solid racks, outdoor MEP Utility Yard & Admin/Staging block, segregated 3D cable trays, and clickable `42U` Inside-Rack Explode drawer.
  - Free Architectural 3D Camera decoupled from human (`🔄 Orbit` | `🖐 Pan / Scroll` | `🚶 Walk Human`), full-range zoom (`3.5 m`–`96 m`), two-finger pan/pinch, anatomically proportioned 6-ft (`1.83 m`) scale engineer figure, live clearance HUD, optional `0.9 × 1.2 m` Rack-Dolly cart, optional `👁 1st-Person Eye`, and docked `SUMMON TO FLOOR` specialist bar.
- [x] **Main Workspace Shell UX Cleanup (`PursuitCoordinationWorkspace.tsx`, `RunningCommentaryDock.tsx`):**
  - Responsive button wrapping, single-row pinned Stage Tabs with scrollable governance/action headers, and safe `inset: 0` viewport framing across iPad, Pixel Fold & MacBook.

---

## 4. Pending Queue — Drop 3B: Phase B4 Step 2B-3 (Stepwise: 2B-3A Topology/Pods/Cells → 2B-3B 4K Blueprints, Logos, All-Agent Names & UX Collapse)

### Completed — Step 2B-3A: Interactive Pod/SU/Dragonfly+ Cell Design, Lock-In Q&A, Topology Cascade & 2D/3D Sync
- [x] **3-Mode Interactive Cluster Building Blocks (`Arjun WBS-2.1 ↔ Vikram WBS-2.3 ↔ Meera WBS-2.2 ↔ Siddharth WBS-3.1` + Customer):** (with hard `265 kW` intra-node vs. `NVL72` SuperPOD SU & `AMD Helios` UALoE guardrails)
  1. **Flexible Rail-Optimized Clos / Fat-Tree:** Exact MW/budget fit aligned to GPU rails, with automatic **2-Tier Clos Cliff Alerts** (e.g., recommending trimming racks or `2×400G` breakout to stay 2-Tier and eliminate an expensive L3 Super-Spine tier).
  2. **OEM Reference Pod / NVIDIA SuperPOD Scalable Units (`SU`):** Radix-aligned vendor SUs (`256 / 512 / 576 / 1,024` GPUs or custom editable Pod size) with clear separation of **Scale-Up Domain (`NVLink/UALink`)** vs. **Scale-Out Pod/SU Boundary**, eliminating stranded switch ports.
  3. **HPC Dragonfly+ Cells (`DF+`):** Bipartite local Leaf + local Spine per Cell with **zero L3 Super-Spine**, interconnected via all-to-all global optical inter-cell trunks (cutting switch CapEx ~25–35% at large HPC scale).
- [x] **Mid-Pursuit Topology Switching, Reiteration & Cross-Agent Interaction:** (4-step Arjun↔Vikram↔Meera↔Siddharth Lock-In Q&A + waterfall sync; *note: 2-line Gemini Live French/international accent diction tweak moves cleanly to Step 2B-3B alongside `TeamRosterModal` & `geoVoiceLocale`*)
  - Switching topology mode or Pod/Cell size mid-pursuit triggers clean **System RAG (`AMBER`) impact propagation** across Compute racks, L1/L2/L3 (or Local/Global) switches, `1m–50m` copper/fiber BOM, Storage RDMA per-Pod/Cell alignment (`Meera`), and contiguous Pod/Cell-to-Row or Container mapping (`Siddharth`).
  - Interactive Arjun ↔ Vikram ↔ Siddharth voice & UI negotiation (voice tool support to switch topology, snap to clean 2-Tier SU, or compare Clos vs. `DF+` switch savings) + **International Multilingual Accent Mirroring** (Gemini Live Native replies in natural French/international accents when spoken to by international colleagues, while transcripts, tool calls, specs & handoffs remain in canonical English).
- [x] **2D & 3D Visual Upgrades for Pods / SUs / `DF+` Cells:** (framed 3D Clos Pod/Block envelopes + 3D All-to-All `DF+` Cell Ring + 2D Wired Network & 2D/3D Hall rack unit tags)
  - **3D Network Logical Twin:** Morph cleanly between framed **Clos Pod / SU Enclosures** (printing exact `GPUs · Racks · L1 · L2` per Pod/SU) and a **3D All-to-All Dragonfly+ Cell Ring** (showing local bipartite Leaf+Spine cells + sweeping global optical trunks, zero L3 tier).
  - **2D Wired Network & 2D/3D Physical Hall/MDC:** Group racks visually by Pod/SU/Cell badges (`POD-1`, `CELL-1`) and align contiguous rows or MDC container bays per Pod/Cell to minimize cross-container cabling.

### Completed — Step 2B-3B: High-Res 4K CAD Diagram Downloads, Dual Logos, All-Agent Names & Wave Panel UX Declutter
- [x] **On-Demand 4K Engineering Diagram Exporter (`4K PNG 3840×2160` + `Vector SVG`):** (`cadBlueprintExporter.ts` wired to all 4 visual studios: `DWG-01A/B` 2D Hall & MDC Land, `DWG-02` 2D Wired Network, `DWG-03` 3D Network Twin, `DWG-04` 3D Hall/MDC)
  - Instant **`⬇ Export Drawing`** button on all 4 visual studios (`2D Hall/Land`, `2D Fully Wired Network`, `3D Network Twin`, `3D Hall/MDC Walkthrough`).
  - Offscreen CAD Sheet Composer producing pure-white (`#FFFFFF`) high-detail engineering drawings with double-line zone border (`A–D` / `1–6`), expanded annotations & dimensions, bottom-left **Legend Box**, and bottom-right **Engineering Title Block** (Our Logo, Client Logo, Deal/Site, Drawing #, Key Metrics, Scale, Version, Date, `PROVISIONAL / LOCKED` stamp) — directly reusable inside Phase B5 `.docx` & `.pptx` exports.
- [x] **Per-Deal Client Logo Capture & Editable Names for ALL Agents:** (`dealBrandingAndRosterStore.ts` + `DealBrandingAndIdentityModal.tsx`: Our Corporate Logo + Per-Deal Client Logo + Title Block Metadata + editable Principal Advisor & CoS names linked directly to 11-Specialist Team Roster)
  - Add per-deal **Client Logo** uploader (PNG/JPG/SVG stored per deal in IndexedDB) alongside existing corporate logo (`BrandLogoVault`).
  - Extend **`👥 Team Roster`** so **every agent** — including **Principal Advisor** (default Maitreyi) and **Chief of Staff (`CoS`)** in addition to all 11 specialists — has an editable name propagating across UI, voice prompts, and document chapter ownership.
- [x] **Right-Side Wave Panel UX Declutter (`▴ Collapse / ▾ Expand Controls`):** (collapsible Governance/Stage Header bar, non-sticky scrollable inline `FacilityLayoutStudio` with compact `▾ Tools & KPIs` default & duplicate 3D button removed, collapsible 12-field Network Parameters grid; *Pending 2-file voice micro-patch on `liveVoiceAdapter.ts` [Vikram intermittent stutter] & `geoVoiceLocale.ts` [French native-accent mirroring] once uploaded*)
  - Add clean expand/collapse toggles on the Stage Action Bar and studio parameter panels across Wave A, B1, B2, and C so locked parameter grids fold out of the way, giving generous breathing room to KPIs, diagrams, and specialist deep dives.

---


### Completed — Drop A (Step 2B-4A): Deep MDC/DC Electrical SLD, Water Loop, Container Under-Floor, 3D Yard, Closed-Loop PUE & Demand Screen-Sync
- [x] **Deep MDC / DC Engineering Engine (`mdcDeepEngineeringEngine.ts`, `MdcDeepEngineeringStudio.tsx`):**
  - **Electrical SLD (`DWG-05` + 4K PNG/SVG):** HT (`11/33 kV` RMU/VCB) $\rightarrow$ Transformers $\rightarrow$ Main LT Switchgear (`PCC/ACB/ATS`) $\leftarrow$ Prime DG Sets + PESO Bunded Bulk Diesel Stock (`24/48/72h`) $\rightarrow$ Modular UPS / DRUPS + Li-Ion/VRLA Batteries $\rightarrow$ Busway/RPP + Dual-Feed `A+B` rPDUs across Uptime Tiers II/III/IV (`N+1 / 4-to-3 / 2N`).
  - **Thermal, Water Loop, Pumps & Storage Tanks (`DWG-07` + 4K PNG/SVG):** Dry/Adiabatic/Chiller plant, Primary `Duty + Standby (N+1)` VFD water pumps (`m³/hr`, `bar`, kW), insulated Thermal Buffer Tank, `24–72h` Makeup Water Storage Tanks, SS316L `DN100–DN250` piping, glycol %, 25 µm filtration, and addressable leak-detection rope.
  - **Container Structural & Under-False-Floor Cutaway (`DWG-06` + 4K PNG/SVG):** Single Container vs. Full Hall inspection, Corten/IS 2062 steel frame, Rockwool `EI120` vs. PIR panels, elevated monsoon plinth, `600–1,000 mm` calcium-sulphate false floor exposing under-floor SS316 supply/return headers + branch whips + drip trays + leak rope, VESDA + Novec 1230, and IS 1893 seismic bracing.
  - **Closed-Loop PUE Reinvestment & Cross-Domain Inconsistency Advisor:** Surfaces freed IT kW (reinvest into `+GPUs` vs. downsize facility MW) and proactively flags PUE drift, `265 kW` slab loads, ambient dry-cooler violations, Tier IV CapEx trade-offs, and Pod-to-container splits.
- [x] **3D Outdoor Utility Yard & Under-Floor Cutaway (`PhysicalFacility3DWalkthroughStudio.tsx`):** Added 3D HT/Tx, DG, Bunded Diesel Tanks, Water Pumps, Water Storage Tanks & Coolers in the yard + 3D Under-False-Floor SS316 piping X-Ray + instant demand camera presets (`Single Container`, `Under-Floor`, `Elec/Diesel Yard`, `Water/Cool Yard`).
- [x] **Demand-Driven Voice Screen Switching (`focus_engineering_view`), Deep MDC Telemetry & Anti-Reintroduction Guard (`App.tsx`, `voiceTelemetryDigest.ts`, `PursuitCoordinationWorkspace.tsx`):** Agents know the active viewport, pull up the exact SLD / Container Cutaway / Water Loop / PUE / 3D Yard screen on demand, stop re-introducing themselves mid-session, and Wave C is consolidated into one clean single-row bar.
- [x] **Completed — Drop B (Step 2B-4B: Universal Screen↔Agent↔Speech Sync, Persistent Last-Touch Conversation Checkpoint, Deep UPS/VESDA/IBMS `DWG-08`, Ambient Noise/Bark Gate, Vikram PCM Fix, 2D/3D Panning & Single-Row Dropdown UX):**
  - Universal `viewportContextRouter.ts` bidirectional mapping across all 25 screens + Layer-2 deterministic speech-to-screen router + fixed `prewarmBatonSocket` screen-sync injection + `get_mdc_engineering_specs` & `control_3d_camera` tools.
  - Persistent `conversationCheckpointStore.ts` saving last-touch discussion point, screen, and introduced agents inside Deal JSON / Vault summary & `.pursuit.json` so voice sessions resume cleanly (*"Last we left off here — would you like to continue or did you have another question?"*) without restarting or re-introducing.
  - Deep UPS/Battery Room internals (IGBT bricks, bypass, UL 9540A Li-Ion, UPS room CRACs) + new `🔥 VESDA-E Fire, Novec 1230 & IBMS/EPMS/Security` studio (`DWG-08` SVG + 4K CAD PNG/SVG).
  - Sample-accurate back-to-back PCM scheduling fixing Vikram micro-stutter + 3-layer Adaptive Ambient Noise / Dog-Bark / Door-Slam / Room-Chatter Rejection Gate (`liveVoiceAdapter.ts`) + French/international native-accent mirroring (`geoVoiceLocale.ts`).
  - Single-row dropdown command bars (`📐 View ▾`, `⚙ Design ▾`, `⬇ Export ▾`), smooth grab-and-drag 2D panning, true camera-basis 1:1 3D panning across both 3D studios, collapsed 3D `Legend ▾` pills, and agent-guided 3D camera zoom/container/yard navigation.

---

## 5. Restructured Domain Pillar Execution Queue (Vision & Strategy → Infrastructure [COMPLETE] → Software/Use Cases/Opt → Benchmarks/Services → Analytical Workbench → Finance & CoS Factory)

### Completed — Infra Completion & Pillar Shell Restructure (Step 1):
- [x] **Two-Level Executive Pillar Shell (`PursuitCoordinationWorkspace.tsx`):** Reorganized workspace into **Vision & Strategy** (Umbrella) + Big Domain Blocks (**Infrastructure** drilling cleanly into `Compute 2.1 | Storage 2.2 | Network 2.3 | MDC/DC 3.1`, **Optimization**, **Software**, **Use Cases**, **Benchmarks**, **Services**, **Finance**, **Workbench & Dossier**).
- [x] **Deep Storage & Parallel Filesystem Studio (`WBS-2.2` · Meera — `storageDeepEngineeringEngine.ts`, `StorageDeepEngineeringStudio.tsx`):** Interactive filesystem selector (`WEKA`, `VAST Data`, `DDN EXAScaler / Lustre`, `IBM Spectrum Scale`, `Ceph + MinIO`), Raw-to-Usable RAID/EC overhead, checkpoint burst GB/s vs. write window, per-Pod GPUDirect RDMA striping, 4K CAD `DWG-09` export, and hardware/software licensing BOM.
- [x] **Optional MDC Acoustic Shield & Noise Mitigation (`WBS-3.1` · Siddharth — `mdcDeepEngineeringEngine.ts`, `MdcDeepEngineeringStudio.tsx`, `PhysicalFacility3DWalkthroughStudio.tsx`):** Selectable `Standard (≤75 dBA)` / `Enhanced Louvers & Isolators (≤65 dBA)` / `Full 4.5m Perimeter Acoustic Shield Wall (≤55 dBA)` with live boundary dBA compliance alerts, PUE penalty integration, yard footprint adder, and 3D perimeter acoustic barrier wall rendering.
- [x] **Universal Context-to-Screen, On-Demand Spec Tool (`get_infra_engineering_specs`) & Last-Touch Checkpoint Across ALL 4 Infrastructure Pillars:** Uniform real-time speech/narrative routing and zero-preamble checkpoint continuity across Maitreyi, Arjun, Meera, Vikram, and Siddharth.

### Pending — Step 2 (Software, Use Cases & Deep Optimization):
- [x] **Deep Storage & Parallel Filesystem Studio (`WBS-2.2` · Meera):** *(Completed above — verified in `step2c1InfraPillarStorageAcoustic.test.ts`)*
  - Interactive filesystem & architecture selector (`WEKA`, `VAST Data`, `DDN EXAScaler / Lustre`, `IBM Spectrum Scale`, `Ceph/MinIO` object), raw-to-usable RAID/EC overhead, checkpoint burst GB/s vs. MTBF, per-Pod/Cell GPUDirect RDMA striping, exact NVMe/JBOF server rack & power BOM, and storage software licensing BOM.
- [ ] **Standard Software & Cloud Platform Stack Studio (`WBS-3.2` · Devika):**
  - Base Linux OS, Cluster Orchestrator (`Slurm`, `Kubernetes`, `Run:ai`, `BCM`), Fabric Manager (`UFM / RoCE telemetry`), AI Software Stack (`NVIDIA AI Enterprise / NIM`, `Open-Weight vLLM / SGLang`), MaaS/GPUaaS multi-tenant metering, DCIM/Observability, and 1–5 yr per-GPU / per-node software licensing BOM.
- [ ] **Performance, Benchmarking & FAT/SAT Acceptance Studio (`WBS-3.3` · Kabir):**
  - Theoretical Peak vs. Delivered Goodput waterfall (`HPL`, `HPL-MxP`, `MLPerf` Training/Inference, Tokens/sec/GPU, TTFT/TPOT, NCCL AllReduce bus BW, checkpoint stall overhead) + formal **FAT / SAT / Burn-In acceptance test matrix** and pass/fail gates.
- [ ] **Implementation, Delivery & Managed Services Studio (`WBS-3.4` · Nandini):**
  - Turnkey SI services scope (site survey, factory staging/burn-in, rigging/logistics, cabling labor, DLC hydronic commissioning, SAT), T0 $\rightarrow$ Go-Live Gantt milestones, spares/RMA pool, 24×7 on-site/remote L1–L3 managed ops FTE staffing model, and multi-year AMC/support BOM.
- [ ] **Generic Analytical Workbench (Customer Inputs & Outputs) + Unified Notes, Freehand Sketch & Pending/Feedback Hub (Step 4 — Pre-Finance Gate):**
  - Dedicated analytical workbench ingesting messy customer inputs (RFP PDFs/text, BoQ CSV/Excel tables, workload questionnaires, corrigenda) for deterministic + Kosh multi-agent compliance gap analysis, side-by-side comparison against Anchor outputs, and sensitivity runs.
- [ ] **Full 11-Specialist Deep Dives Audit:**
  - Eliminate remaining Phase A placeholders so **all 11 specialists** expose real step-by-step calculations, formulas, trade-offs, and BOM tables inside their 5-tab Deep Dive.
  - Add a persistent cross-wave **Notes, Sketch & Pending Actions Register** capturing: (a) rough meeting notes & Apple Pencil / touch freehand sketches, (b) customer feedback & RFP corrigenda, and (c) every "sketchy/provisional" assumption & open pending action owned by Customer, Internal, or a named specialist — auto-feeding `CoS`'s per-chapter Pending Lists.

---

## 6. Pending Queue — Drop 4: Phase B5 (Live Wave D Commercials & Always-Available CoS Export Factory)

- [ ] **Live `WBS-4.1` Commercial, Cash-Flow & Risk Engine (`Aditi`):**
  - Rolls up all **6 verified technical BOM streams** (`Compute`, `Storage`, `Network & Cabling`, `Facility / MDC Civil & MEP`, `Standard Software`, `Implementation & Managed Services`) + Site Power OpEx into CapEx, OpEx, MCR cash-flow trough, BGs, and EMV risk buffers.
  - Strictly enforces External Client-Safe masking (hiding internal margins/budgets) and currency rules (`INR Lakhs/Crores` for Indian clients vs. `EUR Millions` for internal leadership).
- [ ] **Always-Available `CoS` Living Solution Document (Snapshot On-Demand at Any Stage):**
  - Triggerable anytime via **`📄 Build Solution Doc`** or voice (*"Ask [CoS Name] to compile our solution document as it stands"*).
  - **Full Co-Branded Publication Structure:**
    1. **Page 1 — Cover Page:** Our Logo + Client Logo, Deal/RFP Title, Site & Capacity Headline, Snapshot Version (`Working Draft` / `Frozen`), Date, Author, Confidentiality Stamp.
    2. **Page 2 — Intentionally Blank** (duplex inside cover).
    3. **Page 3 — Table of Contents (TOC):** Structured chapters with live readiness badges (`LOCKED` / `PARTIAL` / `PENDING`) and page numbers.
    4. **Executive Summary + Structured WBS Chapters (Ch 1–8) + Conclusions:** Detailed prose, deterministic tables, embedded 4K CAD drawings & ASHRAE charts, running header/footer (logos, version, `Page X of Y`), and an auto-generated **Per-Chapter Pending List** pulled from the unified Pending/Notes register.
  - **Dual Native Outputs:** Browser-generated **Editable Microsoft Word (`.docx`)** + **Print-Ready Publication PDF**, supporting Instant Deterministic vs. LLM-Enriched prose, External vs. Internal audience masking, and direct `CoS` voice/chat chapter refinement.
- [ ] **Full `CoS` Export Factory (`.docx` + `.pptx` + `.xlsx`):**
  1. **Living Solution Proposal (`.docx` + Print-PDF)** (above).
  2. **Executive Pitch Deck (`.pptx`):** 16:9 widescreen executive slides adhering strictly to corporate template geometry (white canvas, `Tosh A Black` 24pt headers, `Roboto` <=12pt body, native tables, embedded 4K diagrams, 3.1-inch footer clearance, zero raw 500-row cable dumps).
  3. **Auditable Live-Formula Workbook (`.xlsx`):** Multi-tab editable Excel model with transparent formulas across `01_Inputs_&_Playbooks`, `02_Power_&_Rack_Ledger`, `03_Compute_&_Storage_BOM`, `04_Network_L1_L2_L3_&_Cabling`, `05_MDC_BnM_Land_Thermal_&_MEP`, `06_Software_Benchmarks_&_Services`, and `07_Commercials_&_Cashflow`.

---

## 7. Pending Queue — Post-V1: Phase B6 (Manual Version Forking & Side-by-Side Comparison) & Drop 5 (Yantra Voice SDK)

- [ ] **Manual Version Preservation & Forking (`+ Fork New Version`):** Snapshot the active design read-only (`v1.0`) and iterate feedback cleanly on a forked branch (`v1.1` / `Option B`) without losing free live editing.
- [ ] **Side-by-Side Engineering & Commercial Delta Comparison Studio:** Compare any two versions across Power/PUE, Compute/Pod-Cell Topology, Storage, Switches/Optics, Hall/Land Fit, Software/Services, and Wave D Commercials (`₹ Cr` / `€ M`), with **`★ Promote to Active Baseline`** and Option A vs. Option B export.
- [ ] **Drop 5 — Portable `Voice-Ops-Playbook` & Headless Yantra Voice SDK (`Project-Yantra` Extraction):** Decouple `LiveVoiceAdapter`, `VoiceAgentRuntime`, dual-socket baton pre-warmer, barge-in echo guard, multilingual accent rules, and generic Persona Registry cleanly from Anchor for portfolio-wide reuse.

# Anchor — Master Architecture Backlog & Execution Roadmap (Rev 17.7)

Last Updated: 2026-12-24 (Rev 17.7 — Step 2A-v2 Shipped: Right-Sized Trailer-Compatible MDC Containers, Integrated In-Rack CDUs [MDC-03], Perimeter PACs, 0.6m DC Tile Grid Snap, Zoom & 20-Step Undo/Redo; Drop 1 Complete: Playbook Rules LAY-01..05 & NET-05..07, MDC Campus Land Master-Planner & Auto Container-Size Optimizer, 2D Customer Blueprint Upload & Drag-Drop Rack Layout with Provisional-to-Exact Waterfall, In-Rack DLC Switches, Bandwidth-Driven L1/L2/L3 Switch & 1m..50m Copper/Fiber BOM, Independent 3D Network Logical Twin & 3D AC/DLC Physical Walkthrough with 6-ft Human Avatar, Wave D Export Factory, and Post-B5 Yantra Voice SDK Extraction)

---

## 1. Completed Milestones (Phase A → Phase B4 Step 1)

- [x] **Shell, Branding & Persistence:** Official ANCHOR Brand Master v2 SVG/PWA, Shweta White header, Split-Seam Speaker toggle (`Cmd/Ctrl + \`), Safe Top-Bar/Back navigation, Graceful Exit modal, Deal Manager isolation, Master Catalog Studio, and Kosh Key Vault.
- [x] **Phase B1–B3 (Gated Ledger, Compute/Storage & 4-Plane Network Base):** Zero-assumption 6-block Calculation Ledger, `42U`/`18U` rack elevations, 5-tier storage (`G1–G5`), 4-plane Leaf-Spine base engine, SVG cable topology, and dormant opt-in gating for Bespoke Research (`WBS-1.1`) & Sovereignty (`WBS-1.3`).
- [x] **Phase B4A (Governance, PUE Fidelity, Site ASHRAE, Playbooks & Summary-First UX):**
  - **Strict PUE Ratio Fidelity (`GOV-01`):** Fixed `1.2` vs `20%` (`1.25`) conflation strictly across voice tools, regex parser, and Kosh JSON prompt (`10 MW ÷ 1.20 = 8,333.3 kW` Gross IT $\rightarrow$ `-10%` SLA $= 7,500$ kW $\rightarrow$ `28 Racks · 2,240 GPUs`).
  - **Site Geography, ASHRAE Climate & Live Bottom-Up Evolving PUE (`WBS-3.1`):** Curated site DB + full user survey overrides, 12-month ASHRAE dry-bulb/wet-bulb/W40 free-cooling SVG chart, cooling plant & `N+1`/`4-to-3`/`2N` electrical loss math, clickable `📍 Site · ASHRAE · Eng. PUE` header chip, and explicit **Keep Expected vs. Adopt Site-Engineered PUE** decision gate.
  - **Engineering Playbooks Studio:** Preloaded editable OEM rules (`GOV-01..02`, `NET-01..04`, `MDC-01..02`) with `OEM PLAYBOOK` vs `USER MODIFIED` tags and local persistence.
  - **Summary-First Left Panel & Provenance-Checked Deletion:** Defaults to clean `📋 Summary` decision log + search + on-demand `📜 Verbatim` toggle, `🧹 Prune` non-design chatter cleaner, strict `REQ-*` chat-chaff filter, and per-turn `🗑` Design Impact Confirmation (`Delete Chat Only` vs `Delete & Update Design`).
  - **Context-Sensitive Sticky Deep-Dive & System RAG Governance:** Pinned 5-tab bar opening directly on `1. Step-by-Step Math & Formulas`, plus persistent **🟢 GREEN / 🟡 AMBER / 🔴 RED** System RAG pill with **Manual Queue** (default) vs **Auto-Cascade** toggle and 1-click `⚡ Recalculate All Waves`.
- [x] **Phase B4 Step 1 (Named Specialist Team Roster, 4-Part Voice Fingerprints & Dual-Socket Baton Handoff):**
  - **11-Specialist Named Roster & 4-Part Voice Fingerprints (`specialistVoicePersonas.ts`, `TeamRosterModal.tsx`):** Region-authentic human first names (India: Vikram, Siddharth, Arjun, Meera, Rohan, Devika, Kabir, Nandini, Aditi, Kavya, Rajesh; Global alternatives; zero collision with Principal Advisor), distinct Gemini Live voice IDs, distinct Sarvam Bulbul v3 speakers, explicit 4-part Voice Fingerprints (`pace`, `cadence`, `temperament`, `domainBoundary`), mandatory `en-IN` accent lock, and editable **`👥 Team Roster`** modal with per-deal Sarvam Bulbul v3 Hybrid toggle.
  - **Dual-Socket Parallel Pre-Connect Baton Pass:** Principal Architect stays live to introduce specialists by name while **Socket B** silently pre-connects with `sessionResumption: {}` (eliminating `WS 1008` collisions), promoting instantaneously on audio drain.
  - **Hard Ban on Silent Browser-TTS Degradation:** Surfaces clear error banner + `↻ Retry Native Voice` instead of silently dropping into robotic `speechSynthesis`.

---

## 2. Completed — Drop 1: Phase B4 Step 2A (Physics Core, Land/Hall 2D Layout, Bandwidth-Driven Switch/Cable Engine & Baton Polish)

- [x] **Baton Exchange Audio Stutter Fix (`liveVoiceAdapter.ts`):**
  - Reset `nextPlaybackTime` playback cursor cleanly and enforce a ~280 ms mic echo-guard window on `completePromotion()` so the initial handoff syllable never stutters.
- [x] **Playbooks Library Expansion (`playbooksEngine.ts`, `PlaybooksModal.tsx`):**
  - `LAY-01`: Per-Rack Front & Rear Service Clearance (default `1.0 m` front / `1.0 m` rear, independently editable per rack type: Compute DLC, Network Switch, Storage, CDU/RPP).
  - `LAY-02`: Perimeter Egress & Rack-Dolly Turning Aisle (default `1.5 m` for `>1,400 kg` dense racks).
  - `LAY-03`: Floor Structural Slab Load & Column Clearance Limit (default `1,500 kg/m²` BnM slab/raised-floor check).
  - `LAY-04`: MDC Perimeter Fire-Tender & Heavy Logistics Envelope (`6.0 m` NBC fire/truck road, `12.5 m` 40-ft flatbed turning radius, `4.5 m` crane outrigger pads).
  - `LAY-05`: MDC Admin, NOC, Security Gatehouse, Covered Unloading Dock, De-Crating/Unpacking/Rack-Dressing Staging & Spares Store footprints.
  - `NET-05`: Speed-Dependent Copper DAC / AEC Reach Matrix (`800G/1.6T`: `2 m` DAC / `4 m` AEC; `400G`: `3 m` DAC / `5 m` AEC; `25G/100G`: `5 m` DAC; OOB Cat6A `50 m`).
  - `NET-06`: Standard Purchasable OEM Cable Length Increments (`[1, 2, 3, 5, 7, 10, 15, 20, 30, 50]` m).
  - `NET-07`: In-Rack DLC Switch U-Reservation (`2U–4U`) & Automatic 3-Tier L3 Super-Spine Escalation (`L1 Leaf Count > L2 Spine Radix`).
- [x] **Shared `PhysicalFacilityModel` (4 Facility Modes + Site Engineering Gates):**
  - Support all 4 enclosure modes cleanly:
    1. **BnM — Single Mixed Hall** (Grid / U-Shaped / L-Shaped)
    2. **BnM — Separate DLC Hall + AC Hall** (editable inter-hall corridor distance in meters)
    3. **MDC — Isolated Standalone Containers** (`0.5 MW AC`, `1 MW Small DLC`, `2 MW Large DLC` spaced apart with outdoor IP67 armoured fiber bridges)
    4. **MDC — Mated Multi-Module Hall (Sidewall-Joined / Ganged Bays)** (continuous interior white space & shared overhead trays)
  - Real-world physical site validation gates:
    - Vertical clear-height stack (`Raised Floor 0–1.0 m` + `2.5 m Rack` + `0.8–1.2 m Overhead Containment`).
    - Ground vs. Upper-Floor freight elevator door `W × H` & payload (`kg`) vs. heaviest rack (`1,400–1,800 kg`), plus raised-floor reinforcement.
    - Overhead segregated trays vs. Under-floor plenum cable routing toggle (adjusting vertical `z` leg in 3D Manhattan distance).
    - Indoor CDU / VESDA / Clean-Agent gas keep-outs and max CDU-to-rack hydronic header run.
    - **Phase 1 (Day-1 Active) vs. Phase 2 (Reserved Future Growth Shell)** rack & container bay tags.
- [x] **MDC Campus Land Master-Planner & Automatic Container-Size Optimizer:**
  - Upload customer **land survey map / plot plan (PNG/JPG/PDF)** with 2-point scale calibration OR start from provisional plot `L × W` / acres.
  - Carve out boundary setbacks, slopes/drainage, `6.0 m` fire/truck loop road, `12.5 m` trailer turning arcs, `4.5 m` crane pads, **Out-of-Hall MEP Utility Yard** (dry/adiabatic coolers/chillers, water buffer tanks, HT substation/transformers, DG/fuel yard, fire pump house), and **Admin / NOC / Truck Unloading / Unpacking / Rack-Dressing Staging Block**.
  - Calculate exact **Net Leftover Buildable Compute Area** and automatically evaluate/recommend optimal container size (`0.5 MW AC`, `1 MW DLC`, `2 MW DLC`, Isolated vs. Mated) for Day-1 MW + Phase-2 expansion bays.
- [x] **2D Hall Blueprint Upload & Interactive Drag-and-Drop Rack Layout Tool (Provisional → Exact Waterfall):**
  - **Mode 1 — Provisional Envelope:** Start from `L × W × H` hall size (`PROVISIONAL LAYOUT`) until customer drawing arrives.
  - **Mode 2 — Customer Blueprint Underlay:** Upload PNG/JPG/PDF floor plan, 2-point pixel-to-meter calibration, mark structural **pillars/columns**, freight doors, riser shafts, and MEP panels (with optional Gemini Vision pillar pre-detection), and carve **DLC Zone** & **AC Zone** polygons directly over the blueprint.
  - **Drag, Drop & Rotate (`0°/90°/180°/270°`, touch-friendly for iPad/Pixel Fold):** Shaded per-rack-type `1.0 m` front/rear clearance zones, 1-click auto-layout presets (Parallel / U-Shaped / L-Shaped / MoR / EoR), live rack-fit & overflow count, collision / clearance / `NET-02` AC-in-DLC rule validation, and mid-pursuit **`Auto-Refit Around Pillars`** $\rightarrow$ System RAG waterfall to cabling, PUE, 3D & BOM.
- [x] **`WBS-2.1` Compute In-Rack Switch Mounting:**
  - Selectable per-compute architecture: `Pure Compute Rack` vs. `In-Rack OOB + NS ToR` vs. `In-Rack Liquid-Cooled L1 Leaf (DLC ToR)` — cascading live into `42U` U-reservation (`2–4U`), rack kW/kg, `1–2 m` intra-rack copper jumpers, elimination of dedicated L1 floor racks, and DLC vs. AC PUE split.
- [x] **Bandwidth-Driven `WBS-2.3` Network & Cabling Engine (EW, Storage RDMA, NS, OOB):**
  - Derive usable ports deterministically from switch silicon capacity (`Tbps`), physical cage count/speed, and breakout factor (`1:1`, `1×800G → 2×400G`, `1×800G → 4×200G`) dynamically updating L1/L2 switch counts and straight vs. Y-/quad-breakout cables.
  - Oversubscription-driven downlink/uplink cage split, A/B active-active dual-porting (NS & Storage), rail-aligned EW quantization, and automatic 3-Tier **L3 Super-Spine** escalation (`L1 > L2 radix`).
  - Exact pricing-grade **`[1, 2, 3, 5, 7, 10, 15, 20, 30, 50]` m Copper (DAC / AEC / Cat6A) vs. SMF Optical Fiber SKU table**, split **Switch-Side Finned-Top** vs. **Host-Side Flat-Top** optical transceivers + spares % (`NET-04`).
  - **Vikram (`WBS-2.3`) Conversational Upgrade:** Inject complete `Length × Medium × Transceiver` SKU matrix into live telemetry + expose `get_cable_and_transceiver_bom` & `update_facility_layout` voice tools + proactively surface AC-hall switch placement, breakout trade-offs, and in-rack DLC switch options in live voice discussions.

---

## 3. Pending Queue — Drop 2: Phase B4 Step 2B-1 (Network 3D Logical Digital Twin)

- [ ] **Independent Three.js Logical Fabric Validator (`WBS-2.3` Full-Screen Deep Dive — `What · Why · How`):**
  - Clean 3D Clos/Fat-Tree logical hierarchy (**GPU Rails → L1 Leaf → L2 Spine → L3 Super-Spine**) across all 4 isolated planes (**EW Scale-Out**, **Storage RDMA**, **NS Border/MMR**, **OOB BMC**) with zero walls/MEP clutter.
  - Visualizes breakout Y-splits (`1×800G → 2×400G`), A/B dual-port redundancy, Medium X-Ray (Gold DAC / Teal AEC / Cyan SMF / Green Cat6A), click-to-trace logical path inspector (`hops`, `µs`, transceiver & cable SKU), and single-switch/rail failure-domain simulation.

---

## 4. Pending Queue — Drop 3: Phase B4 Step 2B-2 (DC Hall & MDC 3D Physical Walkthrough — AC, DLC & Campus)

- [ ] **Independent Three.js Physical Facility Studio (`WBS-3.1` Full-Screen Deep Dive — `What · Why · How`):**
  - Driven 1:1 from the exact 2D Land Master Plan + `(x, y, rotation, zone)` rack layout, structural pillars, and clearances.
  - **Outdoor Campus Mode:** Plinths, seismic/flood elevation, `6 m` fire/truck roads, `12.5 m` turning arcs, crane pads, MEP Utility Yard (dry/adiabatic coolers, chillers, water tanks, HT transformers, DG yard), Admin/Unloading/Unpacking/Staging block, and outdoor IP67 fiber bridges.
  - **Interior Cutaway & Eye-Level Walk (Both DLC and AC Halls/Containers):** Cold/hot aisles, CDUs, CRAHs, rear liquid manifolds, overhead vs. under-floor 3D cable trays, and clickable `42U`/`48U` inside-rack elevation explode (showing GPU sleds and any in-rack DLC switches).
  - **Movable 6-ft (`1.83 m` tall, `0.50 m` shoulder) Human Engineer Avatar:**
    - Third-Person Follow camera (to judge height/width proportion against `2.5 m` racks, doors, and overhead trays) + First-Person Eye-Level (`1.70 m`) toggle.
    - Cross-device movement: WASD/Arrows (MacBook), on-screen touch joystick/D-pad (iPad & Pixel Fold), and click-to-walk waypoints.
    - Live Left/Right/Front/Overhead clearance HUD (`< 1.0 m` Amber, `< 0.75 m` Red squeeze/collision, `< 2.1 m` overhead warning) + optional **`0.9 × 1.2 m` Rack-Dolly / Server-Lift Cart** attachment to validate turns around pillars and freight doors.
  - **Summon Any Specialist Onto the 3D Floor Bar:** Call Siddharth (`WBS-3.1`), Arjun (`WBS-2.1`), Vikram (`WBS-2.3`), Meera (`WBS-2.2`), Devika (`WBS-3.2`), or opt-in Rajesh (`WBS-1.3`) directly onto the 3D floor to activate their X-Ray layer and explain how their domain uses the physical layout.

---

## 5. Pending Queue — Drop 4: Phase B5 (Wave D Commercials & CoS Export Factory)

- [ ] **Live `WBS-4.1` Commercial, Cash-Flow & Risk Engine:**
  - Consolidates every Compute, Storage, Network (`1m..50m` cables + split Switch/Host transceivers + spares), MDC/BnM Civil/MEP, Outdoor Yard, and Site Power OpEx line item into CapEx, OpEx, MCR cash-flow trough, BGs, and EMV risk buffers.
  - Strictly enforces External Client-Safe masking (hiding internal margins/budgets) and currency rules (INR Lakhs/Crores for Indian clients vs. EUR Millions for internal leadership).
- [ ] **`CoS` Export Factory (Locked Build Order):**
  1. **Executive Pitch Deck (`.pptx`):** 16:9 widescreen executive summary slides adhering strictly to corporate template geometry (white canvas, `Tosh A Black` 24pt headers, `Roboto` <=12pt body, native tables, 3.1-inch bottom footer clearance, zero raw 500-row cable dumps).
  2. **Technical Design Proposal (`.docx`):** Complete SI architecture dossier (Mandate, Site Climate/ASHRAE, Campus Land & Hall Layout, Inside-Rack & 4-Plane Network, L1/L2/L3 Switch & `1m..50m` Cable Tables, Trade-Offs, Playbook Compliance Register, FAT/SAT Gates).
  3. **Auditable Live-Formula Workbook (`.xlsx`):** Multi-tab editable Excel model with transparent formulas across `01_Inputs_&_Playbooks`, `02_Power_&_Rack_Ledger`, `03_Compute_&_Storage_BOM`, `04_Network_L1_L2_L3_&_Cabling`, `05_MDC_BnM_Land_Thermal_&_MEP`, and `06_Commercials_&_Cashflow`.

---

## 5B. Pending Queue — Post-First-Full-Version: Feedback Register, Manual Version Forking & Side-by-Side Comparison

- [ ] **Structured Feedback & Corrigendum Capture (`Feedback` Drawer + Voice Tool):**
  - Log **Customer Feedback**, **Internal Review**, or **RFP Corrigendum** items tagged by subsystem (`Sizing`, `Compute`, `Network`, `Facility/MDC`, `Commercials`) into a hold queue without mutating the active design until applied.
- [ ] **Manual Version Preservation & Forking (`+ Fork New Version`):**
  - Keep free live editing during normal iteration; provide an explicit **Manual** **`+ Fork New Version`** action (and voice confirmation) to snapshot the current design read-only (e.g. `v1.0`) and iterate feedback cleanly on a forked version (`v1.1` / `Option B`).
- [ ] **Side-by-Side Engineering Delta Comparison Studio:**
  - Compare any two saved versions or forked options side-by-side with exact delta badges across Power & PUE (Expected vs. Engineered), Compute/Racks, L1/L2/L3 Switches, `1m..50m` Copper/Fiber & Split Optics, Hall/Land Fit, and Wave D Commercials (`₹ Cr` / `€ M`), with **`★ Promote to Active Baseline`** and Option A vs. Option B slide/sheet export.

---

## 6. Pending Queue — Drop 5: Post-Phase B5 (Yantra Voice SDK & Voice-Ops Playbook Extraction)

- [ ] **Portable `Voice-Ops-Playbook`:** Codify reusable voice engineering standards (`en-IN` & regional prosody rules, 4-part Voice Fingerprints, dual-socket `sessionResumption: {}` baton protocol, hard ban on silent browser-TTS fallback, and Sarvam Bulbul v3 per-speaker mappings).
- [ ] **Headless Yantra Voice SDK (`Project-Yantra` Extraction):** Decouple `LiveVoiceAdapter`, `VoiceAgentRuntime`, dual-socket baton pre-warmer, barge-in echo guard, and generic Persona Registry cleanly from Anchor with zero HPC/AI Factory domain coupling so other apps across the portfolio can import and reuse them directly.

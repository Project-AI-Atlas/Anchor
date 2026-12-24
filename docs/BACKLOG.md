# Anchor — Master Architecture Backlog & Execution Roadmap (Rev 19.0)

Last Updated: 2026-12-24 (Rev 19.0 — Completed Step 2A-v3 Full-Screen 2D Zoom/Grid/Multi-Wall PACs, Step 2B-1 v2 Full-Screen 3D Network Logical Twin & Pinch-Crash Fix, Step 2B-2 Independent 3D Physical DC Hall/MDC Walkthrough with Free Architectural Camera & 6-ft Scale Engineer; Added Step 2B-3 Queue: 3-Mode Interactive Cluster Building Blocks [Flexible Rail Clos / OEM Pod SU / HPC Dragonfly+ Cells], 4K CAD Engineering Diagram Exporter, Per-Deal Client Logo, Editable Names for ALL Agents [incl. Principal & CoS], International Native-Accent Voice Mirroring; Expanded Phase B5 with Always-Available CoS Living Solution Document [.docx + Print-PDF])

---

## 1. Completed Milestones (Phase A → Phase B4 Step 1)

- [x] **Shell, Branding & Persistence:** Official ANCHOR Brand Master v2 SVG/PWA, Shweta White header, Split-Seam Speaker toggle (`Cmd/Ctrl + \`), Safe Top-Bar/Back navigation, Graceful Exit modal, Deal Manager isolation, Master Catalog Studio, Corporate Brand Logo Vault, and Kosh Key Vault.
- [x] **Phase B1–B3 (Gated Ledger, Compute/Storage & 4-Plane Network Base):** Zero-assumption 6-block Calculation Ledger, `42U`/`18U` rack elevations, 5-tier storage (`G1–G5`), 4-plane Leaf-Spine base engine, SVG cable topology, and dormant opt-in gating for Bespoke Research (`WBS-1.1`) & Sovereignty (`WBS-1.3`).
- [x] **Phase B4A (Governance, PUE Fidelity, Site ASHRAE, Playbooks & Summary-First UX):**
  - **Strict PUE Ratio Fidelity (`GOV-01`):** Fixed `1.2` vs `20%` (`1.25`) conflation strictly across voice tools, regex parser, and Kosh JSON prompt.
  - **Site Geography, ASHRAE Climate & Live Bottom-Up Evolving PUE (`WBS-3.1`):** Curated site DB + full user survey overrides, 12-month ASHRAE dry-bulb/wet-bulb/W40 free-cooling SVG chart, cooling plant & `N+1`/`4-to-3`/`2N` electrical loss math, clickable `📍 Site · ASHRAE · Eng. PUE` chip, and **Keep Expected vs. Adopt Site-Engineered PUE** decision gate.
  - **Engineering Playbooks Studio:** Preloaded editable OEM rules (`GOV-01..02`, `NET-01..04`, `MDC-01..02`) with `OEM PLAYBOOK` vs `USER MODIFIED` tags and local persistence.
  - **Summary-First Left Panel & Provenance-Checked Deletion:** Clean `📋 Summary` decision log + search + on-demand `📜 Verbatim`, `🧹 Prune`, `REQ-*` chaff filter, and per-turn `🗑` Design Impact Confirmation.
  - **Context-Sensitive Sticky Deep-Dive & System RAG Governance:** Pinned 5-tab deep-dive bar + persistent **🟢 GREEN / 🟡 AMBER / 🔴 RED** System RAG pill with **Manual Queue** vs **Auto-Cascade** toggle.
- [x] **Phase B4 Step 1 (Named Specialist Team Roster, 4-Part Voice Fingerprints & Dual-Socket Baton Handoff):**
  - **11-Specialist Named Roster & 4-Part Voice Fingerprints (`specialistVoicePersonas.ts`, `TeamRosterModal.tsx`):** Region-authentic first names, distinct Gemini Live voices, distinct Sarvam Bulbul v3 speakers, 4-part Voice Fingerprints, and per-deal Sarvam Bulbul v3 Hybrid toggle.
  - **Dual-Socket Parallel Pre-Connect Baton Pass & Hard Ban on Silent Browser-TTS Degradation.**

---

## 2. Completed — Drop 1: Phase B4 Step 2A (v1 → v3: Physics Core, Full-Screen 2D Layout, Right-Sized MDC Containers & Bandwidth-Driven Network Engine)

- [x] **Baton Exchange Audio Stutter Fix (`liveVoiceAdapter.ts`):** Clean playback cursor reset + ~280 ms echo-guard window.
- [x] **Playbooks Library Expansion (`playbooksEngine.ts`, `PlaybooksModal.tsx`):** `LAY-01..06` (incl. Road Trailer Compatibility Classes 1–4), `NET-05..07`, and `MDC-03` (Integrated In-Rack CDUs).
- [x] **Shared `PhysicalFacilityModel` (4 Modes + Site Gates + Right-Sized MDC Containers):**
  - BnM Single Mixed Hall, BnM Separate DLC + AC Halls, MDC Isolated Standalone Containers (`<= 12.2 m` / trailer-class-capped right-sized shells + outdoor IP67 bridges), and MDC Mated Multi-Module Hall (side-by-side bays + Insulated Thermal Partition).
  - Integrated In-Rack CDUs default (`0` floor CDUs), multi-wall zero-overlap perimeter `PAC-1..N` (`180 kW` CRAH `N+1`), opt-in `EXP-01..N` expansion shells, slab load, clear height, and freight lift gates.
- [x] **Full-Screen 2D Hall Blueprint, Drag-Drop Rack Studio & MDC Campus Land Optimizer (`FacilityLayoutStudio.tsx`):**
  - Full-viewport (`inset: 0`) workspace with pinned sticky toolbar, `0.6 m` (`600 mm`) DC tile grid snap, proportional cabinet sizes, crisp vertical rack labels, smooth Zoom In/Out (`25%–300%`) + `⊡ Fit to Screen` + two-finger pinch-to-zoom, touch-safe `🖐 Pan / Scroll` vs. `✥ Move Racks` toggle, 20-step `↶ Undo / ↷ Redo`, Blueprint underlay + 2-point scale calibration, and MDC Campus Land Master-Planner.
- [x] **Bandwidth-Driven `WBS-2.3` Network & Cabling Engine (`networkFabricEngine.ts`, `NetworkFabricStudio.tsx`):**
  - 4-plane switch & cable engine (EW, Storage RDMA, NS Ethernet-only MMR per `NET-03`, Air-Gapped OOB BMC), breakout port derivation (`1:1`, `2×400G`, `4×200G`), automatic L3 Super-Spine escalation (`NET-07`), `[1..50]` m Copper vs. SMF Optical SKU matrix, split Switch-Side Finned / Host-Side Flat-Top transceivers, and Vikram live telemetry + voice tools.

---

## 3. Completed — Drop 2 & Drop 3: Phase B4 Step 2B-1 & Step 2B-2 (Independent Dual 3D Studios & Shell UX Polish)

- [x] **Independent Network 3D Logical Digital Twin (`WBS-2.3` · `NetworkLogical3DTwinStudio.tsx`, `anchor3dEngine.ts`, `networkLogicalTwinModel.ts`):**
  - Zero-dependency Retina `<canvas>` 3D engine (`anchor3dEngine.ts`) — strictly isolated inside Wave B2 (Network) & Vikram's Deep Dive (zero conflation with physical MDC/halls).
  - Full-screen 3D viewport opening cleanly on Plane 1 (`EW Scale-Out`) with instant 4-plane tabs, auto-fit camera (`⊡ Fit Iso`), left-edge Tier 0–3 elevation ruler, screen-space label collision suppression, Medium X-Ray (`DAC / AEC / SMF / Cat6A`), Click-to-Trace Hop & Latency Inspector, Single-Switch Failure-Domain Simulator, collapsible right Inspector drawer, and pinch-to-zoom crash fix.
- [x] **Independent Physical DC Hall & MDC 3D Walkthrough (`WBS-3.1` · `PhysicalFacility3DWalkthroughStudio.tsx`, `physicalFacility3dModel.ts`):**
  - Strictly isolated inside Wave C (MDC & Ops), 2D Hall/Land Studio & Siddharth's Deep Dive; synced 1:1 with all 4 enclosure modes, labeled outer container/hall shells with corner posts vs. inner solid racks, outdoor MEP Utility Yard & Admin/Staging block, segregated 3D cable trays, and clickable `42U` Inside-Rack Explode drawer.
  - **Free Architectural 3D Camera (Decoupled from Human):** `🔄 Orbit` | `🖐 Pan / Scroll` | `🚶 Walk Human` tools, smooth full-range zoom (`3.5 m` aisle close-up to `96 m` campus overview), two-finger pan/pinch, and 1-click zone focus (`DLC Hall`, `AC Hall`, `🌍 Campus`, `🎯 Human`).
  - **Independent Anatomically Proportioned 6-ft (`1.83 m`) Scale Engineer Figure:** Safety boots, articulated walking trousers, high-vis reflective vest, tablet, hard-hat (adapting Front/Back/Side), live L/R/Front/Headroom clearance HUD, optional `0.9 × 1.2 m` Rack-Dolly cart, optional `👁 1st-Person Eye (1.7 m)`, and docked bottom `SUMMON TO FLOOR` specialist bar.
- [x] **Main Workspace Shell UX Cleanup (`PursuitCoordinationWorkspace.tsx`, `RunningCommentaryDock.tsx`):**
  - Responsive button wrapping across Speaker Dock & Stage Action Bar, single-row pinned Stage Tabs with scrollable governance/action headers reclaiming ~85% vertical viewport, and `inset: 0` safe-area framing across iPad, Pixel Fold & MacBook.

---

## 4. Pending Queue — Drop 3B: Phase B4 Step 2B-3 (Interactive Cluster Building Blocks, 4K CAD Diagram Export, Full Roster Names, Client Logo & Multilingual Accent)

- [ ] **Interactive 3-Mode Cluster Building Blocks (`Arjun WBS-2.1 ↔ Vikram WBS-2.3 ↔ Meera WBS-2.2 ↔ Siddharth WBS-3.1` + Customer):**
  1. **Flexible Rail-Optimized Clos / Fat-Tree:** Exact MW/budget fit aligned to GPU rails, with automatic **2-Tier Clos Cliff Alerts** (e.g., recommending trimming racks or using `2×400G` breakout to avoid triggering an expensive L3 Super-Spine tier).
  2. **OEM Reference Pod / NVIDIA SuperPOD Scalable Units (`SU`):** Radix-aligned vendor SUs (`256 / 512 / 576 / 1,024` GPUs or custom editable Pod size) eliminating stranded switch ports.
  3. **HPC Dragonfly+ Cells (`DF+`):** Bipartite local Leaf + local Spine per Cell with **zero L3 Super-Spine**, interconnected via all-to-all global optical inter-cell trunks (cutting switch CapEx ~25–35% at HPC scale).
  - **Full Cross-Domain Cascade:** Updating topology mode interactively recalculates rack counts, L1/L2/L3 (or Local/Global) switch & cable BOMs, per-Pod/Cell Storage RDMA striping (`Meera`), contiguous Pod/Cell-to-Row or Container mapping (`Siddharth`), and morphs the **3D Network Logical Twin** between framed **Clos Pod / SU Enclosures** (printing exact `GPUs · Racks · L1 · L2` per Pod) and a **3D All-to-All Dragonfly+ Cell Ring**.
- [ ] **High-Resolution 4K Engineering Diagram Exporter (`4K PNG 3840×2160` + `Vector SVG`):**
  - Instant **`⬇ Export Drawing`** button on all 4 visual studios (`2D Hall/Land`, `2D Fully Wired Network`, `3D Network Twin`, `3D Hall/MDC Walkthrough`).
  - Dedicated offscreen CAD Sheet Composer rendering pure-white (`#FFFFFF`) high-detail engineering sheets with double-line zone border (`A–D` / `1–6`), expanded physical/network annotations & dimensions, bottom-left **Legend Box**, and bottom-right **Engineering Title Block** (Our Logo, Client Logo, Deal/Site, Drawing #, Key Metrics, Scale, Version, Date, `PROVISIONAL / LOCKED` stamp) — directly reusable inside Phase B5 `.docx` & `.pptx` exports.
- [ ] **Per-Deal Client Logo Capture & Full Editable Names for ALL Agents:**
  - Add per-deal **Client Logo** uploader (PNG/JPG/SVG saved per deal in IndexedDB) alongside existing corporate logo (`BrandLogoVault`) for cover pages, running headers, and diagram title blocks.
  - Extend **`👥 Team Roster`** so **every agent** — including **Principal Advisor** (default Maitreyi) and **Chief of Staff (`CoS`)** in addition to all 11 specialists — has an editable name propagating across UI, voice prompts, and chapter/pending-item ownership.
- [ ] **International Multilingual Room Accent Mirroring (Gemini Live Native):**
  - Refine `geoDictionInstruction` when `multilingualRoomAutoDetect` is active so international colleagues (e.g., French speakers) receive replies in their spoken language with a **natural native accent** while switching cleanly back to Indian English / Hinglish, keeping transcripts, tool calls, specs, and specialist handoffs in canonical English. *(Deferred: Sarvam non-Indic auto-fallback & local text-only Hinglish number parser.)*

---

## 5. Pending Queue — Drop 4: Phase B5 (CoS Living Solution Document, Wave D Commercials & Export Factory)

- [ ] **Always-Available `CoS` Living Solution Document (Snapshot On-Demand at Any Stage):**
  - Triggerable anytime via **`📄 Build Solution Doc`** or voice (*"Ask [CoS Name] to compile the solution document as it stands"*), even when later waves are still in progress.
  - **Full Publication Structure:**
    1. **Page 1 — Co-Branded Cover Page:** Our Logo + Client Logo, Deal/RFP Title, Site & MW Headline, Snapshot Version (`Working Draft` / `Frozen`), Date, Author, Confidentiality Stamp.
    2. **Page 2 — Intentionally Blank** (duplex inside cover).
    3. **Page 3 — Table of Contents (TOC):** Structured chapters with live readiness badges (`LOCKED` / `PARTIAL` / `PENDING`) and page numbers.
    4. **Executive Summary + Structured WBS Chapters (Ch 1–8) + Conclusions:** Detailed prose, deterministic tables, embedded 4K CAD drawings (2D/3D Hall, Wired Network, 3D Clos/DF+, ASHRAE charts), running headers/footers (logos, version, `Page X of Y`), and an auto-generated **Per-Chapter Pending List** (missing inputs, unrun waves, Playbook warnings, and named specialist / customer owners).
  - **Dual Native Outputs + Pre-Flight Controls:** Browser-generated **Editable Microsoft Word (`.docx`)** + **Print-Ready Publication PDF**, with **Instant Deterministic** vs. **LLM-Enriched Narrative** prose mode, **External Client-Safe** vs. **Internal Review** audience masking, and direct `CoS` voice/chat chapter refinement.
- [ ] **Live `WBS-4.1` Commercial, Cash-Flow & Risk Engine:**
  - Consolidates every Compute, Storage, Network (`1m..50m` cables + split Switch/Host transceivers + spares), MDC/BnM Civil/MEP, Outdoor Yard, and Site Power OpEx line item into CapEx, OpEx, MCR cash-flow trough, BGs, and EMV risk buffers, enforcing External Client-Safe masking and currency rules (`INR Lakhs/Crores` vs. `EUR Millions`).
- [ ] **`CoS` Full Export Factory (`.docx` + `.pptx` + `.xlsx`):**
  1. **Living Solution Proposal (`.docx` + Print-PDF)** (above).
  2. **Executive Pitch Deck (`.pptx`):** 16:9 widescreen executive slides adhering strictly to corporate template geometry (white canvas, `Tosh A Black` 24pt headers, `Roboto` <=12pt body, native tables, embedded 4K diagrams, 3.1-inch footer clearance, zero raw 500-row cable dumps).
  3. **Auditable Live-Formula Workbook (`.xlsx`):** Multi-tab editable Excel model with transparent formulas across `01_Inputs_&_Playbooks`, `02_Power_&_Rack_Ledger`, `03_Compute_&_Storage_BOM`, `04_Network_L1_L2_L3_&_Cabling`, `05_MDC_BnM_Land_Thermal_&_MEP`, and `06_Commercials_&_Cashflow`.

---

## 5B. Pending Queue — Post-First-Full-Version: Feedback Register, Manual Version Forking & Side-by-Side Comparison

- [ ] **Structured Feedback & Corrigendum Capture (`Feedback` Drawer + Voice Tool):**
  - Log **Customer Feedback**, **Internal Review**, or **RFP Corrigendum** items tagged by subsystem (`Sizing`, `Compute`, `Network`, `Facility/MDC`, `Commercials`) into a hold queue without mutating the active design until applied.
- [ ] **Manual Version Preservation & Forking (`+ Fork New Version`):**
  - Keep free live editing during normal iteration; provide an explicit manual **`+ Fork New Version`** action (and voice confirmation) to snapshot the current design read-only (`v1.0`) and iterate feedback cleanly on a forked version (`v1.1` / `Option B`).
- [ ] **Side-by-Side Engineering Delta Comparison Studio:**
  - Compare any two saved versions or forked options side-by-side with exact delta badges across Power & PUE, Compute/Racks, Pod/Cell Topology & Switches, `1m..50m` Copper/Fiber & Split Optics, Hall/Land Fit, and Wave D Commercials (`₹ Cr` / `€ M`), with **`★ Promote to Active Baseline`** and Option A vs. Option B export.

---

## 6. Pending Queue — Drop 5: Post-Phase B5 (Yantra Voice SDK & Voice-Ops Playbook Extraction)

- [ ] **Portable `Voice-Ops-Playbook`:** Codify reusable voice engineering standards (`en-IN` & multilingual native-accent prosody rules, 4-part Voice Fingerprints, dual-socket `sessionResumption: {}` baton protocol, hard ban on silent browser-TTS fallback, and Sarvam Bulbul v3 per-speaker mappings).
- [ ] **Headless Yantra Voice SDK (`Project-Yantra` Extraction):** Decouple `LiveVoiceAdapter`, `VoiceAgentRuntime`, dual-socket baton pre-warmer, barge-in echo guard, and generic Persona Registry cleanly from Anchor with zero HPC/AI Factory domain coupling for portfolio-wide reuse.

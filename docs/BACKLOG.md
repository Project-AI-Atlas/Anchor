# Anchor — Master Architecture Backlog & Phase B Execution Roadmap (Rev 16.0)

Last Updated: 2026-12-22 (Rev 16.0 — Phase B4A Shipped: Strict PUE 1.2 Ratio Fix, Live Site Geography & ASHRAE 12-Month Climate Charts + Bottom-Up Evolving PUE Engine, Editable Engineering Playbooks Studio, Context-Sensitive Sticky Deep-Dive, Summary-First Left Panel with Provenance-Checked Deletion, and System-Level RAG Sync Governance)

---

## 1. Phase A -> B4A — Completed Milestones
- [x] **Brand Master v2 & Shell:** Official ANCHOR Brand Master v2 SVG/PWA + Shweta White header + Option 2 dark lockup + Split-Seam Speaker toggle (`Cmd/Ctrl + \`) + Safe Top-Bar/Back navigation + Graceful Exit modal.
- [x] **Phase B1–B3 (Gated Calculation Ledger, Deal Isolation, Core Compute/Storage & 4-Plane Network/Cabling):** Zero-assumption 6-block ledger, 42U/18U rack elevations, 5-tier storage, 4-plane Leaf-Spine fabric, full rack-to-rack SVG cable diagram (EW/Storage/NS/OOB), Copper vs. Fiber BOM, dormant opt-in gating for Bespoke Research & Sovereignty, and Warm Specialist Voice Handoff.
- [x] **Phase B4A (Governance, PUE Fidelity, ASHRAE Site Climate, Playbooks & Summary-First UX):**
  - **Strict PUE Ratio Fidelity (Playbook `GOV-01`):** Fixed `1.2` vs `20%` (`1.25`) conflation strictly across voice tools, regex extractor, and Kosh JSON prompt (`10 MW ÷ 1.20 = 8,333.3 kW` Gross IT $\rightarrow$ `-10%` SLA $= 7,500$ kW $\rightarrow$ `28 Racks · 2,240 GPUs`).
  - **Site Geography, ASHRAE Charts & Bottom-Up Evolving PUE (`siteGeographyAshraeEngine.ts`, `SiteAshraeStudio.tsx`):** Owned by `WBS-3.1` MDC and accessible anytime via the clickable `📍 Site & ASHRAE · Eng. PUE` header chip; includes 12-month ASHRAE dry-bulb/wet-bulb/W40 free-cooling SVG chart, altitude derating, seismic zone flags, cooling plant & `N+1`/`2N`/`4-to-3` electrical loss modeling, and the explicit **Expected vs. Site-Engineered PUE Reconciliation Gate**.
  - **Engineering Playbooks Studio (`playbooksEngine.ts`, `PlaybooksModal.tsx`):** Editable OEM rules (`GOV-01`, `GOV-02`, `NET-01..04`, `MDC-01..02`) persisted locally with `OEM PLAYBOOK` vs `USER MODIFIED` provenance.
  - **Summary-First Left Panel & Provenance-Checked Deletion (`RunningCommentaryDock.tsx`):** Defaults to clean `📋 Summary` decision log with fast search + expandable `📜 Verbatim` window, `🧹 Prune` chatter cleaner, and per-turn `🗑` impact check (`Delete Chat Only` vs `Delete & Update Design`).
  - **Context-Sensitive Sticky Deep-Dive & System RAG Sync Pill (`PursuitCoordinationWorkspace.tsx`):** Pinned sticky 5-tab bar opening directly on **`1. Step-by-Step Math & Formulas`**, strict chat-chaff filter eliminating noise from `REQ-*`, and persistent **🟢 GREEN / 🟡 AMBER / 🔴 RED** System RAG indicator with **Manual Queue** (default) vs **Auto-Cascade** toggle and 1-click **`⚡ Recalculate All Waves`**.

---

## 2. Next Waves (Phase B4B -> B5)
- [ ] **Phase B4B — Coupled 4-Mode Facility Layout (BnM Single/Separate DLC+AC Halls & MDC Isolated vs. Cut-and-Joined Bays) + Exact L1/L2 Per-Network Switches (EW/NS/OOB), Dual-Porting/Breakouts, 3D Manhattan Cabling & Split Switch/Host Transceiver BOM.**
- [ ] **Phase B5 — Wave D Commercials (`WBS-4.1`) + `CoS` Export Factory in Locked Order: 1. Executive Deck (`.pptx`) → 2. Technical Proposal (`.docx`) → 3. Auditable Formula Workbook (`.xlsx`).**

# Anchor — Master Architecture Backlog & Phase B Execution Roadmap (Rev 14.5)

Last Updated: 2026-12-22 (Rev 14.5 — Phase B2.5 Shipped: Complete Per-Deal Isolation, Single-Source Wave A Screen Removal of Legacy Auto-Balancer, Clean Live WebSocket Session Reset on New Deal, True Topological Parameter Waterfall & One-Click Old-Deal Cleanup)

---

## 1. Phase A -> B2.5 — Completed Milestones
- [x] **Brand Master v2 & Shell:** Official ANCHOR Brand Master v2 SVG/PWA + Shweta White header + Option 2 dark lockup + Split-Seam Speaker toggle (`Cmd/Ctrl + \`) + Safe Top-Bar/Back navigation + Graceful Exit modal.
- [x] **Phase B2.4 & B2.5 (Zero-Assumption Calculation Ledger, Hard Deal Isolation & Full Waterfall):**
  - **Single-Source Wave A Screen:** Removed the duplicate legacy `<StrategyWorkloadStudio />` auto-balancer panel from Wave A so only the verified **Step-by-Step Calculation Ledger** renders for AI Factory / Sovereign DC deals (no conflicting second GPU/MW panel).
  - **100% Deal Isolation (Zero Bleed From Older Deals):**
    - Keyed `ScopedMemoryManager` (`dealMemoryEntries`, `proposeEntries`, `KoshVaultDrawer`, and Kosh extraction) strictly by unique **`activeDealId`** instead of shared `workspace.scenarioId`.
    - Keyed `<PursuitCoordinationWorkspace key={activeDealId} />` and `<RunningCommentaryDock key={activeDealId} />` so React cleanly remounts panels with zero leftover UI state, banners, or story plans.
    - Cycling `restoreDealSessionHistory(..., true)` now transparently resets any open Live WebSocket onto a clean server session with zero carryover from the prior deal.
    - Auto-prunes untouched empty `"Untitled Pursuit"` ghost deals on new-deal creation, deduplicates voice vs. commentary bubbles, and adds a 1-click **`🧹 Clear Old Deal(s)`** control in the Deal Manager.
  - **True Topological Parameter Waterfall:** Refining any parameter automatically cascades fresh numbers across every already-published Wave A → B1 → B2 → C → D track and clears stale proposals; clearing a required field wipes all previously calculated downstream outputs so zero numbers from old inputs survive.

---

## 2. Next Waves (Phase B3 -> B5)
- [ ] **Phase B3 — Role 6b (Network Fabric, Edge I/O & Backhaul)**
- [ ] **Phase B4 — Role 7 (MDC, Shelter, ASHRAE, Hydronics, Electrical, Civil & Three.js 3D Studio)**
- [ ] **Phase B5 — Roles 12, 3, 8, 9, 2 & 10 + `CoS` `.docx`/`.pptx`/`.xlsx` Export Factory.**

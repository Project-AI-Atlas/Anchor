# Anchor — Master Architecture Backlog & Phase B Execution Roadmap (Rev 14.4)

Last Updated: 2026-12-22 (Rev 14.4 — Phase B2.4 Shipped: Gated Zero-Assumption Step-by-Step Calculation Ledger for AI Factory Building Blocks, 1:1 Wave B1 Hardware Alignment, Durable Intra- & Inter-Session Deal Memory Spine & Removal of Unstable Mid-Stream Frames)

---

## 1. Phase A -> B2.4 — Completed Milestones
- [x] **Brand Master v2 & Shell:** Official ANCHOR Brand Master v2 SVG/PWA + Shweta White header + Option 2 dark lockup + Split-Seam Speaker toggle (`Cmd/Ctrl + \`) + Safe Top-Bar/Back navigation + Graceful Exit modal.
- [x] **Phase B2.4 (Zero-Assumption Step-by-Step Calculation Ledger & Durable Memory Spine):**
  - **Listen-First 6-Block Gated Intake (`calculationLedger.ts`, `CalculationLedgerStudio.tsx`):** Explicitly collects **1. Client & Location**, **2. Total Facility MW**, **3. PUE** (Ratio, `%`, or `MW` removal), **4. SLA Allowance %**, **5. Flexible Workload Buckets** (Use Cases, MaaS, GPUaaS, Agentic — zero silent rescaling!), and **6. Accelerator & Rack Form Factor** (`VR NVL4`, `NVL72`, `AMD MI455X/Helios`, `HGX`, `PCIe GDDR7`, or custom `GPUs/rack` + `kW/rack`) before running math.
  - **Auditable Step 1 → Step 6 Derivation & 1:1 Wave B1 Alignment:** Executes exact deterministic formulas strictly from user-locked inputs (zero hidden carve-outs; explicit opt-in only for AI assumptions) and propagates the exact rack count, GPU count, kW, and site location directly into Wave B1 Compute & Wave C MDC.
  - **Intrasession & Intersession Memory Continuity (`liveVoiceAdapter.ts`, `voiceTelemetryDigest.ts`, `App.tsx`):**
    - Removed unstable mid-stream `sendSilentStateSyncFrame` (`turnComplete: false`) frames that caused Gemini Live stalls.
    - Wired `buildCanonicalDealMemoryPacket()` directly into `liveVoice.setHandlers({ persistentMemory })` on every connect/rollover/reload, persisted per-deal `savedVoiceTranscript` + `cumulativeMemorySummary` in IndexedDB, added `restoreDealSessionHistory()` on deal switches, and enforced monotonic fact merging so earlier locked numbers are never lost.

---

## 2. Next Waves (Phase B3 -> B5)
- [ ] **Phase B3 — Role 6b (Network Fabric, Edge I/O & Backhaul)**
- [ ] **Phase B4 — Role 7 (MDC, Shelter, ASHRAE, Hydronics, Electrical, Civil & Three.js 3D Studio)**
- [ ] **Phase B5 — Roles 12, 3, 8, 9, 2 & 10 + `CoS` `.docx`/`.pptx`/`.xlsx` Export Factory.**

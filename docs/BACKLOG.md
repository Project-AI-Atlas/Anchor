# Anchor — Master Architecture Backlog & Phase A -> B Execution Roadmap (Rev 12.1)

Last Updated: 2026-12-20 (Rev 12.1 — Phase A.1 Shipped: Viewport-Locked Workspace, Pinned 7-Stage Lifecycle Stepper, 1-Click Read/Review Mode, Compact 100%-Fit Top Bar, Reusable Kosh Voice Agents API SDK, Two-Stage Speakerphone Barge-In Guard, VAQI Telemetry & Deepgram Coexistence)

---

## 1. Phase A & A.1 — Shell, Pursuit Coordination Spine & Reusable Voice Agents API (COMPLETED)
- [x] **Compact 100%-Fit Top Shell & Viewport-Clamped Popovers (`TopShellBar` + `ViewportPopover`):**
  - All primary controls (`Brand`, `Pursuit`, `Stage/Version`, `External | Internal | Exec`, `◀ Review Mode`, `Save`, `Wallet`, `Vault`, `Account / Sign Out`) fit cleanly inside `100%` screen width without horizontal overflow or dropdown clipping.
- [x] **1-Click Read / Review Mode & Viewport-Locked Independent Scroll:**
  - Dedicated `◀ Review Mode` (`Hide Speaker`) and `▶ Show Speaker` toggles on both the top bar, voice dock, and workspace toolbar expand the right workspace to full screen width.
  - Fixed `100dvh` desktop frame with independent scroll panes + auto-collapsed `REQ-*` summary strip once requirements freeze, keeping the Wave A–D 11-agent DAG visible above the fold.
- [x] **Pinned 7-Stage Lifecycle Progress Bar & Next-Step CTA:**
  - Visualizes `1. Intake & Clarify -> 2. Reqs Frozen -> 3. Wave A -> 4. Wave B -> 5. Wave C/D -> 6. Principal Sync -> 7. Proposal Final` with `✓ / ● / ○` completion badges and a single highlighted next-action CTA.
- [x] **Reusable Kosh `VoiceAgentRuntime` SDK & Deepgram Coexistence (`src/platform/voice/`):**
  - App-agnostic `VoiceAgentRuntime` contract (`updateSettings`, deterministic turn/tool lifecycle event bus, `AbortController` turn epochs, `>1.1s` meta-progress cues, Action-Receipt hallucination check, and live `VAQI` latency/interruption scoring).
  - **Two-Stage Speakerphone Barge-In Guard (`AcousticBargeInGuard`):** Prevents speaker bleed, coughs, and room echo from cutting off agent sentences midway (`🛡 Speaker Guard` 260ms sustained-speech debounce, `✋ Tap-to-Interrupt`, and `🎧 Headset Fast` modes).
  - **3 Coexisting Kosh Voice Drivers + Deepgram Vault Support:** Switch seamlessly in Kosh between **Our Native Duplex API**, **Our Composable Cascade API** (`Flux/Saaras CSR -> Slot-3 LLM -> Aura-2/Bulbul TTS`), and **Deepgram's Managed Voice Agent API** (`/v1/agent/converse`).

---

## 2. Phase B — Agent-by-Agent Deep Engineering Modeling (NEXT)
Replace each specialist's Phase A Lorem Ipsum slot one track at a time after reviewing & locking its exact `Input -> Deterministic Math & LLM Process -> Macro & 5-Tab Deep-Dive Output`:
- [ ] **Phase B1 — Role 1 + Role 4 (Strategy & Workload Physics Engine):** Dual-path SDC Use-Case/Agentic vs. AIF Envelope/`aaS` + Classical ML sub-ms jitter + 2x2 Model Matrix (`Q1..Q4`) + Agentic KV-dwell multiplier -> Multi-Pool Compute Mandate.
- [ ] **Phase B2 — Role 6a + Role 5 (Core Compute, Runtime Ladder & 5-Tier Storage):** Multi-pool sizer (265 kW W40 blades, NVL72/Helios, PCIe GDDR7, SIMD/FPGA edge, 8/16-socket SMP), die/HBM/NVLink internals, rack U-elevations, 6-rung optimization ladder, G2/G3.5 KV offload & RDMA port count.
- [ ] **Phase B3 — Role 6b (Network Fabric, Edge I/O & Backhaul):** 4-plane datacenter fabric + edge deterministic PTP/sensor I/O + 5G/SATCOM backhaul, bisectional BW, hop/AllReduce latency (`us`), `PFC`/`ECN`/`DCQCN`/`SHARP` congestion design, and XDR copper-vs-fiber BOM.
- [ ] **Phase B4 — Role 7 (MDC, Shelter, ASHRAE, Hydronics, Electrical, Civil & Three.js 3D Studio):** Full `MDC_Configurator`-grade ASHRAE psychrometrics, warm-water hydronic `LPM`/`dP` loop, HT-to-busway electrical SLD, 13.5m/40ft/MIL-STD-810H mobile shelters vs. BnM hall civil/lift checks, bright Three.js WebGL 3D cutaway, and complete MEP/safety BOM.
- [ ] **Phase B5 — Roles 3, 8, 9, 2 & 10 (Sovereignty/DVA, Cloud/MMR/GitOps, `FAT/SAT`, Rollout & Deep Deal-Ops Commercials/MCR/BGs/IFRS 15/EMV Risk) + `CoS` `.docx`/`.pptx`/`.xlsx` Export Factory.**

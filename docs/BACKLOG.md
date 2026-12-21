# Anchor — Master Architecture Backlog & Phase B Execution Roadmap (Rev 13)

Last Updated: 2026-12-21 (Rev 13 — Phase B1 Shipped: Live Role 1 Strategy & Role 4 Model Selector Physics Engine, Multi-Pool Compute Mandate, Adaptive Leaky-Integrator Barge-In Tuning, From-To Voice Catch-Up Flow & De-Boxed Visual Workspace)

---

## 1. Phase A -> A.2 — Shell, Brand Master v2 & Native Kosh Voice Agents API (COMPLETED)
- [x] Official ANCHOR Brand Identity Master v2 SVG/PWA integration + Option 2 Dark Lockup.
- [x] Isolated non-wrapping top shell, viewport-clamped menus, split-seam Speaker toggle (`Cmd/Ctrl + \`), and 11-agent Wave A–D pursuit DAG with pre-proposal versioning & blast-radius previews.

## 2. Phase B1 — Strategy, Model Selector Physics, Barge-In Tuning & Voice Catch-Up (COMPLETED)
- [x] **Adaptive Leaky-Integrator Barge-In Tuning (`bargeInGuard.ts`, `voiceAgentApiTypes.ts`, `liveVoiceAdapter.ts`):**
  - Bridges consonant pauses (~`0.5x` leaky decay per quiet frame instead of hard zero reset) with rolling ambient noise-floor SNR tracking (`2.4x`, `200 ms` sustain, `190 ms` post-playback tail in **Balanced** mode) + 1-tap `Easy | Balanced | Locked` pill on the Voice Card.
- [x] **Point-to-Point Voice Catch-Up & Storyline Flow (`pursuitNarrator.ts`):**
  - Supports `▶ Catch-Up` (Start -> Current Stage) and `From → To ▾` summarization across any stage span or checkpoint delta, synchronizing workspace stage highlighting with each spoken beat.
- [x] **Phase B1 Role 1 + Role 4 Deterministic Physics Engine (`strategyWorkloadEngine.ts`, `StrategyWorkloadStudio.tsx`):**
  - Supports **Demand-Up (Sovereign DC)**, **Envelope-Down (Commercial AI Factory `aaS` split)**, and **Fleet Pods (Real-Time Classical ML)** with zero rigid LLM form lock-in.
  - Interactive **Model Selector** (4 execution profiles) + Agentic step/dwell KV-cache amplification + live **Multi-Pool Hardware Mandate** bars feeding directly into Wave B1 Compute & Storage memory handoffs, with honest throughput labeling (`WORKLOAD_DERIVED`, `REFERENCE_BENCHMARK`, `REALTIME_DETERMINISTIC`).
  - De-boxed Stage 1 & Wave A screens: visual Model Selector centerpiece + collapsible tabular Requirements Register.

---

## 3. Next Waves (Phase B2 -> B5)
- [ ] **Phase B2 — Role 6a + Role 5 (Core Compute, Runtime Ladder & 5-Tier Storage)**
- [ ] **Phase B3 — Role 6b (Network Fabric, Edge I/O & Backhaul)**
- [ ] **Phase B4 — Role 7 (MDC, Shelter, ASHRAE, Hydronics, Electrical, Civil & Three.js 3D Studio)**
- [ ] **Phase B5 — Roles 3, 8, 9, 2 & 10 + `CoS` `.docx`/`.pptx`/`.xlsx` Export Factory.**

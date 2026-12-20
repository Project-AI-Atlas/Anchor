# Anchor — Master Architecture Backlog & Phase A -> B Execution Roadmap (Rev 12.2)

Last Updated: 2026-12-20 (Rev 12.2 — Phase A.2 Shipped: Official ANCHOR Brand Identity Master v2 SVG/PWA Integration + Option 2 Dark Lockup, Zero-PCM Silence Echo Guard, Unified Kosh API Card Voice-Over, Split-Seam Speaker Toggle & Calm Single-Stage Wave Navigator)

---

## 1. Phase A & A.2 — Brand Master v2, Native Kosh Voice Agents API & Calm Single-Stage Studio (COMPLETED)
- [x] **Official ANCHOR Brand Identity Master v2 (`BrandMark.tsx`, `public/brand/*`, `favicon.svg`, PWA Icons):**
  - Renders `01_ANCHOR_master_horizontal.svg` as-is (Agni Vermilion `#D8522B` arms, Rudraksha Brown `#5C4033` central drop/resonance, Masi Black `#1C1E21` wordmark) on light Shweta White (`#FAF8F3`) and Corporate White (`#FFFFFF`) headers.
  - Renders Option 2 (`#D8522B` arms + `#FAF8F3` central drop/resonance & wordmark) on dark Crucible surfaces, plus non-stretched `#FAF8F3` square PWA/favicon assets.
- [x] **Native Kosh Voice Agents API (Zero Hardcoded Vendor Plumbing):**
  - Pure Kosh SDK contract (`kosh_native_duplex` on Slot 1 and `kosh_modular_cascade` on Slots 3 + 6); future external speech/LLM providers map via `yantra-kosh/catalog.json` and Kosh process slots.
- [x] **Zero-PCM Silence Echo Guard & Unified API Card Narration (`liveVoiceAdapter.ts`, `bargeInGuard.ts`):**
  - Streams continuous all-zero `16 kHz` PCM digital silence during playback + a `550 ms` post-playback echo-tail hold, paired with a `110 ms` initial playback jitter cushion + `180 ms` drain debounce and spurious server-interrupt filtering.
  - Routes every `🔊 API Voice Over` / `🔊 Voice Summary` button through `voiceRuntime.narrateThroughApi` (`24 kHz` Gemini Native Audio `Orus` / active regional API voice or Sarvam Bulbul v2, with click-to-stop toggle), falling back to browser TTS only when Key Vault is locked.
- [x] **Calm Single-Stage Wave Navigator & Split-Seam Speaker Handle (`PursuitCoordinationWorkspace.tsx`, `App.tsx`):**
  - Single persistent `‹ Hide Speaker` / `› Show Speaker` tab right on the vertical divider seam (plus `Cmd/Ctrl + \`).
  - Clickable 7-Stage Pursuit Bar (`1. Brief & Reqs` -> `2. Wave A` -> `3. Wave B1` -> `4. Wave B2` -> `5. Wave C` -> `6. Wave D` -> `7. Sync & Dossier`) displaying one stage at a time with `← Previous Stage` / `Run & Advance →` footer navigation.

---

## 2. Phase B — Agent-by-Agent Deep Engineering Modeling (NEXT)
- [ ] **Phase B1 — Role 1 + Role 4 (Strategy & Workload Physics Engine):** Dual-path SDC Use-Case/Agentic vs. AIF Envelope/`aaS` + Classical ML sub-ms jitter + 2x2 Model Matrix (`Q1..Q4`) + Agentic KV-dwell multiplier -> Multi-Pool Compute Mandate.
- [ ] **Phase B2 — Role 6a + Role 5 (Core Compute, Runtime Ladder & 5-Tier Storage)**
- [ ] **Phase B3 — Role 6b (Network Fabric, Edge I/O & Backhaul)**
- [ ] **Phase B4 — Role 7 (MDC, Shelter, ASHRAE, Hydronics, Electrical, Civil & Three.js 3D Studio)**
- [ ] **Phase B5 — Roles 3, 8, 9, 2 & 10 (Sovereignty/DVA, Cloud/MMR/GitOps, `FAT/SAT`, Rollout & Commercials/MCR/IFRS 15/EMV Risk) + `CoS` `.docx`/`.pptx`/`.xlsx` Export Factory.**

# Anchor — Master Architecture Backlog & Phase B Execution Roadmap (Rev 14)

Last Updated: 2026-12-21 (Rev 14 — Phase B2 Shipped: Role 6a Core Compute & Rack U-Elevations, Role 5 6-Rung Runtime Ladder & 5-Tier Storage + RDMA Port Injection, Voice Stability + AudioWorklet + Seamless Session Rollover, and Full Local/Cloud Deal & Branch Manager)

---

## 1. Phase A -> B1 — Shell, Brand Master v2, Native Kosh Voice API & Model Selector (COMPLETED)
- [x] Official ANCHOR Brand Identity Master v2 SVG/PWA + Shweta White header + Option 2 dark lockup.
- [x] Phase B1 Role 1 Strategy & Role 4 Model Selector Physics Engine (Demand-Up SDC, Envelope-Down AI Factory `aaS`, and Mobile Real-Time Classical-ML Fleet Pods) + From-To Voice Catch-Up Flow.

## 2. Phase B2 — Core Compute, Runtime Ladder, Tiered Storage, Voice Stability & Deal Manager (COMPLETED)
- [x] **Voice Stability & Seamless Long-Dialog Rollover (`liveVoiceAdapter.ts`):**
  - Migrated mic capture to off-main-thread **`AudioWorkletNode`** (`~32 ms` frames with automatic `ScriptProcessorNode` fallback), replaced `JSON.parse(JSON.stringify(...))` emits with fast shallow cloning, and increased ongoing WebAudio lookahead cushion to `65 ms` to eliminate stutter.
  - Resolved `sc.interrupted` dead-air deadlocks, added a `500 ms` post-barge-in audio-drop gate + `2.5s` playback watchdog, activated `sessionResumption: {}` on every handshake, added proactive `goAway` between-turns rollover without dropping the mic stream, and enabled 3-step exponential-backoff auto-reconnect.
- [x] **Full Local + Cloud Deal & Branch Manager (`DealManagerDrawer.tsx`, `App.tsx`, `TopShellBar.tsx`):**
  - Multi-deal local IndexedDB registry supporting **Create**, **Open**, **Rename**, and **Delete Local Deal**, parallel **Branch Switch / Delete**, and **Google Drive `.anchor.json` Refresh / Trash** in one slide-over drawer.
- [x] **Role 6a Core Compute & Role 5 Runtime / 5-Tier Storage Engine (`computeStorageEngine.ts`, `ComputeStorageStudio.tsx`):**
  - Translates Phase B1 Multi-Pool Mandates into physical rack counts, fractional fill %, `42U`/`18U` interactive **Rack U-Elevation Blueprints**, cooling class (`W40 DLC`, `W30 Liquid`, `RDHX`, `Air`, `Sealed DX`), point-load `kg`, and `N+k` spares.
  - Interactive **6-Rung Runtime Optimization Ladder** (Batching, FP8/FP4, Prefix/Radix Caching, Speculative Decoding, Disaggregated P/D, G3.5 Warm KV Offload) quantifying real GPU CapEx avoidance and HBM savings.
  - **5-Tier Storage Matrix (`G1`–`G5`)** with `3-DWPD` G3.5 KV endurance, G4 parallel bandwidth (`GB/s`), and **RDMA Storage Port Injection** wired into Wave B2 Network handoffs.

---

## 3. Next Waves (Phase B3 -> B5)
- [ ] **Phase B3 — Role 6b (Network Fabric, Edge I/O & Backhaul):** Consume Wave B1 Compute NICs + Storage RDMA ports -> 4-plane datacenter fabric vs. edge PTP/5G/SATCOM backhaul, bisectional BW, hop/AllReduce latency (`us`), `PFC`/`ECN`/`DCQCN`/`SHARP` congestion design & copper-vs-fiber BOM.
- [ ] **Phase B4 — Role 7 (MDC, Shelter, ASHRAE, Hydronics, Electrical, Civil & Three.js 3D Studio):** Full ASHRAE psychrometrics, warm-water hydronic `LPM`/`dP` loop, HT-to-busway electrical SLD, 13.5m/40ft/MIL-STD-810H shelters vs. BnM hall lift/slab checks, bright Three.js WebGL 3D cutaway, and complete MEP/safety BOM.
- [ ] **Phase B5 — Roles 3, 8, 9, 2 & 10 + `CoS` `.docx`/`.pptx`/`.xlsx` Export Factory.**

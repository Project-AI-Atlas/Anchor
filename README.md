# Anchor — Executive AI Infrastructure Solutioning (Project AI-Atlas)

Zero-Data Progressive Web App hosted on GitHub Pages at:
`https://project-ai-atlas.github.io/Anchor/`

## Milestone 2 — Deterministic Sizing & Commercial Engines
Includes 9 pure, unit-tested TypeScript engines under `src/engines/`:
1. `useCaseEngine.ts` — Workload & SLA → GPU baseline, VRAM floor, storage tier flags
2. `computeEngine.ts` — Compute SKU selection, hardware BOM, initial Facility Envelope
3. `networkEngine.ts` — 2/4/8-rail, Rail-Only & Dragonfly topology sizing + switch/optics heat
4. `storageEngine.ts` — Tier 0 NVMe, G3.5 KV-Cache Offload, G4 Parallel/Object GDS sizing
5. `mdcEngine.ts` — Convergent Facility Envelope, ASHRAE wet-bulb thermal check, RDHX/In-Row/Trim Chiller & IS 1893 Seismic sizing
6. `optimizationEngine.ts` — vLLM / SGLang / TensorRT-LLM / Dynamo throughput, TTFT/TPOT modeling, container stack & GPU downsize delta
7. `platformServicesEngine.ts` — Sovereign vs. Multi-Tenant control plane, optimization engineering, commissioning & AMC
8. `commercialEngine.ts` — Tier 1/2 vs. Tier 3 BOM roll-up, GST, 12-month working-capital cash-flow curve & AI Factory unit-cost floor
9. `critiqueEngine.ts` — Deterministic red-team audit across thermal, fabric, storage, commercial & governance risks

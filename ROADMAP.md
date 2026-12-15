# MemoryLab roadmap

This file is the source of truth for milestone status. Authorized through M9. Completion requires the checks in [AGENTS.md](AGENTS.md) as well as the acceptance criteria below. Each milestone depends on the completed work of its predecessors. The scope follows the initial project brief.

## M0 — Engineering Foundation

- **Status** Complete
- **Objective** Establish a reproducible project with a clear boundary between the browser and the future engine.
- **Scope** Standalone Git repository, strict TypeScript, React, Vite, Vitest, ESLint, Prettier, CI, module boundaries and responsive shell.
- **Dependencies** No prior milestone.
- **Deliverables** Locked dependencies, development and verification commands, GitHub Actions workflow, engineering guides, overview and roadmap navigation.
- **Acceptance** A clean install supports local development. The shell clearly labels planned capabilities, navigation works at narrow and wide sizes, and the core can compile without browser APIs. All local checks and the production build pass.
- **Tests** Render the shell under Node, verify navigation and planned feature labels, and check core isolation.
- **Documentation** README, AGENTS, roadmap, architecture, simulation model, testing guide, decision records and progress log.
- **Excluded** Memory simulation, sample results, dashboards, publishing and deployment.

## M1 — Core Memory Simulation Engine

- **Status** Complete
- **Objective** Execute deterministic memory operations headlessly.
- **Scope** Exact addresses, configurable address space and latency, validation, read and write operations, main memory and logical time.
- **Dependencies** M0.
- **Deliverables** Memory component contract, engine initialization, execution and reset, typed events, snapshots, basic metrics and diagnostics.
- **Acceptance** Identical configurations and inputs yield identical traces, state and metrics. Reset restores initial state. Invalid operations cannot partially mutate state. Latency is independent of host timing.
- **Tests** Hand-check read after write, repeated access, first and last addresses, wide addresses, alignment and range errors, invalid configurations, elapsed time, reset and snapshot isolation.
- **Documentation** Specify operation width, alignment, initial values, time units, metric formulas, error behavior and a runnable Node example.
- **Excluded** Caches, workloads and simulation controls.

## M2 — Cache Architecture

- **Status** Complete
- **Objective** Explain how a single cache classifies and serves requests.
- **Scope** Tag, set index and offset decoding, lines, sets, valid and dirty state, direct mapping, set and full associativity, replacement, allocation and write policies.
- **Dependencies** M1 component contract and backing memory.
- **Deliverables** Configurable cache, independent policy implementations, lookup, fill, eviction and write-back events.
- **Acceptance** Invalid lines never hit. Occupancy stays within capacity. Hits plus misses equal classified accesses. Dirty data survives eviction. Policy state resets reproducibly.
- **Tests** Same-line offsets, set collisions, capacity exhaustion, invalid geometry, victim order, dirty eviction, write-through versus write-back and allocation versus bypass.
- **Documentation** Define legal geometries, decomposition formulas, policy transitions and timing with worked traces.
- **Excluded** Multiple cache levels, coherence and UI.

## M3 — Multi-Level Memory Hierarchy

- **Status** Complete
- **Objective** Trace a request across a configurable chain of memory components.
- **Scope** Connectivity, hierarchy validation, fills, write propagation, per-level metrics and end-to-end latency.
- **Dependencies** M2 cache and policy contracts.
- **Deliverables** Hierarchy builder, replaceable L1/L2/L3 presets and correlated operation traces.
- **Acceptance** Supported depth is configuration driven. Invalid links fail before execution. Trace timing accounts for each modeled cost once and distinguishes internal traffic from demand accesses.
- **Tests** One, three and more than three levels, intermediate hits, full misses, cascading write-backs, disconnected and cyclic links, per-level totals.
- **Documentation** Explain supported inclusion rules, connectivity, timing and counter attribution.
- **Excluded** Multicore sharing and interactive execution.

## M4 — Interactive Visualization

- **Status** Complete
- **Objective** Let users inspect each step of a real operation.
- **Scope** Architecture editing, address breakdown, line and set views, execution controls, timeline, hit and miss markers, metrics, reset and replay.
- **Dependencies** M3 snapshots, events and diagnostics.
- **Deliverables** Accessible editor, inspectors and synchronized trace and metrics views.
- **Acceptance** Every displayed value corresponds to engine output for the selected step. Invalid edits show actionable errors. Controls work with a keyboard and on small screens.
- **Tests** Compare displayed tags, indices, offsets, hits and metrics with independently checked traces. Exercise editing, stepping, reset, replay, focus and resizing.
- **Documentation** Add a walkthrough and document how UI state maps to engine snapshots.
- **Excluded** Workload generators, comparisons and independent UI simulation logic.

## M5 — Workloads and Performance Analysis

- **Status** Implemented · pending user acceptance
- **Objective** Compare architectures and policies on identical workloads.
- **Scope** Sequential, seeded random, strided, repeated and custom traces, spatial and temporal locality, hit and miss ratios, evictions and mean simulated latency.
- **Dependencies** M4 controls and M3 counters.
- **Deliverables** Reproducible generators, trace import, comparison runner and exportable results.
- **Acceptance** Runs use equivalent inputs and isolated state. Exports identify configurations and workload provenance. Empty workloads have defined metrics.
- **Tests** Fixed seed replay, stride boundaries, malformed traces, hand-calculated ratios and averages, comparison order independence and export consistency.
- **Documentation** Explain seeds, trace format, denominators, locality examples and comparison assumptions.
- **Excluded** Processor topology and real hardware benchmarking.

## M6 — Multi-Core and NUMA

- **Status** Implemented · pending user acceptance
- **Objective** Isolate the effects of affinity and memory placement.
- **Scope** Configurable processors, cores, private and shared caches, NUMA nodes, local and remote costs, placement and affinity experiments.
- **Dependencies** M5 workloads and M3 connectivity.
- **Deliverables** Validated topology, request routing, placement strategies and NUMA-aware reports.
- **Acceptance** Routes and costs follow configuration. Unsupported shared-memory interactions produce diagnostics. Reports distinguish local and remote requests.
- **Tests** Single and multiple nodes, affinity and placement changes, private versus shared visibility, asymmetric costs, invalid node references and deterministic ordering.
- **Documentation** Describe scheduling, routing, placement and coherence limitations.
- **Excluded** Coherence protocols, contention and prefetching.

## M7 — Advanced Memory Behavior

- **Status** Implemented · pending user acceptance
- **Objective** Add advanced behavior only where a precise model can be verified.
- **Scope** Evaluate MESI or another protocol, invalidations, false sharing, contention and prefetching. Select supported models before implementation.
- **Dependencies** M6 topology and an approved model decision.
- **Deliverables** Decision record, selected mechanisms, transition traces and explicit unsupported combinations.
- **Acceptance** Each enabled mechanism follows its documented rules. Coherence transitions preserve the selected protocol's ownership invariants. Unsupported modes fail validation.
- **Tests** Check legal and illegal transitions, competing writers, invalidation and false sharing for coherence. Verify ordering, timing and extra traffic for selected contention or prefetch models.
- **Documentation** Publish model rationale, transition tables, cost assumptions and omitted hardware behavior.
- **Excluded** Unverified approximations and claims of cycle accuracy.

## M8 — Educational Experiences

- **Status** Implemented · pending user acceptance
- **Objective** Help learners explain observed differences between runs.
- **Scope** Guided experiments, architecture presets, interactive tutorials, challenges, shared configurations and side-by-side comparisons.
- **Dependencies** M7 supported model definitions and M5 comparison tools.
- **Deliverables** Separate lesson content, state-derived explanations and reproducible experiment links.
- **Acceptance** Presets pass ordinary validation. Changing configuration updates explanations and challenge outcomes from engine results. Shared experiments reproduce their inputs.
- **Tests** Replay presets, change inputs, check explanations against traces, verify challenge scoring and handle malformed shared configurations.
- **Documentation** Add lesson authoring guidance, learning goals and sharing examples.
- **Excluded** Hardcoded results, accounts and hosted collaboration.

## M9 — Production Readiness

- **Status** Implemented · pending user acceptance
- **Objective** Prepare a verifiable release for memorylab.djoleant.com.
- **Scope** Profiling, justified optimizations, accessibility, responsive layouts, error recovery, configuration import and export, production build and Cloudflare preparation. Adopt workers or versioned persistence only when justified.
- **Dependencies** M8 and representative workloads.
- **Deliverables** Release build, configuration interchange, review findings, deployment and rollback runbook.
- **Acceptance** Build and preview succeed, configuration round trips preserve behavior, reviewed layouts and keyboard flows work, and optimizations preserve deterministic results.
- **Tests** Production smoke checks, responsive and accessibility checks, invalid imports, round trips, performance regressions and worker parity or migration tests if applicable.
- **Documentation** Finalize user and developer guides, measured limits, compatibility and release checklist.
- **Excluded** Live deployment without explicit approval and unrelated feature expansion.

# Engineering log

## M0 · Complete

Start from an empty directory. Define boundaries, decisions and milestone gates. Establish offline reproducible tooling and CI, build overview and roadmap navigation, verify the shell and core isolation, then review and record acceptance. No engine behavior is authorized.

### 2026-12-12 · Implementation ready, browser verification pending

Created a standalone repository, strict portable core target, React overview and roadmap disclosures, CI workflow, two decision records and the M0–M9 plan. No runtime simulation or fabricated data. The roadmap and hardware model were drafted by separate agents. Reviewed module imports, event ordering, byte boundaries and serialized latency assumptions.

The registry was unreachable. Reused the matching BitLab dependency graph with MemoryLab root metadata. A clean npm ci --offline --no-audit --no-fund installed 139 packages under Node 22.23.3. npm run verify passed both type checks, ESLint, Prettier, 8 Vitest tests across 2 files and the Vite production build. GitHub Actions has not run. The Node tests verify link destinations and server markup. They cannot establish interactive layout behavior.

The preview server could not bind to loopback (EPERM), headless Chrome exited before rendering and browser policy blocked local files. To close M0, serve the build with npm run preview in a local environment that allows loopback. Check Overview and Roadmap links, visible focus, disclosure toggling with Enter and Space, and absence of horizontal scrolling at 375 and 1320 CSS pixels. Record results here and update ROADMAP.md. M1 remains unauthorized pending acceptance and explicit approval.

### 2026-12-12 · M0 closure

The user confirmed completion of the outstanding local browser verification. Together with the recorded automated checks this closes M0. The agent did not repeat the browser verification.

## M1 · Implementation plan

1. Extend the planned byte model to validated multi-byte requests with explicit byte order and alignment. Define portable contracts, diagnostics and exact address conversion.
2. Build sparse RAM and inject it into a serial executor. Return per-call events and detached snapshots with exact counters.
3. Exercise the public API from Node and independent hand traces. Review atomic failures, wide addresses, reset and import isolation.
4. Update the shell status, guides and decisions. Run all checks and record acceptance before proceeding any further. No cache or interactive controls.

### 2026-12-13 · M1 complete

Implemented exact addresses, sparse RAM, validated transfers, deterministic events, reset and detached metrics. Separate RAM and QA agents supplied component and integration cases. Independent review identified malformed sequence handling. Five regression cases failed before the array guard and passed afterward. npm run verify passed both TypeScript targets, ESLint, Prettier, 96 tests and Vite build. The Node example returned 171 and 8 ticks. No remote CI run. The model serializes all requests and has no caches at this milestone. Next milestone is M2.

## M2 · Implementation plan

1. Keep uncached configurations compatible. Validate optional cache geometry, integer address decomposition and explicit policies.
2. Compose a single sparse cache over RAM with independent per-set replacement state. Split cross-line requests in address order and account for lookup, fill, forwarding and dirty eviction costs.
3. Include per-line events and detached cache state in the existing execution API. Verify with hand traces and independent reference memory.
4. Update examples, documentation, shell milestone expectations and roadmap after verification. Exclude hierarchies, coherence and interactive controls.

### 2026-12-13 · M2 complete

The single-cache port supports arithmetic geometry, LRU and FIFO, independent allocation and write policies, cross-line accesses, dirty write-back and detached cache inspection. RAM-only callers retain M1 behavior. All acceptance checks passed. Cold ways never hit, occupancy stays bounded, lookup counts balance, dirty bytes survive conflicts and reset reproduces policy decisions.

npm run verify passed both type checks, lint, formatting, 163 tests and production build. The cache example produced 31 ticks for LRU and 38 for FIFO. The committed DataView suite covers 16 configurations and 240 operations. A separate independent Node review compared 15,360 requests across 128 configurations, including 1,024 atomic rejections. No blocking findings. M2 models one cache with serialized RAM costs. M3 is next.

## M3 · Implementation plan

1. Validate an optional ordered chain with explicit links to the next level and a RAM terminus. Keep both legacy modes. Provide example presets using the same API.
2. Reuse the cache state machine at every level. Process child transfers on an explicit stack with no fixed level count. Track lookup and RAM service costs separately from routing events.
3. Add per-level snapshots and traffic attribution. Compare hand traces for intermediate hits, full misses and cascading eviction against independent tests and a byte oracle.
4. Review reset, validation, compatibility and latency invariants. Update guides and decision record, verify and commit M3. Stop before M4.

### 2026-12-13 · M3 complete

Added validated named chains, an editable example preset, an iterative driver using the existing cache stages, correlated transfers, detached per-level metrics and RAM totals. Arbitrary depth is configuration driven. Invalid links fail before initialization. All modeled costs reconcile to one logical clock. Demand and internal counts remain separate.

Independent work covered topology validation, nine hand-calculated integration cases and a separate Buffer comparison. Review identified redundant reads when forwarding a dirty payload through another cache. Two regression tests failed before retaining the write-back label and passed afterward. The final independent rerun covered 20,000 requests across 200 configurations with 18,908 successful operations and 1,092 atomic rejections. Data, classification, timing and isolation checks passed.

npm run verify passed both type checks, lint, formatting, 215 tests and production build. The suite exercised a 4096-level chain. The three-level example finished at 879 ticks. No unresolved acceptance issues. Current limitations include equal line sizes, a linear non-inclusive topology, a single requester and serialized service. Interactive visualization remains planned for M4 and requires authorization.

## M4 · Implementation plan

1. Preserve the headless engine. Add a public, pure address inspection helper using its decoder. Build a controller for execution, exact form conversion, validated configuration replacement, one current snapshot and bounded event history.
2. Replace the introductory view with the playground. Retain the roadmap. Separate the architecture draft, operation form, selectable hierarchy, address and cache inspectors, event replay and aggregate metrics. Label the committed snapshot separately from the replay cursor.
3. Exercise configuration, controller, rendering and scaling with Node tests. Seek independent review and attempt desktop and mobile browser checks.
4. Update the walkthrough, decisions and model boundaries. Run the full suite and record acceptance and any verification limitations before a local M4 commit. Stop before workloads.

### 2026-12-13 · M4 acceptance

Verified a local checkout of 56f7098. Corrected eleven Prettier failures. Added precise large-capacity units, singular tick labels and a numeric range for rejected writes. Regression tests cover the rendered warm result, 1 EiB and atomic rejection of 256 for one byte. Both TypeScript checks, ESLint, Prettier, 272 tests across 16 files and the Vite production build passed.

Under an explicit one-session exception, browser checks at 1280 and 375 CSS pixels confirmed the 97 then 1 tick trace, dirty write and decimal readback, replay and stepping without mutation, Clear versus Reset, level addition and removal, invalid ways focus, Escape restoration, keyboard submission and RAM-only operation. No horizontal page overflow appeared at either width. The production preview confirmed the corrected diagnostic, 1 tick and 1 EiB labels and exact 2^53 + 1 address with offset 1. Mobile coverage used a resized browser viewport. The permanent rules remain in force.

Replay presents recorded events alongside live totals and the latest cache snapshot. The newest whole recording can exceed the history budget. No model changes or outstanding M4 acceptance failures.

## M5 · Implementation plan

1. Build bounded, reproducible workload generation and text import in core, reusing exact parsing and operation validation.
2. Compare two cold simulations with one shared input sequence, summarize locality and existing counters, and serialize a self-contained report.
3. Connect the architecture editor and bounded playground history to the comparison. Keep file operations at the React boundary.
4. Check hand traces, isolation, invalid inputs, rendered states and regressions. Document tradeoffs and leave manual acceptance to the user. Stop at M5.

### 2026-12-13 · M5 implemented, pending user acceptance

Implemented five workload modes, exact text import, isolated A/B comparison, trace locality, per-level ratios, eviction totals, mean ticks, JSON export and cold inspection in the playground. A separate agent implemented the generator, parser and focused tests. No dependencies or simulation timing changes. Reviewed public API isolation, split requests, dirty traffic and bounded replay. The hand trace produces 31 ticks for LRU and 38 for FIFO.

A failing test showed that checking only sampled addresses on B could accept an oversized random window. Both full specifications now pass validation before either simulation starts. Both consume the same canonical array. A separate Node run confirmed identical results after swapping sides for all four generators, including 4096 random reads. The default repeated pair took 98 versus 160 ticks.

npm run verify passed both type checks, ESLint, Prettier, 314 tests across 19 files and the production build. Runs are synchronous and capped at 4096 operations. Replaying a selected side avoids retaining two full histories. Locality measures adjacent spans and reused starting addresses. Browser checks remain with the user per AGENTS.md, including local file selection, download, focus and responsive layout. See TESTING.md. No automated blockers. M6 remains unauthorized.

## M6 · Implementation plan

1. Validate processors, core IDs, node costs, page placement, sharing depth and a cyclic affinity schedule against architecture A.
2. Feed M5 demands through M3 cache stages, sharing only the configured suffix. Charge directed costs at actual RAM service. Reject unsafe line sharing before execution.
3. Add a NUMA experiment and routed report to the workload panel. Test hand traces, policy boundaries, invalid topology, reproducibility and rendering.
4. Update the model and acceptance guides, verify all milestones and stop before M7.

### 2026-12-13 · M6 implementation

Added configurable topology, cyclic scheduling, private and shared cache paths, fixed, interleaved and first-touch placement, directed RAM costs and per-operation reports. The workload panel uses architecture A without changing the existing playground. Reviewed dirty eviction addressing, split spans and exact page indices. The implementation uses one backing store with page routing instead of duplicate stores. No new dependencies. Private cross-core writes are conservatively rejected. No coherence, contention or parallel execution. M5 and M6 manual acceptance remain with the user.

Automated verification passed both TypeScript targets, ESLint, Prettier, 347 tests across 21 files and the Vite production build. The 33 NUMA cases include the classic 98, 102, 254 and 138 tick examples. The workspace rejected creation of .git/index.lock, so the local commit requires a separate checkout and bundle transfer.

## M7 · Implementation plan

1. Apply ADR 0009 to the existing NUMA runner with explicit opt-in modes and validated combinations.
2. Reuse resident bytes, replacement queues and hierarchy service for MSI transfers and blocking next-line reads. Preserve M6 defaults.
3. Expose transitions, invalidations, sharing evidence and extra traffic in the route inspector. Test ownership, eviction, byte values, ordering and costs.
4. Update guides and milestone status, run full verification and stop before M8.

### 2026-12-13 · M7 implementation

Selected MSI and a separate blocking next-line mode. An exclusive clean state and overlapping contention would require additional protocol and scheduling decisions. Verified private ownership, split operations, invalidation of disjoint and overlapping byte ranges, dirty interventions, replacement order and prefetch pollution. The route inspector uses engine records. No new dependencies. A separate Node Buffer comparison covered 17,280 operations across 96 configurations with matching values and latency sums. The focused NUMA and coherence suites passed 56 tests. M5 through M7 manual acceptance remains with the user.

Checking the walkthrough against the engine caught an omitted 60-tick remote penalty in the draft. A regression now verifies 254 standard ticks versus 195 with prefetch for that placement and schedule. Final npm run verify passed both TypeScript targets, ESLint, Prettier, 371 tests in 22 files and the Vite production build. The workspace denied .git/index.lock writes, so the commit requires a local bundle transfer.

## M8 · Implementation plan

1. Keep lesson inputs and teaching prompts separate from grading. Use cold M5 comparisons and M6/M7 routes for evidence.
2. Build an independent learning panel with editable architectures and demands, prediction, feedback and retry. Preserve the playground.
3. Share versioned experiment inputs through a bounded fragment. Validate restored data before use and require an explicit run.
4. Test presets, trace-derived feedback, changed answers, link round trips, malformed data and rendered controls. Document authoring, run verification and stop before M9.

### 2026-12-13 · M8 implementation

Added seven guided experiments, editable comparison inputs, prediction feedback, bounded replay and versioned links. Extracted NUMA preparation for non-executing validation. No timing changes or dependencies. Reviewed hand traces including the MSI owner's 90-tick write-back before the remote refill. The 35 focused cases cover preset replay, altered outcomes, malformed links, full-width addresses, rendered feedback and the replay limit. The complete workload determines the answer. Fragments are limited to 16,384 encoded characters. Manual acceptance remains with the user.

Final npm run verify passed both TypeScript targets, ESLint, Prettier, 406 tests across 23 files and the Vite production build. The local workspace denied creation of .git/index.lock. The commit therefore uses a separate local checkout and bundle transfer. No browser verification or deployment.

## M9 · Implementation plan

1. Measure representative comparison and routed workloads. Optimize verified costs and protect deterministic behavior with reference tests.
2. Add validated, versioned architecture JSON exchange in the shared editor. Preserve drafts and live state on failure.
3. Review keyboard navigation, error recovery, responsive CSS and long values using source and headless tests.
4. Smoke-test built assets and preview HTTP responses for the root and existing Labs mount. Document compatibility, limits, release and rollback. No deployment.

### 2026-12-13 · M9 implementation

Profiled five deterministic cases on Node 22.23.3. Replaced wide per-byte bigint arithmetic and short-circuited untouched zero RAM. All five result fingerprints matched the baseline. The 4 KiB line case improved from 4040.5 to 46.8 ms. Added versioned editor exchange, draft-safe failures, a render recovery screen, keyboard bypass, improved dialog and error focus and wrapping at narrow widths. Initial headless checks caught missing keyboard bypass and nonwrapping roadmap status. Node tests read actual CSS because Vitest stubs stylesheet imports.

The existing shared Worker uses /memorylab/ while the roadmap also calls for root hosting. Both builds now have preview HTTP checks. No sibling files, dependencies, deployments or remote resources changed. Reviewed the previous model constraints, input limits and synchronous execution tradeoffs in ADR 0011 and RELEASE.md. Visual and manual browser acceptance remains with the user.

npm run verify passed twice, including an isolated npm ci --offline installation of 139 packages. Both runs passed both TypeScript targets, ESLint, Prettier, 436 tests across 26 files, two builds and two loopback preview checks. Clean build outputs matched byte-for-byte. Entry gzip totals were 106,357 bytes at root and 106,367 under Labs. A repeat profile confirmed all five original digests. The main workspace blocked .git/index.lock, so the verified commit uses a local bundle transfer. No live deployment or browser inspection.

# Architecture

M0 establishes a single npm package with two compilation environments. src/main.tsx mounts the React application. src/app owns navigation, static project descriptions, presentation and styles. src/core exports a portable simulator. Explicit .ts imports allow direct Node execution with type stripping. No application state is persisted.

## Current and planned dependency and execution model

```mermaid
flowchart TD
  A[React or Node caller] --> B[Core public API]
  B --> C[Validate configuration]
  C -->|valid| D[Simulation instance]
  C -->|invalid| E[Field diagnostics]
  D --> F[Memory components]
  F --> G[Injected policies and decoders]
  D --> H[Events and snapshots]
  H --> I[Metrics and views]
```

Callers import only src/core/index.ts. Domain types have no outward dependencies. Configuration validation and address decoding are pure. The engine coordinates domain operations through injected memory components. Each component owns its storage and policy state. Assemble validated component lists by configuration so adding a level requires no change to dispatch. Introduce these modules at their owning milestones.

contracts.ts defines the data and component contracts. validation.ts checks the configuration and operations. simulation.ts exports createSimulation, validates and copies inputs and injects sparse RAM from memory.ts into a serial executor. RAM owns its map and exposes access, inspect and reset internally. The executor owns counts, logical time and event numbering. Public methods execute and run return per-call records. snapshot returns detached data. reset starts a new epoch. See [transfer decision](decisions/0003-transfers.md).

React owns drafts and user selections. Derive displays from returned records. Keep workload generation outside the engine and feed generated operations through the same API. A future worker can carry plain commands and results via structured cloning. File codecs belong at the persistence boundary. No worker, workload generators or storage are needed in M0.

## Single cache composition

The factory passes either RAM or a cache wrapping RAM to the same executor. geometry.ts validates cache configuration and decodes addresses. cache.ts owns a sparse map of sets and per-instance counters. replacement.ts creates one independent order per set. bytes.ts converts between transfer values and address-ordered bytes for both components. diagnostics.ts shares validation helpers. Only validated demands reach the port. Internal fills and write-backs use full lines independently of external accessSizes.

The cache returns ordered CacheAction records with durations. The executor supplies absolute ticks and sequence numbers. inspect returns backing RAM. inspectCache returns detached lines, replacement order and counters. See [ADR 0004](decisions/0004-single-cache.md).

## M3 · Configurable hierarchy

The public entry exports exampleHierarchy(), a factory of editable example data. The core never selects a cache by name. validateConfig delegates link validation to topology.ts and geometry checks to geometry.ts. The resulting copy is independent of the caller. createSimulation selects exactly one port for RAM only, the M2 compact trace, or the M3 detailed chain. Both cache modes use cacheStage in cache.ts, including the same byte conversions, lookup, replacement and eviction logic.

hierarchy.ts composes stages in the validated order. A frame holds a suspended generator and the reason for the incoming request. Local actions go straight to the trace. A yielded transfer pushes the next frame or calls the backing RAM port. A returned value resumes the suspended parent. A dirty victim completes its trip before the parent requests replacement data. The explicit frame stack is local to one synchronous operation.

Each stage owns its sets and replacement policy. The hierarchy port owns per-level traffic counters and RAM service totals. simulation.ts assigns absolute timestamps, event sequences and the common operation ID. inspectHierarchy returns fresh data. No caller can directly change a level. See [ADR 0005](decisions/0005-linear-hierarchy.md) and [the runnable hierarchy example](../examples/hierarchy.ts).

## M4 · Interactive playground

The Playground controller owns one simulation, its latest detached snapshot and a bounded list of operation records. A successful command refreshes the snapshot once. Presets and custom drafts use the same validation path. Applying a valid draft swaps the session atomically. An invalid edit leaves the previous simulation and history intact.

React owns form text, focus, selected level and inspection windows. The hierarchy displays up to three caches at a time, metrics five levels, the timeline seven events and the cache inspector four ways and sixteen bytes at a time. Address and set inputs retain bigint precision. The engine still pays the cost of producing a complete snapshot of populated state. See [ADR 0006](decisions/0006-playground.md).

## M5 · Workloads and comparison

The public core entry exposes prepareWorkload, compareWorkload and exportComparison. workload.ts turns a generator specification or trace text into validated demands. comparison.ts checks the complete specification against both configurations, including unsampled random slots. It runs one canonical operation list through two independent simulations and derives compact reports from final snapshots. It releases per-operation events as it goes. See [ADR 0007](decisions/0007-comparison.md).

Workloads.tsx owns experimental drafts separately from the playground. It reuses Architecture for each editor. The browser reads local text files and downloads JSON. There is no network or persistent state. Editing either side or the workload retires the previous result. Inspect calls Playground.load, which rebuilds cold state using the exported demands and retains whole recordings under the M4 limits. The controller swaps state only after success. The live playground can then diverge from the saved comparison.

## M6 · Multicore experiments

The public runNuma(spec, config, settings) entry validates a cold experiment. exampleNuma() returns editable example data. numa-topology.ts checks the directed matrix, processor membership and scheduling inputs. numa.ts checks line ownership across all demands before constructing mutable cache state. The M3 hierarchy accepts a stage factory so private paths and the shared suffix use the original cache and transfer algorithms. Each active core has a source-aware RAM adapter around one sparse memory store. Page homes and paths are local to the run.

Workloads.tsx supplies the same pattern and architecture A to Numa.tsx. The latter parses editor text, invokes the core and displays a single selected demand with its engine-provided lookups and transfers. NUMA and ordinary A/B reports are separate. Changing the pattern or architecture invalidates old results. See [ADR 0008](decisions/0008-numa.md).

## M7 · Optional memory behavior

The topology mode selects standard, msi or next-line. Standard retains M6 validation and routing. The NUMA controller validates combinations before construction and owns all run-local collaborators. See [ADR 0009](decisions/0009-advanced.md).

coherence.ts tracks private residency, permissions and demand byte footprints by line base and core. It dispatches each fragment through the existing hierarchy, checks private lookup and eviction consistency and consumes only demand-level evictions. cache.ts owns the authoritative bytes. Its snoop removes invalidated ways from replacement order or cleans downgraded copies without touching replacement recency. A full dirty payload enters the owner's shared suffix with write-back traffic, preserving the existing propagation rules.

A next-line fetch uses the same service path after the demand. Reports label extra lookups and transfers with their cause. The UI only selects a mode and renders the returned counts, transitions and costs.

## M8 · Guided experiments

lessons.ts holds lesson content and paired input presets. learning.ts coordinates the public engine APIs, derives explanations and grades exact counts. Learn.tsx owns a separate draft, prediction and feedback. Configurations can be copied from the playground or edited through Architecture. No lesson command mutates the live controller. Editing inputs clears the answer and share link.

prepareNuma exposes the validation and workload preparation used by runNuma without constructing cache state or executing demands. The fragment decoder uses it for routed links and prepareWorkload for ordinary comparisons. See [ADR 0010](decisions/0010-guided-experiments.md) and [lesson authoring](LESSONS.md).

## M9 · Release boundary

config-file.ts validates an explicit architecture envelope and uses the public validator before the editor converts it to a draft. Architecture.tsx handles loading, feedback and explicit commit. download.ts owns Blob URLs and cleanup. Recovery.tsx contains render failures and offers an explicit cold restart. Validation and file errors remain local to the relevant form.

The simulation stays free of browser dependencies. examples/profile.ts measures host time outside the engine. examples/smoke.ts opens ephemeral loopback previews and verifies actual asset bytes. See [ADR 0011](decisions/0011-release.md) and [the runbook](RELEASE.md).

# MemoryLab

An educational computer memory simulator in development. The aim is to let learners follow a request through a configurable memory hierarchy and compare architectural choices using reproducible traces.

**M9 · Release candidate, pending manual acceptance.** Run the playground with the commands below or use the same headless engine from TypeScript.

## Save or restore an architecture

Choose Configure → Export architecture to save the validated editor settings, including unsaved edits. Choose Import architecture to load a MemoryLab JSON file up to 1 MiB. Check the draft, then use Apply & reset to replace the live playground. Cancel preserves your session. Lessons and comparisons use the same controls for their own drafts.

An architecture file contains the RAM settings and any named cache levels. It excludes memory contents, recordings, topology experiments and workloads. A comparison export is a report. A lesson link restores an exercise.

## Try a guided experiment

Open **Guided experiments**, select a lesson and predict which side will use fewer ticks or incur fewer events. Check the prediction, then use the slider to see where the runs differ. Change a trace or configuration and try again. Copy experiment link shares the inputs for a fresh attempt. See [the seven lessons and sharing guide](docs/LESSONS.md).

## Try a cache hit

1. Execute the default one-byte read at `0x1040`. All three caches miss. The request takes 97 ticks including RAM. In L1, tag 1 occupies set 1 at byte offset 0.
2. Execute it again. The L1 hit costs 1 tick. Two operations now total 98 ticks and the local L1 hit rate is 50%.
3. Choose Write and execute `0xAB`. L1 marks the line dirty. Read decimal address `4160` to retrieve the same byte.
4. Choose a recorded operation and press Replay. Step through its events. The path and address follow the recording. Cache contents and session totals continue to show the latest state.
5. Clear removes the recordings. Reset also clears memory and counters. Configure lets you edit a preset or change the number of levels. Apply & reset starts a fresh simulation only after validation succeeds.

## Compare workloads

Open **Workloads and performance** below the operation controls. A starts with the initial playground configuration and B with RAM only. Copy the current playground to either side or edit them separately. To isolate a policy change, copy the same configuration to both and change one setting.

Choose Repeated, start 0, size 1 and two reads. Compare runs. The default hierarchy averages 49 ticks and RAM averages 80. Inspect A or B to replace the playground with that cold run and replay recent events. Reopen the panel to export both results as JSON.

For writes, select Custom trace and paste or import a text file like this.

```text
write 0x10 1 0xAB
read 16 1
```

See the [workload model](docs/SIMULATION_MODEL.md#m5--reproducible-workloads) for limits, seeds, locality and metric definitions.

## Explore NUMA

In Workloads and performance, choose two repeated one-byte reads starting at 0. Open **Multi-core and NUMA · Architecture A** and select **Run NUMA**. With the classic hierarchy and example topology the shared L1 serves the second core in one tick. Set private levels to 3 and rerun. The second core now fetches the page from node 0, raising the total from 98 to 254 ticks. Pin affinity to C0 to recover the warm hit.

See [routing and placement](docs/SIMULATION_MODEL.md#m6--scheduling-placement-and-timing) for the cost matrix and private-write restrictions.

## Observe false sharing

Select Custom trace and enter these operations.

```text
write 0 1 17
write 1 1 34
read 0 2
```

Open Multi-core and NUMA. With the classic preset, choose MSI coherence, one private level and affinity C0, C2. Run NUMA and step through the requests. C2 writes a different byte on the same line, invalidating C0’s copy. The final little-endian read returns 0x2211. Change the second address to 0 to see overlapping writes instead.

To explore blocking prefetch, choose Next-line prefetch with zero private levels. Compare reads at 0 and 64 against Standard. See the [transition table and cost rules](docs/SIMULATION_MODEL.md#m7--memory-behavior).

## Run a trace

From the repository root after npm ci, run `node --experimental-strip-types examples/trace.ts`. The example writes 0xABCD in little-endian order at 2^53 and reads the next byte. Expect 171 (0xAB), two stored bytes and 8 ticks, averaging 4 ticks per request. These are illustrative configured costs.

Import from src/core/index.ts. Check the ok discriminant on initialization and operation results. See [the example](examples/trace.ts) and [configuration and event semantics](docs/SIMULATION_MODEL.md).

Run `node --experimental-strip-types examples/cache.ts` to compare LRU and FIFO on the same addresses. The example uses a two-way fully associative cache. Change ways to 1 for direct mapping. Omit cache to run the original RAM model.

Run `node --experimental-strip-types examples/hierarchy.ts` for a three-level trace ending at 879 ticks. Pass `hierarchy: exampleHierarchy()` in place of cache, or supply your own ordered levels. Each level links to the next by ID and the final one links to ram. Levels share a line size. The model is serial and supports one requester. Costs are illustrative.

## Local development

Use Node 22.13+ on the 22.x line and npm 10. Run from the repository root.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Run npm test for headless Vitest tests, npm run typecheck for both compilation targets, npm run lint for ESLint, and npm run format:check for Prettier. Use npm run format to apply formatting. Run npm run build to create dist/ and npm run preview to serve that build locally. npm run verify runs the same checks as GitHub Actions.

React and Vite serve a static TypeScript application. The separate core compilation target excludes browser APIs. The app submits commands and displays engine results. The release is static. Use the [release checklist](docs/RELEASE.md) for root and Labs builds, verification, compatibility, deployment and rollback. Nothing is deployed by the verification commands.

## Project guide

- [Milestones and acceptance](ROADMAP.md) · [Engineering log](docs/PROGRESS.md)
- [Architecture](docs/ARCHITECTURE.md) · [Simulation model](docs/SIMULATION_MODEL.md) · [Decisions](docs/decisions/)
- [Testing](docs/TESTING.md) · [Contributor instructions](AGENTS.md)

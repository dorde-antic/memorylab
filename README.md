# MemoryLab

An educational computer memory simulator in development. The aim is to let learners follow a request through a configurable memory hierarchy and compare architectural choices using reproducible traces.

**M3 · Multi-level memory hierarchy.** The browser provides an overview and roadmap. Memory operations are available through the TypeScript API.

## Run a trace

From the repository root after npm ci, run `node --experimental-strip-types examples/trace.ts`. The example writes 0xABCD in little-endian order at 2^53 and reads the next byte. Expect 171 (0xAB), two stored bytes and 8 ticks, averaging 4 ticks per request. These are illustrative configured costs.

Import from src/core/index.ts. Check the ok discriminant on initialization and operation results. See [the example](examples/trace.ts) and [configuration and event semantics](docs/SIMULATION_MODEL.md).

Run `node --experimental-strip-types examples/cache.ts` to compare LRU and FIFO on the same addresses. The example uses a two-way fully associative cache. Change ways to 1 for direct mapping. Omit cache to run the original RAM model. The browser remains a roadmap shell.

Run `node --experimental-strip-types examples/hierarchy.ts` for a three-level trace ending at 879 ticks. Pass `hierarchy: exampleHierarchy()` in place of cache, or supply your own ordered levels. Each level links to the next by ID and the final one links to ram. Levels share a line size. The model is serial and supports one requester. Costs are illustrative.

## Local development

Use Node 22.13+ on the 22.x line and npm 10. Run from the repository root.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Run npm test for headless Vitest tests, npm run typecheck for both compilation targets, npm run lint for ESLint, and npm run format:check for Prettier. Use npm run format to apply formatting. Run npm run build to create dist/ and npm run preview to serve that build locally. npm run verify runs the same checks as GitHub Actions.

React and Vite serve a static TypeScript application. The separate core compilation target excludes browser APIs. The app will submit commands and display engine results. No backend or deployment is configured.

## Project guide

- [Milestones and acceptance](ROADMAP.md) · [Engineering log](docs/PROGRESS.md)
- [Architecture](docs/ARCHITECTURE.md) · [Simulation model](docs/SIMULATION_MODEL.md) · [Decisions](docs/decisions/)
- [Testing](docs/TESTING.md) · [Contributor instructions](AGENTS.md)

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

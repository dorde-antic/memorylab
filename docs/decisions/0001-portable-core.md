# 0001 · Compile the simulation separately

**Status** Accepted for M0.

**Context** A browser UI and Node tests need identical simulation behavior. A worker may later own long runs.

**Decision** Keep one package. Compile core independently against ECMAScript with no ambient platform types, restrict imports and expose one public module. Keep React at the edge.

**Alternatives considered** A single browser compilation permits accidental DOM dependencies. Separate published packages add release overhead before the contracts stabilize.

**Consequences** Run both type checks in CI. Review explicit imports as well as ambient types. Plain commands and detached results will support a future worker without committing to transport infrastructure today.

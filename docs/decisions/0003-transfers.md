# 0003 · Atomic transfers and sparse RAM

**Status** Accepted for M1. Supersedes the preliminary single-byte assumption.

**Context** M1 requires overlapping transfers and address spaces far larger than host memory.

**Decision** Validate the full span and unsigned value before dispatch. Model one serialized access per operation with explicit byte order and alignment policy. Store only bytes different from the configured fill. Return events to the caller.

**Alternatives considered** Dense arrays scale with installed capacity. Separate timed byte operations would multiply latency and complicate atomic rejection. An internal history would grow with every operation.

**Consequences** Overlap works at byte granularity. Sparse storage has per-byte overhead. Snapshot sorting costs O(k log k) for k exceptional bytes. Rejection is atomic within this sequential model. No multicore guarantees are implied.

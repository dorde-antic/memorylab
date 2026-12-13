# Verification strategy

Run npm ci and npm run verify on Node 22. Vitest runs in Node without DOM emulation. M0 checks navigation destinations, milestone content, accessible markup and the supported public exports. The separate core compilation rejects ambient browser and Node globals. For UI changes also inspect a narrow and wide viewport, keyboard focus, fragment links and disclosure controls. Server rendering alone cannot verify layout or interaction.

## M1 checks

Run npm test -- src/core for portable API, validation, RAM and integration tests. Run the Node trace in README separately. For example, a 7-tick write followed by a rejected span and a 2-tick read finishes at tick 9 with two successful requests and eight operation events. Reset should reproduce the same IDs and bytes. Check snapshot isolation by modifying caller-owned records.

## Regression strategy and future milestones

- Unit test pure validation and decoding with hand-derived expectations. Cover zero, last byte, first invalid address, negative values, unsafe numeric conversions and boundaries around 2^31, 2^32 and 2^53. Check diagnostics and failure atomicity.
- Integrate commands, events, snapshots and metrics against short manually traced operations. Repeat from cold reset and independent instances. Compare complete results including ordering and simulated time. Mutating a returned snapshot must never affect later execution.
- Exercise repeated bytes, adjacent offsets, set collisions, full capacity, invalid lines, victim selection, dirty evictions, allocation choices, write-through and write-back. Check child requests and accumulated latency across levels.
- Verify classified hits plus misses equal classified accesses per level, invalid lines never hit and occupancy stays within capacity. Check seeded locality traces and local versus remote NUMA routes when available.
- Add a minimal regression fixture for each defect. Never generate oracles with production functions. Later property tests can round-trip address fields and compare short generated traces with a simple reference model. Add browser interaction tests when editors and stepping arrive.

## Cache verification

Run npm test -- src/core and node --experimental-strip-types examples/cache.ts. The hand traces in cache-integration.test.ts check conflict timing, policy transitions, reset and detached cache records. geometry.test.ts covers invalid configurations and exact nonbinary address decomposition. replacement.test.ts exercises queues independently. For cache-reference.test.ts the independent oracle is a DataView over ordinary bytes. Compare overlapping stores and reads across both byte orders and all policy combinations. Check occupancy and classification after each pair of operations.

## Hierarchy verification

Run npm test -- hierarchy topology and node --experimental-strip-types examples/hierarchy.ts. Validate one-level parity, the 4096-stage cold path, per-event timestamps and target IDs, invalid connectivity and mixed policy traces. The integration suite hand-checks 74 ticks for six reads across three levels and 65 ticks for a dirty cascade. Relay regressions check that a complete victim passing through a bypass or write-through stage never causes an obsolete RAM read. Check the original RAM and single-cache tests on every run.

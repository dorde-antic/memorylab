# Verification strategy

Run npm ci and npm run verify on Node 22. Vitest runs in Node without DOM emulation. M0 checks navigation destinations, milestone content, accessible markup and the supported public exports. The separate core compilation rejects ambient browser and Node globals. For UI changes the user checks a narrow and wide viewport, keyboard focus, fragment links and disclosure controls. Server rendering alone cannot verify layout or interaction.

## M1 checks

Run npm test -- src/core for portable API, validation, RAM and integration tests. Run the Node trace in README separately. For example, a 7-tick write followed by a rejected span and a 2-tick read finishes at tick 9 with two successful requests and eight operation events. Reset should reproduce the same IDs and bytes. Check snapshot isolation by modifying caller-owned records.

## Regression strategy and future milestones

- Unit test pure validation and decoding with hand-derived expectations. Cover zero, last byte, first invalid address, negative values, unsafe numeric conversions and boundaries around 2^31, 2^32 and 2^53. Check diagnostics and failure atomicity.
- Integrate commands, events, snapshots and metrics against short manually traced operations. Repeat from cold reset and independent instances. Compare complete results including ordering and simulated time. Mutating a returned snapshot must never affect later execution.
- Exercise repeated bytes, adjacent offsets, set collisions, full capacity, invalid lines, victim selection, dirty evictions, allocation choices, write-through and write-back. Check child requests and accumulated latency across levels.
- Verify classified hits plus misses equal classified accesses per level, invalid lines never hit and occupancy stays within capacity. Check seeded locality traces and local versus remote NUMA routes when available.
- Add a minimal regression fixture for each defect. Never generate oracles with production functions. Later property tests can round-trip address fields and compare short generated traces with a simple reference model.

## Cache verification

Run npm test -- src/core and node --experimental-strip-types examples/cache.ts. The hand traces in cache-integration.test.ts check conflict timing, policy transitions, reset and detached cache records. geometry.test.ts covers invalid configurations and exact nonbinary address decomposition. replacement.test.ts exercises queues independently. For cache-reference.test.ts the independent oracle is a DataView over ordinary bytes. Compare overlapping stores and reads across both byte orders and all policy combinations. Check occupancy and classification after each pair of operations.

## Hierarchy verification

Run npm test -- hierarchy topology and node --experimental-strip-types examples/hierarchy.ts. Validate one-level parity, the 4096-stage cold path, per-event timestamps and target IDs, invalid connectivity and mixed policy traces. The integration suite hand-checks 74 ticks for six reads across three levels and 65 ticks for a dirty cascade. Relay regressions check that a complete victim passing through a bypass or write-through stage never causes an obsolete RAM read. Check the original RAM and single-cache tests on every run.

## M4 · Playground acceptance

Run `npm test -- src/app inspection` for focused controller, server-rendered component and inspection tests. Run `npm run verify` for both type checks, lint, formatting, all regression tests and the production build. Rendering tests include a 1200-level hierarchy and check bounded output.

For manual testing run `npm run dev -- --host 127.0.0.1 --port 5187 --strictPort` and open http://127.0.0.1:5187/ with the port free. The permanent rules in AGENTS.md assign browser checks to the user.

- Follow the [walkthrough](../README.md#try-a-cache-hit). Use Enter to execute. Replay and step without increasing totals. Check the dirty flag and decimal readback.
- Try writing 256 into one byte. Expect a range of 0 to 255 and unchanged state. Add a fourth level, remove it and submit zero ways. Expect focus on the invalid field. Escape should return focus to Configure.
- Check Clear and Reset separately. Apply RAM only. A fresh read takes 80 ticks with no cache table.
- On the classic preset use 64 address bits and RAM capacity 0x1000000000000000. Read 9007199254740993. Expect 0x20000000000001 and offset 1.
- Resize between desktop and phone widths. Verify controls, inspector and timeline remain reachable without horizontal page scrolling.

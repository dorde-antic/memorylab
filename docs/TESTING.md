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

## M5 · Comparison acceptance

Run `npm test -- workload comparison` for generator vectors, input boundaries, policy costs, isolation, export, rendered summaries and playground replacement. Run the full suite with `npm run verify`. Use the M4 launch command for user acceptance.

1. Open Workloads and performance on a fresh page. Compare two repeated one-byte reads at 0. Expect 98 ticks and 50% L1 hits for A, 160 ticks for B and one reused start. Inspect A. Expect recorded operation 2, one tick and two total operations. Step backward without changing totals.
2. Compare sequential reads at 0 with size 1 and count 4. Expect 3/3 adjacent pairs. Change to stride 64. Expect 0/3. Compare seeded random twice with identical inputs and check identical JSON downloads.
3. Edit B, copy the same settings as A using the classic preset and change L1 replacement to FIFO. Save and compare. Check both policies in the export. Import a text file containing `write 0 1 171` and `read 0 1` on separate lines. Inspect B and expect 0xAB.
4. Replace the second line with `write 0 1 256`. Expect a line 2 value error and unchanged playground. Clear the trace and compare. Expect zero counts and unavailable mean and ratios.
5. Check keyboard navigation, dialog cancellation, export, focus after inspection and stacked comparisons at phone width.

## M6 · NUMA acceptance

Run `npm test -- numa` for topology, routing, cross-page reads and writes, shared and private visibility, reproducibility, invalid inputs and server-rendered reports. The M4 launch command still applies.

1. On a fresh classic configuration select Repeated, start 0, size 1 and count 2. Open Multi-core and NUMA and run the example. Expect 98 ticks, one local RAM request and a shared L1 hit on Next.
2. Change private levels to 1. Expect 102 ticks with an L2 hit on C2. Change to 3. Expect 254 ticks with one local and one remote service. Pin affinity to C0 and expect 98 ticks.
3. Restore the example, choose fixed placement 1 and expect 138 ticks and one remote request. Enter an unknown core and check the affinity error.
4. With the default alternating cores, set one private level and use custom lines `write 0 1 77` and `read 0 1`. Expect a diagnostic on operation 2. Choose zero private levels and inspect the second value, 0x4D.
5. Check keyboard operation, narrow layout, empty results and clearing stale reports on edits.

## M7 · Advanced behavior acceptance

Run `npm test -- coherence numa`. Tests exercise ownership, illegal combinations, eviction consistency, byte sharing, both byte orders, split accesses, prefetch boundaries and service costs. For user acceptance, use the M4 launch command and a fresh classic configuration.

1. Open Workloads and performance, select Custom trace and enter three lines from the README example. Under Multi-core and NUMA choose MSI coherence, private levels 1 and affinity C0, C2. Run NUMA. Expect one invalidation and one false sharing event. Next shows C0 moving M → I, then C2 moving I → M. The third result is 0x2211.
2. Change the second write address to 0. Expect one invalidation, zero false sharing and 0x22. Set private levels to 2. Expect a diagnostic instead of a report.
3. Choose Next-line prefetch with zero private levels and two reads at addresses 0 and 64 (size 1). Expect one prefetch at 0x40, 97 prefetch ticks included in 195 total ticks and a second-demand hit. With C0, C2 and first-touch, Standard takes 254 ticks. The second read misses and pays 60 extra remote ticks for the page first touched by C0.
4. Check Previous, Next, keyboard navigation, narrow layouts and Restore example. Verify that changing settings clears previous results.

## M8 · Lesson acceptance

Run `npm test -- learning` for preset replay, independent costs, prediction changes, evidence, rendering and link validation. Run `npm run verify` for regression coverage.

1. Open Guided experiments. With the default two reads predict A and check. Expect 98 versus 160 ticks. Move the slider to operation 2 and expect an L1 hit taking one tick. Remove the second read and predict B. Expect 97 versus 80.
2. Reset the lesson and load RAM only in A. Predict Tie. Verify that neither the existing workspace history nor the live architecture changed.
3. In Different bytes, same line predict B. Check the invalidation evidence on operation 2. Change the second address to 0 and expect Tie for false sharing.
4. Copy an edited experiment link and open it in a new tab. Verify the trace and both architectures, then check a new prediction. Open `#learn=%ZZ` and expect an error without replacing current lesson inputs.
5. Check keyboard navigation, the copy fallback, responsive columns, editor cancellation and the next lesson control.

## M9 · Release verification

Run `npm test -- config-file release.test bytes.test` for JSON, headless accessibility, CSS rules and exact transfers. Run `npm run verify` for all suites and both local HTTP previews. Run `npm run profile` and compare against [the release measurements](RELEASE.md). The source checks cover wrapping rules and keyboard markup only.

Manual checks for the user on each preview target:

1. At desktop width and 320–375 CSS pixels, press Tab and use Skip to main content. Navigate the playground and roadmap, including long status labels. Check visible focus, readable values and no page-wide horizontal scroll at 200% zoom.
2. Execute the default read twice. Expect 97 then 1 tick. Configure, export architecture, change a setting and reimport. Review the loaded draft. Cancel or press Escape. Expect focus back on Configure and the same two operations.
3. Import a comparison report or malformed JSON. Expect an actionable error and unchanged draft. Load a valid file, apply it and expect an empty timeline and reproducible first access.
4. Trigger an invalid one-byte write of 256. Expect focus on the value, a range explanation and unchanged totals. Correct it and execute. Check keyboard navigation through dialogs and the cache inspector.
5. Check a lesson link and downloaded architecture under both base paths. Run the earlier M5–M8 manual cases. Record any assistive technology or mobile issues before release.

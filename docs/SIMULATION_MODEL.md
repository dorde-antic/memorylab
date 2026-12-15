# Simulation model

M1 implements a serialized architectural model. Ticks are abstract units with no conversion to CPU cycles, nanoseconds or elapsed host time.

## Configuration and addresses

All base Config fields are required. Omit both cache and hierarchy for RAM-only execution. Use plain data objects. Unknown enumerable string fields are rejected.

| Field                     | Accepted values                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| addressBits               | Integer 1–4096. This implementation limit bounds exponentiation. The address space has 2^addressBits bytes. |
| capacity                  | bigint from 1 through the address space size. Physical RAM occupies [0, capacity).                          |
| readLatency, writeLatency | Nonnegative bigint ticks per request, including zero.                                                       |
| initialByte               | Integer 0–255 repeated throughout untouched RAM.                                                            |
| accessSizes               | Nonempty list of distinct supported widths from 1, 2, 4 and 8 bytes. Each must fit capacity.                |
| byteOrder                 | little places the least significant byte first. big places the most significant first.                      |
| alignment                 | natural requires address modulo size equal to zero. unaligned allows any byte start.                        |

Use parseAddress(text, bits) for decimal digits or hexadecimal digits prefixed by 0x or 0X. Leading zeros are allowed. Signs, whitespace and separators are rejected. formatAddress(address, bits, radix) produces canonical decimal by default or lowercase prefixed hexadecimal for radix 16. Both return a checked result. They check representability only. An address inside the space can still be unmapped. See [ADR 0002](decisions/0002-addresses.md).

## Execution

createSimulation returns an initialized instance and one initialized event or a diagnostic. execute accepts kind read or write, bigint address and numeric size in bytes. Writes require an unsigned bigint value less than 256^size. Reads omit value. Validate the entire half-open span [address, address + size) within RAM before dispatch. There is no wrapping, partial write, translation or sign extension.

One request returns the read value or the written value. Each write replaces only its selected bytes. Overlapping reads combine the latest bytes in configured order. Restoring a byte to initialByte removes that entry. RAM charges one configured cost regardless of size or alignment.

run accepts an array, executes in order and continues after rejected items. An invalid outer container returns one failure. An empty array returns no results. A sequence is not a transaction. The first detected error per rejected request returns ok false, a diagnostic with code, field, message and received description, and an empty events array. Diagnostic codes distinguish shape, syntax, unsupported options, range, unmapped spans and alignment. Rejections consume no IDs, ticks, storage or metrics.

## Events, time and metrics

Initialization and reset each mark sequence 0 at tick 0 with a detached configuration. Reset preserves configuration, clears sparse bytes and resets counters. Within each epoch, operation IDs and event sequences start at 1. Each accepted RAM operation returns four ordered events identified by component ram, operationId, tick and sequence.

1. started captures the request at the current tick.
2. read or write records the addressed transfer and value at that tick.
3. advanced reports the charged latency at the finishing tick, even for zero cost.
4. completed returns the result at that same finishing tick.

These records describe a synchronous operation. No intermediate state is externally observable. Equal timestamps are ordered by sequence. Retain the lifecycle markers if combining epochs. The engine keeps no history. Identical configurations and ordered inputs reproduce the same results, events and snapshots.

Reads and writes count successful requests once each. Their sum is operations. bytesRead and bytesWritten sum successful widths by kind. totalLatency is the sum of charged ticks and equals logical time because execution is serialized with no idle time. averageLatency is null before the first success, otherwise the exact unreduced ratio of totalLatency to operations. All counters are bigint.

## Snapshots and interchange

snapshot returns detached config, time, metrics and memory sorted by ascending address. Each entry contains an address and a numeric byte differing from initialByte. Executed operations are summarized by counts. Mutation of returned data cannot alter the engine or earlier captures. Storage scales with exceptional bytes. run additionally returns results proportional to the sequence length. Use execute for streaming.

Use structuredClone for lossless transfer. Raw JSON.stringify cannot encode bigint. For external JSON convert each bigint to a decimal string with a replacer, then validate by schema and restore only bigint fields. Parse address strings with parseAddress. Numeric sizes and bytes remain numbers. There is no snapshot import or persistence API in M1.

## M2 · Single cache

For address A, positive line size B in bytes and positive set count S, decode using integer arithmetic.

| Field       | Formula          |
| ----------- | ---------------- |
| Block       | floor(A / B)     |
| Byte offset | A mod B          |
| Set index   | block mod S      |
| Tag         | floor(block / S) |
| Line base   | A − offset       |

The optional cache object requires all seven fields.

| Field         | Rule                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| capacity      | Positive bigint data bytes, divisible by lineSize × ways. Metadata is excluded. Capacity may exceed RAM.                     |
| lineSize      | Integer 1–4096 bytes dividing RAM capacity exactly. This bounds temporary transfer buffers and prevents partial final lines. |
| ways          | Positive safe integer. One way is direct mapping. One set is fully associative.                                              |
| lookupLatency | Nonnegative bigint ticks per line lookup.                                                                                    |
| replacement   | lru or fifo                                                                                                                  |
| writePolicy   | write-back or write-through                                                                                                  |
| allocation    | write-allocate or no-write-allocate                                                                                          |

Set count equals capacity divided by lineSize × ways. All divisions for addresses are exact bigint integer operations. Non-power-of-two geometries use arithmetic indexing and may lack contiguous index and offset bit fields.

### State transitions

Validate the whole transfer before any lookup. Split it at line boundaries in ascending address order, even when a later fragment evicts an earlier one. One external operation may therefore cause several demand lookups. Each lookup hits exactly when a resident way in its set has the requested tag. Missing ways are invalid and cannot hit. Consume unused ways in ascending order before replacing a valid line. Each set has an oldest-first queue. Fills append the selected way after removing its prior position. LRU moves hits to the end. FIFO leaves hits in place.

Read misses and write-allocate misses fetch a full line, including for a full-line store. Evicting a dirty line first writes its bytes to (old tag × set count + set) × lineSize. No-write-allocate misses forward only the store fragment without changing residency or queue order. Resident writes update cached bytes. Write-back marks the line dirty even if the value is unchanged. Write-through forwards the fragment immediately and keeps the line clean.

snapshot().memory shows backing RAM, which can lag dirty data. snapshot().cache contains valid resident lines in set and way order, address-ordered byte arrays, replacementOrder and bigint counters. Occupancy equals line count times lineSize. hits + misses = lookups. fills count installed lines, evictions count displaced valid lines and writeBacks count dirty evictions. Reset discards all cache and RAM contents, including dirty bytes, and clears ordering and counts.

### Timing and worked traces

Cached events identify the cache as the servicing component. After started, each lookup costs lookupLatency. Eviction costs zero. A write-back or forward costs writeLatency and a fill costs readLatency, regardless of transfer size. Actions carry their starting ticks. The aggregate read or write occurs after the last action at completion. advanced summarizes the entire elapsed latency and completed closes the operation. Count the summary once. Internal transfers do not increment external operation or byte counts.

With 4-byte lines, 8 bytes of data, one way, 2-tick lookups, 7-tick reads and 11-tick writes, write byte 0 with write-allocate and write-back. Completion is at tick 9. Read byte 1 at tick 11 after a hit. Read byte 8 in the same set. The lookup ends at 13, dirty write-back ends at 24 and the fill ends at 31.

With two ways instead, read addresses 0, 4, 1, 8, 2. LRU preserves the recently reused first line and finishes in 31 ticks with two hits. FIFO evicts it and takes 38 ticks with one hit. See examples/cache.ts.

The model excludes transfer bandwidth, parallel requests, prefetching, coherence and NUMA.

## M3 · Multi-level execution

Choose one configuration mode. With neither cache nor hierarchy the engine serves RAM directly. The cache option preserves M2 events and snapshot.cache. The hierarchy option produces detailed events, snapshot.levels in traversal order and snapshot.ram. The two options are mutually exclusive.

### Connectivity and residency

hierarchy is a nonempty array. Each level includes the seven cache fields plus a unique, nonempty string id without surrounding whitespace and a next string naming its immediate successor. The final next must be the reserved name ram. The first entry receives all external operations. Links cannot skip, loop, branch or terminate early. Malformed graphs fail with an indexed field diagnostic before any execution. Use exampleHierarchy() for fresh L1, L2 and L3 example data, or supply any number of levels with your own names and costs.

Every level uses the same line size, which must divide RAM capacity. Capacities, ways, replacement and write policies can differ independently. There is no required capacity ordering. The model is non-inclusive and non-exclusive. Copies may coexist, and evicting a lower line does not invalidate upper copies. The highest resident copy is authoritative for a single external requester. Backing RAM can be stale. Reset clears all levels, RAM, queues, timing and statistics without flushing dirty data.

### Service order and writes

1. Validate the complete operation, then service each top-level fragment in ascending address order. Lookups examine one set and update the local replacement order.
2. On a read miss or ordinary allocating store miss, evict a valid victim if needed. Send a dirty victim to the next component using its original tag and set. Finish this transfer, including any deeper evictions, before requesting a fill.
3. A receiving cache treats a victim as a full-line write. A hit updates the resident line. An allocating miss installs the supplied bytes directly after any eviction and emits install. No read is needed. A bypass forwards the bytes. A write-through recipient also forwards after its update. The write-back traffic label survives both kinds of relay. An ordinary forwarded store retains normal allocation behavior even when its size equals a line.
4. A read fill fetches the entire line from the next component. A write-back cache keeps resident changes dirty locally. A write-through store reaches the next component immediately, which can retain it dirty under its own policy. A bypass never changes local replacement order.

### Traces and attribution

One external request has one operationId and one aggregate result. A level action carries its level ID, start tick, sequence and traffic. The traffic label identifies the incoming request on local actions and the outgoing request on transfers. A routing event names its target. The order is depth-first, with each child completing before the parent continues. The first level records demand lookups. Deeper levels service fill, forward or write-back traffic. The terminal ram-access records the actual read or write. Lookup and RAM service events carry their own costs. Routing, installation and eviction cost zero. The advanced event is a summary, never an additional charge.

| Snapshot field                          | Meaning                                                                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| levels[i].hits, misses, lookups         | All classified fragments at that level. Hits plus misses equals lookups.                                                                              |
| demandLookups, internalLookups          | Partition of lookups by external versus child request.                                                                                                |
| fills, evictions, writeBacks, forwards  | Lines installed including supplied victims, displaced lines, dirty victims sent, and writes relayed. A relay does not count as a second dirty victim. |
| lookupTicks                             | Local lookup costs only.                                                                                                                              |
| ram.reads, ram.writes, ram.serviceTicks | Actual terminal transfers and their combined cost.                                                                                                    |
| metrics                                 | Completed external operations, requested bytes and elapsed time. Child transfers never inflate external counts.                                       |

Total latency equals the sum of all lookupTicks plus ram.serviceTicks. Link transit and bandwidth have no separate cost. There is no concurrent service or background write-back.

### Worked traces

With lookup costs 1, 3 and 5 ticks and RAM read/write costs 11 and 17, a cold read takes 20 ticks. A subsequent hit in the second level takes 4. With one 4-byte line in each level, an allocating write to address 14 takes 20 ticks. A conflicting read at 6 then costs 45 ticks. The first cache looks up once, each deeper cache looks up twice, RAM writes the dirty victim once and reads the new line once. The total is 65 ticks across two external operations.

The three-level preset in examples/hierarchy.ts uses different illustrative costs. Nine cold reads at a 4096-byte stride take 873 ticks. Revisiting address 0 hits L2 for 5 ticks, then L1 for 1 tick. The end time is 879 ticks.

## M4 · Reading engine output

The public helper `inspectAddress(address, addressBits, cache)` validates geometry and uses the existing decoder. It returns binary and hexadecimal text, arithmetic fields and bit widths. A single set or a one-byte line takes zero bits for that field. Widths are null when no contiguous split fits. A representable address can be inspected even if execution would exceed RAM capacity.

`cacheRatios(cache)` reports local hit and miss percentages to one decimal place with exact integer rounding. An unaccessed level shows a dash. Session totals count successful demand operations. Internal transfers and split accesses can contribute several lookups to an operation.

The selected event carries its original tick. The recorded result and latency summarize the whole operation. The advanced event reports the total cost already incurred. Replay never advances the clock. The latest snapshot cannot reconstruct historical line contents. No execution or timing rules changed in M4.

## M5 · Reproducible workloads

Generators issue reads with a fixed size in bytes. Start, count, stride, slots and seed are unsigned decimal or 0x hexadecimal strings. Size is a configured numeric width. Count ranges from 0 to 4096. Both configurations must accept the start, width and parameters even at count zero. No address wraps or truncates.

- Sequential advances by size. Repeated always uses start. Strided advances by a positive byte stride, a multiple of size under natural alignment.
- Random draws with replacement from 1 through 2^32 slots. Slot i begins at start + i × size, counting from zero. The full window must fit both RAMs. Initialize x to the unsigned 32-bit seed, including zero. Before each draw set x = (1664525 × x + 1013904223) modulo 2^32. With bin = floor(2^32 / slots), redraw while x ≥ bin × slots and choose floor(x / bin). This educational generator is deterministic and can have serial correlations.
- Custom text uses one lowercase `read ADDRESS SIZE` or `write ADDRESS SIZE VALUE` per line. Separate fields with whitespace. Blank lines are ignored. All numbers accept unsigned decimal or prefixed hex. The normal alignment, range and write width rules apply. Errors identify the side and physical line. Limit input to 4096 operations and 1,048,576 UTF-16 code units. File imports also have a 1 MiB byte limit.

Spatial locality counts consecutive pairs whose byte spans touch end to start in either direction, divided by the number of consecutive pairs. Temporal locality counts operations whose starting address already appeared, divided by operations. These are trace indicators independent of line size, without a reuse time limit. For one-byte reads 0, 1, 0, 0 the counts are 2/3 adjacent pairs and 2/4 reused starts. Overlapping spans are not adjacent.

Each level divides its hits and misses by its own lookups, including split fragments and lower-level traffic. Total evictions sum displaced valid lines across all levels. Mean simulated latency divides total ticks by external operations. The display rounds to tenths. Empty workloads have zero counts and ticks, null mean and unavailable ratios (—). One operation has no spatial denominator. RAM-only runs have no cache rows. To isolate one policy, keep all other parameters identical, including initial bytes and byte order. Different settings may change read values.

The memorylab-comparison-v1 JSON report contains the original workload specification, ordered operations, locality counts and two named summaries (a and b) with full configurations, exact metrics and per-level counts and percentages. Bigints use decimal strings. The mean retains numerator and denominator. Replay uses the recorded operations directly. JSON report import is outside M5.

## M6 · Scheduling, placement and timing

Use `runNuma(spec, config, exampleNuma())` from the public entry. All M5 patterns and limits apply. The experiment starts cold. Processor IDs are unique, each processor references one node and has at least one globally unique core ID. The editor separates affinity IDs with commas. Affinity repeats in order, assigning demand i to affinity[i modulo length] starting at zero. One ID pins the workload. Repeating IDs weights the schedule. Each operation completes before the next begins.

The square costs matrix defines the nodes, starting at zero. A node may have memory without a processor. Each entry is a nonnegative safe integer added in ticks to the configured RAM read or write cost. Rows are source nodes and columns are destinations. Local means equal node IDs, regardless of cost. The source is always the core issuing the current demand, including any resulting dirty eviction. Each transfer uses its own physical address.

Page size is a positive safe integer multiple of the cache line size, or any positive safe integer for RAM alone. Page index is floor(address / pageSize) using exact integer arithmetic. A fixed node places all pages there. Interleave uses page index modulo node count. First-touch assigns the page to the source of its first RAM request for the entire run. No page migration or separate capacity limits per node apply.

Private levels range from zero through the full cache depth. The remaining suffix is shared by all cores. Reads can share private lines. If two cores touch any part of the same line and either writes, a private hierarchy rejects the whole batch before dispatch. Pin the trace or choose zero private levels for serialized shared writes. Coherence, contention, concurrency and prefetching are excluded.

The report counts local and remote RAM fragments, including fills, forwarded writes and dirty victims. A cached hit without a transfer counts neither. Uncached spans crossing pages pay one service per page fragment. Total ticks equal lookup costs plus memoryTicks. Demand records include the scheduled processor, core, source node, value, latency, cache lookups and RAM transfers in their respective service orders.

## M7 · Memory behavior

The optional topology field `mode` defaults to `standard` (M6). Select exactly one mode. Unknown modes, MESI, contention and combined mechanisms are unsupported. Each run starts empty. No mode simulates concurrent transactions or claims cycle accuracy.

### MSI

Choose `msi` with exactly one private write-back, write-allocate cache per core. The optional remaining levels are shared. M means the only valid private copy is modified, S a clean shared copy (possibly the only reader), I no copy. M excludes all other private copies. A dirty shared level can still hold newer data than RAM.

| Actor and request            | Before | After     | Ordered work                                          |
| ---------------------------- | ------ | --------- | ----------------------------------------------------- |
| Reader                       | I      | S         | Downgrade a modified peer first, then fetch           |
| Reader                       | S or M | unchanged | Local hit                                             |
| Writer                       | I      | M         | Invalidate peers, fetch the current line, apply bytes |
| Writer                       | S      | M         | Invalidate peers, then update the resident copy       |
| Writer                       | M      | M         | Local update                                          |
| Peer on another core's read  | M      | S         | Supply the full dirty line to the shared path         |
| Peer on another core's write | S or M | I         | Supply dirty data if modified, then release the way   |
| Capacity victim              | S or M | I         | Ordinary eviction, including write-back if modified   |

For each validated demand, process fragments in increasing address order. Process peers in directory insertion order before the requester. Downgrades and invalidations cost zero control ticks. A dirty intervention pays the owner's lower-level lookup and RAM costs, using the owner's node as source. The requester then pays its own service cost. A direct-to-RAM intervention therefore pays both a write and a later read. There is no direct peer forwarding, exclusive clean state, final flush or network delay beyond configured RAM costs.

Each resident private copy tracks byte offsets its core actually read or wrote since fill. An invalidation counts as false sharing if the triggering write touches none of those offsets. Otherwise it counts as overlap. Counts are per invalidated copy, not per demand. Downgrades retain the footprint. Invalidation and eviction discard it. This indicator cannot infer source-level variables or program intent.

### Blocking next-line prefetch

Choose `next-line` with at least one cache and zero private levels. If the last first-level fragment of a demand read missed, issue a single full-line read immediately after that demand for the following mapped line. Skip writes, hits and the end of RAM. A prefetch can hit, change replacement order, establish a first-touch home or evict dirty data. It never triggers another prefetch or consumes an affinity slot.

The extra read completes before the next demand. Its latency is included once in the triggering operation and the total. Prefetch ticks are a subtotal. Terminal counts include all extra transfers. There is no assumed overlap or guarantee of faster execution.

## M8 · Prediction scoring

Both sides start cold with the same ordered custom demands. Grading compares the chosen metric as exact integers across the complete trace. A and B mean the side with fewer ticks, evictions, remote RAM requests or false sharing invalidations. Equal values require Tie. Invalid or empty exercises have no grade. The first 32 operations are available for synchronized inspection. Comparison events come from deterministic cold replay. Routed evidence comes from demand records, including interventions and prefetches. Timing and ownership rules are unchanged.

## M9 · Transfer representation

External operations still accept only the configured byte widths. Internal line payloads larger than eight bytes use two hexadecimal digits per byte and exact bigint conversion. Leading zeroes are restored to the requested width. A zero payload can be unpacked into zeroes directly. When the sparse store is empty and initialByte is zero, reads return zero at the same configured read latency. Neither optimization changes service order, counters or ticks.

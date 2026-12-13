# Simulation model

M1 implements a serialized architectural model. Ticks are abstract units with no conversion to CPU cycles, nanoseconds or elapsed host time.

## Configuration and addresses

All base Config fields are required. Omit cache for RAM-only execution. Use plain data objects. Unknown enumerable string fields are rejected.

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

# Simulation model

M1 implements a serialized architectural model. Ticks are abstract units with no conversion to CPU cycles, nanoseconds or elapsed host time.

## Configuration and addresses

All Config fields are required. Use plain data objects. Unknown enumerable string fields are rejected.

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

## M2 and M3 design — caches and hierarchies

For address A, positive line size B in bytes and positive set count S, decode using integer arithmetic.

| Field       | Formula          |
| ----------- | ---------------- |
| Block       | floor(A / B)     |
| Byte offset | A mod B          |
| Set index   | block mod S      |
| Tag         | floor(block / S) |
| Line base   | A − offset       |

Require data capacity to equal B × S × ways with positive integral ways. One way gives direct mapping and one set gives full associativity. Only display contiguous index and offset bit fields when their sizes permit that decomposition. Validate incomplete final lines or explicitly define their behavior before supporting them.

- Start with invalid, clean lines. A lookup hits exactly when a valid way in the selected set matches the tag. A miss may trigger a fill. Prefer an invalid way before selecting a valid victim via the configured policy. Track replacement state separately per instance and set, documenting updates on hits, fills and invalidations and deterministic tie breaking.
- Read misses fetch the line from the next component. On a write miss, write-allocate fills before updating, while no-write-allocate forwards without installing. On resident writes, write-through propagates the change downstream and write-back marks the line dirty. Write a dirty victim back using its **old** tag and set before reuse. Reject unsupported policy combinations.
- Define connectivity, inclusion rules, transfer costs and supported line sizes before enabling multi-level execution. Charge each serialized lookup, transfer and lower-level service once. Nested durations already included in a parent request must never be added again to its elapsed time.
- Classify each demand lookup at each level once. Hits plus misses equal classified demand lookups at that level. Divide each by that same count for its ratio, leaving both unavailable at zero. Track internal fills and write-backs separately from external requests. Count an eviction only when displacing a valid line. Occupancy cannot exceed configured capacity.

These rules omit speculative accesses, overlapping requests, bandwidth limits, DRAM scheduling, contention, coherence and NUMA effects. Any later model introducing these behaviors must update the timing and consistency rules and add independently calculated traces before claiming support.

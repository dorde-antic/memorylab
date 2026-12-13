# 0004 · Optional cache over RAM

**Status** Accepted for M2.

**Context** A demand can span several lines that compete for a single way. Dirty resident bytes can differ from RAM. Existing callers require stable uncached traces.

**Decision** Validate the entire demand first and process fragments in address order. Materialize valid ways only. Use independent replacement queues per set. Report sparse backing memory and cache state separately. Return action costs and derive elapsed time from their sum.

**Alternatives considered** Rejecting split accesses would remove legal M1 operations. Preloading all sets would tie host allocation to simulated capacity. Merging dirty lines into the RAM snapshot would hide write-back behavior.

**Consequences** One demand can cause multiple misses and evictions. RAM transfers cost one configured service per fill, write-back or forwarded fragment regardless of size. Associativity affects host lookup cost. This model excludes overlap and coherence.

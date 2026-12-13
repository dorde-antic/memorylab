# 0005 · Serialized cache hierarchy

**Status** Accepted for M3.

**Context** A miss can issue several nested transfers before its requested data is available. The caller needs a single elapsed time, enough information to explain each cost, and stable M1 and M2 results.

**Decision** Accept a nonempty ordered chain of named levels with explicit next links terminating at RAM. Check every link before building independent instances of the same cache stage. A stage yields when it needs a child transfer. An iterative driver resumes the parent after the child returns. Use a single logical clock and charge lookup and RAM actions only. All levels share one line size. Copies may coexist and evictions do not invalidate upper levels.

**Alternatives considered** Recursive calls are simpler for short chains but tie depth to the host call stack. Summing parent and child durations double counts service. Mixed line sizes require explicit merge and split rules for dirty victims. Strict inclusion needs back-invalidations.

**Consequences** There is no preset depth limit. Host resources and trace length bound practical simulations. A full dirty payload stays identifiable across bypass and write-through relays, allowing downstream allocation without an obsolete read. Resident upper data may be newer than RAM. Only top-level access is exposed. Multicore coherence and arbitrary graphs remain outside this model.

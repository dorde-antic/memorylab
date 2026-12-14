# 0010 · Share lesson inputs and recompute evidence

Accepted for M8.

Keep teaching content separate from the simulation. Use exact engine counters for grading. Run the existing M5 comparison on a single trace or execute both routing presets through M6/M7. For ordinary comparisons, replay at most the first 32 operations in cold instances to obtain event descriptions without changing M5 export or retaining unbounded history. Routed reports already contain per-demand records.

Use a versioned URL fragment to share input data, including decimal strings for bigint fields. Reject malformed, oversized or incompatible data before changing lesson inputs. Loading a link performs validation only. A deliberate prediction starts execution. Avoid persistent progress, hosted storage and untrusted result data.

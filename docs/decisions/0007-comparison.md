# 0007 · Compare cold runs and replay on demand

Accepted in M5.

Comparing a live, potentially warm hierarchy with a new one would confound policy changes with prior state. Generate and validate against both architectures before execution. Use the same ordered demands for both cold engines, even when their line sizes split the demands differently. Keep locality independent of cache geometry. Export input text or generator parameters alongside canonical operations, exact counters and both configurations.

Retaining full histories for both sides scales with workload length and hierarchy depth. Instead, rerun the chosen side on inspection with bounded recording retention. This trades an additional deterministic run for lower retained memory. Execution remains synchronous with a 4096-operation limit. Wide lines and deep hierarchies can still make a run expensive. There is no host timing or worker scheduling in the model.

# 0009 · Serialized MSI and blocking next-line fetch

Selected for M7 before implementation.

Use an opt-in directory MSI protocol with exactly one private write-back, write-allocate level per core. The rest of the hierarchy is shared. A dirty peer supplies a full write-back to the shared path before the requester proceeds. Protocol messages cost zero ticks. Existing lookup and terminal costs apply. Track actual demand byte ranges during each residency to classify invalidations. MSI avoids an exclusive clean state and silent upgrades. Multiple private levels would need additional inclusion and intervention rules.

Offer a separate blocking next-line read after a demand read miss in a fully shared hierarchy. This exposes pollution and extra service without assuming useful overlap. Do not combine prefetch with MSI. Reject unsupported modes including MESI and contention. The serial scheduler has no simultaneous arrivals or resource arbitration from which to derive contention delays. Neither model claims cycle accuracy. Preserve the M6 safety check in ordinary runs.

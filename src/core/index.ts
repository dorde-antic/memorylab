export type * from "./contracts.ts";
export { createSimulation, type Initialization } from "./simulation.ts";
export { validateConfig, parseAddress, formatAddress } from "./validation.ts";
export { exampleHierarchy } from "./presets.ts";
export { inspectAddress, cacheRatios } from "./inspection.ts";
export { prepareWorkload, type WorkloadSpec } from "./workload.ts";
export {
  compareWorkload,
  exportComparison,
  type RunSummary,
  type Comparison,
} from "./comparison.ts";
export { exampleNuma, type NumaTopology } from "./numa-topology.ts";
export { prepareNuma, runNuma, type NumaReport } from "./numa.ts";

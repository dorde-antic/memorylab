import type { CacheConfig, CacheLevel } from "./contracts.ts";

// Illustrative data only. Callers may edit the returned list before validation.
export function exampleHierarchy(): CacheLevel[] {
  const common: Pick<
    CacheConfig,
    "lineSize" | "replacement" | "allocation" | "writePolicy"
  > = {
    lineSize: 64,
    replacement: "lru",
    allocation: "write-allocate",
    writePolicy: "write-back",
  };
  return [
    {
      ...common,
      id: "L1",
      next: "L2",
      capacity: 32768n,
      ways: 8,
      lookupLatency: 1n,
    },
    {
      ...common,
      id: "L2",
      next: "L3",
      capacity: 524288n,
      ways: 8,
      lookupLatency: 4n,
    },
    {
      ...common,
      id: "L3",
      next: "ram",
      capacity: 8388608n,
      ways: 16,
      lookupLatency: 12n,
    },
  ];
}

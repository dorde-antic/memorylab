import type { CacheConfig } from "./contracts.ts";

// The first entry is the next victim. Only valid ways enter the queue.
export function replacementOrder(policy: CacheConfig["replacement"]) {
  const ways: number[] = [];
  function newest(way: number) {
    const index = ways.indexOf(way);
    if (index >= 0) ways.splice(index, 1);
    ways.push(way);
  }
  return {
    hit: policy === "lru" ? newest : () => {},
    fill: newest,
    remove(way: number) {
      const index = ways.indexOf(way);
      if (index >= 0) ways.splice(index, 1);
    },
    victim() {
      const first = ways[0];
      if (first === undefined) throw Error("Cannot evict from an empty set");
      return first;
    },
    snapshot: () => [...ways],
  };
}

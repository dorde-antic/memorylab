import { expect, it } from "vitest";
import {
  inspectAddress,
  cacheRatios,
  type CacheConfig,
  type CacheSnapshot,
} from "./index.ts";

const cache: CacheConfig = {
  lineSize: 4,
  capacity: 64n,
  ways: 2,
  lookupLatency: 1n,
  writePolicy: "write-through",
  allocation: "write-allocate",
  replacement: "lru",
};
it("partitions an address at a named level and preserves leading binary zeroes", () => {
  const level = { ...cache, id: "front", next: "ram" };
  expect(inspectAddress(0x56n, 8, level)).toEqual({
    hex: "0x56",
    binary: "01010110",
    sets: 8n,
    tag: 2n,
    set: 5n,
    offset: 2,
    base: 0x54n,
    widths: { tag: 3, set: 3, offset: 2 },
  });
});
it("uses no set or offset bits for a fully associative byte cache", () => {
  expect(
    inspectAddress(0n, 8, { ...cache, ways: 64, lineSize: 1 }),
  ).toMatchObject({
    widths: { tag: 8, set: 0, offset: 0 },
    sets: 1n,
    binary: "00000000",
    hex: "0x0",
  });
});
it("permits a zero-bit tag", () => {
  expect(inspectAddress(31n, 5, cache)).toMatchObject({
    widths: { tag: 0, set: 3, offset: 2 },
    tag: 0n,
    set: 7n,
    offset: 3,
  });
});
it("reports arithmetic fields without manufacturing contiguous bit slices", () => {
  expect(
    inspectAddress(41n, 8, { ...cache, lineSize: 3, capacity: 30n }),
  ).toMatchObject({
    sets: 5n,
    tag: 2n,
    set: 3n,
    offset: 2,
    base: 39n,
    widths: null,
  });
});
it.each([
  { capacity: 48n },
  { lineSize: 3, capacity: 24n },
  { capacity: 1024n },
])("omits unsupported field widths for %o", (change) => {
  expect(inspectAddress(7n, 8, { ...cache, ...change }).widths).toBeNull();
});
it("keeps huge tags exact", () => {
  expect(inspectAddress(0xffffffffffffffffn, 64, cache)).toMatchObject({
    hex: "0xffffffffffffffff",
    binary: "1".repeat(64),
    tag: 0x7ffffffffffffffn,
    base: 0xfffffffffffffffcn,
    set: 7n,
    offset: 3,
    widths: { tag: 59, set: 3, offset: 2 },
  });
});
it.each([
  [-1n, 8],
  [256n, 8],
  [1n, 0],
  [1n, 4097],
  [0n, 2.5],
] as const)(
  "rejects invalid addresses or bit counts %s %s",
  (address, bits) => {
    expect(() => inspectAddress(address, bits, cache)).toThrow(RangeError);
  },
);
it.each([{ lineSize: 0 }, { ways: -1 }, { capacity: 13n }, { capacity: 0n }])(
  "rejects invalid geometry %o",
  (change) => {
    expect(() => inspectAddress(1n, 8, { ...cache, ...change })).toThrow(
      RangeError,
    );
  },
);

const empty: CacheSnapshot = {
  hits: 0n,
  misses: 0n,
  lookups: 0n,
  evictions: 0n,
  fills: 0n,
  writeBacks: 0n,
  lines: [],
  replacementOrder: [],
};
it.each([
  [0n, 0n, "—", "—"],
  [0n, 1n, "0.0%", "100.0%"],
  [1n, 0n, "100.0%", "0.0%"],
  [1n, 2n, "33.3%", "66.7%"],
  [1n, 15n, "6.3%", "93.8%"],
  [999999999999999999n, 15000000000000000001n, "6.2%", "93.8%"],
] as const)(
  "rounds %s hits and %s misses exactly",
  (hits, misses, hit, miss) => {
    expect(
      cacheRatios({ ...empty, hits, misses, lookups: hits + misses }),
    ).toEqual({ hit, miss });
  },
);
it.each([
  { hits: 1n },
  { hits: -1n, misses: 1n },
  { misses: -2n, lookups: -2n },
])("rejects inconsistent counters %o", (change) => {
  expect(() => cacheRatios({ ...empty, ...change })).toThrow(RangeError);
});

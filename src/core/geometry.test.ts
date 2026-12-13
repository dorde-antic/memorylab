import { expect, it } from "vitest";
import type { CacheConfig } from "./contracts.ts";
import { validateCache, decodeAddress } from "./geometry.ts";

const cache: CacheConfig = {
  lineSize: 3,
  ways: 2,
  capacity: 30n,
  lookupLatency: 0n,
  replacement: "lru",
  writePolicy: "write-back",
  allocation: "write-allocate",
};

it.each([null, undefined, 42, [], new Map()])(
  "rejects malformed cache object %j",
  (input) => {
    expect(validateCache(input, 90n)).toMatchObject({
      ok: false,
      diagnostic: { code: "shape", field: "cache" },
    });
  },
);
it.each([
  ["lineSize", 0],
  ["lineSize", 1.5],
  ["lineSize", 4097],
  ["lineSize", 3n],
  ["ways", 0],
  ["ways", 1.1],
  ["ways", Number.MAX_SAFE_INTEGER + 1],
  ["ways", 2n],
  ["capacity", 0n],
  ["capacity", -6n],
  ["capacity", 31n],
  ["capacity", 3n],
  ["capacity", 30],
  ["lookupLatency", -1n],
  ["lookupLatency", 0],
  ["replacement", "random"],
  ["writePolicy", "through"],
  ["allocation", undefined],
  ["unknown", true],
] as const)("rejects cache.%s = %s", (key, value) => {
  expect(validateCache({ ...cache, [key]: value }, 90n)).toMatchObject({
    ok: false,
    diagnostic: { field: "cache." + key },
  });
});
it("rejects a partial final RAM line", () => {
  expect(validateCache(cache, 91n)).toMatchObject({
    ok: false,
    diagnostic: { field: "cache.lineSize" },
  });
});
it("copies a non-binary geometry even when the cache exceeds RAM", () => {
  const result = validateCache(cache, 9n);
  expect(result).toEqual({ ok: true, value: cache });
  if (result.ok) expect(result.value).not.toBe(cache);
});
it("accepts the largest line and alternative policies", () => {
  const large = {
    ...cache,
    lineSize: 4096,
    capacity: 8192n,
    replacement: "fifo",
    allocation: "no-write-allocate",
    writePolicy: "write-through",
  };
  expect(validateCache(large, 8192n)).toEqual({ ok: true, value: large });
});
it.each([
  [0n, 0n, 0n, 0, 0n],
  [2n, 0n, 0n, 2, 0n],
  [3n, 1n, 0n, 0, 3n],
  [14n, 4n, 0n, 2, 12n],
  [15n, 0n, 1n, 0, 15n],
  [89n, 4n, 5n, 2, 87n],
] as const)(
  "decodes byte %s with 5 sets and 3-byte lines",
  (address, set, tag, offset, base) => {
    expect(decodeAddress(address, cache)).toEqual({ set, tag, offset, base });
  },
);
it("preserves high tags and the least significant address bits", () => {
  expect(
    decodeAddress(0xffffffffffffffffn, {
      ...cache,
      lineSize: 4,
      ways: 1,
      capacity: 16n,
    }),
  ).toEqual({
    set: 3n,
    tag: 0xfffffffffffffffn,
    offset: 3,
    base: 0xfffffffffffffffcn,
  });
});
it("preserves set indices beyond Number precision", () => {
  expect(
    decodeAddress(0x20000000000001n, {
      ...cache,
      lineSize: 1,
      ways: 1,
      capacity: 0x40000000000000n,
    }),
  ).toEqual({
    set: 0x20000000000001n,
    tag: 0n,
    base: 0x20000000000001n,
    offset: 0,
  });
});
it("maps every block to set zero under full associativity", () => {
  expect(decodeAddress(23n, { ...cache, ways: 10 })).toEqual({
    set: 0n,
    tag: 7n,
    offset: 2,
    base: 21n,
  });
});

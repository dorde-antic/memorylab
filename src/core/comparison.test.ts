import { it, expect } from "vitest";
import {
  compareWorkload,
  exportComparison,
  type Config,
  type WorkloadSpec,
} from "./index.ts";

const ram: Config = {
  addressBits: 64,
  capacity: 1n << 64n,
  accessSizes: [1, 2, 8],
  alignment: "unaligned",
  initialByte: 0,
  byteOrder: "little",
  readLatency: 7n,
  writeLatency: 11n,
};
const cache = {
  capacity: 8n,
  lineSize: 4,
  ways: 2,
  lookupLatency: 2n,
  replacement: "lru",
  allocation: "write-allocate",
  writePolicy: "write-back",
} as const;
const a = { ...ram, cache };
const b = { ...ram, cache: { ...cache, replacement: "fifo" as const } };
function compare(spec: WorkloadSpec, first: Config = a, second: Config = b) {
  const result = compareWorkload(spec, first, second);
  if (!result.ok) throw Error(result.diagnostic.message);
  return result.value;
}
const conflict = {
  kind: "custom",
  text: "read 0 1\nread 4 1\nread 1 1\nread 8 1\nread 2 1",
} as const;
it("reconciles independent LRU and FIFO costs in either order", () => {
  const r = compare(conflict);
  expect(r.a.metrics.averageLatency).toEqual({
    numerator: 31n,
    denominator: 5n,
  });
  expect(r.b.metrics.totalLatency).toBe(38n);
  expect(r.a.levels[0]).toMatchObject({
    hits: 2n,
    misses: 3n,
    ratios: { hit: "40.0%", miss: "60.0%" },
    evictions: 1n,
  });
  expect(r.b.evictions).toBe(2n);
  expect(compare(conflict, b, a)).toEqual({ ...r, a: r.b, b: r.a });
});
it("counts adjacent byte spans in either direction and nonconsecutive temporal reuse", () => {
  const r = compare({
    kind: "custom",
    text: "write 0 2 255\nread 2 1\nread 0 2\nread 1 2\nread 1 1",
  });
  expect(r.locality).toEqual({
    adjacent: 2,
    pairs: 4,
    reused: 2,
    distinctStarts: 3,
  });
});
it("keeps split lookups and lower-level traffic separate from demand time", () => {
  const tiny = { ...cache, capacity: 4n, ways: 1 };
  const config = {
    ...ram,
    hierarchy: [
      { ...tiny, id: "top", next: "last" },
      { ...tiny, id: "last", next: "ram" },
    ],
  };
  const r = compare({ kind: "custom", text: "write 3 2 0xabcd" }, config, ram);
  expect(r.a.levels).toMatchObject([
    { lookups: 2n, misses: 2n },
    { lookups: 3n, hits: 1n },
  ]);
  expect(r.a.evictions).toBe(2n);
  expect(r.a.metrics.averageLatency).toEqual({
    numerator: 35n,
    denominator: 1n,
  });
  expect(r.b.levels).toEqual([]);
  expect(r.b.metrics.totalLatency).toBe(11n);
});
it("exports detached inputs and exact results above 2^53", () => {
  const spec = {
    kind: "random",
    start: "9007199254740993",
    size: 1,
    count: "1",
    slots: "1",
    seed: "0",
  } as const;
  const config = { ...a, cache: { ...cache, ways: 2 } };
  const r = compare({ ...spec }, config, config);
  config.cache.ways = 1;
  expect(r.a).toEqual(r.b);
  expect(r.a.config).not.toBe(r.b.config);
  const json = JSON.parse(exportComparison(r));
  expect(json.workload).toEqual(spec);
  expect(json.operations[0].address).toBe(spec.start);
  expect(json.a.config.cache.ways).toBe(2);
  expect(json.b.metrics.averageLatency).toEqual({
    numerator: "9",
    denominator: "1",
  });
  expect(exportComparison(compare(spec))).toBe(exportComparison(compare(spec)));
});
it("defines empty cold reports and unavailable ratios", () => {
  const r = compare({ kind: "custom", text: "" });
  expect(r.a.metrics.averageLatency).toBeNull();
  expect(r.a.levels[0]?.ratios).toEqual({ hit: "—", miss: "—" });
  expect(r.locality).toEqual({
    adjacent: 0,
    pairs: 0,
    reused: 0,
    distinctStarts: 0,
  });
  expect(r.a.evictions).toBe(0n);
});
it("rejects incompatible widths, malformed inputs and invalid architecture without partial reports", () => {
  expect(
    compareWorkload(conflict, a, { ...ram, accessSizes: [2] }),
  ).toMatchObject({ ok: false, diagnostic: { field: "B.line 1.size" } });
  expect(
    compareWorkload({ kind: "custom", text: "read 1 1\nwrite 1 1 300" }, a, b),
  ).toMatchObject({ ok: false, diagnostic: { field: "A.line 2.value" } });
  expect(compareWorkload(conflict, a, { ...ram, capacity: 0n })).toMatchObject({
    ok: false,
    diagnostic: { field: "B.capacity" },
  });
});
it("checks the entire random window on both sides even when draws happen to fit", () => {
  const small = { ...ram, capacity: 8n };
  const spec = {
    kind: "random",
    count: "1",
    start: "0",
    slots: "16",
    seed: "0",
    size: 1,
  } as const;
  expect(compareWorkload(spec, ram, small)).toMatchObject({
    ok: false,
    diagnostic: { field: "B.slots" },
  });
  expect(compareWorkload(spec, small, ram)).toMatchObject({
    ok: false,
    diagnostic: { field: "A.slots" },
  });
});

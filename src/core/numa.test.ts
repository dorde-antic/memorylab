import { it, expect } from "vitest";
import {
  runNuma,
  exampleNuma,
  type Config,
  type WorkloadSpec,
} from "./index.ts";
const ram: Config = {
  capacity: 256n,
  addressBits: 8,
  byteOrder: "little",
  alignment: "unaligned",
  initialByte: 0,
  accessSizes: [1, 2],
  readLatency: 10n,
  writeLatency: 20n,
};
const cache = {
  capacity: 4n,
  ways: 1,
  lineSize: 4,
  lookupLatency: 1n,
  replacement: "fifo",
  allocation: "write-allocate",
  writePolicy: "write-back",
} as const;
const one = { ...ram, cache };
const two = {
  ...ram,
  hierarchy: [
    { ...cache, id: "A", next: "B" },
    { ...cache, id: "B", lookupLatency: 3n, next: "ram" },
  ],
};
const t = {
  ...exampleNuma(),
  pageSize: 4,
  costs: [
    [2, 13],
    [27, 4],
  ],
};
const repeat = { kind: "repeated", start: "0", count: "3", size: 1 } as const;
function run(settings: unknown = t, c: Config = ram, s: WorkloadSpec = repeat) {
  const r = runNuma(s, c, settings);
  if (!r.ok) throw Error(r.diagnostic.message);
  return r.value;
}
it("charges directed costs, preserves first touch and restarts the affinity cycle", () => {
  const r = run();
  expect(r.demands.map((d) => [d.core, d.latency])).toEqual([
    ["C0", 12n],
    ["C2", 37n],
    ["C0", 12n],
  ]);
  expect(r).toMatchObject({
    local: 2,
    remote: 1,
    totalLatency: 61n,
    memoryTicks: 61n,
  });
  expect(run({ ...t, placement: 1 }).totalLatency).toBe(60n);
  expect(run({ ...t, affinity: ["C2", "C0"] }).totalLatency).toBe(51n);
  expect(run({ ...t, affinity: ["C1"] }).totalLatency).toBe(36n);
  expect(run()).toEqual(r);
});
it("routes interleaved pages by their exact index and splits uncached writes", () => {
  const r = run({ ...t, placement: "interleave" }, ram, {
    kind: "custom",
    text: "write 3 2 0x1234\nread 3 2",
  });
  expect(r.demands[0]?.transfers).toMatchObject([
    { destination: 0, size: 1, latency: 22n },
    { destination: 1, size: 1, latency: 33n },
  ]);
  expect(r.demands[1]?.value).toBe(0x1234n);
  expect(r).toMatchObject({ local: 2, remote: 2, totalLatency: 106n });
});
it("distinguishes per-core hits, shared hits and actual RAM requests", () => {
  const r = run({ ...t, privateLevels: 1 }, two);
  expect(r.demands.map((d) => d.latency)).toEqual([16n, 4n, 1n]);
  expect(r.demands[1]?.lookups).toEqual([
    { level: "A", shared: false, hit: false },
    { level: "B", shared: true, hit: true },
  ]);
  expect(r).toMatchObject({ remote: 0, local: 1, memoryTicks: 12n });
  expect(run({ ...t, privateLevels: 2 }, two).totalLatency).toBe(58n);
  expect(run(t, two).totalLatency).toBe(18n);
  expect(
    run({ ...t, privateLevels: 1, affinity: ["C0", "C1"] }, one).local,
  ).toBe(2);
});
it("routes a shared dirty victim to its original home from the evicting core", () => {
  const r = run(t, one, {
    kind: "custom",
    text: "write 0 1 77\nread 4 1\nread 0 1",
  });
  expect(r.demands[1]?.transfers).toMatchObject([
    { kind: "write", address: 0n, destination: 0, latency: 47n },
    { kind: "read", address: 4n, destination: 1, latency: 14n },
  ]);
  expect(r.demands[2]?.value).toBe(77n);
  expect(r.totalLatency).toBe(88n);
});
it("preflights false sharing in either order and all fragments", () => {
  for (const text of [
    "read 4 1\nwrite 3 2 0",
    "write 3 2 0\nread 7 1",
    "read 0 1\nread 1 1\nwrite 0 1 1",
  ]) {
    expect(
      runNuma({ kind: "custom", text }, one, { ...t, privateLevels: 1 }),
    ).toMatchObject({ ok: false, diagnostic: { code: "unsupported" } });
  }
  const spec = { kind: "custom", text: "write 0 1 99\nread 0 1" } as const;
  expect(run(t, one, spec).demands[1]?.value).toBe(99n);
  expect(
    run({ ...t, privateLevels: 1, affinity: ["C0"] }, one, spec).demands[1]
      ?.value,
  ).toBe(99n);
});
it("supports one node, detached reports and empty traces", () => {
  const single = {
    ...t,
    processors: [t.processors[0]!],
    costs: [[0]],
    affinity: ["C0"],
  };
  const r = run(single);
  single.costs[0]![0] = 100;
  expect(r.topology.costs).toEqual([[0]]);
  expect(r.totalLatency).toBe(30n);
  expect(run(t, one, { ...repeat, count: "0" })).toMatchObject({
    demands: [],
    local: 0,
    remote: 0,
    totalLatency: 0n,
  });
});
it.each([
  [{ processors: [] }, "processors"],
  [{ processors: [{ id: "X", node: 2, cores: ["C0"] }] }, "processors[0].node"],
  [{ processors: [t.processors[0], t.processors[0]] }, "processors[1].id"],
  [
    { processors: [{ id: "X", node: 0, cores: ["X", "X"] }] },
    "processors[0].cores[1]",
  ],
  [{ costs: [[1], [2]] }, "costs[0]"],
  [
    {
      costs: [
        [1, 0],
        [1, -1],
      ],
    },
    "costs[1][1]",
  ],
  [{ affinity: [] }, "affinity"],
  [{ affinity: ["missing"] }, "affinity[0]"],
  [{ placement: 2 }, "placement"],
  [{ privateLevels: 2 }, "privateLevels"],
  [{ pageSize: 6 }, "pageSize"],
  [{ fake: 1 }, "fake"],
] as const)("rejects %o", (patch, field) =>
  expect(runNuma(repeat, one, { ...t, ...patch })).toMatchObject({
    ok: false,
    diagnostic: { field },
  }),
);
it("interleaves exact pages beyond Number precision", () => {
  const r = run(
    { ...t, placement: "interleave", pageSize: 1 },
    { ...ram, addressBits: 64, capacity: 1n << 64n },
    { ...repeat, count: "1", start: "9007199254740993" },
  );
  expect(r.demands[0]?.transfers[0]?.destination).toBe(1);
});
it("uses the original M5 workload diagnostics before any routing", () => {
  expect(runNuma({ ...repeat, count: "4097" }, ram, t)).toMatchObject({
    ok: false,
    diagnostic: { field: "count" },
  });
  expect(runNuma(repeat, { ...ram, capacity: 0n }, t)).toMatchObject({
    ok: false,
    diagnostic: { field: "capacity" },
  });
});

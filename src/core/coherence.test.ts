import { directory } from "./coherence.ts";
import { expect, it } from "vitest";
import {
  runNuma,
  exampleNuma,
  type Config,
  type CacheConfig,
} from "./index.ts";
const cache: CacheConfig = {
  lineSize: 4,
  capacity: 8n,
  ways: 2,
  lookupLatency: 1n,
  writePolicy: "write-back",
  allocation: "write-allocate",
  replacement: "lru",
};
const ram: Config = {
  capacity: 64n,
  addressBits: 6,
  alignment: "unaligned",
  accessSizes: [1, 2, 4],
  initialByte: 0,
  byteOrder: "little",
  readLatency: 10n,
  writeLatency: 20n,
};
const single = { ...ram, cache };
const two = {
  ...ram,
  hierarchy: [
    { ...cache, id: "L1", next: "L2" },
    { ...cache, id: "L2", next: "ram", lookupLatency: 3n },
  ],
};
const msi = { ...exampleNuma(), mode: "msi", privateLevels: 1 };
const next = { ...exampleNuma(), mode: "next-line", affinity: ["C0"] };
function run(text: string, config: Config = single, settings = msi) {
  const r = runNuma({ kind: "custom", text }, config, settings);
  if (!r.ok) throw Error(r.diagnostic.message);
  return r.value;
}
it("flushes a modified owner before a remote read, then upgrades a sharer", () => {
  const r = run("write 0 1 77\nread 0 1\nwrite 0 1 99\nread 0 1");
  expect(r.demands.map((d) => d.value)).toEqual([77n, 77n, 99n, 99n]);
  expect(r.demands.map((d) => d.latency)).toEqual([11n, 91n, 1n, 91n]);
  expect(r.demands[1]?.transfers).toMatchObject([
    { source: 0, kind: "write", extra: "intervention", latency: 20n },
    { source: 1, kind: "read", latency: 70n },
  ]);
  expect(r.demands[1]?.transitions).toMatchObject([
    { from: "M", to: "S" },
    { from: "I", to: "S" },
  ]);
  expect(r.demands[2]?.transitions).toMatchObject([
    { from: "S", to: "I", sharing: "overlap" },
    { from: "S", to: "M" },
  ]);
  expect(r).toMatchObject({ invalidations: 1, falseSharing: 0 });
});
it("reports disjoint and overlapping writes separately, preserving all dirty bytes", () => {
  const r = run("write 0 1 17\nwrite 1 1 34\nwrite 1 1 51\nread 0 2", two);
  expect(r.demands[3]?.value).toBe(0x3311n);
  expect(r).toMatchObject({
    invalidations: 2,
    falseSharing: 1,
    local: 1,
    remote: 0,
  });
  expect(r.demands[1]?.transitions).toMatchObject([
    { from: "M", to: "I", sharing: "false" },
    { from: "I", to: "M" },
  ]);
  expect(r.demands[1]?.latency).toBe(7n);
  expect(r.demands[1]?.lookups).toMatchObject([
    { level: "L2", extra: "intervention" },
    { level: "L1", hit: false },
    { level: "L2", hit: true },
  ]);
});
it("invalidates all sharers and retains M on a local read", () => {
  const r = run("read 0 1\nread 1 1\nwrite 0 1 42\nread 1 1", single, {
    ...msi,
    affinity: ["C0", "C1", "C2", "C2"],
  });
  expect(r).toMatchObject({ invalidations: 2, falseSharing: 1 });
  expect(r.demands[3]?.transitions).toMatchObject([{ from: "M", to: "M" }]);
});
it.each(["fifo", "lru"] as const)(
  "reuses invalidated ways before valid %s victims",
  (replacement) => {
    const r = run(
      "read 0 1\nread 4 1\nwrite 0 1 8\nread 8 1\nread 4 1",
      { ...ram, cache: { ...cache, replacement } },
      { ...msi, affinity: ["C0", "C0", "C1", "C0", "C0"] },
    );
    expect(r.demands[3]?.transitions).toHaveLength(1);
    expect(r.demands[4]?.latency).toBe(1n);
  },
);
it("forgets dirty evictions and restores a victim from memory", () => {
  const r = run(
    "write 0 1 7\nread 4 1\nread 0 1",
    { ...ram, cache: { ...cache, ways: 1, capacity: 4n } },
    { ...msi, affinity: ["C0", "C0", "C2"] },
  );
  expect(r.demands[1]?.transitions[0]).toMatchObject({
    cause: "evict",
    from: "M",
    to: "I",
  });
  expect(r.demands[2]?.value).toBe(7n);
  expect(r.demands[2]?.transitions).toHaveLength(1);
});
it.each(["little", "big"] as const)(
  "agrees with a byte oracle for split %s requests and preserves ownership",
  (byteOrder) => {
    const data = new DataView(new ArrayBuffer(64));
    const expected: bigint[] = [];
    const text = Array.from({ length: 300 }, (_, i) => {
      const a = (i * 17 + (i % 7)) % 61;
      const value = i * 1234567;
      if (i % 3 === 0) data.setUint32(a, value, byteOrder === "little");
      expected.push(BigInt(data.getUint32(a, byteOrder === "little")));
      return i % 3 === 0 ? `write ${a} 4 ${value}` : `read ${a} 4`;
    }).join("\n");
    const settings = { ...msi, affinity: ["C0", "C1", "C2", "C3"] };
    const config = { ...two, byteOrder };
    const r = run(text, config, settings);
    expect(r.demands.map((d) => d.value)).toEqual(expected);
    const states = new Map<bigint, Map<string, string>>();
    for (const demand of r.demands)
      for (const e of demand.transitions) {
        const copies = states.get(e.base) ?? new Map<string, string>();
        expect(copies.get(e.core) ?? "I").toBe(e.from);
        if (e.to === "I") copies.delete(e.core);
        else copies.set(e.core, e.to);
        if ([...copies.values()].includes("M")) expect(copies.size).toBe(1);
        states.set(e.base, copies);
      }
    expect(run(text, config, settings)).toEqual(r);
  },
);
it("orders a blocking prefetch after a miss, never recurses and suppresses on hits", () => {
  const r = run("read 0 1\nread 4 1\nread 60 1", single, next);
  expect(r.demands.map((d) => d.latency)).toEqual([22n, 1n, 11n]);
  expect(r.demands[0]?.transfers).toMatchObject([
    { address: 0n },
    { address: 4n, extra: "prefetch" },
  ]);
  expect(r).toMatchObject({
    prefetches: 1,
    prefetchTicks: 11n,
    totalLatency: 34n,
    memoryTicks: 30n,
  });
});
it("charges dirty pollution and excludes write triggers", () => {
  const r = run("write 0 1 7\nread 4 1\nread 0 1", single, next);
  expect(r.demands[0]?.prefetch).toBeUndefined();
  expect(r.demands[1]?.prefetch?.latency).toBe(31n);
  expect(r.demands[2]?.value).toBe(7n);
});
it("prefetches only after the last fragment and charges remote placement", () => {
  const r = run("read 3 2", single, {
    ...next,
    pageSize: 4,
    placement: "interleave",
  });
  expect(r.demands[0]?.prefetch?.address).toBe(8n);
  expect(r).toMatchObject({ local: 2, remote: 1, totalLatency: 73n });
});
it.each([
  [single, { ...msi, mode: "mesi" }, "mode"],
  [single, { ...msi, mode: "contention" }, "mode"],
  [single, { ...msi, mode: "msi+next-line" }, "mode"],
  [single, { ...msi, privateLevels: 0 }, "privateLevels"],
  [two, { ...msi, privateLevels: 2 }, "privateLevels"],
  [ram, next, "privateLevels"],
  [single, { ...next, privateLevels: 1 }, "privateLevels"],
  [
    { ...ram, cache: { ...cache, writePolicy: "write-through" } },
    msi,
    "writePolicy",
  ],
  [
    { ...ram, cache: { ...cache, allocation: "no-write-allocate" } },
    msi,
    "allocation",
  ],
] as const)("rejects illegal modes before execution %#", (config, t, field) => {
  expect(runNuma({ kind: "custom", text: "" }, config, t)).toMatchObject({
    ok: false,
    diagnostic: { field },
  });
});

it("rejects a private hit from I if a cache and directory disagree", () => {
  const execute = directory(4, "little");
  expect(() =>
    execute(
      "C0",
      { kind: "read", address: 0n, size: 1 },
      () => ({
        value: 0n,
        latency: 1n,
        actions: [
          {
            kind: "lookup",
            hit: true,
            way: 0,
            set: 0n,
            offset: 0,
            address: 0n,
            size: 1,
            tag: 0n,
            latency: 1n,
          },
        ],
      }),
      () => {},
    ),
  ).toThrow(/residency disagree/);
});

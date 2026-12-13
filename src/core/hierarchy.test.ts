import { expect, it } from "vitest";
import {
  createSimulation,
  exampleHierarchy,
  type Config,
  type CacheLevel,
} from "./index.ts";

const base: Config = {
  addressBits: 64,
  capacity: 2n ** 64n,
  accessSizes: [1, 4, 8],
  initialByte: 0,
  alignment: "unaligned",
  byteOrder: "little",
  readLatency: 80n,
  writeLatency: 90n,
};
const request = { kind: "read", size: 1, address: 0n } as const;
function start(hierarchy: CacheLevel[]) {
  const init = createSimulation({ ...base, hierarchy });
  if (!init.ok) throw Error(init.diagnostic.message);
  return init.value;
}
it("charges only service events and correlates all actions across three distinct levels", () => {
  const levels = exampleHierarchy();
  const sim = start(levels);
  const first = sim.execute(request);
  expect(
    first.events.map((e) => [e.kind, "level" in e ? e.level : "-", e.tick]),
  ).toEqual([
    ["started", "-", 0n],
    ["lookup", "L1", 0n],
    ["fill", "L1", 1n],
    ["lookup", "L2", 1n],
    ["fill", "L2", 5n],
    ["lookup", "L3", 5n],
    ["fill", "L3", 17n],
    ["ram-access", "ram", 17n],
    ["read", "-", 97n],
    ["advanced", "-", 97n],
    ["completed", "-", 97n],
  ]);
  first.events.forEach((e, i) => {
    expect(e.operationId).toBe(1n);
    expect(e.sequence).toBe(BigInt(i + 1));
  });
  expect(first.events[2]).toMatchObject({
    traffic: "fill",
    target: "L2",
    latency: 0n,
  });
  expect(first.events[3]).toMatchObject({ traffic: "fill", hit: false });
  expect(first.events[7]).toMatchObject({
    component: "ram",
    access: "read",
    size: 64,
    latency: 80n,
  });
  expect(first.events[9]).toMatchObject({ latency: 97n });
  expect(sim.execute(request).events.map((e) => e.kind)).toEqual([
    "started",
    "lookup",
    "read",
    "advanced",
    "completed",
  ]);
  expect(sim.snapshot().time).toBe(98n);
  levels.pop();
  expect(exampleHierarchy()).toHaveLength(3);
  expect(sim.snapshot().config.hierarchy).toHaveLength(3);
});
it("uses the same placement and costs as the single cache API for one level", () => {
  const cache = {
    capacity: 4n,
    lineSize: 4,
    ways: 1,
    lookupLatency: 3n,
    replacement: "lru",
    allocation: "write-allocate",
    writePolicy: "write-back",
  } as const;
  const legacy = createSimulation({ ...base, cache });
  if (!legacy.ok) throw Error("fixture");
  const sim = start([{ ...cache, id: "only", next: "ram" }]);
  const trace = [
    { kind: "write", size: 8, address: 1n, value: 0xabcden },
    request,
    { ...request, address: 7n },
  ] as const;
  expect(sim.run(trace).map((r) => r.ok && r.value)).toEqual(
    legacy.value.run(trace).map((r) => r.ok && r.value),
  );
  const previous = legacy.value.snapshot();
  expect(sim.snapshot()).toMatchObject({
    memory: previous.memory,
    metrics: previous.metrics,
    levels: [previous.cache],
  });
});
it("rejects ambiguous configurations and bad links before constructing a simulation", () => {
  const hierarchy = exampleHierarchy();
  expect(
    createSimulation({ ...base, hierarchy, cache: hierarchy[0]! }),
  ).toMatchObject({ ok: false, diagnostic: { field: "hierarchy" } });
  expect(
    createSimulation({ ...base, hierarchy: hierarchy.reverse() }),
  ).toMatchObject({ ok: false, diagnostic: { field: "hierarchy[0].next" } });
});
it("drives a deep chain without recursive calls or fixed names", () => {
  const count = 4096;
  const seed = exampleHierarchy()[0]!;
  const sim = start(
    Array.from({ length: count }, (_, i) => ({
      ...seed,
      id: String(i),
      next: i + 1 === count ? "ram" : String(i + 1),
      lineSize: 1,
      capacity: 1n,
      ways: 1,
    })),
  );
  const response = sim.execute(request);
  expect(response.events.at(-1)?.tick).toBe(4176n);
  expect(response.events.filter((e) => e.kind === "lookup")).toHaveLength(
    count,
  );
  sim.reset();
  expect(sim.execute(request).events.at(-1)?.tick).toBe(4176n);
});
it.each(["bypass", "write-through"])(
  "preserves dirty payload provenance across %s relays",
  (mode) => {
    const levels = exampleHierarchy().map((level, i) => ({
      ...level,
      ways: 1,
      lineSize: 4,
      capacity: i === 0 ? 8n : 4n,
    }));
    const relay = levels[1]!;
    levels[1] =
      mode === "bypass"
        ? { ...relay, allocation: "no-write-allocate" }
        : { ...relay, writePolicy: "write-through" };
    const sim = start(levels);
    // Retain dirty 0 in L1 after 4 displaced the lower copies. The next
    // conflict sends all four bytes through L2 to the empty tag in L3.
    sim.execute({ kind: "write", size: 1, address: 0n, value: 0xaan });
    sim.execute({ ...request, address: 4n });
    const conflict = sim.execute({ ...request, address: 8n });
    expect(conflict.events).toContainEqual(
      expect.objectContaining({
        kind: "forward",
        level: "L2",
        traffic: "write-back",
        target: "L3",
      }),
    );
    expect(conflict.events).toContainEqual(
      expect.objectContaining({ kind: "install", level: "L3", address: 0n }),
    );
    expect(sim.snapshot().ram).toEqual({
      reads: 3n,
      writes: 1n,
      serviceTicks: 330n,
    });
    expect(sim.execute(request)).toMatchObject({ ok: true, value: 0xaan });
  },
);

import { expect, it } from "vitest";
import { createSimulation, type Config } from "./index.ts";

type Level = NonNullable<Config["hierarchy"]>[number];

function level(
  id: string,
  next: string,
  lookupLatency: bigint,
  options: Partial<Level> = {},
): Level {
  return {
    id,
    next,
    lookupLatency,
    capacity: 4n,
    lineSize: 4,
    ways: 1,
    replacement: "lru",
    allocation: "write-allocate",
    writePolicy: "write-back",
    ...options,
  };
}

function start(...hierarchy: Level[]) {
  const boot = createSimulation({
    hierarchy,
    addressBits: 8,
    capacity: 64n,
    accessSizes: [1, 2, 4, 8],
    byteOrder: "little",
    alignment: "unaligned",
    initialByte: 0xee,
    readLatency: 11n,
    writeLatency: 17n,
  });
  if (!boot.ok) throw new Error(boot.diagnostic.message);
  return boot.value;
}

const read = (address: bigint, size = 1) =>
  ({ kind: "read", address, size }) as const;
const write = (address: bigint, value: bigint, size = 1) =>
  ({ kind: "write", address, size, value }) as const;

it("stops requests at the first matching level and charges each visit once", () => {
  const sim = start(
    level("A", "B", 1n),
    level("B", "C", 3n, { capacity: 8n }),
    level("C", "ram", 5n, { capacity: 16n }),
  );
  // First two reads reach RAM. The third hits B. Address 8 displaces 0
  // from B but leaves it in C. Finally 1 shares the newly resident line in A.
  const ticks = [];
  for (const address of [0n, 4n, 0n, 8n, 0n, 1n]) {
    expect(sim.execute(read(address))).toMatchObject({
      ok: true,
      value: 0xeen,
    });
    ticks.push(sim.snapshot().time);
  }
  expect(ticks).toEqual([20n, 40n, 44n, 64n, 73n, 74n]);
  expect(sim.snapshot()).toMatchObject({
    levels: [
      {
        id: "A",
        demandLookups: 6n,
        internalLookups: 0n,
        lookupTicks: 6n,
        hits: 1n,
        misses: 5n,
      },
      {
        id: "B",
        demandLookups: 0n,
        internalLookups: 5n,
        lookupTicks: 15n,
        hits: 1n,
        misses: 4n,
      },
      {
        id: "C",
        demandLookups: 0n,
        internalLookups: 4n,
        lookupTicks: 20n,
        hits: 1n,
        misses: 3n,
      },
    ],
    ram: { reads: 3n, writes: 0n, serviceTicks: 33n },
    metrics: { operations: 6n, bytesRead: 6n, totalLatency: 74n },
  });
});

it("cascades three dirty victims before fetching the replacement from RAM", () => {
  const sim = start(
    level("A", "B", 1n),
    level("B", "C", 3n),
    level("C", "ram", 5n),
  );
  sim.execute(write(14n, 0x1234n, 2));
  expect(sim.snapshot()).toMatchObject({ memory: [], time: 20n });
  expect(sim.execute(read(6n))).toMatchObject({ ok: true, value: 0xeen });
  // B and C each receive a write-back hit, then a fill request that evicts it.
  expect(sim.snapshot()).toMatchObject({
    time: 65n,
    levels: [
      { lookups: 2n, hits: 0n, evictions: 1n, writeBacks: 1n, lookupTicks: 2n },
      { lookups: 3n, hits: 1n, evictions: 1n, writeBacks: 1n, lookupTicks: 9n },
      {
        lookups: 3n,
        hits: 1n,
        evictions: 1n,
        writeBacks: 1n,
        lookupTicks: 15n,
      },
    ],
    ram: { reads: 2n, writes: 1n, serviceTicks: 39n },
    memory: [
      { address: 14n, byte: 0x34 },
      { address: 15n, byte: 0x12 },
    ],
    metrics: {
      operations: 2n,
      reads: 1n,
      writes: 1n,
      bytesRead: 1n,
      bytesWritten: 2n,
    },
  });
  expect(sim.execute(read(12n, 4))).toMatchObject({
    ok: true,
    value: 0x1234eeeen,
  });
});

it.each([
  {
    allocation: "write-allocate",
    fills: 4n,
    evictions: 3n,
    writeBacks: 1n,
    forwards: 0n,
  },
  {
    allocation: "no-write-allocate",
    fills: 3n,
    evictions: 2n,
    writeBacks: 0n,
    forwards: 1n,
  },
] as const)(
  "handles an incoming dirty line absent from the $allocation lower cache",
  ({ allocation, ...counts }) => {
    const sim = start(
      level("A", "B", 1n, { capacity: 8n }),
      level("B", "ram", 3n, { allocation }),
    );
    // The smaller B discards 0 when serving 4. A still owns dirty 0.
    // Evicting it on 8 supplies every byte, so B never refetches 0 from RAM.
    sim.run([write(1n, 0xabn), read(4n), read(8n)]);
    expect(sim.snapshot()).toMatchObject({
      levels: [
        { lookups: 3n, writeBacks: 1n },
        { ...counts, lookups: 4n, misses: 4n, hits: 0n },
      ],
      ram: { reads: 3n, writes: 1n, serviceTicks: 50n },
      memory: [{ address: 1n, byte: 0xab }],
      time: 65n,
    });
    expect(sim.execute(read(1n))).toMatchObject({ ok: true, value: 0xabn });
  },
);

it("forwards ordinary stores through a bypassing top level into a write-back cache", () => {
  const sim = start(
    level("A", "B", 1n, {
      writePolicy: "write-through",
      allocation: "no-write-allocate",
    }),
    level("B", "ram", 3n),
  );
  sim.execute(write(1n, 0x42n));
  expect(sim.snapshot()).toMatchObject({
    time: 15n,
    memory: [],
    levels: [
      { lines: [], forwards: 1n },
      { fills: 1n, lines: [{ dirty: true }] },
    ],
  });
  expect(sim.execute(read(1n))).toMatchObject({ ok: true, value: 0x42n });
  sim.execute(write(1n, 0x43n));
  expect(sim.snapshot()).toMatchObject({
    time: 23n,
    memory: [],
    ram: { reads: 1n, writes: 0n },
    levels: [
      {
        hits: 1n,
        forwards: 2n,
        lines: [{ dirty: false, bytes: [0xee, 0x43, 0xee, 0xee] }],
      },
      {
        hits: 2n,
        forwards: 0n,
        lines: [{ dirty: true, bytes: [0xee, 0x43, 0xee, 0xee] }],
      },
    ],
  });
});

it("counts two fragments as one demand operation through four named levels", () => {
  const sim = start(
    level("a", "b", 1n),
    level("b", "c", 3n),
    level("c", "d", 5n),
    level("d", "ram", 7n),
  );
  sim.execute(read(3n, 2));
  expect(sim.snapshot()).toMatchObject({
    time: 54n,
    metrics: { operations: 1n, bytesRead: 2n },
    levels: [
      { demandLookups: 2n },
      { internalLookups: 2n },
      { internalLookups: 2n },
      { internalLookups: 2n },
    ],
    ram: { reads: 2n, serviceTicks: 22n },
  });
});

it("discards no data or policy state on an invalid split request and isolates reset epochs", () => {
  const lower = level("B", "ram", 3n, { capacity: 8n, ways: 2 });
  const sim = start(level("A", "B", 1n), lower);
  const cold = structuredClone(sim.snapshot());
  const trace = [write(1n, 0x77n), read(4n), read(0n), read(8n)];
  const first = sim.run(trace);
  const saved = structuredClone(sim.snapshot());
  const detached = sim.snapshot();
  Reflect.set(lower, "lookupLatency", 901n);
  Reflect.set(detached.config.hierarchy![1]!, "lookupLatency", 902n);
  Reflect.set(detached.levels![1]!.lines[0]!.bytes, "0", 55);
  Reflect.set(detached.levels![1]!.replacementOrder[0]!.ways, "0", 42);
  Reflect.set(detached.ram!, "reads", 100n);
  expect(sim.execute(write(62n, 0x12345678n, 4))).toMatchObject({
    ok: false,
    events: [],
  });
  expect(sim.snapshot()).toEqual(saved);
  sim.reset();
  expect(sim.snapshot()).toEqual(cold);
  expect(sim.run(trace)).toEqual(first);
  expect(sim.snapshot()).toEqual(saved);
});

it("accounts for single-level conflict traffic separately from RAM service", () => {
  const sim = start(level("only", "ram", 2n));
  sim.run([write(1n, 0xffn), read(0n), read(5n)]);
  expect(sim.snapshot()).toMatchObject({
    time: 45n,
    levels: [
      {
        id: "only",
        demandLookups: 3n,
        internalLookups: 0n,
        hits: 1n,
        misses: 2n,
        lookupTicks: 6n,
        writeBacks: 1n,
      },
    ],
    ram: { reads: 2n, writes: 1n, serviceTicks: 39n },
    memory: [{ address: 1n, byte: 255 }],
  });
});

it("distinguishes a forwarded full-line store from a victim write-back", () => {
  const sim = start(
    level("front", "middle", 1n, { allocation: "no-write-allocate" }),
    level("middle", "last", 3n, { writePolicy: "write-through" }),
    level("last", "ram", 5n, { writePolicy: "write-through" }),
  );
  // The middle level first requests a fill, then forwards its store into
  // the now-resident last-level line. Only the latter reaches RAM as a write.
  sim.execute(write(0n, 0x44332211n, 4));
  expect(sim.snapshot()).toMatchObject({
    time: 42n,
    levels: [
      { fills: 0n, forwards: 1n, lines: [] },
      { fills: 1n, forwards: 1n, lines: [{ dirty: false }] },
      {
        fills: 1n,
        hits: 1n,
        misses: 1n,
        forwards: 1n,
        lines: [{ dirty: false }],
      },
    ],
    ram: { reads: 1n, writes: 1n, serviceTicks: 28n },
    memory: [
      { address: 0n, byte: 17 },
      { address: 1n, byte: 34 },
      { address: 2n, byte: 51 },
      { address: 3n, byte: 68 },
    ],
  });
});

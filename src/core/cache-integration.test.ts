import { expect, it } from "vitest";
import { createSimulation, type Config } from "./index.ts";

type Cache = NonNullable<Config["cache"]>;

function fixture(overrides: Partial<Cache> = {}) {
  return {
    addressBits: 8,
    capacity: 64n,
    byteOrder: "little",
    alignment: "unaligned",
    accessSizes: [1, 2, 4, 8],
    initialByte: 0xee,
    readLatency: 7n,
    writeLatency: 11n,
    cache: {
      capacity: 8n,
      lineSize: 4,
      ways: 1,
      lookupLatency: 2n,
      replacement: "lru",
      writePolicy: "write-back",
      allocation: "write-allocate",
      ...overrides,
    },
  } satisfies Config;
}

function start(options: Config = fixture()) {
  const boot = createSimulation(options);
  if (!boot.ok) throw new Error(boot.diagnostic.message);
  return boot.value;
}

const read = (address: bigint, size = 1) =>
  ({ kind: "read", address, size }) as const;
const write = (address: bigint, value: bigint, size = 1) =>
  ({ kind: "write", address, size, value }) as const;

it("writes a dirty direct-mapped victim to its original set and tag before filling", () => {
  const sim = start();
  sim.execute(write(14n, 0x1234n, 2));
  expect(sim.snapshot()).toMatchObject({
    memory: [],
    time: 9n,
    cache: {
      lines: [
        {
          set: 1n,
          way: 0,
          tag: 1n,
          dirty: true,
          valid: true,
          bytes: [0xee, 0xee, 0x34, 0x12],
        },
      ],
    },
  });
  expect(sim.execute(read(12n, 4))).toMatchObject({
    ok: true,
    value: 0x1234eeeen,
  });
  const conflict = sim.execute(read(22n));
  expect(conflict).toMatchObject({ ok: true, value: 0xeen });
  expect(conflict.events.map((e) => e.kind)).toEqual([
    "started",
    "lookup",
    "eviction",
    "write-back",
    "fill",
    "read",
    "advanced",
    "completed",
  ]);
  expect(conflict.events.map((e) => e.tick)).toEqual([
    11n,
    11n,
    13n,
    13n,
    24n,
    31n,
    31n,
    31n,
  ]);
  expect(conflict.events[3]).toMatchObject({
    kind: "write-back",
    address: 12n,
    tag: 1n,
    set: 1n,
    latency: 11n,
  });
  expect(conflict.events[4]).toMatchObject({
    kind: "fill",
    address: 20n,
    tag: 2n,
    set: 1n,
    latency: 7n,
  });
  // Three lookups, two full-line reads, one write-back.
  expect(sim.snapshot()).toMatchObject({
    time: 31n,
    memory: [
      { address: 14n, byte: 0x34 },
      { address: 15n, byte: 0x12 },
    ],
    cache: {
      lookups: 3n,
      hits: 1n,
      misses: 2n,
      fills: 2n,
      evictions: 1n,
      writeBacks: 1n,
      lines: [{ set: 1n, tag: 2n, dirty: false }],
    },
    metrics: {
      operations: 3n,
      reads: 2n,
      writes: 1n,
      bytesRead: 5n,
      bytesWritten: 2n,
    },
  });
  expect(sim.execute(read(14n, 2))).toMatchObject({ ok: true, value: 0x1234n });
  expect(sim.snapshot()).toMatchObject({
    time: 40n,
    cache: { evictions: 2n, writeBacks: 1n },
  });
});

it.each([
  { replacement: "lru", hits: 2n, misses: 3n, evictions: 1n, time: 31n },
  { replacement: "fifo", hits: 1n, misses: 4n, evictions: 2n, time: 38n },
] as const)(
  "distinguishes $replacement on A B A C A in a fully associative cache",
  ({ replacement, hits, misses, evictions, time }) => {
    const sim = start(fixture({ ways: 2, replacement }));
    sim.run([read(0n), read(4n), read(1n), read(8n), read(2n)]);
    expect(sim.snapshot()).toMatchObject({
      time,
      cache: { lookups: 5n, hits, misses, evictions, writeBacks: 0n },
    });
    expect(sim.snapshot().cache?.lines).toHaveLength(2);
  },
);

it("keeps replacement order local to each set", () => {
  const sim = start(fixture({ ways: 2, capacity: 16n }));
  // A B in set 0, C D in set 1. Touch A, then replace B and C respectively.
  sim.run([
    read(0n),
    read(8n),
    read(4n),
    read(12n),
    read(0n),
    read(16n),
    read(20n),
  ]);
  const state = sim.snapshot().cache;
  expect(state?.lines).toHaveLength(4);
  expect(state?.lines).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ set: 0n, tag: 0n }),
      expect.objectContaining({ set: 0n, tag: 2n }),
      expect.objectContaining({ set: 1n, tag: 1n }),
      expect.objectContaining({ set: 1n, tag: 2n }),
    ]),
  );
  expect(state).toMatchObject({
    hits: 1n,
    misses: 6n,
    lookups: 7n,
    evictions: 2n,
  });
});

it("forwards write-through hits and allocated misses without creating dirty victims", () => {
  const sim = start(fixture({ writePolicy: "write-through" }));
  const results = sim.run([write(1n, 0x43n), write(1n, 0x99n)]);
  expect(results.map((r) => r.events.map((e) => e.kind))).toEqual([
    ["started", "lookup", "fill", "forward", "write", "advanced", "completed"],
    ["started", "lookup", "forward", "write", "advanced", "completed"],
  ]);
  expect(sim.snapshot()).toMatchObject({
    time: 33n,
    memory: [{ address: 1n, byte: 0x99 }],
    cache: {
      hits: 1n,
      misses: 1n,
      lines: [{ dirty: false, bytes: [0xee, 0x99, 0xee, 0xee] }],
    },
  });
  sim.execute(read(9n));
  expect(sim.snapshot()).toMatchObject({
    time: 42n,
    cache: { evictions: 1n, writeBacks: 0n },
  });
});

it.each(["write-back", "write-through"] as const)(
  "bypasses a conflicting store miss without disturbing a resident %s line",
  (writePolicy) => {
    const sim = start(
      fixture({ writePolicy, allocation: "no-write-allocate" }),
    );
    sim.execute(read(0n));
    const bypass = sim.execute(write(8n, 0x42n));
    expect(bypass.events.map((e) => e.kind)).toEqual([
      "started",
      "lookup",
      "forward",
      "write",
      "advanced",
      "completed",
    ]);
    expect(sim.snapshot()).toMatchObject({
      time: 22n,
      memory: [{ address: 8n, byte: 0x42 }],
      cache: {
        lines: [{ tag: 0n, dirty: false }],
        misses: 2n,
        hits: 0n,
        fills: 1n,
        evictions: 0n,
      },
    });
    sim.execute(write(0n, 0x77n));
    const pending = writePolicy === "write-back";
    expect(sim.snapshot()).toMatchObject({
      time: pending ? 24n : 35n,
      memory: pending
        ? [{ address: 8n, byte: 0x42 }]
        : [
            { address: 0n, byte: 0x77 },
            { address: 8n, byte: 0x42 },
          ],
      cache: { hits: 1n, lines: [{ dirty: pending }] },
    });
    expect(sim.execute(read(8n))).toMatchObject({ ok: true, value: 0x42n });
  },
);

it.each([
  { byteOrder: "little", bytes: [8, 7, 6, 5, 4, 3, 2, 1] },
  { byteOrder: "big", bytes: [1, 2, 3, 4, 5, 6, 7, 8] },
] as const)(
  "splits a $byteOrder transfer over three lines even when each fragment evicts the last",
  ({ byteOrder, bytes }) => {
    const sim = start({ ...fixture({ capacity: 4n }), byteOrder });
    const value = 0x0102030405060708n;
    sim.execute(write(3n, value, 8));
    // Three lookups and fills, two dirty victims. The third line remains private.
    expect(sim.snapshot()).toMatchObject({
      time: 49n,
      memory: bytes
        .slice(0, 5)
        .map((byte, i) => ({ address: BigInt(i + 3), byte })),
      cache: {
        lookups: 3n,
        misses: 3n,
        evictions: 2n,
        writeBacks: 2n,
        lines: [{ tag: 2n, bytes: [...bytes.slice(5), 0xee] }],
      },
    });
    expect(sim.execute(read(3n, 8))).toMatchObject({ ok: true, value });
    expect(sim.snapshot()).toMatchObject({
      time: 87n,
      metrics: {
        operations: 2n,
        bytesRead: 8n,
        bytesWritten: 8n,
        totalLatency: 87n,
      },
      cache: {
        lookups: 6n,
        hits: 0n,
        misses: 6n,
        evictions: 5n,
        writeBacks: 3n,
        fills: 6n,
      },
    });
  },
);

it("rejects a partial final transfer before any cache effects", () => {
  const sim = start();
  sim.execute(write(63n, 0x55n));
  const before = structuredClone(sim.snapshot());
  expect(sim.execute(write(62n, 0x12345678n, 4))).toMatchObject({
    ok: false,
    events: [],
  });
  expect(sim.snapshot()).toEqual(before);
});

it("isolates nested cache state and replays replacement decisions after reset", () => {
  const options = fixture({ ways: 2 });
  const a = start(options),
    b = start(options);
  const cold = structuredClone(a.snapshot());
  const trace = [write(0n, 0xffn), read(4n), read(0n), read(8n), read(12n)];
  const results = a.run(trace);
  const saved = structuredClone(a.snapshot());
  const detached = a.snapshot();
  Reflect.set(options.cache, "lookupLatency", 123n);
  Reflect.set(detached.config.cache!, "lineSize", 99);
  Reflect.set(detached.cache!.lines[0]!.bytes, "0", 55);
  Reflect.set(detached.cache!.lines[0]!, "tag", 42n);
  Reflect.set(detached.cache!, "hits", 999n);
  Reflect.set(detached.cache!.replacementOrder[0]!.ways, "0", 55);
  expect(a.snapshot()).toEqual(saved);
  expect(b.snapshot()).toEqual(cold);
  a.reset();
  expect(a.snapshot()).toEqual(cold);
  expect(a.run(trace)).toEqual(results);
  expect(b.run(trace)).toEqual(results);
  expect(a.snapshot()).toEqual(saved);
});

it("preserves wide dirty tags and avoids aliasing RAM above 2^53", () => {
  const sim = start({ ...fixture(), addressBits: 64, capacity: 1n << 64n });
  sim.execute(write(0xffffffffffffffffn, 0xadn));
  expect(sim.snapshot().cache?.lines).toMatchObject([
    { tag: 0x1fffffffffffffffn, set: 1n, bytes: [0xee, 0xee, 0xee, 0xad] },
  ]);
  sim.execute(read(7n));
  expect(sim.snapshot().memory).toEqual([
    { address: 0xffffffffffffffffn, byte: 0xad },
  ]);
  expect(sim.execute(read(0xffffffffffffffffn))).toMatchObject({
    ok: true,
    value: 0xadn,
  });
});

it("classifies a mixed hit and bypass by fragment and forwards only the missing bytes", () => {
  const sim = start(fixture({ allocation: "no-write-allocate" }));
  sim.execute(read(0n));
  const result = sim.execute(write(3n, 0x11223344n, 4));
  expect(result.events.filter((e) => e.kind === "lookup")).toMatchObject([
    { address: 3n, offset: 3, size: 1, hit: true },
    { address: 4n, offset: 0, size: 3, hit: false },
  ]);
  expect(sim.snapshot()).toMatchObject({
    time: 24n,
    memory: [
      { address: 4n, byte: 0x33 },
      { address: 5n, byte: 0x22 },
      { address: 6n, byte: 0x11 },
    ],
    cache: {
      hits: 1n,
      misses: 2n,
      lookups: 3n,
      fills: 1n,
      lines: [{ bytes: [0xee, 0xee, 0xee, 0x44], dirty: true }],
    },
  });
  expect(sim.execute(read(3n, 4))).toMatchObject({
    ok: true,
    value: 0x11223344n,
  });
});

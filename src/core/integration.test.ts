import { expect, it } from "vitest";
import { createSimulation, type Config } from "./index.ts";

function config(): Config {
  return {
    addressBits: 8,
    capacity: 17n,
    byteOrder: "little",
    alignment: "unaligned",
    accessSizes: [1, 2, 4],
    initialByte: 0xee,
    readLatency: 2n,
    writeLatency: 7n,
  };
}

function start(options = config()) {
  const result = createSimulation(options);
  if (!result.ok) throw new Error("Valid fixture rejected");
  return result.value;
}

const read = (address: bigint, size = 1) =>
  ({ kind: "read", address, size }) as const;
const write = (address: bigint, value: bigint, size = 1) =>
  ({ kind: "write", address, size, value }) as const;

it("charges one latency per request, including repeated writes and overlapping reads", () => {
  const sim = start();
  expect(sim.snapshot()).toMatchObject({
    time: 0n,
    memory: [],
    metrics: { operations: 0n, averageLatency: null },
  });
  const results = sim.run([
    read(0n, 2),
    write(0n, 0x12345678n, 4),
    write(0n, 0xaan),
    write(1n, 0xcdefn, 2),
    read(0n, 4),
  ]);
  // Byte progression from low to high: 78 56 34 12 -> AA 56 34 12 -> AA EF CD 12.
  expect(results.map((r) => r.ok && r.value)).toEqual([
    0xeeeen,
    0x12345678n,
    0xaan,
    0xcdefn,
    0x12cdefaan,
  ]);
  expect(sim.snapshot()).toMatchObject({
    time: 25n,
    metrics: {
      operations: 5n,
      reads: 2n,
      writes: 3n,
      bytesRead: 6n,
      bytesWritten: 7n,
      totalLatency: 25n,
      averageLatency: { numerator: 25n, denominator: 5n },
    },
  });
});

it("continues after an invalid span without issuing IDs, charging ticks or modifying RAM", () => {
  const sim = start();
  const results = sim.run([write(16n, 9n), write(16n, 0xabcdn, 2), read(16n)]);
  expect(results[1]).toMatchObject({
    ok: false,
    events: [],
    diagnostic: expect.any(Object),
  });
  expect(results[2]).toMatchObject({ ok: true, value: 9n });
  expect(
    results.flatMap((result) =>
      result.events.map((event) => [
        event.kind,
        event.operationId,
        event.sequence,
        event.tick,
      ]),
    ),
  ).toEqual([
    ["started", 1n, 1n, 0n],
    ["write", 1n, 2n, 0n],
    ["advanced", 1n, 3n, 7n],
    ["completed", 1n, 4n, 7n],
    ["started", 2n, 5n, 7n],
    ["read", 2n, 6n, 7n],
    ["advanced", 2n, 7n, 9n],
    ["completed", 2n, 8n, 9n],
  ]);
  expect(sim.snapshot()).toMatchObject({
    time: 9n,
    metrics: {
      operations: 2n,
      bytesWritten: 1n,
      bytesRead: 1n,
      averageLatency: { numerator: 9n, denominator: 2n },
    },
  });
});

it.each([
  write(-1n, 0n),
  write(256n, 0n),
  write(17n, 0n),
  write(16n, 0n, 4),
  write(1n, 0n, 2),
  write(0n, 0n, 8),
  write(0n, 0x10000n, 2),
  write(0n, -1n),
  read(2n, 4),
  read(17n),
])("leaves all state untouched for rejected request %o", (request) => {
  const sim = start({ ...config(), alignment: "natural" });
  expect(sim.execute(write(0n, 0xfedcba98n, 4)).ok).toBe(true);
  const before = structuredClone(sim.snapshot());
  expect(sim.execute(request)).toMatchObject({
    ok: false,
    events: [],
    diagnostic: expect.any(Object),
  });
  expect(sim.snapshot()).toEqual(before);
});

it("keeps adjacent wide addresses distinct and adds tick counts beyond number precision", () => {
  const sim = start({
    ...config(),
    addressBits: 64,
    capacity: 0x10000000000000000n,
    byteOrder: "big",
    writeLatency: 9007199254740993n,
  });
  sim.execute(write(9007199254740992n, 0x3040n, 2));
  sim.execute(write(0xffffffffffffffffn, 0xb0n));
  expect(sim.execute(read(9007199254740993n))).toMatchObject({
    ok: true,
    value: 0x40n,
  });
  expect(sim.execute(read(0xffffffffffffffffn))).toMatchObject({
    ok: true,
    value: 0xb0n,
  });
  expect(sim.snapshot()).toMatchObject({
    time: 18014398509481990n,
    memory: [
      { address: 9007199254740992n, byte: 0x30 },
      { address: 9007199254740993n, byte: 0x40 },
      { address: 18446744073709551615n, byte: 0xb0 },
    ],
  });
});

it("replays identical zero-cost operations after reset and in a separate instance", () => {
  const options = { ...config(), readLatency: 0n, writeLatency: 0n };
  const a = start(options),
    b = start(options);
  const trace = [read(4n), write(4n, 0x55n), read(4n), read(17n)];
  const cold = structuredClone(a.snapshot());
  const first = a.run(trace);
  const saved = structuredClone(first);
  const after = a.snapshot();
  expect(after.time).toBe(0n);
  expect(first.flatMap((r) => r.events.map((e) => e.sequence))).toEqual([
    1n,
    2n,
    3n,
    4n,
    5n,
    6n,
    7n,
    8n,
    9n,
    10n,
    11n,
    12n,
  ]);
  expect(b.snapshot()).toEqual(cold);
  expect(b.run([])).toEqual([]);
  expect(b.run(trace)).toEqual(saved);
  a.reset();
  expect(first).toEqual(saved);
  expect(after).toEqual(b.snapshot());
  expect(a.snapshot()).toEqual(cold);
  expect(a.run(trace)).toEqual(saved);
  expect(a.snapshot()).toEqual(after);
});

it("isolates constructor arguments, captured events and nested snapshot records", () => {
  const sizes = [1, 2, 4];
  const options = { ...config(), accessSizes: sizes };
  const sim = start(options);
  const command = { ...write(0n, 0x44n) };
  const result = sim.execute(command);
  const original = structuredClone(result);
  command.value = 0x77n;
  options.initialByte = 0;
  sizes[0] = 4;
  expect(result).toEqual(original);
  const snapshot = sim.snapshot();
  expect(snapshot.config).toEqual(config());
  const saved = structuredClone(snapshot);
  // Reflect.set also permits implementations that freeze detached records.
  Reflect.set(snapshot.config.accessSizes, "0", 4);
  Reflect.set(snapshot.config, "initialByte", 0);
  Reflect.set(snapshot.metrics, "reads", 200n);
  Reflect.set(snapshot.memory[0]!, "byte", 0);
  expect(sim.snapshot()).toEqual(saved);
  expect(sim.execute(read(0n))).toMatchObject({ ok: true, value: 0x44n });
  expect(sim.execute(read(1n))).toMatchObject({ ok: true, value: 0xeen });
});

it("reports detached lifecycle data and resets a nonzero clock", () => {
  const boot = createSimulation(config());
  if (!boot.ok) throw new Error("Valid fixture rejected");
  const sim = boot.value;
  const cold = structuredClone(sim.snapshot());
  expect(boot.events).toEqual([
    { kind: "initialized", tick: 0n, sequence: 0n, config: config() },
  ]);
  Reflect.set(boot.events[0]!.config.accessSizes, "0", 8);
  expect(sim.execute(write(0n, 0x66n)).ok).toBe(true);
  expect(sim.snapshot().time).toBe(7n);
  const event = sim.reset();
  expect(event).toEqual({
    kind: "reset",
    tick: 0n,
    sequence: 0n,
    config: config(),
  });
  Reflect.set(event.config.accessSizes, "0", 8);
  expect(sim.snapshot()).toEqual(cold);
  expect(sim.execute(read(0n))).toMatchObject({ ok: true, value: 0xeen });
});

it("supports a naturally aligned 64-bit transfer at the end of RAM", () => {
  const sim = start({
    ...config(),
    capacity: 16n,
    alignment: "natural",
    accessSizes: [1, 8],
    byteOrder: "big",
  });
  expect(sim.execute(write(8n, 0xff00000100000003n, 8)).ok).toBe(true);
  expect(sim.execute(read(8n, 8))).toMatchObject({
    ok: true,
    value: 0xff00000100000003n,
  });
  expect(sim.execute(read(15n))).toMatchObject({ ok: true, value: 3n });
  expect(sim.execute(read(8n))).toMatchObject({ ok: true, value: 255n });
});

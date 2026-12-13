import { expect, it } from "vitest";
import { type Config, exampleHierarchy } from "../core/index";
import { Playground } from "./controller";

const ram: Config = {
  addressBits: 64,
  capacity: 1n << 64n,
  readLatency: 11n,
  writeLatency: 17n,
  byteOrder: "little",
  initialByte: 0,
  accessSizes: [1, 2, 4, 8],
  alignment: "unaligned",
};
const read = { kind: "read", address: "0", size: 1, value: "" } as const;
const write = { ...read, kind: "write", value: "0xAB" } as const;

it("round-trips an unsigned 64-bit store at an exact unaligned address", () => {
  const lab = new Playground(ram);
  expect(
    lab.execute({
      ...write,
      address: "0x20000000000001",
      size: 8,
      value: "18446744073709551615",
    }),
  ).toBeUndefined();
  expect(
    lab.execute({ ...read, address: "9007199254740993", size: 8 }),
  ).toBeUndefined();
  expect(lab.history).toMatchObject([
    { id: 2n, value: 0xffffffffffffffffn, latency: 11n },
    {
      id: 1n,
      operation: { address: 9007199254740993n, value: 0xffffffffffffffffn },
      latency: 17n,
    },
  ]);
  expect(lab.snapshot.time).toBe(28n);
  expect(lab.event).toMatchObject({ kind: "completed", sequence: 8n });
});

it("retains the active simulation and cursor when an edit fails", () => {
  const lab = new Playground(ram);
  lab.execute(write);
  lab.select(0, 1);
  const snapshot = lab.snapshot;
  const event = lab.event;
  expect(lab.apply({ ...ram, capacity: 0n })).toMatchObject({
    field: "capacity",
  });
  expect(lab.execute({ ...read, address: "0x" })).toMatchObject({
    field: "address",
    code: "syntax",
  });
  expect(lab.execute({ ...read, size: 3 })).toMatchObject({ field: "size" });
  expect(
    lab.execute({ ...write, address: "0xffffffffffffffff", size: 2 }),
  ).toMatchObject({ code: "unmapped" });
  for (const value of ["", "-1", "1.5", "256", "0x10000000000000000"]) {
    expect(lab.execute({ ...write, value })).toMatchObject({ field: "value" });
  }
  expect(lab.snapshot).toBe(snapshot);
  expect(lab.history).toHaveLength(1);
  expect(lab.event).toBe(event);
  lab.execute(read);
  expect(lab.selected).toMatchObject({ value: 0xabn, id: 2n });
});

it("replays real hierarchy traffic without rerunning requests or rewinding the live snapshot", () => {
  const lab = new Playground({ ...ram, hierarchy: exampleHierarchy() });
  lab.execute(read);
  lab.execute(read);
  const live = lab.snapshot;
  expect(lab.history.map((t) => t.latency)).toEqual([1n, 28n]);
  expect(lab.event?.kind).toBe("completed");
  lab.select(1, 0);
  expect(lab.selected?.id).toBe(1n);
  lab.step(-1);
  expect(lab.cursor).toBe(0);
  lab.step(1);
  expect(lab.event).toMatchObject({ kind: "lookup", level: "L1", hit: false });
  lab.step(1000);
  expect(lab.event).toMatchObject({ kind: "completed", tick: 28n });
  lab.select(0, 1);
  expect(lab.event).toMatchObject({ kind: "lookup", level: "L1", hit: true });
  expect(lab.snapshot).toBe(live);
  expect(lab.snapshot.metrics.operations).toBe(2n);
});

it("clears history independently from reset and validated replacement", () => {
  const lab = new Playground(ram);
  lab.execute(write);
  const committed = lab.snapshot;
  lab.clear();
  lab.step(1);
  expect(lab.event).toBeUndefined();
  expect(lab.snapshot).toBe(committed);
  lab.execute(read);
  expect(lab.selected).toMatchObject({ id: 2n, value: 0xabn });
  lab.reset();
  expect(lab.snapshot.time).toBe(0n);
  expect(lab.history).toHaveLength(0);
  lab.execute(read);
  expect(lab.selected).toMatchObject({ id: 1n, value: 0n });
  expect(lab.apply({ ...ram, initialByte: 3 })).toBeUndefined();
  expect(lab.selected).toBeUndefined();
  expect(lab.cursor).toBe(0);
  lab.execute(read);
  expect(lab.selected).toMatchObject({ id: 1n, value: 3n });
});

it("retains the newest 24 complete operations", () => {
  const lab = new Playground(ram);
  for (let i = 0; i < 30; i++) lab.execute(read);
  expect(lab.history).toHaveLength(24);
  expect(lab.history.at(-1)?.id).toBe(7n);
  expect(lab.selected?.id).toBe(30n);
  expect(lab.snapshot.metrics.reads).toBe(30n);
});

it("trims whole traces to the event budget but keeps a single oversized operation intact", () => {
  const base = exampleHierarchy()[0]!;
  const hierarchy = Array.from({ length: 300 }, (_, i) => ({
    ...base,
    capacity: 1n,
    ways: 1,
    lineSize: 1,
    id: "L" + i,
    next: i === 299 ? "ram" : "L" + (i + 1),
  }));
  const lab = new Playground({ ...ram, hierarchy });
  for (let i = 0; i < 6; i++) lab.execute({ ...read, address: String(i) });
  expect(lab.history.length).toBeGreaterThan(1);
  expect(lab.history.length).toBeLessThan(6);
  expect(lab.history.flatMap((t) => t.events).length).toBeLessThanOrEqual(4096);
  lab.execute({ ...read, size: 8 });
  expect(lab.history).toHaveLength(1);
  expect(lab.selected!.events.length).toBeGreaterThan(4096);
  expect(lab.selected!.events[0]?.kind).toBe("started");
  expect(lab.event?.kind).toBe("completed");
});

it("reports the exact one-byte range without committing an oversized write", () => {
  const lab = new Playground(ram);
  const before = lab.snapshot;
  expect(lab.execute({ ...write, value: "256" })).toMatchObject({
    field: "value",
    code: "range",
    message: expect.stringContaining("0 to 255"),
  });
  expect(lab.snapshot).toBe(before);
});

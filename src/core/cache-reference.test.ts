import { expect, it } from "vitest";
import { createSimulation, type CacheConfig, type Config } from "./index.ts";

type Case = Pick<CacheConfig, "replacement" | "allocation" | "writePolicy"> &
  Pick<Config, "byteOrder">;
const cases: Case[] = [];
for (const byteOrder of ["little", "big"] as const)
  for (const replacement of ["fifo", "lru"] as const)
    for (const allocation of ["write-allocate", "no-write-allocate"] as const)
      for (const writePolicy of ["write-back", "write-through"] as const)
        cases.push({ byteOrder, replacement, allocation, writePolicy });

// Each pair is an eight-byte access. Omitting the value means read.
// Revisit overlapping spans after competing tags have displaced the original lines.
const trace: [offset: number, value?: bigint][] = [
  [2, 0xfedcba9876543210n],
  [0],
  [5, 0x1122334455667788n],
  [2],
  [11],
  [2, 0xff00aabbccddffaan],
  [20],
  [29, 0x8081828384858687n],
  [64, 0x13579bdf2468ace0n],
  [63],
  [64],
  [0],
  [5],
  [29],
  [2],
];

it.each(cases)(
  "matches DataView for $byteOrder $replacement $allocation $writePolicy",
  ({ byteOrder, ...policies }) => {
    const reference = new Uint8Array(72).fill(0xaa);
    const view = new DataView(reference.buffer);
    const little = byteOrder === "little";
    const boot = createSimulation({
      addressBits: 8,
      capacity: 72n,
      initialByte: 0xaa,
      readLatency: 5n,
      writeLatency: 11n,
      byteOrder,
      accessSizes: [8],
      alignment: "unaligned",
      cache: {
        ...policies,
        capacity: 18n,
        lineSize: 3,
        ways: 2,
        lookupLatency: 1n,
      },
    });
    if (!boot.ok) throw new Error(boot.diagnostic.message);
    let lookups = 0n;
    for (const [offset, value] of trace) {
      const span = { address: BigInt(offset), size: 8 };
      if (value !== undefined) view.setBigUint64(offset, value, little);
      const result = boot.value.execute(
        value === undefined
          ? { ...span, kind: "read" }
          : { ...span, kind: "write", value },
      );
      expect(result).toMatchObject({
        ok: true,
        value: view.getBigUint64(offset, little),
      });
      const { cache, memory } = boot.value.snapshot();
      if (!cache) throw new Error("Missing cache state");

      // Count distinct three-byte blocks touched, independently of the event stream.
      lookups += BigInt(
        Math.floor((offset + 7) / 3) - Math.floor(offset / 3) + 1,
      );
      expect(cache.lookups).toBe(lookups);
      expect(cache.hits + cache.misses).toBe(lookups);
      expect(cache.lines.length).toBeLessThanOrEqual(6);

      const image = new Uint8Array(72).fill(0xaa);
      for (const entry of memory) image[Number(entry.address)] = entry.byte;
      const occupied = new Set<string>();
      for (const line of cache.lines) {
        expect(line.valid).toBe(true);
        expect([0n, 1n, 2n]).toContain(line.set);
        expect([0, 1]).toContain(line.way);
        occupied.add(`${line.set}/${line.way}`);
        const base = Number(line.tag) * 9 + Number(line.set) * 3;
        expect(line.bytes).toEqual([...reference.slice(base, base + 3)]);
        if (line.dirty) image.set(line.bytes, base);
      }
      expect(occupied.size).toBe(cache.lines.length);
      expect(image).toEqual(reference);
    }
  },
);

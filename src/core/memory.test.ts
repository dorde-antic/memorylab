import { expect, it } from "vitest";
import type { Config } from "./contracts.ts";
import { createMemory } from "./memory.ts";

const config: Config = {
  addressBits: 64,
  capacity: 18446744073709551616n,
  accessSizes: [1, 2, 4, 8],
  byteOrder: "little",
  alignment: "unaligned",
  initialByte: 0xaa,
  readLatency: 3n,
  writeLatency: 7n,
};

it.each([
  { byteOrder: "little", bytes: [0x44, 0x33, 0x22, 0x11], after: 0x11beef44n },
  { byteOrder: "big", bytes: [0x11, 0x22, 0x33, 0x44], after: 0x11beef44n },
] as const)(
  "maps $byteOrder endian transfers onto consecutive byte addresses",
  ({ byteOrder, bytes, after }) => {
    const ram = createMemory({ ...config, byteOrder });
    expect(
      ram.access({ kind: "write", address: 1n, size: 4, value: 0x11223344n }),
    ).toEqual({ value: 0x11223344n, latency: 7n });
    expect(ram.inspect().map((entry) => entry.byte)).toEqual(bytes);
    ram.access({ kind: "write", address: 2n, size: 2, value: 0xbeefn });
    expect(ram.access({ kind: "read", address: 1n, size: 4 })).toEqual({
      value: after,
      latency: 3n,
    });
  },
);

it("decodes independently written bytes and untouched neighbours in both orders", () => {
  const little = createMemory(config);
  const big = createMemory({ ...config, byteOrder: "big" });
  for (const ram of [little, big]) {
    ram.access({ kind: "write", address: 2n, size: 1, value: 0x80n });
    ram.access({ kind: "write", address: 1n, size: 1, value: 0n });
  }
  expect(little.access({ kind: "read", address: 0n, size: 4 }).value).toBe(
    0xaa8000aan,
  );
  expect(big.access({ kind: "read", address: 0n, size: 4 }).value).toBe(
    0xaa0080aan,
  );
});

it("preserves adjacent high addresses and full unsigned 64-bit values", () => {
  const ram = createMemory(config);
  ram.access({
    kind: "write",
    address: 0xfffffffffffffff8n,
    size: 8,
    value: 0xfedcba9876543210n,
  });
  expect(
    ram.access({ kind: "read", address: 0xffffffffffffffffn, size: 1 }).value,
  ).toBe(0xfen);
  expect(
    ram.access({ kind: "read", address: 0xfffffffffffffffen, size: 1 }).value,
  ).toBe(0xdcn);
  expect(
    ram.access({ kind: "read", address: 0xfffffffffffffff8n, size: 8 }).value,
  ).toBe(0xfedcba9876543210n);
});

it("stores only deviations from the initial byte, even after overwrites", () => {
  const ram = createMemory(config);
  expect(ram.access({ kind: "read", address: 0n, size: 4 }).value).toBe(
    0xaaaaaaaan,
  );
  expect(ram.inspect()).toEqual([]);
  ram.access({ kind: "write", address: 0n, size: 4, value: 0x11223344n });
  ram.access({ kind: "write", address: 0n, size: 4, value: 0xaa00aaaan });
  expect(ram.inspect()).toEqual([{ address: 2n, byte: 0 }]);
  ram.access({ kind: "write", address: 2n, size: 1, value: 0xaan });
  expect(ram.inspect()).toEqual([]);
});

it("returns sorted detached inspections and clears only its own instance", () => {
  const ram = createMemory(config);
  const peer = createMemory(config);
  ram.access({ kind: "write", address: 10n, size: 1, value: 1n });
  ram.access({ kind: "write", address: 2n, size: 1, value: 2n });
  expect(peer.inspect()).toEqual([]);
  const before = ram.inspect();
  expect(before).toEqual([
    { address: 2n, byte: 2 },
    { address: 10n, byte: 1 },
  ]);
  peer.access({ kind: "write", address: 0n, size: 1, value: 9n });
  ram.reset();
  expect(ram.inspect()).toEqual([]);
  expect(ram.access({ kind: "read", address: 2n, size: 1 }).value).toBe(0xaan);
  expect(before).toEqual([
    { address: 2n, byte: 2 },
    { address: 10n, byte: 1 },
  ]);
  expect(peer.inspect()).toEqual([{ address: 0n, byte: 9 }]);
});

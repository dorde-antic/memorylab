import { expect, it } from "vitest";
import type { Config } from "./contracts.ts";
import { prepareWorkload, type WorkloadSpec } from "./workload.ts";

const config: Config = {
  addressBits: 8,
  capacity: 256n,
  accessSizes: [1, 2, 8],
  byteOrder: "little",
  alignment: "natural",
  readLatency: 1n,
  writeLatency: 1n,
  initialByte: 0,
};
const sequential = {
  kind: "sequential",
  start: "0xF8",
  count: "4",
  size: 2,
} as const;
const random = {
  kind: "random",
  seed: "0",
  start: "2",
  slots: "16",
  size: 2,
  count: "6",
} as const;
function addresses(spec: WorkloadSpec, target = config) {
  const result = prepareWorkload(spec, target);
  if (!result.ok) throw Error(result.diagnostic.message);
  return result.value.map((op) => op.address);
}
it("uses exact byte strides, contiguous widths and constant addresses", () => {
  expect(addresses(sequential)).toEqual([248n, 250n, 252n, 254n]);
  expect(addresses({ ...sequential, kind: "repeated" })).toEqual([
    248n,
    248n,
    248n,
    248n,
  ]);
  expect(
    addresses({ ...sequential, kind: "strided", stride: "6", count: "2" }),
  ).toEqual([248n, 254n]);
  expect(
    addresses(
      { ...sequential, kind: "strided", stride: "1" },
      { ...config, alignment: "unaligned" },
    ),
  ).toEqual([248n, 249n, 250n, 251n]);
  expect(
    addresses(
      { ...sequential, start: "9007199254740994", count: "2" },
      { ...config, addressBits: 64, capacity: 1n << 64n },
    ),
  ).toEqual([9007199254740994n, 9007199254740996n]);
});
it("replays an independent fixed-seed vector with interleaved generators", () => {
  const expected = [8n, 10n, 28n, 22n, 14n, 20n];
  expect(addresses(random)).toEqual(expected);
  expect(addresses({ ...random, seed: "0xffffffff" })).toEqual([
    8n,
    8n,
    6n,
    22n,
    24n,
    28n,
  ]);
  expect(addresses(random)).toEqual(expected);
  expect(
    addresses({ ...random, slots: "1", start: "254", count: "1" }),
  ).toEqual([254n]);
});
it("accepts the exact count endpoints", () => {
  expect(addresses({ ...random, count: "0" })).toEqual([]);
  expect(addresses({ ...random, count: "4096" })).toHaveLength(4096);
});
it.each([
  [null, "workload"],
  [{ kind: "other" }, "kind"],
  [{ ...random, extra: 1 }, "extra"],
  [{ ...random, seed: "4294967296" }, "seed"],
  [{ ...random, seed: "-1" }, "seed"],
  [{ ...random, slots: "128" }, "slots"],
  [{ ...random, slots: "0" }, "slots"],
  [{ ...random, slots: "4294967297" }, "slots"],
  [{ ...random, count: "4097" }, "count"],
  [{ ...random, count: "1e2" }, "count"],
  [{ ...sequential, size: 4 }, "size"],
  [{ ...sequential, start: "1" }, "start"],
  [{ ...sequential, start: "0x100" }, "start"],
  [{ ...sequential, count: "5" }, "operation 5.address"],
  [{ ...sequential, kind: "strided", stride: "0" }, "stride"],
  [{ ...sequential, kind: "strided", stride: "3" }, "stride"],
  [{ ...sequential, kind: "strided", stride: "4" }, "operation 3.address"],
] as const)("rejects invalid spec %o", (spec, field) => {
  expect(prepareWorkload(spec as WorkloadSpec, config)).toMatchObject({
    ok: false,
    diagnostic: { field },
  });
});
it("validates configurations even for empty traces", () => {
  expect(
    prepareWorkload({ kind: "custom", text: "" }, { ...config, capacity: 0n }),
  ).toMatchObject({ ok: false, diagnostic: { field: "capacity" } });
});
function custom(text: string) {
  return prepareWorkload({ kind: "custom", text }, config);
}
it("reads whitespace-delimited traces with exact values and empty lines", () => {
  expect(custom(" \n\t")).toEqual({ ok: true, value: [] });
  expect(
    custom(" write 0xF8 8 0xffffffffffffffff\r\n\nread\t255 0x1 "),
  ).toEqual({
    ok: true,
    value: [
      { kind: "write", address: 248n, size: 8, value: (1n << 64n) - 1n },
      { kind: "read", address: 255n, size: 1 },
    ],
  });
});
it.each([
  ["r 0 1", "operation"],
  ["write 1 1", "operation"],
  ["read 0 1 2", "operation"],
  ["read 0xz 1", "address"],
  ["read 1 2", "address"],
  ["read 0 4", "size"],
  ["write 0 1 256", "value"],
  ["write 0 1 -1", "value"],
])("reports physical line and field for %s", (line, field) => {
  expect(custom("read 0 1\r\n\r\n" + line)).toMatchObject({
    ok: false,
    diagnostic: { field: "line 3." + field },
  });
});
it("bounds imported text and operations", () => {
  expect(custom(" ".repeat(1048577))).toMatchObject({
    ok: false,
    diagnostic: { field: "text" },
  });
  expect(custom("read 0 1\n".repeat(4097))).toMatchObject({
    ok: false,
    diagnostic: { field: "line 4097" },
  });
});
it("discards draws in the incomplete bin for large non-power-of-two windows", () => {
  const target = { ...config, addressBits: 32, capacity: 1n << 32n };
  // The third and fourth LCG outputs exceed 2^31 and must both be skipped.
  expect(
    addresses(
      {
        ...random,
        seed: "1",
        slots: "2147483649",
        start: "0",
        size: 1,
        count: "3",
      },
      target,
    ),
  ).toEqual([1015568748n, 1586005467n, 217083232n]);
});

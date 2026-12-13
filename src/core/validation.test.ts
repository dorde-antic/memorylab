import { it, expect } from "vitest";
import {
  createSimulation,
  parseAddress,
  formatAddress,
  validateConfig,
  type Config,
  type Operation,
} from "./index.ts";

const config: Config = {
  addressBits: 5,
  capacity: 19n,
  initialByte: 0,
  accessSizes: [1, 2],
  byteOrder: "little",
  alignment: "natural",
  readLatency: 0n,
  writeLatency: 1n,
};
function start() {
  const init = createSimulation(config);
  if (!init.ok) throw Error("invalid fixture");
  return init.value;
}
it.each([
  null,
  undefined,
  {},
  "text",
  { 0: { kind: "write", size: 1, address: 0n, value: 7n }, length: 1 },
])("rejects non-array batch %o without execution", (input) => {
  const sim = start();
  const before = sim.snapshot();
  expect(sim.run(input as unknown as Operation[])).toMatchObject([
    {
      ok: false,
      events: [],
      diagnostic: { field: "operations", code: "shape" },
    },
  ]);
  expect(sim.snapshot()).toEqual(before);
});
it.each([
  ["0", 1, 0n, "0x0"],
  ["01", 1, 1n, "0x1"],
  ["0X00AB", 8, 171n, "0xab"],
  ["2147483648", 32, 2147483648n, "0x80000000"],
  ["4294967296", 33, 4294967296n, "0x100000000"],
  ["0x20000000000001", 54, 9007199254740993n, "0x20000000000001"],
  ["18446744073709551615", 64, 18446744073709551615n, "0xffffffffffffffff"],
] as const)(
  "converts %s without intermediate numbers",
  (text, bits, value, hex) => {
    expect(parseAddress(text, bits)).toEqual({ ok: true, value });
    expect(formatAddress(value, bits, 16)).toEqual({ ok: true, value: hex });
    expect(formatAddress(value, bits)).toEqual({
      ok: true,
      value: String(value),
    });
  },
);
it.each([
  "",
  "-1",
  " 1",
  "+1",
  "0x",
  "1.5",
  "1e2",
  "0xfg",
  "1_0",
  "1\n",
  "0b11",
  "0x100",
  "256",
  "9".repeat(100),
])("rejects invalid 8-bit address %s", (text) =>
  expect(parseAddress(text, 8).ok).toBe(false),
);
it("bounds width independently of capacity", () => {
  expect(parseAddress("31", 5)).toEqual({ ok: true, value: 31n });
  expect(parseAddress("0", 0).ok).toBe(false);
  expect(formatAddress(-1n, 5).ok).toBe(false);
  expect(formatAddress(32n, 5).ok).toBe(false);
  expect(formatAddress(0n, 5, 2 as 10).ok).toBe(false);
  expect(
    validateConfig({ ...config, addressBits: 4096, capacity: 2n ** 4096n }).ok,
  ).toBe(true);
});
it.each([
  ["addressBits", 0],
  ["addressBits", 1.5],
  ["addressBits", 4097],
  ["addressBits", NaN],
  ["capacity", 0n],
  ["capacity", -1n],
  ["capacity", 33n],
  ["capacity", 16],
  ["readLatency", -1n],
  ["writeLatency", -1n],
  ["readLatency", 1],
  ["writeLatency", undefined],
  ["initialByte", -1],
  ["initialByte", 256],
  ["initialByte", 1.1],
  ["accessSizes", []],
  ["accessSizes", "1"],
  ["accessSizes[0]", [3]],
  ["accessSizes[1]", [1, 1]],
  ["byteOrder", "middle"],
  ["alignment", false],
  ["unknown", true],
] as const)("diagnoses config field %s carrying %o", (field, value) => {
  const invalid = { ...config, [field.split("[")[0]!]: value };
  expect(createSimulation(invalid)).toMatchObject({
    ok: false,
    diagnostic: {
      field,
      message: expect.any(String),
      received: expect.any(String),
    },
  });
});
it("rejects widths exceeding physical capacity and malformed objects", () => {
  expect(validateConfig({ ...config, capacity: 1n })).toMatchObject({
    ok: false,
    diagnostic: { field: "accessSizes[1]" },
  });
  expect(validateConfig(null).ok).toBe(false);
});
const read = { kind: "read", size: 1, address: 0n };
it.each([
  [null, "operation"],
  [[], "operation"],
  [{}, "kind"],
  [{ ...read, kind: "Read" }, "kind"],
  [{ ...read, address: 0 }, "address"],
  [{ ...read, address: "0x0" }, "address"],
  [{ ...read, size: 1.5 }, "size"],
  [{ ...read, size: 4 }, "size"],
  [{ ...read, value: 0n }, "value"],
  [{ ...read, kind: "write" }, "value"],
  [{ ...read, kind: "write", value: 1 }, "value"],
  [{ ...read, kind: "write", value: 256n }, "value"],
  [{ ...read, size: 2, address: 1n }, "address"],
  [{ ...read, size: 2, address: 18n }, "address"],
  [{ ...read, foo: 1 }, "foo"],
] as const)("rejects malformed or unavailable request %o", (payload, field) => {
  const sim = start();
  const before = sim.snapshot();
  expect(sim.execute(payload as Operation)).toMatchObject({
    ok: false,
    diagnostic: { field },
    events: [],
  });
  expect(sim.snapshot()).toEqual(before);
});

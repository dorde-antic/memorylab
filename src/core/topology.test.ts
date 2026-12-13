import { expect, it } from "vitest";
import { validateHierarchy } from "./topology.ts";

const first = {
  id: "near",
  next: "far",
  capacity: 48n,
  lineSize: 3,
  ways: 2,
  lookupLatency: 1n,
  replacement: "fifo",
  allocation: "write-allocate",
  writePolicy: "write-back",
};
const last = {
  ...first,
  id: "far",
  next: "ram",
  capacity: 6n,
  replacement: "lru",
};

it.each([null, undefined, {}, 42, []])(
  "requires a nonempty array (%j)",
  (input) => {
    expect(validateHierarchy(input, 96n)).toMatchObject({
      ok: false,
      diagnostic: { code: "shape", field: "hierarchy" },
    });
  },
);
it.each([null, new Map(), undefined, []])(
  "rejects malformed entries (%j)",
  (input) => {
    expect(validateHierarchy([first, input], 96n)).toMatchObject({
      ok: false,
      diagnostic: { code: "shape", field: "hierarchy[1]" },
    });
  },
);
it.each(["", " ", "\tfar", "far ", "ram", "near", null, 42])(
  "rejects reserved, duplicate and malformed IDs (%j)",
  (id) => {
    expect(validateHierarchy([first, { ...last, id }], 96n)).toMatchObject({
      ok: false,
      diagnostic: { field: "hierarchy[1].id" },
    });
  },
);
it.each(["near", "ram", "absent", " far", "", null, undefined])(
  "rejects invalid first links (%j)",
  (next) => {
    expect(validateHierarchy([{ ...first, next }, last], 96n)).toMatchObject({
      ok: false,
      diagnostic: { field: "hierarchy[0].next" },
    });
  },
);
it.each(["near", "far", "absent"])(
  "requires final RAM termination even for cycles (%s)",
  (next) => {
    expect(validateHierarchy([first, { ...last, next }], 96n)).toMatchObject({
      ok: false,
      diagnostic: {
        field: "hierarchy[1].next",
        message: expect.stringContaining("ram"),
      },
    });
  },
);
it("reports the earliest link skipping an intermediate cache", () => {
  expect(
    validateHierarchy([first, { ...first, id: "middle" }, last], 96n),
  ).toMatchObject({
    ok: false,
    diagnostic: {
      field: "hierarchy[0].next",
      message: expect.stringContaining("middle"),
    },
  });
});
it.each([
  ["lineSize", 1, "unsupported"],
  ["capacity", 7n, "range"],
  ["replacement", "random", "unsupported"],
  ["lookupLatency", -1n, "range"],
  ["unexpected", 1, "unsupported"],
] as const)("locates the nested %s diagnostic", (field, value, code) => {
  expect(
    validateHierarchy([first, { ...last, [field]: value }], 96n),
  ).toMatchObject({
    ok: false,
    diagnostic: {
      field: "hierarchy[1]." + field,
      code,
      received: String(value),
    },
  });
});
it("detaches every level while accepting decreasing capacities and different policies", () => {
  const input = [{ ...first }, { ...last }];
  const result = validateHierarchy(input, 96n);
  expect(result).toEqual({ ok: true, value: [first, last] });
  if (result.ok) {
    expect(result.value).not.toBe(input);
    result.value.forEach((level, i) => expect(level).not.toBe(input[i]));
    for (const level of input) level.capacity = 0n;
    input.reverse();
    expect(result.value).toEqual([first, last]);
  }
});
it.each([1, 3, 7])("validates %i ordered levels", (depth) => {
  const input = Array.from({ length: depth }, (_, i) => ({
    ...first,
    id: "bank" + i,
    next: i + 1 === depth ? "ram" : "bank" + (i + 1),
  }));
  expect(validateHierarchy(input, 96n)).toEqual({ ok: true, value: input });
});

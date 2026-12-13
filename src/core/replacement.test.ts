import { it, expect } from "vitest";
import { replacementOrder } from "./replacement.ts";
it.each([
  ["lru", 1],
  ["fifo", 0],
] as const)("tracks %s independently per set", (name, victim) => {
  const a = replacementOrder(name),
    b = replacementOrder(name);
  a.fill(0);
  a.fill(1);
  a.hit(0);
  expect(a.victim()).toBe(victim);
  a.fill(victim);
  expect(a.victim()).toBe(1 - victim);
  expect(b.snapshot()).toEqual([]);
  expect(a.snapshot()).toHaveLength(2);
});

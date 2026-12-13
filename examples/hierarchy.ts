import { createSimulation, exampleHierarchy } from "../src/core/index.ts";
const result = createSimulation({
  addressBits: 32,
  capacity: 2n ** 32n,
  initialByte: 0,
  accessSizes: [1],
  byteOrder: "little",
  alignment: "natural",
  readLatency: 80n,
  writeLatency: 90n,
  hierarchy: exampleHierarchy(),
});
if (!result.ok) throw Error(result.diagnostic.message);
const sim = result.value;
// Nine distinct lines at this stride contend for eight ways in L1.
for (let i = 0; i < 9; i++)
  sim.execute({ kind: "read", size: 1, address: BigInt(i) * 4096n });
for (let i = 0; i < 2; i++) {
  const result = sim.execute({ kind: "read", size: 1, address: 0n });
  if (!result.ok) throw Error(result.diagnostic.message);
  console.log(
    result.events.filter((e) => e.kind === "lookup" || e.kind === "advanced"),
  );
}
const { levels, ram, time } = sim.snapshot();
console.log(
  levels?.map(({ id, hits, misses, lookupTicks }) => ({
    id,
    hits,
    misses,
    lookupTicks,
  })),
  ram,
  time,
);

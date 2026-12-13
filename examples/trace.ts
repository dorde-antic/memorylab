import { createSimulation } from "../src/core/index.ts";

const result = createSimulation({
  addressBits: 64,
  capacity: 1n << 60n,
  initialByte: 0,
  accessSizes: [1, 2, 4, 8],
  alignment: "natural",
  byteOrder: "little",
  readLatency: 3n,
  writeLatency: 5n,
});
if (!result.ok) throw Error(result.diagnostic.message);
const simulation = result.value;
const trace = simulation.run([
  { kind: "write", size: 2, address: 0x20000000000000n, value: 0xabcdn },
  { kind: "read", size: 1, address: 0x20000000000001n },
]);
console.log(trace, simulation.snapshot());

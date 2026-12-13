import { createSimulation } from "../src/core/index.ts";
for (const replacement of ["lru", "fifo"] as const) {
  const result = createSimulation({
    addressBits: 8,
    capacity: 64n,
    initialByte: 0,
    accessSizes: [1],
    byteOrder: "little",
    alignment: "natural",
    readLatency: 7n,
    writeLatency: 11n,
    cache: {
      capacity: 8n,
      lineSize: 4,
      ways: 2,
      lookupLatency: 2n,
      replacement,
      writePolicy: "write-back",
      allocation: "write-allocate",
    },
  });
  if (!result.ok) throw Error(result.diagnostic.message);
  const simulation = result.value;
  for (const address of [0n, 4n, 1n, 8n, 2n]) {
    const access = simulation.execute({ kind: "read", size: 1, address });
    if (!access.ok) throw Error(access.diagnostic.message);
    const lookup = access.events.find((event) => event.kind === "lookup");
    if (!lookup) throw Error("Missing lookup");
    console.log(
      replacement,
      address,
      lookup.hit ? "hit" : "miss",
      simulation.snapshot().time,
    );
  }
}

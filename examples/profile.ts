import { performance } from "node:perf_hooks";
import { createHash } from "node:crypto";
import {
  exampleHierarchy,
  exampleNuma,
  compareWorkload,
  runNuma,
  type Config,
  type WorkloadSpec,
} from "../src/core/index.ts";

const classic: Config = {
  capacity: 1n << 32n,
  addressBits: 32,
  initialByte: 0,
  readLatency: 80n,
  writeLatency: 90n,
  alignment: "unaligned",
  accessSizes: [1, 2, 4, 8],
  byteOrder: "little",
  hierarchy: exampleHierarchy(),
};
const base = { start: "0", size: 1, count: "4096" };
const random: WorkloadSpec = {
  ...base,
  kind: "random",
  slots: "1048576",
  seed: "42",
};
const wide = {
  ...classic,
  initialByte: 171,
  hierarchy: exampleHierarchy().map((l) => ({ ...l, lineSize: 4096 })),
};
const runs = {
  repeated: () =>
    compareWorkload({ ...base, kind: "repeated" }, classic, classic),
  sequential: () =>
    compareWorkload({ ...base, kind: "sequential" }, classic, classic),
  random: () => compareWorkload(random, classic, classic),
  msi: () =>
    runNuma(random, classic, {
      ...exampleNuma(),
      mode: "msi",
      privateLevels: 1,
    }),
  wide: () =>
    compareWorkload(
      { ...base, kind: "strided", stride: "4096", count: "32" },
      wide,
      wide,
    ),
};
for (const [name, run] of Object.entries(runs)) {
  let hash = "";
  const times = [];
  for (let i = 0; i < 6; i++) {
    const start = performance.now();
    const result = run();
    const ms = performance.now() - start;
    if (!result.ok) throw Error(result.diagnostic.message);
    const digest = createHash("sha256")
      .update(
        JSON.stringify(result.value, (_, v: unknown) =>
          typeof v === "bigint" ? String(v) : v,
        ),
      )
      .digest("hex");
    if (i && digest !== hash) throw Error("Non-deterministic " + name);
    hash = digest;
    if (i) times.push(ms);
  }
  console.log(name, times.sort((a, b) => a - b)[2]!.toFixed(1) + " ms", hash);
}

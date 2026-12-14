import {
  exampleNuma,
  type CacheLevel,
  type Config,
  type NumaTopology,
} from "../core";
import { presets, ramPreset } from "./architecture.ts";

export type Experiment = { lesson: string; a: Config; b: Config; text: string };
export type Lesson = Experiment & {
  title: string;
  goal: string;
  hint: string;
  retry: string;
  metric:
    "ticks" | "evictions" | "remote requests" | "false sharing invalidations";
  routes?: { a: NumaTopology; b: NumaTopology };
};

const classic = presets[0]!.config;
const small = presets[1]!.config;
function cache(changes: Partial<CacheLevel>): Config {
  return { ...small, hierarchy: [{ ...small.hierarchy![0]!, ...changes }] };
}
const reads = (...addresses: number[]) =>
  addresses.map((address) => "read " + address + " 1").join("\n");
const topology = exampleNuma();
const msi: NumaTopology = { ...topology, mode: "msi", privateLevels: 1 };

export const lessons: readonly Lesson[] = [
  {
    lesson: "reuse",
    title: "When a cache pays off",
    goal: "Compare a cold read and a repeat against direct RAM.",
    hint: "A first lookup costs time even when it misses. Look for an opportunity to reuse the line.",
    retry: "Remove the second read. Does the same side still finish first?",
    metric: "ticks",
    a: classic,
    b: ramPreset.config,
    text: reads(0, 0),
  },
  {
    lesson: "spatial",
    title: "Neighbors in a line",
    goal: "Test how line size changes the cost of adjacent reads.",
    hint: "Compare the line sizes. Which addresses can share a fill?",
    retry: "Space the addresses 8 bytes apart and run again.",
    metric: "ticks",
    a: cache({ lineSize: 4 }),
    b: cache({ lineSize: 1 }),
    text: reads(0, 1, 2, 3),
  },
  {
    lesson: "conflict",
    title: "Room in a set",
    goal: "Hold capacity constant while changing associativity.",
    hint: "Two blocks can map to the same set. A second way can hold a competing block.",
    retry:
      "Replace address 32 with 4. Check whether a line still has to leave.",
    metric: "evictions",
    a: cache({ ways: 1 }),
    b: small,
    text: reads(0, 32, 0),
  },
  {
    lesson: "replacement",
    title: "Who leaves first?",
    goal: "Compare LRU and FIFO in a two-line cache.",
    hint: "A hit refreshes LRU order. FIFO keeps arrival order.",
    retry: "Remove the third read and compare the final access again.",
    metric: "ticks",
    a: cache({ capacity: 8n }),
    b: cache({ capacity: 8n, replacement: "fifo" }),
    text: reads(0, 4, 0, 8, 0),
  },
  {
    lesson: "placement",
    title: "Follow the page",
    goal: "Compare alternating cores against a pinned workload with all levels private.",
    hint: "First-touch keeps the page on the node that first reaches RAM.",
    retry: "Keep only the first read. Which side now needs a remote request?",
    metric: "remote requests",
    a: classic,
    b: classic,
    text: reads(0, 0),
    routes: {
      a: { ...topology, privateLevels: 3 },
      b: { ...topology, privateLevels: 3, affinity: ["C0"] },
    },
  },
  {
    lesson: "sharing",
    title: "Different bytes, same line",
    goal: "Identify false sharing between two writers using MSI.",
    hint: "Ownership applies to a whole line. An invalidation can affect a core that only touched different bytes.",
    retry:
      "Write to address 0 twice. Compare invalidations with false sharing.",
    metric: "false sharing invalidations",
    a: small,
    b: cache({ lineSize: 1 }),
    text: "write 0 1 17\nwrite 1 1 34",
    routes: { a: msi, b: msi },
  },
  {
    lesson: "prefetch",
    title: "The cost of reading ahead",
    goal: "Compare demand reads with blocking next-line prefetch.",
    hint: "A prefetch costs ticks on the issuing core. Check which node would otherwise serve the next read.",
    retry: "Remove the last read. Is the extra fetch still worth its cost?",
    metric: "ticks",
    a: classic,
    b: classic,
    text: reads(0, 64),
    routes: { a: topology, b: { ...topology, mode: "next-line" } },
  },
];
export function startingInputs({ lesson, a, b, text }: Lesson): Experiment {
  return { lesson, a, b, text };
}

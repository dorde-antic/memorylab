import { hex, ticks } from "./format";
import {
  createSimulation,
  type Operation,
  compareWorkload,
  prepareNuma,
  prepareWorkload,
  runNuma,
  validateConfig,
  type Config,
  type NumaReport,
  type RunSummary,
  type Result,
} from "../core";
import { lessons, type Experiment, type Lesson } from "./lessons";

export type Prediction = "A" | "B" | "Tie";
const replayLimit = 32;
function eventSummary(config: Config, operations: Operation[]) {
  const sim = unwrap(createSimulation(config), "");
  return operations.slice(0, replayLimit).map((op) => {
    const result = sim.execute(op);
    if (!result.ok) throw Error(result.diagnostic.message);
    return (
      hex(op.address) +
      " · " +
      result.events
        .flatMap((e) => {
          if (e.kind === "lookup")
            return [(e.level ?? "Cache") + (e.hit ? " hit" : " miss")];
          if (e.kind === "eviction") return ["evicted " + hex(e.address)];
          if (e.kind === "advanced") return [ticks(e.latency)];
          return [];
        })
        .join(" → ")
    );
  });
}
type Evidence = {
  steps: string[];
  ticks: bigint;
  evictions?: bigint;
  "remote requests"?: bigint;
  "false sharing invalidations"?: bigint;
  explanation: string;
};

function unwrap<T>(r: Result<T>, prefix: string): T {
  if (!r.ok)
    throw Error(
      [prefix, r.diagnostic.field, r.diagnostic.message]
        .filter(Boolean)
        .join(" · "),
    );
  return r.value;
}

function cacheEvidence(run: RunSummary, operations: Operation[]): Evidence {
  const first = run.levels[0];
  const explanation = first
    ? `${first.id} served ${first.hits} of ${first.lookups} lookups from cache. Misses: ${first.misses}. Evictions across all levels: ${run.evictions}.`
    : `RAM directly served ${run.metrics.operations} operations.`;
  return {
    steps: eventSummary(run.config, operations),
    ticks: run.metrics.totalLatency,
    evictions: run.evictions,
    explanation,
  };
}
function routeEvidence(run: NumaReport): Evidence {
  const mode = run.topology.mode;
  const extra =
    mode === "msi"
      ? ` Invalidations: ${run.invalidations}. Disjoint byte ranges: ${run.falseSharing}.`
      : mode === "next-line"
        ? ` Prefetches: ${run.prefetches}, costing ${run.prefetchTicks} ticks within the total.`
        : "";
  const transfer = run.demands
    .flatMap((d) => d.transfers)
    .find((t) => !t.local);
  const path = transfer
    ? ` First remote transfer went from node ${transfer.source} to node ${transfer.destination}.`
    : "";
  const steps = run.demands
    .slice(0, replayLimit)
    .map((d) =>
      [
        d.core + " · " + hex(d.operation.address),
        ...d.lookups.map((l) => l.level + (l.hit ? " hit" : " miss")),
        ...d.transitions
          .filter((t) => t.cause === "invalidate")
          .map(
            (t) =>
              "invalidated " +
              t.core +
              (t.sharing === "false" ? " (false sharing)" : ""),
          ),
        ...d.transfers.map((t) => (t.local ? "local" : "remote") + " RAM"),
        ...(d.prefetch ? ["prefetched " + hex(d.prefetch.address)] : []),
        ticks(d.latency),
      ].join(" · "),
    );
  return {
    steps,
    ticks: run.totalLatency,
    "remote requests": BigInt(run.remote),
    "false sharing invalidations": BigInt(run.falseSharing),
    explanation: `RAM served ${run.local} local and ${run.remote} remote requests in ${run.memoryTicks} ticks.${path}${extra}`,
  };
}
export function lessonFor(id: string): Lesson {
  const lesson = lessons.find((l) => l.lesson === id);
  if (!lesson) throw Error("Unknown lesson.");
  return lesson;
}
function evidence(input: Experiment, lesson: Lesson) {
  const spec = { kind: "custom", text: input.text } as const;
  if (!input.text.trim())
    throw Error("Add at least one operation to test a prediction.");
  if (lesson.routes) {
    const a = unwrap(runNuma(spec, input.a, lesson.routes.a), "A");
    const b = unwrap(runNuma(spec, input.b, lesson.routes.b), "B");
    return {
      a: routeEvidence(a),
      b: routeEvidence(b),
      count: a.demands.length,
    };
  }
  const report = unwrap(compareWorkload(spec, input.a, input.b), "");
  return {
    a: cacheEvidence(report.a, report.operations),
    b: cacheEvidence(report.b, report.operations),
    count: report.operations.length,
  };
}
export function grade(input: Experiment, prediction: Prediction) {
  const lesson = lessonFor(input.lesson);
  const { a, b, count } = evidence(input, lesson);
  const metric = lesson.metric;
  const left = a[metric],
    right = b[metric];
  if (left === undefined || right === undefined)
    throw Error("This metric is unavailable for the selected experiment.");
  const delta = left - right;
  const answer = delta === 0n ? "Tie" : delta < 0n ? "A" : "B";
  const summary =
    delta === 0n
      ? `Tie · ${metric} per side: ${left}.`
      : `${answer} had fewer ${metric}. A recorded ${left} and B recorded ${right}.`;
  return { a, b, count, answer, correct: answer === prediction, summary };
}

const prefix = "#learn=";
const limit = 16384;
export function shareFragment(input: Experiment) {
  const { lesson, a, b, text } = input;
  const json = JSON.stringify(
    { version: 1, lesson, a, b, text },
    (_, value: unknown) => (typeof value === "bigint" ? String(value) : value),
  );
  const hash = prefix + encodeURIComponent(json);
  if (hash.length > limit)
    throw Error("Shorten the trace or configuration to share this lesson.");
  return hash;
}

function architecture(
  value: unknown,
  side: string,
  text: string,
  lesson: Lesson,
): Config {
  const config = unwrap(validateConfig(value), side);
  const spec = { kind: "custom", text } as const;
  if (lesson.routes)
    unwrap(
      prepareNuma(spec, config, lesson.routes[side === "A" ? "a" : "b"]),
      side,
    );
  else unwrap(prepareWorkload(spec, config), side);
  return config;
}
// Validate links without dispatching user-supplied operations.
export function readFragment(hash: string): Experiment | undefined {
  if (!hash.startsWith(prefix)) return;
  if (hash.length > limit) throw Error("This experiment link is too long.");
  let data: unknown;
  try {
    data = JSON.parse(
      decodeURIComponent(hash.slice(prefix.length)),
      (key, value: unknown) =>
        ["capacity", "readLatency", "writeLatency", "lookupLatency"].includes(
          key,
        ) &&
        typeof value === "string" &&
        /^\d+$/.test(value)
          ? BigInt(value)
          : value,
    );
  } catch {
    throw Error("Malformed experiment link.");
  }
  if (
    !data ||
    typeof data !== "object" ||
    Object.keys(data).sort().join(",") !== "a,b,lesson,text,version"
  )
    throw Error("Incomplete experiment link.");
  const { version, lesson, text, a, b } = data as Record<string, unknown>;
  if (
    version !== 1 ||
    typeof lesson !== "string" ||
    typeof text !== "string" ||
    !text.trim()
  )
    throw Error("Invalid experiment version, lesson or trace.");
  const content = lessonFor(lesson);
  return {
    lesson,
    text,
    a: architecture(a, "A", text, content),
    b: architecture(b, "B", text, content),
  };
}

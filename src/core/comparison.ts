import type {
  Config,
  Failure,
  Operation,
  Result,
  Snapshot,
} from "./contracts.ts";
import { createSimulation } from "./simulation.ts";
import { cacheRatios } from "./inspection.ts";
import { prepareWorkload, type WorkloadSpec } from "./workload.ts";

function locality(operations: readonly Operation[]) {
  const seen = new Set<bigint>();
  let adjacent = 0,
    reused = 0;
  let previous: Operation | undefined;
  for (const op of operations) {
    if (seen.has(op.address)) reused++;
    seen.add(op.address);
    if (
      previous &&
      (previous.address + BigInt(previous.size) === op.address ||
        op.address + BigInt(op.size) === previous.address)
    )
      adjacent++;
    previous = op;
  }
  return {
    adjacent,
    pairs: Math.max(0, operations.length - 1),
    reused,
    distinctStarts: seen.size,
  };
}

function summarize({ config, metrics, levels, cache }: Snapshot) {
  const caches = levels ?? (cache ? [cache] : []);
  return {
    config,
    metrics,
    levels: caches.map((entry, i) => ({
      id: config.hierarchy?.[i]?.id ?? "cache",
      lookups: entry.lookups,
      hits: entry.hits,
      misses: entry.misses,
      evictions: entry.evictions,
      ratios: cacheRatios(entry),
    })),
    evictions: caches.reduce((sum, c) => sum + c.evictions, 0n),
  };
}
export type RunSummary = ReturnType<typeof summarize>;
export interface Comparison {
  format: "memorylab-comparison-v1";
  workload: WorkloadSpec;
  operations: Operation[];
  locality: ReturnType<typeof locality>;
  a: RunSummary;
  b: RunSummary;
}

function at(prefix: string, failure: Failure): Failure {
  const { diagnostic } = failure;
  return {
    ok: false,
    diagnostic: { ...diagnostic, field: prefix + "." + diagnostic.field },
  };
}

function run(
  config: Config,
  operations: readonly Operation[],
): Result<RunSummary> {
  const boot = createSimulation(config);
  if (!boot.ok) return boot;
  // Consume events one operation at a time. Never retain entire batch histories.
  for (const [index, op] of operations.entries()) {
    const result = boot.value.execute(op);
    if (!result.ok) return at("operation " + (index + 1), result);
  }
  return { ok: true, value: summarize(boot.value.snapshot()) };
}

export function compareWorkload(
  spec: WorkloadSpec,
  a: Config,
  b: Config,
): Result<Comparison> {
  const prepared = prepareWorkload(spec, a);
  if (!prepared.ok) return at("A", prepared);
  // Validate the full specification (including unsampled slots) against B.
  // Both engines consume the same canonical array, regardless of architecture.
  const compatible = prepareWorkload(spec, b);
  if (!compatible.ok) return at("B", compatible);
  const operations = prepared.value;
  const first = run(a, operations);
  if (!first.ok) return at("A", first);
  const second = run(b, operations);
  if (!second.ok) return at("B", second);
  return {
    ok: true,
    value: {
      format: "memorylab-comparison-v1",
      workload: { ...spec },
      operations,
      locality: locality(operations),
      a: first.value,
      b: second.value,
    },
  };
}
export function exportComparison(report: Comparison): string {
  return JSON.stringify(
    report,
    (_, value: unknown) => (typeof value === "bigint" ? String(value) : value),
    2,
  );
}

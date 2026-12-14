import type {
  CacheLevel,
  Config,
  MemoryComponent,
  Operation,
  Result,
} from "./contracts.ts";
import { directory, type Transition } from "./coherence.ts";
import { cacheStage } from "./cache.ts";
import { createHierarchy } from "./hierarchy.ts";
import { createMemory } from "./memory.ts";
import { validateConfig } from "./validation.ts";
import { reject } from "./diagnostics.ts";
import { checkTopology, type NumaTopology } from "./numa-topology.ts";
import { prepareWorkload, type WorkloadSpec } from "./workload.ts";

type Extra = "intervention" | "prefetch";
interface Transfer {
  source: number;
  extra?: Extra;
  address: bigint;
  size: number;
  kind: Operation["kind"];
  destination: number;
  local: boolean;
  latency: bigint;
}
interface Demand {
  core: string;
  processor: string;
  source: number;
  operation: Operation;
  value: bigint;
  latency: bigint;
  transitions: Transition[];
  prefetch?: { address: bigint; latency: bigint };
  lookups: { extra?: Extra; level: string; shared: boolean; hit: boolean }[];
  transfers: Transfer[];
}
export interface NumaReport {
  config: Config;
  topology: NumaTopology;
  workload: WorkloadSpec;
  demands: Demand[];
  local: number;
  remote: number;
  totalLatency: bigint;
  memoryTicks: bigint;
  invalidations: number;
  falseSharing: number;
  prefetches: number;
  prefetchTicks: bigint;
}

function schedule(t: NumaTopology, i: number) {
  return t.affinity[i % t.affinity.length]!;
}

// Without coherence even disjoint bytes can conflict on a dirty private line.
function checkSharing(ops: Operation[], t: NumaTopology, line: bigint) {
  if (!t.privateLevels) return;
  const owners = new Map<
    bigint,
    { core: string; multiple: boolean; written: boolean }
  >();
  for (const [i, op] of ops.entries()) {
    const core = schedule(t, i);
    const last = (op.address + BigInt(op.size) - 1n) / line;
    for (let block = op.address / line; block <= last; block++) {
      const state = owners.get(block) ?? {
        core,
        multiple: false,
        written: false,
      };
      state.multiple ||= core !== state.core;
      state.written ||= op.kind === "write";
      if (state.multiple && state.written)
        return reject(
          "unsupported",
          `operation ${i + 1}.address`,
          `Private line ${block} is shared across cores and written. Pin to one core or set privateLevels to 0.`,
          op.address,
        );
      owners.set(block, state);
    }
  }
}

export function prepareNuma(
  spec: WorkloadSpec,
  input: Config,
  settings: unknown,
): Result<{
  config: Config;
  chain: readonly CacheLevel[];
  topology: NumaTopology;
  operations: Operation[];
}> {
  const checked = validateConfig(input);
  if (!checked.ok) return checked;
  const config = checked.value;
  const chain: readonly CacheLevel[] =
    config.hierarchy ??
    (config.cache ? [{ ...config.cache, id: "cache", next: "ram" }] : []);
  const line = chain[0]?.lineSize ?? 1;
  const topology = checkTopology(settings, chain.length, line);
  if (!topology.ok) return topology;
  const t = topology.value;
  const first = chain[0];
  if (t.mode === "msi") {
    if (!first || t.privateLevels !== 1)
      return reject(
        "unsupported",
        "privateLevels",
        "MSI requires exactly one private cache level",
        t.privateLevels,
      );
    if (first.writePolicy !== "write-back")
      return reject(
        "unsupported",
        "writePolicy",
        "MSI requires write-back on the private level",
        first.writePolicy,
      );
    if (first.allocation !== "write-allocate")
      return reject(
        "unsupported",
        "allocation",
        "MSI requires write-allocate on the private level",
        first.allocation,
      );
  }
  if (t.mode === "next-line" && (!first || t.privateLevels !== 0))
    return reject(
      "unsupported",
      "privateLevels",
      "Next-line requires a cache and zero private levels",
      t.privateLevels,
    );
  const batch = prepareWorkload(spec, config);
  if (!batch.ok) return batch;
  const error = t.mode !== "msi" && checkSharing(batch.value, t, BigInt(line));
  if (error) return error;

  return {
    ok: true,
    value: { config, chain, topology: t, operations: batch.value },
  };
}

export function runNuma(
  spec: WorkloadSpec,
  input: Config,
  settings: unknown,
): Result<NumaReport> {
  const prepared = prepareNuma(spec, input, settings);
  if (!prepared.ok) return prepared;
  const { config, chain, topology: t, operations } = prepared.value;
  const first = chain[0];
  const line = first?.lineSize ?? 1;
  const report: NumaReport = {
    config,
    topology: t,
    workload: { ...spec },
    demands: [],
    local: 0,
    remote: 0,
    totalLatency: 0n,
    memoryTicks: 0n,
    invalidations: 0,
    falseSharing: 0,
    prefetches: 0,
    prefetchTicks: 0n,
  };
  const memory = createMemory(config);
  const pageSize = BigInt(t.pageSize);
  const homes = new Map<bigint, number>();
  const processors = new Map(
    t.processors.flatMap((p) => p.cores.map((core) => [core, p] as const)),
  );
  const shared = new Map(
    chain
      .slice(t.privateLevels)
      .map((level) => [level.id, cacheStage(level, config.byteOrder)]),
  );
  const ports = new Map<string, MemoryComponent>();
  const privateStages = new Map<string, ReturnType<typeof cacheStage>>();
  const interventions = new Map<string, MemoryComponent>();
  const coherent =
    t.mode === "msi" ? directory(line, config.byteOrder) : undefined;
  let extra: Extra | undefined;
  let transfers: Transfer[] = [];
  function port(core: string, source: number) {
    const existing = ports.get(core);
    if (existing) return existing;
    const ram: MemoryComponent = {
      ...memory,
      access(op) {
        const { value, latency: base } = memory.access(op);
        let latency = 0n;
        const end = op.address + BigInt(op.size);
        // With caches, aligned pages contain each entire line. RAM-only
        // demands may span several pages and pay once per fragment.
        for (let address = op.address; address < end;) {
          const page = address / pageSize;
          const boundary = (page + 1n) * pageSize;
          const next = boundary < end ? boundary : end;
          let destination: number;
          if (t.placement === "first-touch") {
            destination = homes.get(page) ?? source;
            homes.set(page, destination);
          } else if (t.placement === "interleave")
            destination = Number(page % BigInt(t.costs.length));
          else destination = t.placement;
          const ticks = base + BigInt(t.costs[source]![destination]!);
          const local = source === destination;
          transfers.push({
            source,
            ...(extra ? { extra } : {}),
            address,
            size: Number(next - address),
            kind: op.kind,
            destination,
            local,
            latency: ticks,
          });
          if (local) report.local++;
          else report.remote++;
          latency += ticks;
          address = next;
        }
        report.memoryTicks += latency;
        return { value, latency };
      },
    };
    if (coherent) {
      privateStages.set(core, cacheStage(chain[0]!, config.byteOrder));
      interventions.set(
        core,
        chain.length === 1
          ? ram
          : createHierarchy(
              chain.slice(1),
              config.byteOrder,
              ram,
              (l) => shared.get(l.id)!,
              "write-back",
            ),
      );
    }
    const path = chain.length
      ? createHierarchy(
          chain,
          config.byteOrder,
          ram,
          (level, order) =>
            shared.get(level.id) ??
            privateStages.get(core) ??
            cacheStage(level, order),
        )
      : ram;
    ports.set(core, path);
    return path;
  }
  for (const [i, operation] of operations.entries()) {
    const core = schedule(t, i);
    const { id: processor, node: source } = processors.get(core)!;
    transfers = [];
    const path = port(core, source);
    let latency = 0n;
    const lookups: Demand["lookups"] = [];
    function service(
      target: MemoryComponent,
      request: Operation,
      phase?: Extra,
    ) {
      extra = phase;
      const response = target.access(request);
      latency += response.latency;
      for (const a of response.actions ?? []) {
        if (a.kind === "lookup" && a.level !== undefined)
          lookups.push({
            level: a.level,
            shared: shared.has(a.level),
            hit: a.hit,
            ...(phase ? { extra: phase } : {}),
          });
      }
      return response;
    }
    const { value, transitions } = coherent
      ? coherent(
          core,
          operation,
          (part) => service(path, part),
          (peer, base, invalidate) => {
            const write = privateStages.get(peer)!.snoop(base, invalidate);
            if (write) service(interventions.get(peer)!, write, "intervention");
          },
        )
      : { value: service(path, operation).value, transitions: [] };
    for (const event of transitions) {
      if (event.cause === "invalidate") report.invalidations++;
      if (event.sharing === "false") report.falseSharing++;
    }
    let prefetch: Demand["prefetch"];
    if (t.mode === "next-line" && operation.kind === "read") {
      const last = lookups.filter((l) => l.level === first!.id).at(-1);
      const width = BigInt(line);
      const address =
        ((operation.address + BigInt(operation.size) - 1n) / width + 1n) *
        width;
      if (last && !last.hit && address < config.capacity) {
        const result = service(
          path,
          { kind: "read", address, size: line },
          "prefetch",
        );
        prefetch = { address, latency: result.latency };
        report.prefetches++;
        report.prefetchTicks += result.latency;
      }
    }
    report.demands.push({
      core,
      processor,
      source,
      operation,
      value,
      latency,
      lookups,
      transfers,
      transitions,
      ...(prefetch ? { prefetch } : {}),
    });
    report.totalLatency += latency;
  }
  return { ok: true, value: report };
}

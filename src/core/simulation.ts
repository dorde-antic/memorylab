import { createHierarchy } from "./hierarchy.ts";
import { createCache } from "./cache.ts";
import type {
  Config,
  Execution,
  Failure,
  LifecycleEvent,
  MemoryComponent,
  Operation,
  Simulation,
} from "./contracts.ts";
import { validateConfig, validateOperation } from "./validation.ts";
import { createMemory } from "./memory.ts";

export type Initialization =
  Failure | { ok: true; value: Simulation; events: [LifecycleEvent] };

export function createSimulation(input: Config): Initialization {
  const checked = validateConfig(input);
  if (!checked.ok) return checked;
  const config = checked.value;
  const ram = createMemory(config);
  return initialize(
    config,
    config.hierarchy
      ? createHierarchy(config.hierarchy, config.byteOrder, ram)
      : config.cache
        ? createCache(config.cache, config.byteOrder, ram)
        : ram,
  );
}

function initialize(config: Config, memory: MemoryComponent): Initialization {
  const copyConfig = () => ({
    ...config,
    ...(config.hierarchy
      ? { hierarchy: config.hierarchy.map((level) => ({ ...level })) }
      : {}),
    ...(config.cache ? { cache: { ...config.cache } } : {}),
    accessSizes: [...config.accessSizes],
  });
  const lifecycle = (kind: LifecycleEvent["kind"]): LifecycleEvent => ({
    kind,
    sequence: 0n,
    tick: 0n,
    config: copyConfig(),
  });
  const cold = () => ({
    reads: 0n,
    writes: 0n,
    bytesRead: 0n,
    bytesWritten: 0n,
    totalLatency: 0n,
  });
  let counters = cold();
  let sequence = 0n;
  function execute(input: Operation): Execution {
    const validated = validateOperation(input, config);
    if (!validated.ok) return { ...validated, events: [] };
    const operation = validated.value;
    const { kind, address, size } = operation;
    const start = counters.totalLatency;
    const { value, latency, actions = [] } = memory.access(operation);
    if (kind === "read") {
      counters.reads++;
      counters.bytesRead += BigInt(size);
    } else {
      counters.writes++;
      counters.bytesWritten += BigInt(size);
    }
    counters.totalLatency += latency;
    const operationId = counters.reads + counters.writes;
    const stamp = (tick: bigint) => ({
      component:
        config.cache || config.hierarchy
          ? ("cache" as const)
          : ("ram" as const),
      operationId,
      sequence: ++sequence,
      tick,
    });
    let tick = start;
    return {
      ok: true,
      value,
      events: [
        { ...stamp(start), kind: "started", operation },
        ...actions.map((action) => {
          const event = {
            ...stamp(tick),
            ...action,
            ...(action.kind === "ram-access"
              ? { component: "ram" as const }
              : {}),
          };
          tick += action.latency;
          return event;
        }),
        { ...stamp(tick), kind, address, size, value },
        { ...stamp(counters.totalLatency), kind: "advanced", latency },
        { ...stamp(counters.totalLatency), kind: "completed", value },
      ],
    };
  }
  const simulation: Simulation = {
    execute,
    run(operations) {
      if (!Array.isArray(operations))
        return [
          {
            ok: false,
            events: [],
            diagnostic: {
              code: "shape",
              field: "operations",
              message: "Supply an array of operations",
              received: operations === null ? "null" : typeof operations,
            },
          },
        ];
      return Array.from(operations, execute);
    },
    snapshot() {
      const operations = counters.reads + counters.writes;
      const averageLatency =
        operations === 0n
          ? null
          : { numerator: counters.totalLatency, denominator: operations };
      return {
        config: copyConfig(),
        time: counters.totalLatency,
        memory: memory.inspect(),
        ...memory.inspectHierarchy?.(),
        ...(memory.inspectCache ? { cache: memory.inspectCache() } : {}),
        metrics: { ...counters, operations, averageLatency },
      };
    },
    reset() {
      memory.reset();
      counters = cold();
      sequence = 0n;
      return lifecycle("reset");
    },
  };
  return { ok: true, value: simulation, events: [lifecycle("initialized")] };
}

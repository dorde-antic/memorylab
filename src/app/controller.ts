import {
  createSimulation,
  parseAddress,
  type Config,
  type Execution,
  type Diagnostic,
  type Operation,
  type OperationEvent,
  type Simulation,
  type Snapshot,
} from "../core/index";

export type OperationInput = {
  kind: Operation["kind"];
  address: string;
  size: number;
  value: string;
};

export type Trace = {
  operation: Operation;
  events: OperationEvent[];
  value: bigint;
  latency: bigint;
  id: bigint;
};

const maxTraces = 24;
const maxEvents = 4096;

/** Keep complete operations. An oversized newest trace is always replayable. */
function retain(newest: Trace, history: readonly Trace[]): Trace[] {
  const kept = [newest];
  let count = newest.events.length;
  for (const trace of history) {
    count += trace.events.length;
    if (count > maxEvents || kept.length === maxTraces) break;
    kept.push(trace);
  }
  return kept;
}

/** One live simulation. Moving the replay cursor only selects recorded events. */
export class Playground {
  private simulation: Simulation;
  private committed: Snapshot;
  private traces: Trace[] = [];
  private index = 0;
  private position = 0;

  constructor(config: Config) {
    const boot = createSimulation(config);
    if (!boot.ok)
      throw new RangeError(
        boot.diagnostic.field + ": " + boot.diagnostic.message,
      );
    this.simulation = boot.value;
    this.committed = this.simulation.snapshot();
  }

  get snapshot(): Snapshot {
    return this.committed;
  }
  get history(): readonly Trace[] {
    return this.traces;
  }
  get selected(): Trace | undefined {
    return this.traces[this.index];
  }
  get cursor(): number {
    return this.position;
  }
  get event(): OperationEvent | undefined {
    return this.selected?.events[this.position];
  }

  apply(config: Config): Diagnostic | undefined {
    const boot = createSimulation(config);
    if (!boot.ok) return boot.diagnostic;
    this.simulation = boot.value;
    this.committed = this.simulation.snapshot();
    this.clear();
  }

  execute(input: OperationInput): Diagnostic | undefined {
    const { size, kind } = input;
    const { addressBits, accessSizes } = this.committed.config;
    const address = parseAddress(input.address, addressBits);
    if (!address.ok) return address.diagnostic;
    let operation: Operation;
    if (kind === "write") {
      // Reuse the core's exact unsigned decimal/hex parser. The engine
      // validates the requested size and the value against that size.
      const value = parseAddress(input.value, 8 * Math.max(...accessSizes));
      if (!value.ok)
        return {
          ...value.diagnostic,
          field: "value",
          message:
            value.diagnostic.code === "range"
              ? "Use an unsigned value that fits the selected write size"
              : value.diagnostic.message,
        };
      operation = { kind, address: address.value, size, value: value.value };
    } else {
      operation = { kind, address: address.value, size };
    }
    const result = this.simulation.execute(operation);
    if (!result.ok) {
      const problem = result.diagnostic;
      if (problem.field === "value" && problem.code === "range")
        return {
          ...problem,
          message: `Enter a value from 0 to ${(1n << BigInt(8 * size)) - 1n} for this write size`,
        };
      return problem;
    }
    this.traces = retain(recording(result), this.traces);
    this.select(0, result.events.length - 1);
    this.committed = this.simulation.snapshot();
  }

  /** Only replace the live playground after the full cold replay succeeds. */
  load(
    config: Config,
    operations: readonly Operation[],
  ): Diagnostic | undefined {
    const boot = createSimulation(config);
    if (!boot.ok) return boot.diagnostic;
    let history: Trace[] = [];
    for (const op of operations) {
      const result = boot.value.execute(op);
      if (!result.ok) return result.diagnostic;
      history = retain(recording(result), history);
    }
    this.simulation = boot.value;
    this.committed = this.simulation.snapshot();
    this.clear();
    this.traces = history;
    this.select(0, history[0]?.events.length ?? 0);
  }

  reset(): void {
    this.simulation.reset();
    this.committed = this.simulation.snapshot();
    this.clear();
  }

  clear(): void {
    this.traces = [];
    this.index = 0;
    this.position = 0;
  }

  select(traceIndex: number, eventIndex: number): void {
    const trace = this.traces[traceIndex];
    if (!trace || !Number.isInteger(eventIndex)) return;
    this.index = traceIndex;
    this.position = Math.max(0, Math.min(eventIndex, trace.events.length - 1));
  }

  step(delta: number): void {
    this.select(this.index, this.position + delta);
  }
}

function recording(result: Extract<Execution, { ok: true }>): Trace {
  const { events, value } = result;
  const start = events[0];
  const summary = events.find((event) => event.kind === "advanced");
  if (start?.kind !== "started" || !summary)
    throw new Error("Missing operation start or latency in engine trace");
  return {
    operation: start.operation,
    events,
    value,
    latency: summary.latency,
    id: start.operationId,
  };
}

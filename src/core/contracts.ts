export interface Config {
  readonly addressBits: number;
  readonly capacity: bigint;
  readonly readLatency: bigint;
  readonly writeLatency: bigint;
  readonly initialByte: number;
  readonly accessSizes: readonly number[];
  readonly byteOrder: "little" | "big";
  readonly alignment: "natural" | "unaligned";
}
export type Operation = { address: bigint; size: number } & (
  { kind: "read" } | { kind: "write"; value: bigint }
);
export interface MemoryComponent {
  access(operation: Operation): { value: bigint; latency: bigint };
  reset(): void;
  inspect(): { address: bigint; byte: number }[];
}
export interface Diagnostic {
  code: "shape" | "unsupported" | "range" | "unmapped" | "alignment" | "syntax";
  field: string;
  message: string;
  received: string;
}
export type Failure = { ok: false; diagnostic: Diagnostic };
export type Result<T> = { ok: true; value: T } | Failure;
export interface Metrics {
  operations: bigint;
  reads: bigint;
  writes: bigint;
  bytesRead: bigint;
  bytesWritten: bigint;
  totalLatency: bigint;
  averageLatency: { numerator: bigint; denominator: bigint } | null;
}
export interface Snapshot {
  config: Config;
  time: bigint;
  memory: ReturnType<MemoryComponent["inspect"]>;
  metrics: Metrics;
}
export type LifecycleEvent = {
  kind: "initialized" | "reset";
  sequence: 0n;
  tick: 0n;
  config: Config;
};
export type OperationEvent = {
  component: "ram";
  sequence: bigint;
  tick: bigint;
  operationId: bigint;
} & (
  | { kind: "started"; operation: Operation }
  | { kind: "read" | "write"; address: bigint; size: number; value: bigint }
  | { kind: "advanced"; latency: bigint }
  | { kind: "completed"; value: bigint }
);
export type SimulationEvent = LifecycleEvent | OperationEvent;
export type Execution =
  | { ok: true; value: bigint; events: OperationEvent[] }
  | (Failure & { events: [] });
export interface Simulation {
  execute(operation: Operation): Execution;
  run(operations: readonly Operation[]): Execution[];
  snapshot(): Snapshot;
  reset(): LifecycleEvent;
}

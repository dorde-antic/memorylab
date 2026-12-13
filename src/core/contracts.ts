export interface Config {
  readonly cache?: CacheConfig;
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
  access(operation: Operation): {
    value: bigint;
    latency: bigint;
    actions?: CacheAction[];
  };
  inspectCache?(): CacheSnapshot;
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
  cache?: CacheSnapshot;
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
  component: "ram" | "cache";
  sequence: bigint;
  tick: bigint;
  operationId: bigint;
} & (
  | CacheAction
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
export interface CacheConfig {
  readonly capacity: bigint;
  readonly lineSize: number;
  readonly ways: number;
  readonly lookupLatency: bigint;
  readonly replacement: "lru" | "fifo";
  readonly writePolicy: "write-back" | "write-through";
  readonly allocation: "write-allocate" | "no-write-allocate";
}
export interface ResidentLine {
  set: bigint;
  way: number;
  valid: true;
  dirty: boolean;
  tag: bigint;
  bytes: number[];
}
export interface CacheSnapshot {
  hits: bigint;
  misses: bigint;
  lookups: bigint;
  fills: bigint;
  evictions: bigint;
  writeBacks: bigint;
  lines: ResidentLine[];
  replacementOrder: { set: bigint; ways: number[] }[];
}
export type CacheAction = {
  address: bigint;
  size: number;
  set: bigint;
  tag: bigint;
  offset: number;
  latency: bigint;
} & (
  | { kind: "lookup"; hit: boolean; way: number | null }
  | { kind: "eviction"; way: number; dirty: boolean }
  | { kind: "fill" | "write-back"; way: number }
  | { kind: "forward"; way: number | null }
);

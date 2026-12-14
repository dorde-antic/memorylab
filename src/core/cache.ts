import type {
  CacheAction,
  CacheConfig,
  Config,
  MemoryComponent,
  Operation,
  Traffic,
  ResidentLine,
} from "./contracts.ts";
import { decodeAddress } from "./geometry.ts";
import { replacementOrder } from "./replacement.ts";
import { pack, unpack } from "./bytes.ts";

type CacheSet = {
  lines: (ResidentLine | undefined)[];
  order: ReturnType<typeof replacementOrder>;
};
const cold = () => ({
  hits: 0n,
  misses: 0n,
  fills: 0n,
  evictions: 0n,
  writeBacks: 0n,
});

// Only child requests suspend the cache. Local actions are emitted immediately.
type Emit = (action: CacheAction) => void;
type Transfer = {
  operation: Operation;
  action: CacheAction & { kind: "fill" | "forward" | "write-back" };
};
type Service<T> = Generator<Transfer, T, bigint>;

export function cacheStage(
  config: CacheConfig,
  byteOrder: Config["byteOrder"],
) {
  const sets = new Map<bigint, CacheSet>();
  const { lineSize, ways, lookupLatency } = config;
  const setCount = config.capacity / (BigInt(lineSize) * BigInt(ways));
  let counts = cold();

  function* fill(
    group: CacheSet,
    base: bigint,
    set: bigint,
    tag: bigint,
    emit: Emit,
    incoming: bigint | undefined,
  ): Service<ResidentLine> {
    const free = group.lines.indexOf(undefined);
    const way =
      free >= 0
        ? free
        : group.lines.length < ways
          ? group.lines.length
          : group.order.victim();
    const old = group.lines[way];
    if (old) {
      counts.evictions++;
      const address = (old.tag * setCount + set) * BigInt(lineSize);
      const victim = {
        address,
        set,
        tag: old.tag,
        way,
        size: lineSize,
        offset: 0,
      };
      emit({
        ...victim,
        kind: "eviction",
        dirty: old.dirty,
        latency: 0n,
      });
      if (old.dirty) {
        yield {
          operation: {
            kind: "write",
            address,
            size: lineSize,
            value: pack(old.bytes, byteOrder),
          },
          action: { ...victim, kind: "write-back", latency: 0n, way },
        };
        counts.writeBacks++;
      }
    }
    const target = {
      address: base,
      set,
      tag,
      way,
      size: lineSize,
      offset: 0,
      latency: 0n,
    };
    // An incoming write-back covers the entire line, so it needs no read.
    let value = incoming;
    if (value === undefined) {
      value = yield {
        operation: { kind: "read", address: base, size: lineSize },
        action: { ...target, kind: "fill" },
      };
    } else emit({ ...target, kind: "install" });
    const line: ResidentLine = {
      set,
      way,
      tag,
      valid: true,
      dirty: false,
      bytes: unpack(value, lineSize, byteOrder),
    };
    group.lines[way] = line;
    group.order.fill(way);
    counts.fills++;
    return line;
  }

  function* lookup(
    address: bigint,
    remaining: number,
    write: boolean,
    emit: Emit,
    incoming: bigint | undefined,
  ) {
    const { set, tag, base, offset } = decodeAddress(address, config);
    const size = Math.min(remaining, lineSize - offset);
    const fragment = { address, set, tag, offset, size };
    let group = sets.get(set);
    let line = group?.lines.find((candidate) => candidate?.tag === tag);
    emit({
      ...fragment,
      kind: "lookup",
      hit: !!line,
      way: line?.way ?? null,
      latency: lookupLatency,
    });
    if (group && line) {
      counts.hits++;
      group.order.hit(line.way);
    } else {
      counts.misses++;
      if (!write || config.allocation === "write-allocate") {
        if (!group) {
          group = { lines: [], order: replacementOrder(config.replacement) };
          sets.set(set, group);
        }
        line = yield* fill(group, base, set, tag, emit, incoming);
      }
    }
    return { fragment, line };
  }

  return {
    // A snoop never touches replacement recency or demand counters.
    snoop(address: bigint, invalidate: boolean) {
      const { set, tag, base } = decodeAddress(address, config);
      const group = sets.get(set);
      const line = group?.lines.find((candidate) => candidate?.tag === tag);
      if (!group || !line)
        throw Error("MSI directory references an absent line");
      const write: Operation | undefined = line.dirty
        ? {
            kind: "write",
            address: base,
            size: lineSize,
            value: pack(line.bytes, byteOrder),
          }
        : undefined;
      line.dirty = false;
      if (write) counts.writeBacks++;
      if (invalidate) {
        group.lines[line.way] = undefined;
        group.order.remove(line.way);
        if (!group.lines.some(Boolean)) sets.delete(set);
      }
      return write;
    },
    *service(
      operation: Operation,
      traffic: Traffic,
      emit: Emit,
    ): Service<bigint> {
      const data =
        operation.kind === "write"
          ? unpack(operation.value, operation.size, byteOrder)
          : [];
      for (let i = 0; i < operation.size;) {
        const address = operation.address + BigInt(i);
        const { fragment, line } = yield* lookup(
          address,
          operation.size - i,
          operation.kind === "write",
          emit,
          traffic === "write-back" && operation.kind === "write"
            ? operation.value
            : undefined,
        );
        const { offset, size } = fragment;
        if (operation.kind === "read") {
          if (!line) throw Error("Read miss must allocate a line");
          data.push(...line.bytes.slice(offset, offset + size));
        } else {
          const part = data.slice(i, i + size);
          if (line) {
            line.bytes.splice(offset, size, ...part);
            line.dirty = config.writePolicy === "write-back";
          }
          if (!line || config.writePolicy === "write-through") {
            yield {
              operation: {
                kind: "write",
                address,
                size,
                value: pack(part, byteOrder),
              },
              action: {
                ...fragment,
                kind: "forward",
                way: line?.way ?? null,
                latency: 0n,
              },
            };
          }
        }
        i += size;
      }
      return pack(data, byteOrder);
    },
    inspectCache() {
      const groups = [...sets.entries()].sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      );
      return {
        ...counts,
        lookups: counts.hits + counts.misses,
        lines: groups.flatMap(([, group]) =>
          group.lines
            .filter((line) => line !== undefined)
            .map((line) => ({ ...line, bytes: [...line.bytes] })),
        ),
        replacementOrder: groups.map(([set, group]) => ({
          set,
          ways: group.order.snapshot(),
        })),
      };
    },
    reset() {
      counts = cold();
      sets.clear();
    },
  };
}

// Preserve the compact M2 trace by attaching RAM cost to the transfer itself.
export function createCache(
  config: CacheConfig,
  byteOrder: Config["byteOrder"],
  ram: MemoryComponent,
): MemoryComponent {
  const stage = cacheStage(config, byteOrder);
  return {
    access(operation) {
      const actions: CacheAction[] = [];
      const service = stage.service(operation, "demand", (action) =>
        actions.push(action),
      );
      let step = service.next();
      while (!step.done) {
        const child = ram.access(step.value.operation);
        actions.push({ ...step.value.action, latency: child.latency });
        step = service.next(child.value);
      }
      return {
        value: step.value,
        actions,
        latency: actions.reduce((sum, a) => sum + a.latency, 0n),
      };
    },
    inspect: () => ram.inspect(),
    inspectCache: stage.inspectCache,
    reset() {
      stage.reset();
      ram.reset();
    },
  };
}

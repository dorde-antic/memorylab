import type {
  CacheAction,
  CacheConfig,
  Config,
  MemoryComponent,
  ResidentLine,
} from "./contracts.ts";
import { decodeAddress } from "./geometry.ts";
import { replacementOrder } from "./replacement.ts";
import { pack, unpack } from "./bytes.ts";

type CacheSet = {
  lines: ResidentLine[];
  order: ReturnType<typeof replacementOrder>;
};
const cold = () => ({
  hits: 0n,
  misses: 0n,
  fills: 0n,
  evictions: 0n,
  writeBacks: 0n,
});

export function createCache(
  config: CacheConfig,
  byteOrder: Config["byteOrder"],
  ram: MemoryComponent,
): MemoryComponent {
  const sets = new Map<bigint, CacheSet>();
  const { lineSize, ways, lookupLatency } = config;
  const setCount = config.capacity / (BigInt(lineSize) * BigInt(ways));
  let counts = cold();

  function fill(
    group: CacheSet,
    base: bigint,
    set: bigint,
    tag: bigint,
    actions: CacheAction[],
  ) {
    const way =
      group.lines.length < ways ? group.lines.length : group.order.victim();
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
      actions.push({
        ...victim,
        kind: "eviction",
        dirty: old.dirty,
        latency: 0n,
      });
      if (old.dirty) {
        const { latency } = ram.access({
          kind: "write",
          address,
          size: lineSize,
          value: pack(old.bytes, byteOrder),
        });
        counts.writeBacks++;
        actions.push({ ...victim, kind: "write-back", latency });
      }
    }
    const { value, latency } = ram.access({
      kind: "read",
      address: base,
      size: lineSize,
    });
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
    actions.push({
      kind: "fill",
      address: base,
      set,
      tag,
      way,
      size: lineSize,
      offset: 0,
      latency,
    });
    return line;
  }

  function lookup(
    address: bigint,
    remaining: number,
    write: boolean,
    actions: CacheAction[],
  ) {
    const { set, tag, base, offset } = decodeAddress(address, config);
    const size = Math.min(remaining, lineSize - offset);
    const fragment = { address, set, tag, offset, size };
    let group = sets.get(set);
    let line = group?.lines.find((candidate) => candidate.tag === tag);
    actions.push({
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
        line = fill(group, base, set, tag, actions);
      }
    }
    return { fragment, line };
  }

  return {
    access(operation) {
      const actions: CacheAction[] = [];
      const data =
        operation.kind === "write"
          ? unpack(operation.value, operation.size, byteOrder)
          : [];
      for (let i = 0; i < operation.size;) {
        const address = operation.address + BigInt(i);
        const { fragment, line } = lookup(
          address,
          operation.size - i,
          operation.kind === "write",
          actions,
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
            const { latency } = ram.access({
              kind: "write",
              address,
              size,
              value: pack(part, byteOrder),
            });
            actions.push({
              ...fragment,
              kind: "forward",
              way: line?.way ?? null,
              latency,
            });
          }
        }
        i += size;
      }
      return {
        value: pack(data, byteOrder),
        actions,
        latency: actions.reduce((sum, a) => sum + a.latency, 0n),
      };
    },
    inspect: () => ram.inspect(),
    inspectCache() {
      const groups = [...sets.entries()].sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
      );
      return {
        ...counts,
        lookups: counts.hits + counts.misses,
        lines: groups.flatMap(([, group]) =>
          group.lines.map((line) => ({ ...line, bytes: [...line.bytes] })),
        ),
        replacementOrder: groups.map(([set, group]) => ({
          set,
          ways: group.order.snapshot(),
        })),
      };
    },
    reset() {
      ram.reset();
      counts = cold();
      sets.clear();
    },
  };
}

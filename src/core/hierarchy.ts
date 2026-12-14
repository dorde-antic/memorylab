import type {
  CacheLevel,
  Config,
  MemoryComponent,
  Operation,
  ServiceAction,
  Traffic,
} from "./contracts.ts";
import { cacheStage } from "./cache.ts";

const coldRam = () => ({ reads: 0n, writes: 0n, serviceTicks: 0n });
const coldLevel = () => ({
  demandLookups: 0n,
  internalLookups: 0n,
  lookupTicks: 0n,
  forwards: 0n,
});

/** Validated links put every child immediately after its parent. */
export function createHierarchy(
  config: readonly CacheLevel[],
  order: Config["byteOrder"],
  ram: MemoryComponent,
  makeStage: (
    level: CacheLevel,
    order: Config["byteOrder"],
  ) => ReturnType<typeof cacheStage> = cacheStage,
  initialTraffic: "demand" | "write-back" = "demand",
): MemoryComponent {
  const levels = config.map((level) => ({
    stage: makeStage(level, order),
    id: level.id,
    next: level.next,
    stats: coldLevel(),
  }));
  let ramStats = coldRam();
  function access(operation: Operation) {
    const actions: ServiceAction[] = [];
    function frame(index: number, request: Operation, traffic: Traffic) {
      const { stage, id, stats } = levels[index]!;
      const service = stage.service(request, traffic, (action) => {
        if (action.kind === "lookup") {
          if (traffic === "demand") stats.demandLookups++;
          else stats.internalLookups++;
          stats.lookupTicks += action.latency;
        }
        actions.push({ ...action, level: id, traffic });
      });
      return { service, traffic };
    }
    // A suspended parent resumes only after its child has committed.
    // Iterating here keeps the host call stack independent of chain depth.
    const stack = [frame(0, operation, initialTraffic)];
    let value = 0n;
    while (stack.length) {
      const index = stack.length - 1;
      const current = stack[index]!;
      const step = current.service.next(value);
      if (step.done) {
        value = step.value;
        stack.pop();
        continue;
      }
      const { operation: child, action } = step.value;
      const parent = levels[index]!;
      if (action.kind === "forward") parent.stats.forwards++;
      // A relay still carries the complete evicted line. Ordinary stores,
      // including full-width stores, retain normal write-allocate semantics.
      const traffic =
        action.kind === "forward" && current.traffic === "write-back"
          ? "write-back"
          : action.kind;
      actions.push({
        ...action,
        level: parent.id,
        target: parent.next,
        traffic,
      });
      if (index + 1 < levels.length) {
        stack.push(frame(index + 1, child, traffic));
        continue;
      }
      const service = ram.access(child);
      value = service.value;
      if (child.kind === "read") ramStats.reads++;
      else ramStats.writes++;
      ramStats.serviceTicks += service.latency;
      actions.push({
        kind: "ram-access",
        level: "ram",
        access: child.kind,
        traffic,
        address: child.address,
        size: child.size,
        latency: service.latency,
      });
    }
    return {
      value,
      actions,
      latency: actions.reduce((sum, event) => sum + event.latency, 0n),
    };
  }
  return {
    access,
    inspect: () => ram.inspect(),
    inspectHierarchy: () => ({
      levels: levels.map(({ id, stage, stats }) => ({
        id,
        ...stage.inspectCache(),
        ...stats,
      })),
      ram: { ...ramStats },
    }),
    reset() {
      for (const level of levels) {
        level.stage.reset();
        level.stats = coldLevel();
      }
      ramStats = coldRam();
      ram.reset();
    },
  };
}

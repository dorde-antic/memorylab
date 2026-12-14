import type { Config, MemoryComponent, Operation } from "./contracts.ts";
import { pack, unpack } from "./bytes.ts";

type State = "M" | "S" | "I";
export interface Transition {
  core: string;
  base: bigint;
  from: State;
  to: State;
  cause: "read" | "write" | "downgrade" | "invalidate" | "evict";
  sharing?: "overlap" | "false";
}
type Copy = { state: "S" | "M"; bytes: Set<number> };
type Access = MemoryComponent["access"];

// Split only after validation. Each fragment owns its entire coherence transaction.
export function directory(width: number, order: Config["byteOrder"]) {
  const lines = new Map<bigint, Map<string, Copy>>();
  const size = BigInt(width);
  return function execute(
    core: string,
    op: Operation,
    access: Access,
    snoop: (peer: string, base: bigint, invalidate: boolean) => void,
  ) {
    const transitions: Transition[] = [];
    const data = op.kind === "write" ? unpack(op.value, op.size, order) : [];
    for (let i = 0; i < op.size;) {
      const address = op.address + BigInt(i);
      const base = address - (address % size);
      const offset = Number(address - base);
      const length = Math.min(op.size - i, width - offset);
      const copies = lines.get(base) ?? new Map<string, Copy>();
      const write = op.kind === "write";
      for (const [peer, copy] of copies) {
        if (peer === core || (!write && copy.state === "S")) continue;
        snoop(peer, base, write);
        if (write) {
          let overlap = false;
          for (let j = offset; j < offset + length; j++)
            if (copy.bytes.has(j)) overlap = true;
          transitions.push({
            core: peer,
            base,
            from: copy.state,
            to: "I",
            cause: "invalidate",
            sharing: overlap ? "overlap" : "false",
          });
          copies.delete(peer);
        } else {
          transitions.push({
            core: peer,
            base,
            from: "M",
            to: "S",
            cause: "downgrade",
          });
          copy.state = "S";
        }
      }
      const part = { address, size: length };
      const response = access(
        write
          ? {
              ...part,
              kind: "write",
              value: pack(data.slice(i, i + length), order),
            }
          : { ...part, kind: "read" },
      );
      const lookup = response.actions?.[0];
      if (lookup?.kind !== "lookup" || lookup.hit !== copies.has(core))
        throw Error("MSI directory and private residency disagree");
      if (!write) data.push(...unpack(response.value, length, order));
      for (const action of response.actions ?? []) {
        if (action.kind !== "eviction" || action.traffic !== "demand") continue;
        const old = lines.get(action.address);
        const victim = old?.get(core);
        if (!old || !victim || action.dirty !== (victim.state === "M"))
          throw Error("MSI eviction disagrees with directory state");
        transitions.push({
          core,
          base: action.address,
          from: victim.state,
          to: "I",
          cause: "evict",
        });
        old.delete(core);
        if (!old.size) lines.delete(action.address);
      }
      const current = copies.get(core);
      const state = write ? "M" : (current?.state ?? "S");
      transitions.push({
        core,
        base,
        from: current?.state ?? "I",
        to: state,
        cause: op.kind,
      });
      const bytes = current?.bytes ?? new Set<number>();
      for (let j = offset; j < offset + length; j++) bytes.add(j);
      copies.set(core, { state, bytes });
      lines.set(base, copies);
      i += length;
    }
    return { value: pack(data, order), transitions };
  };
}

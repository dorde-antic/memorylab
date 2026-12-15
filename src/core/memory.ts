import { pack, unpack } from "./bytes.ts";
import type { Config, MemoryComponent } from "./contracts.ts";

/** Internal RAM port. The caller validates the whole request before dispatch. */
export function createMemory(config: Config): MemoryComponent {
  const { byteOrder, initialByte, readLatency, writeLatency } = config;
  const bytes = new Map<bigint, number>();

  return {
    access(operation) {
      const { address, size } = operation;
      if (operation.kind === "write") {
        unpack(operation.value, size, byteOrder).forEach((byte, i) => {
          const key = address + BigInt(i);
          if (byte === initialByte) bytes.delete(key);
          else bytes.set(key, byte);
        });
        return { value: operation.value, latency: writeLatency };
      }
      if (bytes.size === 0 && initialByte === 0)
        return { value: 0n, latency: readLatency };
      const data = Array.from(
        { length: size },
        (_, i) => bytes.get(address + BigInt(i)) ?? initialByte,
      );
      return { value: pack(data, byteOrder), latency: readLatency };
    },
    inspect() {
      return Array.from(bytes, ([address, byte]) => ({ address, byte })).sort(
        (a, b) => (a.address < b.address ? -1 : a.address > b.address ? 1 : 0),
      );
    },
    reset() {
      bytes.clear();
    },
  };
}

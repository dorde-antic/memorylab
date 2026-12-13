import type { Config, MemoryComponent, Operation } from "./contracts.ts";

/** Internal RAM port. The caller validates the whole request before dispatch. */
export function createMemory(config: Config): MemoryComponent {
  const { byteOrder, initialByte, readLatency, writeLatency } = config;
  const bytes = new Map<bigint, number>();

  // Significance zero denotes the least significant byte of the transfer.
  function byteAddress({ address, size }: Operation, significance: number) {
    const offset =
      byteOrder === "little" ? significance : size - 1 - significance;
    return address + BigInt(offset);
  }

  return {
    access(operation) {
      if (operation.kind === "write") {
        let remaining = operation.value;
        for (let i = 0; i < operation.size; i++) {
          const address = byteAddress(operation, i);
          const byte = Number(remaining % 256n);
          if (byte === initialByte) bytes.delete(address);
          else bytes.set(address, byte);
          remaining /= 256n;
        }
        return { value: operation.value, latency: writeLatency };
      }

      let value = 0n;
      for (let i = operation.size - 1; i >= 0; i--) {
        const byte = bytes.get(byteAddress(operation, i)) ?? initialByte;
        value = value * 256n + BigInt(byte);
      }
      return { value, latency: readLatency };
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

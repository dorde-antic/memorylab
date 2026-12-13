import type { CacheConfig, Result } from "./contracts.ts";
import { record, reject } from "./diagnostics.ts";

export function validateCache(
  input: unknown,
  ramCapacity: bigint,
): Result<CacheConfig> {
  if (!record(input))
    return reject(
      "shape",
      "cache",
      "Supply a plain cache configuration object",
      input,
    );
  const {
    capacity,
    lineSize,
    ways,
    lookupLatency,
    replacement,
    writePolicy,
    allocation,
  } = input;
  if (
    typeof lineSize !== "number" ||
    !Number.isInteger(lineSize) ||
    lineSize < 1 ||
    lineSize > 4096
  )
    return reject(
      "range",
      "cache.lineSize",
      "Use an integer from 1 to 4096 bytes",
      lineSize,
    );
  if (ramCapacity % BigInt(lineSize) !== 0n)
    return reject(
      "range",
      "cache.lineSize",
      "Choose a line size that divides RAM capacity exactly",
      lineSize,
    );
  if (typeof ways !== "number" || !Number.isSafeInteger(ways) || ways < 1)
    return reject(
      "range",
      "cache.ways",
      "Use a positive safe integer way count",
      ways,
    );
  const setBytes = BigInt(lineSize) * BigInt(ways);
  if (
    typeof capacity !== "bigint" ||
    capacity < 1n ||
    capacity % setBytes !== 0n
  )
    return reject(
      "range",
      "cache.capacity",
      `Use a positive bigint multiple of ${setBytes} bytes (lineSize × ways)`,
      capacity,
    );
  if (typeof lookupLatency !== "bigint" || lookupLatency < 0n)
    return reject(
      "range",
      "cache.lookupLatency",
      "Use nonnegative bigint ticks",
      lookupLatency,
    );
  if (replacement !== "lru" && replacement !== "fifo")
    return reject(
      "unsupported",
      "cache.replacement",
      "Choose lru or fifo",
      replacement,
    );
  if (writePolicy !== "write-back" && writePolicy !== "write-through")
    return reject(
      "unsupported",
      "cache.writePolicy",
      "Choose write-back or write-through",
      writePolicy,
    );
  if (allocation !== "write-allocate" && allocation !== "no-write-allocate")
    return reject(
      "unsupported",
      "cache.allocation",
      "Choose write-allocate or no-write-allocate",
      allocation,
    );
  const value = {
    capacity,
    lineSize,
    ways,
    lookupLatency,
    replacement,
    writePolicy,
    allocation,
  } satisfies CacheConfig;
  const extra = Object.keys(input).find((key) => !Object.hasOwn(value, key));
  if (extra !== undefined)
    return reject(
      "unsupported",
      `cache.${extra}`,
      "Remove this unsupported cache field",
      input[extra],
    );
  return { ok: true, value };
}

// Validated geometry guarantees both divisors are positive, and offset fits a number.
export function decodeAddress(address: bigint, config: CacheConfig) {
  const lineSize = BigInt(config.lineSize);
  const sets = config.capacity / (lineSize * BigInt(config.ways));
  const block = address / lineSize;
  const offset = address % lineSize;
  return {
    set: block % sets,
    tag: block / sets,
    offset: Number(offset),
    base: address - offset,
  };
}

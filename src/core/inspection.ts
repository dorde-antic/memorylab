import type { CacheConfig, CacheSnapshot } from "./contracts.ts";
import { decodeAddress, validateCache } from "./geometry.ts";
import { formatAddress } from "./validation.ts";

function fieldWidth(count: bigint) {
  // For a power of two only the leading bit is set. Count one needs no bits.
  if ((count & (count - 1n)) !== 0n) return null;
  return count.toString(2).length - 1;
}

/** Inspect a representable address, independently of whether it is mapped in RAM. */
export function inspectAddress(
  address: bigint,
  addressBits: number,
  cache: CacheConfig,
) {
  const hex = formatAddress(address, addressBits, 16);
  if (!hex.ok) throw new RangeError(hex.diagnostic.message);
  if (!cache || typeof cache.capacity !== "bigint")
    throw new RangeError("Supply a cache with bigint capacity");
  // A named hierarchy level also has id and next. Only its cache fields apply.
  // Cache capacity must itself contain whole lines. RAM bounds are checked on execution.
  const {
    capacity,
    ways,
    lineSize,
    lookupLatency,
    replacement,
    writePolicy,
    allocation,
  } = cache;
  const checked = validateCache(
    {
      capacity,
      ways,
      lineSize,
      lookupLatency,
      replacement,
      writePolicy,
      allocation,
    },
    capacity,
  );
  if (!checked.ok) throw new RangeError(checked.diagnostic.message);
  const sets = capacity / (BigInt(lineSize) * BigInt(ways));
  const set = fieldWidth(sets);
  const offset = fieldWidth(BigInt(lineSize));
  const widths =
    set !== null && offset !== null && set + offset <= addressBits
      ? { tag: addressBits - set - offset, set, offset }
      : null;
  return {
    ...decodeAddress(address, checked.value),
    sets,
    binary: address.toString(2).padStart(addressBits, "0"),
    hex: hex.value,
    widths,
  };
}

/** Percentages are rounded independently to the nearest tenth, ties upward. */
export function cacheRatios(cache: CacheSnapshot) {
  const { hits, misses, lookups } = cache;
  if (
    typeof hits !== "bigint" ||
    typeof misses !== "bigint" ||
    hits < 0n ||
    misses < 0n ||
    hits + misses !== lookups
  )
    throw new RangeError(
      "Cache hits and misses must be nonnegative bigint counts summing to lookups",
    );
  function percent(count: bigint) {
    if (lookups === 0n) return "—";
    const tenths = (count * 1000n + lookups / 2n) / lookups;
    return `${tenths / 10n}.${tenths % 10n}%`;
  }
  return { hit: percent(hits), miss: percent(misses) };
}

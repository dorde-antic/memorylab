import type { CacheLevel, Result } from "./contracts.ts";
import { record, reject } from "./diagnostics.ts";
import { validateCache } from "./geometry.ts";

export function validateHierarchy(
  input: unknown,
  ramCapacity: bigint,
): Result<CacheLevel[]> {
  if (!Array.isArray(input) || input.length === 0)
    return reject(
      "shape",
      "hierarchy",
      "Supply a nonempty ordered array of cache levels",
      input,
    );
  const levels: CacheLevel[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < input.length; i++) {
    const path = `hierarchy[${i}]`;
    const item: unknown = input[i];
    if (!record(item))
      return reject("shape", path, "Supply a plain cache level object", item);
    const { id, next, ...config } = item;
    if (typeof id !== "string" || !id || id.trim() !== id)
      return reject(
        "shape",
        path + ".id",
        "Use a nonempty string without surrounding whitespace",
        id,
      );
    if (id === "ram" || ids.has(id))
      return reject(
        "unsupported",
        path + ".id",
        "Choose a unique level ID other than the reserved ram",
        id,
      );
    if (typeof next !== "string")
      return reject(
        "shape",
        path + ".next",
        "Supply the following level ID or ram for the last level",
        next,
      );
    const cache = validateCache(config, ramCapacity);
    if (!cache.ok) {
      const { diagnostic } = cache;
      return {
        ok: false,
        diagnostic: {
          ...diagnostic,
          field: diagnostic.field.replace(/^cache/, path),
        },
      };
    }
    const first = levels[0];
    if (first && cache.value.lineSize !== first.lineSize)
      return reject(
        "unsupported",
        path + ".lineSize",
        `Use the same line size as hierarchy[0] (${first.lineSize} bytes)`,
        cache.value.lineSize,
      );
    levels.push({ id, next, ...cache.value });
    ids.add(id);
  }
  // With unique IDs, checking immediate successors rules out cycles and unreachable levels.
  for (const [i, level] of levels.entries()) {
    const expected = levels[i + 1]?.id ?? "ram";
    if (level.next !== expected)
      return reject(
        "unsupported",
        `hierarchy[${i}].next`,
        `Connect ${level.id} directly to ${expected}`,
        level.next,
      );
  }
  return { ok: true, value: levels };
}

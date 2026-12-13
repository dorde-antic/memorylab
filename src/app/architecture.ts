import {
  exampleHierarchy,
  validateConfig,
  type CacheLevel,
  type Config,
} from "../core/index";

const ram: Config = {
  addressBits: 32,
  capacity: 4294967296n,
  readLatency: 80n,
  writeLatency: 90n,
  initialByte: 0,
  accessSizes: [1, 2, 4, 8],
  alignment: "unaligned",
  byteOrder: "little",
};
const small: CacheLevel = {
  id: "L1",
  next: "ram",
  capacity: 32n,
  lineSize: 4,
  ways: 2,
  lookupLatency: 1n,
  replacement: "lru",
  allocation: "write-allocate",
  writePolicy: "write-back",
};

function preset(name: string, input: Config) {
  const checked = validateConfig(input);
  if (!checked.ok)
    throw new Error(
      `${name} / ${checked.diagnostic.field} / ${checked.diagnostic.message}`,
    );
  return { name, config: checked.value };
}

export const ramPreset = preset("RAM only", ram);

export const presets = [
  preset("Classic three-level", { ...ram, hierarchy: exampleHierarchy() }),
  preset("Small two-way", {
    ...ram,
    addressBits: 8,
    capacity: 256n,
    hierarchy: [small],
  }),
  preset("Direct-mapped", { ...ram, hierarchy: [{ ...small, ways: 1 }] }),
  ramPreset,
];

function levelDraft(level: CacheLevel) {
  return {
    id: level.id,
    capacity: String(level.capacity),
    ways: String(level.ways),
    lookupLatency: String(level.lookupLatency),
    replacement: level.replacement,
    writePolicy: level.writePolicy,
    allocation: level.allocation,
  };
}

export function toDraft(config: Config) {
  const chain =
    config.hierarchy ??
    (config.cache ? [{ ...config.cache, id: "L1", next: "ram" }] : []);
  return {
    addressBits: String(config.addressBits),
    capacity: String(config.capacity),
    readLatency: String(config.readLatency),
    writeLatency: String(config.writeLatency),
    initialByte: String(config.initialByte),
    accessSizes: [...config.accessSizes],
    alignment: config.alignment,
    byteOrder: config.byteOrder,
    lineSize: String(chain[0]?.lineSize ?? small.lineSize),
    levels: chain.map(levelDraft),
  };
}

export type Draft = ReturnType<typeof toDraft>;

export function addLevel(input: Draft): Draft {
  const taken = new Set(input.levels.map((level) => level.id));
  let n = input.levels.length + 1;
  while (taken.has("L" + n)) n++;
  const level = { ...(input.levels.at(-1) ?? levelDraft(small)), id: "L" + n };
  return { ...input, levels: [...input.levels, level] };
}

// Leave malformed input unconverted for the core's field-specific diagnostics.
// BigInt alone would silently coerce blank or whitespace-only drafts to zero.
function integer(text: string, asNumber = false) {
  if (!/^(?:\d+|0[xX][a-fA-F0-9]+)$/.test(text)) return text;
  if (!asNumber) return BigInt(text);
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : text;
}

export function checkDraft(draft: Draft) {
  const levels = draft.levels.map((level, i) => ({
    ...level,
    next: draft.levels[i + 1]?.id ?? "ram",
    capacity: integer(level.capacity),
    ways: integer(level.ways, true),
    lineSize: integer(draft.lineSize, true),
    lookupLatency: integer(level.lookupLatency),
  }));
  return validateConfig({
    addressBits: integer(draft.addressBits, true),
    capacity: integer(draft.capacity),
    readLatency: integer(draft.readLatency),
    writeLatency: integer(draft.writeLatency),
    initialByte: integer(draft.initialByte, true),
    accessSizes: draft.accessSizes,
    byteOrder: draft.byteOrder,
    alignment: draft.alignment,
    ...(levels.length ? { hierarchy: levels } : {}),
  });
}

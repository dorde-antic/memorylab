import { validateConfig, type Config } from "../core";

const format = "memorylab-architecture-v1";
const limit = 1024 * 1024;
function checkSize(bytes: number) {
  if (bytes > limit) throw Error("Architecture files must be at most 1 MiB.");
}

function supported(input: unknown): Config {
  const result = validateConfig(input);
  if (!result.ok)
    throw Error(result.diagnostic.field + " — " + result.diagnostic.message);
  if (result.value.cache)
    throw Error("Use a named hierarchy instead of the legacy cache field.");
  return result.value;
}

export function exportArchitecture(config: Config) {
  const text = JSON.stringify(
    { format, config: supported(config) },
    (_, v: unknown) => (typeof v === "bigint" ? String(v) : v),
    2,
  );
  checkSize(new TextEncoder().encode(text).length);
  return text;
}

export function importArchitecture(text: string): Config {
  checkSize(new TextEncoder().encode(text).length);
  let document: unknown;
  try {
    document = JSON.parse(text, (key, value: unknown) => {
      if (
        ["capacity", "lookupLatency", "readLatency", "writeLatency"].includes(
          key,
        ) &&
        typeof value === "string" &&
        /^\d+$/.test(value)
      )
        return BigInt(value);
      return value;
    });
  } catch {
    throw Error("Invalid JSON. Choose a MemoryLab architecture export.");
  }
  if (
    !document ||
    typeof document !== "object" ||
    !("format" in document) ||
    document.format !== format ||
    !("config" in document) ||
    Object.keys(document).length !== 2
  )
    throw Error(
      "Expected a memorylab-architecture-v1 file. Comparison reports cannot be imported.",
    );
  return supported(document.config);
}

export async function readArchitecture(file: Pick<File, "size" | "text">) {
  checkSize(file.size);
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw Error("Unable to read this file. Select it again.");
  }
  return importArchitecture(text);
}

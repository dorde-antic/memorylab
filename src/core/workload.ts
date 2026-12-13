import type { Config, Failure, Operation, Result } from "./contracts.ts";
import { record, reject, unexpected } from "./diagnostics.ts";
import {
  parseAddress,
  validateConfig,
  validateOperation,
} from "./validation.ts";

type Generator = { start: string; size: number; count: string } & (
  | { kind: "sequential" }
  | { kind: "repeated" }
  | { kind: "strided"; stride: string }
  | { kind: "random"; seed: string; slots: string }
);
export type WorkloadSpec = { kind: "custom"; text: string } | Generator;

const maxOperations = 4096;
const states = 2 ** 32;

function at(error: Failure, field: string): Failure {
  return { ok: false, diagnostic: { ...error.diagnostic, field } };
}

function unsigned(text: string, field: string, bits: number): Result<bigint> {
  const n = parseAddress(text, bits);
  if (n.ok) return n;
  if (n.diagnostic.code === "range")
    return reject("range", field, `Enter an unsigned ${bits}-bit number`, text);
  return at(n, field);
}

function parseLine(line: string, config: Config): Result<Operation> {
  const fields = line.split(/\s+/, 5);
  const [kind, address, size, value] = fields;
  if (!(
    (kind === "read" && fields.length === 3) ||
    (kind === "write" && fields.length === 4)
  ))
    return reject(
      "syntax",
      "operation",
      "Use read ADDRESS SIZE or write ADDRESS SIZE VALUE",
      line,
    );
  const start = unsigned(address!, "address", config.addressBits);
  if (!start.ok) return start;
  const width = unsigned(size!, "size", 8);
  if (!width.ok) return width;
  const request = { kind, address: start.value, size: Number(width.value) };
  if (kind === "read") return validateOperation(request, config);
  const data = unsigned(value!, "value", 64);
  if (!data.ok) return data;
  return validateOperation({ ...request, value: data.value }, config);
}

function parseTrace(text: string, config: Config): Result<Operation[]> {
  if (typeof text !== "string" || text.length > 1048576)
    return reject(
      "range",
      "text",
      "Supply at most 1,048,576 characters of trace text",
      text,
    );
  const operations: Operation[] = [];
  let row = 0;
  for (const match of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    row++;
    const line = match[0].trim();
    if (!line) continue;
    if (operations.length >= maxOperations)
      return reject(
        "range",
        `line ${row}`,
        `Limit the trace to ${maxOperations} operations`,
        row,
      );
    const parsed = parseLine(line, config);
    if (!parsed.ok) return at(parsed, `line ${row}.${parsed.diagnostic.field}`);
    operations.push(parsed.value);
  }
  return { ok: true, value: operations };
}

// Partition the full LCG period into equal bins, discarding the remainder.
function randomSlot(seed: number, slots: number) {
  const bin = Math.floor(states / slots);
  return () => {
    do {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    } while (seed >= bin * slots);
    return BigInt(Math.floor(seed / bin));
  };
}

function generate(spec: Generator, config: Config): Result<Operation[]> {
  const { kind, size } = spec;
  const start = unsigned(spec.start, "start", config.addressBits);
  if (!start.ok) return start;
  const first = validateOperation(
    { kind: "read", address: start.value, size },
    config,
  );
  if (!first.ok)
    return first.diagnostic.field === "address" ? at(first, "start") : first;
  const count = unsigned(spec.count, "count", 32);
  if (!count.ok || count.value > BigInt(maxOperations))
    return reject(
      "range",
      "count",
      `Choose an integer from 0 to ${maxOperations}`,
      spec.count,
    );
  const width = BigInt(size);
  let step = kind === "repeated" ? 0n : width;
  let slot = (i: number) => BigInt(i);
  if (kind === "strided") {
    const stride = unsigned(spec.stride, "stride", 4096);
    if (!stride.ok) return stride;
    if (stride.value === 0n)
      return reject(
        "range",
        "stride",
        "Enter a positive byte stride",
        spec.stride,
      );
    if (config.alignment === "natural" && stride.value % width !== 0n)
      return reject(
        "alignment",
        "stride",
        `Use a multiple of ${size} bytes`,
        spec.stride,
      );
    step = stride.value;
  }
  if (kind === "random") {
    const seed = unsigned(spec.seed, "seed", 32);
    if (!seed.ok) return seed;
    const slots = unsigned(spec.slots, "slots", 33);
    if (!slots.ok || !slots.value || slots.value > BigInt(states))
      return reject(
        "range",
        "slots",
        `Choose a slot count from 1 to ${states}`,
        spec.slots,
      );
    if (start.value + width * slots.value > config.capacity)
      return reject(
        "unmapped",
        "slots",
        "Reduce the slot count so the entire window fits RAM",
        spec.slots,
      );
    slot = randomSlot(Number(seed.value), Number(slots.value));
  }
  const operations: Operation[] = [];
  for (let i = 0; i < Number(count.value); i++) {
    const address = start.value + step * slot(i);
    const checked = validateOperation({ kind: "read", address, size }, config);
    if (!checked.ok)
      return at(checked, `operation ${i + 1}.${checked.diagnostic.field}`);
    operations.push(checked.value);
  }
  return { ok: true, value: operations };
}

/** Produce one complete, validated demand sequence without touching a simulation. */
export function prepareWorkload(
  spec: WorkloadSpec,
  config: Config,
): Result<Operation[]> {
  const checked = validateConfig(config);
  if (!checked.ok) return checked;
  if (!record(spec))
    return reject("shape", "workload", "Supply a workload object", spec);
  if (spec.kind === "custom")
    return (
      unexpected(spec, ["kind", "text"]) ?? parseTrace(spec.text, checked.value)
    );
  if (!["sequential", "repeated", "strided", "random"].includes(spec.kind))
    return reject(
      "unsupported",
      "kind",
      "Choose a supported workload",
      spec.kind,
    );
  const fields = ["kind", "count", "start", "size"];
  if (spec.kind === "strided") fields.push("stride");
  if (spec.kind === "random") fields.push("slots", "seed");
  return unexpected(spec, fields) ?? generate(spec, checked.value);
}

import type {
  Config,
  Diagnostic,
  Failure,
  Operation,
  Result,
} from "./contracts.ts";

function reject(
  code: Diagnostic["code"],
  field: string,
  message: string,
  input: unknown,
): Failure {
  const received =
    input === null
      ? "null"
      : typeof input === "object"
        ? Array.isArray(input)
          ? "array"
          : "object"
        : String(input);
  return { ok: false, diagnostic: { code, field, message, received } };
}
function record(input: unknown): input is Record<string, unknown> {
  return (
    typeof input === "object" &&
    input !== null &&
    !Array.isArray(input) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(input))
  );
}
function unexpected(input: Record<string, unknown>, fields: string[]) {
  const key = Object.keys(input).find((k) => !fields.includes(k));
  if (key !== undefined)
    return reject(
      "unsupported",
      key,
      "Remove this unsupported field",
      input[key],
    );
}
function validWidth(bits: unknown): bits is number {
  return (
    typeof bits === "number" &&
    Number.isInteger(bits) &&
    bits >= 1 &&
    bits <= 4096
  );
}
function widthError(bits: unknown) {
  return reject("range", "addressBits", "Use an integer from 1 to 4096", bits);
}
function checkAddress(address: unknown, bits: number): Result<bigint> {
  if (!validWidth(bits)) return widthError(bits);
  if (
    typeof address !== "bigint" ||
    address < 0n ||
    address >= 2n ** BigInt(bits)
  )
    return reject(
      "range",
      "address",
      `Use an unsigned bigint below 2^${bits}`,
      address,
    );
  return { ok: true, value: address };
}
export function parseAddress(text: string, bits: number): Result<bigint> {
  if (typeof text !== "string" || !/^(?:[0-9]+|0[xX][0-9a-fA-F]+)$/.test(text))
    return reject(
      "syntax",
      "address",
      "Use decimal digits or 0x-prefixed hexadecimal",
      text,
    );
  if (!validWidth(bits)) return widthError(bits);
  const hex = /^0x/i.test(text);
  const digits = text.slice(hex ? 2 : 0).replace(/^0+/, "");
  if (digits.length > (hex ? Math.ceil(bits / 4) : bits))
    return reject("range", "address", "Address exceeds configured width", text);
  return checkAddress(BigInt((hex ? "0x" : "") + (digits || "0")), bits);
}
export function formatAddress(
  address: bigint,
  bits: number,
  radix: 10 | 16 = 10,
): Result<string> {
  const valid = checkAddress(address, bits);
  if (!valid.ok) return valid;
  if (radix !== 10 && radix !== 16)
    return reject("unsupported", "radix", "Use 10 or 16", radix);
  return {
    ok: true,
    value: (radix === 16 ? "0x" : "") + address.toString(radix),
  };
}
export function validateConfig(input: unknown): Result<Config> {
  if (!record(input))
    return reject(
      "shape",
      "config",
      "Supply a plain configuration object",
      input,
    );
  const {
    addressBits,
    capacity,
    initialByte,
    accessSizes,
    readLatency,
    writeLatency,
    alignment,
    byteOrder,
  } = input;
  if (!validWidth(addressBits)) return widthError(addressBits);
  if (
    typeof capacity !== "bigint" ||
    capacity < 1n ||
    capacity > 2n ** BigInt(addressBits)
  )
    return reject(
      "range",
      "capacity",
      `Use a bigint byte count from 1 through 2^${addressBits}`,
      capacity,
    );
  if (typeof readLatency !== "bigint" || readLatency < 0n)
    return reject(
      "range",
      "readLatency",
      "Use nonnegative bigint ticks",
      readLatency,
    );
  if (typeof writeLatency !== "bigint" || writeLatency < 0n)
    return reject(
      "range",
      "writeLatency",
      "Use nonnegative bigint ticks",
      writeLatency,
    );
  if (
    typeof initialByte !== "number" ||
    !Number.isInteger(initialByte) ||
    initialByte < 0 ||
    initialByte > 255
  )
    return reject(
      "range",
      "initialByte",
      "Use an integer from 0 to 255",
      initialByte,
    );
  if (byteOrder !== "little" && byteOrder !== "big")
    return reject(
      "unsupported",
      "byteOrder",
      "Choose little or big",
      byteOrder,
    );
  if (alignment !== "natural" && alignment !== "unaligned")
    return reject(
      "unsupported",
      "alignment",
      "Choose natural or unaligned",
      alignment,
    );
  if (!Array.isArray(accessSizes) || !accessSizes.length)
    return reject(
      "shape",
      "accessSizes",
      "Supply a nonempty array of byte widths",
      accessSizes,
    );
  const sizes: number[] = [];
  for (let i = 0; i < accessSizes.length; i++) {
    const size: unknown = accessSizes[i];
    if (
      typeof size !== "number" ||
      ![1, 2, 4, 8].includes(size) ||
      BigInt(size) > capacity ||
      sizes.includes(size)
    )
      return reject(
        "unsupported",
        `accessSizes[${i}]`,
        "Choose distinct widths from 1, 2, 4, 8 bytes that fit RAM",
        size,
      );
    sizes.push(size);
  }
  const value = {
    addressBits,
    capacity,
    initialByte,
    accessSizes: sizes,
    readLatency,
    writeLatency,
    alignment,
    byteOrder,
  } satisfies Config;
  return unexpected(input, Object.keys(value)) ?? { ok: true, value };
}
export function validateOperation(
  input: unknown,
  config: Config,
): Result<Operation> {
  if (!record(input))
    return reject(
      "shape",
      "operation",
      "Supply a plain read or write object",
      input,
    );
  const { kind, address, size, value } = input;
  if (kind !== "read" && kind !== "write")
    return reject("unsupported", "kind", "Choose read or write", kind);
  if (typeof size !== "number" || !config.accessSizes.includes(size))
    return reject(
      "unsupported",
      "size",
      `Choose a configured width in bytes: ${config.accessSizes.join(", ")}`,
      size,
    );
  const start = checkAddress(address, config.addressBits);
  if (!start.ok) return start;
  const width = BigInt(size);
  if (start.value + width > config.capacity)
    return reject(
      "unmapped",
      "address",
      `Whole access must fit RAM. Maximum start for ${size} bytes is ${config.capacity - width}`,
      address,
    );
  if (config.alignment === "natural" && start.value % width !== 0n)
    return reject(
      "alignment",
      "address",
      `Use a multiple of ${size} bytes`,
      address,
    );
  const extra = unexpected(
    input,
    kind === "read"
      ? ["kind", "size", "address"]
      : ["kind", "size", "address", "value"],
  );
  if (extra) return extra;
  if (kind === "read")
    return { ok: true, value: { kind, address: start.value, size } };
  if (typeof value !== "bigint" || value < 0n || value >= 256n ** width)
    return reject(
      "range",
      "value",
      `Use an unsigned ${size * 8}-bit bigint`,
      value,
    );
  return { ok: true, value: { kind, address: start.value, size, value } };
}

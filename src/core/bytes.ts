import type { Config } from "./contracts.ts";

// The returned array is always in increasing address order.
export function unpack(
  value: bigint,
  size: number,
  order: Config["byteOrder"],
) {
  const bytes: number[] = [];
  for (let i = 0; i < size; i++) {
    bytes.push(Number(value % 256n));
    value /= 256n;
  }
  return order === "little" ? bytes : bytes.reverse();
}
export function pack(bytes: readonly number[], order: Config["byteOrder"]) {
  let value = 0n;
  for (let i = 0; i < bytes.length; i++) {
    const offset = order === "big" ? i : bytes.length - 1 - i;
    value = value * 256n + BigInt(bytes[offset]!);
  }
  return value;
}

import type { Config } from "./contracts.ts";

// For line transfers convert once, avoiding a growing bigint per byte.
const hexByte = Array.from({ length: 256 }, (_, byte) =>
  byte.toString(16).padStart(2, "0"),
);

// The returned array is always in increasing address order.
export function unpack(
  value: bigint,
  size: number,
  order: Config["byteOrder"],
) {
  if (value === 0n) return Array<number>(size).fill(0);
  if (size > 8) {
    const hex = value.toString(16).padStart(size * 2, "0");
    const result = new Array<number>(size);
    for (let i = 0; i < size; i++) {
      const offset = (order === "big" ? i : size - i - 1) * 2;
      result[i] = Number.parseInt(hex.slice(offset, offset + 2), 16);
    }
    return result;
  }
  const bytes: number[] = [];
  for (let i = 0; i < size; i++) {
    bytes.push(Number(value % 256n));
    value /= 256n;
  }
  return order === "little" ? bytes : bytes.reverse();
}
export function pack(bytes: readonly number[], order: Config["byteOrder"]) {
  if (bytes.length > 8) {
    const parts = bytes.map((byte) => hexByte[byte]!);
    if (order === "little") parts.reverse();
    return BigInt("0x" + parts.join(""));
  }
  let value = 0n;
  for (let i = 0; i < bytes.length; i++) {
    const offset = order === "big" ? i : bytes.length - 1 - i;
    value = value * 256n + BigInt(bytes[offset]!);
  }
  return value;
}

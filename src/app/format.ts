import type { OperationEvent } from "../core";
export const hex = (value: bigint) => "0x" + value.toString(16).toUpperCase();
export function ticks(n: bigint) {
  return n + (n === 1n ? " tick" : " ticks");
}
export function bytes(n: bigint) {
  for (const [unit, scale] of [
    ["EiB", 2n ** 60n],
    ["PiB", 2n ** 50n],
    ["TiB", 2n ** 40n],
    ["GiB", 2n ** 30n],
    ["MiB", 2n ** 20n],
    ["KiB", 1024n],
  ] as const)
    if (n >= scale && n % scale === 0n) return n / scale + " " + unit;
  return n + " B";
}
export function eventName(e: OperationEvent) {
  switch (e.kind) {
    case "lookup":
      return e.hit ? "Hit" : "Miss";
    case "ram-access":
      return e.access === "read" ? "RAM read" : "RAM write";
    case "advanced":
      return "Latency";
    case "started":
      return "Start";
    case "completed":
      return "Complete";
    default:
      return e.kind[0]!.toUpperCase() + e.kind.slice(1);
  }
}
export const levelOf = (e?: OperationEvent) =>
  e && "level" in e
    ? e.level
    : e?.component === "ram" && (e.kind === "read" || e.kind === "write")
      ? "ram"
      : undefined;
export function average(
  value: { numerator: bigint; denominator: bigint } | null,
) {
  if (!value) return "—";
  const tenths =
    (value.numerator * 10n + value.denominator / 2n) / value.denominator;
  return String(tenths / 10n) + (tenths % 10n ? "." + (tenths % 10n) : "");
}

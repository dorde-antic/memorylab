import type { Diagnostic, Failure } from "./contracts.ts";
export function reject(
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
export function record(input: unknown): input is Record<string, unknown> {
  return (
    typeof input === "object" &&
    input !== null &&
    !Array.isArray(input) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(input))
  );
}
export function unexpected(input: Record<string, unknown>, fields: string[]) {
  const key = Object.keys(input).find((k) => !fields.includes(k));
  if (key !== undefined)
    return reject(
      "unsupported",
      key,
      "Remove this unsupported field",
      input[key],
    );
}

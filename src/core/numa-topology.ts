import type { Result } from "./contracts.ts";
import { record, reject, unexpected } from "./diagnostics.ts";

export interface NumaTopology {
  mode?: "standard" | "msi" | "next-line";
  processors: { id: string; node: number; cores: string[] }[];
  costs: number[][];
  affinity: string[];
  privateLevels: number;
  pageSize: number;
  placement: "first-touch" | "interleave" | number;
}

export function exampleNuma(): NumaTopology {
  return {
    processors: [
      { id: "P0", node: 0, cores: ["C0", "C1"] },
      { id: "P1", node: 1, cores: ["C2", "C3"] },
    ],
    costs: [
      [0, 40],
      [60, 0],
    ],
    affinity: ["C0", "C2"],
    privateLevels: 0,
    pageSize: 4096,
    placement: "first-touch",
  };
}

function name(value: unknown): value is string {
  return (
    typeof value === "string" && value.length > 0 && value.trim() === value
  );
}
function index(value: unknown, count: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value < count
  );
}
export function checkTopology(
  input: unknown,
  depth: number,
  lineSize: number,
): Result<NumaTopology> {
  if (!record(input))
    return reject("shape", "topology", "Supply a topology object", input);
  const extra = unexpected(input, [
    "processors",
    "costs",
    "affinity",
    "privateLevels",
    "pageSize",
    "placement",
    "mode",
  ]);
  if (extra) return extra;
  const mode = Object.hasOwn(input, "mode") ? input.mode : "standard";
  if (mode !== "standard" && mode !== "msi" && mode !== "next-line")
    return reject(
      "unsupported",
      "mode",
      "Choose standard, msi or next-line",
      mode,
    );
  const { processors, costs, affinity, privateLevels, pageSize, placement } =
    input;
  if (!Array.isArray(costs) || !costs.length)
    return reject(
      "shape",
      "costs",
      "Supply a nonempty square tick matrix",
      costs,
    );
  const matrix: number[][] = [];
  for (const [i, row] of costs.entries()) {
    if (!Array.isArray(row) || row.length !== costs.length)
      return reject(
        "shape",
        `costs[${i}]`,
        "Supply one cost per destination node",
        row,
      );
    for (const [j, cost] of row.entries())
      if (!Number.isSafeInteger(cost) || cost < 0)
        return reject(
          "range",
          `costs[${i}][${j}]`,
          "Enter nonnegative safe integer ticks",
          cost,
        );
    matrix.push([...row]);
  }
  if (!Array.isArray(processors) || !processors.length)
    return reject(
      "shape",
      "processors",
      "Add at least one processor",
      processors,
    );
  const ids = new Set<string>(),
    cores = new Set<string>();
  const chips: NumaTopology["processors"] = [];
  for (const [i, p] of processors.entries()) {
    const path = `processors[${i}]`;
    if (!record(p))
      return reject("shape", path, "Supply a processor object", p);
    const unknown = unexpected(p, ["id", "node", "cores"]);
    if (unknown)
      return {
        ok: false,
        diagnostic: {
          ...unknown.diagnostic,
          field: path + "." + unknown.diagnostic.field,
        },
      };
    if (!name(p.id) || ids.has(p.id))
      return reject(
        "shape",
        path + ".id",
        "Use a unique processor name without surrounding spaces",
        p.id,
      );
    ids.add(p.id);
    if (!index(p.node, costs.length))
      return reject(
        "range",
        path + ".node",
        "Use a zero-based node in the cost matrix",
        p.node,
      );
    if (!Array.isArray(p.cores) || !p.cores.length)
      return reject("shape", path + ".cores", "Add at least one core", p.cores);
    for (const [j, id] of p.cores.entries()) {
      if (!name(id) || cores.has(id))
        return reject(
          "shape",
          path + ".cores[" + j + "]",
          "Use a globally unique core name without surrounding spaces",
          id,
        );
      cores.add(id);
    }
    chips.push({ id: p.id, node: p.node, cores: [...p.cores] });
  }
  if (!Array.isArray(affinity) || !affinity.length)
    return reject("shape", "affinity", "Schedule at least one core", affinity);
  for (const [i, id] of affinity.entries())
    if (!cores.has(id))
      return reject(
        "unsupported",
        `affinity[${i}]`,
        "Choose a configured core ID",
        id,
      );
  if (!index(privateLevels, depth + 1))
    return reject(
      "range",
      "privateLevels",
      `Choose 0 through ${depth} private cache levels`,
      privateLevels,
    );
  if (
    typeof pageSize !== "number" ||
    !Number.isSafeInteger(pageSize) ||
    pageSize <= 0 ||
    pageSize % lineSize !== 0
  )
    return reject(
      "range",
      "pageSize",
      `Use a positive safe multiple of ${lineSize} bytes`,
      pageSize,
    );
  if (
    placement !== "first-touch" &&
    placement !== "interleave" &&
    !index(placement, costs.length)
  )
    return reject(
      "range",
      "placement",
      "Use first-touch, interleave or a valid node number",
      placement,
    );
  return {
    ok: true,
    value: {
      mode,
      processors: chips,
      costs: matrix,
      affinity: [...affinity],
      privateLevels,
      pageSize,
      placement,
    },
  };
}

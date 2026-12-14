import { exampleNuma } from "../core";
import { it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { experiment, Routes } from "./Numa";
import { presets } from "./architecture.ts";
import { App } from "./App";
const draft = {
  processors: '[{"id":"P","node":0,"cores":["x","y"]}]',
  costs: "[[0,40],[60,0]]",
  pageSize: "4096",
  privateLevels: "1",
  affinity: "x, y",
  placement: "1",
};
const config = presets[0]!.config;
const spec = { kind: "repeated", start: "0", count: "2", size: 1 } as const;
it("connects the architecture A form and renders exact routes", () => {
  const app = renderToStaticMarkup(<App />);
  expect(app).toContain("Run NUMA");
  expect(app).toContain("Core affinity");
  const result = experiment(draft, config, spec);
  if (typeof result === "string") throw Error(result);
  const html = renderToStaticMarkup(<Routes report={result} />);
  expect(html).toContain("142 ticks");
  expect(html).toContain("0 local · 1 remote");
  expect(html).toContain("Remote RAM · Node 0 → 1");
  expect(html).toContain("L1 (private) miss");
  expect(html).toContain("L2 (shared) miss");
  expect(result.demands[1]?.latency).toBe(5n);
});
it("handles an empty schedule of demands", () => {
  const result = experiment(draft, config, { ...spec, count: "0" });
  if (typeof result === "string") throw Error(result);
  expect(renderToStaticMarkup(<Routes report={result} />)).toContain(
    "Empty workload",
  );
});
it.each([
  ["processors", "{"],
  ["costs", "3"],
  ["placement", "-2"],
  ["privateLevels", "4"],
  ["pageSize", "1e4"],
  ["affinity", "x,unknown"],
])("identifies %s errors", (key, value) => {
  expect(experiment({ ...draft, [key]: value }, config, spec)).toContain(key);
});

it.each([
  [0, "C0, C2", "first-touch", 98n, 1, 0],
  [1, "C0, C2", "first-touch", 102n, 1, 0],
  [3, "C0, C2", "first-touch", 254n, 1, 1],
  [3, "C0", "first-touch", 98n, 1, 0],
  [0, "C0, C2", "1", 138n, 0, 1],
] as const)(
  "checks classic private depth %i, schedule %s and placement %s",
  (depth, affinity, placement, totalLatency, local, remote) => {
    const example = exampleNuma();
    const r = experiment(
      {
        ...draft,
        processors: JSON.stringify(example.processors),
        costs: JSON.stringify(example.costs),
        privateLevels: String(depth),
        affinity,
        placement,
      },
      config,
      spec,
    );
    expect(r).toMatchObject({ totalLatency, local, remote });
  },
);

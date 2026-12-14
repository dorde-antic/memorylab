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

it("renders MSI transfers and disjoint write invalidations", () => {
  const r = experiment({ ...draft, mode: "msi" }, config, {
    kind: "custom",
    text: "write 0 1 77\nwrite 1 1 88",
  });
  if (typeof r === "string") throw Error(r);
  const html = renderToStaticMarkup(
    <Routes report={{ ...r, demands: r.demands.slice(1) }} />,
  );
  expect(html).toContain("Invalidations 1 · False sharing 1");
  expect(html).toContain("x · 0x0 · M → I");
  expect(html).toContain("y · 0x0 · I → M");
  expect(html).toContain("intervention · L2");
});
it("labels extra prefetch cost and rejects a private prefetch path", () => {
  const settings = { ...draft, mode: "next-line" };
  expect(experiment(settings, config, spec)).toContain("privateLevels");
  const r = experiment(
    { ...settings, privateLevels: "0", placement: "0" },
    config,
    spec,
  );
  if (typeof r === "string") throw Error(r);
  const html = renderToStaticMarkup(<Routes report={r} />);
  expect(html).toContain("Prefetch 0x40 · 97 ticks");
  expect(html).toContain("Prefetches 1 · 97 ticks included in total");
  expect(html).toContain("prefetch · Local RAM");
});

it("accounts for the remote miss avoided by a first-touch prefetch", () => {
  const example = exampleNuma();
  const settings = {
    ...draft,
    processors: JSON.stringify(example.processors),
    costs: JSON.stringify(example.costs),
    affinity: "C0, C2",
    placement: "first-touch",
    privateLevels: "0",
  };
  const reads = { kind: "custom", text: "read 0 1\nread 64 1" } as const;
  expect(experiment(settings, config, reads)).toMatchObject({
    totalLatency: 254n,
    remote: 1,
    local: 1,
  });
  expect(
    experiment({ ...settings, mode: "next-line" }, config, reads),
  ).toMatchObject({
    totalLatency: 195n,
    remote: 0,
    local: 2,
    prefetchTicks: 97n,
  });
});

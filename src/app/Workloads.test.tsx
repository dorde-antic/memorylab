import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { compareWorkload, exportComparison } from "../core";
import { presets } from "./architecture.ts";
import { Playground } from "./controller";
import { Workloads, Locality, RunMetrics } from "./Workloads";
import { Workspace } from "./App";
const classic = presets[0]!.config;
const ram = presets[3]!.config;
it("offers both editors and all patterns without fabricated results", () => {
  const html = renderToStaticMarkup(
    <Workloads config={classic} inspect={() => undefined} />,
  );
  for (const label of [
    "Edit A",
    "Edit B",
    "Sequential",
    "Strided",
    "Repeated",
    "Seeded random",
    "Custom trace",
    "Compare runs",
  ])
    expect(html).toContain(label);
  expect(html).not.toContain("Export JSON");
});
it("loads a cold comparison into a warm workspace with bounded timeline and exact totals", () => {
  const lab = new Playground(ram);
  lab.execute({ kind: "write", address: "0", size: 1, value: "99" });
  const result = compareWorkload(
    { kind: "repeated", start: "0", count: "30", size: 1 },
    classic,
    ram,
  );
  if (!result.ok) throw Error();
  const report = result.value;
  const saved = exportComparison(report);
  const summary = renderToStaticMarkup(<RunMetrics run={report.a} />);
  expect(summary).toContain("126 ticks");
  expect(summary).toContain("Hits 29 (96.7%)");
  expect(summary).toContain("Misses 1 (3.3%)");
  expect(summary).toContain(">4.2<");
  expect(renderToStaticMarkup(<Locality report={report} />)).toContain(
    "29 of 30",
  );
  for (const side of [report.a, report.b]) {
    expect(lab.load(side.config, report.operations)).toBeUndefined();
    expect(lab.history).toHaveLength(24);
    expect(lab.event?.kind).toBe("completed");
    expect(lab.selected?.value).toBe(0n);
    expect(lab.snapshot.metrics).toEqual(side.metrics);
    expect(renderToStaticMarkup(<Workspace lab={lab} />)).toContain(
      "Recorded #30",
    );
    lab.reset();
    expect(exportComparison(report)).toBe(saved);
  }
});
it("preserves state after a rejected batch and clears it on a valid empty load", () => {
  const lab = new Playground(classic);
  const op = { kind: "write", address: 0n, size: 1, value: 171n } as const;
  lab.load(classic, [op, { kind: "read", address: 0n, size: 1 }]);
  const snapshot = lab.snapshot;
  expect(lab.load(ram, [op, { ...op, value: 256n }])?.field).toBe("value");
  expect(lab.snapshot).toBe(snapshot);
  expect(lab.selected?.value).toBe(171n);
  const result = compareWorkload({ kind: "custom", text: "" }, classic, ram);
  if (!result.ok) throw Error();
  expect(renderToStaticMarkup(<Locality report={result.value} />)).toContain(
    "Empty workload",
  );
  lab.load(ram, []);
  expect(lab.history).toHaveLength(0);
  expect(lab.snapshot.time).toBe(0n);
});

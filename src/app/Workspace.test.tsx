import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Workspace } from "./App";
import { presets } from "./architecture.ts";
import { Playground } from "./controller";
import { Address, Metrics } from "./Inspectors";
import { Cache } from "./Cache";
import { Timeline } from "./Timeline";
import { Hierarchy } from "./Hierarchy";
import { type CacheLevel, type Config } from "../core/index";
import { average } from "./format";

const classic = presets[0]!.config;
const level = classic.hierarchy![0]!;
const read = { kind: "read", size: 1, address: "0x1040", value: "" } as const;
const render = (lab: Playground) =>
  renderToStaticMarkup(<Workspace lab={lab} />);
const noop = () => {};
function deep(depth: number): Config {
  return {
    ...classic,
    hierarchy: Array.from({ length: depth }, (_, i) => ({
      ...level,
      id: "Stage" + i,
      next: i + 1 === depth ? "ram" : "Stage" + (i + 1),
    })),
  };
}

it("renders a cold hierarchy, real cold read and warm local lookup totals", () => {
  const lab = new Playground(classic);
  const empty = render(lab);
  expect(empty).toContain("No trace selected");
  expect(empty).not.toContain("0.0%");
  expect(empty).toContain("0x1040");
  expect(empty).toContain("20 bits");
  expect(empty).toContain("Address set 1");
  expect(lab.execute(read)).toBeUndefined();
  const cold = render(lab);
  expect(cold).toContain("97 ticks");
  expect(cold).toContain("Miss · Fill");
  expect(cold).toContain("RAM read");
  expect(cold).toContain("0.0%");
  expect(cold).toContain("Filled");
  lab.execute({ ...read, address: "4160" });
  const warm = render(lab);
  expect(warm).toContain("50.0%");
  expect(warm).toContain(">1 tick<");
  expect(warm).not.toContain(">1 ticks<");
  expect(warm).toContain(">Hit<");
  expect(warm).toContain(">98<");
  expect(warm).toContain(">49<");
  lab.reset();
  expect(render(lab)).toEqual(empty);
});
it("reports payloads, latest dirty state and input-independent history after write/read", () => {
  const lab = new Playground(classic);
  lab.execute({ ...read, kind: "write", value: "0xAB" });
  const html = render(lab);
  expect(html).toContain("0xAB");
  expect(html).toContain("Modified");
  expect(html).toContain("<strong>Yes</strong>");
  expect(html).toContain(">AB</span>");
  lab.execute(read);
  expect(render(lab)).toContain("Result 0xAB");
  lab.clear();
  expect(render(lab)).toContain("No trace selected");
  expect(render(lab)).toContain(">AB</span>");
});
it("shows only visited components through the replay cursor, retaining committed state", () => {
  const lab = new Playground(classic);
  lab.execute(read);
  const state = lab.snapshot;
  lab.select(0, 1);
  const html = renderToStaticMarkup(
    <Hierarchy
      config={classic}
      trace={lab.selected}
      cursor={lab.cursor}
      selected={0}
      select={noop}
      configure={noop}
    />,
  );
  expect(html.match(/class="visit"/g)).toHaveLength(1);
  expect(html).toContain(">Miss<");
  expect(html).not.toContain("RAM read");
  const log = renderToStaticMarkup(
    <Timeline lab={lab} jump={noop} clear={noop} />,
  );
  expect(log).toContain("Miss · tick 0");
  expect(log).toContain("Set 1 · Tag 0x1 · Offset 0");
  expect(log.indexOf(">Start<")).toBeLessThan(log.indexOf(">Miss<"));
  expect(lab.snapshot).toBe(state);
  expect(lab.snapshot.metrics.operations).toBe(1n);
});
it("renders RAM alone after replacing a configured hierarchy", () => {
  const lab = new Playground(classic);
  lab.apply(presets[3]!.config);
  lab.execute(read);
  const html = render(lab);
  expect(html).toContain("RAM only");
  expect(html).toContain("80 ticks");
  expect(html).not.toContain("<h2>Cache state");
  expect(html).not.toContain("Hit rate");
});
it("keeps huge tags exact and separates arithmetic from bit-field layouts", () => {
  const address = 0xffffffffffffffffn;
  const display = (l: CacheLevel) =>
    renderToStaticMarkup(
      <Address level={l} bits={64} address={address} source="Input" />,
    );
  const plain = display({ ...level, capacity: 1n, lineSize: 1, ways: 1 });
  expect(plain).toContain("0xFFFFFFFFFFFFFFFF");
  expect(plain).toContain("1".repeat(64));
  expect(plain.match(/0 bits/g)).toHaveLength(2);
  expect(display({ ...level, capacity: 24n, lineSize: 3 })).toContain(
    "arithmetic indexing",
  );
});
it("bounds sets, ways, bytes, hierarchy, timeline and metrics markup", () => {
  const lab = new Playground(deep(1200));
  lab.execute(read);
  const html = render(lab);
  expect(html.match(/class="package"/g)).toHaveLength(4);
  expect(html.match(/aria-label="Inspect way /g)).toHaveLength(4);
  expect(html.match(/class="visit"/g)).toHaveLength(3);
  expect(html).not.toContain("Stage1000");
  expect(html.match(/class="dot tone/g)).toHaveLength(6);
  const log = renderToStaticMarkup(
    <Timeline lab={lab} jump={noop} clear={noop} />,
  );
  expect(log.match(/<button/g)).toHaveLength(11);
  const massive = {
    ...level,
    id: "Big",
    next: "ram",
    capacity: 2n ** 60n,
    lineSize: 4096,
    ways: 2 ** 20,
  };
  const huge = new Playground({ ...classic, hierarchy: [massive] });
  huge.execute({ ...read, address: "0" });
  const table = renderToStaticMarkup(
    <Cache
      level={massive}
      state={huge.snapshot.levels![0]!}
      addressBits={32}
      address={0n}
      recent={huge.selected!.events}
    />,
  );
  expect(table.match(/aria-label="Inspect way /g)).toHaveLength(4);
  expect(table.match(/aria-label="Offset /g)).toHaveLength(16);
  expect(table).toContain("1048576 ways");
});
it("uses exact integer formatting for aggregates above 2^53", () => {
  expect(average(null)).toBe("—");
  expect(average({ numerator: 18014398509481987n, denominator: 2n })).toBe(
    "9007199254740993.5",
  );
  const lab = new Playground({ ...classic, readLatency: 9007199254740993n });
  lab.execute(read);
  expect(renderToStaticMarkup(<Metrics snapshot={lab.snapshot} />)).toContain(
    "9007199254741010",
  );
});

it("shows large exact RAM capacities in binary units", () => {
  const lab = new Playground({
    ...classic,
    addressBits: 64,
    capacity: 1n << 60n,
  });
  expect(render(lab)).toContain("1 EiB");
});

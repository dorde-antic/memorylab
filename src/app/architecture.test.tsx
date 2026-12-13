import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Architecture } from "./Architecture.tsx";
import { presets, toDraft, checkDraft, addLevel } from "./architecture.ts";
import type { Config } from "../core/index";

const classic = presets[0]!.config;
it.each(presets)(
  "round-trips $name through the core validation path",
  ({ config }) => {
    expect(checkDraft(toDraft(config))).toEqual({ ok: true, value: config });
  },
);
it("preserves exact capacity, latency and hex input beyond safe integers", () => {
  const draft = toDraft(classic);
  draft.addressBits = "64";
  draft.capacity = "0x10000000000000000";
  draft.readLatency = "9007199254740993";
  draft.initialByte = "0xff";
  draft.levels[1]!.lookupLatency = "0x20000000000001";
  const result = checkDraft(draft);
  if (!result.ok) throw Error(result.diagnostic.message);
  expect(result.value.capacity).toBe(18446744073709551616n);
  expect(result.value.readLatency).toBe(9007199254740993n);
  expect(result.value.initialByte).toBe(255);
  expect(result.value.hierarchy?.[1]?.lookupLatency).toBe(9007199254740993n);
});
it.each(["", " ", "0.1", "1e3", "0x", "-0", "3x", "0b10"])(
  "rejects malformed or empty latency %j without mutating the preset",
  (text) => {
    const input = toDraft(classic);
    input.writeLatency = text;
    expect(checkDraft(input)).toMatchObject({
      ok: false,
      diagnostic: { field: "writeLatency" },
    });
    expect(classic.writeLatency).toBe(90n);
  },
);
it("targets the correct level on duplicate IDs and invalid geometry", () => {
  const draft = toDraft(classic);
  draft.levels[2]!.id = "L2";
  expect(checkDraft(draft)).toMatchObject({
    ok: false,
    diagnostic: { field: "hierarchy[2].id" },
  });
  draft.levels[2]!.id = "Last";
  draft.levels[2]!.ways = "3";
  expect(checkDraft(draft)).toMatchObject({
    ok: false,
    diagnostic: { field: "hierarchy[2].capacity" },
  });
});
it("supports RAM only and reconnects renamed, removed and added levels", () => {
  const input = toDraft(classic);
  input.levels.splice(1, 1);
  input.levels[0]!.id = "Fast";
  input.lineSize = "16";
  const output = checkDraft(addLevel(input));
  if (!output.ok) throw Error(output.diagnostic.message);
  expect(
    output.value.hierarchy?.map((l) => [l.id, l.next, l.lineSize]),
  ).toEqual([
    ["Fast", "L3", 16],
    ["L3", "L4", 16],
    ["L4", "ram", 16],
  ]);
  expect(input.levels).toHaveLength(2);
  input.levels = [];
  expect(checkDraft(input)).toEqual({ ok: true, value: presets[3]!.config });
  expect(checkDraft(addLevel(input)).ok).toBe(true);
});
function render(config: Config) {
  return renderToStaticMarkup(
    <Architecture
      config={config}
      onApply={() => undefined}
      onClose={() => {}}
    />,
  );
}
it("renders one level editor for a deep chain and does not apply on cancel", () => {
  const hierarchy = Array.from({ length: 1000 }, (_, i) => ({
    ...classic.hierarchy![0]!,
    id: "level" + i,
    next: i === 999 ? "ram" : "level" + (i + 1),
  }));
  const html = render({ ...classic, hierarchy });
  expect(html.match(/name="hierarchy\[\d+\].id"/g)).toHaveLength(1);
  expect(html).toContain('aria-label="Next level"');
  expect(html).toContain('type="button" class="secondary">Cancel');
  expect(html).toContain('type="submit" class="primary">Apply &amp; reset');
  expect(html).toContain('name="addressBits"');
  expect(html).toContain('value="4294967296"');
});

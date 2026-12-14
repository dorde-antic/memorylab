import { it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { validateConfig } from "../core";
import { lessons, startingInputs } from "./lessons";
import { grade, lessonFor, shareFragment, readFragment } from "./learning";
import { Learn, Feedback } from "./Learn";

const first = startingInputs(lessonFor("reuse"));
it.each(lessons)("round-trips $lesson without answers or lost data", (l) => {
  const input = startingInputs(l);
  const hash = shareFragment(l);
  expect(hash).not.toContain("answer");
  expect(validateConfig(input.a).ok && validateConfig(input.b).ok).toBe(true);
  const restored = readFragment(hash)!;
  expect(restored).toEqual(input);
  expect(grade(restored, "Tie")).toEqual(grade(input, "Tie"));
});
it.each([
  ["reuse", "A", 98n, 160n],
  ["spatial", "A", 84n, 324n],
  ["conflict", "B", 243n, 163n],
  ["replacement", "A", 245n, 325n],
  ["placement", "B", 254n, 98n],
  // A pays a cold fill, owner write-back and remote refill. B fetches two distinct lines.
  ["sharing", "B", 81n + 90n + 141n, 81n + 141n],
  ["prefetch", "B", 254n, 195n],
] as const)("checks hand-derived %s outcomes", (id, answer, a, b) => {
  const input = startingInputs(lessonFor(id));
  const result = grade(input, answer);
  expect(result).toMatchObject({
    answer,
    correct: true,
    a: { ticks: a },
    b: { ticks: b },
  });
  expect(grade(input, "Tie").correct).toBe(false);
});
it("changes feedback on a shorter workload, a slower RAM and identical architectures", () => {
  expect(grade({ ...first, text: "read 0 1" }, "B").correct).toBe(true);
  const r = grade({ ...first, a: { ...first.a, readLatency: 200n } }, "B");
  expect(r.a.ticks).toBe(218n);
  expect(r.correct).toBe(true);
  expect(grade({ ...first, b: first.a }, "Tie").correct).toBe(true);
});
it("explains actual cache and MSI events, including zero false sharing after an edit", () => {
  const conflict = grade(lessonFor("conflict"), "A");
  expect(conflict.a.explanation).toContain("Misses: 3");
  expect(conflict.b.evictions).toBe(0n);
  const l = lessonFor("sharing");
  const r = grade(l, "B");
  expect(r.a.explanation).toContain("Disjoint byte ranges: 1");
  const changed = grade({ ...l, text: "write 0 1 17\nwrite 0 1 34" }, "Tie");
  expect(changed.correct).toBe(true);
  expect(changed.a.explanation).toContain(
    "Invalidations: 1. Disjoint byte ranges: 0",
  );
  expect(grade(lessonFor("placement"), "B").a.explanation).toContain(
    "node 1 to node 0",
  );
});
it("preserves Unicode, hex, delimiters and wide unsigned addresses through URL parsing", () => {
  const wide = {
    ...first.b,
    addressBits: 64,
    capacity: 1n << 64n,
    readLatency: 1n << 70n,
  };
  const input = {
    ...first,
    a: {
      ...wide,
      hierarchy: [{ ...first.a.hierarchy![0]!, id: "Čip #1 & %", next: "ram" }],
    },
    b: wide,
    text: "read 0x20000000000001 1",
  };
  const url = new URL("https://example.test/memorylab/#overview");
  url.hash = shareFragment(input);
  expect(readFragment(new URL(url.href).hash)).toEqual(input);
  expect(url.pathname).toBe("/memorylab/");
});
it("ignores normal navigation and rejects oversized outbound links", () => {
  expect(readFragment("#roadmap")).toBeUndefined();
  expect(() =>
    shareFragment({ ...first, text: "read 0 1\n".repeat(2000) }),
  ).toThrow(/Shorten/);
});
it.each([
  "#learn=%F1",
  "#learn={",
  "#learn=null",
  "#learn=[]",
  "#learn=" + "x".repeat(16384),
])("rejects malformed links %#", (hash) =>
  expect(() => readFragment(hash)).toThrow(),
);
it.each([
  { version: 2 },
  { lesson: "unknown" },
  { text: "" },
  { text: "write 0 1 256" },
  { a: null },
  { b: { capacity: "abc" } },
  { extra: true },
  { lesson: "placement", text: "write 0 1 3\nread 0 1", b: first.a },
])("rejects invalid experiment fields %#", (patch) => {
  const data = JSON.parse(decodeURIComponent(shareFragment(first).slice(7)));
  const hash =
    "#learn=" +
    encodeURIComponent(
      JSON.stringify({ ...data, ...patch }, (_, v: unknown) =>
        typeof v === "bigint" ? String(v) : v,
      ),
    );
  expect(() => readFragment(hash)).toThrow();
});
it("rejects empty exercises and incompatible shared architectures", () => {
  expect(() => grade({ ...first, text: "  " }, "Tie")).toThrow(/operation/);
  expect(() =>
    grade({ ...first, b: { ...first.b, accessSizes: [2] } }, "A"),
  ).toThrow(/B.line 1.size/);
});
it("renders a prediction before results and gives evidence after a wrong answer", () => {
  const html = renderToStaticMarkup(<Learn config={first.a} />);
  expect(html).toContain("Check prediction");
  expect(html).not.toContain("98 ticks");
  for (const l of lessons) expect(html).toContain(l.title);
  const result = renderToStaticMarkup(
    <Feedback score={grade(first, "B")} retry="try a change" />,
  );
  expect(result).toContain("Try again");
  expect(result).toContain("98 ticks");
  expect(result).toContain("160 ticks");
  expect(result).toContain("1 of 2 lookups");
});
it("ties the replay evidence to hit, eviction, remote and invalidation events", () => {
  const reuse = grade(first, "A");
  expect(reuse.a.steps[1]).toBe("0x0 · L1 hit → 1 tick");
  expect(reuse.b.steps[1]).toBe("0x0 · 80 ticks");
  expect(grade(lessonFor("conflict"), "B").a.steps[1]).toContain("evicted 0x0");
  expect(grade(lessonFor("placement"), "B").a.steps[1]).toContain("remote RAM");
  expect(grade(lessonFor("sharing"), "B").a.steps[1]).toContain(
    "invalidated C0 (false sharing)",
  );
  expect(grade(lessonFor("prefetch"), "B").b.steps[0]).toContain(
    "prefetched 0x40",
  );
});
it("bounds replay separately from scoring", () => {
  const r = grade({ ...first, text: "read 0 1\n".repeat(40) }, "A");
  expect(r.a.steps).toHaveLength(32);
  expect(r.count).toBe(40);
  expect(r.a.ticks).toBe(136n);
});

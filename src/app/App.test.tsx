import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import { App } from "./App";
import { readRoadmap, milestones } from "./roadmap";
const html = renderToStaticMarkup(<App />);
it("renders a labelled main navigation and one page heading without a DOM", () => {
  expect(html).toContain('<nav aria-label="Main">');
  expect(html.match(/<h1/g)).toHaveLength(1);
});
it("resolves every navigation link to a unique destination", () => {
  const links = Array.from(
    html.matchAll(/<a [^>]*href="#([^"]+)"/g),
    (m) => m[1],
  );
  expect(new Set(links)).toEqual(new Set(["overview", "roadmap"]));
  for (const id of links) expect(html.split('id="' + id + '"')).toHaveLength(2);
});
it("exposes all ten objectives as native disclosures", () => {
  expect(html.match(/<summary><span class="mono">M/g)).toHaveLength(10);
  expect(html).toContain("Engineering Foundation");
  expect(html).toContain("Production Readiness");
});
it("distinguishes available visualization from future milestones", () => {
  expect(milestones[5]?.status).toBe("Implemented · pending user acceptance");
  expect(milestones[6]?.status).toBe("Implemented · pending user acceptance");
  expect(milestones[7]?.status).toBe("Implemented · pending user acceptance");
  expect(milestones[8]?.status).toBe("Implemented · pending user acceptance");
  expect(milestones.slice(9).every((m) => m.status === "Planned")).toBe(true);
  expect(html).toContain("The memory engine runs in Node.js");
  expect(html.match(/>Planned</g)).toHaveLength(1);
});
it.each([
  "",
  "## M0 — Missing fields",
  "## M1 — Gap\n- **Status** Planned\n- **Objective** Test",
])("rejects malformed roadmap %s", (input) =>
  expect(() => readRoadmap(input)).toThrow(/roadmap/i),
);

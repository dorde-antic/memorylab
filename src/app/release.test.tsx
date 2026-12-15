import { Recovery, RecoveryNotice } from "./Recovery";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { App } from "./App";
import { Architecture } from "./Architecture.tsx";
import { presets } from "./architecture.ts";
import { readFileSync } from "node:fs";
const styles = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
const editorStyles = readFileSync(
  new URL("./architecture.css", import.meta.url),
  "utf8",
);

const html = renderToStaticMarkup(<App />);
it("offers a keyboard bypass and labelled configuration dialog trigger", () => {
  expect(html).toContain("Skip to main content");
  expect(html).toContain('<main class="wrap" tabindex="-1"');
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).toContain('aria-label="Operation"');
});
it("keeps file controls separate from the apply action", () => {
  const form = renderToStaticMarkup(
    <Architecture
      config={presets[0]!.config}
      onApply={() => undefined}
      onClose={() => {}}
    />,
  );
  expect(form).toContain('type="file" accept=".json,application/json"');
  expect(form).toContain('type="button" class="secondary">Export architecture');
  expect(form.match(/type="submit"/g)).toHaveLength(1);
});
it("provides wrapping status and file controls for narrow viewports", () => {
  expect(styles).toMatch(
    /#roadmap summary span:last-child\s*\{[^}]*white-space:\s*normal/,
  );
  expect(editorStyles).toMatch(
    /@media \(max-width: 520px\)\s*\{\s*\.arch-files\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\)/,
  );
  expect(styles).toContain("prefers-reduced-motion");
  expect(styles).toContain(":focus-visible");
});
it("keeps normal content and offers an explicit recovery action on render failure", () => {
  expect(
    renderToStaticMarkup(
      <Recovery>
        <span>Ready</span>
      </Recovery>,
    ),
  ).toBe("<span>Ready</span>");
  const fallback = renderToStaticMarkup(<RecoveryNotice restart={() => {}} />);
  expect(fallback).toContain('role="alert"');
  expect(fallback).toContain("Restart playground");
  expect(fallback).toContain("clear the current simulation");
});

import { expect, it } from "vitest";
import * as core from "./index.ts";
it("exposes only the supported headless API in Node", () => {
  expect(typeof window).toBe("undefined");
  expect(Object.keys(core).sort()).toEqual([
    "cacheRatios",
    "compareWorkload",
    "createSimulation",
    "exampleHierarchy",
    "exportComparison",
    "formatAddress",
    "inspectAddress",
    "parseAddress",
    "prepareWorkload",
    "validateConfig",
  ]);
});

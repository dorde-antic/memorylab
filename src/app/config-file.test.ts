import { it, expect, vi } from "vitest";
import { createSimulation, type Config } from "../core";
import { presets, checkDraft, toDraft } from "./architecture.ts";
import {
  importArchitecture,
  exportArchitecture,
  readArchitecture,
} from "./config-file";
import { Playground } from "./controller";

const classic = presets[0]!.config;
function execute(config: Config) {
  const boot = createSimulation(config);
  if (!boot.ok) throw Error(boot.diagnostic.message);
  const events = boot.value.run([
    { kind: "write", address: 3n, size: 2, value: 0xabcdn },
    { kind: "read", address: 4n, size: 1 },
  ]);
  return { events, state: boot.value.snapshot() };
}
it.each(presets)(
  "preserves $name through file, draft, execution and snapshot",
  ({ config }) => {
    const parsed = importArchitecture(exportArchitecture(config));
    const checked = checkDraft(toDraft(parsed));
    if (!checked.ok) throw Error(checked.diagnostic.message);
    expect(checked.value).toEqual(config);
    expect(execute(checked.value)).toEqual(execute(config));
  },
);
it("round-trips exact wide values, Unicode IDs and asymmetric policies", async () => {
  const config = {
    ...classic,
    addressBits: 4096,
    capacity: 1n << 4096n,
    readLatency: 1n << 72n,
    writeLatency: 0n,
    byteOrder: "big" as const,
    hierarchy: [
      {
        ...classic.hierarchy![0]!,
        id: "Čip 🚀",
        next: "ram",
        lookupLatency: 1n << 60n,
        replacement: "fifo" as const,
        writePolicy: "write-through" as const,
        allocation: "no-write-allocate" as const,
      },
    ],
  };
  const text = exportArchitecture(config);
  const loaded = await readArchitecture(new Blob([text]));
  expect(loaded).toEqual(config);
  expect(execute(loaded)).toEqual(execute(config));
});
it.each([
  "",
  "{",
  "null",
  "[]",
  "{}",
  '{"format":"memorylab-architecture-v2","config":{}}',
  '{"format":"memorylab-comparison-v1","config":{}}',
])("rejects malformed or unsupported file %#", (text) =>
  expect(() => importArchitecture(text)).toThrow(),
);
it.each([
  ["capacity", 123],
  ["readLatency", "-1"],
  ["writeLatency", "1e5"],
  ["accessSizes", [3]],
  ["initialByte", 256],
  ["unexpected", 1],
  ["hierarchy", []],
] as const)(
  "rejects invalid %s without replacing a live session",
  (key, value) => {
    const payload = JSON.parse(exportArchitecture(classic));
    payload.config[key] = value;
    const lab = new Playground(classic);
    lab.execute({ kind: "write", address: "0", size: 1, value: "99" });
    const state = lab.snapshot;
    expect(() =>
      lab.apply(importArchitecture(JSON.stringify(payload))),
    ).toThrow(key);
    expect(lab.snapshot).toBe(state);
    expect(lab.history).toHaveLength(1);
  },
);
it("rejects broken links instead of reconstructing them in the draft", () => {
  const file = JSON.parse(exportArchitecture(classic));
  file.config.hierarchy[0].next = "missing";
  expect(() => importArchitecture(JSON.stringify(file))).toThrow("next");
});
it("checks byte limits before reading and handles unreadable files", async () => {
  const text = vi.fn().mockRejectedValue(Error());
  await expect(readArchitecture({ size: 1048577, text })).rejects.toThrow(
    "1 MiB",
  );
  expect(text).not.toHaveBeenCalled();
  await expect(readArchitecture({ size: 1048576, text })).rejects.toThrow(
    "Unable to read",
  );
  expect(() => importArchitecture("é".repeat(524289))).toThrow("1 MiB");
});
it("rejects legacy shorthand and invalid export drafts explicitly", () => {
  const { hierarchy, ...ram } = classic;
  const { id, next, ...cache } = hierarchy![0]!;
  expect(id).not.toBe(next);
  expect(() => exportArchitecture({ ...ram, cache })).toThrow("legacy");
  expect(() => exportArchitecture({ ...ram, capacity: 0n })).toThrow(
    "capacity",
  );
});

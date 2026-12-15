import { it, expect } from "vitest";
import { pack, unpack } from "./bytes.ts";
import { createSimulation, exampleHierarchy, type Config } from "./index.ts";

it.each(["big", "little"] as const)(
  "preserves leading zeroes, high bytes and partial widths in %s order",
  (order) => {
    for (const size of [1, 2, 4, 8, 9, 15, 32, 63, 64, 65, 257, 4096]) {
      const bytes = Array.from({ length: size }, (_, i) =>
        i === 0 || i === size - 1 ? 0 : (i * 97 + 233) % 256,
      );
      const reference = Buffer.from(bytes);
      if (order === "little") reference.reverse();
      const value = BigInt("0x" + reference.toString("hex"));
      expect(pack(bytes, order)).toBe(value);
      expect(unpack(value, size, order)).toEqual(bytes);
      expect(unpack(0n, size, order)).toEqual(Array(size).fill(0));
    }
  },
);
it.each(["big", "little"] as const)(
  "retains modified bytes after wide dirty eviction in %s order",
  (byteOrder) => {
    const config: Config = {
      capacity: 8192n,
      addressBits: 13,
      initialByte: 171,
      readLatency: 5n,
      writeLatency: 11n,
      accessSizes: [1, 2, 8],
      alignment: "unaligned",
      byteOrder,
      hierarchy: [
        {
          ...exampleHierarchy()[0]!,
          next: "ram",
          capacity: 4096n,
          lineSize: 4096,
          ways: 1,
        },
      ],
    };
    const r = createSimulation(config);
    if (!r.ok) throw Error();
    const s = r.value;
    const commands = [
      { kind: "read", address: 0n, size: 8 },
      { kind: "write", address: 4095n, size: 2, value: 0xfe01n },
      { kind: "read", address: 4095n, size: 2 },
    ] as const;
    const results = s.run(commands);
    expect(results.map((x) => x.ok && x.value)).toEqual([
      0xababababababababn,
      0xfe01n,
      0xfe01n,
    ]);
    expect(s.snapshot().time).toBe(47n);
    s.reset();
    expect(s.run(commands)).toEqual(results);
  },
);

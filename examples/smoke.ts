import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { preview } from "vite";

const labs = process.argv.includes("--labs");
const base = labs ? "/memorylab/" : "/";
const outDir = labs ? "dist-labs" : "dist";
const server = await preview({
  base,
  build: { outDir },
  preview: { host: "127.0.0.1", port: 0, open: false },
});
try {
  const address = server.httpServer.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  let compressed = 0;
  async function check(path: string, file: string, type: RegExp) {
    const response = await fetch(origin + path, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", type);
    const expected = await readFile(join(outDir, file));
    assert(expected.length > 0);
    compressed += gzipSync(expected).byteLength;
    assert(
      Buffer.from(await response.arrayBuffer()).equals(expected),
      path + " differs from build",
    );
    return expected.toString();
  }
  const html = await check(base, "index.html", /text\/html/);
  assert.match(html, /id="root"/);
  assert.doesNotMatch(html, /\/src\/|@vite\/client/);
  const assets = Array.from(
    html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g),
    (m) => m[1]!,
  );
  for (const ext of [".css", ".js"])
    assert(assets.some((path) => path.endsWith(ext)));
  for (const asset of assets) {
    assert(asset.startsWith(base + "assets/"), asset);
    await check(
      asset,
      asset.slice(base.length),
      asset.endsWith(".js") ? /javascript/ : /text\/css/,
    );
  }
  assert(
    compressed <= 128 * 1024,
    "Entry assets exceed the 128 KiB gzip review budget",
  );
  console.log(
    "Preview passed",
    compressed,
    "bytes gzip",
    base,
    assets.length,
    "assets matched the build",
  );
} finally {
  await server.close();
}

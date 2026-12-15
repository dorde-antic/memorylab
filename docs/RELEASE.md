# MemoryLab release runbook

## Release gates

- [ ] Record the candidate commit and any remaining changes. Verify a clean install with Node 22.13+ on the 22.x line and npm 10.
- [ ] Run `npm ci`, `npm run verify` and `npm run profile`. Investigate failed checks, changed result fingerprints or substantial repeatable slowdowns.
- [ ] Complete the [manual checks](TESTING.md) for M5 through M9 on desktop and phone, including keyboard navigation. Record actual browser versions and results.
- [ ] Confirm the hosting target and save the current known-good release, asset manifest and deployment identifier. Obtain explicit deployment approval.
- [ ] After publication verify the selected route, asset types, a cold and warm read, a lesson link and a configuration round trip.

## Builds and preview

| Target                                          | Build                | Output     | Local preview                                                       |
| ----------------------------------------------- | -------------------- | ---------- | ------------------------------------------------------------------- |
| Standalone root, planned memorylab.djoleant.com | `npm run build`      | dist/      | `npm run preview -- --host 127.0.0.1 --port 4187 --strictPort`      |
| Existing labs.djoleant.com/memorylab/ mount     | `npm run build:labs` | dist-labs/ | `npm run preview:labs -- --host 127.0.0.1 --port 4188 --strictPort` |

Open http://127.0.0.1:4187/ or http://127.0.0.1:4188/memorylab/ respectively. Each build references its own absolute asset base. Do not mix outputs. Generated files stay out of Git.

Verification includes two ephemeral HTTP previews bound to loopback. The smoke script checks status, MIME types, byte equality, entry asset paths and a combined 128 KiB gzip review budget for HTML, CSS and JavaScript. This budget leaves room above the measured build and flags significant entry growth. The checks do not exercise a browser or a remote host.

## Deployment and rollback

For the shared Worker, review the sibling djoleant-labs worker.js and wrangler.jsonc before staging. At review time the Worker redirects /memorylab to /memorylab/ and serves files from public/. Back up the entire current public/memorylab directory outside public. Copy the contents of dist-labs into public/memorylab, including index.html and assets. Keep previously referenced hashed assets during the transition. Verify that other applications, Worker routing and bindings are unchanged. Review the complete shared release before publishing through its existing Cloudflare process.

For standalone hosting, configure the approved static project with the root build and dist/ output. Confirm the domain assignment separately. Neither target requires a simulation backend. Treat index.html as revalidatable and retain matching hashed assets. Lesson and roadmap links use fragments.

On failed asset requests, broken navigation, wrong results or startup errors, stop rollout. Restore the recorded known-good deployment or restore the saved directory and publish the reviewed previous release. For the shared Worker check for unrelated updates before reverting an entire deployment. Recheck HTML, JS, CSS, the two-read trace and sibling routes. Record the incident, candidate and restored versions. Do not change DNS as part of an asset rollback.

## Compatibility and measured limits

Use modern browsers with ES2022, bigint, native dialog, inert, CSS :has(), grid subgrid, container units, Blob and File.text. Clipboard sharing includes a manual fallback. Browser and device compatibility still need user verification. State is in memory. Restarting or refreshing discards unsaved work.

Architecture files use a JSON object with exactly format = memorylab-architecture-v1 and config. Capacities and tick costs are unsigned decimal strings. Counts, byte widths and addressBits remain numbers. The schema follows [Config](SIMULATION_MODEL.md) in RAM-only or named hierarchy form. Legacy headless cache shorthand, reports, missing links and unsupported versions are rejected. The UTF-8 size limit is 1 MiB. There is no implicit migration or browser storage.

### Local profile

Node 22.23.3, Apple silicon, one warm-up followed by five samples per case. Medians in milliseconds measure cold engine work, excluding hashing, rendering and I/O. Both sides use the classic hierarchy for comparisons. The random workload uses seed 42. Every before/after pair produced the same SHA-256 digest of the complete serialized result.

| Case                                                | Before | After |
| --------------------------------------------------- | -----: | ----: |
| 4096 repeated reads, A/B                            |    8.6 |   8.7 |
| 4096 sequential reads, A/B                          |   10.4 |   9.9 |
| 4096 random reads, A/B                              |  102.0 |  68.4 |
| 4096 random reads, MSI                              |   50.5 |  28.8 |
| 32 strided reads, 4096-byte lines, nonzero RAM, A/B | 4040.5 |  46.8 |

A 0.1 ms change is within ordinary timing variation. Use repeated samples on the same host. These measurements do not predict real hardware latency. Limits remain 4096 operations per workload, 4096 bytes per cache line and 4096 address bits. Large combinations, deep chains and populated snapshots can still exhaust host resources or delay input. No worker, network persistence or CPU-cycle model was introduced.

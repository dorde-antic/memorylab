import { useRef, useState, useEffect } from "react";
import {
  compareWorkload,
  exportComparison,
  type Comparison,
  type NumaReport,
  type Config,
  type Diagnostic,
  type Operation,
  type RunSummary,
  type WorkloadSpec,
} from "../core";
import { downloadJson } from "./download";
import { Numa } from "./Numa";
import { Architecture } from "./Architecture.tsx";
import { ramPreset } from "./architecture.ts";
import { average, bytes, ticks } from "./format";
import "./workloads.css";

type Side = "a" | "b";
type Props = {
  config: Config;
  inspect: (config: Config, operations: Operation[]) => Diagnostic | undefined;
};
const sides = ["a", "b"] as const;

export function RunMetrics({ run }: { run: RunSummary }) {
  return (
    <dl>
      <div>
        <dt>Mean latency (ticks)</dt>
        <dd>{average(run.metrics.averageLatency)}</dd>
      </div>
      <div>
        <dt>Total latency</dt>
        <dd>{ticks(run.metrics.totalLatency)}</dd>
      </div>
      <div>
        <dt>All evictions</dt>
        <dd>{String(run.evictions)}</dd>
      </div>
      {run.levels.map((l) => (
        <div className="level-result" key={l.id}>
          <dt>
            {l.id} · {String(l.lookups)} lookups
          </dt>
          <dd>
            Hits {String(l.hits)} ({l.ratios.hit}) · Misses {String(l.misses)} (
            {l.ratios.miss}) · Evictions {String(l.evictions)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Locality({ report }: { report: Comparison }) {
  const { adjacent, pairs, reused, distinctStarts } = report.locality;
  return (
    <div role="status">
      <strong>
        {report.operations.length
          ? report.operations.length +
            " operations · " +
            distinctStarts +
            " distinct starts"
          : "Empty workload · no operations"}
      </strong>
      <p>
        Spatial · {pairs ? adjacent + " of " + pairs : "—"} consecutive pairs
        touch adjacent spans.
      </p>
      <p>
        Temporal ·{" "}
        {report.operations.length
          ? reused + " of " + report.operations.length
          : "—"}{" "}
        operations revisit an earlier start address.
      </p>
    </div>
  );
}

export function Workloads({ config, inspect }: Props) {
  const [pair, setPair] = useState({ a: config, b: ramPreset.config });
  const [editing, setEditing] = useState<Side>();
  const panel = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<WorkloadSpec["kind"]>("sequential");
  const [fields, setFields] = useState({
    count: "64",
    start: "0",
    size: String(config.accessSizes[0]),
    stride: "64",
    seed: "42",
    slots: "128",
    text: "",
  });
  useEffect(() => {
    if (editing) dialog.current?.showModal();
  }, [editing]);
  const [report, setReport] = useState<Comparison>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [inspected, setInspected] = useState<Side>();
  const [numa, setNuma] = useState<NumaReport | string>();
  function clear() {
    setNuma(undefined);
    setReport(undefined);
    setError("");
    setInspected(undefined);
  }
  function change(side: Side, next: Config) {
    setPair({ ...pair, [side]: next });
    clear();
  }
  function close() {
    dialog.current?.close();
    setEditing(undefined);
  }
  function update(key: keyof typeof fields, value: string) {
    setFields({ ...fields, [key]: value });
    clear();
  }
  async function read(file: File) {
    clear();
    if (file.size > 1048576) {
      setError("Choose a trace up to 1 MiB.");
      return;
    }
    setLoading(true);
    try {
      update("text", await file.text());
    } catch {
      setError("Could not read the file. Paste the trace instead.");
    } finally {
      setLoading(false);
    }
  }
  function field(key: keyof typeof fields, label: string) {
    return (
      <label>
        {label}
        <input
          value={fields[key]}
          onChange={(e) => update(key, e.target.value)}
        />
      </label>
    );
  }

  const { count, start, size, stride, seed, slots, text } = fields;
  const base = { count, start, size: Number(size) };
  const spec: WorkloadSpec =
    kind === "custom"
      ? { kind, text }
      : kind === "random"
        ? { kind, ...base, seed, slots }
        : kind === "strided"
          ? { kind, ...base, stride }
          : { kind, ...base };
  function compare() {
    setReport(undefined);
    setError("");
    setInspected(undefined);
    const result = compareWorkload(spec, pair.a, pair.b);
    if (result.ok) setReport(result.value);
    else setError(result.diagnostic.field + " — " + result.diagnostic.message);
  }
  return (
    <>
      <details ref={panel} className="panel workloads">
        <summary>Workloads and performance</summary>
        <div className="experiment">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              compare();
            }}
          >
            <div className="parameters">
              <label>
                Pattern
                <select
                  disabled={loading}
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value as WorkloadSpec["kind"]);
                    clear();
                  }}
                >
                  <option value="sequential">Sequential</option>
                  <option value="random">Seeded random</option>
                  <option value="strided">Strided</option>
                  <option value="repeated">Repeated</option>
                  <option value="custom">Custom trace</option>
                </select>
              </label>
              {kind === "custom" ? (
                <label>
                  Import text file
                  <input
                    type="file"
                    disabled={loading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void read(file);
                    }}
                  />
                </label>
              ) : (
                <>
                  {field("start", "Start address")}
                  <label>
                    Read size (bytes)
                    <select
                      value={fields.size}
                      onChange={(e) => update("size", e.target.value)}
                    >
                      {Array.from(
                        new Set([
                          ...pair.a.accessSizes,
                          ...pair.b.accessSizes,
                          Number(fields.size),
                        ]),
                      )
                        .sort((a, b) => a - b)
                        .map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                    </select>
                  </label>
                  {field("count", "Reads (0–4096)")}
                  {kind === "strided" && field("stride", "Stride (bytes)")}
                  {kind === "random" && (
                    <>
                      {field("seed", "Seed (uint32)")}
                      {field("slots", "Address slots")}
                    </>
                  )}
                </>
              )}
            </div>
            {kind === "custom" ? (
              <label>
                One operation per line · read ADDRESS SIZE or write ADDRESS SIZE
                VALUE
                <textarea
                  rows={5}
                  spellCheck={false}
                  disabled={loading}
                  placeholder={"write 0x10 1 0xAB\nread 16 1"}
                  value={fields.text}
                  onChange={(e) => update("text", e.target.value)}
                />
              </label>
            ) : null}
            <p>
              Both runs start cold. Use decimal or 0x hex addresses.{" "}
              {kind === "random" &&
                "Slots start at the base address and are spaced by read size."}
            </p>
            <button className="primary" disabled={loading}>
              {loading ? "Reading file…" : "Compare runs"}
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
          <Numa
            config={pair.a}
            spec={spec}
            loading={loading}
            result={numa}
            setResult={setNuma}
          />
          <div className="pair">
            {sides.map((side) => {
              const c = pair[side],
                name = side.toUpperCase();
              const levels = c.hierarchy ?? (c.cache ? [c.cache] : []);
              const first = levels[0];
              return (
                <section key={side}>
                  <div>
                    <h3>
                      {name} ·{" "}
                      {first
                        ? levels.length +
                          " cache " +
                          (levels.length === 1 ? "level" : "levels")
                        : "RAM only"}
                    </h3>
                    <p>
                      {bytes(c.capacity)} RAM · Read {ticks(c.readLatency)} ·
                      Write {ticks(c.writeLatency)}
                    </p>
                    {first && (
                      <p>
                        First level · {bytes(first.capacity)} · {first.lineSize}{" "}
                        B lines · {first.ways} way ·{" "}
                        {first.replacement.toUpperCase()} · {first.writePolicy}{" "}
                        · {first.allocation}
                      </p>
                    )}
                  </div>
                  <div className="run-actions">
                    <button
                      className="secondary"
                      onClick={() => {
                        setEditing(side);
                      }}
                    >
                      Edit {name}
                    </button>
                    <button
                      className="quiet"
                      onClick={() => change(side, config)}
                    >
                      Copy playground to {name}
                    </button>
                  </div>
                  {report && (
                    <>
                      <RunMetrics run={report[side]} />
                      <button
                        className="secondary"
                        onClick={() => {
                          const problem = inspect(
                            report[side].config,
                            report.operations,
                          );
                          if (problem)
                            setError(problem.field + " — " + problem.message);
                          else {
                            setInspected(side);
                            if (panel.current) panel.current.open = false;
                          }
                        }}
                      >
                        Inspect {name} in playground
                      </button>
                    </>
                  )}
                </section>
              );
            })}
          </div>
          {report && (
            <>
              <Locality report={report} />
              <p>
                Inspect replaces playground state and history.{" "}
                {inspected &&
                  "Last loaded run " + inspected.toUpperCase() + "."}
              </p>
              <button
                className="secondary"
                onClick={() => {
                  try {
                    downloadJson(
                      "memorylab-comparison.json",
                      exportComparison(report),
                    );
                  } catch {
                    setError("Could not export the comparison. Try again.");
                  }
                }}
              >
                Export JSON
              </button>
            </>
          )}
        </div>
      </details>
      <dialog
        ref={dialog}
        onCancel={() => setEditing(undefined)}
        aria-labelledby="comparison-heading"
      >
        {editing && (
          <>
            <div className="panel-head">
              <h2 id="comparison-heading">
                Architecture {editing.toUpperCase()}
              </h2>
            </div>
            <Architecture
              comparison
              config={pair[editing]}
              onApply={(next) => {
                change(editing, next);
                return undefined;
              }}
              onClose={close}
            />
          </>
        )}
      </dialog>
    </>
  );
}

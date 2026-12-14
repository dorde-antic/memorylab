import { useState } from "react";
import {
  exampleNuma,
  runNuma,
  type Config,
  type NumaReport,
  type WorkloadSpec,
} from "../core";
import { hex, ticks } from "./format";

function defaults() {
  const { processors, costs, affinity, pageSize, privateLevels, placement } =
    exampleNuma();
  return {
    mode: "standard",
    processors: JSON.stringify(processors, null, 2),
    costs: JSON.stringify(costs),
    affinity: affinity.join(", "),
    pageSize: String(pageSize),
    privateLevels: String(privateLevels),
    placement: String(placement),
  };
}
type Draft = Omit<ReturnType<typeof defaults>, "mode"> & { mode?: string };
export function experiment(draft: Draft, config: Config, spec: WorkloadSpec) {
  const number = (s: string) => (/^\d+$/.test(s) ? Number(s) : s);
  const settings: Record<string, unknown> = {
    mode: draft.mode ?? "standard",
    affinity: draft.affinity.split(",").map((s) => s.trim()),
    pageSize: number(draft.pageSize),
    privateLevels: number(draft.privateLevels),
    placement: number(draft.placement),
  };
  for (const key of ["processors", "costs"] as const) {
    try {
      settings[key] = JSON.parse(draft[key]);
    } catch {
      return "Invalid JSON in " + key + ". Check brackets, commas and quotes.";
    }
  }
  const result = runNuma(spec, config, settings);
  return result.ok
    ? result.value
    : result.diagnostic.field + " — " + result.diagnostic.message;
}

export function Routes({ report }: { report: NumaReport }) {
  const [index, select] = useState(0);
  const d = report.demands[index];
  return (
    <div className="routes">
      <div role="status">
        <strong>
          {report.demands.length} operations · {ticks(report.totalLatency)}
        </strong>
        <p>
          RAM requests · {report.local} local · {report.remote} remote ·{" "}
          {ticks(report.memoryTicks)} in memory
        </p>
        {report.topology.mode === "msi" && (
          <p>
            MSI · Invalidations {report.invalidations} · False sharing{" "}
            {report.falseSharing}
          </p>
        )}
        {report.topology.mode === "next-line" && (
          <p>
            Next-line · Prefetches {report.prefetches} ·{" "}
            {ticks(report.prefetchTicks)} included in total
          </p>
        )}
      </div>
      {d ? (
        <>
          <label>
            Operation {index + 1} of {report.demands.length}
            <input
              type="range"
              min={1}
              max={report.demands.length}
              value={index + 1}
              onChange={(e) => select(Number(e.target.value) - 1)}
            />
          </label>
          <div className="run-actions">
            <button
              className="secondary"
              disabled={!index}
              onClick={() => select(index - 1)}
            >
              Previous
            </button>
            <button
              className="secondary"
              disabled={index + 1 === report.demands.length}
              onClick={() => select(index + 1)}
            >
              Next
            </button>
          </div>
          <div aria-live="polite">
            <strong>
              {d.processor} / {d.core} · Node {d.source} · {d.operation.kind}{" "}
              {hex(d.operation.address)} · {ticks(d.latency)}
            </strong>
            <p>
              Value {hex(d.value)} · {d.operation.size} B
            </p>
            {d.lookups.length > 0 && (
              <p>
                {d.lookups
                  .map(
                    (l) =>
                      (l.extra ? l.extra + " · " : "") +
                      l.level +
                      " (" +
                      (l.shared ? "shared" : "private") +
                      ") " +
                      (l.hit ? "hit" : "miss"),
                  )
                  .join(" → ")}
              </p>
            )}
            {d.transitions.length > 0 && (
              <ol className="transitions" aria-label="MSI transitions">
                {d.transitions.map((e, i) => (
                  <li key={i}>
                    <b>
                      {e.core} · {hex(e.base)} · {e.from} → {e.to}
                    </b>{" "}
                    {e.cause}
                    {e.sharing === "false"
                      ? " · false sharing"
                      : e.sharing === "overlap"
                        ? " · overlapping bytes"
                        : ""}
                  </li>
                ))}
              </ol>
            )}
            {d.prefetch && (
              <p>
                Prefetch {hex(d.prefetch.address)} · {ticks(d.prefetch.latency)}
              </p>
            )}
            {d.transfers.length ? (
              d.transfers.map((r, i) => (
                <p key={i}>
                  {r.extra && r.extra + " · "}
                  {r.local ? "Local" : "Remote"} RAM · Node {r.source} →{" "}
                  {r.destination} · {r.kind} {hex(r.address)} · {r.size} B ·{" "}
                  {ticks(r.latency)}
                </p>
              ))
            ) : (
              <p>No RAM request</p>
            )}
          </div>
        </>
      ) : (
        <p>Empty workload · no routes</p>
      )}
    </div>
  );
}

type Props = {
  config: Config;
  spec: WorkloadSpec;
  loading: boolean;
  result: NumaReport | string | undefined;
  setResult: (r: NumaReport | string | undefined) => void;
};
export function Numa({ config, spec, loading, result, setResult }: Props) {
  const [draft, setDraft] = useState(defaults);
  const [epoch, reset] = useState(0);
  function edit(key: keyof Draft, value: string) {
    setDraft({ ...draft, [key]: value });
    setResult(undefined);
  }
  return (
    <details className="numa">
      <summary>Multi-core and NUMA · Architecture A</summary>
      <div className="experiment">
        <p>
          Run the pattern above on A alone. Affinity repeats in order. The first
          private levels belong to each core. All remaining caches are shared.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setResult(experiment(draft, config, spec));
            reset(epoch + 1);
          }}
        >
          <div className="parameters">
            <label>
              Memory behavior
              <select
                value={draft.mode}
                onChange={(e) => edit("mode", e.target.value)}
              >
                <option value="standard">Standard</option>
                <option value="msi">MSI coherence</option>
                <option value="next-line">Next-line prefetch</option>
              </select>
            </label>
            <label>
              Core affinity
              <input
                value={draft.affinity}
                onChange={(e) => edit("affinity", e.target.value)}
              />
            </label>
            <label>
              Page size (bytes)
              <input
                value={draft.pageSize}
                onChange={(e) => edit("pageSize", e.target.value)}
              />
            </label>
            <label>
              Private levels
              <input
                value={draft.privateLevels}
                onChange={(e) => edit("privateLevels", e.target.value)}
              />
            </label>
            <label>
              Placement
              <input
                list="placements"
                value={draft.placement}
                onChange={(e) => edit("placement", e.target.value)}
              />
            </label>
            <datalist id="placements">
              <option value="first-touch" />
              <option value="interleave" />
              <option value="0" />
            </datalist>
          </div>
          {draft.mode === "msi" && (
            <p>
              Set private levels to 1 with write-back and write-allocate. M
              means modified, S shared and I invalid. Try alternating writes to
              neighboring bytes.
            </p>
          )}
          {draft.mode === "next-line" && (
            <p>
              Set private levels to 0. A miss on the last line of a read
              triggers one blocking fetch of the next mapped line. Its latency
              counts toward the total.
            </p>
          )}
          <p>
            Choose first-touch, interleave or a fixed node number starting at 0.
            Core IDs are comma-separated.
          </p>
          <div className="parameters">
            <label>
              Processors and cores (JSON)
              <textarea
                spellCheck={false}
                rows={6}
                value={draft.processors}
                onChange={(e) => edit("processors", e.target.value)}
              />
            </label>
            <label>
              Added RAM ticks (JSON) · rows are sources, columns are
              destinations
              <textarea
                rows={6}
                spellCheck={false}
                value={draft.costs}
                onChange={(e) => edit("costs", e.target.value)}
              />
            </label>
          </div>
          <div className="run-actions">
            <button className="primary" disabled={loading}>
              Run NUMA
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setDraft(defaults());
                setResult(undefined);
              }}
            >
              Restore example
            </button>
          </div>
        </form>
        {typeof result === "string" ? (
          <p role="alert">{result}</p>
        ) : (
          result && <Routes key={epoch} report={result} />
        )}
      </div>
    </details>
  );
}

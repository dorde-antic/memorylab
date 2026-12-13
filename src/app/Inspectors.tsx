import { useState } from "react";
import {
  cacheRatios,
  inspectAddress,
  type CacheLevel,
  type Snapshot,
} from "../core";
import { average, hex, ticks } from "./format";
import { Icon } from "./Graphics";

export function Address({
  level,
  bits,
  address,
  source,
}: {
  level: CacheLevel | undefined;
  bits: number;
  address: bigint;
  source: string;
}) {
  const value = level ? inspectAddress(address, bits, level) : null;
  const widths = value?.widths;
  const binary = value?.binary ?? address.toString(2).padStart(bits, "0");
  const fields = value && [
    {
      label: "Tag",
      value: hex(value.tag),
      width: widths?.tag,
      help: "Which memory block",
    },
    {
      label: "Set index",
      value: String(value.set),
      width: widths?.set,
      help: "Where to look",
    },
    {
      label: "Byte offset",
      value: String(value.offset),
      width: widths?.offset,
      help: "Position in the line",
    },
  ];
  return (
    <section className="panel address">
      <div className="panel-head">
        <h2>Address inspector</h2>
        <span className="muted">
          {source} · {level?.id ?? "RAM"}
        </span>
      </div>
      <div className="address-body">
        <div className="addr-row">
          <strong className="mono">{hex(address)}</strong>
          <span className="muted">{bits}-bit address</span>
        </div>
        <div className="binary mono" tabIndex={0} aria-label="Binary address">
          {widths ? (
            <>
              <span>{binary.slice(0, widths.tag)}</span>
              <span>{binary.slice(widths.tag, widths.tag + widths.set)}</span>
              <span>{binary.slice(widths.tag + widths.set)}</span>
            </>
          ) : (
            binary
          )}
        </div>
        {fields ? (
          <>
            <div className="fields">
              {fields.map((f) => (
                <div key={f.label}>
                  <span>
                    <i />
                    {f.label}
                  </span>
                  <b className="mono">{f.value}</b>{" "}
                  {f.width !== undefined && (
                    <small>
                      {f.width} {f.width === 1 ? "bit" : "bits"}
                    </small>
                  )}
                  <small className="explain">{f.help}</small>
                </div>
              ))}
            </div>
            {!widths && (
              <p className="note">
                This geometry uses arithmetic indexing. The fields don’t form a
                contiguous bit split.
              </p>
            )}
          </>
        ) : (
          <p className="note">
            RAM is addressed directly. Add a cache to see tag, index and offset.
          </p>
        )}
      </div>
    </section>
  );
}

export function Metrics({ snapshot: s }: { snapshot: Snapshot }) {
  const [page, setPage] = useState(0);
  const levels = s.levels ?? [];
  const start = page * 5;
  const stats = [
    ["Operations", s.metrics.operations],
    ["Total ticks", s.time],
    ["Avg. ticks", average(s.metrics.averageLatency)],
  ];
  return (
    <section className="panel performance">
      <div className="panel-head">
        <h2>Performance</h2>
        <span className="muted">Session totals</span>
      </div>
      <div className="stats">
        {stats.map(([label, value]) => (
          <div key={String(label)}>
            <small>{String(label)}</small>
            <b className="mono">{String(value)}</b>
          </div>
        ))}
      </div>
      {levels.length > 0 && (
        <>
          <table>
            <caption className="sr">Local cache statistics</caption>
            <thead>
              <tr>
                <th>Level</th>
                <th>Hits</th>
                <th>Misses</th>
                <th>Hit rate</th>
              </tr>
            </thead>
            <tbody>
              {levels.slice(start, start + 5).map((level, i) => (
                <tr key={level.id}>
                  <th>
                    <i className={"dot tone" + ((i + start) % 3)} />
                    {level.id}
                  </th>
                  <td>{String(level.hits)}</td>
                  <td>{String(level.misses)}</td>
                  <td>{cacheRatios(level).hit}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {levels.length > 5 && (
            <div className="pages">
              <button
                className="square"
                aria-label="Previous metrics"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <Icon name="left" />
              </button>{" "}
              {start + 1}–{Math.min(start + 5, levels.length)} of{" "}
              {levels.length}{" "}
              <button
                className="square"
                aria-label="Next metrics"
                disabled={start + 5 >= levels.length}
                onClick={() => setPage(page + 1)}
              >
                <Icon name="right" />
              </button>
            </div>
          )}
        </>
      )}
      <details>
        <summary>Detailed metrics</summary>
        <p>
          {String(s.metrics.reads)} reads · {String(s.metrics.bytesRead)} B read
          <br />
          {String(s.metrics.writes)} writes · {String(s.metrics.bytesWritten)} B
          written
        </p>
        {s.ram && (
          <p>
            RAM · {String(s.ram.reads)} reads · {String(s.ram.writes)} writes ·{" "}
            {ticks(s.ram.serviceTicks)}
          </p>
        )}
        {levels.length > 0 && (
          <p>
            Each rate uses that level’s own lookups. A split operation can touch
            more than one line.
          </p>
        )}
        {levels.slice(start, start + 5).map((l) => (
          <p key={l.id}>
            <b>{l.id}</b> · {String(l.lookups)} lookups · {cacheRatios(l).miss}{" "}
            miss rate
            <br />
            {String(l.evictions)} evictions · {String(l.writeBacks)} write-backs
            · Lookup cost {ticks(l.lookupTicks)}
          </p>
        ))}
      </details>
    </section>
  );
}

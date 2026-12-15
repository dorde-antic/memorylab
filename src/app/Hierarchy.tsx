import { useMemo, type CSSProperties } from "react";
import type { Config, OperationEvent } from "../core";
import type { Trace } from "./controller";
import { bytes, levelOf, eventName, ticks } from "./format";
import { Package, Icon } from "./Graphics";

function visits(events: OperationEvent[]) {
  const rows = new Map<string, Map<string, number>>();
  for (let n = 0; n < events.length; n++) {
    const event = events[n];
    if (!event) break;
    const id = levelOf(event);
    if (!id) continue;
    if (!rows.has(id)) rows.set(id, new Map());
    const row = rows.get(id)!;
    const name = eventName(event);
    if (!row.has(name)) row.set(name, n);
  }
  return rows;
}

export function Hierarchy({
  config,
  trace,
  cursor,
  selected,
  select,
  configure,
}: {
  config: Config;
  trace: Trace | undefined;
  cursor: number;
  selected: number;
  select: (index: number) => void;
  configure: () => void;
}) {
  const levels = config.hierarchy ?? [];
  const page = Math.floor(selected / 3) * 3;
  const current = levelOf(trace?.events[cursor]);
  const path = useMemo(() => visits(trace?.events ?? []), [trace]);
  const labelsFor = (id: string) =>
    Array.from(path.get(id) ?? [])
      .filter(([, at]) => at <= cursor)
      .map(([name]) => name);
  const ram = labelsFor("ram");
  const end = page + 3 >= levels.length;
  const active = levels[selected];
  return (
    <section className="panel hierarchy">
      <div className="panel-head">
        <div>
          <h2>Memory hierarchy</h2>
          <small>
            {trace
              ? "Trace #" +
                trace.id +
                " · Event " +
                (cursor + 1) +
                " of " +
                trace.events.length
              : levels.length
                ? "Select a cache to inspect it"
                : "Requests go directly to RAM"}
          </small>
        </div>
        <button
          className="secondary"
          aria-haspopup="dialog"
          onClick={configure}
        >
          <Icon name="settings" />
          Configure
        </button>
      </div>
      <div className="plane">
        <div
          className="chain"
          style={
            {
              "--count": Math.min(3, levels.length - page) + 2,
            } as CSSProperties
          }
        >
          {page === 0 ? (
            <div className="node">
              <Package kind="request" />
              <strong>Request</strong>
              <small>{config.addressBits}-bit</small>
            </div>
          ) : (
            <button className="node" onClick={() => select(page - 1)}>
              <Icon name="left" />
              <strong>Previous</strong>
              <small>{levels[page - 1]?.id}</small>
            </button>
          )}
          {levels.slice(page, page + 3).map((level, i) => {
            const index = page + i;
            const labels = labelsFor(level.id);
            return (
              <button
                key={level.id}
                className={
                  "node tone" +
                  (index % 3) +
                  (labels.length ? " seen" : "") +
                  (current === level.id ? " here" : "")
                }
                aria-pressed={selected === index}
                onClick={() => select(index)}
              >
                <Package kind="cache" index={index} />
                <strong>{level.id}</strong>
                <small>{bytes(level.capacity)}</small>
                {labels.length > 0 && (
                  <span className="visit">{[...labels].join(" · ")}</span>
                )}
              </button>
            );
          })}
          {end ? (
            <div
              className={
                "node" +
                (ram.length ? " seen" : "") +
                (current === "ram" ? " here" : "")
              }
            >
              <Package kind="ram" />
              <strong>RAM</strong>
              <small>{bytes(config.capacity)}</small>
              {ram.length > 0 && (
                <span className="visit">{ram.join(" · ")}</span>
              )}
            </div>
          ) : (
            <button className="node" onClick={() => select(page + 3)}>
              <Icon name="right" />
              <strong>More</strong>
              <small>{levels[page + 3]?.id}</small>
            </button>
          )}
        </div>
      </div>
      <div className="config-line">
        {active ? (
          <>
            <strong>
              <i className={"dot tone" + (selected % 3)} />
              {active.id}
            </strong>
            <span>{active.ways}-way</span>
            <span>{active.lineSize} B lines</span>
            <span>{active.replacement.toUpperCase()}</span>
            <span>{ticks(active.lookupLatency)}</span>
            <span>{active.writePolicy}</span>
          </>
        ) : (
          <strong>RAM only</strong>
        )}
        <span className="ram-cost">
          RAM R/W · {String(config.readLatency)}/{String(config.writeLatency)}{" "}
          ticks
        </span>
      </div>
    </section>
  );
}

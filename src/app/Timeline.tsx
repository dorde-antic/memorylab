import type { OperationEvent } from "../core";
import type { Playground } from "./controller";
import { eventName, levelOf, hex, ticks } from "./format";
import { Icon } from "./Graphics";
function explanation(e: OperationEvent) {
  switch (e.kind) {
    case "started":
      return "The engine accepted this operation.";
    case "lookup":
      return e.hit
        ? "Hit. This level has a valid line with the matching tag."
        : "Miss. This set has no valid line with the matching tag.";
    case "write-back":
      return "Send the dirty victim to the next level before reusing its way.";
    case "fill":
      return "Request the complete line from the next level.";
    case "eviction":
      return e.dirty
        ? "Make room by evicting a dirty line. Its changes must be saved."
        : "Make room by removing a clean line.";
    case "forward":
      return "Pass the store to the next level.";
    case "install":
      return "Install a complete incoming line without a separate read.";
    case "ram-access":
      return e.access === "read"
        ? "Read from backing memory."
        : "Update backing memory.";
    case "advanced":
      return "Total cost for this operation. This summary adds no extra ticks.";
    case "read":
      return "Read value " + hex(e.value);
    case "write":
      return "Written value " + hex(e.value);
    case "completed":
      return "Operation complete. Result " + hex(e.value);
  }
}
export function Timeline({
  lab,
  jump,
  clear,
}: {
  lab: Playground;
  jump: (trace: number, index: number) => void;
  clear: () => void;
}) {
  const trace = lab.selected,
    e = lab.event;
  const pos = lab.cursor,
    index = trace ? lab.history.indexOf(trace) : 0;
  const start = Math.max(0, Math.min(pos - 3, (trace?.events.length ?? 0) - 7));
  return (
    <section className="panel timeline">
      <div className="panel-head">
        <h2>Event timeline</h2>
        {trace ? (
          <button
            className="quiet"
            title="Clear recorded events only"
            onClick={clear}
          >
            <Icon name="clear" size={15} /> Clear
          </button>
        ) : (
          <span className="muted">No events</span>
        )}
      </div>
      {trace && e ? (
        <div className="trace">
          <select
            aria-label="Recorded operation"
            value={index}
            onChange={(ev) => jump(Number(ev.target.value), 0)}
          >
            {lab.history.map((t, i) => (
              <option key={String(t.id)} value={i}>
                #{String(t.id)} · {t.operation.kind} {hex(t.operation.address)}{" "}
                · {ticks(t.latency)}
              </option>
            ))}
          </select>
          <div className="pages">
            <button className="quiet" onClick={() => jump(index, 0)}>
              <Icon name="reset" size={15} /> Replay
            </button>
            <span>
              {pos + 1} / {trace.events.length}
            </span>
            <button
              className="square"
              aria-label="Previous event"
              disabled={!pos}
              onClick={() => jump(index, pos - 1)}
            >
              <Icon name="left" />
            </button>
            <button
              className="square"
              aria-label="Next event"
              disabled={pos === trace.events.length - 1}
              onClick={() => jump(index, pos + 1)}
            >
              <Icon name="right" />
            </button>
          </div>
          <input
            className="scrubber"
            type="range"
            min={1}
            max={trace.events.length}
            value={pos + 1}
            aria-label="Recorded event"
            onChange={(ev) => jump(index, ev.target.valueAsNumber - 1)}
          />
          <div className="log">
            {trace.events.slice(start, start + 7).map((event, i) => (
              <button
                key={String(event.sequence)}
                aria-current={start + i === pos ? "step" : undefined}
                onClick={() => jump(index, start + i)}
              >
                <span className="mono">{String(event.tick)} t</span>
                <strong>
                  {levelOf(event) ?? "Op"}
                  {"target" in event && event.target
                    ? " → " + event.target
                    : ""}
                </strong>
                <span>{eventName(event)}</span>
              </button>
            ))}
          </div>
          <div className="description" aria-live="polite">
            <b>
              {eventName(e)} · tick {String(e.tick)}
            </b>
            <p>{explanation(e)}</p>
            {"address" in e && (
              <div className="mono">
                {hex(e.address)} · {e.size} B
              </div>
            )}
            {"set" in e && (
              <div>
                Set {String(e.set)} · Tag {hex(e.tag)} · Offset {e.offset}
                {e.way !== null ? " · Way " + e.way : ""}
              </div>
            )}
            {"traffic" in e && e.traffic && <div>Traffic · {e.traffic}</div>}
            {"latency" in e && (
              <div>
                {e.kind === "advanced" ? "Total" : "Cost"} · {ticks(e.latency)}
              </div>
            )}
          </div>
          <small>
            Replay steps through recorded events only. Session totals and
            current state stay live.
          </small>
        </div>
      ) : (
        <div className="empty">
          <Icon name="events" size={26} />
          <b>No trace selected</b>
          <p>
            Execute a read or write to inspect each step of its path through
            memory.
          </p>
        </div>
      )}
    </section>
  );
}

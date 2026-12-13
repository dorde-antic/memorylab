import { useState } from "react";
import {
  inspectAddress,
  type CacheLevel,
  type LevelSnapshot,
  type OperationEvent,
  type ResidentLine,
} from "../core/index";
import { hex } from "./format";
import "./cache.css";

interface Props {
  level: CacheLevel;
  state: LevelSnapshot;
  address: bigint;
  addressBits?: number;
  recent: OperationEvent[];
}

function Jump({
  name,
  value,
  count,
  step = 1n,
  select,
}: {
  name: string;
  value: bigint;
  count: bigint;
  step?: bigint;
  select: (n: bigint) => void;
}) {
  const [error, setError] = useState<bigint>();
  const max = count - 1n;
  return (
    <form
      className="cache-jump"
      onSubmit={(event) => {
        event.preventDefault();
        const text = new FormData(event.currentTarget).get("jump");
        if (
          typeof text !== "string" ||
          text.length > max.toString().length ||
          !/^\d+$/.test(text) ||
          BigInt(text) > max
        ) {
          setError(value);
          return;
        }
        select(BigInt(text));
        setError(undefined);
      }}
    >
      <span>{name}</span>
      <button
        type="button"
        className="secondary"
        aria-label={"Previous " + name.toLowerCase()}
        disabled={value === 0n}
        onClick={() => select(value < step ? 0n : value - step)}
      >
        ‹
      </button>
      <input
        aria-label={"Jump to " + name.toLowerCase()}
        key={String(value)}
        aria-invalid={error === value}
        inputMode="numeric"
        name="jump"
        defaultValue={String(value)}
        onChange={() => setError(undefined)}
      />
      <button
        type="button"
        className="secondary"
        aria-label={"Next " + name.toLowerCase()}
        disabled={value + step >= count}
        onClick={() => select(value + step)}
      >
        ›
      </button>
      <button
        className="secondary"
        type="submit"
        aria-label={"Go to " + name.toLowerCase()}
      >
        Go
      </button>
      {error === value && (
        <span role="alert">Enter a decimal index from 0 to {String(max)}.</span>
      )}
    </form>
  );
}

function activity(
  line: ResidentLine,
  events: OperationEvent[],
  isWrite: boolean,
) {
  const changes = new Set<string>();
  for (const e of events) {
    if (!("set" in e) || e.set !== line.set || e.tag !== line.tag) continue;
    if (e.kind === "fill" || e.kind === "install") changes.add("Filled");
    if (e.kind === "lookup") {
      if (e.hit) changes.add("Hit");
      if (
        e.traffic === "write-back" ||
        e.traffic === "forward" ||
        (e.traffic === "demand" && isWrite)
      )
        changes.add("Modified");
    }
  }
  return [...changes].join(" · ");
}

const page = 4;
const chunk = 16;
export function Cache(props: Props) {
  const { level, address, addressBits } = props;
  const mapping = inspectAddress(
    address,
    addressBits ?? address.toString(2).length,
    level,
  );
  return (
    <section className="panel cache">
      <div className="panel-head">
        <h2>
          Cache state <small>· Latest snapshot</small>
        </h2>
        <strong className="mono">{level.id}</strong>
      </div>
      <Browser
        key={[
          address,
          mapping.set,
          mapping.sets,
          level.lineSize,
          level.ways,
        ].join(":")}
        {...props}
        mapping={mapping}
      />
    </section>
  );
}

function Browser({
  mapping,
  level,
  state,
  recent,
}: Props & { mapping: ReturnType<typeof inspectAddress> }) {
  const [set, chooseSet] = useState(mapping.set);
  const [manualWay, chooseWay] = useState<number>();
  const [manualByte, chooseByte] = useState<number>();
  const lines = state.lines.filter((line) => line.set === set);
  const target =
    set === mapping.set ? lines.find((l) => l.tag === mapping.tag) : undefined;
  const way = manualWay ?? target?.way ?? 0;
  const selected = lines.find((line) => line.way === way);
  const order =
    state.replacementOrder.find((entry) => entry.set === set)?.ways ?? [];
  const start = Math.floor(way / page) * page;
  const byte =
    manualByte ?? (selected && selected === target ? mapping.offset : 0);
  const from = Math.floor(byte / chunk) * chunk;
  const events = recent.filter((e) => "level" in e && e.level === level.id);
  const isWrite = recent.some((e) => e.kind === "write");
  function browse(n: bigint) {
    chooseSet(n);
    chooseWay(undefined);
    chooseByte(undefined);
  }
  function pick(n: number) {
    chooseWay(n);
    chooseByte(undefined);
  }
  return (
    <div className="cache-body">
      <div className="cache-meta muted">
        <span>
          {String(mapping.sets)} sets · {level.ways}{" "}
          {level.ways === 1 ? "way" : "ways"} · {level.lineSize} B per line
        </span>
        <button
          type="button"
          className="secondary"
          onClick={() => browse(mapping.set)}
        >
          Address set {String(mapping.set)}
        </button>
      </div>
      <div className="cache-nav">
        <Jump name="Set" value={set} count={mapping.sets} select={browse} />
        {level.ways > 1 && (
          <Jump
            name="Way"
            value={BigInt(way)}
            count={BigInt(level.ways)}
            select={(n) => pick(Number(n))}
          />
        )}
      </div>
      <table aria-label={"Current lines in set " + set}>
        <thead>
          <tr>
            <th>Way</th>
            <th>Tag</th>
            <th>Valid</th>
            <th>Dirty</th>
            <th>Latest</th>
          </tr>
        </thead>
        <tbody>
          {Array.from(
            { length: Math.min(page, level.ways - start) },
            (_, index) => {
              const n = start + index;
              const line = lines.find((l) => l.way === n);
              const label = line ? activity(line, events, isWrite) : "";
              return (
                <tr key={n} className={n === way ? "current" : ""}>
                  <th scope="row">
                    <button
                      type="button"
                      className="secondary mono"
                      aria-pressed={n === way}
                      aria-label={"Inspect way " + n}
                      onClick={() => pick(n)}
                    >
                      {n}
                    </button>
                  </th>
                  <td className="mono">{line ? hex(line.tag) : "—"}</td>
                  <td>{line?.valid ? "Yes" : "No"}</td>
                  <td>
                    {line ? line.dirty ? <strong>Yes</strong> : "No" : "—"}
                  </td>
                  <td>{label || "—"}</td>
                </tr>
              );
            },
          )}
        </tbody>
      </table>
      <div aria-live="polite" className="cache-order muted">
        <span>
          {level.replacement.toUpperCase()} ·{" "}
          {order.length ? "Way " + order[0] + " oldest" : "No resident lines"}
        </span>
        <span>
          {selected
            ? "Way " +
              way +
              " · rank " +
              (order.indexOf(way) + 1) +
              " of " +
              order.length
            : "Way " + way + " is empty"}
        </span>
      </div>
      {selected && (
        <div className="cache-data">
          <div className="cache-meta">
            <strong>
              Bytes {from}–{Math.min(from + chunk, level.lineSize) - 1}
            </strong>
            {level.lineSize > chunk && (
              <Jump
                name="Offset"
                value={BigInt(byte)}
                count={BigInt(level.lineSize)}
                select={(n) => chooseByte(Number(n))}
              />
            )}
          </div>
          <div className="cache-grid mono">
            {selected.bytes.slice(from, from + chunk).map((b, i) => {
              const offset = from + i;
              const focused = byte === offset;
              return (
                <span
                  key={offset}
                  className={focused ? "focused" : ""}
                  title={"Offset " + offset}
                  aria-label={"Offset " + offset + ", byte " + hex(BigInt(b))}
                >
                  {b.toString(16).padStart(2, "0").toUpperCase()}
                </span>
              );
            })}
          </div>
        </div>
      )}
      <details>
        <summary>How to read a set</summary>A set holds up to {level.ways}{" "}
        lines, one per way. Each line stores {level.lineSize} consecutive bytes.
        A valid line has data. A dirty line still needs to be written back. Rank
        1 is replaced first once the set is full. Latest shows activity from the
        last executed operation.
      </details>
    </div>
  );
}

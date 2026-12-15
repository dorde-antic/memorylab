import { useEffect, useRef, useState, useReducer, useMemo } from "react";
import { parseAddress, type Config, type Diagnostic } from "../core";
import { milestones } from "./roadmap";
import { Architecture } from "./Architecture.tsx";
import { presets } from "./architecture.ts";
import { Playground, type OperationInput } from "./controller";
import { Workloads } from "./Workloads";
import { Learn } from "./Learn";
import { Timeline } from "./Timeline";
import { Cache } from "./Cache";
import { Address, Metrics } from "./Inspectors";
import { Guide } from "./Guide";
import { Hierarchy } from "./Hierarchy";
import { Icon, Logo } from "./Graphics";
import { hex, levelOf, ticks } from "./format";

function initial(config: Config): OperationInput {
  return {
    kind: "read",
    address: config.capacity > 4168n ? "0x00001040" : "0x0",
    size: config.accessSizes[0]!,
    value: "0xAB",
  };
}
export function App() {
  const [lab] = useState(() => new Playground(presets[0]!.config));
  return <Workspace lab={lab} />;
}
export function Workspace({ lab }: { lab: Playground }) {
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [epoch, resetView] = useReducer((n) => n + 1, 0);
  const snapshot = lab.snapshot,
    config = snapshot.config;
  const [input, setInput] = useState(() => initial(config));
  const [error, setError] = useState<Diagnostic>();
  const [selected, select] = useState(0);
  const [replay, setReplay] = useState(false);
  const [modal, setModal] = useState<"guide" | "config">();
  const content = useRef<HTMLElement>(null);
  const writeField = useRef<HTMLInputElement>(null);
  const addressField = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const levelIndex = useMemo(
    () => new Map(config.hierarchy?.map((l, i) => [l.id, i])),
    [config.hierarchy],
  );
  const level = config.hierarchy?.[selected];
  const state = snapshot.levels?.[selected];
  const event = lab.event,
    trace = lab.selected;
  const parsed = parseAddress(input.address, config.addressBits);
  const preview = parsed.ok ? parsed.value : undefined;
  const address =
    replay && trace
      ? event && "address" in event
        ? event.address
        : trace.operation.address
      : preview;
  useEffect(() => {
    if (modal && !dialog.current?.open) dialog.current?.showModal();
  }, [modal]);
  function open(kind: "guide" | "config") {
    setModal(kind);
  }
  function close() {
    dialog.current?.close();
    setModal(undefined);
  }
  function reset(next?: Config) {
    if (next) {
      const failure = lab.apply(next);
      if (failure) return failure;
      setInput(initial(next));
    } else lab.reset();
    setError(undefined);
    select(0);
    setReplay(false);
    resetView();
  }
  function edit(patch: Partial<OperationInput>) {
    setInput({ ...input, ...patch });
    setError(undefined);
    setReplay(false);
  }
  function jump(index: number, position: number) {
    lab.select(index, position);
    const id = levelOf(lab.event);
    const target =
      id === "ram" ? levelIndex.size - 1 : id ? (levelIndex.get(id) ?? -1) : -1;
    if (target >= 0) select(target);
    else if (lab.cursor === 0) select(0);
    setReplay(true);
    refresh();
  }
  return (
    <div id="overview">
      <button className="skip" onClick={() => content.current?.focus()}>
        Skip to main content
      </button>
      <header>
        <div className="wrap bar">
          <a className="brand" href="#overview">
            <Logo />
            MemoryLab
          </a>
          <nav aria-label="Main">
            <a href="#overview">Playground</a>
            <a href="#roadmap">Roadmap</a>
          </nav>
          <div className="actions">
            <button
              className="quiet"
              aria-haspopup="dialog"
              onClick={() => open("guide")}
            >
              <Icon name="guide" />
              Quick guide
            </button>
            <button className="secondary" onClick={() => reset()}>
              <Icon name="reset" />
              Reset
            </button>
          </div>
        </div>
      </header>
      <main className="wrap" tabIndex={-1} ref={content}>
        <div className="lab">
          <h1 className="sr">Memory architecture playground</h1>
          <section className="panel command" aria-label="Memory operation">
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                const failure = lab.execute(input);
                setError(failure);
                if (failure) {
                  if (failure.field === "value") writeField.current?.focus();
                  else addressField.current?.focus();
                } else {
                  const visited = lab.selected?.events.some(
                    (e) => levelOf(e) === level?.id,
                  );
                  if (!visited && selected >= 3) select(0);
                  setReplay(false);
                  refresh();
                }
              }}
            >
              <div className="op-choice">
                <span>Operation</span>
                <div className="switch" role="group" aria-label="Operation">
                  {(["read", "write"] as const).map((kind) => (
                    <button
                      type="button"
                      key={kind}
                      aria-pressed={input.kind === kind}
                      onClick={() => edit({ kind })}
                    >
                      {kind === "read" ? "Read" : "Write"}
                    </button>
                  ))}
                </div>
              </div>
              <label className="address-input">
                Address{" "}
                <input
                  className="mono"
                  ref={addressField}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={error?.field === "address"}
                  aria-describedby={
                    error?.field === "address" ? "operation-error" : undefined
                  }
                  placeholder="Decimal or 0x hex"
                  value={input.address}
                  onChange={(e) => edit({ address: e.target.value })}
                />
              </label>
              <label>
                Access size
                <select
                  value={input.size}
                  onChange={(e) => edit({ size: Number(e.target.value) })}
                >
                  {config.accessSizes.map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "byte" : "bytes"}
                    </option>
                  ))}
                </select>
              </label>
              {input.kind === "write" && (
                <label>
                  Write value
                  <input
                    className="mono"
                    ref={writeField}
                    aria-invalid={error?.field === "value"}
                    aria-describedby={
                      error?.field === "value" ? "operation-error" : undefined
                    }
                    value={input.value}
                    onChange={(e) => edit({ value: e.target.value })}
                  />
                </label>
              )}
              <button type="submit" className="primary execute">
                <Icon name="play" size={15} />
                Execute
              </button>
            </form>
            <div className="result" role="status">
              <span>
                {trace
                  ? "Recorded #" +
                    trace.id +
                    " · " +
                    trace.operation.kind +
                    " " +
                    hex(trace.operation.address)
                  : "Last result"}
              </span>
              <b className="mono">{trace ? hex(trace.value) : "—"}</b>
              <span>
                <Icon name="clock" size={14} />
                {trace ? ticks(trace.latency) : "Ready"}
              </span>
            </div>
            {error && (
              <div id="operation-error" role="alert">
                {error.field} — {error.message}
              </div>
            )}
          </section>
          <Learn config={config} />
          <Workloads
            config={config}
            inspect={(next, operations) => {
              const failure = lab.load(next, operations);
              if (failure) return failure;
              setInput(initial(next));
              setError(undefined);
              select(0);
              setReplay(Boolean(lab.selected));
              resetView();
              addressField.current?.focus();
            }}
          />
          <div className="workspace" key={epoch}>
            <div className="stack-left">
              <Hierarchy
                config={config}
                trace={trace}
                cursor={lab.cursor}
                selected={selected}
                select={select}
                configure={() => open("config")}
              />
              {address !== undefined ? (
                <Address
                  level={level}
                  bits={config.addressBits}
                  address={address}
                  source={replay ? "Recorded" : "Input"}
                />
              ) : (
                <div className="panel panel-head address">
                  Enter a valid decimal or 0x hexadecimal address to inspect it.
                </div>
              )}
              {level && state && address !== undefined && (
                <Cache
                  key={level.id}
                  addressBits={config.addressBits}
                  level={level}
                  state={state}
                  address={address}
                  recent={lab.history[0]?.events ?? []}
                />
              )}
            </div>
            <aside>
              <Metrics snapshot={snapshot} />
              <Timeline
                lab={lab}
                jump={jump}
                clear={() => {
                  lab.clear();
                  setReplay(false);
                  refresh();
                }}
              />
            </aside>
          </div>
        </div>
        <section id="roadmap" tabIndex={-1}>
          <h2>Development roadmap</h2>
          <p>
            The memory engine runs in Node.js and in this browser playground.
          </p>
          {milestones.map(({ id, title, status, objective }) => (
            <details key={id}>
              <summary>
                <span className="mono">{id}</span>
                <strong>{title}</strong>
                <span className={status === "Planned" ? "planned" : "active"}>
                  {status}
                </span>
              </summary>
              <p>{objective}</p>
            </details>
          ))}
          <a href="#overview">Back to playground ↑</a>
        </section>
      </main>
      <dialog
        ref={dialog}
        onCancel={() => setModal(undefined)}
        aria-labelledby="modal-heading"
      >
        <div className="panel-head">
          <h2 id="modal-heading">
            {modal === "guide" ? "Quick guide" : "Architecture configuration"}
          </h2>
          <button className="square" onClick={close} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {modal === "config" ? (
          <Architecture config={config} onApply={reset} onClose={close} />
        ) : modal === "guide" ? (
          <Guide />
        ) : null}
      </dialog>
    </div>
  );
}

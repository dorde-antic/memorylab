import { useEffect, useRef, useState } from "react";
import { Architecture } from "./Architecture.tsx";
import { lessons, startingInputs, type Experiment } from "./lessons";
import {
  grade,
  lessonFor,
  readFragment,
  shareFragment,
  type Prediction,
} from "./learning";
import { bytes, ticks } from "./format";
import type { Config, NumaTopology } from "../core";
import "./learn.css";

function description(c: Config) {
  const first = c.hierarchy?.[0] ?? c.cache;
  if (!first) return "Direct RAM";
  return `${c.hierarchy?.length ?? 1} level${c.hierarchy?.length === 1 || !c.hierarchy ? "" : "s"} · First cache: ${bytes(first.capacity)}, ${first.lineSize} B lines, ${first.ways} way${first.ways === 1 ? "" : "s"}, ${first.replacement.toUpperCase()}`;
}
function routing(t: NumaTopology) {
  return [
    t.mode ?? "standard",
    t.affinity.join(" → "),
    t.privateLevels + " private",
    t.placement,
  ].join(" · ");
}
type Side = "a" | "b";
type Score = ReturnType<typeof grade>;
export function Feedback({ score, retry }: { score: Score; retry: string }) {
  const [index, select] = useState(0);
  return (
    <div role="status" className="feedback">
      <strong>
        {score.correct ? "Correct" : "Try again"} · {score.summary}
      </strong>
      <label>
        3 · Inspect operation {index + 1} of {score.count}
        {score.count > score.a.steps.length
          ? " (first " + score.a.steps.length + " available)"
          : ""}
        <input
          type="range"
          min={1}
          max={score.a.steps.length}
          value={index + 1}
          onChange={(e) => select(Number(e.target.value) - 1)}
        />
      </label>
      <div className="lesson-pair">
        {(["a", "b"] as const).map((s) => (
          <div key={s}>
            <b>
              {s.toUpperCase()} · {ticks(score[s].ticks)}
            </b>
            <p>{score[s].explanation}</p>
            <p className="step-evidence">{score[s].steps[index]}</p>
          </div>
        ))}
      </div>
      <p>
        <b>Try a change.</b> {retry}
      </p>
    </div>
  );
}

export function Learn({ config }: { config: Config }) {
  const panel = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [input, setInput] = useState(() => startingInputs(lessons[0]!));
  const [editing, setEditing] = useState<Side>();
  const [prediction, setPrediction] = useState<Prediction>();
  const [score, setScore] = useState<Score>();
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const lesson = lessonFor(input.lesson);
  const position = lessons.indexOf(lesson);
  function reset(next: Experiment) {
    setInput(next);
    setPrediction(undefined);
    setScore(undefined);
    setMessage("");
    setLink("");
    setCopied(false);
  }
  useEffect(() => {
    function restore() {
      const hash = window.location.hash;
      if (!hash.startsWith("#learn=")) return;
      if (panel.current) panel.current.open = true;
      try {
        const restored = readFragment(hash);
        if (restored) reset(restored);
      } catch (e) {
        setMessage((e as Error).message + " Current lesson unchanged.");
      }
      panel.current?.scrollIntoView({ block: "start" });
    }
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);
  useEffect(() => {
    if (editing) dialog.current?.showModal();
  }, [editing]);
  function close() {
    dialog.current?.close();
    setEditing(undefined);
  }
  async function share() {
    try {
      const url = new URL(window.location.href);
      url.hash = shareFragment(input);
      setLink(url.href);
      try {
        await navigator.clipboard.writeText(url.href);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <>
      <details className="panel workloads learn" ref={panel}>
        <summary>Guided experiments · {lessons.length} lessons</summary>
        <div className="experiment">
          <label>
            Lesson {position + 1} of {lessons.length}
            <select
              value={input.lesson}
              onChange={(e) => reset(startingInputs(lessonFor(e.target.value)))}
            >
              {lessons.map((l) => (
                <option key={l.lesson} value={l.lesson}>
                  {l.title}
                </option>
              ))}
            </select>
          </label>
          <h3>{lesson.goal}</h3>
          <div className="lesson-pair">
            {(["a", "b"] as const).map((s) => {
              const name = s.toUpperCase();
              return (
                <div key={s}>
                  <strong>
                    {name} · {description(input[s])}
                  </strong>
                  <p>
                    RAM read {ticks(input[s].readLatency)} · write{" "}
                    {ticks(input[s].writeLatency)}
                  </p>
                  {lesson.routes && <p>{routing(lesson.routes[s])}</p>}
                  <div className="run-actions">
                    <button className="secondary" onClick={() => setEditing(s)}>
                      Configure {name}
                    </button>
                    <button
                      className="quiet"
                      onClick={() => reset({ ...input, [s]: config })}
                    >
                      Use playground for {name}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <label>
            1 · Explore the trace · read ADDRESS SIZE or write ADDRESS SIZE
            VALUE
            <textarea
              rows={4}
              value={input.text}
              spellCheck={false}
              onChange={(e) => reset({ ...input, text: e.target.value })}
            />
          </label>
          <details>
            <summary>Show a hint</summary>
            <p>{lesson.hint}</p>
          </details>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!prediction) return;
              setMessage("");
              try {
                setScore(grade(input, prediction));
              } catch (e) {
                setScore(undefined);
                setMessage((e as Error).message);
              }
            }}
          >
            <fieldset>
              <legend>2 · Which run will have fewer {lesson.metric}?</legend>
              {(["A", "B", "Tie"] as const).map((choice) => (
                <button
                  type="button"
                  className="secondary"
                  key={choice}
                  aria-pressed={prediction === choice}
                  onClick={() => {
                    setPrediction(choice);
                    setScore(undefined);
                    setLink("");
                    setCopied(false);
                    setMessage("");
                  }}
                >
                  {choice}
                </button>
              ))}
            </fieldset>
            <div className="run-actions">
              <button className="primary" disabled={!prediction}>
                Check prediction
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => reset(startingInputs(lesson))}
              >
                Reset lesson
              </button>
            </div>
          </form>
          {message && <p role="alert">{message}</p>}
          {score && (
            <>
              <Feedback score={score} retry={lesson.retry} />
              <div className="run-actions">
                <button
                  className="primary"
                  onClick={() =>
                    reset(
                      startingInputs(lessons[(position + 1) % lessons.length]!),
                    )
                  }
                >
                  {position + 1 === lessons.length
                    ? "Back to first lesson"
                    : "Next lesson"}
                </button>
                <button className="secondary" onClick={() => void share()}>
                  Copy experiment link
                </button>
              </div>
              <p>
                Links include both configurations and your full trace. Share
                only public examples.
              </p>
              {link && (
                <label>
                  {copied ? "Link copied" : "Select and copy the link"}
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
            </>
          )}
        </div>
      </details>
      <dialog
        ref={dialog}
        onCancel={() => setEditing(undefined)}
        aria-labelledby="lesson-editor"
      >
        {editing && (
          <>
            <div className="panel-head">
              <h2 id="lesson-editor">
                Lesson architecture {editing.toUpperCase()}
              </h2>
            </div>
            <Architecture
              comparison
              config={input[editing]}
              onApply={(next) => {
                reset({ ...input, [editing]: next });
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

import { useEffect, useRef, useState } from "react";
import type { Config, Diagnostic } from "../core/index";
import {
  addLevel,
  checkDraft,
  presets,
  toDraft,
  type Draft,
} from "./architecture.ts";
import { downloadJson } from "./download";
import { exportArchitecture, readArchitecture } from "./config-file";
import "./architecture.css";

interface Props {
  comparison?: boolean;
  config: Config;
  onApply: (config: Config) => Diagnostic | undefined;
  onClose: () => void;
}

export function Architecture({ config, onApply, onClose, comparison }: Props) {
  const [draft, setDraft] = useState(() => toDraft(config));
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<Diagnostic>();
  const [loading, setLoading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [notice, setNotice] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const level = draft.levels[index];
  const count = draft.levels.length;
  const prefix = `hierarchy[${index}].`;
  const field = error?.field.replace(/^accessSizes\[\d+\]$/, "accessSizes");

  useEffect(() => {
    if (!error) return;
    const root = form.current;
    const item = root?.elements.namedItem(field ?? "");
    if (item instanceof HTMLElement) item.focus();
    else root?.querySelector<HTMLElement>("#arch-error")?.focus();
  }, [error, field]);

  useEffect(() => {
    if (fileError || notice)
      form.current?.querySelector<HTMLElement>("[data-file-message]")?.focus();
  }, [fileError, notice]);
  function update(patch: Partial<Draft>) {
    setNotice("");
    setFileError("");
    setDraft({ ...draft, ...patch });
    setError(undefined);
  }
  function changeLevel(patch: Partial<Draft["levels"][number]>) {
    update({
      levels: draft.levels.map((entry, i) =>
        i === index ? { ...entry, ...patch } : entry,
      ),
    });
  }
  async function load(file: File) {
    setFileError("");
    setNotice("");
    setLoading(true);
    try {
      const config = await readArchitecture(file);
      update(toDraft(config));
      setIndex(0);
      setNotice(
        "Architecture loaded into the editor. Review it before " +
          (comparison ? "saving." : "applying."),
      );
    } catch (e) {
      setFileError((e as Error).message + " Draft unchanged.");
    } finally {
      setLoading(false);
    }
  }
  function saveFile() {
    setFileError("");
    setNotice("");
    const checked = checkDraft(draft);
    if (!checked.ok) {
      showError(checked.diagnostic);
      return;
    }
    try {
      downloadJson(
        "memorylab-architecture.json",
        exportArchitecture(checked.value),
      );
    } catch (e) {
      setFileError((e as Error).message);
    }
  }
  function apply() {
    if (loading) return;
    const checked = checkDraft(draft);
    const diagnostic = checked.ok ? onApply(checked.value) : checked.diagnostic;
    if (!diagnostic) {
      onClose();
      return;
    }
    showError(diagnostic);
  }
  function showError(diagnostic: Diagnostic) {
    const match = /^hierarchy\[(\d+)\]/.exec(diagnostic.field);
    if (match && Number(match[1]) < count) setIndex(Number(match[1]));
    setError(diagnostic);
  }
  function attrs(name: string) {
    return {
      name,
      "aria-invalid": field === name || undefined,
      "aria-describedby": field === name ? "arch-error" : undefined,
    };
  }
  function text(
    label: string,
    name: string,
    value: string,
    onChange: (s: string) => void,
  ) {
    return (
      <label>
        {label}
        <input
          {...attrs(name)}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  }
  function choice<T extends string>(
    label: string,
    name: string,
    value: T,
    options: [T, string][],
    onChange: (s: T) => void,
  ) {
    return (
      <label>
        {label}
        <select
          {...attrs(name)}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
        >
          {options.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <form
      className="arch"
      aria-busy={loading}
      inert={loading}
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <label>
        Load a preset
        <select
          value=""
          onChange={(e) => {
            const selected = presets.find((p) => p.name === e.target.value);
            if (selected) {
              update(toDraft(selected.config));
              setIndex(0);
            }
          }}
        >
          <option value="" disabled>
            Choose to replace these settings…
          </option>
          {presets.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
      </label>
      <div className="arch-files">
        <label>
          Import architecture · JSON up to 1 MiB
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void load(file);
            }}
          />
        </label>
        <button type="button" className="secondary" onClick={saveFile}>
          Export architecture
        </button>
      </div>
      {fileError && (
        <p role="alert" data-file-message tabIndex={-1}>
          {fileError}
        </p>
      )}
      {notice && (
        <p role="status" data-file-message tabIndex={-1}>
          {notice}
        </p>
      )}
      <fieldset>
        <legend>Main memory</legend>
        <div className="arch-grid">
          {text(
            "Address bits",
            "addressBits",
            draft.addressBits,
            (addressBits) => update({ addressBits }),
          )}
          {text("RAM bytes", "capacity", draft.capacity, (capacity) =>
            update({ capacity }),
          )}
          {text(
            "Initial byte",
            "initialByte",
            draft.initialByte,
            (initialByte) => update({ initialByte }),
          )}
          {text("Read ticks", "readLatency", draft.readLatency, (readLatency) =>
            update({ readLatency }),
          )}
          {text(
            "Write ticks",
            "writeLatency",
            draft.writeLatency,
            (writeLatency) => update({ writeLatency }),
          )}
          {choice(
            "Byte order",
            "byteOrder",
            draft.byteOrder,
            [
              ["little", "Little-endian"],
              ["big", "Big-endian"],
            ],
            (byteOrder) => update({ byteOrder }),
          )}
          {choice(
            "Alignment",
            "alignment",
            draft.alignment,
            [
              ["natural", "Natural"],
              ["unaligned", "Allow unaligned"],
            ],
            (alignment) => update({ alignment }),
          )}
          <fieldset className="arch-widths">
            <legend>Access sizes in bytes</legend>
            {[1, 2, 4, 8].map((size) => (
              <label key={size}>
                <input
                  type="checkbox"
                  {...attrs("accessSizes")}
                  checked={draft.accessSizes.includes(size)}
                  onChange={(e) =>
                    update({
                      accessSizes: e.target.checked
                        ? [...draft.accessSizes, size].sort((a, b) => a - b)
                        : draft.accessSizes.filter((n) => n !== size),
                    })
                  }
                />
                {size}
              </label>
            ))}
          </fieldset>
        </div>
      </fieldset>
      <fieldset>
        <legend>Cache hierarchy</legend>
        <div className="arch-bar">
          {level ? (
            <>
              <button
                className="secondary"
                type="button"
                disabled={!index}
                aria-label="Previous level"
                onClick={() => setIndex(index - 1)}
              >
                ←
              </button>
              <label>
                Level{" "}
                <input
                  type="number"
                  min={1}
                  max={count}
                  value={index + 1}
                  onChange={(e) => {
                    const n = e.target.valueAsNumber;
                    if (Number.isInteger(n) && n >= 1 && n <= count)
                      setIndex(n - 1);
                  }}
                />{" "}
                of {count}
              </label>
              <button
                className="secondary"
                type="button"
                disabled={index === count - 1}
                aria-label="Next level"
                onClick={() => setIndex(index + 1)}
              >
                →
              </button>
            </>
          ) : (
            <span>RAM only</span>
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              update(addLevel(draft));
              setIndex(count);
            }}
          >
            Add level
          </button>
          {level && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                update({ levels: draft.levels.filter((_, i) => i !== index) });
                setIndex(Math.max(0, index - 1));
              }}
            >
              Remove level
            </button>
          )}
        </div>
        {level && (
          <>
            <div className="arch-grid">
              {text("Level ID", prefix + "id", level.id, (id) =>
                changeLevel({ id }),
              )}
              {text(
                "Cache bytes",
                prefix + "capacity",
                level.capacity,
                (capacity) => changeLevel({ capacity }),
              )}
              {text(
                "Line bytes · all levels",
                prefix + "lineSize",
                draft.lineSize,
                (lineSize) => update({ lineSize }),
              )}
              {text("Ways", prefix + "ways", level.ways, (ways) =>
                changeLevel({ ways }),
              )}
              {text(
                "Lookup ticks",
                prefix + "lookupLatency",
                level.lookupLatency,
                (lookupLatency) => changeLevel({ lookupLatency }),
              )}
              {choice(
                "Replacement",
                prefix + "replacement",
                level.replacement,
                [
                  ["lru", "LRU"],
                  ["fifo", "FIFO"],
                ],
                (replacement) => changeLevel({ replacement }),
              )}
              {choice(
                "Write policy",
                prefix + "writePolicy",
                level.writePolicy,
                [
                  ["write-back", "Write-back"],
                  ["write-through", "Write-through"],
                ],
                (writePolicy) => changeLevel({ writePolicy }),
              )}
              {choice(
                "On a write miss",
                prefix + "allocation",
                level.allocation,
                [
                  ["write-allocate", "Write-allocate"],
                  ["no-write-allocate", "No-write-allocate"],
                ],
                (allocation) => changeLevel({ allocation }),
              )}
            </div>
            <p>
              Requests go from {level.id || "this level"} to{" "}
              {draft.levels[index + 1]?.id ?? "RAM"}. Links update
              automatically.
            </p>
          </>
        )}
      </fieldset>
      {error && (
        <p id="arch-error" role="alert" tabIndex={-1}>
          {error.field} — {error.message}
        </p>
      )}
      <p>
        Use decimal or 0x hexadecimal values.{" "}
        {comparison
          ? "Saving changes only this comparison."
          : "Applying clears memory, counters and history."}
      </p>
      <div className="arch-actions">
        <button type="button" className="secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="primary">
          {comparison ? "Save architecture" : "Apply & reset"}
        </button>
      </div>
    </form>
  );
}

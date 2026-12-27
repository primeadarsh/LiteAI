import {
  useRef,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Compare, Library } from "./Tools";
import Cloud from "./Cloud";
import { X, Plus, RefreshCw, Download, Check, ArrowRight } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import {
  blank,
  bytes,
  storage,
  catalog,
  defaults,
  fit,
  useEngine,
  type Chat,
  type Config,
  type Doc,
  type Model,
  type Msg,
} from "./data";
type Props = {
  c: Config;
  config: (v: Partial<Config>) => void;
  chat: Chat;
  list: Chat[];
  open: (s: string) => void;
  panel: string;
  docs: Doc[];
  reload: () => Promise<void>;
  attach: () => void;
  change: (x?: Chat) => void;
  save: Dispatch<SetStateAction<Chat[]>>;
  choose: (x: Model) => void;
  run: (action: string, x: Model, text?: string) => Promise<Msg | undefined>;
  stop: () => void;
  patch: (v: Partial<Chat>) => void;
  busy: string;
  progress: string;
  error: string;
  warn: (s: string) => void;
  model?: Model;
};
export default function Panels({
  c,
  config,
  chat,
  list,
  open,
  panel,
  docs,
  reload,
  attach,
  change,
  save,
  choose,
  run,
  stop,
  patch,
  busy,
  progress,
  error,
  warn,
  model,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, search] = useState(""),
    [value, edit] = useState(""),
    [index, select] = useState(0);
  const {
    models,
    running,
    online,
    version,
    h,
    refresh,
    error: connection,
  } = useEngine();
  const [filter, filterBy] = useState(""),
    [order, sortBy] = useState("Installed");
  const ctx = c.low ? Math.min(2048, c.options.num_ctx) : c.options.num_ctx;
  function close() {
    open("");
  }
  function done() {
    config({ ready: true });
    close();
  }
  function link(url: string) {
    if (!c.offline) invoke("browse", { url }).catch((e) => warn(String(e)));
  }
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  useEffect(() => {
    search("");
    select(0);
    edit(panel === "Conversation" ? chat.title : "");
    if (dialog.current) dialog.current.scrollTop = 0;
    dialog.current
      ?.querySelector<HTMLInputElement>("input[type=search]")
      ?.focus();
  }, [panel, chat.title]);
  const actions: [string, () => void][] = [
    ["New chat", () => change()],
    ["Temporary chat", () => change(blank(true))],
    ...[
      "Models",
      "Performance",
      "Compare",
      "Cloud",
      "Documents",
      "Settings",
      "Engine",
      "Prompts",
      "Conversation",
    ].map((s): [string, () => void] => [s, () => open(s)]),
    [
      "Switch theme",
      () => config({ theme: c.theme === "Light" ? "Dark" : "Light" }),
    ],
    ...models.map((x): [string, () => void] => [x.name, () => choose(x)]),
  ];
  const contains = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  const [matched, hits] = useState<string[]>([]);
  useEffect(() => {
    let valid = true;
    hits([]);
    if (panel !== "Search" || !q.trim()) return;
    const id = setTimeout(
      () =>
        storage<string[]>("search", 0, q)
          .then((ids) => {
            if (valid) hits(ids ?? []);
          })
          .catch((e) => warn(String(e))),
      180,
    );
    return () => {
      valid = false;
      clearTimeout(id);
    };
  }, [q, panel, warn]);
  const results = actions
    .filter(([s]) => contains(s))
    .concat(
      list
        .filter(
          (x) =>
            matched.includes(x.id) ||
            contains(x.title) ||
            x.m.some((a) => contains(a.content)),
        )
        .map((x): [string, () => void] => [
          (x.archive ? "Archived · " : "") + x.title,
          () => change(x),
        ]),
    );
  const engine = (
    <>
      <div className="card">
        <b>
          {online
            ? "Connected to Ollama " + (version || "")
            : "LiteAI needs a local AI engine."}
        </b>
        <p>127.0.0.1 · Port 11434</p>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(
                JSON.stringify({
                  version: "0.1.2-beta",
                  os: h?.os,
                  arch: h?.arch,
                  totalRAM: h?.total,
                  availableRAM: h?.free,
                  online,
                  engine: version,
                  context: ctx,
                }),
              )
              .then(() =>
                warn("Diagnostics copied without chats, file names or keys."),
              )
              .catch(() => warn("Clipboard unavailable."))
          }
        >
          Copy diagnostics
        </button>
        {!online && (
          <p>
            {h?.installed
              ? "Open Ollama from Start."
              : "Install Ollama for Windows, then open it from Start."}{" "}
            Ollama runs models on your computer.
          </p>
        )}
        <div className="row">
          {!online && h?.installed && (
            <button
              type="button"
              onClick={() =>
                invoke("start_engine")
                  .then(() => setTimeout(refresh, 1500))
                  .catch((e) => warn(String(e)))
              }
            >
              Start Ollama
            </button>
          )}
          {!online && !c.offline && (
            <button
              type="button"
              onClick={() => link("https://ollama.com/download/windows")}
            >
              Get Ollama
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              warn("");
              refresh();
            }}
          >
            <RefreshCw />
            Check again
          </button>
        </div>
      </div>
      {connection && <p>{connection}</p>}
    </>
  );
  const machine = (
    <div className="card">
      {h && h.total > 0 && (
        <div className="meters">
          {[
            ["CPU", h.usage],
            ["RAM", 100 * (1 - h.free / h.total)],
          ].map(([name, value]) => (
            <div key={name}>
              {name} · {Math.round(Number(value))}%
              <meter
                aria-label={String(name)}
                min={0}
                max={100}
                value={Number(value)}
              />
            </div>
          ))}
        </div>
      )}
      {Object.entries({
        System: h ? h.os + " · " + h.arch : "Unavailable",
        Processor: h
          ? h.cpu +
            " · " +
            (h.cores ?? "?") +
            " cores · " +
            h.threads +
            " threads"
          : "Unavailable",
        "CPU usage": h ? Math.round(h.usage) + "%" : "Unavailable",
        RAM: bytes(h?.free) + " free / " + bytes(h?.total),
        Storage: bytes(h?.disk) + " free",
        Graphics: h?.gpu || "Unavailable",
        "LiteAI backend": bytes(h?.app),
        "Ollama processes": h?.ollama ? bytes(h.ollama) : "Unavailable",
        Loaded: running.map((x) => x.name).join(", ") || "None reported",
        Context: ctx + " tokens",
      }).map(([k, v]) => (
        <div className="metric" key={k}>
          <span>{k}</span>
          {v}
        </div>
      ))}
    </div>
  );
  function card(x: Model, tag?: string) {
    const loaded = running.some((a) => a.name === x.name),
      rating = fit(x, h, ctx, loaded);
    const full = panel !== "Choose model",
      space = h?.disk != null && x.size > h.disk;
    return (
      <section className="card" key={x.name}>
        <div className="row">
          <b>{x.name}</b>
          {x.name === model?.name && <Check />}
          <section />
          {bytes(x.size)}
        </div>
        <p>
          {tag ||
            [
              "Ollama",
              x.details?.parameter_size,
              x.details?.quantization_level,
              loaded ? "Loaded" : "",
            ]
              .filter(Boolean)
              .join(" · ")}
        </p>
        <b className={rating.risk ? "risk" : "accent"} title={rating.reason}>
          {rating.label}
        </b>
        {full && <p>{rating.reason}</p>}
        {full && !tag && (
          <details>
            <summary>Model details</summary>
            <p>
              Context limit · {x.details?.context_length ?? "Unavailable"}
              <br />
              Modified ·{" "}
              {x.modified_at
                ? new Date(x.modified_at).toLocaleString()
                : "Unavailable"}
              <br />
              Capabilities · {x.capabilities?.join(", ") || "Unavailable"}
              <br />
              Digest · {x.digest || "Unavailable"}
            </p>
            {c.bench
              .filter((s) => s.includes(" · " + x.name + " · "))
              .slice(0, 2)
              .map((s) => (
                <p key={s}>{s}</p>
              ))}
          </details>
        )}
        <div className="row">
          {tag ? (
            <>
              <button
                type="button"
                className="primary"
                disabled={!online || !!busy || space || c.offline}
                onClick={() =>
                  confirm(
                    "Download " +
                      x.name +
                      " (" +
                      bytes(x.size) +
                      ") via Ollama and use it?",
                  ) && run("pull", x)
                }
              >
                <Download />
                {space
                  ? "Low disk space"
                  : c.offline
                    ? "Offline mode"
                    : "Download & use"}
              </button>
              {!c.offline && (
                <button
                  type="button"
                  onClick={() => link("https://ollama.com/library/" + x.name)}
                >
                  Source & license
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="primary"
                disabled={!!busy}
                onClick={() => {
                  choose(x);
                  if (!c.ready) open("Ready");
                }}
              >
                Use model
              </button>
              {full && (
                <>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => run("benchmark", x)}
                  >
                    Benchmark
                  </button>
                  {loaded && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => run("unload", x)}
                    >
                      Unload
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() =>
                      confirm(
                        "Delete " + x.name + " from Ollama for all apps?",
                      ) && run("delete", x)
                    }
                  >
                    Delete
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </section>
    );
  }
  const toggle = (
    label: string,
    k: "reduce" | "restore" | "low" | "offline",
  ) => (
    <label>
      {label}
      <input
        type="checkbox"
        checked={c[k]}
        onChange={() => config({ [k]: !c[k] })}
      />
    </label>
  );
  const number = (
    label: string,
    k: "font" | "width" | "timeout" | "keep",
    min: number,
    max: number,
  ) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={c[k]}
        onChange={(e) => config({ [k]: +e.target.value })}
        onBlur={() => config({ [k]: Math.min(max, Math.max(min, c[k])) })}
      />
    </label>
  );
  return (
    <dialog
      ref={dialog}
      aria-label={panel}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="inner">
        <div className="row">
          <h2>{panel === "Welcome" ? "LiteAI" : panel}</h2>
          <section />
          <button type="button" title="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {error && (
          <div role="alert">
            {error}
            <button type="button" onClick={() => warn("")}>
              Dismiss
            </button>
          </div>
        )}
        {busy && (
          <div className="row">
            <section>
              {progress}
              {/\d+%/.test(progress) && (
                <progress
                  aria-label="Download progress"
                  max={100}
                  value={Number(progress.match(/(\d+)%/)?.[1] ?? 0)}
                />
              )}
            </section>
            <button type="button" onClick={stop}>
              Stop
            </button>
          </div>
        )}
        {panel === "Welcome" && (
          <div className="welcome">
            <img src="/logo.svg" alt="" />
            <h1>Your AI. Your computer.</h1>
            <p>
              Run AI locally, keep your conversations private and discover
              models that fit your computer.
            </p>
            <button
              type="button"
              className="primary"
              onClick={() => open("Your computer")}
            >
              Get started <ArrowRight />
            </button>
            <button type="button" onClick={done}>
              Explore without setup
            </button>
          </div>
        )}
        {panel === "Your computer" && (
          <>
            {machine}
            <button
              type="button"
              className="primary"
              onClick={() => open("Engine")}
            >
              Continue
            </button>
          </>
        )}
        {panel === "Cloud" && <Cloud offline={c.offline} choose={choose} />}
        {panel === "Engine" && (
          <>
            {engine}
            <button
              type="button"
              className="primary"
              onClick={() => open("Models")}
            >
              Choose a model
            </button>
            <button type="button" onClick={done}>
              Skip for now
            </button>
          </>
        )}
        {panel === "Ready" && (
          <>
            <h2>You’re ready to chat.</h2>
            <p>
              {model?.name} · {online ? "Connected" : "Disconnected"}
            </p>
            <button type="button" onClick={done} className="primary">
              Start chatting
            </button>
          </>
        )}
        {["Choose model", "Models"].includes(panel) && (
          <>
            {!online && engine}
            <h3>Installed locally</h3>
            {models.length > 1 && (
              <>
                <input
                  type="search"
                  placeholder="Filter by model, size or capability"
                  value={filter}
                  onChange={(e) => filterBy(e.target.value)}
                />
                <label>
                  Sort
                  <select
                    value={order}
                    onChange={(e) => sortBy(e.target.value)}
                  >
                    {["Installed", "Size", "Name", "Compatible"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {models.length ? (
              models
                .filter((x) =>
                  [x.name, x.details?.parameter_size, ...(x.capabilities || [])]
                    .join(" ")
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                )
                .sort((a, b) =>
                  order === "Name"
                    ? a.name.localeCompare(b.name)
                    : order === "Size"
                      ? a.size - b.size
                      : order === "Compatible"
                        ? Number(fit(a, h, ctx).risk) -
                          Number(fit(b, h, ctx).risk)
                        : 0,
                )
                .map((x) => card(x))
            ) : (
              <p>No local models detected.</p>
            )}
            <button
              type="button"
              disabled={!!busy}
              onClick={() => open("Cloud")}
            >
              Cloud providers
            </button>
            {panel === "Choose model" ? (
              <button type="button" onClick={() => open("Models")}>
                Manage models <ArrowRight />
              </button>
            ) : (
              <>
                <button type="button" onClick={() => open("Compare")}>
                  Compare models
                </button>
                <h3>Downloads</h3>
                {c.downloads.length ? (
                  <>
                    {c.downloads.map((d) => (
                      <p key={d}>{d}</p>
                    ))}
                    <button
                      type="button"
                      onClick={() => config({ downloads: [] })}
                    >
                      Clear records
                    </button>
                  </>
                ) : (
                  <p>No recent downloads</p>
                )}
                <h3>Discover</h3>
                <p>
                  Estimates use the file size plus 20%, 550 MB runtime overhead
                  and 160 KB per context token. Loaded weights may be reusable.
                  Actual needs vary.
                </p>
                {catalog
                  .filter((x) => !models.some((y) => y.name === x.name))
                  .map((x) => card(x, x.tag))}
                <button
                  type="button"
                  onClick={() => (model && online ? open("Ready") : done())}
                >
                  {model && online ? "Continue" : "Skip for now"}
                </button>
              </>
            )}
          </>
        )}
        {panel === "Performance" && (
          <>
            {machine}
            <button type="button" onClick={refresh}>
              <RefreshCw />
              Refresh
            </button>
            <h3>Why is my AI slow?</h3>
            <p>
              {model
                ? fit(model, h, ctx).reason
                : "Select a model to estimate memory."}{" "}
              {h && h.free < h.total * 0.25
                ? "Memory is low. Close unused apps or use a smaller model."
                : h && h.usage > 80
                  ? "CPU is busy. Pause other intensive work."
                  : "Try a shorter context and unload unused models."}
            </p>
            {model &&
              c.bench.some((b) => b.includes(" · " + model.name + " · ")) && (
                <p>
                  {(() => {
                    const b = c.bench.find((b) =>
                      b.includes(" · " + model.name + " · "),
                    );
                    const v = b?.match(/([\d.]+) tokens\/s/);
                    return v
                      ? "Last measured " +
                          v[1] +
                          " tokens/s for " +
                          model.name +
                          ". " +
                          (Number(v[1]) < 5
                            ? "Try a smaller model and compare results."
                            : "For similar speed, reuse the tested settings.")
                      : "";
                  })()}
                </p>
              )}
            <h3>Local benchmarks</h3>
            <label>
              Test
              <select
                value={c.benchmark}
                onChange={(e) => config({ benchmark: e.target.value })}
              >
                {["General", "Reasoning", "Code", "Multilingual"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {model && !model.provider && (
              <button
                type="button"
                disabled={!!busy || !online}
                onClick={() => run("benchmark", model)}
              >
                Test {model.name}
              </button>
            )}
            {c.bench.map((b) => (
              <p key={b}>{b}</p>
            ))}
          </>
        )}
        {panel === "Search" && (
          <>
            <input
              type="search"
              placeholder="Find chats, models and commands"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                select(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") results[index]?.[1]();
                if (
                  e.key.startsWith("Arrow") &&
                  ["Up", "Down"].includes(e.key.slice(5))
                ) {
                  e.preventDefault();
                  const n = Math.max(
                    0,
                    Math.min(
                      results.length - 1,
                      index + (e.key === "ArrowDown" ? 1 : -1),
                    ),
                  );
                  select(n);
                  dialog.current
                    ?.querySelectorAll(".result")
                    [n]?.scrollIntoView({ block: "nearest" });
                }
              }}
            />
            {results.map(([s, action], i) => (
              <button
                type="button"
                key={s + String(i)}
                className={"result " + (index === i ? "selected" : "")}
                onClick={action}
              >
                {s}
              </button>
            ))}
          </>
        )}
        {panel === "Documents" && (
          <>
            <p>
              Index PDF, TXT or Markdown locally. Only matching excerpts or the
              beginning of a document fit in a reply. Check citations against
              the original.
            </p>
            <button type="button" className="primary" onClick={attach}>
              <Plus />
              Import & attach
            </button>
            {docs.map((d) => (
              <div className="card" key={d.id}>
                <b>{d.name}</b>
                <p>
                  {bytes(d.size)} · {d.pages} page(s)
                </p>
                <div className="row">
                  <button
                    type="button"
                    onClick={() => {
                      patch({ doc: d.id });
                      close();
                    }}
                  >
                    Attach
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (confirm("Delete index? Saved chat excerpts remain."))
                        try {
                          await storage("remove", d.id);
                          await reload();
                        } catch (e) {
                          warn(String(e));
                        }
                    }}
                  >
                    Delete index
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
        {panel === "Conversation" && (
          <>
            <input
              aria-label="Title"
              value={value}
              onChange={(e) => edit(e.target.value)}
            />
            <div className="row">
              <button
                type="button"
                onClick={() => {
                  patch({ title: value.trim() || chat.title });
                  close();
                }}
              >
                Rename
              </button>
              <button type="button" onClick={() => patch({ pin: !chat.pin })}>
                {chat.pin ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => patch({ archive: !chat.archive })}
              >
                {chat.archive ? "Restore" : "Archive"}
              </button>
              <button
                type="button"
                onClick={() =>
                  storage(
                    "export",
                    0,
                    chat.m
                      .map((x) => "## " + x.role + "\n\n" + x.content)
                      .join("\n\n"),
                  ).catch((e) => warn(String(e)))
                }
              >
                Export Markdown
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => {
                  if (confirm("Delete conversation?")) {
                    save([blank(), ...list.slice(1)]);
                    close();
                  }
                }}
              >
                Delete chat
              </button>
            </div>
          </>
        )}
        {panel === "Prompts" && (
          <Library
            c={c}
            config={config}
            use={(s) => {
              patch({ draft: s });
              close();
            }}
          />
        )}
        {panel === "Compare" && <Compare run={run} busy={busy} />}
        {panel === "Settings" && (
          <>
            <div className="row">
              {["Engine", "Welcome", "Prompts", "Conversation", "Cloud"].map(
                (s) => (
                  <button type="button" key={s} onClick={() => open(s)}>
                    {s === "Welcome" ? "Setup" : s}
                  </button>
                ),
              )}
            </div>
            <div className="row categories">
              {[
                "Appearance",
                "Local inference",
                "Assistant instructions",
                "Privacy",
              ].map((name) => (
                <button
                  type="button"
                  key={name}
                  onClick={() =>
                    document
                      .getElementById(name.split(" ")[0])
                      ?.scrollIntoView()
                  }
                >
                  {name.split(" ")[0]}
                </button>
              ))}
            </div>
            <h3 id="Appearance">Appearance</h3>
            <div className="row density">
              Interface density
              <section />
              {["Compact", "Comfortable", "Spacious"].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={c.density === d}
                  onClick={() => config({ density: d })}
                >
                  {d}
                </button>
              ))}
            </div>
            <label>
              Chat workspace language
              <button
                type="button"
                onClick={() =>
                  config({ language: c.language === "en" ? "ml" : "en" })
                }
              >
                {c.language === "en" ? "Use Malayalam" : "Use English"}
              </button>
            </label>
            <label>
              Theme
              <select
                value={c.theme}
                onChange={(e) => config({ theme: e.target.value })}
              >
                {["Dark", "Light", "System"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            {number("Chat text", "font", 13, 24)}
            {number("Chat width", "width", 450, 1100)}
            {toggle("Disable animations", "reduce")}
            {toggle("Restore previous chat", "restore")}

            <label>
              Save new conversations
              <input
                type="checkbox"
                checked={c.history}
                onChange={() => {
                  if (
                    c.history &&
                    !confirm(
                      "Clear stored chat history and keep chats in memory until exit?",
                    )
                  )
                    return;
                  config({ history: !c.history });
                }}
              />
            </label>
            <h3 id="Local">Local inference</h3>
            <p>
              Low memory also uses software rendering after restarting LiteAI.
              Turn it off and restart for hardware acceleration.
            </p>
            {(
              [
                [
                  "threads",
                  "CPU threads (0 for automatic)",
                  0,
                  h?.threads || 128,
                ],
                ["seed", "Seed (-1 for random)", -1, 2147483647],
                ["interval", "Monitoring seconds (0 to pause)", 0, 300],
                ["codeSize", "Code font size", 10, 24],
              ] as const
            ).map(([k, title, min, max]) => (
              <label key={k}>
                {title}
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={c[k]}
                  onChange={(e) =>
                    config({
                      [k]: Math.min(
                        max,
                        Math.max(min, Math.trunc(+e.target.value)),
                      ),
                    })
                  }
                />
              </label>
            ))}
            {toggle(
              "Low memory · cap context at 2048 and keep-alive at 30 s",
              "low",
            )}
            {number("Keep model loaded (seconds)", "keep", 0, 3600)}
            {number("Timeout (seconds)", "timeout", 10, 3600)}
            {Object.entries(c.options).map(([k, v], i) => (
              <label key={k}>
                {
                  [
                    "Context tokens",
                    "Maximum output",
                    "Temperature",
                    "Top P",
                    "Top K",
                    "Repeat penalty",
                  ][i]
                }
                <input
                  type="number"
                  min={0}
                  step={i === 2 || i === 3 || i === 5 ? 0.1 : 1}
                  value={v}
                  onChange={(e) =>
                    config({ options: { ...c.options, [k]: +e.target.value } })
                  }
                />
              </label>
            ))}
            <h3 id="Assistant">Assistant instructions</h3>
            <div className="row">
              {Object.entries(c.presets).map(([k, s]) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => config({ system: s })}
                >
                  {k}
                </button>
              ))}
            </div>
            <textarea
              placeholder="Custom system prompt"
              value={c.system}
              onChange={(e) => config({ system: e.target.value })}
            />
            <div className="row">
              <button
                type="button"
                onClick={() => {
                  const name = window.prompt("Preset name");
                  if (
                    name &&
                    (!Object.hasOwn(c.presets, name) ||
                      confirm("Replace preset?"))
                  )
                    config({ presets: { ...c.presets, [name]: c.system } });
                }}
              >
                Save preset
              </button>
              <button
                type="button"
                onClick={() => {
                  const name = Object.keys(c.presets).find(
                    (k) => c.presets[k] === c.system,
                  );
                  if (name && confirm("Delete " + name + "?")) {
                    const presets = { ...c.presets };
                    delete presets[name];
                    config({ presets, system: "" });
                  }
                }}
                disabled={!Object.values(c.presets).includes(c.system)}
              >
                Delete current preset
              </button>
            </div>
            <h3 id="Privacy">Privacy</h3>
            <div className="row">
              <button
                type="button"
                disabled={!!busy}
                onClick={async () => {
                  if (
                    !confirm(
                      "Export all saved chats, excerpts, settings and prompts as unencrypted JSON?",
                    )
                  )
                    return;
                  try {
                    const records = await Promise.all(
                      list
                        .filter((x) => c.history && !x.temp)
                        .map(async (x) =>
                          x.lazy
                            ? {
                                ...x,
                                m: await storage<Msg[]>("messages", 0, x.id),
                                lazy: false,
                              }
                            : x,
                        ),
                    );
                    await storage(
                      "export_data",
                      0,
                      JSON.stringify({ settings: c, chats: records }, null, 2),
                    );
                  } catch (e) {
                    warn(String(e));
                  }
                }}
              >
                Export workspace
              </button>
              <button
                type="button"
                disabled={!!busy || !docs.length}
                onClick={async () => {
                  if (
                    !confirm(
                      "Remove all document indexes? Excerpts in saved chats remain.",
                    )
                  )
                    return;
                  try {
                    await storage("clear_docs");
                    save((v) => v.map((x) => ({ ...x, doc: undefined })));
                    await reload();
                  } catch (e) {
                    warn(String(e));
                  }
                }}
              >
                Clear indexes
              </button>
            </div>
            {toggle(
              "Offline mode · block downloads and browser links",
              "offline",
            )}
            <p>
              Ollama has independent network settings. Temporary chat skips
              history, but OS paging and Ollama logs may retain data.
            </p>
            <div className="row">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => change(blank(true))}
              >
                Temporary chat
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() =>
                  confirm("Delete every conversation?") && save([blank()])
                }
              >
                Clear chats
              </button>
              <button
                type="button"
                onClick={() =>
                  confirm("Reset preferences?") &&
                  config({
                    ...defaults,
                    ready: true,
                    prompts: c.prompts,
                    categories: c.categories,
                    favorites: c.favorites,
                    downloads: c.downloads,
                    offline: c.offline,
                    history: c.history,
                    bench: c.bench,
                  })
                }
              >
                Reset settings
              </button>
            </div>
            <p>
              Ctrl+N New chat · Ctrl+K Search · Ctrl+, Settings · Esc Stop ·
              Shift+Enter New line
            </p>
            <p>
              LiteAI 0.1.2-beta · Adarsh Udayan · MIT
              <br />
              Intelligence within reach.
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}

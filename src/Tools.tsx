import { useState } from "react";
import {
  bytes,
  storage,
  useEngine,
  type Config,
  type Model,
  type Msg,
} from "./data";
type Props = { c: Config; config: (v: Partial<Config>) => void };
export function Compare({
  run,
  busy,
}: {
  run: (action: string, x: Model, text: string) => Promise<Msg | undefined>;
  busy: string;
}) {
  const { models, online } = useEngine();
  const [left, a] = useState(models[0]?.name),
    [right, b] = useState(models[1]?.name),
    [text, edit] = useState(""),
    [answers, set] = useState<Msg[]>([]);
  async function compare() {
    set([]);
    for (const name of [left, right]) {
      const x = models.find((m) => m.name === name);
      if (!x) return;
      const result = await run("compare", x, text);
      if (!result) break;
      set((prev) => [...prev, result]);
    }
  }
  return (
    <>
      <p>
        Two installed models answer the same prompt in sequence. Results stay in
        this panel. The next model runs only after the first finishes.
      </p>
      {models.length < 2 ? (
        <p>Install two local chat models to compare.</p>
      ) : (
        <>
          {([0, 1] as const).map((i) => (
            <label key={i === 0 ? "first" : "second"}>
              Model {i + 1}
              <select
                disabled={!!busy}
                value={i ? right : left}
                onChange={(e) => (i ? b : a)(e.target.value)}
              >
                {models.map((x) => (
                  <option key={x.name}>{x.name}</option>
                ))}
              </select>
            </label>
          ))}
          <textarea
            value={text}
            onChange={(e) => edit(e.target.value)}
            placeholder="Question for both models"
          />
          <button
            type="button"
            disabled={!!busy || !online || left === right || !text.trim()}
            onClick={compare}
          >
            Compare answers
          </button>
          {answers.map((reply) => (
            <div className="card" key={reply.model}>
              <b>{reply.model}</b>
              <p>{reply.stats}</p>
              <pre>{reply.content}</pre>
            </div>
          ))}
        </>
      )}
    </>
  );
}
export function Library({
  c,
  config,
  use,
}: { use: (s: string) => void } & Props) {
  const [q, find] = useState(""),
    [text, edit] = useState(""),
    [tag, label] = useState("General"),
    [old, select] = useState(""),
    [error, warn] = useState("");
  const tags = c.categories,
    favorites = c.favorites;
  function choose(prompt: string) {
    const vars = new Map<string, string>();
    for (const match of prompt.matchAll(/\{\{([^{}]{1,60})\}\}/g)) {
      const name = match[1];
      if (vars.has(name)) continue;
      const value = window.prompt(name);
      if (value === null) return;
      vars.set(name, value);
    }
    use(prompt.replace(/\{\{([^{}]{1,60})\}\}/g, (_, k) => vars.get(k) ?? ""));
  }
  async function load() {
    try {
      const raw = await storage<string | null>("read_prompts");
      if (!raw) return;
      const data = JSON.parse(raw);
      if (
        !Array.isArray(data) ||
        !data.every((x) => typeof x === "string" && x.length < 20000)
      )
        throw Error("Choose a JSON array of prompts.");
      config({ prompts: Array.from(new Set([...c.prompts, ...data])) });
    } catch (e) {
      warn(String(e));
    }
  }
  return (
    <>
      <input
        type="search"
        placeholder="Search prompts or categories"
        value={q}
        onChange={(e) => find(e.target.value)}
      />
      <textarea
        placeholder="Explain {{topic}} with an example"
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <input
        placeholder="Category"
        value={tag}
        onChange={(e) => label(e.target.value)}
      />
      <div className="row">
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => {
            config({
              prompts: Array.from(
                new Set([...c.prompts.filter((x) => x !== old), text]),
              ),
              categories: { ...tags, [text]: tag },
            });
            edit("");
            select("");
          }}
        >
          {old ? "Update" : "Save"} prompt
        </button>
        <button type="button" onClick={load}>
          Import JSON
        </button>
        <button
          type="button"
          onClick={() =>
            storage(
              "export_prompts",
              0,
              JSON.stringify(c.prompts, null, 2),
            ).catch((e) => warn(String(e)))
          }
        >
          Export JSON
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {c.prompts
        .filter((p) =>
          (p + " " + (tags[p] || "")).toLowerCase().includes(q.toLowerCase()),
        )
        .sort(
          (a, b) =>
            Number(favorites.includes(b)) - Number(favorites.includes(a)),
        )
        .map((p) => (
          <div className="card" key={p}>
            <small>{String(tags[p] || "General")}</small>
            <p>{p}</p>
            <div className="row">
              <button type="button" onClick={() => choose(p)}>
                Use
              </button>
              <button
                type="button"
                onClick={() => {
                  select(p);
                  edit(p);
                  label(String(tags[p] || "General"));
                }}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() =>
                  config({
                    favorites: favorites.includes(p)
                      ? favorites.filter((x) => x !== p)
                      : [...favorites, p],
                  })
                }
              >
                {favorites.includes(p) ? "Unfavorite" : "Favorite"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm("Remove prompt?")) {
                    const categories = { ...tags };
                    delete categories[p];
                    config({
                      categories,
                      prompts: c.prompts.filter((x) => x !== p),
                      favorites: favorites.filter((x) => x !== p),
                    });
                  }
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
    </>
  );
}
export function Inspector({ model, ctx }: { model?: Model; ctx: number }) {
  const { running, h } = useEngine();
  return (
    <div className="inspector">
      <h3>Live performance</h3>
      <p>{model?.name || "Choose a model"}</p>
      <p>{ctx} context tokens</p>
      <p>{h ? Math.round(h.usage) + "% CPU" : "CPU unavailable"}</p>
      <p>{bytes(h?.free)} free RAM</p>
      <p>{bytes(h?.ollama)} Ollama</p>
      <h3>Loaded models</h3>
      {running.length
        ? running.map((x) => (
            <p key={x.name}>
              {x.name} · {bytes(x.size)}
            </p>
          ))
        : "None reported"}
    </div>
  );
}

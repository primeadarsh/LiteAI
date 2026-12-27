import { invoke, Channel, isTauri } from "@tauri-apps/api/core";
import { create } from "zustand";
export const native = isTauri();
export type Model = {
  provider?: string;
  name: string;
  size: number;
  digest?: string;
  capabilities?: string[];
  details?: {
    context_length?: number;
    parameter_size: string;
    quantization_level: string;
  };
  modified_at?: string;
};
export type Machine = {
  gpu?: string;
  cpu: string;
  threads: number;
  usage: number;
  total: number;
  free: number;
  disk: number;
  installed: boolean;
  cores: number;
  arch: string;
  os: string;
  ollama: number;
  app: number;
};
export type Doc = { name: string; id: number; size: number; pages: number };
export type Msg = {
  role: "user" | "assistant";
  content: string;
  model?: string;
  provider?: string;
  state?: string;
  sources?: string[];
  stats?: string;
};
export type Chat = {
  lazy?: boolean;
  id: string;
  title: string;
  draft: string;
  m: Msg[];
  updated: number;
  doc?: number;
  pin?: boolean;
  archive?: boolean;
  temp?: boolean;
};
export const blank = (temp = false): Chat => ({
  id: crypto.randomUUID(),
  title: "New chat",
  draft: "",
  m: [],
  updated: Date.now(),
  temp,
});
export const defaults = {
  theme: "Dark",
  language: "en",
  model: "",
  font: 15,
  width: 800,
  reduce: false,
  offline: false,
  interval: 15,
  threads: 0,
  seed: -1,
  density: "Compact",
  codeSize: 13,
  history: true,
  restore: true,
  low: true,
  timeout: 300,
  keep: 30,
  options: {
    num_ctx: 2048,
    num_predict: 512,
    temperature: 0.7,
    top_p: 0.9,
    top_k: 40,
    repeat_penalty: 1.1,
  },
  system: "",
  presets: {
    General: "",
    Student:
      "Teach in simple steps, explain equations and offer revision questions. Respond in the language of the student, including Malayalam.",
    Code: "Act as a programming tutor. Explain errors and show working examples.",
    Engineering: "Explain engineering concepts with units and examples.",
    Writing: "Help me write clearly and concisely.",
  } as Record<string, string>,
  prompts: [] as string[],
  categories: {} as Record<string, string>,
  favorites: [] as string[],
  downloads: [] as string[],
  benchmark: "General",
  bench: [] as string[],
  ready: false,
};
export type Config = typeof defaults;
type Frame = {
  usage?: { total_tokens?: number };
  full_text?: string;
  message?: { content?: string };
  status?: string;
  total?: number;
  completed?: number;
  eval_count?: number;
  eval_duration?: number;
};
export const storage = <T>(op: string, id = 0, data = "") =>
  invoke<T>("storage", { op, id, data });
export const catalog = [398, 986, 1900].map((mb, i) => ({
  name: "qwen2.5:" + ["0.5", "1.5", "3"][i] + "b",
  size: mb * 1e6,
  tag: [
    "Fastest · Simple questions",
    "Balanced · Study & writing",
    "Higher quality · More complex tasks",
  ][i],
}));
export function bytes(n?: number) {
  return n == null
    ? "Unavailable"
    : n >= 1e9
      ? (n / 1e9).toFixed(1) + " GB"
      : n < 1e6
        ? Math.ceil(n / 1000) + " KB"
        : Math.round(n / 1e6) + " MB";
}
export function fit(
  m: Model,
  h: Machine | undefined,
  ctx: number,
  loaded = false,
) {
  const need = m.size * 1.2 + 550e6 + ctx * 160000;
  const ratio = h ? need / (h.free + (loaded ? m.size : 0)) : 0;
  return {
    risk: ratio > 0.8,
    label:
      !h || !m.size
        ? "Unknown"
        : ratio > 1
          ? "Insufficient available RAM"
          : ratio > 0.8
            ? "High memory risk"
            : ratio > 0.65 || h.threads < 4
              ? "May run slowly"
              : ratio > 0.45
                ? "Likely to work"
                : "Recommended",
    reason:
      "About " +
      bytes(need) +
      " RAM including overhead and " +
      ctx +
      " tokens of context. " +
      bytes(h?.free) +
      " free.",
  };
}
export const useEngine = create<{
  models: Model[];
  running: Model[];
  online: boolean;
  version?: string;
  h?: Machine;
  error: string;
  refresh: () => Promise<void>;
}>((set) => ({
  models: [],
  running: [],
  online: false,
  error: "",
  async refresh() {
    if (!native) return;
    await Promise.all([
      invoke<Machine>("hardware")
        .then((h) => set({ h }))
        .catch(() => set({ h: undefined })),
      invoke<{ models: Model[]; running: Model[] | null; version: string }>(
        "status",
      )
        .then((r) =>
          set({ ...r, running: r.running ?? [], online: true, error: "" }),
        )
        .catch((e) => set({ online: false, error: String(e), running: [] })),
    ]);
  },
}));
export async function execute(
  action: string,
  id: string,
  model: string,
  c: Config,
  m: Msg[],
  onFrame: (f: Frame) => void,
  provider?: string,
) {
  const events = new Channel<Frame>();
  events.onmessage = onFrame;
  const options = {
    ...c.options,
    ...(c.threads > 0
      ? { num_thread: c.threads }
      : c.low
        ? {
            num_thread: Math.max(
              1,
              Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2)),
            ),
          }
        : {}),
    ...(c.seed >= 0 ? { seed: c.seed } : {}),
    num_ctx: c.low ? Math.min(2048, c.options.num_ctx) : c.options.num_ctx,
  };
  let budget =
    2 * (options.num_ctx - Math.min(options.num_predict, options.num_ctx / 2)) -
    c.system.length;
  const messages = [];
  for (const { role, content } of m.slice().reverse()) {
    if (!content) continue;
    if (content.length > budget) {
      if (!messages.length)
        throw Error(
          "Message and sources exceed the estimated context. Shorten the message or increase context.",
        );
      break;
    }
    messages.unshift({ role, content });
    budget -= content.length + 24;
  }
  if (c.system) messages.unshift({ role: "system", content: c.system });
  return invoke<Frame>("execute", {
    job: {
      id,
      action,
      provider,
      model,
      messages,
      options,
      keep: c.low ? Math.min(c.keep, 30) : c.keep,
      timeout: c.timeout,
    },
    events,
  });
}

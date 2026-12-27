import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Model } from "./data";
export default function Cloud({
  choose,
  offline,
}: {
  choose: (m: Model) => void;
  offline: boolean;
}) {
  const [provider, select] = useState("OpenAI"),
    [secret, edit] = useState(""),
    [names, show] = useState<string[]>([]),
    [message, note] = useState(""),
    [waiting, lock] = useState(false),
    [filter, search] = useState("");
  async function account(action: string) {
    if (
      action === "remove" &&
      !confirm("Remove this provider key from Windows Credential Manager?")
    )
      return;
    if (
      action === "save" &&
      !confirm(
        "Verify this key and save or replace it in Windows Credential Manager?",
      )
    )
      return;
    lock(true);
    note("");
    show([]);
    try {
      const ids = await invoke<string[]>("account", {
        provider,
        action,
        secret: secret || null,
      });
      if (action !== "test") show(ids);
      note(
        action === "test"
          ? "Verified. Key was not saved."
          : action === "remove"
            ? "Key removed."
            : ids.length + " models returned. Choose a chat-capable model.",
      );
    } catch (e) {
      note(String(e));
    } finally {
      edit("");
      lock(false);
    }
  }
  return (
    <>
      <p>
        Optional. Cloud chat sends the conversation and your assistant
        instructions to the selected provider. Provider fees and retention
        policies may apply. Attachments are blocked. Local chat needs no key.
      </p>
      <label>
        Provider
        <select
          disabled={waiting}
          value={provider}
          onChange={(e) => {
            select(e.target.value);
            show([]);
            edit("");
            note("");
          }}
        >
          {["OpenAI", "Gemini", "OpenRouter"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <input
        type="password"
        autoComplete="off"
        placeholder="API key"
        value={secret}
        disabled={waiting || offline}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="row">
        {Object.entries({
          test: "Test key",
          save: "Verify and save",
          list: "Use saved key",
          remove: "Remove key",
        }).map(([k, v]) => (
          <button
            key={k}
            type="button"
            disabled={
              waiting ||
              (offline && k !== "remove") ||
              (["test", "save"].includes(k) && !secret.trim())
            }
            onClick={() => account(k)}
          >
            {v}
          </button>
        ))}
      </div>
      <p role="status">{waiting ? "Contacting provider…" : message}</p>
      {offline && <p>Offline mode is on.</p>}
      {!!names.length && !offline && (
        <>
          <input
            placeholder="Filter models"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {names
            .filter((n) => n.toLowerCase().includes(filter.toLowerCase()))
            .slice(0, 60)
            .map((name) => (
              <button
                type="button"
                key={name}
                className="result"
                onClick={() => choose({ name, provider, size: 0 })}
              >
                {name}
              </button>
            ))}
        </>
      )}
    </>
  );
}

// @vitest-environment jsdom
import React from "react";
import { vi, it, expect, afterEach, beforeEach } from "vitest";
import {
  fireEvent,
  screen,
  render,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { App } from "../src/main";
import { fit, defaults, catalog, type Machine } from "../src/data";
const mock = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: mock.call,
  Channel: class {},
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onCloseRequested: async () => () => {},
    setSize: async () => {},
    center: () => {},
  }),
  LogicalSize: class {},
}));
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("confirm", () => true);
  mock.call.mockImplementation(async (cmd, args) => {
    if (cmd === "storage") {
      if (args.op === "load")
        return JSON.stringify({ c: { ...defaults, ready: true }, list: [] });
      if (args.op === "docs")
        return [{ id: 1, name: "notes.txt", pages: 1, size: 1234 }];
    }
    if (cmd === "status")
      return { version: "fixture", models: catalog, running: [] };
    if (cmd === "execute") {
      args.events.onmessage({ message: { content: "fixture answer" } });
      return { eval_count: 1, eval_duration: 1000000000 };
    }
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  mock.call.mockReset();
});
async function start() {
  render(<App />);
  await screen.findByText("Connected");
  await waitFor(() =>
    expect((screen.getByTitle("Send") as HTMLButtonElement).disabled).toBe(
      true,
    ),
  );
}
const click = (s: string) => fireEvent.click(screen.getByText(s));
it("sends, renders and starts fresh", async () => {
  await start();
  click("Explain");
  fireEvent.click(screen.getByTitle("Send"));
  await screen.findByText("fixture answer", {}, { timeout: 7000 });
  click("New chat");
  expect(screen.getByPlaceholderText("Ask anything...")).toBeTruthy();
});
it("opens settings with shortcut and changes theme", async () => {
  await start();
  fireEvent.keyDown(window, { key: ",", ctrlKey: true });
  fireEvent.change(await screen.findByRole("combobox", {}, { timeout: 6000 }), {
    target: { value: "Light" },
  });
  expect(document.documentElement.dataset.theme).toBe("Light");
});
it("attaches a stored document", async () => {
  await start();
  click("Documents");
  fireEvent.click(await screen.findByText("Attach"));
  expect(screen.getByTitle("Detach")).toBeTruthy();
});
it("switches models", async () => {
  await start();
  fireEvent.click(screen.getAllByText(catalog[0].name)[0]);
  fireEvent.click((await screen.findAllByText("Use model"))[1]);
  expect(screen.getAllByText(catalog[1].name)).toHaveLength(2);
});
it("warns under memory pressure", () => {
  expect(fit(catalog[2], { free: 1e9, threads: 2 } as Machine, 2048).risk).toBe(
    true,
  );
  expect(fit(catalog[0], { free: 6e9, threads: 4 } as Machine, 2048).risk).toBe(
    false,
  );
});
it("cancels and preserves partial output", async () => {
  await start();
  let reject: (s: string) => void;
  const original = mock.call.getMockImplementation()!;
  mock.call.mockImplementation(async (cmd, args) => {
    if (cmd === "execute") {
      args.events.onmessage({ message: { content: "partial answer" } });
      return new Promise((_, r) => (reject = r));
    }
    if (cmd === "cancel") {
      reject("Stopped");
      return;
    }
    return original(cmd, args);
  });
  click("Code");
  fireEvent.click(screen.getByTitle("Send"));
  fireEvent.click(await screen.findByTitle("Stop"));
  await screen.findByText("partial answer");
  expect(screen.getByTitle("Retry")).toBeTruthy();
});
it("renames, searches and deletes a chat", async () => {
  await start();
  click("Code");
  fireEvent.click(screen.getByTitle("Send"));
  await screen.findByText("fixture answer");
  fireEvent.click(screen.getByTitle("Conversation options"));
  fireEvent.change(await screen.findByLabelText("Title"), {
    target: { value: "Code review" },
  });
  click("Rename");
  click("New chat");
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  fireEvent.change(await screen.findByRole("searchbox"), {
    target: { value: "review" },
  });
  fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
  fireEvent.click(screen.getByTitle("Conversation options"));
  click("Delete chat");
  expect(screen.queryByText("Code review")).toBeNull();
});
it("preserves a failed prompt for retry", async () => {
  await start();
  mock.call.mockRejectedValueOnce("Ollama unavailable");
  click("Explain");
  fireEvent.click(screen.getByTitle("Send"));
  await screen.findByRole("alert");
  expect(screen.getByTitle("Retry")).toBeTruthy();
});
it("keeps temporary messages out of storage", async () => {
  await start();
  click("Search");
  fireEvent.click(await screen.findByText("Temporary chat"));
  fireEvent.change(screen.getByLabelText("Message"), {
    target: { value: "not-to-persist" },
  });
  fireEvent.click(screen.getByTitle("Send"));
  await screen.findByText("fixture answer");
  await waitFor(() =>
    expect(mock.call.mock.calls.some(([, args]) => args?.op === "save")).toBe(
      true,
    ),
  );
  for (const [, args] of mock.call.mock.calls)
    if (args?.op === "save") expect(args.data).not.toContain("not-to-persist");
});
it("offers local model filters", async () => {
  await start();
  click("Models");
  fireEvent.change(
    await screen.findByPlaceholderText("Filter by model, size or capability"),
    { target: { value: "1.5b" } },
  );
  expect(screen.getAllByText("Use model")).toHaveLength(1);
});
it("offline mode disables cloud key testing and downloads", async () => {
  await start();
  click("Settings");
  fireEvent.click(await screen.findByLabelText(/Offline mode/));
  await waitFor(() =>
    expect(mock.call).toHaveBeenCalledWith("privacy", { offline: true }),
  );
  click("Cloud");
  expect(
    (screen.getByPlaceholderText("API key") as HTMLInputElement).disabled,
  ).toBe(true);
  expect(
    (screen.getByText("Use saved key") as HTMLButtonElement).disabled,
  ).toBe(true);
});
it("persists a new prompt and uses a variable", async () => {
  await start();
  vi.stubGlobal("prompt", () => "optics");
  click("Settings");
  fireEvent.click(await screen.findByText("Prompts"));
  fireEvent.change(
    screen.getByPlaceholderText("Explain {{topic}} with an example"),
    { target: { value: "Study {{topic}}" } },
  );
  click("Save prompt");
  click("Use");
  expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe(
    "Study optics",
  );
  await waitFor(() =>
    expect(
      mock.call.mock.calls.some(
        ([, p]) =>
          p?.op === "save" &&
          JSON.parse(p.data).c.prompts.includes("Study {{topic}}"),
      ),
    ).toBe(true),
  );
});
it("fetches messages only when a lazy conversation is opened", async () => {
  const original = mock.call.getMockImplementation()!;
  mock.call.mockImplementation(async (cmd, args) => {
    if (args?.op === "load")
      return JSON.stringify({
        c: { ...defaults, restore: false, ready: true },
        list: [
          {
            id: "a",
            title: "Stored",
            updated: Date.now(),
            lazy: true,
            draft: "",
            m: [],
          },
        ],
      });
    if (args?.op === "messages")
      return [{ role: "user", content: "recovered from SQLite" }];
    return original(cmd, args);
  });
  await start();
  expect(screen.queryByText("recovered from SQLite")).toBeNull();
  click("Stored");
  await screen.findByText("recovered from SQLite");
});
it("opens and closes the right inspector", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Toggle performance panel"));
  expect(screen.getByText("Live performance")).toBeTruthy();
  fireEvent.click(screen.getByTitle("Close performance panel"));
  expect(screen.queryByText("Live performance")).toBeNull();
});
it("sets density independently of chat font size", async () => {
  await start();
  fireEvent.click(screen.getByTitle("Settings"));
  await screen.findByText("Comfortable");
  const shell = document.querySelector(".shell")!;
  expect(shell.getAttribute("data-density")).toBe("Compact");
  for (const name of ["Comfortable", "Spacious", "Compact"]) {
    click(name);
    expect(shell.getAttribute("data-density")).toBe(name);
    expect(screen.getByText(name).getAttribute("aria-pressed")).toBe("true");
  }
});
it("renders equations, tables and labelled copyable code", async () => {
  const Answer = (await import("../src/Markdown")).default;
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  const { container } = render(
    <Answer
      offline
      text={"~~~python\nprint(42)\n~~~\n\n$x^2$\n\n|a|b|\n|-|-|\n|1|2|"}
    />,
  );
  expect(container.querySelector(".katex")).toBeTruthy();
  expect(container.querySelectorAll("td")).toHaveLength(2);
  expect(screen.getByText("python")).toBeTruthy();
  click("Copy code");
  await screen.findByText("Copied");
  expect(writeText).toHaveBeenCalledWith("print(42)\n");
  Reflect.deleteProperty(navigator, "clipboard");
});

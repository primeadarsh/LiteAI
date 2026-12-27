// Run on a clean Windows test profile only. No external network traffic or models.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { existsSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const exe = resolve("src-tauri/target/release/liteai.exe");
const db = join(
  process.env.LOCALAPPDATA,
  "com.primeadarsh.liteai",
  "liteai.db",
);
assert.ok(existsSync(exe));
if (existsSync(db)) {
  const { DatabaseSync } = await import("node:sqlite");
  const handle = new DatabaseSync(db, { readOnly: true });
  const state = JSON.parse(handle.prepare("SELECT data FROM state").get().data);
  handle.close();
  assert.ok(
    state.list.length === 0 && !state.c.ready,
    "Use a fresh Windows profile to avoid changing user data",
  );
}
const name = "liteai-fixture:tiny";
let calls = 0;
const server = createServer((req, res) => {
  const reply = (payload) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
  };
  switch (req.url) {
    case "/api/version":
      return reply({ version: "test" });
    case "/api/tags":
      return reply({ models: [{ name, size: 123 }] });
    case "/api/ps":
      return reply({ models: [] });
    case "/api/show":
      return reply({ capabilities: ["completion"] });
    case "/api/chat": {
      calls++;
      res.setHeader("Content-Type", "application/x-ndjson");
      const data = Buffer.from(
        JSON.stringify({ message: { content: "Fixture മലയാളം" } }) + "\n",
      );
      res.write(data.subarray(0, 25));
      setTimeout(() => {
        res.write(data.subarray(25));
        if (calls === 1)
          res.end(
            JSON.stringify({ done: true, eval_count: 2, eval_duration: 1e9 }) +
              "\n",
          );
      }, 80);
      return;
    }
    default:
      res.writeHead(404);
      res.end();
  }
});
await new Promise((ok, fail) =>
  server.once("error", fail).listen(11434, "127.0.0.1", ok),
);
const dir = mkdtempSync(resolve(".tools/webtest-"));
const app = spawn(exe, [], {
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_USER_DATA_FOLDER: dir,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=0",
  },
});
let browser, page;
try {
  const { readFileSync } = await import("node:fs");
  let port;
  for (let i = 0; i < 90 && !port; i++) {
    await delay(500);
    if (app.exitCode !== null) throw Error("Exited " + app.exitCode);
    for (const folder of [dir, join(dir, "EBWebView")]) {
      const path = join(folder, "DevToolsActivePort");
      if (existsSync(path))
        port = Number(readFileSync(path, "utf8").split("\n")[0]);
    }
  }
  assert.ok(port, "No WebView2 debugging endpoint");
  browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
  for (let i = 0; i < 30 && !page; i++) {
    await delay(500);
    page = browser
      .contexts()[0]
      ?.pages()
      .find((p) => p.url().includes("tauri.localhost"));
  }
  assert.ok(page, "Desktop webview unavailable");
  page.setDefaultTimeout(15000);
  await page.getByText("Your AI. Your computer.").waitFor();
  console.log("Onboarding visible");
  await page.getByTitle("Close dialog").click();
  await page.getByText("Connected", { exact: true }).waitFor();
  await page.keyboard.press("Control+k");
  await page.getByText("Temporary chat", { exact: true }).click();
  await page.getByLabel("Message", { exact: true }).fill("Test stream");
  await page.getByTitle("Send", { exact: true }).click();
  await page.getByText("Fixture മലയാളം", { exact: true }).waitFor();
  await page.getByTitle("Retry").waitFor();
  await page.getByLabel("Message", { exact: true }).fill("Test cancellation");
  await page.getByTitle("Send", { exact: true }).click();
  await page.getByText("Fixture മലയാളം", { exact: true }).nth(1).waitFor();
  await page.getByTitle("Stop", { exact: true }).click();
  await delay(1200);
  console.log(
    "Final state",
    await page.locator(".reply .actions").last().innerText(),
  );
  await page
    .locator(".reply .actions")
    .last()
    .filter({ hasText: "Stopped" })
    .waitFor();
  assert.equal(calls, 2);
  console.log(
    "Desktop IPC, HTTP chat, Unicode streaming and cancellation passed",
  );
} finally {
  if (page)
    await page
      .getByTitle("Close", { exact: true })
      .click({ timeout: 2500 })
      .catch(() => {});
  if (browser) await browser.close().catch(() => {});
  server.closeAllConnections();
  server.close();
  await delay(2000);
  if (app.exitCode === null) app.kill();
}

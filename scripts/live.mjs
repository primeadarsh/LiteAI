// Run against the installed build on a dedicated test profile. Uses real local inference.
import { chromium } from "playwright-core";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const exe = join(process.env.LOCALAPPDATA, "LiteAI", "liteai.exe"),
  dbPath = join(
    process.env.LOCALAPPDATA,
    "com.primeadarsh.liteai",
    "liteai.db",
  );
const mode = process.argv[2] || "test";
const prompt = "Explain why the sky is blue in three short sentences.";
const next =
  "Write a numbered list of 100 different study tips. One detailed sentence per line.";
const model = "qwen2.5:1.5b";
function state() {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return JSON.parse(
      db.prepare("SELECT data FROM state WHERE id='workspace'").get()?.data ||
        '{"list":[]}',
    );
  } finally {
    db.close();
  }
}
if (existsSync(dbPath))
  assert.ok(
    state().list.every((x) =>
      [prompt, next].some(
        (s) =>
          s.slice(0, 48) === x.title ||
          s.slice(0, 48).replace(/\s+\S*$/, "") + "…" === x.title,
      ),
    ),
    "Clean test profile required",
  );
assert.ok(existsSync(exe));
mkdirSync(".tools", { recursive: true });
mkdirSync("docs", { recursive: true });
async function launch(test) {
  const dir = mkdtempSync(resolve(".tools/live-")),
    start = performance.now();
  const proc = spawn(exe, [], {
    windowsHide: true,
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: dir,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=0",
    },
  });
  let page, browser;
  try {
    let port;
    for (let i = 0; i < 120 && !port; i++) {
      await delay(200);
      if (proc.exitCode !== null) throw Error("Exited " + proc.exitCode);
      for (const folder of [dir, join(dir, "EBWebView")]) {
        const file = join(folder, "DevToolsActivePort");
        if (existsSync(file))
          port = Number(readFileSync(file, "utf8").split("\n")[0]);
      }
    }
    assert.ok(port);
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    for (let i = 0; i < 60 && !page; i++) {
      await delay(200);
      page = browser
        .contexts()[0]
        ?.pages()
        .find((p) => p.url().includes("tauri.localhost"));
    }
    assert.ok(page);
    page.setDefaultTimeout(25000);
    await page.setViewportSize({ width: 1366, height: 768 });
    page.on("pageerror", (e) => console.log("UI error", e.message));
    page.on("dialog", async (d) => {
      if (/cloud|provider/i.test(d.message())) return d.dismiss();
      await d.accept();
    });
    await page.getByLabel("Message", { exact: true }).waitFor();
    console.log(
      "Visible composer via test harness",
      Math.round(performance.now() - start),
      "ms",
    );
    await delay(1200);
    if (await page.getByText("Get started", { exact: true }).isVisible()) {
      await page.screenshot({ path: "docs/onboarding.png" });
      await page.getByText("Get started", { exact: true }).click();
      await page.getByText("Graphics", { exact: true }).waitFor();
      console.log(
        "Graphics",
        await page
          .locator(".metric")
          .filter({ hasText: "Graphics" })
          .innerText(),
      );
      await page.getByTitle("Close dialog").click();
    }
    await test(page, proc.pid);
  } catch (e) {
    if (page) {
      console.log((await page.locator("body").innerText()).slice(-450));
      await page.screenshot({ path: ".tools/failure.png" }).catch(() => {});
    }
    throw e;
  } finally {
    if (page) {
      await page.keyboard.press("Escape").catch(() => {});
      await delay(200);
      await page
        .getByTitle("Close", { exact: true })
        .click({ timeout: 3000 })
        .catch(() => {});
    }
    await delay(1800);
    if (browser) await browser.close().catch(() => {});
    if (proc.exitCode === null) {
      await delay(2000);
      if (proc.exitCode === null) {
        proc.kill();
        console.log("Forced test window close");
      }
    }
  }
}
async function settings(page, label, on) {
  await page.getByTitle("Settings", { exact: true }).click();
  const box = page
    .locator("label")
    .filter({ hasText: label })
    .locator("input[type=checkbox]");
  await box.setChecked(on);
  await delay(400);
  await page.getByTitle("Close dialog").click();
}
async function send(page, text) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByTitle("Send", { exact: true }).click();
}
async function shot(page, name) {
  await page.mouse.move(950, 90);
  await page.evaluate(() => document.fonts.ready);
  await delay(500);
  assert.equal(await page.evaluate(() => innerWidth), 1366);
  await page.screenshot({ path: "docs/" + name + ".png" });
}
if (mode === "standard" || mode === "low")
  await launch((page) => settings(page, "Low memory ·", mode === "low"));
else if (mode === "ready") {
  await launch(async (page) => {
    await page.getByText("Connected", { exact: true }).waitFor();
    await page.getByTitle("Models", { exact: true }).click();
    await page
      .locator(".card")
      .filter({ hasText: model })
      .first()
      .getByText("Use model", { exact: true })
      .click();
    if (await page.getByText("Start chatting", { exact: true }).isVisible())
      await page.getByText("Start chatting", { exact: true }).click();
    await delay(800);
  });
  const v = state();
  assert.equal(v.c.model, model);
  assert.equal(v.c.ready, true);
  assert.equal(v.c.low, true);
  assert.equal(v.list.length, 0);
  await launch(async (page) => {
    await page.getByText("Connected", { exact: true }).waitFor();
    assert.equal(await page.locator("header .picker span").innerText(), model);
    await shot(page, "desktop");
    console.log(
      "Selected local Qwen and verified clean workspace after restart",
    );
  });
} else if (mode === "start")
  await launch(async (page) => {
    await page.getByTitle("Connection details").click();
    await page.getByText("Start Ollama", { exact: true }).click();
    await page.getByText(/Connected to Ollama/).waitFor();
    console.log("Engine startup passed");
  });
else if (mode === "clean")
  await launch(async (page) => {
    const v = state();
    if (v.list.length) {
      const d = new DatabaseSync(dbPath, { readOnly: true });
      const rows = d
        .prepare("SELECT body FROM messages WHERE position=0")
        .all();
      d.close();
      assert.equal(rows.length, v.list.length);
      assert.ok(rows.every((r) => [prompt, next].includes(r.body)));
      await page.getByTitle("Settings", { exact: true }).click();
      await page.getByText("Clear chats", { exact: true }).click();
      await delay(600);
      assert.equal(state().list.length, 0);
      await page.getByTitle("Close dialog").click();
    }
    await settings(page, "Offline mode ·", false);
    console.log("Removed only verified test chats");
  });
else if (mode === "compare")
  await launch(async (page) => {
    await page.getByTitle("Models", { exact: true }).click();
    await page.getByText("Compare models").click();
    await page.locator("dialog select").nth(0).selectOption("qwen2.5:1.5b");
    await page
      .locator("dialog select")
      .nth(1)
      .selectOption("qwen2.5-coder:1.5b");
    await page
      .getByPlaceholder("Question for both models")
      .fill("Write a single line of Python to print the number 17.");
    await page.getByText("Compare answers").click();
    await page.locator("dialog .card pre").nth(1).waitFor({ timeout: 120000 });
    const answers = await page.locator("dialog .card pre").allInnerTexts();
    assert.ok(answers.every((t) => t.includes("17")));
    console.log(
      "Compared two local models",
      await page.locator("dialog .card p").allInnerTexts(),
    );
    await shot(page, "compare");
  });
else if (mode === "document" || mode === "pdf")
  await launch(async (page) => {
    await page.keyboard.press("Control+k");
    await page.getByText("Temporary chat", { exact: true }).click();
    const filename = "liteai-test-739." + (mode === "pdf" ? "pdf" : "md");
    await page.locator("main").evaluate((el, filename) => {
      let content =
        "The observatory project has the unique project code LIME739.";
      if (filename.endsWith(".pdf")) {
        const stream = "BT /F1 12 Tf 40 720 Td (" + content + ") Tj ET";
        const parts = [
          "<< /Type /Catalog /Pages 2 0 R >>",
          "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
          "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
          "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
          "<< /Length " +
            stream.length +
            " >>\nstream\n" +
            stream +
            "\nendstream",
        ];
        let pdf = "%PDF-1.4\n";
        const offsets = parts.map((p, i) => {
          const n = pdf.length;
          pdf += i + 1 + " 0 obj\n" + p + "\nendobj\n";
          return n;
        });
        const xref = pdf.length;
        content =
          pdf +
          "xref\n0 6\n0000000000 65535 f \n" +
          offsets
            .map((n) => String(n).padStart(10, "0") + " 00000 n \n")
            .join("") +
          "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
          xref +
          "\n%%EOF";
      }
      const dt = new DataTransfer();
      dt.items.add(new File([content], filename));
      el.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
        }),
      );
    }, filename);
    await page.getByTitle("Detach").waitFor();
    await send(page, "Which code identifies the observatory project?");
    await page.getByTitle("Retry").waitFor({ timeout: 120000 });
    await page.getByText("Source excerpts").click();
    await page.locator(".reply p:not(.streaming)").first().waitFor();
    assert.match(
      await page.locator(".reply").evaluate((el) => {
        const copy = el.cloneNode(true);
        copy.querySelector("details")?.remove();
        return copy.textContent;
      }),
      /LIME739/i,
    );
    assert.match(await page.locator(".reply details").innerText(), /LIME739/);
    await shot(page, mode);
    await page.getByTitle("Documents", { exact: true }).click();
    const row = page.locator(".card").filter({ hasText: filename }).first();
    const count = await page
      .locator(".card")
      .filter({ hasText: filename })
      .count();
    for (let i = 0; i < count; i++) {
      await row.getByText("Delete index").click();
      await delay(700);
    }
    await row.waitFor({ state: "hidden" });
    console.log("Document drop, local retrieval, citation and removal passed");
  });
else {
  if (mode !== "restart")
    await launch(async (page, pid) => {
      await page.getByText("Connected", { exact: true }).waitFor();
      await page.getByText(model, { exact: true }).first().waitFor();
      if (await page.locator(".reply").count())
        await page.getByTitle("New chat", { exact: true }).click();
      await shot(page, "desktop");
      await page.getByTitle("Performance", { exact: true }).click();
      console.log("Machine", await page.locator(".metric").allInnerTexts());
      await shot(page, "performance");
      await page.getByTitle("Close dialog").click();
      await settings(page, "Offline mode ·", true);
      await page.context().setOffline(true);
      const start = performance.now();
      await send(page, prompt);
      await page.locator(".reply p").first().waitFor({ timeout: 120000 });
      const first = await page.locator(".reply p").first().innerText();
      console.log(
        "First output",
        Math.round(performance.now() - start),
        "ms",
        first.length,
        "characters",
      );
      await page.getByTitle("Retry").waitFor({ timeout: 120000 });
      await page.locator(".reply p:not(.streaming)").first().waitFor();
      const response = await page.locator(".reply p").allInnerTexts();
      console.log(
        "Completed",
        response.join(" "),
        await page.locator(".reply .actions").innerText(),
      );
      assert.ok(response.join(" ").length > first.length);
      assert.match(response.join(" "), /light|scatter/i);
      await shot(page, "chat");
      await page.getByTitle("New chat", { exact: true }).click();
      await send(page, next);
      await page
        .locator(".reply")
        .filter({ hasText: /Generating/ })
        .waitFor({ timeout: 90000 });
      const sample = promisify(execFile)(
        "powershell.exe",
        ["-NoProfile", "-File", "scripts/sample.ps1", "-Root", String(pid)],
        { windowsHide: true },
      );
      const input = page.getByLabel("Message", { exact: true }),
        t = performance.now();
      await input.fill("Draft during streaming");
      assert.equal(await input.inputValue(), "Draft during streaming");
      console.log(
        "Draft fill and verify",
        Math.round(performance.now() - t),
        "ms",
      );
      console.log("Inference memory", (await sample).stdout);
      await page.waitForFunction(
        () => {
          const e = document.querySelector(".scroll");
          return e && e.scrollHeight > e.clientHeight + 180;
        },
        null,
        { timeout: 90000 },
      );
      await page.locator(".scroll").evaluate((e) => {
        e.scrollTop = 0;
      });
      await delay(1100);
      assert.ok(
        await page.locator(".scroll").evaluate((e) => e.scrollTop < 10),
      );
      await page.getByText("Jump to latest").click();
      await delay(150);
      assert.ok(
        await page
          .locator(".scroll")
          .evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight < 120),
      );
      await page.getByTitle("Stop", { exact: true }).click();
      await page
        .locator(".reply .actions")
        .filter({ hasText: "Stopped" })
        .waitFor();
      assert.ok((await page.locator(".reply").innerText()).length > 80);
      console.log(
        "Offline chat, streaming, draft input, scroll and cancellation passed",
      );
      await page.context().setOffline(false);
    });
  assert.ok(state().list.length >= 2);
  await launch(async (page) => {
    await page
      .locator(".reply .actions")
      .filter({ hasText: "Stopped" })
      .waitFor();
    assert.equal(
      await page.getByLabel("Message", { exact: true }).inputValue(),
      "Draft during streaming",
    );
    await page
      .locator("nav button")
      .filter({ hasText: prompt.slice(0, 28) })
      .first()
      .click();
    await page
      .locator(".reply p")
      .filter({ hasText: /light|scatter/i })
      .first()
      .waitFor();
    console.log(
      "Restart, interrupted response, draft and lazy retrieval passed",
    );
    await settings(page, "Offline mode ·", false);
  });
}

// The extension in a real browser, on stand-ins for the chat sites with the editors those sites use.
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test as base } from "@playwright/test";
import { build } from "esbuild";
import { buildExtension } from "../../scripts/build-extension.mjs";

const KEY = "test_" + "k3y".repeat(12);
const MESSY = "hey can you like make me a script that renames my photos by date pls";
const CLEAN = "Write a script that renames photos by date.\n\n- It must not delete anything.\n- <b>Test</b> it first.";
const REPLY = `<prompt>\n${CLEAN}\n</prompt>\n<changes>\n- Removed filler.\n</changes>\n<questions>\n{"q": "Which language?", "options": ["Python", "PowerShell"]}\n</questions>`;
const flat = (s) => s.replace(/\s+/g, " ").trim();

const test = base.extend({
  editors: [async ({}, use) => {
    const { outputFiles } = await build({ entryPoints: ["tests/browser/editors.js"], bundle: true, write: false, format: "iife" });
    await use(outputFiles[0].text);
  }, { scope: "worker" }],
  closed: [false, { option: true }],
  extra: ["", { option: true }], // code added to the part that runs in the page
  ext: async ({ editors, closed, extra }, use) => {
    const dir = mkdtempSync(join(tmpdir(), "promtsal-"));
    const path = buildExtension(join(dir, "ext"));
    if (extra) appendFileSync(join(path, "content.js"), extra);
    if (!closed) { // Playwright cannot look into a closed shadow root either
      const f = join(path, "content.js"), src = readFileSync(f, "utf8");
      expect(src).toContain('mode: "closed"');
      writeFileSync(f, src.replace('mode: "closed"', 'mode: "open"'));
    }
    const context = await chromium.launchPersistentContext(join(dir, "profile"), {
      channel: "chromium", headless: true, locale: "en-US", viewport: { width: 1000, height: 760 },
      args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`, "--lang=en-US"],
    });
    await context.route(/^https:\/\/(chatgpt\.com|claude\.ai|gemini\.google\.com|plain\.example)\//, (route) => route.fulfill({
      contentType: "text/html",
      // As strict as it gets: the extension must not depend on what the page allows. (Quill itself needs innerHTML.)
      headers: { "content-security-policy": "default-src 'none'; script-src 'nonce-t'; style-src 'unsafe-inline'" +
        (route.request().url().includes("gemini") ? "" : "; require-trusted-types-for 'script'; trusted-types 'none'") },
      body: `<!doctype html><html lang="en"><title>Chat</title><main><h1>Chat</h1><p id="story">${MESSY}</p></main>
<div id="box" aria-label="Message" style="position:fixed;left:200px;right:200px;bottom:40px;min-height:50px;border:1px solid #888;white-space:pre-wrap"></div><script nonce="t">${editors.replace(/<\/script/gi, "<\\/script")}</script>`,
    }));
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const fake = (o = {}) => worker.evaluate(({ reply, status, body, slow }) => {
      globalThis.sent = [];
      globalThis.fetch = async (url, init) => {
        const call = { url, headers: init.headers, body: init.body, aborted: false };
        globalThis.sent.push(call);
        if (slow) await new Promise((_, no) => init.signal.addEventListener("abort", () => { call.aborted = true; no(new DOMException("", "AbortError")); }));
        return new Response(body || "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] }, finishReason: "STOP" }] }) + "\n\n", { status: status || 200 });
      };
    }, { reply: REPLY, ...o });
    await fake();
    const id = new URL(worker.url()).host;
    await use({
      context, worker, fake, id,
      sent: () => worker.evaluate(() => globalThis.sent),
      setKey: () => worker.evaluate((key) => chrome.storage.session.set({ key }), KEY),
      async chat(host, text = MESSY) {
        const page = await context.newPage();
        await page.goto(`https://${host}/`);
        const editor = page.locator("#box [contenteditable], #box textarea").first();
        await editor.click();
        if (text) await page.keyboard.type(text);
        return { page, editor, pill: page.getByRole("button", { name: "Fix prompt" }), panel: page.getByRole("dialog", { name: "Promtsal" }) };
      },
      /** What the menu entry and the shortcut do, minus the click Playwright cannot make. */
      open: () => worker.evaluate(async () => {
        // Without the "tabs" permission the extension cannot see addresses, so every tab is asked.
        for (const tab of await chrome.tabs.query({})) await chrome.tabs.sendMessage(tab.id, { type: "open" }).catch(() => {});
      }),
    });
    await context.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  },
});

for (const host of ["chatgpt.com", "claude.ai", "gemini.google.com"]) {
  test(`${host}: fixes the prompt in the box, and only after a yes`, async ({ ext }) => {
    await ext.setKey();
    const { page, editor, pill, panel } = await ext.chat(host);
    expect(await ext.sent()).toEqual([]);
    await pill.click();
    await expect(panel.getByRole("status")).toContainText("Ready");
    await expect(panel.getByRole("textbox", { name: /Fixed prompt/ })).toHaveValue(CLEAN);
    await expect(panel.locator("li")).toHaveText("Removed filler.");
    expect(await page.evaluate(() => window.model())).toBe(MESSY);
    const [call] = await ext.sent();
    expect(call.headers["x-goog-api-key"]).toBe(KEY);
    expect(call.body).toContain(MESSY);
    expect(call.body).toContain("TARGET: CHAT ASSISTANT");

    await page.waitForTimeout(1100); // editors undo quick changes together; a real model takes longer than this fake
    await panel.getByRole("button", { name: "Use it" }).click();
    await expect(panel).toBeHidden();
    await expect(editor).toBeFocused();
    // The site's own editor has the new text and nothing of the old one, line by line.
    const list = host === "gemini.google.com"; // its box makes a real list of the "- " lines
    const lines = CLEAN.split("\n").filter(Boolean);
    expect((await page.evaluate(() => window.model())).split("\n").filter(Boolean)).toEqual(list ? lines.map((l) => l.replace(/^- /, "")) : lines);
    await expect(editor.locator("li")).toHaveCount(list ? 2 : 0);
    await expect(editor.locator("b")).toHaveCount(0);
    await page.keyboard.press("Control+z");
    expect(flat(await page.evaluate(() => window.model()))).toBe(MESSY);
    await expect(pill).toBeVisible();
  });
}

test("answers go back to the model and the prompt is written again", async ({ ext }) => {
  await ext.setKey();
  const { pill, panel } = await ext.chat("claude.ai");
  await pill.click();
  const apply = panel.getByRole("button", { name: "Update with my answers" });
  await expect(apply).toBeDisabled();
  await panel.getByRole("button", { name: "PowerShell" }).click();
  await expect(panel.getByRole("textbox", { name: "Which language?" })).toHaveValue("PowerShell");
  await apply.click();
  await expect(panel.getByRole("status")).toContainText("Ready");
  const sent = await ext.sent();
  expect(sent).toHaveLength(2);
  expect(JSON.parse(sent[1].body).contents[0].parts[0].text).toContain("Which language? → PowerShell");
  expect(sent[1].body).toContain("PREVIOUS VERSION");
});

test("the other mode, copying and closing with Escape", async ({ ext }) => {
  await ext.setKey();
  await ext.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://claude.ai" }).catch(() => {});
  const { page, editor, pill, panel } = await ext.chat("claude.ai");
  await pill.click();
  await expect(panel.getByRole("button", { name: "Strengthen" })).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Clean up" }).click();
  await expect(panel.getByRole("status")).toContainText("Ready");
  const sent = await ext.sent();
  expect(sent.at(-1).body).toContain("MODE: CLEAN UP");
  await panel.getByRole("textbox", { name: /Fixed prompt/ }).focus();
  await page.keyboard.type("x");
  expect(await page.evaluate(() => window.keys)).toEqual([]); // the site does not see what is typed in the panel
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(editor).toBeFocused();
  expect(await page.evaluate(() => window.model())).toBe(MESSY);
});

test("closing the panel stops the model", async ({ ext }) => {
  await ext.setKey();
  await ext.fake({ slow: true });
  const { pill, panel } = await ext.chat("claude.ai");
  await pill.click();
  await expect.poll(async () => (await ext.sent()).length).toBe(1);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect.poll(async () => (await ext.sent())[0].aborted).toBe(true);
});

test("text typed in the meantime is not overwritten without asking", async ({ ext }) => {
  await ext.setKey();
  const { page, editor, pill, panel } = await ext.chat("claude.ai");
  await pill.click();
  await expect(panel.getByRole("status")).toContainText("Ready");
  await editor.click();
  await page.keyboard.type(" NEW");
  const use = panel.getByRole("button", { name: "Use it" });
  await use.click();
  await expect(panel.getByRole("status")).toContainText("has changed");
  expect(await page.evaluate(() => window.model())).toContain("NEW");
  await use.click();
  await expect(panel).toBeHidden();
  expect(flat(await page.evaluate(() => window.model()))).toBe(flat(CLEAN));
});

test("without a key it says what is missing and opens the settings", async ({ ext }) => {
  const { pill, panel } = await ext.chat("claude.ai");
  await pill.click();
  await expect(panel.getByRole("status")).toContainText("needs a Gemini key");
  expect(await ext.sent()).toEqual([]);
  for (const p of ext.context.pages()) if (p.url().startsWith("chrome-extension:")) await p.close(); // opened by the installation
  const [settings] = await Promise.all([ext.context.waitForEvent("page"), panel.getByRole("button", { name: "Open settings" }).click()]);
  await expect(settings).toHaveURL(`chrome-extension://${ext.id}/options.html`);
});

test("on other sites there is no button until it is asked for", async ({ ext }) => {
  await ext.setKey();
  const { page, pill } = await ext.chat("plain.example");
  await page.waitForTimeout(500);
  await expect(pill).toHaveCount(0);
  await expect(page.locator("#promtsal-extension")).toHaveCount(0);
});

test.describe("closed", () => {
  test.use({ closed: true });
  test("the page cannot read the panel, press its buttons or reach the key", async ({ ext }) => {
    await ext.setKey();
    const { page, editor } = await ext.chat("claude.ai");
    const r = await editor.boundingBox();
    await page.mouse.click(r.x + r.width - 30, r.y - 24); // the button, seen but not reachable from the page
    await expect.poll(async () => (await ext.sent()).length).toBe(1);
    const seen = await page.evaluate(() => {
      const host = document.getElementById("promtsal-extension");
      host.click();
      host.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
      return { shadow: host.shadowRoot, html: document.documentElement.outerHTML, runtime: typeof globalThis.chrome?.runtime?.connect, loaded: globalThis.promtsalLoaded };
    });
    expect(seen.shadow).toBeNull();
    expect(seen.html).not.toContain("Removed filler");
    expect(seen.html).not.toContain(KEY);
    expect(seen.runtime).toBe("undefined");
    expect(seen.loaded).toBeUndefined();
    expect(await ext.sent()).toHaveLength(1);
  });
});

test.describe("a curious page part", () => {
  test.use({ extra: `
    for (const area of ["local", "session"]) chrome.storage[area].get(null).then((x) => "read " + JSON.stringify(x), (e) => "refused: " + e.message)
      .then((r) => { document.documentElement.dataset[area] = r; });` });
  test("cannot read the stored key", async ({ ext }) => {
    await ext.worker.evaluate((key) => Promise.all([chrome.storage.local.set({ key }), chrome.storage.session.set({ key })]), KEY);
    const { page } = await ext.chat("claude.ai", "");
    for (const area of ["local", "session"]) await expect(page.locator("html")).toHaveAttribute("data-" + area, /^refused/);
  });
});

const HOSTILE = '<img src=x onerror="window.owned=1"><script>window.owned=1</script>';

test("a hostile answer stays text, in the panel and in the box", async ({ ext }) => {
  await ext.setKey();
  await ext.fake({ reply: `<prompt>\nHello ${HOSTILE}\n</prompt>\n<changes>\n- ${HOSTILE}\n</changes>\n<questions>\n${JSON.stringify({ q: HOSTILE, options: [HOSTILE] })}\n</questions>` });
  for (const host of ["claude.ai", "gemini.google.com"]) {
    const { page, editor, panel } = await ext.chat(host);
    await ext.open();
    await expect(panel.getByRole("status")).toContainText("Ready");
    await expect(panel.locator("img, script")).toHaveCount(0);
    await expect(panel.locator("li")).toHaveText(HOSTILE);
    await panel.getByRole("button", { name: "Use it" }).click();
    await expect(panel).toBeHidden();
    await expect(editor.locator("img, script")).toHaveCount(0);
    expect(await page.evaluate(() => window.model())).toContain(HOSTILE);
    expect(await page.evaluate(() => window.owned)).toBeUndefined();
    await page.close();
  }
});

test("an error message that names the key is masked", async ({ ext }) => {
  await ext.setKey();
  await ext.fake({ status: 418, body: JSON.stringify({ error: { message: `Consumer 'api_key:${KEY}' ${HOSTILE}` } }) });
  const { pill, panel } = await ext.chat("claude.ai");
  await pill.click();
  await expect(panel.getByRole("status")).toContainText("api_key:•••");
  await expect(panel).not.toContainText(KEY);
  await expect(panel.locator("img, script")).toHaveCount(0);
});

test("the key goes to one host, in one header; other sites get no access without a click", async ({ ext }) => {
  await ext.setKey();
  const { panel, pill } = await ext.chat("chatgpt.com");
  await pill.click();
  await expect(panel.getByRole("status")).toContainText("Ready");
  for (const call of await ext.sent()) {
    expect(new URL(call.url).origin).toBe("https://generativelanguage.googleapis.com");
    expect(call.url + call.body).not.toContain(KEY);
  }
  await ext.chat("plain.example");
  const got = await ext.worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    return chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.title }).then(() => "read", (e) => e.message);
  });
  expect(got).toContain("Cannot access contents");
});

test("nonsense from a hijacked page part is refused or cut to size", async ({ ext }) => {
  await ext.setKey();
  const page = await ext.context.newPage();
  await page.goto(`chrome-extension://${ext.id}/options.html`);
  const ask = (m) => page.evaluate((msg) => new Promise((done) => {
    const port = chrome.runtime.connect({ name: "fix" }), got = [];
    port.onMessage.addListener((x) => { got.push(x); if (x.type === "done" || x.type === "error") { port.disconnect(); done(got); } });
    port.postMessage(msg);
  }), m);
  expect((await ask({ type: "run", text: { a: 1 } })).at(-1).code).toBe("empty");
  expect((await ask({ type: "run", text: "x".repeat(40001) })).at(-1).code).toBe("prompt_too_large");
  expect(await ext.sent()).toEqual([]);
  const got = await ask({ type: "run", text: "hi there", mode: "__proto__", model: "../../evil", prev: 5, answered: [null, 7, { q: "a", a: {} }, { q: "Q".repeat(900), a: "yes" }] });
  expect(got.at(-1).type).toBe("done");
  expect(JSON.stringify(got)).not.toContain(KEY);
  const [call] = await ext.sent();
  expect(call.url).not.toContain("evil");
  expect(call.body).toContain("Q".repeat(500) + " → yes");
  expect(call.body).not.toContain("Q".repeat(501));
});

test("a selection in the box: only that part is replaced", async ({ ext }) => {
  await ext.setKey();
  await ext.fake({ reply: "<prompt>\nrenames my photos\n</prompt>" });
  for (const host of ["claude.ai", "gemini.google.com", "chatgpt.com"]) {
    const { page, panel } = await ext.chat(host, "Keep this. like renames my photos");
    for (let i = 0; i < "like renames my photos".length; i++) await page.keyboard.press("Shift+ArrowLeft");
    await ext.open();
    await expect(panel.getByRole("status")).toContainText("Ready");
    expect((await ext.sent()).at(-1).body).not.toContain("Keep this");
    await panel.getByRole("button", { name: "Use it" }).click();
    await expect(panel).toBeHidden();
    expect(flat(await page.evaluate(() => window.model()))).toBe("Keep this. renames my photos");
    await page.close();
  }
});

test("selected text that cannot be edited can be copied, not replaced", async ({ ext }) => {
  await ext.setKey();
  const { page, panel } = await ext.chat("claude.ai", "");
  await page.locator("#story").selectText();
  await ext.open();
  await expect(panel.getByRole("status")).toContainText("Ready");
  await expect(panel.getByRole("button", { name: "Use it" })).toBeHidden();
  await expect(panel.getByRole("button", { name: "Copy" })).toBeEnabled();
  expect((await ext.sent())[0].body).toContain(MESSY);
});

test("settings: the key is tested, kept for the session, remembered on request and deleted", async ({ ext }) => {
  const page = await ext.context.newPage();
  await page.addInitScript(() => {
    globalThis.fetch = async (url, init) => {
      globalThis.asked = [url, init.headers["x-goog-api-key"]];
      return new Response(JSON.stringify({ models: [] }));
    };
  });
  await page.goto(`chrome-extension://${ext.id}/options.html`);
  await expect(page.locator("body[data-ready]")).toHaveCount(1);
  const stores = () => ext.worker.evaluate(async () => [(await chrome.storage.session.get("key")).key, (await chrome.storage.local.get("key")).key]);
  await page.getByLabel("API key", { exact: true }).fill("not a key");
  await page.getByRole("button", { name: "Save and test" }).click();
  await expect(page.locator("#keyStatus")).toContainText("doesn't look like");
  expect(await stores()).toEqual([undefined, undefined]);
  await page.getByLabel("API key", { exact: true }).fill(KEY);
  await page.getByRole("button", { name: "Save and test" }).click();
  await expect(page.locator("#keyStatus")).toContainText("The key works");
  expect(await page.evaluate(() => globalThis.asked[1])).toBe(KEY);
  expect(await page.evaluate(() => globalThis.asked[0])).not.toContain(KEY);
  await expect(page.locator("#key")).toHaveValue("");
  expect(await stores()).toEqual([KEY, undefined]);
  await page.getByLabel(/Remember on this device/).check();
  await expect.poll(stores).toEqual([undefined, KEY]);
  await page.getByRole("button", { name: "Delete key" }).click();
  await expect(page.locator("#keyStatus")).toContainText("deleted");
  expect(await stores()).toEqual([undefined, undefined]);
});

for (const colorScheme of ["light", "dark"]) {
  test(`axe: the panel and the settings, ${colorScheme}`, async ({ ext }) => {
    await ext.setKey();
    const { page, pill, panel } = await ext.chat("claude.ai");
    await page.emulateMedia({ colorScheme });
    await pill.click();
    await expect(panel.getByRole("status")).toContainText("Ready");
    // axe cannot be injected as a script under this page's rules, so it is evaluated directly.
    const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
    const problems = await page.evaluate(`(async () => { ${axe}; const r = await window.axe.run("#promtsal-extension"); return r.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target).join()); })()`);
    expect(problems).toEqual([]);
    const settings = await ext.context.newPage();
    await settings.emulateMedia({ colorScheme });
    await settings.goto(`chrome-extension://${ext.id}/options.html`);
    await expect(settings.locator("body[data-ready]")).toHaveCount(1);
    const own = await settings.evaluate(`(async () => { ${axe}; const r = await window.axe.run(); return r.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target).join()); })()`);
    expect(own).toEqual([]);
  });
}

// The model built into Chrome, faked: the real one is a 4 GB download.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const REPLY = `<prompt>
Write a script that renames photos.
</prompt>
<changes>
- Removed filler.
</changes>
<questions></questions>`;

/** state: what Chrome answers; null removes the API. Everything the page asks for ends up in window.calls. */
async function open(page, { state = "available", ai = "device", ui = "en", reply = REPLY, contextWindow = 9216 } = {}) {
  await page.route("https://**", (route) => { throw new Error("no network expected: " + route.request().url()); });
  await page.addInitScript(({ state, ai, ui, reply, contextWindow }) => {
    if (ai) localStorage.setItem("promtsal:ai", JSON.stringify(ai));
    localStorage.setItem("promtsal:ui", JSON.stringify(ui));
    window.calls = [];
    window.model = state;
    if (state === null) { delete window.LanguageModel; return; }
    window.LanguageModel = {
      availability: async () => window.model,
      create: async (o) => {
        window.calls.push({ in: o.expectedInputs[0].languages, out: o.expectedOutputs[0].languages, system: o.initialPrompts?.[0].content });
        if (o.monitor) {
          const m = new EventTarget();
          o.monitor(m);
          m.dispatchEvent(Object.assign(new Event("downloadprogress"), { loaded: 0.5 }));
          await new Promise((resolve, reject) => { window.finish = resolve; window.breakOff = () => reject(new DOMException("", "NetworkError")); });
          window.model = "available";
        }
        return {
          contextUsage: 900, contextWindow,
          measureContextUsage: async (s) => Math.ceil(s.length / 4),
          promptStreaming: () => new ReadableStream({ start(c) { for (const x of reply.match(/[\s\S]{1,20}/g)) c.enqueue(x); c.close(); } }),
          destroy() { window.calls.push("destroyed"); },
        };
      },
    };
  }, { state, ai, ui, reply, contextWindow });
  await page.goto("./");
}
const calls = (page) => page.evaluate(() => window.calls);

test("fixes a prompt without a key and without the network", async ({ page }) => {
  await open(page);
  await page.fill("#src", "please make me a script that like renames my photos");
  await expect(page.locator("#estimate")).toContainText("free, runs on this computer");
  await page.click("#runBtn");
  await expect(page.locator("#out")).toHaveText("Write a script that renames photos.");
  await expect(page.locator("#stats")).toContainText("Chrome · this computer");
  const [call, end] = await calls(page);
  expect(call).toMatchObject({ in: ["en"], out: ["en"] });
  expect(call.system).toContain("MODE: CLEAN UP");
  expect(end).toBe("destroyed");
  await page.reload();
  await expect(page.locator("#stats")).toContainText("Chrome · this computer");
});

test("names the languages of the text and of the notes", async ({ page }) => {
  await open(page, { ui: "tr" });
  await page.fill("#src", "ich brauche ein skript das alle fotos in meinem ordner umbenennt");
  await page.click("#runBtn");
  await expect(page.locator("#out")).toHaveText("Write a script that renames photos.");
  const [call] = await calls(page);
  expect(call).toMatchObject({ in: ["en", "de"], out: ["de"] });
  expect(call.system).toContain("Write <changes> and <questions> in German.");
});

test("Turkish text is not sent to a model that does not know it", async ({ page }) => {
  await open(page);
  await page.fill("#src", "bana fotoğrafları tarihe göre adlandıran bir script yap");
  await page.click("#runBtn");
  await expect(page.locator("#status")).toContainText("For Turkish, choose Gemini");
  expect(await calls(page)).toEqual([]);
});

test("the download starts only from its own button and reports when it is done", async ({ page }) => {
  await open(page, { state: "downloadable" });
  await page.fill("#src", "please make me a script that like renames my photos");
  await expect(page.locator("#provBtn")).toHaveText("Set up Chrome's AI");
  await page.click("#runBtn");
  await expect(page.locator("#setDlg")).toBeVisible();
  await expect(page.locator("#deviceStatus")).toContainText("about 4 GB");
  await expect(page.locator("#keyInput")).toBeHidden();
  expect(await calls(page)).toEqual([]);

  await page.click("#deviceGet");
  await expect(page.getByRole("progressbar", { name: "Downloading the model" })).toHaveJSProperty("value", 0.5);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.evaluate(() => window.finish());
  await expect(page.locator("#deviceStatus")).toHaveText("Ready to use.");
  await expect(page.locator("#deviceBar")).toBeHidden();
  await expect(page.locator("#deviceGet")).toBeHidden();
  await expect(page.locator("#provBtn")).toHaveText("Chrome · this computer");
});

test("a broken download can be tried again", async ({ page }) => {
  await open(page, { state: "downloadable" });
  await page.click("#provBtn");
  await page.click("#deviceGet");
  await page.evaluate(() => window.breakOff());
  await expect(page.locator("#deviceStatus")).toContainText("didn't finish");
  await expect(page.locator("#deviceGet")).toBeVisible();
});

test("a text that leaves no room for the answer is refused", async ({ page }) => {
  await open(page, { contextWindow: 1000 });
  await page.fill("#src", "please rename the photos in my folder. ".repeat(20));
  await page.click("#runBtn");
  await expect(page.locator("#status")).toContainText("too long");
});

test("a browser without the model says so, and Gemini is one click away", async ({ page }) => {
  await open(page, { state: null, ai: null });
  await page.click("#setBtn");
  await expect(page.locator("#keyInput")).toBeVisible();
  await page.getByRole("radio", { name: "This computer" }).click();
  await expect(page.locator("#deviceStatus")).toContainText("Chrome 148");
  await expect(page.locator("#deviceGet")).toBeHidden();
  await page.getByRole("radio", { name: "Gemini" }).click();
  await expect(page.locator("#keyInput")).toBeVisible();
  await expect(page.locator("#deviceBox")).toBeHidden();
});

test("strengthening is left to Gemini, and the choice is remembered", async ({ page }) => {
  await open(page, { ai: null });
  const boost = page.getByRole("radio", { name: "Strengthen" });
  await expect(boost).toBeChecked();
  await page.click("#setBtn");
  await page.getByRole("radio", { name: "This computer" }).click();
  await page.click("#setDlg [data-close]");
  await expect(boost).toBeDisabled();
  await expect(page.getByRole("radio", { name: "Clean up" })).toBeChecked();
  await expect(page.locator("#modeHint")).toContainText("invents missing details");
  await page.fill("#src", "please make me a script that like renames my photos");
  await page.click("#runBtn");
  await expect(page.locator("#stats")).toContainText("Clean up");
  await expect(page.locator("#cmpBtn")).toBeHidden();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.click("#setBtn");
  await page.getByRole("radio", { name: "Gemini" }).click();
  await page.click("#setDlg [data-close]");
  await expect(boost).toBeChecked();
  await expect(boost).toBeEnabled();
  await expect(page.locator("#cmpBtn")).toBeVisible();
});

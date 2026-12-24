// Accessibility in a real browser: npm run test:browser
// The Gemini API is always faked here; no key and no network are needed.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const REPLY = `<prompt>
Write a script that renames photos.
</prompt>
<changes>
- Removed filler.
</changes>
<questions>
{"q": "Which language?", "options": ["Python", "PowerShell"]}
{"q": "Which folder?"}
</questions>`;

const entry = (i) => ({
  id: "h" + i, ts: Date.UTC(2026, 11, 20 - i), input: `please make thing number ${i}`, prompt: `Make thing ${i}.`,
  mode: i % 2 ? "clean" : "boost", target: "general", lang: "same", changes: ["Removed filler."],
  questions: [{ q: "Which one?", options: ["A", "B"], answer: "" }], answered: [], provider: "gemini", model: "gemini-3.8-flash",
  usage: { input: 10, output: 20, thinking: 3 },
});

async function open(page, { key = false, history = 0, ui } = {}) {
  await page.route("https://generativelanguage.googleapis.com/**", (route) => route.fulfill({
    status: 200,
    headers: { "access-control-allow-origin": "*", "content-type": "text/event-stream" },
    body: "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY }] }, finishReason: "STOP" }] }) + "\n\n",
  }));
  await page.addInitScript(({ key, list, ui }) => {
    if (key) sessionStorage.setItem("promtsal:key", "test_" + "x".repeat(34));
    if (list.length) localStorage.setItem("promtsal:history", JSON.stringify(list));
    if (ui) localStorage.setItem("promtsal:ui", JSON.stringify(ui));
  }, { key, list: Array.from({ length: history }, (_, i) => entry(i)), ui });
  await page.goto("./");
}

const SCREENS = {
  main: async () => {},
  "changes and history": async (page) => {
    await page.click("#diffTab");
    await page.click("#histBtn");
  },
  settings: (page) => page.click("#setBtn"),
  templates: (page) => page.click("#tplBtn"),
};
for (const colorScheme of ["light", "dark"]) {
  for (const [size, viewport] of Object.entries({ desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 800 } })) {
    test.describe(`axe, ${colorScheme}, ${size}`, () => {
      test.use({ colorScheme, viewport });
      for (const [name, show] of Object.entries(SCREENS)) {
        test(name, async ({ page }) => {
          await open(page, { history: 5 });
          await show(page);
          const { violations } = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
          expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
        });
      }
    });
  }
}

for (const ui of ["tr", "en", "de", "es"]) {
  test(`${ui}: nothing sticks out on a 320 px screen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, { ui, history: 5 });
    await page.click("#histBtn");
    const out = await page.evaluate(() => [...document.querySelectorAll("body *:not(.sr-only)")]
      .filter((n) => n.getClientRects().length && n.getBoundingClientRect().right > innerWidth)
      .map((n) => n.id || n.className || n.tagName));
    expect(out).toEqual([]);
  });
}

test("a group of options is one Tab stop and the arrow keys choose", async ({ page }) => {
  await open(page);
  const group = page.getByRole("radiogroup", { name: "Target" });
  await expect(group.locator('button[tabindex="0"]')).toHaveCount(1);
  await group.getByRole("radio", { name: "General" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: "Chat AI" })).toBeFocused();
  await expect(group.getByRole("radio", { name: "Chat AI" })).toBeChecked();
  await page.keyboard.press("End");
  await expect(group.getByRole("radio", { name: "Music" })).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: "General" })).toBeFocused();
});

test("the arrow keys switch the result tabs and skip the hidden one", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Prompt" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Changes" })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Changes" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Prompt" })).toBeFocused();
});

test("a finished prompt is announced and takes the focus", async ({ page }) => {
  await open(page, { key: true });
  await page.locator("#runBtn").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#live")).toHaveText("Your prompt is ready. Questions for you: 2");
  await expect(page.locator("#out")).toBeFocused();
  await expect(page.locator("#out")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("group", { name: "Which language?" }).getByRole("button")).toHaveCount(2);
});

test("running from the input box leaves the focus there", async ({ page }) => {
  await open(page, { key: true });
  await page.locator("#src").focus();
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("#live")).toContainText("ready");
  await expect(page.locator("#src")).toBeFocused();
});

test("a failed run gives the focus back to the button", async ({ page }) => {
  await open(page, { key: true });
  await page.route("https://generativelanguage.googleapis.com/**", (route) => route.abort());
  await page.locator("#runBtn").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#status")).toContainText("Couldn't connect");
  await expect(page.locator("#runBtn")).toBeFocused();
});

test("deleting history entries moves the focus on instead of losing it", async ({ page }) => {
  await open(page, { history: 2 });
  await page.click("#histBtn");
  await expect(page.locator("#hist")).toBeFocused();
  await page.getByRole("button", { name: "Delete this entry: please make thing number 0" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Delete this entry: please make thing number 1" })).toBeFocused();
  await expect(page.locator("#live")).toHaveText("Deleted.");
  await page.keyboard.press("Enter");
  await expect(page.locator("#hist")).toBeFocused();
});

test("changes are named in the interface language", async ({ page }) => {
  await open(page, { ui: "de" });
  await page.click("#diffTab");
  await expect(page.locator("#out del").first()).toHaveAttribute("data-label", "entfernt");
  const label = await page.locator("#out ins").first().evaluate((n) => getComputedStyle(n, "::before").content);
  expect(label).toContain("hinzugefügt");
});

test("the chosen option is visible in Windows contrast themes", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page);
  const bg = (sel) => page.locator(sel).evaluate((n) => getComputedStyle(n).backgroundColor);
  expect(await bg('[data-key="mode"] [aria-checked="true"]')).not.toBe(await bg('[data-key="mode"] [aria-checked="false"]'));
});

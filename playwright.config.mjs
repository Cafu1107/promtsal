import { defineConfig } from "@playwright/test";

// PROMTSAL_URL=https://cankaragoz11.github.io/promtsal/ runs the same tests against the live site.
const live = process.env.PROMTSAL_URL;

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL: live || "http://127.0.0.1:4173/", locale: "en-US" },
  webServer: live ? undefined : { command: "node tests/browser/serve.mjs", url: "http://127.0.0.1:4173/", reuseExistingServer: !process.env.CI },
});

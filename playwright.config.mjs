import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173/", locale: "en-US" },
  webServer: { command: "node tests/browser/serve.mjs", url: "http://127.0.0.1:4173/", reuseExistingServer: !process.env.CI },
});

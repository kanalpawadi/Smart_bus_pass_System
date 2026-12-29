import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  workers: 1, // the tests share one database
  use: {
    baseURL: "http://localhost:5173",
    // Windows already has Edge. Elsewhere, run "npx playwright install chromium" once.
    channel: process.platform === "win32" ? "msedge" : undefined,
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "npm run start -w local-backend -- --memory", cwd: "../..", url: "http://127.0.0.1:54321/checkout.js", reuseExistingServer: false },
    { command: "npm run dev:demo", url: "http://localhost:5173", reuseExistingServer: false },
  ],
});

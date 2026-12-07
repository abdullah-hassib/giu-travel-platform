import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://localhost:3101", trace: "off", screenshot: "off", video: "off" },
  webServer: [
    { command: "node tests/fixture-backend.mjs", url: "http://127.0.0.1:4310/api/health/live", reuseExistingServer: false, timeout: 15_000 },
    { command: "node tests/fixture-next.mjs", url: "http://localhost:3101", reuseExistingServer: false, timeout: 180_000 },
  ],
  projects: [
    { name: "contracts", testMatch: "*.contract.spec.ts" },
    { name: "chromium", testMatch: "*.browser.spec.ts", use: { ...devices["Desktop Chrome"] } },
  ],
});

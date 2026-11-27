// End-to-end tests: Playwright starts the local relay and the Vite dev server by itself.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // The tests share one relay, so run them one after another.
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      // A relay just for tests, on its own port, where an empty room closes after 8 s
      // (instead of 10 minutes) so the room-expiry test doesn't take forever.
      command: "npm --prefix relay run dev -- --port 8788 --var ROOM_IDLE_MS:8000",
      url: "http://localhost:8788/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { WRANGLER_SEND_METRICS: "false" },
    },
    {
      command: "npx vite --port 5173 --strictPort",
      url: "http://localhost:5173/host.html",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});

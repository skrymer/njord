import { defineConfig, devices } from "@playwright/test"

// Keys each run's rows, so they are its own on any database. The workers inherit it.
process.env.SMOKE_RUN ??= String(Date.now())

// Playwright hides a headless Chromium's scrollbars, which would make a page that scrolls wider here
// than in a user's browser.
const CHROMIUM = {
  ...devices["Desktop Chrome"],
  launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
}

// The real-stack smokes: the app in a browser against the backend run from source under the dev
// profile, on an empty database that is deleted after the run. Nothing is mocked.
export default defineConfig({
  testDir: "./e2e/smoke",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: "http://localhost:5173", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: CHROMIUM }],
  webServer: [
    {
      command: "sh ../scripts/dev-backend.sh run",
      port: 47508,
      timeout: 300_000,
      // One already running is on the developer's own database, which the smokes' rows stay out of.
      reuseExistingServer: false,
      // Playwright kills a server outright by default, before the script can delete the database.
      // The timeout has to outlast the wait in the script's `stop`, 35 s.
      gracefulShutdown: { signal: "SIGTERM", timeout: 40_000 },
    },
    {
      command: "pnpm dev",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
    },
  ],
})

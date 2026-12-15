import { defineConfig, devices } from "@playwright/test"

// The real-stack smokes: the app in a browser against the backend run from source under the dev
// profile, on its own dev database. Nothing is mocked.
export default defineConfig({
  testDir: "./e2e/smoke",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: "http://localhost:5173", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "cd ../backend && SPRING_PROFILES_ACTIVE=dev ./gradlew bootRun",
      port: 47508,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "pnpm dev",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
    },
  ],
})

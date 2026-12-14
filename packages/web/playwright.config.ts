import { defineConfig, devices } from "@playwright/test";

const MOCK_PORT = 4010;
const WEB_PORT = 3100;

/**
 * Smoke e2e against a local stub (e2e/mock-server.mjs) that replaces both
 * the Recount API and Supabase Auth — no real external calls, no secrets.
 * Run with: npm run test:e2e -w @recount/web
 * (first time: npx playwright install chromium)
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/mock-server.mjs",
      url: `http://127.0.0.1:${MOCK_PORT}/api/payments/status`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: `npx next dev --webpack --port ${WEB_PORT} --hostname 127.0.0.1`,
      url: `http://127.0.0.1:${WEB_PORT}/login`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: `http://127.0.0.1:${MOCK_PORT}`,
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
      },
    },
  ],
});

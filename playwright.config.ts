import { defineConfig, devices } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
/** Tests start with "essential cookies only" chosen, so the consent banner doesn't cover the page. The cookie test clears it. */
export const CONSENT_COOKIE = { name: "consent", value: "essential", domain: new URL(base).hostname, path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" as const };

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: base,
    storageState: { cookies: [CONSENT_COOKIE], origins: [] },
    trace: "off",
    locale: "en-US",
    timezoneId: "Europe/Vienna",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], storageState: { cookies: [CONSENT_COOKIE], origins: [] } } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "AI_PROVIDER=mock DISABLE_RATE_LIMIT=1 pnpm start",
        url: "http://localhost:3000/en",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});

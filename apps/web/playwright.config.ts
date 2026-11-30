import { defineConfig, devices } from "@playwright/test";

// Needs the dev services (Postgres, Valkey, S3 emulator), `pnpm dev` and the worker's `musclit-queue` running.
// See README "Local development". Run: pnpm e2e  (traces off unless debugging).
export default defineConfig({
  testDir: "e2e",
  timeout: 240_000,
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", trace: "off" },
  projects: [{ name: "iphone", use: { ...devices["iPhone 15"], browserName: "chromium" } }],
});

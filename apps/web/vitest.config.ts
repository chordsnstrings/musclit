import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

function loadEnv(): Record<string, string> {
  const f = path.resolve(__dirname, ".env.local");
  if (!existsSync(f) || process.env.CI) return {};
  const out: Record<string, string> = {};
  for (const m of readFileSync(f, "utf8").matchAll(/^(DATABASE_URL)=(.*)$/gm)) out[m[1]] = m[2];
  return out;
}

export default defineConfig({
  resolve: { alias: { "server-only": path.resolve(__dirname, "test/empty.ts"), "@": path.resolve(__dirname, "src") } },
  // Integration tests read the local database from .env.local (they skip themselves without one).
  test: { include: ["src/**/*.test.ts"], env: loadEnv() },
});

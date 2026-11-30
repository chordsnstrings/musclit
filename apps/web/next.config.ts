import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering: almost every screen is signed-in and interactive (D44 in docs/PLAN.md).
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  outputFileTracingIncludes: { "/**": ["../../packages/content/*.yaml", "../../packages/catalogue/*.yaml", "../../packages/styles/*/style.yaml"] },
  transpilePackages: ["@musclit/db"],
  serverExternalPackages: ["bullmq", "ioredis", "pg"],
  turbopack: {
    root: path.join(__dirname, "../.."),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;

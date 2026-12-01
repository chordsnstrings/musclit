import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering: almost every screen is signed-in and interactive (D44 in docs/PLAN.md).
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  outputFileTracingIncludes: { "/**": ["../../packages/content/*.yaml", "../../packages/content/email/*.html", "../../packages/catalogue/*.yaml", "../../packages/styles/*/style.yaml"] },
  transpilePackages: ["@musclit/db"],
  serverExternalPackages: ["bullmq", "ioredis", "pg"],
  turbopack: {
    root: path.join(__dirname, "../.."),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // www.<domain> → <domain> (App Platform serves both; one canonical host keeps sign-in cookies and SEO in one place).
  async redirects() {
    const host = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").hostname;
    if (host === "localhost" || host.startsWith("www.")) return [];
    return [{ source: "/:path*", has: [{ type: "host" as const, value: `www.${host}` }], destination: `https://${host}/:path*`, permanent: true }];
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;

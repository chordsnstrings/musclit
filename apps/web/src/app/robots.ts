import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { abs, SITE_URL } from "@/lib/site/seo";

// Read per request (not frozen at build): SITE_INDEXABLE can be switched in App Platform without a rebuild, and any
// host other than the public domain (the *.ondigitalocean.app address) stays out of search.
export const dynamic = "force-dynamic";

// Public pages are open to search engines and AI crawlers (CLAUDE.md marketing plan); the app, admin and API aren't.
const PRIVATE = ["/app", "/admin", "/api", "/login", "/signup", "/verify", "/forgot", "/reset"];
const AI = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host")?.split(":")[0];
  if (process.env.SITE_INDEXABLE !== "true" || host !== new URL(SITE_URL).hostname) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE }, ...AI.map((userAgent) => ({ userAgent, allow: "/", disallow: PRIVATE }))],
    sitemap: abs("/sitemap.xml"),
  };
}

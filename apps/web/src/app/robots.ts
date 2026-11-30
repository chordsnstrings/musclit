import type { MetadataRoute } from "next";
import { abs } from "@/lib/site/seo";

// Public pages are open to search engines and AI crawlers (CLAUDE.md marketing plan); the app, admin and API aren't.
// A non-production deploy (staging) asks every crawler to stay out.
const PRIVATE = ["/app", "/admin", "/api", "/login", "/signup", "/verify", "/forgot", "/reset"];
const AI = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"];

export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_INDEXABLE !== "true") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE }, ...AI.map((userAgent) => ({ userAgent, allow: "/", disallow: PRIVATE }))],
    sitemap: abs("/sitemap.xml"),
  };
}

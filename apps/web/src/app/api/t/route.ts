import { sql } from "drizzle-orm";
import { db, schema } from "@musclit/db";

// Page-view beacon for the marketing pages (D62): one counter per path per day, no visitor identifiers.
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|embedly/i;
const PRIVATE = /^\/(app|admin|api|login|signup|verify|forgot|reset)(\/|$)/;

export async function POST(req: Request) {
  if (BOT.test(req.headers.get("user-agent") ?? "")) return new Response(null, { status: 204 });
  const body = (await req.json().catch(() => null)) as { p?: unknown } | null;
  const p = typeof body?.p === "string" ? body.p : "";
  if (p.length > 120 || !/^\/[a-z0-9\-/.]*$/.test(p) || PRIVATE.test(p)) return new Response(null, { status: 204 });
  const day = new Date().toISOString().slice(0, 10);
  await db.insert(schema.pageViews).values({ day, path: p, views: 1 })
    .onConflictDoUpdate({ target: [schema.pageViews.day, schema.pageViews.path], set: { views: sql`${schema.pageViews.views} + 1` } })
    .catch(() => {}); // counting must never error a page
  return new Response(null, { status: 204 });
}

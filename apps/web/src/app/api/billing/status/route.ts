import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { reelsLeft } from "@/lib/billing";

export async function GET(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const [sub] = await db.select({ status: schema.subscriptions.status }).from(schema.subscriptions)
    .where(and(eq(schema.subscriptions.userId, user.id), ne(schema.subscriptions.status, "canceled")));
  return NextResponse.json({ reelsLeft: await reelsLeft(user.id), plan: sub?.status ?? null }, { headers: { "cache-control": "no-store" } });
}

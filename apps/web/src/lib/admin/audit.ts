import "server-only";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { db, schema } from "@musclit/db";

/** Every admin action is recorded: who, what, on what, from where. */
export async function audit(actor: { id: string; email: string }, action: string, target: string | null, details?: unknown) {
  const h = await headers().catch(() => null);
  const ip = h?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h?.get("x-real-ip") ?? null;
  await db.insert(schema.auditLog).values({ id: randomUUID(), actorId: actor.id, actorEmail: actor.email, action, target, details: details ?? null, ip });
}

import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";

/** The trainer has seen how to film (or chose to skip it): stop asking before uploads. */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  await db.update(schema.user).set({ guideAckAt: new Date() }).where(eq(schema.user.id, user.id));
  return NextResponse.json({ ok: true });
}

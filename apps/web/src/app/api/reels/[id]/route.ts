import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const { id } = await params;
  const [job] = await db.select().from(schema.jobs).where(and(eq(schema.jobs.id, id), eq(schema.jobs.userId, user.id)));
  if (!job) return fail(404, "Not found.");
  return NextResponse.json({ status: job.status, stage: job.stage, progress: job.progress, review: job.review, plan: job.plan, errorCode: job.errorCode });
}

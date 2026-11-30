import { and, eq } from "drizzle-orm";
import { enqueueAnalyse } from "@/lib/queue";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const { id } = await params;
  const [job] = await db.select().from(schema.jobs).where(and(eq(schema.jobs.id, id), eq(schema.jobs.userId, user.id)));
  if (!job) return fail(404, "Not found.");
  // Self-heal: an upload that never reached the queue gets queued again (same job id, so never twice).
  if (job.status === "uploaded" && job.inputKey && Date.now() - job.updatedAt.getTime() > 20_000)
    await enqueueAnalyse({ jobId: job.id, userId: user.id, inputKey: job.inputKey, exerciseId: job.exerciseId }).catch(() => {});
  return NextResponse.json({ status: job.status, stage: job.stage, progress: job.progress, review: job.review, plan: job.plan, errorCode: job.errorCode });
}

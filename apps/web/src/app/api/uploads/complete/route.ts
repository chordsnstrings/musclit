import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { enqueueAnalyse } from "@/lib/queue";
import { completeMultipart } from "@/lib/storage";

const Body = z.object({ jobId: z.string().uuid(), parts: z.array(z.object({ partNumber: z.number().int().min(1).max(10000), etag: z.string() })).min(1) });

export async function POST(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Upload details were incomplete. Try again.");
  const { jobId, parts } = parsed.data;
  const [job] = await db.select().from(schema.jobs).where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.userId, user.id)));
  if (!job || job.status !== "created" || !job.inputKey || !job.uploadId) return fail(404, "We couldn't find that upload.");
  await completeMultipart(job.inputKey, job.uploadId, parts);
  await db.update(schema.jobs).set({ status: "uploaded", stage: "Waiting for a free checker", uploadId: null, updatedAt: new Date() }).where(eq(schema.jobs.id, jobId));
  // The video is safe in storage now. If the queue is briefly down, the status poll queues it again.
  await enqueueAnalyse({ jobId, userId: user.id, inputKey: job.inputKey, exerciseId: job.exerciseId }).catch((e) => console.error("[upload] queue:", e.message));
  return NextResponse.json({ ok: true });
}

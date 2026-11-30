import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { reserveReel } from "@/lib/billing";
import { validate } from "@/lib/choices";
import { CAN_CHOOSE, ownedJob, planOf, repsOf } from "@/lib/jobs";
import { enqueueRender } from "@/lib/queue";

/**
 * Make my Reel: save the choices, spend a Reel and queue the render. Also "Try again" after a failed render (the
 * failure gave the Reel back, so it's spent again). The job is claimed first, so a double tap can't spend twice.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const job = await ownedJob(user.id, (await params).id);
  const plan = job && planOf(job);
  const retry = job?.status === "failed" && !!job.choices;
  if (!job || !plan || !(CAN_CHOOSE.has(job.status) || retry)) return fail(409, "This Reel can't be made right now. Refresh the page.");
  const logoKey = (user as { logoKey?: string | null }).logoKey ?? null;
  const v = validate(retry ? job.choices : await req.json().catch(() => null), plan, repsOf(job), !!logoKey);
  if (!v.ok) return fail(400, v.message);

  const claimed = await db.update(schema.jobs)
    .set({ choices: v.choices, status: "queued", stage: null, progress: 0, errorCode: null, errorDetail: null, updatedAt: new Date() })
    .where(and(eq(schema.jobs.id, job.id), eq(schema.jobs.status, job.status))).returning({ id: schema.jobs.id });
  if (!claimed.length) return fail(409, "This Reel is already being made.");
  const r = await reserveReel(user.id, job.id);
  if (!r.ok) {
    await db.update(schema.jobs).set({ status: job.status, updatedAt: new Date() }).where(eq(schema.jobs.id, job.id)); // put it back
    return NextResponse.json({ message: "You have no Reels left.", needsReels: true }, { status: 402 });
  }
  await enqueueRender({ jobId: job.id, userId: user.id });
  return NextResponse.json({ ok: true });
}

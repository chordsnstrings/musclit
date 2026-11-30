import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { ownedJob, planOf } from "@/lib/jobs";
import { signedGet } from "@/lib/storage";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const job = await ownedJob(user.id, (await params).id);
  if (!job?.outputKey || job.status !== "done") return fail(404, "This Reel isn't ready, or it has expired.");
  // count downloads for the egress cost (admin cost per video)
  await db.update(schema.jobUsage).set({ downloads: sql`${schema.jobUsage.downloads} + 1` }).where(sql`${schema.jobUsage.jobId} = ${job.id}`);
  const name = (job.choices?.name ?? planOf(job)?.display_name ?? "reel").toLowerCase();
  return NextResponse.redirect(await signedGet(job.outputKey, { filename: `musclit-${name}.mp4`, seconds: 600 }), 302);
}

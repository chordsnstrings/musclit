import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { exercise } from "@/lib/content";
import { MAX_BYTES, startMultipart } from "@/lib/storage";

const Body = z.object({
  exerciseId: z.string().nullable(),
  name: z.string().max(200),
  size: z.number().int().positive(),
  type: z.string().max(100),
  seconds: z.number().nullable(),
});
const DAILY_LIMIT = 30; // free checks per account per day (abuse guard, docs/PLAN.md §7.5)

export async function POST(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Something's wrong with that video. Try another one.");
  const b = parsed.data;
  if (b.size > MAX_BYTES) return fail(400, "This video is too big (over 200 MB). Film in 1080p at 30 fps, or trim it.");
  if (b.seconds !== null && b.seconds > 60.5) return fail(400, "Keep the video under 60 seconds.");
  if (b.exerciseId && !exercise(b.exerciseId)) return fail(400, "Unknown exercise.");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.jobs)
    .where(and(eq(schema.jobs.userId, user.id), gt(schema.jobs.createdAt, sql`now() - interval '1 day'`)));
  if (n >= DAILY_LIMIT) return fail(429, "You've checked a lot of videos today. Try again tomorrow.");

  const id = randomUUID();
  const ext = /\.mov$/i.test(b.name) || b.type === "video/quicktime" ? "mov" : "mp4";
  const key = `uploads/${user.id}/${id}.${ext}`;
  const mp = await startMultipart(key, b.type, b.size);
  await db.insert(schema.jobs).values({
    id, userId: user.id, status: "created", exerciseId: b.exerciseId, inputKey: key, inputName: b.name, inputBytes: b.size, uploadId: mp.uploadId,
  });
  return NextResponse.json({ jobId: id, partSize: mp.partSize, urls: mp.urls });
}

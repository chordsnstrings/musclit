import { NextResponse } from "next/server";
import { apiUser, fail } from "@/lib/api";
import { previewFrame, previewKey, validate } from "@/lib/choices";
import { CAN_CHOOSE, ownedJob, planOf, repsOf } from "@/lib/jobs";
import { enqueuePreview } from "@/lib/queue";
import { exists, signedGet } from "@/lib/storage";

/** The style preview for the current choices: a link if it's ready, else { pending } while the worker draws it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const job = await ownedJob(user.id, (await params).id);
  const plan = job && planOf(job);
  if (!job || !plan || !CAN_CHOOSE.has(job.status)) return fail(404, "Not found.");
  const logoKey = (user as { logoKey?: string | null }).logoKey ?? null;
  const v = validate(await req.json().catch(() => null), plan, repsOf(job), !!logoKey);
  if (!v.ok) return fail(400, v.message);
  const key = previewKey(user.id, job.id, v.choices.style, v.choices, previewFrame(v.choices, repsOf(job)), logoKey);
  if (await exists(key)) return NextResponse.json({ url: await signedGet(key) });
  await enqueuePreview({ jobId: job.id, userId: user.id, style: v.choices.style, choices: v.choices, key });
  return NextResponse.json({ pending: true }, { status: 202 });
}

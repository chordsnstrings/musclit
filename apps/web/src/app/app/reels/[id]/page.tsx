import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@musclit/db";
import { ReelStatus } from "@/components/reel-status";
import { Screen } from "@/components/ui";
import { exercise, mediaUrl, rules } from "@/lib/content";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Your Reel" };

export default async function ReelPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [job] = await db.select().from(schema.jobs).where(and(eq(schema.jobs.id, id), eq(schema.jobs.userId, user.id)));
  if (!job) notFound();
  const ex = job.exerciseId ? exercise(job.exerciseId) : null;
  // rule id -> the photo that shows the fix (first "don't", else first "do") and the walkthrough step to redo
  const ruleInfo = Object.fromEntries(rules().map((r) => [r.id, {
    title: r.title, photo: mediaUrl(r.media.dont[0] ?? r.media.do[0]), step: r.walkthrough_step,
  }]));
  return (
    <Screen back="/app" eyebrow={ex?.name ?? "Your Reel"} title="Your Reel">
      <ReelStatus id={job.id} exerciseId={job.exerciseId}
        initial={{ status: job.status, stage: job.stage, progress: job.progress, review: job.review, plan: job.plan, errorCode: job.errorCode }}
        ruleInfo={ruleInfo} />
    </Screen>
  );
}

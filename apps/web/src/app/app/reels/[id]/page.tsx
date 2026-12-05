import { notFound } from "next/navigation";
import { CheckAndChoose, type ChooseData } from "@/components/check-and-choose";
import { ReelDone } from "@/components/reel-done";
import { ReelStatus } from "@/components/reel-status";
import { Screen } from "@/components/ui";
import { billingEnabled, reelsLeft } from "@/lib/billing";
import { defaults, previewFrame, previewKey } from "@/lib/choices";
import { exercise, mediaUrl, muscle, rules, styles } from "@/lib/content";
import { CAN_CHOOSE, ownedJob, planOf, repsOf } from "@/lib/jobs";
import { requireUser } from "@/lib/session";
import { signedGet } from "@/lib/storage";

export const metadata = { title: "Your Reel" };

export default async function ReelPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const job = await ownedJob(user.id, (await params).id);
  if (!job) notFound();
  const ex = job.exerciseId ? exercise(job.exerciseId) : null;
  const plan = planOf(job);
  const logoKey = (user as { logoKey?: string | null }).logoKey ?? null;
  // rule id -> the photo that shows the fix (first "don't", else first "do") and the walkthrough step to redo
  const ruleInfo = Object.fromEntries(rules().map((r) => [r.id, {
    title: r.title, photo: mediaUrl(r.media.dont[0] ?? r.media.do[0]), step: r.walkthrough_step,
  }]));
  const redo = job.exerciseId ? `/app/new/${job.exerciseId}/how` : "/app/new/other";

  if (job.status === "done" && job.outputKey && plan) {
    const name = job.choices?.name ?? plan.display_name;
    return (
      <Screen back="/app" eyebrow={name} title="Your Reel is ready">
        <ReelDone id={job.id} name={name} video={await signedGet(job.outputKey, { seconds: 6 * 3600 })}
          poster={await signedGet(job.outputKey.replace(/\.mp4$/, ".jpg"), { seconds: 6 * 3600 })}
          caption={plan.caption.replaceAll(plan.display_name, name)} hashtags={plan.hashtags} expiresAt={job.expiresAt.toISOString()} />
      </Screen>
    );
  }

  if (CAN_CHOOSE.has(job.status) && plan) {
    const reps = repsOf(job);
    const choices = job.choices ?? defaults(plan, reps, !!logoKey);
    const frame = previewFrame(choices, reps);
    const all = styles();
    const data: ChooseData = {
      id: job.id,
      status: job.status,
      choices,
      muscles: plan.muscles.map((m) => ({ id: m.id, role: m.role, name: muscle(m.id).short })),
      reps: await Promise.all((reps?.valid ?? []).map(async (f) => ({
        frame: f, thumb: await signedGet(`work/${user.id}/${job.id}/reps/${f}.jpg`),
      }))),
      repCount: reps?.all.length ?? 0,
      allReps: reps?.all ?? [],
      styles: await Promise.all(all.map(async (s) => ({
        ...s, preview: await signedGet(previewKey(user.id, job.id, s.id, choices, frame, logoKey)),
      }))),
      hasLogo: !!logoKey,
      spinFrames: reps?.spin ?? [],
      billing: billingEnabled(),
      reelsLeft: billingEnabled() ? await reelsLeft(user.id) : 0,
      warnings: ((job.review as { checks?: { level: string; code: string; message: string; rule: string | null }[] } | null)?.checks ?? [])
        .filter((c) => c.level === "warn")
        .map((c) => ({ code: c.code, message: c.message, title: c.rule ? ruleInfo[c.rule]?.title ?? null : null, photo: c.rule ? ruleInfo[c.rule]?.photo ?? null : null })),
      redo,
    };
    return (
      <Screen back="/app" eyebrow={ex?.name ?? "Your Reel"} title="Check and choose">
        <CheckAndChoose data={data} />
      </Screen>
    );
  }

  return (
    <Screen back="/app" eyebrow={job.choices?.name ?? ex?.name ?? "Your Reel"} title="Your Reel">
      <ReelStatus id={job.id} redo={redo} ruleInfo={ruleInfo} canRetry={job.status === "failed" && !!job.choices} spin={!!job.choices?.spin}
        initial={{ status: job.status, stage: job.stage, progress: job.progress, review: job.review, errorCode: job.errorCode }} />
    </Screen>
  );
}

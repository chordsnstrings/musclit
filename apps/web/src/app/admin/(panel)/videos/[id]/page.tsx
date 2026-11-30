import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { Kpi, PageHead, Panel, Pill, STATUS_TONE, Table } from "@/components/admin/parts";
import { loadEvents, loadJobs } from "@/lib/admin/data";
import { dateTime, int, secs, usd } from "@/lib/admin/format";

export const metadata = { title: "Video" };

type Check = { level: string; code: string; message: string };

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [j] = await loadJobs({ ids: [id] });
  if (!j) notFound();
  const [raw] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, id));
  const ledger = (await loadEvents(undefined, j.userId)).filter((e) => e.jobId === id);
  const u = j.usage;
  const review = raw.review as { verdict?: string; checks?: Check[] } | null;
  return (
    <>
      <PageHead title={j.name ?? j.exerciseId?.replace(/_/g, " ") ?? "Video"} hint={`${j.id} · uploaded ${dateTime(j.createdAt)}`}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={STATUS_TONE[j.status] ?? "muted"}>{j.status.replace("_", " ")}</Pill>
          <Link href={`/admin/customers/${j.userId}`} className="underline underline-offset-4">{j.email}</Link>
          {j.errorCode && <Pill tone="bad">{j.errorCode}</Pill>}
          <span className="text-muted">Plan from {j.planSource ?? "–"}</span>
        </div>
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Total cost" value={usd(j.cost.total + j.feeMicros, { precise: true })} />
        <Kpi label="Claude" value={usd(j.cost.claude, { precise: true })} sub={u?.model ? `${int(u.inputTokens)} in · ${int(u.outputTokens)} out${u.fallbackModel ? " + fallback" : ""}` : "catalogue plan"} />
        <Kpi label="Compute" value={usd(j.cost.compute, { precise: true })} sub={u ? `${(u.analyseCpuS + u.previewCpuS + u.renderCpuS).toFixed(0)} CPU-s` : "–"} />
        <Kpi label="Storage" value={usd(j.cost.storage, { precise: true })} sub={u ? `${((u.uploadBytes + u.workBytes + u.outputBytes) / 1e6).toFixed(0)} MB · ${u.downloads} downloads` : "–"} />
        <Kpi label="Revenue" value={usd(j.revenueMicros)} sub={`Stripe fee ${usd(j.feeMicros, { precise: true })}`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Usage">
          <Table cols={[{ label: "What", render: (x: [string, string]) => x[0] }, { label: "Value", align: "right", render: (x) => x[1] }]} rows={u ? [
            ["Model", u.model ?? "none (catalogue)"], ["Input · output tokens", `${int(u.inputTokens)} · ${int(u.outputTokens)}`],
            ["Fallback model", u.fallbackModel ? `${u.fallbackModel} (${int(u.fallbackInputTokens)} · ${int(u.fallbackOutputTokens)})` : "–"],
            ["CPU: check · previews · render", `${u.analyseCpuS.toFixed(1)} · ${u.previewCpuS.toFixed(1)} · ${u.renderCpuS.toFixed(1)} s`],
            ["Wall clock: check · render", `${secs(j.analyseSeconds)} · ${secs(j.renderSeconds)}`],
            ["Upload · working files · Reel", `${(u.uploadBytes / 1e6).toFixed(1)} · ${(u.workBytes / 1e6).toFixed(1)} · ${(u.outputBytes / 1e6).toFixed(1)} MB`],
          ] as [string, string][] : []} empty="No usage recorded (made before usage tracking)." />
        </Panel>
        <Panel title="Free check" hint={review?.verdict ? `Verdict: ${review.verdict}` : undefined}>
          <ul className="space-y-2 text-sm">
            {(review?.checks ?? []).map((c) => (
              <li key={c.code} className="flex gap-2"><Pill tone={c.level === "fail" ? "bad" : c.level === "warn" ? "warn" : "muted"}>{c.level}</Pill><span>{c.message}</span></li>
            ))}
            {!review?.checks?.length && <li className="text-muted">No checks raised.</li>}
          </ul>
          {raw.errorDetail && <pre className="mt-4 overflow-x-auto rounded-[10px] bg-paper p-3 font-mono text-xs whitespace-pre-wrap">{raw.errorDetail}</pre>}
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Choices">
          <pre className="overflow-x-auto font-mono text-xs whitespace-pre-wrap text-ink-2">{JSON.stringify(raw.choices ?? "Not chosen yet", null, 2)}</pre>
        </Panel>
        <Panel title="Ledger for this video">
          <Table cols={[
            { label: "When", render: (e: (typeof ledger)[number]) => dateTime(e.createdAt) },
            { label: "Kind", render: (e) => e.kind.replace("_", " ") },
            { label: "Reels", align: "right", render: (e) => (e.delta > 0 ? `+${e.delta}` : e.delta) },
            { label: "From", render: (e) => e.source ?? "–" },
          ]} rows={ledger} empty="No Reel spent (free while billing is off, or not made)." />
        </Panel>
      </div>
    </>
  );
}

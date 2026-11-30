import Link from "next/link";
import { BarChart, LineChart } from "@/components/admin/charts";
import { Kpi, PageHead, Panel, Pill, RangeBar, STATUS_TONE, Table, searchOf } from "@/components/admin/parts";
import { parseRange } from "@/lib/admin/core";
import { loadJobs } from "@/lib/admin/data";
import { dateTime, int, pct, secs, usd } from "@/lib/admin/format";
import { videoStats } from "@/lib/admin/views";

export const metadata = { title: "Videos" };
const STATUSES = ["all", "done", "failed", "rejected", "review", "qc_warning", "rendering"];

export default async function VideosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const r = parseRange(sp);
  const all = await loadJobs({ range: r });
  const v = videoStats(all, r);
  const status = sp.status && STATUSES.includes(sp.status) ? sp.status : "all";
  const list = (status === "all" ? all : all.filter((j) => j.status === status)).slice(0, 300);
  const link = (st: string) => `/admin/videos?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, x]) => x) as [string, string][]), status: st })}`;
  return (
    <>
      <PageHead title="Videos" hint="Every upload: free checks, Reels made, failures (refunded) and how long the worker took.">
        <RangeBar path="/admin/videos" range={r} sp={sp} exportTable="videos" />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Reels made" value={int(v.counts.done)} sub={`${int(v.counts.total)} uploads`} />
        <Kpi label="Failure rate" value={pct(v.counts.failed / Math.max(1, v.counts.done + v.counts.failed))} tone={v.counts.failed / Math.max(1, v.counts.done + v.counts.failed) > 0.05 ? "bad" : undefined} sub={`${int(v.counts.failed)} failed renders`} />
        <Kpi label="Render time" value={secs(v.renderP50)} sub={`median · 95% within ${secs(v.renderP95)}`} />
        <Kpi label="Check time" value={secs(v.analyseP50)} sub={`median · 95% within ${secs(v.analyseP95)} · ${int(v.counts.rejected)} rejected`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Outcomes by period">
          <BarChart stacked unit="int" labels={v.series.map((s) => s.bucket.label)} series={[
            { name: "Made", values: v.series.map((s) => s.done) },
            { name: "Failed", values: v.series.map((s) => s.failed) },
            { name: "Needs a new video", values: v.series.map((s) => s.rejected) },
            { name: "Checked, not made", values: v.series.map((s) => s.other) },
          ]} />
        </Panel>
        <Panel title="Failure rate" hint="Failed renders out of finished ones. The dashed line is the 5% alert.">
          <LineChart unit="pct" labels={v.series.map((s) => s.bucket.label)} limit={{ value: 0.05, label: "5% alert" }}
            series={[{ name: "Failure rate", values: v.series.map((s) => s.failureRate) }]} />
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="By style">
          <Table cols={[
            { label: "Style", render: (x: (typeof v.byStyle)[number]) => x.key.replace(/_/g, " ") },
            { label: "Videos", align: "right", render: (x) => int(x.n) },
            { label: "Failure", align: "right", render: (x) => pct(x.failureRate) },
            { label: "Render (median)", align: "right", render: (x) => secs(x.p50) },
          ]} rows={v.byStyle} />
        </Panel>
        <Panel title="By exercise">
          <Table cols={[
            { label: "Exercise", render: (x: (typeof v.byExercise)[number]) => x.key.replace(/_/g, " ") },
            { label: "Uploads", align: "right", render: (x) => int(x.n) },
            { label: "Made", align: "right", render: (x) => int(x.done) },
            { label: "Failure", align: "right", render: (x) => pct(x.failureRate) },
          ]} rows={v.byExercise} />
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="All videos" aside={
          <div className="flex flex-wrap gap-1">{STATUSES.map((st) => (
            <Link key={st} href={link(st)} className={`press rounded-full px-2.5 py-1 text-xs ${status === st ? "bg-ink text-paper" : "border border-line text-muted hover:text-ink"}`}>{st.replace("_", " ")}</Link>
          ))}</div>}>
          <Table href={(j) => `/admin/videos/${j.id}`} cols={[
            { label: "Video", render: (j: (typeof list)[number]) => j.name ?? j.exerciseId?.replace(/_/g, " ") ?? j.id.slice(0, 8) },
            { label: "Status", render: (j) => <Pill tone={STATUS_TONE[j.status] ?? "muted"}>{j.status.replace("_", " ")}</Pill> },
            { label: "Customer", render: (j) => <Link className="underline-offset-4 hover:underline" href={`/admin/customers/${j.userId}`}>{j.email}</Link> },
            { label: "Style", render: (j) => j.style?.replace(/_/g, " ") ?? "–" },
            { label: "Uploaded", render: (j) => dateTime(j.createdAt) },
            { label: "Render", align: "right", render: (j) => secs(j.renderSeconds) },
            { label: "Cost", align: "right", render: (j) => usd(j.cost.total + j.feeMicros, { precise: true }) },
            { label: "Revenue", align: "right", render: (j) => usd(j.revenueMicros) },
          ]} rows={list} />
          {list.length === 300 && <p className="mt-3 text-xs text-muted">Showing the latest 300. Download the CSV for all of them.</p>}
        </Panel>
      </div>
    </>
  );
}

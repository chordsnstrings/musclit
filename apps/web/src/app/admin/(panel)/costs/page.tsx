import { BarChart } from "@/components/admin/charts";
import { Kpi, PageHead, Panel, RangeBar, Table, searchOf } from "@/components/admin/parts";
import { COST_LIMIT_MICROS } from "@/lib/admin/alerts";
import { parseRange } from "@/lib/admin/core";
import { loadJobs } from "@/lib/admin/data";
import { day, int, usd } from "@/lib/admin/format";
import { costStats, videoStats } from "@/lib/admin/views";

export const metadata = { title: "Cost per video" };

export default async function CostsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const r = parseRange(sp);
  const jobs = await loadJobs({ range: r });
  const c = costStats(jobs, r);
  const v = videoStats(jobs.filter((j) => j.status === "done"), r);
  // distribution: 12 equal bins up to the p95 (anything above lands in the last bin)
  const top = c.p95 ? c.p95 * 1.2 : 1;
  const bins = Array.from({ length: 12 }, (_, i) => ({ lo: (top / 12) * i, hi: (top / 12) * (i + 1), n: 0 }));
  for (const x of c.full) bins[Math.min(11, Math.floor((x / top) * 12))].n++;
  return (
    <>
      <PageHead title="Cost per video" hint="Full cost of each finished Reel: the Claude call (with the Sonnet fallback when used), worker CPU, storage and downloads, and the Stripe fee of the Reel that paid for it. Prices come from the dated tables in Costs & prices.">
        <RangeBar path="/admin/costs" range={r} sp={sp} exportTable="costs" />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Average" value={usd(c.avg, { precise: true })} tone={(c.avg ?? 0) > COST_LIMIT_MICROS ? "bad" : "ok"} sub={`Alert above ${usd(COST_LIMIT_MICROS, { precise: true })}`} />
        <Kpi label="Median · 95th" value={`${usd(c.p50, { precise: true })}`} sub={`95% under ${usd(c.p95, { precise: true })}`} />
        <Kpi label="Most expensive" value={usd(c.max, { precise: true })} sub={`${int(c.full.length)} finished videos`} />
        <Kpi label="Checks and failures" value={usd(c.wasted)} sub="Free checks and failed renders: cost with no Reel" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Average cost per video, by part" hint="Stacked: Claude, compute, storage and bandwidth, Stripe fee.">
          <BarChart stacked unit="usd-precise" labels={c.series.map((s) => s.bucket.label)} series={[
            { name: "Claude", values: c.series.map((s) => (s.n ? s.claude : null)) },
            { name: "Compute", values: c.series.map((s) => (s.n ? s.compute : null)) },
            { name: "Storage", values: c.series.map((s) => (s.n ? s.storage : null)) },
            { name: "Stripe fee", values: c.series.map((s) => (s.n ? s.fee : null)) },
          ]} />
        </Panel>
        <Panel title="Distribution" hint="How many videos cost how much.">
          <BarChart unit="int" labels={bins.map((b) => `${(b.hi / 1e6).toFixed(3)}`)} series={[{ name: "Videos", values: bins.map((b) => b.n) }]} />
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Where the money goes" hint="Average per finished video.">
          <Table cols={[
            { label: "Part", render: (x: { k: string; v: number | null }) => x.k },
            { label: "Average", align: "right", render: (x) => usd(x.v, { precise: true }) },
            { label: "Share", align: "right", render: (x) => (c.avg && x.v !== null ? `${((x.v / c.avg) * 100).toFixed(0)}%` : "–") },
          ]} rows={[
            { k: "Claude API", v: c.avgParts.claude }, { k: "Worker compute", v: c.avgParts.compute },
            { k: "Storage and bandwidth", v: c.avgParts.storage }, { k: "Stripe fee (per Reel)", v: c.avgParts.fee },
          ]} />
        </Panel>
        <Panel title="By exercise">
          <Table cols={[
            { label: "Exercise", render: (x: (typeof v.byExercise)[number]) => x.key.replace(/_/g, " ") },
            { label: "Videos", align: "right", render: (x) => int(x.n) },
            { label: "Avg cost", align: "right", render: (x) => usd(x.avgCost, { precise: true }) },
          ]} rows={v.byExercise} />
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Most expensive videos">
          <Table href={(j) => `/admin/videos/${j.id}`} cols={[
            { label: "Video", render: (j: (typeof c.top)[number]) => j.name ?? j.id.slice(0, 8) },
            { label: "Customer", render: (j) => j.email },
            { label: "Made", render: (j) => day(j.createdAt) },
            { label: "Claude", align: "right", render: (j) => usd(j.cost.claude, { precise: true }) },
            { label: "Compute", align: "right", render: (j) => usd(j.cost.compute, { precise: true }) },
            { label: "Storage", align: "right", render: (j) => usd(j.cost.storage, { precise: true }) },
            { label: "Stripe fee", align: "right", render: (j) => usd(j.feeMicros, { precise: true }) },
            { label: "Total", align: "right", render: (j) => usd(j.cost.total + j.feeMicros, { precise: true }) },
          ]} rows={c.top} />
        </Panel>
      </div>
    </>
  );
}

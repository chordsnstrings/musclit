import { BarChart, LineChart } from "@/components/admin/charts";
import { Kpi, PageHead, Panel, Pill, RangeBar, Table, searchOf } from "@/components/admin/parts";
import { centsToMicros, parseRange } from "@/lib/admin/core";
import { day, int, pct, usd } from "@/lib/admin/format";
import { subscribers } from "@/lib/admin/views";

export const metadata = { title: "Subscribers" };

export default async function SubscribersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const r = parseRange(sp);
  const s = await subscribers(r);
  const last = s.series.at(-1);
  const first = s.series[0];
  return (
    <>
      <PageHead title="Subscribers" hint="Monthly plan ($19.99 for 10 Reels). MRR counts active plans; churn is plans cancelled in the range out of those active at its start. Unused Reels stay after a cancel.">
        <RangeBar path="/admin/subscribers" range={r} sp={sp} exportTable="subscribers" />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="MRR now" value={usd(last?.mrr ?? 0)} sub={first ? `${usd(first.mrr)} at the start` : undefined} />
        <Kpi label="Active plans" value={int(last?.active ?? 0)} />
        <Kpi label="Churn in range" value={pct(s.churn)} tone={(s.churn ?? 0) > 0.1 ? "bad" : undefined} sub={`${int(s.churnedInRange)} of ${int(s.startActive)} cancelled`} />
        <Kpi label="New plans" value={int(s.series.reduce((a, x) => a + x.started, 0))} sub="Started in range" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="MRR">
          <LineChart unit="usd" labels={s.series.map((x) => x.bucket.label)} series={[{ name: "MRR", values: s.series.map((x) => x.mrr) }]} />
        </Panel>
        <Panel title="Started and cancelled">
          <BarChart unit="int" labels={s.series.map((x) => x.bucket.label)} series={[
            { name: "Started", values: s.series.map((x) => x.started) },
            { name: "Cancelled", values: s.series.map((x) => x.churned) },
          ]} />
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="All plans">
          <Table href={(x) => `/admin/customers/${x.sub.userId}`} cols={[
            { label: "Customer", render: (x: (typeof s.subs)[number]) => x.email },
            { label: "Status", render: (x) => <Pill tone={x.sub.status === "active" ? "ok" : x.sub.status === "past_due" ? "warn" : "muted"}>{x.sub.status.replace("_", " ")}</Pill> },
            { label: "Started", render: (x) => day(x.sub.startedAt) },
            { label: "Cancelled", render: (x) => day(x.sub.canceledAt) },
            { label: "Price", align: "right", render: (x) => usd(centsToMicros(x.sub.priceCents)) },
            { label: "Reels / month", align: "right", render: (x) => int(x.sub.creditsPerPeriod) },
          ]} rows={s.subs} empty="No plans yet." />
        </Panel>
      </div>
    </>
  );
}

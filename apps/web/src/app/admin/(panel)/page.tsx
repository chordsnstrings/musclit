import { desc, isNull } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@musclit/db";
import { BarChart } from "@/components/admin/charts";
import { Kpi, PageHead, Panel, RangeBar, searchOf } from "@/components/admin/parts";
import { parseRange, ratio } from "@/lib/admin/core";
import { dateTime, int, pct, usd } from "@/lib/admin/format";
import { overview } from "@/lib/admin/views";

export const metadata = { title: "Overview" };

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const r = parseRange(sp);
  const o = await overview(r);
  const t = o.p.total;
  const alerts = await db.select().from(schema.alerts).where(isNull(schema.alerts.resolvedAt)).orderBy(desc(schema.alerts.createdAt)).limit(5);
  const labels = o.p.lines.map((l) => l.bucket.label);
  return (
    <>
      <PageHead title="Overview" hint="Money in, money earned, what it cost and what we still owe, for the range you pick. Every number links to its detail.">
        <RangeBar path="/admin" range={r} sp={sp} exportTable="pnl" />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Cash in (net)" value={usd(t.netCash)} sub={`${int(t.reelsSold)} Reels sold · after VAT and refunds`} href="/admin/pnl?view=cash" />
        <Kpi label="Earned revenue" value={usd(t.earned - t.refundsEarned)} sub={`${int(t.reelsUsed)} Reels used`} href="/admin/pnl?view=earned" />
        <Kpi label="Earned profit" value={usd(t.earnedProfit)} tone={t.earnedProfit < 0 ? "bad" : undefined} sub={`Gross margin ${pct(ratio(t.earnedGrossProfit, t.earned - t.refundsEarned))}`} href="/admin/pnl?view=earned" />
        <Kpi label="Unused Reels (owed)" value={usd(o.liability.value)} sub={`${int(o.liability.reels)} Reels · a liability, not income`} href="/admin/credits" />
        <Kpi label="Videos made" value={int(o.videos)} sub={`${int(o.analyses)} uploads checked`} href="/admin/videos" />
        <Kpi label="Failure rate" value={pct(o.failureRate)} tone={(o.failureRate ?? 0) > 0.05 ? "bad" : undefined} sub="Renders that failed (refunded)" href="/admin/videos" />
        <Kpi label="Cost per video" value={usd(o.avgCost, { precise: true })} tone={(o.avgCost ?? 0) > 100_000 ? "bad" : undefined} sub="Claude, compute, storage, Stripe fee" href="/admin/costs" />
        <Kpi label="MRR" value={usd(o.mrr)} sub={`${int(o.activeSubs)} active plans`} href="/admin/subscribers" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Panel title="Revenue and costs" hint="Earned revenue against everything it cost (per-video costs, Stripe fees and fixed costs).">
          <BarChart labels={labels} unit="usd" series={[
            { name: "Earned revenue", values: o.p.lines.map((l) => l.earned - l.refundsEarned) },
            { name: "Costs", values: o.p.lines.map((l) => l.feesEarned + l.variable + l.fixed) },
          ]} />
        </Panel>
        <Panel title="Open alerts" aside={<Link href="/admin/alerts" className="text-sm font-medium underline underline-offset-4">All</Link>}>
          {alerts.length === 0 ? <p className="text-sm text-muted">No open alerts.</p> : (
            <ul className="divide-y divide-line">
              {alerts.map((a) => (
                <li key={a.id} className="py-3">
                  <p className="flex items-center gap-2 text-sm font-medium"><span className="h-2 w-2 rounded-full bg-brand" />{a.kind.replace(/_/g, " ")}</p>
                  <p className="mt-1 text-sm text-muted">{a.message}</p>
                  <p className="mt-1 font-mono text-[0.68rem] text-muted">{dateTime(a.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Profit by period" hint="Earned view: revenue when a Reel is used. Negative bars are losses.">
          <BarChart labels={labels} unit="usd" series={[{ name: "Earned profit", values: o.p.lines.map((l) => l.earnedProfit) }]} />
        </Panel>
      </div>
    </>
  );
}

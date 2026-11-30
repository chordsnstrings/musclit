import Link from "next/link";
import { notFound } from "next/navigation";
import { Kpi, PageHead, Panel, Pill, STATUS_TONE, Table } from "@/components/admin/parts";
import { loadEvents, loadJobs, loadPurchases, loadSubscriptions } from "@/lib/admin/data";
import { dateTime, day, int, usd } from "@/lib/admin/format";
import { customers, lotsFor } from "@/lib/admin/views";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c] = await customers(id);
  if (!c) notFound();
  const [purchases, lots, ledger, jobs, subs] = await Promise.all([loadPurchases(undefined, id), lotsFor(id), loadEvents(undefined, id, 200), loadJobs({ userId: id }), loadSubscriptions()]);
  const sub = subs.find(({ sub }) => sub.userId === id)?.sub;
  return (
    <>
      <PageHead title={c.email} hint={`Joined ${day(c.joined)}${c.firstPaid ? ` · first paid ${day(c.firstPaid)}` : ""}`}>
        <div className="flex gap-2">{sub && <Pill tone={sub.status === "active" ? "ok" : sub.status === "past_due" ? "warn" : "muted"}>Plan {sub.status}</Pill>}</div>
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Lifetime value" value={usd(c.netPaid)} sub={`${int(c.purchases)} purchases`} />
        <Kpi label="Cost to serve" value={usd(c.cost + c.fees)} sub={`Videos ${usd(c.cost)} · fees ${usd(c.fees)}`} />
        <Kpi label="Margin" value={usd(c.margin)} tone={c.margin < 0 ? "bad" : undefined} />
        <Kpi label="Reels left" value={int(c.reelsLeft)} sub={`Worth ${usd(c.liability)} (owed)`} />
        <Kpi label="Videos made" value={int(c.videos)} sub={`${int(jobs.length)} uploads`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Purchases">
          <Table cols={[
            { label: "Paid", render: (r: (typeof purchases)[number]) => dateTime(r.p.paidAt) },
            { label: "What", render: (r) => r.p.kind },
            { label: "Reels", align: "right", render: (r) => int(r.p.credits) },
            { label: "Paid", align: "right", render: (r) => usd(r.p.amountCents * 10_000) },
            { label: "VAT", align: "right", render: (r) => usd(r.p.taxCents * 10_000) },
            { label: "Fee", align: "right", render: (r) => usd(r.p.feeCents * 10_000) },
          ]} rows={purchases} empty="No purchases." />
        </Panel>
        <Panel title="Reel lots" hint="Monthly Reels are used first, then the oldest.">
          <Table cols={[
            { label: "Granted", render: (l: (typeof lots)[number]) => day(l.createdAt) },
            { label: "Source", render: (l) => l.source },
            { label: "Reels", align: "right", render: (l) => int(l.credits) },
            { label: "Left", align: "right", render: (l) => int(l.remaining) },
            { label: "Per Reel", align: "right", render: (l) => usd(l.unitRevenueMicros) },
          ]} rows={lots} empty="No Reels granted." />
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Ledger" hint="Latest 200 entries.">
          <Table cols={[
            { label: "When", render: (e: (typeof ledger)[number]) => dateTime(e.createdAt) },
            { label: "Kind", render: (e) => e.kind.replace("_", " ") },
            { label: "Reels", align: "right", render: (e) => (e.delta > 0 ? `+${e.delta}` : e.delta) },
            { label: "Video", render: (e) => (e.jobId ? <Link className="underline underline-offset-4" href={`/admin/videos/${e.jobId}`}>{e.jobId.slice(0, 8)}</Link> : (e.note ?? "–")) },
          ]} rows={ledger} />
        </Panel>
        <Panel title="Videos">
          <Table href={(j) => `/admin/videos/${j.id}`} cols={[
            { label: "Video", render: (j: (typeof jobs)[number]) => j.name ?? j.id.slice(0, 8) },
            { label: "Status", render: (j) => <Pill tone={STATUS_TONE[j.status] ?? "muted"}>{j.status.replace("_", " ")}</Pill> },
            { label: "When", render: (j) => day(j.createdAt) },
            { label: "Cost", align: "right", render: (j) => usd(j.cost.total + j.feeMicros, { precise: true }) },
          ]} rows={jobs.slice(0, 100)} />
        </Panel>
      </div>
    </>
  );
}

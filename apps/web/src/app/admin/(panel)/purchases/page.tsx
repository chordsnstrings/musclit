import { Kpi, PageHead, Panel, Pill, RangeBar, Table, searchOf } from "@/components/admin/parts";
import { centsToMicros, parseRange } from "@/lib/admin/core";
import { loadPurchases, loadRefunds } from "@/lib/admin/data";
import { dateTime, int, usd } from "@/lib/admin/format";

export const metadata = { title: "Purchases" };
const KIND = { single: "1 Reel", batch: "90 Reels", plan: "Monthly plan" } as Record<string, string>;

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const r = parseRange(sp);
  const [rows, refunds] = await Promise.all([loadPurchases(r), loadRefunds(r)]);
  const sum = (f: (x: (typeof rows)[number]["p"]) => number) => rows.reduce((a, x) => a + f(x.p), 0);
  const byKind = Object.keys(KIND).map((k) => ({ k, n: rows.filter((x) => x.p.kind === k).length, net: rows.filter((x) => x.p.kind === k).reduce((a, x) => a + x.p.amountCents - x.p.taxCents, 0) }));
  return (
    <>
      <PageHead title="Purchases" hint="Every paid checkout and plan invoice, with the exact Stripe fee from its balance transaction.">
        <RangeBar path="/admin/purchases" range={r} sp={sp} exportTable="purchases" />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Purchases" value={int(rows.length)} sub={byKind.map((b) => `${b.n} ${KIND[b.k].toLowerCase()}`).join(" · ")} />
        <Kpi label="Paid (incl. VAT)" value={usd(centsToMicros(sum((p) => p.amountCents)))} sub={`VAT ${usd(centsToMicros(sum((p) => p.taxCents)))}`} />
        <Kpi label="Stripe fees" value={usd(centsToMicros(sum((p) => p.feeCents)))} sub={`${((sum((p) => p.feeCents) / Math.max(1, sum((p) => p.amountCents - p.taxCents))) * 100).toFixed(1)}% of net`} />
        <Kpi label="Refunds" value={usd(centsToMicros(refunds.reduce((a, f) => a + f.amountCents, 0)))} sub={`${int(refunds.length)} refunds`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Panel title="All purchases">
          <Table href={(x) => `/admin/customers/${x.p.userId}`} cols={[
            { label: "Customer", render: (x: (typeof rows)[number]) => x.email },
            { label: "What", render: (x) => <Pill tone="muted">{KIND[x.p.kind] ?? x.p.kind}</Pill> },
            { label: "Paid", render: (x) => dateTime(x.p.paidAt) },
            { label: "Amount", align: "right", render: (x) => usd(centsToMicros(x.p.amountCents)) },
            { label: "VAT", align: "right", render: (x) => usd(centsToMicros(x.p.taxCents)) },
            { label: "Fee", align: "right", render: (x) => usd(centsToMicros(x.p.feeCents)) },
            { label: "Net", align: "right", render: (x) => usd(centsToMicros(x.p.amountCents - x.p.taxCents - x.p.feeCents)) },
          ]} rows={rows} />
        </Panel>
        <Panel title="Refunds">
          <Table cols={[
            { label: "Customer", render: (f: (typeof refunds)[number]) => f.email },
            { label: "Amount", align: "right", render: (f) => usd(centsToMicros(f.amountCents)) },
            { label: "Reels removed", align: "right", render: (f) => int(f.creditsRemoved) },
          ]} rows={refunds} empty="No refunds in this range." />
        </Panel>
      </div>
    </>
  );
}

import { Kpi, PageHead, Panel, Pill, Table, ExportLink } from "@/components/admin/parts";
import { mean } from "@/lib/admin/core";
import { day, int, usd } from "@/lib/admin/format";
import { customers } from "@/lib/admin/views";

export const metadata = { title: "Customers" };

export default async function CustomersPage() {
  const rows = (await customers()).filter((c) => c.purchases > 0);
  const ltv = mean(rows.map((c) => c.netPaid));
  return (
    <>
      <PageHead title="Customers" hint="Everyone who has paid, all time. Lifetime value is net of VAT and refunds; margin also takes off Stripe fees and what their videos cost.">
        <ExportLink href="/api/admin/export/customers">CSV</ExportLink>
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Paying customers" value={int(rows.length)} />
        <Kpi label="Average lifetime value" value={usd(ltv)} />
        <Kpi label="Average margin" value={usd(mean(rows.map((c) => c.margin)))} />
        <Kpi label="Repeat buyers" value={int(rows.filter((c) => c.purchases > 1).length)} sub="Bought more than once" />
      </div>
      <div className="mt-6">
        <Panel title="All paying customers" hint="Sorted by lifetime value.">
          <Table href={(c) => `/admin/customers/${c.userId}`} cols={[
            { label: "Customer", render: (c: (typeof rows)[number]) => c.email },
            { label: "Plan", render: (c) => (c.plan ? <Pill tone={c.plan === "active" ? "ok" : "warn"}>{c.plan}</Pill> : "–") },
            { label: "First paid", render: (c) => day(c.firstPaid) },
            { label: "Purchases", align: "right", render: (c) => int(c.purchases) },
            { label: "Lifetime value", align: "right", render: (c) => usd(c.netPaid) },
            { label: "Reels used / bought", align: "right", render: (c) => `${int(c.reelsUsed)} / ${int(c.reelsBought)}` },
            { label: "Reels left", align: "right", render: (c) => int(c.reelsLeft) },
            { label: "Cost to serve", align: "right", render: (c) => usd(c.cost + c.fees) },
            { label: "Margin", align: "right", render: (c) => <span className={c.margin < 0 ? "text-brand-ink" : ""}>{usd(c.margin)}</span> },
          ]} rows={rows} empty="No paying customers yet." />
        </Panel>
      </div>
    </>
  );
}

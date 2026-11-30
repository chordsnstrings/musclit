import { desc } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { addFixedCost, addInfraRate, addModelPrice, deleteFixedCost } from "@/app/admin/actions";
import { ActionForm, Input, Select } from "@/components/admin/forms";
import { PageHead, Panel, Table } from "@/components/admin/parts";
import { centsToMicros } from "@/lib/admin/core";
import { usd } from "@/lib/admin/format";

export const metadata = { title: "Costs & prices" };
const RATE_LABEL: Record<string, string> = { cpu_hour: "Worker CPU, per CPU-hour", storage_gb_month: "Storage, per GB-month", egress_gb: "Downloads, per GB" };

export default async function SettingsPage() {
  const [models, infra, fixed] = await Promise.all([
    db.select().from(schema.modelPrices).orderBy(schema.modelPrices.model, desc(schema.modelPrices.effectiveFrom)),
    db.select().from(schema.infraRates).orderBy(schema.infraRates.kind, desc(schema.infraRates.effectiveFrom)),
    db.select().from(schema.fixedCosts).orderBy(desc(schema.fixedCosts.month), schema.fixedCosts.label),
  ]);
  const today = new Date().toISOString().slice(0, 10), month = today.slice(0, 7);
  return (
    <>
      <PageHead title="Costs & prices" hint="Prices are dated: a new row applies to videos made on or after its date, so history never changes. Every change is in the audit log." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Claude model prices" hint="USD per million tokens.">
          <Table cols={[
            { label: "Model", render: (m: (typeof models)[number]) => m.model },
            { label: "From", render: (m) => String(m.effectiveFrom) },
            { label: "Input", align: "right", render: (m) => usd(m.inputPerMtokMicros) },
            { label: "Output", align: "right", render: (m) => usd(m.outputPerMtokMicros) },
          ]} rows={models} empty="No prices yet: Claude costs show as $0." />
          <ActionForm action={addModelPrice} submit="Add price" className="mt-5 border-t border-line pt-4">
            <Input label="Model id" name="model" required placeholder="claude-haiku-5-5" />
            <Input label="From date" name="from" required defaultValue={today} />
            <Input label="Input $ / M tokens" name="input" required inputMode="decimal" placeholder="0.10" />
            <Input label="Output $ / M tokens" name="output" required inputMode="decimal" placeholder="0.50" />
          </ActionForm>
        </Panel>
        <Panel title="Infrastructure rates" hint="What one unit of worker time, storage or download costs.">
          <Table cols={[
            { label: "Rate", render: (r: (typeof infra)[number]) => RATE_LABEL[r.kind] ?? r.kind },
            { label: "From", render: (r) => String(r.effectiveFrom) },
            { label: "Price", align: "right", render: (r) => usd(r.rateMicros, { precise: true }) },
          ]} rows={infra} empty="No rates yet: compute and storage show as $0." />
          <ActionForm action={addInfraRate} submit="Add rate" className="mt-5 border-t border-line pt-4">
            <Select label="Rate" name="kind" options={Object.entries(RATE_LABEL)} />
            <Input label="From date" name="from" required defaultValue={today} />
            <Input label="Price in $" name="rate" required inputMode="decimal" placeholder="0.0167" />
          </ActionForm>
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Fixed monthly costs" hint="Bills not counted per video: database, web server, email, domain. Worker CPU is already counted per video, so don't add the worker machine here.">
          <Table cols={[
            { label: "Month", render: (f: (typeof fixed)[number]) => f.month },
            { label: "What", render: (f) => f.label },
            { label: "Amount", align: "right", render: (f) => usd(centsToMicros(f.amountCents)) },
            { label: "", render: (f) => (
              <form action={deleteFixedCost}><input type="hidden" name="id" value={f.id} /><button className="press text-sm text-muted underline-offset-4 hover:text-brand-ink hover:underline">Remove</button></form>
            ) },
          ]} rows={fixed} empty="No fixed costs entered." />
          <ActionForm action={addFixedCost} submit="Add cost" className="mt-5 border-t border-line pt-4">
            <Input label="Month" name="month" type="month" required defaultValue={month} />
            <Input label="What" name="label" required placeholder="Managed Postgres" />
            <Input label="Amount in $" name="amount" required inputMode="decimal" placeholder="15.00" />
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}

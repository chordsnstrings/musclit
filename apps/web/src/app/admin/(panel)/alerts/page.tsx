import { desc } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { resolveAlert, runAlertChecks } from "@/app/admin/actions";
import { ActionForm } from "@/components/admin/forms";
import { PageHead, Panel, Pill, Table } from "@/components/admin/parts";
import { COST_LIMIT_MICROS, FAILURE_LIMIT } from "@/lib/admin/alerts";
import { dateTime, usd } from "@/lib/admin/format";

export const metadata = { title: "Alerts" };

export default async function AlertsPage() {
  const rows = await db.select().from(schema.alerts).orderBy(desc(schema.alerts.createdAt)).limit(200);
  return (
    <>
      <PageHead title="Alerts" hint={`Emailed to the admins when found. Checks: average cost per video above ${usd(COST_LIMIT_MICROS, { precise: true })} (24 h), failure rate above ${FAILURE_LIMIT * 100}% in an hour, a failed Stripe webhook, a payment that granted no Reels. They run every 15 minutes on the server (POST /api/cron/alerts).`} />
      <Panel title="Check now" hint="Runs the four checks immediately.">
        <ActionForm action={runAlertChecks} submit="Run checks"><span /></ActionForm>
      </Panel>
      <div className="mt-6">
        <Panel title="History">
          <Table cols={[
            { label: "Found", render: (a: (typeof rows)[number]) => dateTime(a.createdAt) },
            { label: "Kind", render: (a) => <Pill tone={a.resolvedAt ? "muted" : "bad"}>{a.kind.replace(/_/g, " ")}</Pill> },
            { label: "What happened", render: (a) => <span className="whitespace-normal">{a.message}</span>, className: "max-w-xl" },
            { label: "Emailed", render: (a) => (a.emailedAt ? "Yes" : "No") },
            { label: "", render: (a) => (a.resolvedAt ? <span className="text-sm text-muted">Resolved {dateTime(a.resolvedAt)}</span> : (
              <form action={resolveAlert}><input type="hidden" name="id" value={a.id} /><button className="press text-sm font-medium underline underline-offset-4">Mark resolved</button></form>
            )) },
          ]} rows={rows} empty="No alerts yet." />
        </Panel>
      </div>
    </>
  );
}

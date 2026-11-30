import { desc } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { PageHead, Panel, Table, ExportLink } from "@/components/admin/parts";
import { dateTime } from "@/lib/admin/format";

export const metadata = { title: "Audit log" };

export default async function AuditPage() {
  const rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(500);
  return (
    <>
      <PageHead title="Audit log" hint="Every admin action: changes, exports and alert checks. Entries can't be edited or removed from here.">
        <ExportLink href="/api/admin/export/audit">CSV</ExportLink>
      </PageHead>
      <Panel title="Latest 500">
        <Table cols={[
          { label: "When", render: (a: (typeof rows)[number]) => dateTime(a.createdAt) },
          { label: "Who", render: (a) => a.actorEmail ?? "–" },
          { label: "Action", render: (a) => <span className="font-mono text-xs">{a.action}</span> },
          { label: "Target", render: (a) => <span className="font-mono text-xs">{a.target ?? "–"}</span> },
          { label: "Details", render: (a) => <span className="block max-w-md truncate font-mono text-xs text-muted">{a.details ? JSON.stringify(a.details) : "–"}</span> },
          { label: "IP", render: (a) => <span className="font-mono text-xs">{a.ip ?? "–"}</span> },
        ]} rows={rows} empty="No admin actions yet." />
      </Panel>
    </>
  );
}

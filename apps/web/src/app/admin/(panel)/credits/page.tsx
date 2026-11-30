import Link from "next/link";
import { adjustReels } from "@/app/admin/actions";
import { ActionForm, Input } from "@/components/admin/forms";
import { Kpi, PageHead, Panel, Table, ExportLink } from "@/components/admin/parts";
import { liabilityAt } from "@/lib/admin/core";
import { loadEvents } from "@/lib/admin/data";
import { dateTime, int, usd } from "@/lib/admin/format";
import { creditSummary } from "@/lib/admin/views";

export const metadata = { title: "Credits" };

export default async function CreditsPage() {
  const [sum, events] = await Promise.all([creditSummary(), loadEvents()]);
  const owed = liabilityAt(events, new Date());
  const count = (k: string) => events.filter((e) => e.kind === k).reduce((a, e) => a + e.delta, 0);
  const latest = events.slice(0, 200);
  return (
    <>
      <PageHead title="Credits (Reels)" hint="Every Reel granted, used, given back and still owed. Unused Reels never expire, so they are a liability at their net price until used.">
        <ExportLink href="/api/admin/export/ledger">Ledger CSV</ExportLink>
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Reels owed" value={int(owed.reels)} sub={`${int(sum.usersWithReels)} customers hold some`} />
        <Kpi label="Liability" value={usd(owed.value)} sub="Unused Reels at their net price" />
        <Kpi label="Granted · used" value={`${int(count("grant"))} · ${int(-count("spend") - count("render_refund"))}`} sub={`${int(count("render_refund"))} given back after failed renders`} />
        <Kpi label="Refunded · adjusted" value={`${int(-count("purchase_refund"))} · ${int(count("adjust"))}`} sub="Removed by refunds · manual changes" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Outstanding by source" hint="Monthly Reels are spent first, then the oldest lot.">
          <Table cols={[
            { label: "Source", render: (r: (typeof sum.bySource)[number]) => r.source },
            { label: "Granted", align: "right", render: (r) => int(r.credits) },
            { label: "Left", align: "right", render: (r) => int(r.remaining) },
            { label: "Value left", align: "right", render: (r) => usd(r.value) },
          ]} rows={sum.bySource} empty="No Reels granted yet." />
        </Panel>
        <Panel title="Give or take back Reels" hint="Given Reels are free (worth $0 of revenue). Taking back removes unused Reels, oldest first. Every change is in the audit log.">
          <ActionForm action={adjustReels} submit="Save change">
            <Input label="Customer email" name="email" type="email" required placeholder="trainer@example.com" />
            <Input label="Reels (+ to give, − to take)" name="delta" type="number" required placeholder="5" />
            <div className="sm:col-span-2"><Input label="Reason" name="reason" required placeholder="Make-good for a failed upload" /></div>
          </ActionForm>
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Ledger" hint="Latest 200 entries; the CSV has all of them.">
          <Table cols={[
            { label: "When", render: (e: (typeof latest)[number]) => dateTime(e.createdAt) },
            { label: "Customer", render: (e) => <Link className="underline-offset-4 hover:underline" href={`/admin/customers/${e.userId}`}>{e.email}</Link> },
            { label: "Kind", render: (e) => e.kind.replace("_", " ") },
            { label: "Source", render: (e) => e.source ?? "–" },
            { label: "Reels", align: "right", render: (e) => (e.delta > 0 ? `+${e.delta}` : e.delta) },
            { label: "Per Reel", align: "right", render: (e) => usd(e.unitRevenueMicros) },
            { label: "Note", render: (e) => (e.jobId ? <Link className="underline underline-offset-4" href={`/admin/videos/${e.jobId}`}>video</Link> : (e.note ?? "–")) },
          ]} rows={latest} empty="The ledger is empty." />
        </Panel>
      </div>
    </>
  );
}

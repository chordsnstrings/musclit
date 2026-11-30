import { LineChart } from "@/components/admin/charts";
import { Kpi, PageHead, Panel, RangeBar, Table, searchOf } from "@/components/admin/parts";
import { parseRange } from "@/lib/admin/core";
import { int, pct } from "@/lib/admin/format";
import { funnel, type GroupRow, type Stage } from "@/lib/admin/funnel";

export const metadata = { title: "Funnel" };

const STAGES: [Stage, string][] = [["signups", "Signed up"], ["verified", "Verified"], ["uploaded", "Uploaded a clip"], ["made", "Made a Reel"], ["paid", "Paid"]];
const rate = (a: number, b: number) => (b ? a / b : null);

function GroupTable({ rows, label }: { rows: GroupRow[]; label: string }) {
  return (
    <Table cols={[
      { label, render: (g: GroupRow) => <span className="font-mono text-xs">{g.key}</span> },
      { label: "Sign-ups", align: "right", render: (g) => int(g.signups) },
      { label: "Uploaded", align: "right", render: (g) => `${int(g.uploaded)} · ${pct(rate(g.uploaded, g.signups))}` },
      { label: "Made", align: "right", render: (g) => int(g.made) },
      { label: "Paid", align: "right", render: (g) => `${int(g.paid)} · ${pct(rate(g.paid, g.signups))}` },
    ]} rows={rows} empty="No sign-ups in this range." />
  );
}

export default async function FunnelPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const r = parseRange(sp);
  const f = await funnel(r);
  const t = f.total;
  return (
    <>
      <PageHead title="Funnel" hint="Marketing pages to paying trainer. First-party only: page views are counted per page per day with no visitor IDs; each account keeps the page, site and campaign it first arrived from, and the button it signed up with.">
        <RangeBar path="/admin/funnel" range={r} sp={sp} exportTable="funnel" />
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-6">
        <Kpi label="Page views" value={int(f.totalViews)} />
        <Kpi label="Sign-ups" value={int(t.signups)} sub={`${pct(rate(t.signups, f.totalViews))} of views`} />
        {STAGES.slice(1).map(([k, label], i) => (
          <Kpi key={k} label={label} value={int(t[k])} sub={`${pct(rate(t[k], t[STAGES[i][0]]))} of previous`} />
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Views and sign-ups">
          <LineChart unit="int" labels={f.series.map((x) => x.bucket.label)} series={[{ name: "Page views", values: f.series.map((x) => x.views) }, { name: "Sign-ups", values: f.series.map((x) => x.signups) }]} />
        </Panel>
        <Panel title="Where sign-ups drop off" hint="Share of everyone who signed up in the range.">
          <ol className="space-y-3">
            {STAGES.map(([k, label]) => {
              const share = rate(t[k], t.signups) ?? 0;
              return (
                <li key={k}>
                  <div className="flex justify-between text-sm"><span>{label}</span><span className="font-mono tabular">{int(t[k])} · {pct(share)}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-surface"><div className="h-2 rounded-full bg-ink transition-[width] duration-700" style={{ width: `${Math.max(share * 100, t[k] ? 2 : 0)}%` }} /></div>
                </li>
              );
            })}
          </ol>
        </Panel>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="By first page"><GroupTable rows={f.byLanding} label="Landing page" /></Panel>
        <Panel title="By source" hint="utm_source, else the referring site, else direct."><GroupTable rows={f.bySource} label="Source" /></Panel>
        <Panel title="By sign-up button"><GroupTable rows={f.byCta} label="Button" /></Panel>
        <Panel title="By campaign"><GroupTable rows={f.byCampaign} label="utm_campaign" /></Panel>
      </div>
      <div className="mt-6">
        <Panel title="Pages" hint="Views in the range, and sign-ups whose first page it was.">
          <Table cols={[
            { label: "Page", render: (p: (typeof f.pages)[number]) => <span className="font-mono text-xs">{p.path}</span> },
            { label: "Views", align: "right", render: (p) => int(p.views) },
            { label: "First page of sign-ups", align: "right", render: (p) => int(p.signups) },
            { label: "Sign-up rate", align: "right", render: (p) => pct(rate(p.signups, p.views)) },
          ]} rows={f.pages} empty="No page views yet." />
        </Panel>
      </div>
    </>
  );
}

import Link from "next/link";
import { BarChart } from "@/components/admin/charts";
import { Kpi, PageHead, Panel, RangeBar, searchOf } from "@/components/admin/parts";
import { buckets, liabilityAt, parseRange, pnl, ratio, type PnlLine } from "@/lib/admin/core";
import { loadEvents, loadPnl } from "@/lib/admin/data";
import { int, pct, usd } from "@/lib/admin/format";

export const metadata = { title: "P&L" };

type Row = { label: string; get: (l: PnlLine) => number; kind?: "total" | "sub" | "minus" | "count" | "pct" };
const CASH: Row[] = [
  { label: "Gross receipts", get: (l) => l.gross },
  { label: "VAT collected", get: (l) => -l.vat, kind: "minus" },
  { label: "Refunds", get: (l) => -l.refunds, kind: "minus" },
  { label: "Net revenue", get: (l) => l.netCash, kind: "sub" },
  { label: "Stripe fees", get: (l) => -l.feesCash, kind: "minus" },
  { label: "Claude API", get: (l) => -l.claude, kind: "minus" },
  { label: "Compute", get: (l) => -l.compute, kind: "minus" },
  { label: "Storage and bandwidth", get: (l) => -l.storage, kind: "minus" },
  { label: "Gross profit", get: (l) => l.cashGrossProfit, kind: "sub" },
  { label: "Fixed costs", get: (l) => -l.fixed, kind: "minus" },
  { label: "Net profit", get: (l) => l.cashProfit, kind: "total" },
  { label: "Net margin", get: (l) => ratio(l.cashProfit, l.netCash) ?? NaN, kind: "pct" },
  { label: "Reels sold", get: (l) => l.reelsSold, kind: "count" },
];
const EARNED: Row[] = [
  { label: "Earned revenue (Reels used)", get: (l) => l.earned },
  { label: "Refunds of used Reels", get: (l) => -l.refundsEarned, kind: "minus" },
  { label: "Net earned revenue", get: (l) => l.earned - l.refundsEarned, kind: "sub" },
  { label: "Stripe fees (per Reel used)", get: (l) => -l.feesEarned, kind: "minus" },
  { label: "Claude API", get: (l) => -l.claude, kind: "minus" },
  { label: "Compute", get: (l) => -l.compute, kind: "minus" },
  { label: "Storage and bandwidth", get: (l) => -l.storage, kind: "minus" },
  { label: "Gross profit", get: (l) => l.earnedGrossProfit, kind: "sub" },
  { label: "Fixed costs", get: (l) => -l.fixed, kind: "minus" },
  { label: "Net profit", get: (l) => l.earnedProfit, kind: "total" },
  { label: "Net margin", get: (l) => ratio(l.earnedProfit, l.earned - l.refundsEarned) ?? NaN, kind: "pct" },
  { label: "Reels used", get: (l) => l.reelsUsed, kind: "count" },
  { label: "Videos made", get: (l) => l.videos, kind: "count" },
];

const show = (row: Row, v: number) => (row.kind === "pct" ? (Number.isNaN(v) ? "–" : pct(v)) : row.kind === "count" ? int(v) : usd(v, { precise: false }));

export default async function PnlPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchOf(searchParams);
  const view = sp.view === "cash" ? "cash" : "earned";
  const r = parseRange(sp);
  const bks = buckets(r);
  const [d, all] = await Promise.all([loadPnl(r), loadEvents()]);
  const { lines, total } = pnl(bks, r.group, d);
  const rows = view === "cash" ? CASH : EARNED;
  const owed = lines.map((l) => liabilityAt(all, l.bucket.end));
  const viewLink = (v: string) => `/admin/pnl?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, x]) => x) as [string, string][]), view: v })}`;
  const revenue = view === "cash" ? total.netCash : total.earned - total.refundsEarned;
  const profit = view === "cash" ? total.cashProfit : total.earnedProfit;
  return (
    <>
      <PageHead title="Profit and loss" hint={view === "cash"
        ? "Cash view: money counts when it's paid (net of VAT), refunds when they're refunded, Stripe fees when charged."
        : "Earned view: revenue counts when a Reel is used, at that Reel's net price. Unpaid-for Reels sit as a liability until then."}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-[12px] border border-line bg-card p-1" role="tablist" aria-label="P&L view">
            {(["earned", "cash"] as const).map((v) => (
              <Link key={v} role="tab" aria-selected={view === v} href={viewLink(v)} className={`press rounded-[8px] px-3 py-1.5 text-sm capitalize ${view === v ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}>{v === "earned" ? "Earned view" : "Cash view"}</Link>
            ))}
          </div>
          <RangeBar path="/admin/pnl" range={r} sp={{ ...sp, view }} exportTable={`pnl?view=${view}&x=1`} />
        </div>
      </PageHead>
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={view === "cash" ? "Net revenue" : "Net earned revenue"} value={usd(revenue)} />
        <Kpi label="Total costs" value={usd((view === "cash" ? total.feesCash : total.feesEarned) + total.variable + total.fixed)} sub={`Fixed ${usd(total.fixed)} · per video ${usd(total.variable)}`} />
        <Kpi label="Net profit" value={usd(profit)} tone={profit < 0 ? "bad" : "ok"} sub={`Margin ${pct(ratio(profit, revenue))}`} />
        <Kpi label="Unused Reels at the end" value={usd(owed.at(-1)?.value ?? 0)} sub={`${int(owed.at(-1)?.reels ?? 0)} Reels owed to customers`} />
      </div>
      <div className="mt-6">
        <Panel title="By period" hint="Hover a bar for the exact figures; the statement below is the same data.">
          <BarChart labels={lines.map((l) => l.bucket.label)} unit="usd" series={[
            { name: view === "cash" ? "Net revenue" : "Net earned revenue", values: lines.map((l) => (view === "cash" ? l.netCash : l.earned - l.refundsEarned)) },
            { name: "Net profit", values: lines.map((l) => (view === "cash" ? l.cashProfit : l.earnedProfit)) },
          ]} />
        </Panel>
      </div>
      <div className="mt-6">
        <Panel title="Statement">
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="sticky left-0 bg-card py-2 pr-6 text-left font-mono text-[0.66rem] font-medium tracking-[0.12em] text-muted uppercase">Line</th>
                  {lines.map((l) => <th key={l.bucket.key} className="px-3 py-2 text-right font-mono text-[0.66rem] font-medium tracking-[0.08em] whitespace-nowrap text-muted uppercase">{l.bucket.label}</th>)}
                  <th className="px-3 py-2 text-right font-mono text-[0.66rem] font-medium tracking-[0.12em] text-ink uppercase">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className={`border-b border-line/70 ${row.kind === "total" ? "border-t border-t-ink font-semibold" : row.kind === "sub" ? "font-medium" : ""}`}>
                    <td className={`sticky left-0 bg-card py-2 pr-6 whitespace-nowrap ${row.kind === "minus" ? "pl-3 text-muted" : ""}`}>{row.label}</td>
                    {lines.map((l) => {
                      const v = row.get(l);
                      return <td key={l.bucket.key} className={`px-3 py-2 text-right font-mono tabular whitespace-nowrap ${row.kind === "total" && v < 0 ? "text-brand-ink" : row.kind === "minus" ? "text-muted" : ""}`}>{show(row, v)}</td>;
                    })}
                    <td className={`px-3 py-2 text-right font-mono tabular whitespace-nowrap ${row.kind === "total" && row.get(total) < 0 ? "text-brand-ink" : ""}`}>{show(row, row.get(total))}</td>
                  </tr>
                ))}
                <tr className="border-t border-line">
                  <td className="sticky left-0 bg-card py-2 pr-6 text-muted">Unused Reels owed (end of period)</td>
                  {owed.map((o, i) => <td key={i} className="px-3 py-2 text-right font-mono text-muted tabular">{usd(o.value, { precise: false })}</td>)}
                  <td className="px-3 py-2 text-right font-mono tabular">{usd(owed.at(-1)?.value ?? 0, { precise: false })}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-muted">Per-video costs count when the video was made, failed renders included (their Reel is given back). Fixed costs are spread evenly over the days of their month. VAT is collected for the tax office and is never revenue.</p>
        </Panel>
      </div>
    </>
  );
}

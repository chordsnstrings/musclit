import Link from "next/link";
import type { ReactNode } from "react";
import { PRESETS, type Range } from "@/lib/admin/core";

/** Admin building blocks on the same system as the app (paper, ink, hairlines, mono labels, tabular numbers). */

const qs = (base: Record<string, string | undefined>, patch: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

const PRESET_LABEL: Record<string, string> = { "7d": "7 days", "30d": "30 days", "90d": "90 days", mtd: "This month", ytd: "This year", "12m": "12 months" };

/** Date range and grouping as plain links (shareable URLs, no client code) plus the CSV download for this view. */
export function RangeBar({ path, range, sp, exportTable }: { path: string; range: Range; sp: Record<string, string | undefined>; exportTable?: string }) {
  const base = { range: range.preset === "custom" ? undefined : range.preset, from: sp.from, to: sp.to, group: sp.group };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1 rounded-[12px] border border-line bg-card p-1">
        {PRESETS.map((p) => (
          <Link key={p} href={`${path}${qs({ group: sp.group }, { range: p })}`}
            className={`press rounded-[8px] px-2.5 py-1.5 text-sm ${range.preset === p ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}>{PRESET_LABEL[p]}</Link>
        ))}
      </div>
      <div className="flex gap-1 rounded-[12px] border border-line bg-card p-1">
        {(["day", "week", "month"] as const).map((g) => (
          <Link key={g} href={`${path}${qs(base, { group: g })}`}
            className={`press rounded-[8px] px-2.5 py-1.5 text-sm capitalize ${range.group === g ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}>{g}</Link>
        ))}
      </div>
      {exportTable && <span className="ml-auto"><ExportLink href={`/api/admin/export/${exportTable}${exportTable.includes("?") ? qs(base, {}).replace("?", "&") : qs(base, {})}`} /></span>}
    </div>
  );
}

export function PageHead({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 animate-rise">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em]">{title}</h1>
      {hint && <p className="mt-1 max-w-2xl text-sm text-muted">{hint}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function Kpi({ label, value, sub, tone, href }: { label: string; value: string; sub?: ReactNode; tone?: "bad" | "ok"; href?: string }) {
  const body = (
    <>
      <p className="font-mono text-[0.68rem] tracking-[0.14em] text-muted uppercase">{label}</p>
      <p className={`mt-2 text-[1.6rem] leading-none font-semibold tracking-[-0.03em] tabular ${tone === "bad" ? "text-brand-ink" : ""}`}>{value}</p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
    </>
  );
  const cls = "block rounded-[14px] border border-line bg-card p-4";
  return href ? <Link href={href} className={`press ${cls} hover:border-ink`}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Panel({ title, hint, children, aside }: { title: string; hint?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-[16px] border border-line bg-card p-5 animate-rise">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div><h2 className="font-semibold tracking-[-0.01em]">{title}</h2>{hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}</div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export type Column<T> = { label: string; render: (row: T) => ReactNode; align?: "right" | "left"; className?: string };

export function Table<T>({ cols, rows, href, empty = "Nothing here for this range.", foot }: {
  cols: Column<T>[]; rows: T[]; href?: (row: T) => string; empty?: string; foot?: ReactNode[];
}) {
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="w-full min-w-max border-collapse text-sm">
        <thead>
          <tr className="border-b border-line">
            {cols.map((c) => (
              <th key={c.label} className={`py-2 pr-4 font-mono text-[0.66rem] font-medium tracking-[0.12em] whitespace-nowrap text-muted uppercase ${c.align === "right" ? "text-right" : "text-left"}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={cols.length} className="py-6 text-muted">{empty}</td></tr>}
          {rows.map((r, i) => (
            <tr key={i} className="group border-b border-line/70 transition-colors hover:bg-paper">
              {cols.map((c, k) => (
                <td key={c.label} className={`py-2.5 pr-4 whitespace-nowrap ${c.align === "right" ? "text-right font-mono tabular" : ""} ${c.className ?? ""}`}>
                  {href && k === 0 ? <Link href={href(r)} className="font-medium underline-offset-4 group-hover:underline">{c.render(r)}</Link> : c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="border-t border-ink">
              {foot.map((f, i) => <td key={i} className={`py-2.5 pr-4 font-semibold whitespace-nowrap ${i === 0 ? "" : "text-right font-mono tabular"}`}>{f}</td>)}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

export function Pill({ tone = "muted", children }: { tone?: "ok" | "warn" | "bad" | "muted" | "ink"; children: ReactNode }) {
  const t = { ok: "bg-ok/10 text-ok", warn: "bg-warn-bg text-warn", bad: "bg-bad-bg text-brand-ink", muted: "bg-surface text-muted", ink: "bg-ink text-paper" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
}

export const STATUS_TONE: Record<string, "ok" | "warn" | "bad" | "muted" | "ink"> = {
  done: "ok", failed: "bad", rejected: "bad", qc_warning: "warn", review: "ink", rendering: "ink", queued: "ink", analysing: "ink", expired: "muted",
};

export const searchOf = async (p: Promise<Record<string, string | string[] | undefined>>) =>
  Object.fromEntries(Object.entries(await p).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;

/** A CSV download (a file from a route handler, not a page, so a plain link). */
export function ExportLink({ href, children = "CSV" }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} download className="press inline-flex h-9 items-center gap-2 rounded-[10px] border border-ink/80 px-3 text-sm font-medium hover:bg-ink/[0.04]">
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M10 3v10m0 0-4-4m4 4 4-4M4 16h12" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {children}
    </a>
  );
}

"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

export const NAV = [
  ["/admin", "Overview"], ["/admin/pnl", "P&L"], ["/admin/costs", "Cost per video"], ["/admin/videos", "Videos"],
  ["/admin/funnel", "Funnel"], ["/admin/customers", "Customers"], ["/admin/subscribers", "Subscribers"], ["/admin/purchases", "Purchases"], ["/admin/credits", "Credits"],
  ["/admin/alerts", "Alerts"], ["/admin/audit", "Audit log"], ["/admin/settings", "Costs & prices"],
] as const;

/** Sidebar on desktop, a scrolling tab row on phones. Keeps the date range when moving between pages. */
export function AdminNav({ alerts }: { alerts: number }) {
  const path = usePathname();
  const sp = useSearchParams();
  const keep = new URLSearchParams([...sp.entries()].filter(([k]) => ["range", "from", "to", "group"].includes(k))).toString();
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  return (
    <nav aria-label="Admin" className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {NAV.map(([href, label], i) => (
        <Link key={href} href={keep ? `${href}?${keep}` : href} aria-current={active(href) ? "page" : undefined}
          className={`press group flex flex-none items-center gap-3 rounded-[10px] px-3 py-2 text-sm whitespace-nowrap ${active(href) ? "bg-ink text-paper" : "text-ink-2 hover:bg-card"}`}>
          <span className={`hidden font-mono text-[0.65rem] tracking-wider lg:inline ${active(href) ? "text-paper/60" : "text-muted"}`}>{String(i + 1).padStart(2, "0")}</span>
          {label}
          {href === "/admin/alerts" && alerts > 0 && <span className="ml-auto rounded-full bg-brand px-1.5 font-mono text-[0.65rem] text-white">{alerts}</span>}
        </Link>
      ))}
    </nav>
  );
}

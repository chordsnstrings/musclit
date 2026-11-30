"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Phone menu: a sheet under the header. */
export function MobileMenu({ nav }: { nav: [string, string][] }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [seen, setSeen] = useState(path);
  if (seen !== path) { setSeen(path); setOpen(false); } // close on navigation
  return (
    <div className="md:hidden">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} className="press grid size-9 place-items-center rounded-full border border-line-2">
        <span className="relative block h-2.5 w-4">
          <span className={`absolute left-0 h-px w-4 bg-ink transition-transform duration-300 ${open ? "top-1/2 rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 h-px w-4 bg-ink transition-transform duration-300 ${open ? "top-1/2 -rotate-45" : "bottom-0"}`} />
        </span>
      </button>
      {open && (
        <nav aria-label="Menu" className="absolute inset-x-0 top-full border-b border-line bg-paper px-5 pt-2 pb-6 shadow-[0_20px_40px_-20px_rgba(0,0,0,.15)] animate-sheet">
          <ul className="stagger divide-y divide-line">
            {[...nav, ["/faq", "Questions"], ["/login", "Log in"]].map(([href, label]) => (
              <li key={href}><Link href={href} className="flex items-center justify-between py-4 text-lg font-medium tracking-[-0.02em]">{label}<span aria-hidden className="text-muted">→</span></Link></li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

/** Phone-only bar with the main action, shown once the hero's own button has scrolled away. */
export function StickyCta({ from = "sticky" }: { from?: string }) {
  const [show, setShow] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setShow(window.scrollY > 640 && window.innerHeight + window.scrollY < document.body.scrollHeight - 420);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  return (
    <div aria-hidden={!show} className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/92 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md transition-transform duration-500 ease-[var(--ease-out-soft)] md:hidden ${show ? "translate-y-0" : "translate-y-full"}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-[-0.01em]">Free check, then $2 a Reel</p>
          <p className="truncate text-xs text-muted">No watermark. Reels never expire.</p>
        </div>
        <Link href={`/signup?from=${from}${path === "/" ? "" : encodeURIComponent(path)}`} tabIndex={show ? 0 : -1} data-cta="sticky"
          className="press flex-none rounded-full bg-ink px-5 py-3 text-sm font-medium text-paper">Start</Link>
      </div>
    </div>
  );
}

/**
 * First-touch attribution and page views, first-party only (no third-party trackers, no cross-site IDs).
 * Remembers where a visitor first came from (page, referrer site, utm_*) in a cookie that sign-up reads,
 * and counts a page view per path per day. Shown in /admin/funnel.
 */
export function Track() {
  const path = usePathname();
  useEffect(() => {
    try {
      if (!document.cookie.includes("ml_src=")) {
        const q = new URLSearchParams(location.search);
        const ref = document.referrer ? new URL(document.referrer).hostname : "";
        const src = {
          l: path.slice(0, 120), r: ref === location.hostname ? "" : ref.slice(0, 80),
          s: (q.get("utm_source") ?? "").slice(0, 60), m: (q.get("utm_medium") ?? "").slice(0, 60), c: (q.get("utm_campaign") ?? "").slice(0, 80),
        };
        document.cookie = `ml_src=${encodeURIComponent(JSON.stringify(src))}; Max-Age=${60 * 60 * 24 * 90}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
      }
      navigator.sendBeacon?.("/api/t", JSON.stringify({ p: path }));
    } catch { /* never let tracking break a page */ }
  }, [path]);
  return null;
}

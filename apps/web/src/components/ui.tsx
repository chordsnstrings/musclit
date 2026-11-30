import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/*
 * Shared building blocks (design system in globals.css). One phone-width column on a 4-column grid, a sticky bottom
 * bar for the one main action, mono labels for structure, hairlines instead of boxes and shadows.
 */

export function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="Back"
      className="press group inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card hover:border-line-2">
      <svg viewBox="0 0 20 20" className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M12.5 4.5 7 10l5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

export function Screen({ children, action, back, title, eyebrow, aside }: {
  children?: ReactNode; action?: ReactNode; back?: string; title?: string; eyebrow?: string; aside?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="flex h-12 items-center justify-between animate-fade">
        {back ? <BackLink href={back} /> : <Wordmark />}
        {aside}
      </header>
      {(eyebrow || title) && (
        <div className="mt-6 animate-rise">
          {eyebrow && <Label>{eyebrow}</Label>}
          {title && <h1 className="mt-2 text-[2rem] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">{title}</h1>}
        </div>
      )}
      <div className="flex-1 py-6 animate-rise [animation-delay:60ms]">{children}</div>
      {action && (
        <div className="safe-bottom sticky bottom-0 -mx-5 space-y-2.5 border-t border-line bg-paper/90 px-5 pt-3 backdrop-blur-md animate-rise [animation-delay:120ms]">
          {action}
        </div>
      )}
    </main>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`text-[1.05rem] font-semibold tracking-[-0.02em] ${className}`}>Musclit<span className="text-brand">.</span></span>;
}

/** Small mono label: section names, eyebrows, counters. */
export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-[0.7rem] font-medium tracking-[0.14em] text-muted uppercase ${className}`}>{children}</p>;
}

/** A numbered section with a hairline on top: "01  Style". */
export function Section({ n, label, hint, children, className = "" }: { n?: number; label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`border-t border-line pt-4 ${className}`}>
      <div className="grid grid-cols-4 gap-4">
        <Label className="col-span-1 pt-0.5">{n !== undefined ? String(n).padStart(2, "0") : ""}</Label>
        <div className="col-span-3">
          <h2 className="text-[1.05rem] font-semibold tracking-[-0.01em]">{label}</h2>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const base = "press group relative inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] px-6 text-[1rem] font-medium tracking-[-0.01em] disabled:opacity-40";
const styles = {
  primary: "bg-ink text-paper hover:bg-ink-2",
  secondary: "border border-ink/80 bg-transparent text-ink hover:bg-ink/[0.04]",
  ghost: "h-11 text-muted underline-offset-4 hover:text-ink hover:underline",
};
const Arrow = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
    <path d="M4 10h11M11 5.5 15.5 10 11 14.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function Button({ variant = "primary", className = "", arrow, busy, children, ...p }: ComponentProps<"button"> & {
  variant?: keyof typeof styles; arrow?: boolean; busy?: boolean;
}) {
  return (
    <button className={`${base} ${styles[variant]} ${className}`} aria-busy={busy || undefined} {...p}>
      {children}{busy ? <Dots /> : arrow && <Arrow />}
    </button>
  );
}

export function LinkButton({ variant = "primary", className = "", arrow, children, ...p }: ComponentProps<typeof Link> & { variant?: keyof typeof styles; arrow?: boolean }) {
  return <Link className={`${base} ${styles[variant]} ${className}`} {...p}>{children}{arrow && <Arrow />}</Link>;
}

/** Three breathing dots: "working on it". */
export function Dots({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex gap-1 ${className}`} aria-hidden>
      {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 rounded-full bg-current animate-breathe" style={{ animationDelay: `${i * 160}ms` }} />)}
    </span>
  );
}

export function Field({ label, hint, ...p }: ComponentProps<"input"> & { label: string; hint?: string }) {
  const hintId = hint ? `hint-${label.toLowerCase().replace(/\W+/g, "-")}` : undefined;
  return (
    <div>
      <label className="block">
        <span className="mb-2 block font-mono text-[0.7rem] font-medium tracking-[0.14em] text-muted uppercase">{label}</span>
        <input className="h-14 w-full rounded-[12px] border border-line bg-card px-4 outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted/70 hover:border-line-2 focus:border-ink focus:shadow-[0_0_0_4px_rgba(20,20,20,0.06)]"
          aria-describedby={hintId} {...p} />
      </label>
      {hint && <span id={hintId} className="mt-1.5 block text-sm text-muted">{hint}</span>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad" | "ok"; children: ReactNode }) {
  const t = { info: "border-ink bg-card", warn: "border-warn bg-warn-bg", bad: "border-brand bg-bad-bg", ok: "border-ok bg-card" }[tone];
  return <div role={tone === "bad" ? "alert" : "status"} className={`rounded-r-[12px] border-l-2 px-4 py-3 text-[0.95rem] leading-relaxed animate-rise ${t}`}>{children}</div>;
}

/** A tappable row in a hairline list, with a chevron that nudges on hover. */
export function Row({ href, title, meta, lead, trail }: { href: string; title: ReactNode; meta?: ReactNode; lead?: ReactNode; trail?: ReactNode }) {
  return (
    <Link href={href} className="press group flex items-center gap-4 py-4">
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium tracking-[-0.01em]">{title}</span>
        {meta && <span className="mt-0.5 block text-sm text-muted">{meta}</span>}
      </span>
      {trail}
      <svg viewBox="0 0 20 20" className="h-4 w-4 flex-none text-muted transition-transform duration-200 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M7.5 4.5 13 10l-5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

/** Thin progress line with a moving sheen while work is going on. */
export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label}
      className="relative h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className="relative h-full overflow-hidden rounded-full bg-ink transition-[width] duration-700 ease-[var(--ease-out-soft)]" style={{ width: `${Math.max(3, Math.min(100, value))}%` }}>
        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-shimmer" />
      </div>
    </div>
  );
}

/** A status dot; breathes while something is working. */
export function StatusDot({ tone }: { tone: "work" | "ok" | "warn" | "bad" | "muted" }) {
  const c = { work: "bg-ink animate-breathe", ok: "bg-ok", warn: "bg-warn", bad: "bg-brand", muted: "bg-line-2" }[tone];
  return <span className={`inline-block h-2 w-2 flex-none rounded-full ${c}`} aria-hidden />;
}

export function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="press flex w-full items-center justify-between gap-4 py-3.5 text-left">
      <span><span className="block font-medium">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <span className={`relative h-7 w-12 flex-none rounded-full transition-colors duration-300 ${on ? "bg-ink" : "bg-line-2"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-card shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-[left] duration-300 ease-[var(--ease-spring)] ${on ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

/** A check mark that springs in. */
export function Tick({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-4 w-4 animate-pop ${className}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

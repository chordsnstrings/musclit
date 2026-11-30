import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** One phone-width column with a sticky bottom area for the main action (one main action per screen). */
export function Screen({ children, action, back, title, eyebrow }: {
  children?: ReactNode; action?: ReactNode; back?: string; title?: string; eyebrow?: string;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
      {back && (
        <Link href={back} className="-ml-1 mb-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-2xl" aria-label="Back">
          ←
        </Link>
      )}
      {eyebrow && <p className="text-sm font-medium text-muted">{eyebrow}</p>}
      {title && <h1 className="mt-1 text-[1.75rem] leading-tight font-bold">{title}</h1>}
      <div className="flex-1 py-4">{children}</div>
      {action && <div className="safe-bottom sticky bottom-0 -mx-5 space-y-3 bg-white/95 px-5 pt-3 backdrop-blur">{action}</div>}
    </main>
  );
}

const base = "flex h-14 w-full items-center justify-center rounded-full px-6 text-[1.05rem] font-semibold transition active:scale-[0.99] disabled:opacity-50";
const styles = { primary: "bg-ink text-white", secondary: "border-2 border-ink bg-white text-ink", ghost: "text-ink underline-offset-4 hover:underline h-11" };

export function Button({ variant = "primary", className = "", ...p }: ComponentProps<"button"> & { variant?: keyof typeof styles }) {
  return <button className={`${base} ${styles[variant]} ${className}`} {...p} />;
}

export function LinkButton({ variant = "primary", className = "", ...p }: ComponentProps<typeof Link> & { variant?: keyof typeof styles }) {
  return <Link className={`${base} ${styles[variant]} ${className}`} {...p} />;
}

export function Field({ label, hint, ...p }: ComponentProps<"input"> & { label: string; hint?: string }) {
  const hintId = hint ? `hint-${label.toLowerCase().replace(/\W+/g, "-")}` : undefined;
  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{label}</span>
        <input className="h-14 w-full rounded-2xl border border-line bg-surface px-4 outline-none focus:border-ink focus:bg-white"
          aria-describedby={hintId} {...p} />
      </label>
      {hint && <span id={hintId} className="mt-1 block text-sm text-muted">{hint}</span>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad" | "ok"; children: ReactNode }) {
  const t = { info: "bg-surface text-ink", warn: "bg-warn-bg text-warn", bad: "bg-bad-bg text-brand-ink", ok: "bg-green-50 text-ok" }[tone];
  return <div role={tone === "bad" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-[0.95rem] leading-snug ${t}`}>{children}</div>;
}

"use client";
import { useActionState } from "react";
import type { ActionState } from "@/app/admin/actions";
import { Dots } from "../ui";

/** A small admin form bound to a server action, with inline result and pending state. */
export function ActionForm({ action, children, submit, className = "" }: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>; children: React.ReactNode; submit: string; className?: string;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={`space-y-3 ${className}`}>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="press inline-flex h-10 items-center gap-2 rounded-[10px] bg-ink px-4 text-sm font-medium text-paper disabled:opacity-50">
          {submit}{pending && <Dots />}
        </button>
        {state?.ok && <p role="status" className="text-sm text-ok animate-fade">{state.ok}</p>}
        {state?.error && <p role="alert" className="text-sm text-brand-ink animate-fade">{state.error}</p>}
      </div>
    </form>
  );
}

export function Input({ label, ...p }: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[0.66rem] tracking-[0.12em] text-muted uppercase">{label}</span>
      <input className="h-10 w-full rounded-[10px] border border-line bg-paper px-3 text-sm outline-none focus:border-ink" {...p} />
    </label>
  );
}

export function Select({ label, options, ...p }: React.ComponentProps<"select"> & { label: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[0.66rem] tracking-[0.12em] text-muted uppercase">{label}</span>
      <select className="h-10 w-full rounded-[10px] border border-line bg-paper px-3 text-sm outline-none focus:border-ink" {...p}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

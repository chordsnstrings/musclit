"use client";
import { useEffect, useState } from "react";
import { Dots, LinkButton, Tick } from "./ui";

/** Reels arrive by webhook a moment after paying: wait for them, then carry on where the trainer was. */
export function PaymentDone({ start, then }: { start: number; then: string }) {
  const [left, setLeft] = useState(start);
  const [tries, setTries] = useState(0);
  const arrived = left > start || (start > 0 && tries > 0);
  useEffect(() => {
    if (arrived || tries > 20) return;
    const t = setTimeout(async () => {
      const r = await fetch("/api/billing/status", { cache: "no-store" }).catch(() => null);
      if (r?.ok) setLeft((await r.json()).reelsLeft);
      setTries((n) => n + 1);
    }, 1500);
    return () => clearTimeout(t);
  }, [arrived, tries]);
  return (
    <div className="space-y-6">
      <div className="rounded-[16px] border border-line bg-card p-5" aria-live="polite">
        {arrived ? (
          <p className="flex items-center gap-3 text-[1.2rem] font-semibold tracking-[-0.02em]"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-ok text-white"><Tick /></span>Payment received</p>
        ) : (
          <p className="flex items-center gap-3 text-[1.2rem] font-semibold tracking-[-0.02em]">Adding your Reels <Dots /></p>
        )}
        <p className="mt-3 font-mono text-sm text-muted">Reels left: <span className="text-ink tabular">{left}</span></p>
        {!arrived && tries > 20 && <p className="mt-2 text-sm text-muted">This is taking longer than usual. Your payment is safe; your Reels will appear in a minute.</p>}
      </div>
      <LinkButton href={then} arrow>{then.startsWith("/app/reels/") ? "Make my Reel" : "Done"}</LinkButton>
    </div>
  );
}

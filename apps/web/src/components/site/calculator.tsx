"use client";
import { useState } from "react";
import { Label } from "@/components/ui";

type Props = { single: number; batch: { price: number; credits: number }; plan: { price: number; credits: number }; editor?: { low: number; high: number } | null };

const money = (n: number) => `$${n < 100 ? n.toFixed(2) : Math.round(n).toLocaleString("en-US")}`;

/** What a month of Reels costs you now (time or an editor) against Musclit's cheapest option. All maths, no claims. */
export function SavingsCalculator({ single, batch, plan, editor }: Props) {
  const [reels, setReels] = useState(8);
  const [mins, setMins] = useState(45);
  const [rate, setRate] = useState(40);
  const OWN_MINS = 5; // filming aside: upload, check the plan, download
  const hours = (reels * Math.max(0, mins - OWN_MINS)) / 60;
  const options = [
    { k: "Single Reels", cost: reels * single },
    { k: "Monthly plan", cost: plan.price + Math.max(0, reels - plan.credits) * single },
    { k: "90-Reel pack", cost: (reels * batch.price) / batch.credits, note: `$${batch.price} up front, lasts ${Math.max(1, Math.floor(batch.credits / reels))} months` },
  ].sort((a, b) => a.cost - b.cost);
  const best = options[0];
  const field = "mt-2 w-full accent-[var(--color-ink)]";
  return (
    <div className="grid gap-6 rounded-[24px] border border-line bg-card p-6 md:grid-cols-2 md:p-8">
      <div className="space-y-6">
        <label className="block">
          <span className="flex justify-between text-sm"><span className="font-medium">Reels a month</span><span className="font-mono tabular">{reels}</span></span>
          <input type="range" min={1} max={40} value={reels} onChange={(e) => setReels(+e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="flex justify-between text-sm"><span className="font-medium">Minutes to edit one by hand</span><span className="font-mono tabular">{mins}</span></span>
          <input type="range" min={15} max={120} step={5} value={mins} onChange={(e) => setMins(+e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="flex justify-between text-sm"><span className="font-medium">An hour of your time is worth</span><span className="font-mono tabular">${rate}</span></span>
          <input type="range" min={10} max={150} step={5} value={rate} onChange={(e) => setRate(+e.target.value)} className={field} />
        </label>
      </div>
      <div className="flex flex-col justify-between gap-6 border-t border-line pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-8">
        <div>
          <Label>Each month you get back</Label>
          <p className="mt-2 text-4xl font-semibold tracking-[-0.04em] tabular">{hours.toFixed(1)} hours</p>
          <p className="mt-1 text-sm text-muted">worth {money(hours * rate)} of your time{editor ? `, or ${money(reels * editor.low)}–${money(reels * editor.high)} paid to an editor` : ""}.</p>
        </div>
        <div>
          <Label>Musclit costs</Label>
          <p className="mt-2 text-4xl font-semibold tracking-[-0.04em] tabular">{money(best.cost)}<span className="text-base font-normal text-muted"> a month</span></p>
          <p className="mt-1 text-sm text-muted">with {best.k.toLowerCase()}{best.note ? ` (${best.note})` : ""}.</p>
          <ul className="mt-4 space-y-1 font-mono text-xs text-muted">
            {options.slice(1).map((o) => <li key={o.k} className="flex justify-between"><span>{o.k}</span><span className="tabular">{money(o.cost)}</span></li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

"use client";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { useMemo, useState } from "react";
import { Button, Label, Notice, Tick } from "./ui";

type Option = { kind: "single" | "batch" | "plan"; name: string; blurb: string; price: string; each: string };

let stripePromise: Promise<Stripe | null> | null = null;
const getStripe = (pk: string) => (stripePromise ??= loadStripe(pk));

/** Pick 1 Reel, 90 Reels or Monthly, then pay inside the app (Stripe embedded checkout: card, Apple Pay, Google Pay). */
export function BuyReels({ options, then, publishableKey, ready, hasPlan }: { options: Option[]; then: string; publishableKey: string | null; ready: boolean; hasPlan: boolean }) {
  const [kind, setKind] = useState<Option["kind"]>("batch");
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stripe = useMemo(() => (publishableKey ? getStripe(publishableKey) : null), [publishableKey]);

  async function start() {
    setBusy(true); setError(null);
    const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, then }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok || !j.clientSecret) return setError(j.message ?? "Couldn't open payment. Try again.");
    setSecret(j.clientSecret);
  }

  if (secret && stripe) {
    return (
      <div className="animate-rise">
        <div className="overflow-hidden rounded-[18px] border border-line bg-card" data-testid="stripe-checkout">
          <EmbeddedCheckoutProvider stripe={stripe} options={{ clientSecret: secret }}><EmbeddedCheckout /></EmbeddedCheckoutProvider>
        </div>
        <Button variant="ghost" className="mt-2" onClick={() => setSecret(null)}>Choose something else</Button>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div className="stagger space-y-3" role="radiogroup" aria-label="What to buy">
        {options.map((o) => {
          const on = kind === o.kind;
          const disabled = o.kind === "plan" && hasPlan;
          return (
            <button key={o.kind} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => setKind(o.kind)}
              className={`press relative grid w-full grid-cols-4 items-center gap-4 rounded-[16px] border p-4 text-left disabled:opacity-50 ${on ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-line-2"}`}>
              <span className="col-span-3">
                <span className="flex items-center gap-2 text-[1.1rem] font-semibold tracking-[-0.01em]">{o.name}{o.kind === "batch" && <span className={`rounded-full px-2 py-0.5 font-mono text-[0.62rem] tracking-wider uppercase ${on ? "bg-paper text-ink" : "bg-brand text-white"}`}>Best value</span>}</span>
                <span className={`mt-0.5 block text-sm ${on ? "text-paper/70" : "text-muted"}`}>{disabled ? "You already have it" : o.blurb}</span>
              </span>
              <span className="col-span-1 text-right">
                <span className="block text-[1.25rem] font-semibold tracking-[-0.02em] tabular">{o.price}</span>
                <span className={`block font-mono text-[0.66rem] tracking-wider ${on ? "text-paper/60" : "text-muted"}`}>{o.each}</span>
              </span>
              {on && <span className="absolute -top-2 -left-2 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-white"><Tick className="h-3.5 w-3.5" /></span>}
            </button>
          );
        })}
      </div>
      <div className="space-y-2 text-sm text-muted">
        <Label>Good to know</Label>
        <p>Reels never expire, even if you stop the monthly plan. A video that fails to make gives its Reel back automatically. Checking a video is always free.</p>
      </div>
      {!ready && <Notice tone="warn">Payments aren't switched on in this version yet.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="safe-bottom sticky bottom-0 -mx-5 border-t border-line bg-paper/90 px-5 pt-3 backdrop-blur-md">
        <Button onClick={start} busy={busy} disabled={busy || !ready} arrow>{busy ? "Opening payment" : `Pay ${options.find((o) => o.kind === kind)?.price}`}</Button>
        <p className="mt-2 text-center font-mono text-[0.66rem] tracking-[0.12em] text-muted uppercase">Card · Apple Pay · Google Pay, by Stripe</p>
      </div>
    </div>
  );
}

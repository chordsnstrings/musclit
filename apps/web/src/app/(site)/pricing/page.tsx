import { SavingsCalculator } from "@/components/site/calculator";
import { Block, Cta, CtaBand, Faq, JsonLd, PageHead, Sources, Trust } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { PLANS, type Kind } from "@/lib/billing/plans";
import { INCLUDED, PROMISES } from "@/lib/site/copy";
import { research } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Pricing: $2 a Reel, or $1.50 with 90",
  description: "Musclit pricing: $2 for one Reel, $135 for 90 ($1.50 each), or $19.99 a month for 10. Free check before you pay. No watermark. Reels never expire.",
  path: "/pricing",
});

const DETAIL: Record<Kind, { who: string; points: string[] }> = {
  single: { who: "Trying it, or posting now and then.", points: ["Pay only when you make a Reel", "Every style and feature", "Free check before you pay"] },
  batch: { who: "Posting most weeks. The lowest price per Reel.", points: ["$1.50 a Reel", "Never expire", "Share one login across your gym's content"] },
  plan: { who: "A steady rhythm, topped up for you.", points: ["10 new Reels every month", "Unused Reels roll over and never expire", "Cancel any time in Settings"] },
};

const FAQ = [
  { q: "How do I pay?", a: "By card, Apple Pay or Google Pay, through Stripe's secure checkout inside the app. We never see or store your card number." },
  { q: "Is tax included?", a: "Prices are in US dollars. Depending on where you live, VAT or sales tax may be added at checkout; you see the total before you pay." },
  { q: "What happens to unused Reels if I cancel the plan?", a: "They stay in your account and never expire. Cancelling only stops new monthly Reels." },
  { q: "Which Reels are used first?", a: "Monthly plan Reels are used before pack or single Reels, so nothing you bought separately is spent while plan Reels are waiting." },
  { q: "What if a Reel fails while it's being made?", a: "The Reel goes straight back to your account, automatically. You can try again or use it on another clip." },
  { q: "What will my card statement show?", a: "Payments are taken by The Essential FZC LLC, the company behind Musclit, so that name appears on your statement, with MUSCLIT." },
  { q: "Can I get a refund?", a: "A clip that fails the free check is never charged, and a Reel that fails while it's being made comes back automatically. Unused Reels can be refunded within 14 days, and a finished Reel with a clear fault is remade or refunded. See the refund policy for details." },
  { q: "Is there a free trial?", a: "There's no free tier, but the check is free: upload a clip, see whether it works and review the plan before you spend anything." },
];

export default function Pricing() {
  const r = research();
  const editor = r.editor_price_per_reel ? { low: r.editor_price_per_reel.low, high: r.editor_price_per_reel.high } : null;
  return (
    <>
      <JsonLd data={[ld.app(), ld.faq(FAQ), ld.crumbs([["Home", "/"], ["Pricing", "/pricing"]])]} />
      <PageHead label="Pricing" title="$2 a Reel. Less when you post more."
        lead="Every Reel gets every style and feature. No free tier and no watermark tier: you pay for finished Reels, and only after the free check.">
        <Trust className="mt-6" />
      </PageHead>

      <section className="pb-16">
        <div className="mx-auto grid w-full max-w-6xl gap-4 px-5 md:grid-cols-3 md:px-8">
          {(["single", "batch", "plan"] as const).map((k) => {
            const p = PLANS[k];
            const dark = k === "batch";
            return (
              <div key={k} className={`flex flex-col rounded-[24px] border p-6 ${dark ? "border-ink bg-ink text-paper" : "border-line bg-card"}`}>
                <div className="flex items-center justify-between">
                  <Label className={dark ? "!text-paper/60" : ""}>{p.name}</Label>
                  {dark && <span className="rounded-full bg-brand px-2.5 py-0.5 font-mono text-[0.65rem] tracking-wide text-white uppercase">Best price</span>}
                </div>
                <p className="mt-4 text-5xl font-semibold tracking-[-0.045em] tabular">
                  ${(p.priceCents / 100).toFixed(p.priceCents % 100 ? 2 : 0)}{k === "plan" && <span className="text-lg font-normal opacity-60">/mo</span>}
                </p>
                <p className={`mt-2 font-mono text-xs ${dark ? "text-paper/60" : "text-muted"}`}>${(p.priceCents / p.credits / 100).toFixed(2)} per Reel</p>
                <p className={`mt-5 leading-snug ${dark ? "text-paper/80" : "text-ink-2"}`}>{DETAIL[k].who}</p>
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  {DETAIL[k].points.map((t) => <li key={t} className="flex gap-2.5"><span aria-hidden className={dark ? "text-brand" : "text-ink"}>✓</span>{t}</li>)}
                </ul>
                <Cta from={`pricing-${k}`} variant={dark ? "primary" : "secondary"} className={`mt-6 ${dark ? "!bg-paper !text-ink" : ""}`}>Start</Cta>
              </div>
            );
          })}
        </div>
      </section>

      <Block label="Worth it?" title="What a month of Reels costs you now." intro="Move the sliders to match how you work. It's simple maths: your time, or an editor's fee, against Musclit's cheapest option for that many Reels.">
        <SavingsCalculator single={PLANS.single.priceCents / 100} batch={{ price: PLANS.batch.priceCents / 100, credits: PLANS.batch.credits }}
          plan={{ price: PLANS.plan.priceCents / 100, credits: PLANS.plan.credits }} editor={editor} />
        {editor && r.editor_price_per_reel?.note && <p className="mt-4 text-sm text-muted">Editor prices: {r.editor_price_per_reel.note}</p>}
        <Sources items={r.editor_price_per_reel?.sources} />
      </Block>

      <Block label="Always included" title="Every Reel, every plan.">
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {INCLUDED.map(([t, d]) => <div key={t} className="border-t border-line pt-4"><dt className="font-semibold">{t}</dt><dd className="mt-1 text-sm leading-relaxed text-muted">{d}</dd></div>)}
        </dl>
      </Block>

      <Block label="Our promise" title="You only pay for Reels that work.">
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {PROMISES.map(([t, d]) => <div key={t} className="border-t border-line pt-4"><dt className="font-semibold">{t}</dt><dd className="mt-1 text-sm leading-relaxed text-muted">{d}</dd></div>)}
        </dl>
      </Block>

      <Block label="Billing questions" title="Paying, plans and tax."><Faq items={FAQ} /></Block>
      <CtaBand from="pricing-bottom" />
    </>
  );
}

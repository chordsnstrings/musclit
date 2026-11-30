/** What we sell (docs/PLAN.md §8). Stripe Prices are found by lookup key, created by scripts/stripe-setup.mjs. */
export type Kind = "single" | "batch" | "plan";

export const PLANS: Record<Kind, { lookupKey: string; credits: number; priceCents: number; name: string; blurb: string; recurring: boolean }> = {
  single: { lookupKey: "musclit_reel_single", credits: 1, priceCents: 200, name: "1 Reel", blurb: "Pay as you go", recurring: false },
  batch: { lookupKey: "musclit_reel_batch_90", credits: 90, priceCents: 13500, name: "90 Reels", blurb: "$1.50 each, never expire", recurring: false },
  plan: { lookupKey: "musclit_plan_monthly", credits: 10, priceCents: 1999, name: "Monthly", blurb: "10 Reels every month, cancel any time", recurring: true },
};

export const isKind = (k: unknown): k is Kind => k === "single" || k === "batch" || k === "plan";

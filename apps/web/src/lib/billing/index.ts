import "server-only";
import { spendReel } from "./ledger";

export { reelsLeft, releaseReel } from "./ledger";
export { PLANS, type Kind } from "./plans";

/** Billing on: renders spend Reels. Off (local dev without Stripe): Reels are free. */
export const billingEnabled = () => process.env.BILLING_ENABLED === "true";

/** Spend a Reel for a render, or tell the screen to open payment. A failed render gives it back (releaseReel). */
export async function reserveReel(userId: string, jobId: string): Promise<{ ok: true } | { ok: false; needsPayment: true }> {
  if (!billingEnabled()) return { ok: true };
  return (await spendReel(userId, jobId)) ? { ok: true } : { ok: false, needsPayment: true };
}

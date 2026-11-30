import "server-only";

/**
 * Spending a Reel. Billing (Stripe, the credit ledger) arrives in M5 (docs/PLAN.md §8): until then
 * BILLING_ENABLED is off and every Reel is free (development and the closed test). When it's on, this reserves
 * one Reel from the ledger, or tells the screen to open payment; a failed render releases the reservation.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the signature M5 fills in
export async function reserveReel(userId: string, jobId: string): Promise<{ ok: true } | { ok: false; needsPayment: true }> {
  if (process.env.BILLING_ENABLED !== "true") return { ok: true };
  return { ok: false, needsPayment: true };
}

export const billingEnabled = () => process.env.BILLING_ENABLED === "true";

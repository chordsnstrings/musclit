import "server-only";
import Stripe from "stripe";
import { PLANS, type Kind } from "./plans";

/** The Stripe client, or null when this environment has no key (local dev and tests use signed test events instead). */
let client: Stripe | null | undefined;
export function stripe(): Stripe | null {
  if (client === undefined) client = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
  return client;
}

/** Only for verifying webhook signatures: needs no key and makes no calls. */
export const webhooks = () => (stripe() ?? new Stripe("sk_unused_for_signature_checks")).webhooks;

const priceIds = new Map<Kind, string>();
export async function priceId(kind: Kind): Promise<string> {
  const cached = priceIds.get(kind);
  if (cached) return cached;
  const s = stripe();
  if (!s) throw new Error("Stripe isn't configured");
  const { data } = await s.prices.list({ lookup_keys: Object.values(PLANS).map((p) => p.lookupKey), active: true });
  for (const p of data) {
    const k = (Object.keys(PLANS) as Kind[]).find((x) => PLANS[x].lookupKey === p.lookup_key);
    if (k) priceIds.set(k, p.id);
  }
  const id = priceIds.get(kind);
  if (!id) throw new Error(`No Stripe price with lookup key ${PLANS[kind].lookupKey}: run scripts/stripe-setup.mjs`);
  return id;
}

/** The exact Stripe fee for a payment, from its balance transaction (null when it isn't available yet). */
/**
 * Stripe's fee in the charge's currency (US cents). The balance transaction is in the account's settlement currency
 * (AED for this account), so scale by the charge amount over the settled amount when they differ.
 */
export function feeInChargeCurrency(charge: Pick<Stripe.Charge, "amount" | "currency">, bt: Pick<Stripe.BalanceTransaction, "fee" | "amount" | "currency">) {
  if (bt.currency === charge.currency || !bt.amount) return bt.fee;
  return Math.round((bt.fee * charge.amount) / bt.amount);
}

export async function feeForPaymentIntent(paymentIntentId: string | null | undefined): Promise<{ fee: number; chargeId: string } | null> {
  const s = stripe();
  if (!s || !paymentIntentId) return null;
  try {
    const pi = await s.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] });
    const charge = pi.latest_charge as Stripe.Charge | null;
    const bt = charge?.balance_transaction as Stripe.BalanceTransaction | null;
    return charge && bt && typeof bt === "object" ? { fee: feeInChargeCurrency(charge, bt), chargeId: charge.id } : null;
  } catch {
    return null; // filled in later from charge.updated
  }
}

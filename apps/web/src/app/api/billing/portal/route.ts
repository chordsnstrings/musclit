import { NextResponse } from "next/server";
import { apiUser, fail } from "@/lib/api";
import { stripe } from "@/lib/billing/stripe";

/** Stripe Customer Portal: change card, see invoices, cancel the plan. */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const s = stripe();
  const customer = (user as { stripeCustomerId?: string | null }).stripeCustomerId;
  if (!s || !customer) return fail(404, "There's nothing to manage yet.");
  const app = (process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin).replace(/\/$/, "");
  // Musclit's own portal setup (the Stripe account is shared): STRIPE_PORTAL_CONFIGURATION, made by scripts/stripe-setup.mjs.
  const configuration = process.env.STRIPE_PORTAL_CONFIGURATION || undefined;
  const portal = await s.billingPortal.sessions.create({ customer, return_url: `${app}/app/settings`, ...(configuration ? { configuration } : {}) });
  return NextResponse.json({ url: portal.url });
}

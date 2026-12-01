import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@musclit/db";
import { apiUser, fail } from "@/lib/api";
import { PLANS, isKind, type Kind } from "@/lib/billing/plans";
import { priceId, stripe } from "@/lib/billing/stripe";

/** Start an embedded Stripe Checkout for 1 Reel, 90 Reels or the monthly plan. Reels arrive by webhook, never from here. */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (!user) return fail(401, "Please log in again.");
  const s = stripe();
  if (!s) return fail(503, "Payments aren't switched on in this version yet.");
  const body: { kind?: unknown; then?: unknown } = await req.json().catch(() => ({}));
  if (!isKind(body.kind)) return fail(400, "Pick what to buy.");
  const kind: Kind = body.kind;
  const then = typeof body.then === "string" && body.then.startsWith("/app/") ? body.then : "/app";
  const customer = (user as { stripeCustomerId?: string | null }).stripeCustomerId ?? undefined;
  if (kind === "plan") {
    const [active] = await db.select({ id: schema.subscriptions.id }).from(schema.subscriptions)
      .where(and(eq(schema.subscriptions.userId, user.id), eq(schema.subscriptions.status, "active")));
    if (active) return fail(409, "You already have the monthly plan. Manage it in Settings.");
  }
  const app = (process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin).replace(/\/$/, "");
  const tax = process.env.STRIPE_TAX === "true";
  const session = await s.checkout.sessions.create({
    ui_mode: "embedded_page",
    mode: PLANS[kind].recurring ? "subscription" : "payment",
    line_items: [{ price: await priceId(kind), quantity: 1 }],
    client_reference_id: user.id,
    // app: the Stripe account is shared with another business; the webhook only acts on objects tagged "musclit".
    metadata: { app: "musclit", userId: user.id, kind },
    ...(customer ? { customer, ...(tax ? { customer_update: { address: "auto" as const } } : {}) } : { customer_email: user.email }),
    ...(PLANS[kind].recurring
      ? { subscription_data: { metadata: { app: "musclit", userId: user.id } } }
      : { customer_creation: "always" as const, payment_intent_data: { metadata: { app: "musclit", userId: user.id, kind }, statement_descriptor_suffix: "MUSCLIT" } }),
    ...(tax ? { automatic_tax: { enabled: true } } : {}),
    return_url: `${app}/app/buy/done?session_id={CHECKOUT_SESSION_ID}&then=${encodeURIComponent(then)}`,
  });
  return NextResponse.json({ clientSecret: session.client_secret });
}

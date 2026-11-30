import { NextResponse } from "next/server";
import { handleStripeEvent } from "@/lib/billing/webhook";
import { webhooks } from "@/lib/billing/stripe";

/** Stripe → Musclit. The signature is checked before anything is read; Stripe retries anything that isn't a 2xx. */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return NextResponse.json({ error: "not configured" }, { status: 400 });
  const body = await req.text();
  let event;
  try {
    event = webhooks().constructEvent(body, sig, secret);
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  try {
    return NextResponse.json({ result: await handleStripeEvent(event) });
  } catch (e) {
    console.error("[stripe] webhook failed", event.type, event.id, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

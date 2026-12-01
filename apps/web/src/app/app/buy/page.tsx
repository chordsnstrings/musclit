import { and, eq } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { BuyReels } from "@/components/buy-reels";
import { Screen } from "@/components/ui";
import { PLANS, reelsLeft } from "@/lib/billing";
import { stripe } from "@/lib/billing/stripe";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Buy Reels" };
const usd = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;

export default async function BuyPage({ searchParams }: { searchParams: Promise<{ then?: string }> }) {
  const user = await requireUser();
  const { then } = await searchParams;
  const back = then?.startsWith("/app/") ? then : "/app";
  const [left, [plan]] = await Promise.all([
    reelsLeft(user.id),
    db.select({ id: schema.subscriptions.id }).from(schema.subscriptions).where(and(eq(schema.subscriptions.userId, user.id), eq(schema.subscriptions.status, "active"))),
  ]);
  const options = (["single", "batch", "plan"] as const).map((kind) => ({
    kind, name: PLANS[kind].name, blurb: PLANS[kind].blurb, price: usd(PLANS[kind].priceCents),
    each: kind === "plan" ? "a month" : kind === "batch" ? "$1.50 each" : "per Reel",
  }));
  // Read at request time (STRIPE_PUBLISHABLE_KEY), so a deploy that reuses an older build still has it;
  // NEXT_PUBLIC_* would be frozen into the build.
  const pk = process.env.STRIPE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || null;
  return (
    <Screen back={back} eyebrow={`Reels left: ${left}`} title="Buy Reels">
      <BuyReels options={options} then={back} publishableKey={pk} ready={!!pk && !!stripe()} hasPlan={!!plan} />
    </Screen>
  );
}

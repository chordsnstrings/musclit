import { LogoSettings } from "@/components/logo-settings";
import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { ManagePlan } from "@/components/manage-plan";
import { LinkButton, Screen, Section } from "@/components/ui";
import { billingEnabled, reelsLeft } from "@/lib/billing";
import { requireUser } from "@/lib/session";
import { signedGet } from "@/lib/storage";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = (await requireUser()) as Awaited<ReturnType<typeof requireUser>> & { logoKey?: string | null; logoCorner?: string | null };
  const [left, [plan]] = await Promise.all([
    reelsLeft(user.id),
    db.select({ status: schema.subscriptions.status }).from(schema.subscriptions).where(and(eq(schema.subscriptions.userId, user.id), ne(schema.subscriptions.status, "canceled"))),
  ]);
  return (
    <Screen back="/app" title="Settings">
      <Section n={1} label="Your logo" hint="Small, in a corner of your Reels. Never a watermark from us. Switch it on or off for each Reel.">
        <LogoSettings logo={user.logoKey ? await signedGet(user.logoKey) : null} corner={user.logoCorner ?? "top_right"} />
      </Section>
      {billingEnabled() && (
        <Section n={2} label="Plan and Reels" hint={plan ? `Monthly plan: ${plan.status.replace("_", " ")}` : "No monthly plan"} className="mt-10">
          <p className="font-mono text-sm text-muted">Reels left: <span className="text-ink tabular">{left}</span></p>
          <div className="mt-4 space-y-2.5">
            <LinkButton href="/app/buy" arrow>Buy Reels</LinkButton>
            {(user as { stripeCustomerId?: string | null }).stripeCustomerId && <ManagePlan />}
          </div>
          {plan?.status === "past_due" && <p className="mt-3 text-sm text-brand-ink">Your last payment didn't go through. Update your card in Manage plan; your Reels are safe.</p>}
        </Section>
      )}
      <Section n={billingEnabled() ? 3 : 2} label="Account" className="mt-10">
        <p className="text-sm text-muted">Signed in as <span className="font-medium text-ink">{user.email}</span></p>
      </Section>
    </Screen>
  );
}

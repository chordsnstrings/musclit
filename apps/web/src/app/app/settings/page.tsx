import { LogoSettings } from "@/components/logo-settings";
import { Screen, Section } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { signedGet } from "@/lib/storage";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = (await requireUser()) as Awaited<ReturnType<typeof requireUser>> & { logoKey?: string | null; logoCorner?: string | null };
  return (
    <Screen back="/app" title="Settings">
      <Section n={1} label="Your logo" hint="Small, in a corner of your Reels. Never a watermark from us. Switch it on or off for each Reel.">
        <LogoSettings logo={user.logoKey ? await signedGet(user.logoKey) : null} corner={user.logoCorner ?? "top_right"} />
      </Section>
      <Section n={2} label="Account" className="mt-10">
        <p className="text-sm text-muted">Signed in as <span className="font-medium text-ink">{user.email}</span></p>
      </Section>
    </Screen>
  );
}

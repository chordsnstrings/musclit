import { LogoSettings } from "@/components/logo-settings";
import { Screen } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { signedGet } from "@/lib/storage";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = (await requireUser()) as Awaited<ReturnType<typeof requireUser>> & { logoKey?: string | null; logoCorner?: string | null };
  return (
    <Screen back="/app" title="Settings">
      <h2 className="text-lg font-bold">Your logo</h2>
      <p className="mt-1 text-muted">Shown small in a corner of your Reels. Never a watermark from us. Switch it on or off for each Reel.</p>
      <div className="mt-4">
        <LogoSettings logo={user.logoKey ? await signedGet(user.logoKey) : null} corner={user.logoCorner ?? "top_right"} />
      </div>
      <p className="mt-10 text-sm text-muted">Signed in as {user.email}</p>
    </Screen>
  );
}

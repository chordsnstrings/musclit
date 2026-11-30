import { redirect } from "next/navigation";
import { TotpSetup } from "@/components/two-factor";
import { Screen } from "@/components/ui";
import { requireAdmin } from "@/lib/admin/guard";

export const metadata = { title: "Set up the authenticator", robots: { index: false } };
export default async function Page() {
  const me = await requireAdmin({ allowNo2fa: true });
  if (me.twoFactorEnabled) redirect("/admin");
  return (
    <Screen back="/app" eyebrow="Admin" title="Protect the admin area">
      <TotpSetup />
    </Screen>
  );
}

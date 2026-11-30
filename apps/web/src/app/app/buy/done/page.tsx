import { PaymentDone } from "@/components/payment-done";
import { Screen } from "@/components/ui";
import { reelsLeft } from "@/lib/billing";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Payment received" };

export default async function DonePage({ searchParams }: { searchParams: Promise<{ then?: string }> }) {
  const user = await requireUser();
  const { then } = await searchParams;
  return (
    <Screen title="Thank you">
      <PaymentDone start={await reelsLeft(user.id)} then={then?.startsWith("/app/") ? then : "/app"} />
    </Screen>
  );
}

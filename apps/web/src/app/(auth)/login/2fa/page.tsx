import { Suspense } from "react";
import { TwoFactorForm } from "@/components/two-factor";
import { Screen } from "@/components/ui";

export const metadata = { title: "Authenticator code" };
export default function Page() {
  return (
    <Screen back="/login" title="One more step">
      <Suspense><TwoFactorForm /></Suspense>
    </Screen>
  );
}

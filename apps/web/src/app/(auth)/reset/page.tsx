import { Suspense } from "react";
import { ResetForm } from "@/components/auth-forms";
import { Screen } from "@/components/ui";

export const metadata = { title: "New password" };
export default function Page() {
  return <Screen back="/forgot" title="Choose a new password"><Suspense><ResetForm /></Suspense></Screen>;
}

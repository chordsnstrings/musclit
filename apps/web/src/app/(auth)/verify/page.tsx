import { Suspense } from "react";
import { VerifyForm } from "@/components/auth-forms";
import { Screen } from "@/components/ui";

export const metadata = { title: "Enter your code" };
export default function Page() {
  return <Screen title="Check your email"><Suspense><VerifyForm /></Suspense></Screen>;
}

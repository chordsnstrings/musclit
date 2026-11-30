import { Suspense } from "react";
import { LogInForm } from "@/components/auth-forms";
import { Notice, Screen } from "@/components/ui";

export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  return (
    <Screen back="/" title="Welcome back">
      {reset && <div className="mb-4"><Notice tone="ok">Password saved. Log in with your new password.</Notice></div>}
      <Suspense><LogInForm /></Suspense>
    </Screen>
  );
}

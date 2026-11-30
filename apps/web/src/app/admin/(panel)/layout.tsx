import { isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { db, schema } from "@musclit/db";
import { AdminNav } from "@/components/admin/nav";
import { Wordmark } from "@/components/ui";
import { requireAdmin } from "@/lib/admin/guard";

export const metadata = { title: { default: "Admin", template: "%s · Musclit Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.alerts).where(isNull(schema.alerts.resolvedAt));
  return (
    <div className="mx-auto w-full max-w-[90rem] px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-16 lg:grid lg:grid-cols-[13rem_1fr] lg:gap-10">
      <aside className="lg:sticky lg:top-0 lg:h-dvh lg:py-6">
        <div className="mb-4 flex h-12 items-center justify-between lg:mb-8 lg:block lg:h-auto">
          <Link href="/admin" className="block"><Wordmark /><span className="mt-0.5 block font-mono text-[0.65rem] tracking-[0.16em] text-muted uppercase">Admin</span></Link>
          <span className="text-xs text-muted lg:mt-3 lg:block">{me.email}</span>
        </div>
        <Suspense><AdminNav alerts={n} /></Suspense>
        <Link href="/app" className="mt-6 hidden text-sm text-muted underline-offset-4 hover:text-ink hover:underline lg:block">Back to the app</Link>
      </aside>
      <main className="min-w-0 pt-4 lg:pt-8">{children}</main>
    </div>
  );
}

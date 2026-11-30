import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@musclit/db";
import { LinkButton, Screen } from "@/components/ui";
import { exercise } from "@/lib/content";
import { STATUS_TEXT } from "@/lib/reels";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Home" };

export default async function Home() {
  const user = await requireUser();
  const reels = await db.select().from(schema.jobs).where(eq(schema.jobs.userId, user.id)).orderBy(desc(schema.jobs.createdAt)).limit(20);
  return (
    <Screen eyebrow="Musclit" title="Your Reels" action={<LinkButton href="/app/new">New Reel</LinkButton>}>
      <div className="rounded-3xl bg-surface p-5">
        <p className="text-sm font-semibold text-muted">Reels left</p>
        <p className="mt-1 text-4xl font-extrabold">0</p>
        <p className="mt-1 text-sm text-muted">Buying Reels arrives in the next build. Checking a video is always free.</p>
      </div>
      <h2 className="mt-8 mb-2 text-lg font-bold">Recent</h2>
      {reels.length === 0 ? (
        <p className="text-muted">No Reels yet. Tap <b>New Reel</b> to start: we'll show you exactly how to film it.</p>
      ) : (
        <ul className="divide-y divide-line">
          {reels.map((r) => (
            <li key={r.id}>
              <Link href={`/app/reels/${r.id}`} className="flex items-center justify-between py-4">
                <span>
                  <span className="block font-semibold">{(r.exerciseId && exercise(r.exerciseId)?.name) ?? "Exercise"}</span>
                  <span className="block text-sm text-muted">{STATUS_TEXT[r.status].label}</span>
                </span>
                <span aria-hidden className="text-xl text-muted">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

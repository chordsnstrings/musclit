import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@musclit/db";
import { Label, LinkButton, Row, Screen, StatusDot } from "@/components/ui";
import { billingEnabled, reelsLeft } from "@/lib/billing";
import { exercise } from "@/lib/content";
import { STATUS_TEXT, WORKING } from "@/lib/reels";
import { requireUser } from "@/lib/session";
import { signedGet } from "@/lib/storage";

export const metadata = { title: "Your Reels" };

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export default async function Home() {
  const user = await requireUser();
  const reels = await db.select().from(schema.jobs).where(eq(schema.jobs.userId, user.id)).orderBy(desc(schema.jobs.createdAt)).limit(20);
  const made = reels.filter((r) => r.status === "done").length;
  const left = billingEnabled() ? await reelsLeft(user.id) : 0;
  const posters = Object.fromEntries(await Promise.all(reels.filter((r) => r.status === "done" && r.outputKey)
    .map(async (r) => [r.id, await signedGet(r.outputKey!.replace(/\.mp4$/, ".jpg"))] as const)));
  return (
    <Screen title="Your Reels"
      aside={<Link href="/app/settings" aria-label="Settings" className="press inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card hover:border-line-2">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><circle cx="10" cy="10" r="2.5" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" strokeLinecap="round" /></svg>
      </Link>}
      action={<LinkButton href="/app/new" arrow>New Reel</LinkButton>}>
      <div className="stagger grid grid-cols-4 gap-4">
        <div className="col-span-2 rounded-[16px] border border-line bg-card p-4">
          <Label>Reels left</Label>
          {billingEnabled()
            ? <><p className="mt-3 text-[2.25rem] leading-none font-semibold tracking-[-0.04em] tabular" data-testid="reels-left">{left}</p>
                <Link href="/app/buy" className="press mt-1.5 inline-block text-xs font-medium underline underline-offset-4">Buy Reels</Link></>
            : <><p className="mt-3 text-[1.35rem] leading-none font-semibold tracking-[-0.03em]">Free</p><p className="mt-1.5 text-xs text-muted">while we test payments</p></>}
        </div>
        <div className="col-span-2 rounded-[16px] border border-line bg-card p-4">
          <Label>Made</Label>
          <p className="mt-3 text-[2.25rem] leading-none font-semibold tracking-[-0.04em] tabular">{made}</p>
        </div>
      </div>
      <div className="mt-10 flex items-baseline justify-between border-b border-line pb-3">
        <h2 className="text-[1.05rem] font-semibold tracking-[-0.01em]">Recent</h2>
        <Label>{String(reels.length).padStart(2, "0")}</Label>
      </div>
      {reels.length === 0 ? (
        <p className="py-6 text-muted animate-rise">No Reels yet. Tap <b className="text-ink">New Reel</b> to start: we'll show you exactly how to film it.</p>
      ) : (
        <ul className="stagger divide-y divide-line">
          {reels.map((r) => {
            const t = STATUS_TEXT[r.status];
            return (
              <li key={r.id}>
                <Row href={`/app/reels/${r.id}`}
                  lead={posters[r.id]
                    ? <img src={posters[r.id]} alt="" className="h-14 w-8 flex-none rounded-[6px] object-cover img-in" />
                    : <span className="flex h-14 w-8 flex-none items-center justify-center rounded-[6px] bg-surface"><StatusDot tone={WORKING.has(r.status) ? "work" : t.tone} /></span>}
                  title={r.choices?.name ?? (r.exerciseId && exercise(r.exerciseId)?.name) ?? "Exercise"}
                  meta={<span className="flex items-center gap-2"><span>{t.label}</span><span className="font-mono text-[0.7rem] tracking-wider">{day(r.createdAt)}</span></span>} />
              </li>
            );
          })}
        </ul>
      )}
    </Screen>
  );
}

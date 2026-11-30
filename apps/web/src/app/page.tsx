import Link from "next/link";
import { redirect } from "next/navigation";
import { StyleShowcase } from "@/components/style-showcase";
import { Label, LinkButton, Wordmark } from "@/components/ui";
import { styles } from "@/lib/content";
import { getSession } from "@/lib/session";

const STEPS = [["Film", "Your phone's camera, the angle we show you."], ["Check", "Free. We tell you if it'll work."], ["Post", "A Reel with the muscles lit up."]];

export default async function Welcome() {
  if (await getSession()) redirect("/app");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="flex h-12 items-center justify-between animate-fade">
        <Wordmark />
        <Link href="/login" className="press text-sm font-medium text-muted hover:text-ink">Log in</Link>
      </header>
      <div className="flex-1 pt-8">
        <div className="animate-rise">
          <Label>Muscle-map Reels for trainers</Label>
          <h1 className="mt-3 text-[2.6rem] leading-[1] font-semibold tracking-[-0.045em] text-balance">Film a set. Get a Reel with the muscles lit&nbsp;up.</h1>
        </div>
        <div className="mt-7 grid grid-cols-4 gap-4 animate-rise [animation-delay:120ms]">
          <StyleShowcase styles={styles().map(({ id, name }) => ({ id, name }))} />
          <div className="col-span-1 flex flex-col justify-end gap-4 pb-9">
            <div className="border-t border-ink pt-2"><Label>Size</Label><p className="mt-1 text-sm font-medium tabular">1080 × 1920</p></div>
            <div className="border-t border-ink pt-2"><Label>Styles</Label><p className="mt-1 text-sm font-medium tabular">8</p></div>
            <div className="border-t border-ink pt-2"><Label>Ready in</Label><p className="mt-1 text-sm font-medium tabular">~2 min</p></div>
          </div>
        </div>
        <ol className="stagger mt-10 grid grid-cols-3 gap-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="border-t border-ink pt-3">
              <Label>{String(i + 1).padStart(2, "0")}</Label>
              <p className="mt-2 font-semibold tracking-[-0.01em]">{t}</p>
              <p className="mt-1 text-sm leading-snug text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="safe-bottom space-y-2.5 pt-8 animate-rise [animation-delay:260ms]">
        <LinkButton href="/signup" arrow>Create account</LinkButton>
        <LinkButton href="/login" variant="secondary">Log in</LinkButton>
      </div>
    </main>
  );
}

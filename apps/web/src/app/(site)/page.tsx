import Link from "next/link";
import { BodyMap } from "@/components/site/body-map";
import { BeforeAfter, HeroReel, StyleStrip, hasPublic } from "@/components/site/media";
import { Block, Cta, CtaBand, Faq, JsonLd, Trust, Wrap } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { PLANS } from "@/lib/billing/plans";
import { styles } from "@/lib/content";
import { FAQ_CORE, INCLUDED, PERSONAS, PROMISES, SPIN, STEPS } from "@/lib/site/copy";
import { siteExercises } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = {
  ...pageMeta({
    title: "Musclit: muscle-map Reels from your gym clips",
    description: "Upload a phone clip of a set. Get a 1080×1920 Instagram Reel with the working muscles lit up, pauses at each rep and a caption. Free check first, $2 a Reel.",
    path: "/",
  }),
  title: { absolute: "Musclit: muscle-map Reels from your gym clips" },
};


export default function Home() {
  const all = styles();
  const FACTS: [string, string][] = [["Size", "1080 × 1920"], ["Styles", String(all.length)], ["Made in", "~2 min"], ["Price", "$2 a Reel"]];
  const exs = siteExercises();
  return (
    <>
      <JsonLd data={[ld.org(), ld.site(), ld.app(), ld.faq(FAQ_CORE.slice(0, 6))]} />

      {/* Hero: what it is, who it's for, one action, risk removed */}
      <section className="pt-8 pb-14 md:pt-16 md:pb-24">
        <Wrap className="grid items-center gap-10 grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-7 animate-rise">
            <Label>Muscle-map Reels for personal trainers</Label>
            <h1 className="mt-4 text-[2.7rem] leading-[0.98] font-semibold tracking-[-0.05em] text-balance md:text-[4.4rem]">
              Film a set. Post a Reel with the muscles lit&nbsp;up.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2 text-pretty">
              Upload a clip from your phone. About two minutes later you have a 1080×1920 Reel with the working muscles in red,
              a pause at the key point of each rep and a caption ready to paste.
            </p>
            <div className="mt-8 grid max-w-sm gap-2.5">
              <Cta from="home-hero" />
              <Link href="#how" className="press text-center text-sm font-medium text-muted hover:text-ink">See how it works ↓</Link>
            </div>
            <Trust className="mt-6" />
          </div>
          <div className="md:col-span-5 animate-rise [animation-delay:140ms]">
            <HeroReel styles={all.map(({ id, name }) => ({ id, name }))} />
          </div>
        </Wrap>
        <Wrap className="mt-12 grid grid-cols-2 gap-x-4 gap-y-6 md:mt-20 md:grid-cols-4">
          {FACTS.map(([k, v]) => (
            <div key={k} className="border-t border-ink pt-3">
              <Label>{k}</Label>
              <p className="mt-1.5 text-xl font-semibold tracking-[-0.02em] tabular">{v}</p>
            </div>
          ))}
        </Wrap>
      </section>

      {/* The problem, in their terms */}
      <Block label="The problem" title="By hand, one of these takes 30 to 60 minutes."
        intro="Masking a muscle frame by frame, timing freeze frames, typing the cards. Most trainers don't have that evening spare, so the clip gets posted plain or not at all.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-[20px] border border-line bg-card p-6">
            <Label>In an editing app</Label>
            <ul className="mt-4 space-y-2.5 text-ink-2">
              {["Trace the muscle on every frame", "Find the key point of each rep", "Add freeze frames and text", "Write a caption and hashtags"].map((t) => (
                <li key={t} className="flex gap-3"><span aria-hidden className="mt-2.5 h-px w-3 flex-none bg-line-2" />{t}</li>
              ))}
            </ul>
            <p className="mt-6 font-mono text-sm text-muted">30–60 min a clip</p>
          </div>
          <div className="rounded-[20px] border border-ink bg-ink p-6 text-paper">
            <Label className="!text-paper/60">In Musclit</Label>
            <ul className="mt-4 space-y-2.5">
              {["Upload the clip", "Check the plan, change anything", "Pay $2", "Download and post"].map((t) => (
                <li key={t} className="flex gap-3"><span aria-hidden className="mt-2.5 h-px w-3 flex-none bg-brand" />{t}</li>
              ))}
            </ul>
            <p className="mt-6 font-mono text-sm text-paper/60">~2 min to make</p>
          </div>
        </div>
      </Block>

      {/* How it works */}
      <Block id="how" label="How it works" title="Four steps, all on your phone." intro="No editing app, no desk. Upload between clients and post before the next one.">
        <ol className="stagger grid gap-x-6 gap-y-8 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.t} className="border-t border-ink pt-4">
              <Label>{String(i + 1).padStart(2, "0")}</Label>
              <p className="mt-2 text-lg font-semibold tracking-[-0.02em]">{s.t}</p>
              <p className="mt-1.5 leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
        <BeforeAfter />
        <p className="mt-8"><Link href="/how-it-works" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">The full walkthrough →</Link></p>
      </Block>

      {/* Styles */}
      <Block label="Styles" title={`${all.length} looks. All the same price.`} intro="Pick one per Reel and see a live preview frame before you pay. Every style keeps the muscles clear: no card ever covers the red.">
        <StyleStrip styles={all} />
        <p className="mt-6"><Link href="/styles" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">Compare the styles →</Link></p>
      </Block>

      {/* What you get */}
      <Block label="In every Reel" title="Made to teach, so people save it.">
        <dl className="stagger grid gap-x-8 gap-y-7 sm:grid-cols-2">
          {INCLUDED.map(([t, d]) => (
            <div key={t} className="border-t border-line pt-4">
              <dt className="font-semibold tracking-[-0.01em]">{t}</dt>
              <dd className="mt-1.5 leading-relaxed text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </Block>

      {/* 3D spin (D79) */}
      {hasPublic("samples/spin.mp4") && (
        <Block label="3D spin" title="Circle the rep in 3D." intro={SPIN.intro}>
          <div className="grid items-center gap-10 sm:grid-cols-2">
            <HeroReel styles={[]} video="samples/spin.mp4" poster="samples/spin.jpg" caption="The 3D spin, made by Musclit"
              label="A Musclit Reel pauses on a squat, turns into a 3D body with the working muscles lit up, circles it and returns to the video" />
            <dl className="stagger grid gap-y-7">
              {SPIN.points.map(([t, d]) => (
                <div key={t} className="border-t border-line pt-4">
                  <dt className="font-semibold tracking-[-0.01em]">{t}</dt>
                  <dd className="mt-1.5 leading-relaxed text-muted">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Block>
      )}

      {/* Exercises */}
      <Block label="Exercises" title={`${exs.length} lifts at launch.`} intro="One exercise and one person per clip, up to 60 seconds. Each has its own filming angle so the tracking lands on the right muscles.">
        <div className="grid items-start gap-8 sm:grid-cols-5">
          <ul className="flex flex-wrap gap-2 sm:col-span-3">
            {exs.map((e) => (
              <li key={e.id}><Link href={`/exercises/${e.slug}`} className="press inline-block rounded-full border border-line-2 bg-card px-3.5 py-2 text-sm transition-colors hover:border-ink">{e.name}</Link></li>
            ))}
          </ul>
          <div className="rounded-[20px] border border-line bg-card p-5 sm:col-span-2">
            <BodyMap levels={{ glutes: "primary", hamstrings: "primary", erectors: "secondary", quads: "assist", traps: "assist", forearms: "assist" }} className="w-full" title="Muscles worked in a deadlift" />
            <p className="mt-3 text-sm text-muted">Deadlift: glutes and hamstrings first, then the lower back.</p>
          </div>
        </div>
      </Block>

      {/* Who it's for */}
      <Block label="Who it's for" title="Built for people who coach, not people who edit.">
        <div className="grid gap-4 sm:grid-cols-3">
          {PERSONAS.map((p) => (
            <Link key={p.slug} href={`/for/${p.slug}`} className="press group rounded-[20px] border border-line bg-card p-5 transition-colors hover:border-ink">
              <Label>{p.name}</Label>
              <p className="mt-3 font-semibold leading-snug tracking-[-0.01em]">{p.uses[0][0]}, {p.uses[1][0].toLowerCase()} and more.</p>
              <p className="mt-6 text-sm font-medium text-muted group-hover:text-ink">See how →</p>
            </Link>
          ))}
        </div>
      </Block>

      {/* Pricing summary */}
      <Block id="pricing" label="Pricing" title="Pay per Reel. No subscription needed." intro="No free tier, no watermark tier. Every style and feature is in every Reel.">
        <div className="grid gap-4 sm:grid-cols-3">
          {(["single", "batch", "plan"] as const).map((k) => {
            const p = PLANS[k];
            const each = p.priceCents / p.credits / 100;
            return (
              <div key={k} className={`rounded-[20px] border p-5 ${k === "batch" ? "border-ink bg-ink text-paper" : "border-line bg-card"}`}>
                <Label className={k === "batch" ? "!text-paper/60" : ""}>{p.name}{k === "batch" ? " · best price" : ""}</Label>
                <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] tabular">${(p.priceCents / 100).toFixed(p.priceCents % 100 ? 2 : 0)}{k === "plan" && <span className="text-base font-normal opacity-60">/month</span>}</p>
                <p className={`mt-1 text-sm ${k === "batch" ? "text-paper/70" : "text-muted"}`}>{p.blurb}</p>
                <p className={`mt-5 font-mono text-xs ${k === "batch" ? "text-paper/60" : "text-muted"}`}>${each.toFixed(2)} per Reel</p>
              </div>
            );
          })}
        </div>
        <p className="mt-6"><Link href="/pricing" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">Pricing and what you save →</Link></p>
      </Block>

      {/* Risk reversal */}
      <Block label="Our promise" title="You only pay for Reels that work.">
        <dl className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
          {PROMISES.map(([t, d]) => (
            <div key={t} className="flex gap-4">
              <span aria-hidden className="mt-1 grid size-6 flex-none place-items-center rounded-full bg-ink text-xs text-paper">✓</span>
              <div><dt className="font-semibold tracking-[-0.01em]">{t}</dt><dd className="mt-1 leading-relaxed text-muted">{d}</dd></div>
            </div>
          ))}
        </dl>
      </Block>

      {/* FAQ */}
      <Block label="Questions" title="Before you start.">
        <Faq items={FAQ_CORE.slice(0, 6)} />
        <p className="mt-6"><Link href="/faq" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">All questions →</Link></p>
      </Block>

      <CtaBand from="home-bottom" />
    </>
  );
}

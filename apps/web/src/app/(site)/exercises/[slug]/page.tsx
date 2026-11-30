import Link from "next/link";
import { notFound } from "next/navigation";
import { BodyMap, levelsOf } from "@/components/site/body-map";
import { hasPublic } from "@/components/site/media";
import { Answer, Block, Cta, CtaBand, Faq, JsonLd, PageHead, Sources } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { muscle, walkthrough } from "@/lib/content";
import { hubsFor, siteExercise, siteExercises } from "@/lib/site/content";
import { CONTENT_UPDATED, ld, pageMeta } from "@/lib/site/seo";

export const dynamicParams = false;
export const generateStaticParams = () => siteExercises().filter((e) => e.copy).map((e) => ({ slug: e.slug }));

const ROLE: Record<string, string> = { primary: "Primary mover", secondary: "Secondary", assist: "Assists" };
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const e = siteExercise((await params).slug);
  if (!e?.copy) return {};
  return pageMeta({
    title: `${e.name}: muscles worked, form and how to film it`,
    description: e.copy.answer.length > 155 ? `${e.copy.answer.slice(0, 152).replace(/\s\S*$/, "")}…` : e.copy.answer,
    path: `/exercises/${e.slug}`, type: "article",
  });
}

export default async function ExercisePage({ params }: { params: Promise<{ slug: string }> }) {
  const e = siteExercise((await params).slug);
  if (!e?.copy) notFound();
  const c = e.copy;
  const w = walkthrough(e);
  const path = `/exercises/${e.slug}`;
  const from = `ex-${e.slug}`;
  const prim = e.muscles.filter((m) => m.role === "primary").map((m) => m.id);
  const related = siteExercises().filter((x) => x.id !== e.id && x.copy && (x.group === e.group || x.muscles.some((m) => m.role === "primary" && prim.includes(m.id)))).slice(0, 4);
  const sample = [`samples/ex/${e.id}.mp4`, `samples/ex/${e.id}.jpg`].find(hasPublic);
  const hubs = hubsFor(e.muscles.map((m) => m.id));
  return (
    <>
      <JsonLd data={[
        ld.article({ title: `What muscles does the ${lower(e.name)} work?`, description: c.answer, path, updated: CONTENT_UPDATED }),
        ld.crumbs([["Home", "/"], ["Exercises", "/exercises"], [e.name, path]]),
        ...(c.faq?.length ? [ld.faq(c.faq)] : []),
      ]} />
      <PageHead crumbs={[["Home", "/"], ["Exercises", "/exercises"], [e.name, path]]} label={`${e.group} · Muscles worked`} title={`What muscles does the ${lower(e.name)} work?`}>
        <Answer>{c.answer}</Answer>
        {c.intro && <p className="mt-5 leading-relaxed text-ink-2">{c.intro}</p>}
      </PageHead>

      <Block label="Muscles worked" title="Ranked, from the main movers down." intro="Red shows the primary movers; lighter red, the muscles that help.">
        <div className="grid gap-8 sm:grid-cols-5">
          <figure className="sm:col-span-2">
            <div className="rounded-[20px] border border-line bg-card p-5"><BodyMap levels={levelsOf(e.muscles)} className="w-full" title={`Muscles worked in the ${lower(e.name)}`} /></div>
            <figcaption className="mt-3 flex gap-4 font-mono text-[0.65rem] tracking-wide text-muted uppercase">
              {(["primary", "secondary", "assist"] as const).map((r, i) => <span key={r} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brand" style={{ opacity: [1, 0.62, 0.32][i] }} />{r}</span>)}
            </figcaption>
          </figure>
          <ol className="divide-y divide-line border-y border-line sm:col-span-3">
            {e.muscles.map((m) => (
              <li key={m.id} className="py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold tracking-[-0.01em]">{muscle(m.id).name}</p>
                  <span className={`font-mono text-[0.65rem] tracking-wide uppercase ${m.role === "primary" ? "text-brand-ink" : "text-muted"}`}>{ROLE[m.role] ?? m.role}</span>
                </div>
                {c.muscles?.[m.id] && <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{c.muscles[m.id]}</p>}
                <p className="mt-1.5 text-sm text-muted">Cue: “{m.cue}”</p>
              </li>
            ))}
          </ol>
        </div>
        {hubs.length > 0 && (
          <p className="mt-6 text-sm text-muted">More on these muscles: {hubs.map((h, i) => <span key={h.slug}>{i > 0 && ", "}<Link href={`/muscles/${h.slug}`} className="underline decoration-line-2 underline-offset-2 hover:text-ink">{h.name.toLowerCase()}</Link></span>)}</p>
        )}
      </Block>

      {/* Product moment: what Musclit makes from this lift */}
      <Block label="As a Reel" title={`Show this on your own ${lower(e.name)}.`}
        intro={`Film a set, and Musclit lights up the ${e.muscles.filter((m) => m.role === "primary").map((m) => muscle(m.id).short.toLowerCase()).join(" and ")} as you move, pauses at the key point of each rep and puts the cue on screen.`}>
        <div className="grid items-center gap-8 sm:grid-cols-2">
          <div className="mx-auto w-full max-w-[16rem] overflow-hidden rounded-[24px] border border-line bg-ink">
            {sample?.endsWith(".mp4")
              ? <video src={`/${sample}`} autoPlay muted loop playsInline className="aspect-[9/16] w-full object-cover" aria-label={`A Musclit Reel of a ${lower(e.name)}`} />
              : <img src={sample ? `/${sample}` : "/samples/clean_lab.jpg"} alt={sample ? `A Musclit Reel of a ${lower(e.name)}` : "A Musclit Reel in the Clean Lab style"} loading="lazy" className="aspect-[9/16] w-full object-cover" />}
            {!sample && <p className="bg-paper px-3 py-2 text-center font-mono text-[0.65rem] tracking-wide text-muted uppercase">Example: a lat pulldown Reel</p>}
          </div>
          <div>
            <ul className="space-y-3 text-ink-2">
              {["Muscles tracked rep after rep", "A pause at the key point of each rep", "A card for each muscle with its cue", "A caption and hashtags to paste"].map((t) => <li key={t} className="flex gap-3"><span aria-hidden className="text-brand">●</span>{t}</li>)}
            </ul>
            <div className="mt-7 max-w-xs"><Cta from={`${from}-reel`}>Make a {lower(e.name)} Reel</Cta></div>
            <p className="mt-3 text-sm text-muted">Free check first. $2 if you like the plan.</p>
          </div>
        </div>
      </Block>

      {(c.steps?.length || c.mistakes?.length) && (
        <Block label="Technique" title="How to do it, and what to watch for.">
          <div className="grid gap-10 sm:grid-cols-2">
            {c.steps?.length ? (
              <div>
                <Label>Steps</Label>
                <ol className="mt-4 space-y-3">
                  {c.steps.map((s, i) => <li key={i} className="flex gap-3 leading-relaxed text-ink-2"><span className="mt-1 font-mono text-xs text-muted tabular">{String(i + 1).padStart(2, "0")}</span>{s}</li>)}
                </ol>
              </div>
            ) : null}
            {c.mistakes?.length ? (
              <div>
                <Label>Common mistakes</Label>
                <ul className="mt-4 divide-y divide-line border-y border-line">
                  {c.mistakes.map((m) => <li key={m.mistake} className="py-3"><p className="font-medium">{m.mistake}</p><p className="mt-1 text-sm leading-relaxed text-muted">Fix: {m.fix}</p></li>)}
                </ul>
              </div>
            ) : null}
          </div>
        </Block>
      )}

      <Block label="Filming" title="The angle that shows it best." intro={c.filming}>
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="overflow-hidden rounded-[20px] border border-line bg-card">
            <img src={w.card} alt={`Filming angle for the ${lower(e.name)}: ${w.angleTag}`} loading="lazy" className="w-full" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-[-0.02em]">{w.angleTag}</p>
            <p className="mt-1 font-mono text-sm text-muted">{e.filming.distance_m} m away</p>
            <p className="mt-4 leading-relaxed text-ink-2">{e.filming.tip}</p>
            <p className="mt-6"><Link href="/guides/how-to-film-exercise-videos-on-your-phone" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">How to film any lift on your phone →</Link></p>
          </div>
        </div>
      </Block>

      {c.caption && (
        <Block label="Caption idea" title="Something to post it with." intro="Musclit writes a caption and hashtags like this for every Reel. Edit it or use it as it is.">
          <div className="rounded-[20px] border border-line bg-card p-6">
            <p className="leading-relaxed whitespace-pre-line">{c.caption}</p>
            {c.hashtags?.length ? <p className="mt-4 text-sm leading-relaxed text-muted">{c.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}</p> : null}
          </div>
        </Block>
      )}

      {c.faq?.length ? <Block label="Questions" title={`About the ${lower(e.name)}.`}><Faq items={c.faq} /><Sources items={c.sources} /></Block> : null}

      {related.length > 0 && (
        <Block label="Related" title="Lifts that pair with it.">
          <ul className="grid gap-3 sm:grid-cols-2">
            {related.map((x) => (
              <li key={x.id}><Link href={`/exercises/${x.slug}`} className="press flex items-center justify-between rounded-[16px] border border-line bg-card px-5 py-4 hover:border-ink">
                <span><span className="font-medium">{x.name}</span><span className="ml-2 text-sm text-muted">{x.group}</span></span><span aria-hidden>→</span>
              </Link></li>
            ))}
          </ul>
        </Block>
      )}
      <CtaBand from={`${from}-bottom`} title={`Turn your next ${lower(e.name)} into a Reel.`} />
    </>
  );
}

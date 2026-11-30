import Link from "next/link";
import { notFound } from "next/navigation";
import { HeroReel } from "@/components/site/media";
import { Block, Cta, CtaBand, Faq, JsonLd, Trust, Wrap } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { styles } from "@/lib/content";
import { PERSONAS, PROMISES, STEPS } from "@/lib/site/copy";
import { ld, pageMeta } from "@/lib/site/seo";

export const dynamicParams = false;
export const generateStaticParams = () => PERSONAS.map((p) => ({ persona: p.slug }));

export async function generateMetadata({ params }: { params: Promise<{ persona: string }> }) {
  const { persona } = await params;
  const p = PERSONAS.find((x) => x.slug === persona);
  return p ? pageMeta({ title: p.metaTitle, description: p.metaDescription, path: `/for/${p.slug}` }) : {};
}

export default async function PersonaPage({ params }: { params: Promise<{ persona: string }> }) {
  const { persona } = await params;
  const p = PERSONAS.find((x) => x.slug === persona);
  if (!p) notFound();
  const from = `for-${p.slug}`;
  return (
    <>
      <JsonLd data={[ld.faq(p.faq), ld.crumbs([["Home", "/"], [p.name, `/for/${p.slug}`]])]} />
      <section className="pt-8 pb-14 md:pt-16 md:pb-20">
        <Wrap className="grid items-center gap-10 grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-7 animate-rise">
            <Label>{p.label}</Label>
            <h1 className="mt-4 text-[2.4rem] leading-[1.02] font-semibold tracking-[-0.045em] text-balance md:text-[3.6rem]">{p.title}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">{p.lead}</p>
            <div className="mt-8 max-w-sm"><Cta from={`${from}-hero`} /></div>
            <Trust className="mt-6" />
          </div>
          <div className="md:col-span-5 animate-rise [animation-delay:140ms]"><HeroReel styles={styles().map(({ id, name }) => ({ id, name }))} /></div>
        </Wrap>
      </section>

      <Block label="Sound familiar?" title="What gets in the way now.">
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
          {p.pains.map(([t, d]) => <div key={t} className="border-t border-ink pt-4"><dt className="font-semibold tracking-[-0.01em]">{t}</dt><dd className="mt-1.5 text-sm leading-relaxed text-muted">{d}</dd></div>)}
        </dl>
      </Block>

      <Block label="What to post" title="Ideas that work well.">
        <dl className="grid gap-4 sm:grid-cols-3">
          {p.uses.map(([t, d]) => <div key={t} className="rounded-[20px] border border-line bg-card p-5"><dt className="font-semibold">{t}</dt><dd className="mt-2 text-sm leading-relaxed text-muted">{d}</dd></div>)}
        </dl>
      </Block>

      <Block label="How it works" title="Film, check, choose, post.">
        <ol className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
          {STEPS.map((s, i) => <li key={s.t} className="border-t border-line pt-4"><Label>{String(i + 1).padStart(2, "0")}</Label><p className="mt-2 font-semibold">{s.t}</p><p className="mt-1 text-sm leading-relaxed text-muted">{s.d}</p></li>)}
        </ol>
        <p className="mt-6"><Link href="/pricing" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">See pricing →</Link></p>
      </Block>

      <Block label="Our promise" title="You only pay for Reels that work.">
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {PROMISES.map(([t, d]) => <div key={t} className="border-t border-line pt-4"><dt className="font-semibold">{t}</dt><dd className="mt-1 text-sm leading-relaxed text-muted">{d}</dd></div>)}
        </dl>
      </Block>

      <Block label="Questions" title={`For ${p.name.toLowerCase()}.`}><Faq items={p.faq} /></Block>
      <CtaBand from={`${from}-bottom`} />
    </>
  );
}

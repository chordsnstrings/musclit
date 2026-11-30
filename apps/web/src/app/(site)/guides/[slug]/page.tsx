import Link from "next/link";
import { notFound } from "next/navigation";
import { Answer, Cta, CtaBand, Faq, JsonLd, PageHead, Prose, Sources, Wrap } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { guides } from "@/lib/site/content";
import { CONTENT_UPDATED, ld, pageMeta } from "@/lib/site/seo";

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(guides()).map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const g = guides()[slug];
  return g ? pageMeta({ title: g.title, description: g.description, path: `/guides/${slug}`, type: "article" }) : {};
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const all = guides();
  const g = all[slug];
  if (!g) notFound();
  const path = `/guides/${slug}`;
  const others = Object.entries(all).filter(([s]) => s !== slug).slice(0, 3);
  return (
    <>
      <JsonLd data={[
        ld.article({ title: g.title, description: g.description, path, updated: CONTENT_UPDATED }),
        ld.crumbs([["Home", "/"], ["Guides", "/guides"], [g.title, path]]),
        ...(g.faq?.length ? [ld.faq(g.faq)] : []),
      ]} />
      <PageHead crumbs={[["Home", "/"], ["Guides", "/guides"], [g.title, path]]} label={`Guide · updated ${CONTENT_UPDATED}`} title={g.title}>
        <Answer>{g.answer}</Answer>
      </PageHead>
      <Wrap className="grid gap-10 pb-16 grid-cols-1 md:grid-cols-12">
        <aside className="md:col-span-3">
          <nav aria-label="On this page" className="md:sticky md:top-24">
            <Label>On this page</Label>
            <ol className="mt-3 space-y-2 text-sm">
              {g.sections.map((s, i) => <li key={s.heading}><a href={`#s${i + 1}`} className="text-muted hover:text-ink">{s.heading}</a></li>)}
            </ol>
          </nav>
        </aside>
        <article className="md:col-span-8 md:col-start-5">
          {g.sections.map((s, i) => (
            <section key={s.heading} id={`s${i + 1}`} className="scroll-mt-24 border-t border-line py-8 first:border-t-0 first:pt-0">
              <h2 className="text-2xl font-semibold tracking-[-0.03em]">{s.heading}</h2>
              <Prose md={s.body} className="mt-4" />
              {i === 1 && (
                <div className="mt-8 flex flex-col gap-4 rounded-[20px] border border-ink bg-ink p-6 text-paper sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-medium">Skip the editing: get a muscle-map Reel from your clip in about two minutes.</p>
                  <Cta from={`guide-${slug}-mid`} className="!w-auto flex-none !bg-paper !text-ink">Try it</Cta>
                </div>
              )}
            </section>
          ))}
          {g.checklist?.length ? (
            <div className="mt-4 rounded-[20px] border border-line bg-card p-6">
              <Label>Checklist</Label>
              <ul className="mt-4 space-y-2.5">{g.checklist.map((c) => <li key={c} className="flex gap-3"><span aria-hidden className="grid size-5 flex-none place-items-center rounded-full border border-line-2 text-[0.65rem]">✓</span>{c}</li>)}</ul>
            </div>
          ) : null}
          {g.faq?.length ? <div className="mt-12"><Label>Questions</Label><Faq items={g.faq} className="mt-3" /></div> : null}
          <Sources items={g.sources} />
          {others.length > 0 && (
            <div className="mt-12">
              <Label>More guides</Label>
              <ul className="mt-3 space-y-2">{others.map(([s, o]) => <li key={s}><Link href={`/guides/${s}`} className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">{o.title}</Link></li>)}</ul>
            </div>
          )}
        </article>
      </Wrap>
      <CtaBand from={`guide-${slug}-bottom`} />
    </>
  );
}

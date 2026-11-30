import Link from "next/link";
import { notFound } from "next/navigation";
import { Answer, Block, Cta, CtaBand, Faq, JsonLd, PageHead, Prose, Sources } from "@/components/site/parts";
import { comparisons } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(comparisons()).map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const c = comparisons()[slug];
  return c ? pageMeta({ title: c.title, description: c.description, path: `/compare/${slug}`, type: "article" }) : {};
}

export default async function ComparePage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const all = comparisons();
  const c = all[slug];
  if (!c) notFound();
  const path = `/compare/${slug}`;
  return (
    <>
      <JsonLd data={[
        ld.article({ title: c.title, description: c.description, path, updated: c.checked ?? "2026-11-30" }),
        ld.crumbs([["Home", "/"], ["Compare", "/compare"], [`Musclit vs ${c.name}`, path]]),
        ...(c.faq?.length ? [ld.faq(c.faq)] : []),
      ]} />
      <PageHead crumbs={[["Home", "/"], ["Compare", "/compare"], [`vs ${c.name}`, path]]} label={`Comparison${c.checked ? ` · facts checked ${c.checked}` : ""}`} title={c.title}>
        <Answer>{c.answer}</Answer>
        <div className="mt-6 max-w-xs"><Cta from={`compare-${slug}-top`}>Try Musclit on a clip</Cta></div>
      </PageHead>

      <Block label="Side by side" title={`Musclit and ${c.name}, feature by feature.`}>
        <div className="overflow-x-auto rounded-[20px] border border-line bg-card">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead><tr className="border-b border-line font-mono text-[0.65rem] tracking-wide text-muted uppercase">
              <th scope="col" className="px-5 py-3 font-medium"> </th><th scope="col" className="px-5 py-3 font-medium text-ink">Musclit</th><th scope="col" className="px-5 py-3 font-medium">{c.name}</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {c.rows.map((r) => (
                <tr key={r.feature} className="align-top">
                  <th scope="row" className="px-5 py-4 font-medium">{r.feature}</th>
                  <td className="px-5 py-4 text-ink-2">{r.musclit}</td>
                  <td className="px-5 py-4 text-muted">{r.other}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      {c.sections?.map((s, i) => (
        <Block key={s.heading} label={String(i + 1).padStart(2, "0")} title={s.heading}><Prose md={s.body} /></Block>
      ))}

      {c.choose_other?.length ? (
        <Block label="Fair's fair" title={`When ${c.name} is the better pick.`}>
          <ul className="space-y-3">{c.choose_other.map((x) => <li key={x} className="flex gap-3 leading-relaxed text-ink-2"><span aria-hidden className="mt-2.5 h-px w-3 flex-none bg-ink" />{x}</li>)}</ul>
        </Block>
      ) : null}

      {c.faq?.length ? <Block label="Questions" title="Common questions."><Faq items={c.faq} /><Sources items={c.sources} checked={c.checked} /></Block> : null}

      <Block label="Other comparisons" title="See how it stacks up elsewhere.">
        <ul className="flex flex-wrap gap-2">
          {Object.entries(all).filter(([s]) => s !== slug).map(([s, o]) => (
            <li key={s}><Link href={`/compare/${s}`} className="press inline-block rounded-full border border-line-2 bg-card px-3.5 py-2 text-sm hover:border-ink">vs {o.name}</Link></li>
          ))}
        </ul>
      </Block>
      <CtaBand from={`compare-${slug}-bottom`} />
    </>
  );
}

import Link from "next/link";
import { CtaBand, JsonLd, PageHead } from "@/components/site/parts";
import { comparisons } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Musclit compared with editors and apps",
  description: "Honest comparisons of Musclit with CapCut, Canva, InShot, Instagram's Edits and hiring a video editor: time, cost and what each does best.",
  path: "/compare",
});

export default function Compare() {
  const all = Object.entries(comparisons());
  return (
    <>
      <JsonLd data={ld.crumbs([["Home", "/"], ["Compare", "/compare"]])} />
      <PageHead label="Compare" title="Musclit or something else?" lead="Fair comparisons with the tools trainers already use, including when the other option is the better pick. Facts are checked against each product's own site." />
      <section className="pb-20">
        <ul className="stagger mx-auto grid w-full max-w-6xl gap-4 px-5 sm:grid-cols-2 md:grid-cols-3 md:px-8">
          {all.map(([slug, c]) => (
            <li key={slug}>
              <Link href={`/compare/${slug}`} className="press flex h-full flex-col rounded-[20px] border border-line bg-card p-5 transition-colors hover:border-ink">
                <p className="font-mono text-[0.7rem] tracking-wide text-muted uppercase">Musclit vs</p>
                <p className="mt-1 text-2xl font-semibold tracking-[-0.03em]">{c.name}</p>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{c.description}</p>
                <p className="mt-5 text-sm font-medium">Read the comparison →</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CtaBand from="compare-bottom" />
    </>
  );
}

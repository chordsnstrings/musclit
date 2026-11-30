import Link from "next/link";
import { CtaBand, JsonLd, PageHead } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { guides } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Guides for trainers who post",
  description: "Filming exercise videos on your phone, camera angles for every lift, Reel sizes and safe zones, muscle-overlay videos and Instagram for personal trainers.",
  path: "/guides",
});

export default function Guides() {
  const all = Object.entries(guides());
  return (
    <>
      <JsonLd data={ld.crumbs([["Home", "/"], ["Guides", "/guides"]])} />
      <PageHead label="Guides" title="Film better. Post with less effort." lead="Practical guides for trainers who post: no fluff, sources at the bottom of each one." />
      <section className="pb-20">
        <ol className="mx-auto w-full max-w-4xl divide-y divide-line border-y border-line px-5 md:px-8">
          {all.map(([slug, g], i) => (
            <li key={slug}>
              <Link href={`/guides/${slug}`} className="press group grid gap-2 py-6 grid-cols-1 md:grid-cols-12 md:gap-6">
                <Label className="md:col-span-1">{String(i + 1).padStart(2, "0")}</Label>
                <div className="md:col-span-10">
                  <p className="text-lg font-semibold tracking-[-0.02em] group-hover:underline group-hover:underline-offset-4">{g.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{g.description}</p>
                </div>
                <span aria-hidden className="hidden self-center text-right md:col-span-1 md:block">→</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <CtaBand from="guides-bottom" />
    </>
  );
}

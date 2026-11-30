import { CtaBand, Faq, JsonLd, PageHead } from "@/components/site/parts";
import { FAQ_CORE, PERSONAS } from "@/lib/site/copy";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Questions about Musclit",
  description: "What you need to film, which exercises work, when you pay, watermarks, your footage, Reels that never expire and cancelling the monthly plan.",
  path: "/faq",
});

export default function FaqPage() {
  const more = PERSONAS.flatMap((p) => p.faq).filter((f, i, a) => a.findIndex((g) => g.q === f.q) === i);
  const all = [...FAQ_CORE, ...more];
  return (
    <>
      <JsonLd data={[ld.faq(all), ld.crumbs([["Home", "/"], ["Questions", "/faq"]])]} />
      <PageHead label="Questions" title="Everything you might ask first." lead="Can't find yours? Email us from the link at the bottom of the page." />
      <section className="pb-20">
        <div className="mx-auto w-full max-w-3xl px-5 md:px-8"><Faq items={all} /></div>
      </section>
      <CtaBand from="faq-bottom" />
    </>
  );
}

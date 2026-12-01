import { Block, CtaBand, JsonLd, PageHead } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { styles } from "@/lib/content";
import { ld, pageMeta } from "@/lib/site/seo";

const N = styles().length;

export const metadata = pageMeta({
  title: `${N} Reel styles, all the same price`,
  description: "Archive, Clean Lab, Bold Sport, Dark Minimal, Body Map, Form Coach, Caption Pop and Scoreboard. Every Musclit style keeps the muscles clear and your footage untouched.",
  path: "/styles",
});

const RULES = [
  ["Plain English on every card", "\"Paused\", not jargon. The muscle's name, its role and one coaching cue."],
  ["Your footage is never altered", "No contrast, colour, brightness or blur changes, even during pauses. Styles only add layers."],
  ["The muscles always stay clear", "Soft red with no outline, corner brackets on the working muscle, and no card or caption ever covers them."],
  ["Readable on a phone", "Built at 1080×1920 with big, simple type that reads at a glance."],
];

export default function Styles() {
  const all = styles();
  return (
    <>
      <JsonLd data={ld.crumbs([["Home", "/"], ["Styles", "/styles"]])} />
      <PageHead label="Styles" title={`${N} looks. Pick one per Reel.`}
        lead={`All ${N} cost the same and work with every exercise. Before you pay, you see a live preview frame of your own clip in the style you pick.`} />
      <section className="pb-16">
        <ul className="stagger mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-4 gap-y-10 px-5 md:grid-cols-4 md:px-8">
          {all.map((s, i) => (
            <li key={s.id}>
              <div className="aspect-[9/16] overflow-hidden rounded-[20px] border border-line bg-surface">
                <img src={`/samples/${s.id}.jpg`} alt={`A Reel frame in the ${s.name} style`} loading={i < 4 ? "eager" : "lazy"} className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]" />
              </div>
              <Label className="mt-3">{String(i + 1).padStart(2, "0")}</Label>
              <p className="mt-1 font-semibold tracking-[-0.01em]">{s.name}</p>
              <p className="text-sm leading-snug text-muted">{s.blurb}</p>
            </li>
          ))}
        </ul>
      </section>
      <Block label="Every style" title="Four rules no style breaks.">
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {RULES.map(([t, d]) => <div key={t} className="border-t border-line pt-4"><dt className="font-semibold">{t}</dt><dd className="mt-1 text-sm leading-relaxed text-muted">{d}</dd></div>)}
        </dl>
      </Block>
      <CtaBand from="styles-bottom" title={`See your own clip in all ${N}.`} text="Upload a set, get the free check, and flip between styles on a live preview before you pay." />
    </>
  );
}

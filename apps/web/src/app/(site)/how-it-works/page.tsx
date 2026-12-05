import Link from "next/link";
import { BeforeAfter } from "@/components/site/media";
import { Block, CtaBand, Faq, JsonLd, PageHead, Trust } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { mediaUrl, rules } from "@/lib/content";
import { FAQ_CORE, STEPS } from "@/lib/site/copy";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "How it works: from phone clip to Reel",
  description: "Film with your phone's camera, upload, get a free check, review the muscles and pauses, pay $2 and download a 1080×1920 Reel with a caption.",
  path: "/how-it-works",
});

const DETAIL = [
  "Choose the exercise first. Musclit shows you a photo of the exact angle, the phone height and the distance. Stand the phone upright on something steady and film 2 to 5 clean reps with your phone's normal camera app.",
  "Upload the MP4 or MOV (up to 60 seconds and 200 MB). The free check looks at framing, light, shake, how many people are in view and whether the body can be tracked. A clip that won't work gets a plain reason and costs nothing; a borderline one gets a warning and you decide.",
  "You see the plan: the exercise name, the muscles (primary, secondary, assist) and the pause points at the key moment of each rep. Rename, switch muscles on or off, nudge pauses, pick one of 16 styles with a live preview frame, and turn your logo on or off. If your whole body is in shot, you can also turn on the 3D spin.",
  "Pay $2 or use a Reel you already have. The Reel is made in about two minutes and we email you when it's ready. Download the MP4, copy the caption and hashtags, and post.",
];

export default function HowItWorks() {
  const rs = rules();
  const pic = (r: (typeof rs)[number]) => mediaUrl(r.media.do.find((m) => m.endsWith(".jpg")) ?? r.media.do[0]);
  return (
    <>
      <JsonLd data={ld.crumbs([["Home", "/"], ["How it works", "/how-it-works"]])} />
      <PageHead label="How it works" title="From a phone clip to a finished Reel, in four steps."
        lead="Everything happens on your phone. You film with the camera app you already use; Musclit does the tracking, the pauses, the cards and the caption.">
        <Trust className="mt-6" />
      </PageHead>

      <section className="pb-6">
        <div className="mx-auto w-full max-w-6xl px-5 md:px-8">
          <ol className="divide-y divide-line border-y border-line">
            {STEPS.map((s, i) => (
              <li key={s.t} className="grid gap-3 py-8 grid-cols-1 md:grid-cols-12 md:gap-8">
                <div className="md:col-span-4">
                  <Label>Step {String(i + 1).padStart(2, "0")}</Label>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">{s.t}</h2>
                </div>
                <p className="leading-relaxed text-ink-2 md:col-span-8">{DETAIL[i]}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Block label="See the difference" title="Your footage stays exactly as you filmed it." intro="Styles only add layers on top: the muscles, brackets, cards and captions. No filters, colour changes or blur, even during the pauses.">
        <BeforeAfter />
      </Block>

      <Block label="Filming" title="Get the angle right once, and every Reel lands." intro="The free check uses these same rules, so following them is the quickest way to a clip that passes.">
        <ul className="grid gap-4 sm:grid-cols-2">
          {rs.map((r) => {
            const src = pic(r);
            return (
              <li key={r.id} className="overflow-hidden rounded-[20px] border border-line bg-card">
                {src && <img src={src} alt={r.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />}
                <div className="p-5">
                  <p className="font-semibold tracking-[-0.01em]">{r.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2"><span className="font-medium text-ok">Do: </span>{r.do}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted"><span className="font-medium text-brand-ink">Don&apos;t: </span>{r.dont}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-6"><Link href="/guides/how-to-film-exercise-videos-on-your-phone" className="font-medium underline decoration-line-2 underline-offset-4 hover:decoration-ink">The full filming guide →</Link></p>
      </Block>

      <Block label="Questions" title="Good to know."><Faq items={FAQ_CORE.slice(0, 6)} /></Block>
      <CtaBand from="how-bottom" />
    </>
  );
}

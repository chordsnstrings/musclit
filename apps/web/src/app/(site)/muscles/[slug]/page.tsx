import Link from "next/link";
import { notFound } from "next/navigation";
import { BodyMap } from "@/components/site/body-map";
import { Answer, Block, CtaBand, Faq, JsonLd, PageHead, Sources } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { muscle } from "@/lib/content";
import { hubExercises, hubs } from "@/lib/site/content";
import { CONTENT_UPDATED, ld, pageMeta } from "@/lib/site/seo";

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(hubs()).map((slug) => ({ slug }));

const titleOf = (name: string) => `${name} muscles: what they do and the lifts that train them`;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const h = hubs()[slug];
  return h ? pageMeta({ title: titleOf(h.name), description: h.answer.length > 155 ? `${h.answer.slice(0, 152).replace(/\s\S*$/, "")}…` : h.answer, path: `/muscles/${slug}`, type: "article" }) : {};
}

export default async function HubPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const h = hubs()[slug];
  if (!h) notFound();
  const path = `/muscles/${slug}`;
  const exs = hubExercises(h);
  return (
    <>
      <JsonLd data={[
        ld.article({ title: titleOf(h.name), description: h.answer, path, updated: CONTENT_UPDATED }),
        ld.crumbs([["Home", "/"], ["Muscles", "/muscles"], [h.name, path]]),
        ...(h.faq?.length ? [ld.faq(h.faq)] : []),
      ]} />
      <PageHead crumbs={[["Home", "/"], ["Muscles", "/muscles"], [h.name, path]]} label="Muscle guide" title={titleOf(h.name)}>
        <Answer>{h.answer}</Answer>
      </PageHead>

      <Block label="The muscles" title={`What's in the ${h.name.toLowerCase()}.`} intro={h.intro}>
        <div className="grid gap-8 sm:grid-cols-5">
          <div className="rounded-[20px] border border-line bg-card p-5 sm:col-span-2">
            <BodyMap levels={Object.fromEntries(h.muscles.map((m) => [m, "primary" as const]))} className="w-full" title={`${h.name} muscles on a body map`} />
          </div>
          <dl className="divide-y divide-line border-y border-line sm:col-span-3">
            {h.muscles.map((m) => (
              <div key={m} className="py-4">
                <dt className="font-semibold tracking-[-0.01em]">{muscle(m).name} <span className="font-normal text-muted">({muscle(m).short})</span></dt>
                {h.muscle_notes?.[m] && <dd className="mt-1.5 text-sm leading-relaxed text-ink-2">{h.muscle_notes[m]}</dd>}
              </div>
            ))}
          </dl>
        </div>
      </Block>

      {exs.length > 0 && (
        <Block label="Lifts" title="Exercises that train them." intro="Each one has a page with the muscles ranked, form cues and the filming angle.">
          <ul className="grid gap-3 sm:grid-cols-2">
            {exs.map((e) => (
              <li key={e.id}><Link href={`/exercises/${e.slug}`} className="press flex items-center justify-between rounded-[16px] border border-line bg-card px-5 py-4 hover:border-ink">
                <span><span className="font-medium">{e.name}</span><span className={`ml-2 font-mono text-[0.65rem] tracking-wide uppercase ${e.role === "primary" ? "text-brand-ink" : "text-muted"}`}>{e.role}</span></span><span aria-hidden>→</span>
              </Link></li>
            ))}
          </ul>
        </Block>
      )}

      {(h.training_tips?.length || h.posting_tips?.length) && (
        <Block label="Tips" title="Training them, and showing them on camera.">
          <div className="grid gap-10 sm:grid-cols-2">
            {[["Training", h.training_tips], ["On camera", h.posting_tips]].map(([t, list]) => (list as string[] | undefined)?.length ? (
              <div key={t as string}>
                <Label>{t as string}</Label>
                <ul className="mt-4 space-y-3">{(list as string[]).map((x) => <li key={x} className="flex gap-3 leading-relaxed text-ink-2"><span aria-hidden className="mt-2.5 h-px w-3 flex-none bg-ink" />{x}</li>)}</ul>
              </div>
            ) : null)}
          </div>
        </Block>
      )}

      {h.faq?.length ? <Block label="Questions" title={`About the ${h.name.toLowerCase()}.`}><Faq items={h.faq} /><Sources items={h.sources} /></Block> : null}
      <CtaBand from={`hub-${slug}-bottom`} title={`Show the ${h.name.toLowerCase()} working, in every rep.`} />
    </>
  );
}

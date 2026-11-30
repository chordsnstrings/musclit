import Link from "next/link";
import { BodyMap } from "@/components/site/body-map";
import { CtaBand, JsonLd, PageHead } from "@/components/site/parts";
import { hubExercises, hubs } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Muscle guides: what each group does",
  description: "Back, chest, shoulders, arms, core, glutes, legs and the posterior chain: what the muscles do, the lifts that train them and how to show them on camera.",
  path: "/muscles",
});

export default function Muscles() {
  const all = Object.entries(hubs());
  return (
    <>
      <JsonLd data={ld.crumbs([["Home", "/"], ["Muscles", "/muscles"]])} />
      <PageHead label="Muscles" title="Know what's working, then show it."
        lead="Each guide covers what the muscles do, the lifts that train them and how to film them so they read clearly in a Reel." />
      <section className="pb-20">
        <ul className="stagger mx-auto grid w-full max-w-6xl gap-4 px-5 sm:grid-cols-2 md:grid-cols-4 md:px-8">
          {all.map(([slug, h]) => (
            <li key={slug}>
              <Link href={`/muscles/${slug}`} className="press block rounded-[20px] border border-line bg-card p-5 transition-colors hover:border-ink">
                <BodyMap levels={Object.fromEntries(h.muscles.map((m) => [m, "primary" as const]))} className="w-full" title={`${h.name} muscles`} />
                <p className="mt-4 font-semibold tracking-[-0.01em]">{h.name}</p>
                <p className="mt-1 text-sm text-muted">{hubExercises(h).length} lifts</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CtaBand from="muscles-bottom" />
    </>
  );
}

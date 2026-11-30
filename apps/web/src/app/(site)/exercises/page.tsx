import Link from "next/link";
import { BodyMap, levelsOf } from "@/components/site/body-map";
import { CtaBand, JsonLd, PageHead } from "@/components/site/parts";
import { Label } from "@/components/ui";
import { siteExercises } from "@/lib/site/content";
import { ld, pageMeta } from "@/lib/site/seo";

export const metadata = pageMeta({
  title: "Exercises: muscles worked, form and filming angles",
  description: "What each lift works, ranked from primary movers to assist muscles, with form cues, common mistakes and the camera angle that shows it best.",
  path: "/exercises",
});

export default function Exercises() {
  const all = siteExercises();
  const groups = [...new Set(all.map((e) => e.group))];
  return (
    <>
      <JsonLd data={ld.crumbs([["Home", "/"], ["Exercises", "/exercises"]])} />
      <PageHead label="Exercises" title="What each lift works, and how to film it."
        lead="Muscles ranked from the main movers down, form cues, common mistakes and the exact camera angle. These are also the lifts Musclit turns into Reels." />
      <section className="pb-20">
        <div className="mx-auto w-full max-w-6xl space-y-12 px-5 md:px-8">
          {groups.map((g) => (
            <div key={g}>
              <Label>{g}</Label>
              <ul className="stagger mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {all.filter((e) => e.group === g).map((e) => {
                  const body = (
                    <>
                      <div className="flex-1">
                        <p className="font-semibold tracking-[-0.01em]">{e.name}</p>
                        <p className="mt-1 text-sm text-muted">{e.muscles.filter((m) => m.role === "primary").length} primary · {e.muscles.length} muscles</p>
                      </div>
                      <BodyMap levels={levelsOf(e.muscles)} className="w-28 flex-none" title={`Muscles worked in the ${e.name.toLowerCase()}`} />
                    </>
                  );
                  return (
                    <li key={e.id}>
                      {e.copy
                        ? <Link href={`/exercises/${e.slug}`} className="press flex items-center gap-4 rounded-[20px] border border-line bg-card p-5 transition-colors hover:border-ink">{body}</Link>
                        : <div className="flex items-center gap-4 rounded-[20px] border border-line bg-card p-5 opacity-70">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <CtaBand from="exercises-bottom" />
    </>
  );
}

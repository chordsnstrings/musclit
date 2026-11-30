import { notFound } from "next/navigation";
import { GuideSeen } from "@/components/guide-seen";
import { Screen, Section } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import { exercise, walkthrough } from "@/lib/content";

export default async function HowToFilm({ params }: { params: Promise<{ exercise: string }> }) {
  const { exercise: id } = await params;
  const ex = exercise(id);
  if (!ex) notFound();
  const w = walkthrough(ex);
  return (
    <Screen back={`/app/new/${id}`} eyebrow={ex.name} title={w.title}
      action={<Uploader exerciseId={id} label="Done filming? Upload video" />}>
      <GuideSeen />
      <p className="text-muted">{w.intro}</p>
      <ol className="stagger mt-8">
        {w.steps.map((s) => (
          <li key={s.id} className="grid grid-cols-4 gap-4 border-t border-line py-5">
            <span className="col-span-1 font-mono text-[1.6rem] leading-none font-light tracking-[-0.04em] text-muted tabular">{String(s.n).padStart(2, "0")}</span>
            <div className="col-span-3">
              <h2 className="font-semibold tracking-[-0.01em]">{s.title}</h2>
              <p className="mt-1.5 text-[0.98rem] leading-relaxed">{s.say}</p>
              <p className="mt-2 text-sm text-muted"><span className="font-mono text-[0.65rem] tracking-[0.14em] uppercase">Why</span> · {s.why}</p>
              {s.media.length > 0 && (
                <div className="-mr-5 mt-3 flex snap-x gap-2 overflow-x-auto pr-5 pb-1">
                  {s.media.map((m) => <img key={m} src={m} alt="" className="h-36 flex-none snap-start rounded-[12px] border border-line img-in" />)}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      <Section label="What we can and can't fix" className="mt-4">
        <ul className="space-y-2.5 text-[0.95rem] text-muted">{w.expectations.map((e) => <li key={e} className="flex gap-3"><span className="mt-2 h-1 w-1 flex-none rounded-full bg-muted" />{e}</li>)}</ul>
      </Section>
    </Screen>
  );
}

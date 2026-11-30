import { notFound } from "next/navigation";
import { GuideSeen } from "@/components/guide-seen";
import { Screen } from "@/components/ui";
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
      <ol className="mt-6 space-y-7">
        {w.steps.map((s) => (
          <li key={s.id} className="flex gap-4">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-brand font-extrabold text-white">{s.n}</span>
            <div>
              <h2 className="text-lg font-bold">{s.title}</h2>
              <p className="mt-1 text-[1.02rem] leading-relaxed">{s.say}</p>
              <p className="mt-1 text-sm text-muted">Why: {s.why}</p>
              {s.media.length > 0 && (
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {s.media.map((m) => <img key={m} src={m} alt="" className="h-40 flex-none rounded-2xl" />)}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      <h2 className="mt-10 text-lg font-bold">What we can and can't fix</h2>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-[0.95rem] text-muted">{w.expectations.map((e) => <li key={e}>{e}</li>)}</ul>
    </Screen>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { GeneralCard } from "@/components/general-card";
import { LinkButton, Screen } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import { exercise, walkthrough } from "@/lib/content";
import { requireUser } from "@/lib/session";

/** The exercise's exact angle, then straight to Upload. Before the very first upload we ask them to see how first. */
export default async function ExerciseCard({ params }: { params: Promise<{ exercise: string }> }) {
  const user = await requireUser();
  const firstTime = !(user as { guideAckAt?: Date | null }).guideAckAt;
  const { exercise: id } = await params;
  if (id === "other") return <GeneralCard firstTime={firstTime} />;
  const ex = exercise(id);
  if (!ex) notFound();
  const w = walkthrough(ex);
  return (
    <Screen back="/app/new" eyebrow="New Reel" title={ex.name}
      action={firstTime ? (
        <>
          <p className="text-center text-sm text-muted">First video? A 1-minute guide gets the angle right the first time.</p>
          <LinkButton href={`/app/new/${id}/how`}>Show me how to film it</LinkButton>
          <Uploader exerciseId={id} label="Skip, upload my video" variant="secondary" markGuideSeen />
        </>
      ) : (
        <>
          <Uploader exerciseId={id} />
          <Link href={`/app/new/${id}/how`} className="block py-2 text-center font-semibold text-muted underline">How to film it</Link>
        </>
      )}>
      <span className="inline-block rounded-full bg-brand px-3 py-1.5 text-sm font-bold text-white">{w.angleTag}</span>
      <img src={w.card} alt={`Where to put the phone for ${ex.name}`} className="mt-4 w-full rounded-3xl" />
      {(w.photo || w.dontPhoto) && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {w.photo && <figure><img src={w.photo} alt="The right way" className="aspect-[3/4] w-full rounded-2xl border-4 border-ok object-cover" /><figcaption className="mt-1 text-sm font-bold text-ok">Do</figcaption></figure>}
          {w.dontPhoto && <figure><img src={w.dontPhoto} alt="The wrong way" className="aspect-[3/4] w-full rounded-2xl border-4 border-brand object-cover" /><figcaption className="mt-1 text-sm font-bold text-brand-ink">Don't</figcaption></figure>}
        </div>
      )}
      <p className="mt-4 text-[1.05rem]">{ex.filming.tip}</p>
      <h2 className="mt-6 font-bold">{w.checklistTitle}</h2>
      <ul className="mt-2 space-y-2">
        {w.checklist.map((c) => <li key={c} className="flex gap-3"><span className="font-bold text-ok">✓</span><span>{c}</span></li>)}
      </ul>
      <p className="mt-4 text-sm text-muted">We never change your footage: a dark or shaky clip stays dark or shaky. The check is free and comes before you pay.</p>
    </Screen>
  );
}

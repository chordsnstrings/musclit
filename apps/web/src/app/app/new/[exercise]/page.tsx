import Link from "next/link";
import { notFound } from "next/navigation";
import { GeneralCard } from "@/components/general-card";
import { LinkButton, Screen, Section } from "@/components/ui";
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
          <LinkButton href={`/app/new/${id}/how`} arrow>Show me how to film it</LinkButton>
          <Uploader exerciseId={id} label="Skip, upload my video" variant="secondary" markGuideSeen />
        </>
      ) : (
        <>
          <Uploader exerciseId={id} />
          <Link href={`/app/new/${id}/how`} className="press block py-2 text-center text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">How to film it</Link>
        </>
      )}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />{w.angleTag}
        </span>
        <span className="rounded-full border border-line bg-card px-3 py-1.5 font-mono text-[0.7rem] tracking-wider text-muted">{ex.filming.distance_m.replace("-", "–")} m away</span>
      </div>
      <div className="mt-4 overflow-hidden rounded-[18px] border border-line bg-card">
        <img src={w.card} alt={`Where to put the phone for ${ex.name}`} className="w-full img-in" />
      </div>
      {(w.photo || w.dontPhoto) && (
        <div className="stagger mt-4 grid grid-cols-2 gap-3">
          {w.photo && (
            <figure>
              <img src={w.photo} alt="The right way" className="aspect-[3/4] w-full rounded-[14px] border-t-[3px] border-ok object-cover img-in" />
              <figcaption className="mt-2 flex items-center gap-1.5 font-mono text-[0.7rem] tracking-[0.14em] text-ok uppercase"><span className="h-1.5 w-1.5 rounded-full bg-ok" />Do</figcaption>
            </figure>
          )}
          {w.dontPhoto && (
            <figure>
              <img src={w.dontPhoto} alt="The wrong way" className="aspect-[3/4] w-full rounded-[14px] border-t-[3px] border-brand object-cover img-in" />
              <figcaption className="mt-2 flex items-center gap-1.5 font-mono text-[0.7rem] tracking-[0.14em] text-brand-ink uppercase"><span className="h-1.5 w-1.5 rounded-full bg-brand" />Don't</figcaption>
            </figure>
          )}
        </div>
      )}
      <p className="mt-6 text-[1.1rem] leading-snug tracking-[-0.01em] text-balance">{ex.filming.tip}</p>
      <Section label={w.checklistTitle} className="mt-8">
        <ol className="stagger divide-y divide-line">
          {w.checklist.map((c, i) => (
            <li key={c} className="grid grid-cols-4 gap-4 py-3">
              <span className="col-span-1 font-mono text-[0.7rem] tracking-[0.14em] text-muted">{String(i + 1).padStart(2, "0")}</span>
              <span className="col-span-3 text-[0.98rem] leading-snug">{c}</span>
            </li>
          ))}
        </ol>
      </Section>
      <p className="mt-6 text-sm text-muted">We never change your footage: a dark or shaky clip stays dark or shaky. The check is free and comes before you pay.</p>
    </Screen>
  );
}

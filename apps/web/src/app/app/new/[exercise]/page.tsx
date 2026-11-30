import { notFound } from "next/navigation";
import { LinkButton, Screen } from "@/components/ui";
import { exercise, walkthrough } from "@/lib/content";
import { GeneralCard } from "@/components/general-card";

export default async function ExerciseCard({ params }: { params: Promise<{ exercise: string }> }) {
  const { exercise: id } = await params;
  if (id === "other") return <GeneralCard />;
  const ex = exercise(id);
  if (!ex) notFound();
  const w = walkthrough(ex);
  return (
    <Screen back="/app/new" eyebrow="Step 1 of 2" title={ex.name}
      action={<>
        <LinkButton href={`/app/new/${id}/how`} variant="secondary">Not filmed yet? See how</LinkButton>
        <LinkButton href={`/app/new/${id}/upload`}>Choose video</LinkButton>
      </>}>
      <span className="inline-block rounded-full bg-brand px-3 py-1.5 text-sm font-bold text-white">{w.angleTag}</span>
      <img src={w.card} alt={`Where to put the phone for ${ex.name}`} className="mt-4 w-full rounded-3xl" />
      {(w.photo || w.dontPhoto) && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {w.photo && <figure><img src={w.photo} alt="The right way" className="aspect-[3/4] w-full rounded-2xl border-4 border-ok object-cover" /><figcaption className="mt-1 text-sm font-bold text-ok">Do</figcaption></figure>}
          {w.dontPhoto && <figure><img src={w.dontPhoto} alt="The wrong way" className="aspect-[3/4] w-full rounded-2xl border-4 border-brand object-cover" /><figcaption className="mt-1 text-sm font-bold text-brand-ink">Don't</figcaption></figure>}
        </div>
      )}
      <p className="mt-4 text-[1.05rem]">{ex.filming.tip}</p>
    </Screen>
  );
}

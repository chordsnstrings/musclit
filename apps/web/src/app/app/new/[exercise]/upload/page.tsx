import { notFound } from "next/navigation";
import { Screen } from "@/components/ui";
import { Uploader } from "@/components/uploader";
import { exercise, walkthrough } from "@/lib/content";

export default async function UploadPage({ params }: { params: Promise<{ exercise: string }> }) {
  const { exercise: id } = await params;
  const ex = id === "other" ? null : exercise(id);
  if (id !== "other" && !ex) notFound();
  const w = ex ? walkthrough(ex) : null;
  return (
    <Screen back={`/app/new/${id}`} title={w?.checklistTitle ?? "Check your video before you upload"}>
      <ul className="space-y-3">
        {(w?.checklist ?? ["Filmed upright, with the phone on a stand (not hand-held)", "Whole body and any weight in view the whole time",
          "Nothing in the way, light on you", "One exercise, 2 to 5 clean reps, under 60 seconds"]).map((c) => (
          <li key={c} className="flex gap-3 text-[1.05rem]"><span className="font-bold text-ok">✓</span><span>{c}</span></li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-muted">We never change your footage: a dark or shaky clip stays dark or shaky. The free check looks at your video before you pay.</p>
      <div className="mt-8"><Uploader exerciseId={ex?.id ?? null} /></div>
    </Screen>
  );
}

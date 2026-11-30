import Link from "next/link";
import { Screen } from "@/components/ui";
import { exercises } from "@/lib/content";
import { ExerciseSearch } from "@/components/exercise-search";

export const metadata = { title: "What are you filming?" };

export default function NewReel() {
  const list = exercises().map((e) => ({ id: e.id, name: e.name, group: e.group }));
  return (
    <Screen back="/app" eyebrow="New Reel" title="What are you filming?">
      <p className="mb-4 text-muted">Pick the exercise first. We'll show you exactly where to put your phone, so the muscles show up right.</p>
      <ExerciseSearch list={list} />
      <Link href="/app/new/other" className="mt-2 block rounded-2xl px-2 py-4 text-muted">Something else</Link>
    </Screen>
  );
}

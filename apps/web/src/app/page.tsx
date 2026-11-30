import { redirect } from "next/navigation";
import { LinkButton } from "@/components/ui";
import { getSession } from "@/lib/session";

export default async function Welcome() {
  if (await getSession()) redirect("/app");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="flex-1">
        <p className="text-lg font-extrabold tracking-tight">Musclit<span className="text-brand">.</span></p>
        <h1 className="mt-10 text-[2.4rem] leading-[1.05] font-extrabold">Film a set.<br />Get a Reel with the muscles lit up.</h1>
        <p className="mt-4 text-lg text-muted">Upload a gym clip and Musclit adds tracked muscle overlays, smart pauses and clean labels. Ready to post in about two minutes.</p>
        <img src="/guide/photo-do-front.jpg" alt="" className="mt-8 aspect-[4/5] w-full rounded-3xl object-cover" />
      </div>
      <div className="safe-bottom space-y-3 pt-6">
        <LinkButton href="/signup">Create account</LinkButton>
        <LinkButton href="/login" variant="secondary">Log in</LinkButton>
      </div>
    </main>
  );
}

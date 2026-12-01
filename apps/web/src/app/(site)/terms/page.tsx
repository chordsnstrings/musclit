import Link from "next/link";
import { Legal } from "@/components/site/legal";
import { pageMeta, SUPPORT_EMAIL } from "@/lib/site/seo";

export const metadata = pageMeta({ title: "Terms of use", description: "The terms for using Musclit: your account, your videos, Reels and payments.", path: "/terms" });

// Plain-English terms. The legal entity, address and governing law are added once the selling entity is confirmed
// (CLAUDE.md open questions); have them reviewed before the public launch.
export default function Terms() {
  return (
    <Legal title="Terms of use" updated="30 November 2026" lead="The short version: your videos stay yours, you pay only for Reels you choose to make, and Reels you buy never expire."
      sections={[
        ["Who we are", <p key="w">Musclit is operated by The Essential FZC LLC, a company registered in the United Arab Emirates (&ldquo;we&rdquo;, &ldquo;us&rdquo;). Payments are taken by The Essential FZC LLC through Stripe, so that name appears on your card statement, with MUSCLIT.</p>],
        ["Who can use Musclit", <p key="a">You need to be at least 18, or the age of majority where you live, and give a real email address. One account is for one person; keep your password to yourself.</p>],
        ["Your videos", <>
          <p>You keep all rights to the clips you upload and the Reels you make. You give us permission to store and process them only to provide the service: checking the clip, planning the Reel, making it and letting you download it.</p>
          <p>Only upload clips you have the right to use. If other people can be seen, you need their permission to film and post them.</p>
        </>],
        ["What you can make", <p key="c">Musclit adds layers on top of your footage: muscle overlays, pauses, cards, captions and your logo if you add one. It never changes your footage itself. The muscles and cues are coaching guidance based on the exercise, not medical advice; check that the plan fits the person in the clip before you post.</p>],
        ["Reels and payments", <>
          <p>One Reel is $2. You can also buy 90 Reels for $135, or 10 Reels a month for $19.99 on the monthly plan. Prices are in US dollars; tax may be added at checkout. Payments are handled by Stripe.</p>
          <p>The quality check is free. A Reel is used only when you choose to make one. If making it fails, the Reel goes back to your account automatically.</p>
          <p>Reels you buy never expire, including after you cancel the monthly plan. You can cancel the plan at any time in Settings; after that, no further monthly charges or Reels follow.</p>
          <p>Refunds are covered by our <Link href="/refunds" className="underline underline-offset-2">refund policy</Link>.</p>
        </>],
        ["Storage", <p key="e">Uploads and finished Reels are deleted after 7 days, so download your Reel when it&apos;s ready. Your logo is kept until you remove it or delete your account.</p>],
        ["Fair use", <p key="f">Don&apos;t upload anything illegal, hateful, sexual, or that you don&apos;t have rights to, and don&apos;t try to break, overload or copy the service. We may suspend accounts that do.</p>],
        ["Changes and availability", <p key="g">We keep improving Musclit, so features may change. We aim to keep it available but can&apos;t promise it will never be down. If we change these terms in a way that matters, we&apos;ll tell you by email first.</p>],
        ["Liability", <p key="h">We provide Musclit as it is. To the extent the law allows, we aren&apos;t responsible for indirect losses, and our total liability is limited to what you paid us in the 12 months before the claim. Nothing here limits rights you have by law.</p>],
        ["Credits and contact", <p key="i">The photos, video and fonts we use are listed on the <Link href="/credits" className="underline underline-offset-2">credits page</Link>. Questions: <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-2">{SUPPORT_EMAIL}</a>.</p>],
      ]} />
  );
}

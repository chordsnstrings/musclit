import Link from "next/link";
import { Legal } from "@/components/site/legal";
import { pageMeta, SUPPORT_EMAIL } from "@/lib/site/seo";

// Rendered per request so the refund contact (REFUND_EMAIL, set in App Platform) can change without a rebuild.
export const dynamic = "force-dynamic";

export const metadata = pageMeta({ title: "Refund policy", description: "When you can get your money or a Reel back from Musclit, and how to ask.", path: "/refunds" });

// Mirrors what the product does (free check, automatic Reel back on a failed render, Reels never expire) plus the
// promises below. Changes here are business decisions: keep the Terms in step.
export default function Refunds() {
  const email = process.env.REFUND_EMAIL || SUPPORT_EMAIL;
  return (
    <Legal title="Refund policy" updated="1 December 2026" lead="You only pay for Reels that work. If something isn't right, tell us and we'll put it right."
      sections={[
        ["Before you pay", <p key="a">Every clip gets a free quality check, and you see the plan (muscles, pauses and style) before you pay. A clip that fails the check is never charged.</p>],
        ["If a Reel fails", <p key="b">If something goes wrong while your Reel is being made, the Reel goes back to your account automatically. You don&apos;t need to ask.</p>],
        ["If a Reel isn't right", <p key="c">If a finished Reel has a clear fault, such as the overlay on the wrong muscle or a broken video, email us within 7 days with the link. We&apos;ll make it again or refund that Reel.</p>],
        ["Unused Reels", <p key="d">Reels you haven&apos;t used yet, from a single purchase or the 90-Reel pack, can be refunded on request within 14 days of buying them. Reels you&apos;ve already used can&apos;t be refunded, except as described above.</p>],
        ["The monthly plan", <p key="e">You can cancel at any time in Settings; no further charges follow. We don&apos;t refund part of a month, but every unused Reel stays in your account and never expires.</p>],
        ["How refunds are paid", <p key="f">Refunds go back to the card or wallet you paid with, usually within 5 to 10 business days, and the refunded Reels are removed from your account.</p>],
        ["How to ask", <p key="g">Email <a href={`mailto:${email}?subject=Musclit%20refund`} className="underline underline-offset-2">{email}</a> from the address on your account. This policy doesn&apos;t affect your rights under the law where you live. See also our <Link href="/terms" className="underline underline-offset-2">terms</Link>.</p>],
      ]} />
  );
}

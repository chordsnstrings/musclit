import { Legal } from "@/components/site/legal";
import { pageMeta, SUPPORT_EMAIL } from "@/lib/site/seo";

export const metadata = pageMeta({ title: "Privacy", description: "What Musclit collects, why, who processes it, how long it's kept and how to delete it.", path: "/privacy" });

// Mirrors what the code actually does (D61 storage lifecycle, D62 first-party attribution). Keep in step with it.
export default function Privacy() {
  return (
    <Legal title="Privacy" updated="30 November 2026" lead="We collect what we need to make your Reels and run your account, nothing more. No ad trackers, and we never sell your data."
      sections={[
        ["What we collect", <ul key="a" className="list-disc space-y-1.5 pl-5">
          <li>Your email address and a securely hashed password.</li>
          <li>The clips you upload, the Reels we make and your logo, if you add one.</li>
          <li>What you choose for each Reel (exercise, muscles, pauses, style) and its status.</li>
          <li>Your purchases and remaining Reels. Card details go to Stripe; we never see or store them.</li>
          <li>How you first found us (the page, the referring website and any campaign tags in the link), saved when you sign up.</li>
        </ul>],
        ["Why", <p key="b">To check your clips, make and deliver your Reels, take payments, keep your account secure, answer support emails and understand which pages help people decide to sign up. We email you about your account and your Reels; we don&apos;t send marketing without asking.</p>],
        ["Who helps us", <>
          <p>We use a few trusted providers, only for the jobs below:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><strong>DigitalOcean</strong>: hosting, database and file storage (data centres in India and Singapore).</li>
            <li><strong>Anthropic</strong>: a grid of still frames from your clip and its movement data are sent to Claude to name the exercise, muscles and pause points. Anthropic doesn&apos;t use this data to train its models.</li>
            <li><strong>Stripe</strong>: payments, invoices and tax.</li>
            <li><strong>Resend</strong>: account and Reel emails.</li>
          </ul>
        </>],
        ["Cookies", <p key="d">A sign-in cookie keeps you logged in. A first-party cookie remembers how you first arrived (for up to 90 days) so we can tell which pages work. We count page views per page per day without any identifier. No advertising or cross-site tracking cookies.</p>],
        ["How long we keep it", <ul key="e" className="list-disc space-y-1.5 pl-5">
          <li>Uploads and finished Reels: deleted automatically after 7 days.</li>
          <li>Your logo: until you remove it or delete your account.</li>
          <li>Account, Reel history and purchases: while your account is open; purchase records as long as tax law requires.</li>
        </ul>],
        ["Your choices", <p key="f">You can ask for a copy of your data, a correction or deletion of your account at any time by emailing <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-2">{SUPPORT_EMAIL}</a>. We reply within 30 days.</p>],
        ["Security", <p key="g">Connections are encrypted, files are private and shared only through short-lived signed links, databases accept connections from our app only, and admin access needs two-factor sign-in.</p>],
      ]} />
  );
}

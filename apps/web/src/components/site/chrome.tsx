import Link from "next/link";
import { Label, Wordmark } from "@/components/ui";
import { SUPPORT_EMAIL } from "@/lib/site/seo";
import { MobileMenu, StickyCta } from "./chrome-client";
import { Wrap } from "./parts";

export const NAV: [string, string][] = [["/how-it-works", "How it works"], ["/styles", "Styles"], ["/exercises", "Exercises"], ["/pricing", "Pricing"]];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <Wrap className="flex h-14 items-center justify-between gap-6">
        <Link href="/" aria-label="Musclit home" className="press"><Wordmark /></Link>
        <nav aria-label="Main" className="hidden items-center gap-7 text-sm md:flex">
          {NAV.map(([href, label]) => <Link key={href} href={href} className="text-ink-2 transition-colors hover:text-ink">{label}</Link>)}
        </nav>
        <div className="flex items-center gap-4">
          <Link href="/login" className="press hidden text-sm font-medium text-muted hover:text-ink sm:inline">Log in</Link>
          <Link href="/signup?from=header" data-cta="header" className="press rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper transition-transform hover:-translate-y-px">Start</Link>
          <MobileMenu nav={NAV} />
        </div>
      </Wrap>
    </header>
  );
}

const FOOT: [string, [string, string][]][] = [
  ["Product", [["/how-it-works", "How it works"], ["/styles", "Styles"], ["/pricing", "Pricing"], ["/faq", "Questions"], ["/tools/body-map", "Free body-map maker"]]],
  ["For", [["/for/personal-trainers", "Personal trainers"], ["/for/gym-owners", "Gym owners"], ["/for/fitness-creators", "Fitness creators"]]],
  ["Learn", [["/exercises", "Exercises"], ["/muscles", "Muscles"], ["/guides", "Guides"], ["/compare", "Compare"]]],
  ["Company", [["/terms", "Terms"], ["/privacy", "Privacy"], ["/refunds", "Refunds"], ["/credits", "Credits"], [`mailto:${SUPPORT_EMAIL}`, "Contact"]]],
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line pt-14 pb-28 md:pb-14">
      <Wrap>
        <div className="grid grid-cols-2 gap-8 md:grid-cols-12">
          <div className="col-span-2 md:col-span-4">
            <Wordmark />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">Muscle-map Reels for personal trainers. Film a set, get a Reel with the working muscles lit up.</p>
          </div>
          {FOOT.map(([title, links]) => (
            <div key={title} className="md:col-span-2">
              <Label>{title}</Label>
              <ul className="mt-3 space-y-2 text-sm">
                {links.map(([href, label]) => <li key={href}><Link href={href} className="text-ink-2 hover:text-ink">{label}</Link></li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-12 font-mono text-[0.7rem] tracking-wide text-muted uppercase">© 2026 Musclit · Never a watermark · Your footage, untouched</p>
      </Wrap>
    </footer>
  );
}

export { StickyCta };

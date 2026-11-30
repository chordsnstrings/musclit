import { SiteFooter, SiteHeader, StickyCta } from "@/components/site/chrome";
import { Track } from "@/components/site/chrome-client";

// Public marketing pages (D62): static, same origin as the app so "Start" flows straight into sign-up.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <StickyCta />
      <Track />
    </>
  );
}

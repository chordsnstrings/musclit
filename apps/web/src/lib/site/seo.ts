import type { Metadata } from "next";
import { PLANS } from "@/lib/billing/plans";

/** Public address. Set at build time too (static pages bake canonical URLs): NEXT_PUBLIC_APP_URL. */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const SITE_NAME = "Musclit";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "hello@musclit.com";
export const abs = (p: string) => `${SITE_URL}${p.startsWith("/") ? p : `/${p}`}`;

export function pageMeta({ title, description, path, image, type = "website" }: {
  title: string; description: string; path: string; image?: string; type?: "website" | "article";
}): Metadata {
  return {
    title, description,
    alternates: { canonical: abs(path) },
    openGraph: { title, description, url: abs(path), siteName: SITE_NAME, type, ...(image ? { images: [{ url: abs(image) }] } : {}) },
    twitter: { card: "summary_large_image", title, description },
  };
}

const dollars = (c: number) => (c / 100).toFixed(2);

// JSON-LD builders (schema.org). Kept small and factual: no ratings or reviews until real ones exist.
export const ld = {
  org: () => ({ "@context": "https://schema.org", "@type": "Organization", name: SITE_NAME, url: SITE_URL, logo: abs("/icons/icon-512.png"), email: SUPPORT_EMAIL }),
  site: () => ({ "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: SITE_URL }),
  app: () => ({
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: SITE_NAME, url: SITE_URL,
    applicationCategory: "MultimediaApplication", operatingSystem: "iOS, Android, web browser",
    description: "Turns a phone gym clip into a 1080×1920 Instagram Reel with the working muscles lit up in red, pauses at the key point of each rep and a caption.",
    offers: Object.values(PLANS).map((p) => ({ "@type": "Offer", name: p.name, price: dollars(p.priceCents), priceCurrency: "USD", url: abs("/pricing") })),
  }),
  faq: (items: { q: string; a: string }[]) => ({
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  }),
  crumbs: (items: [string, string][]) => ({
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: items.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(p) })),
  }),
  article: ({ title, description, path, updated }: { title: string; description: string; path: string; updated: string }) => ({
    "@context": "https://schema.org", "@type": "Article", headline: title, description, url: abs(path), dateModified: updated,
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL }, publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  }),
};

/** Content date shown on articles and in JSON-LD; bump when the researched copy is refreshed. */
export const CONTENT_UPDATED = "2026-11-30";

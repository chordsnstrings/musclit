import Link from "next/link";
import type { ReactNode } from "react";
import { Label, LinkButton } from "@/components/ui";
import type { QA, Source } from "@/lib/site/content";

/** Embed JSON-LD. Content is ours (YAML/TS), and "<" is escaped so it can't close the script tag. */
export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Sign-up link that remembers which page and spot it came from (shown in /admin/funnel). */
export function Cta({ from, children = "Make your first Reel", variant = "primary", className = "" }: {
  from: string; children?: ReactNode; variant?: "primary" | "secondary"; className?: string;
}) {
  return <LinkButton href={`/signup?from=${encodeURIComponent(from)}`} variant={variant} arrow={variant === "primary"} className={className} data-cta={from}>{children}</LinkButton>;
}

export function Trust({ className = "" }: { className?: string }) {
  return (
    <p className={`flex flex-wrap gap-x-3 gap-y-1 font-mono text-[0.7rem] tracking-wide text-muted uppercase ${className}`}>
      <span>Free check first</span><span aria-hidden>·</span><span>$2 a Reel</span><span aria-hidden>·</span><span>No watermark</span>
    </p>
  );
}

/** Page-width wrapper with the site's 4-col (phone) / 12-col (desktop) grid rhythm. */
export function Wrap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 md:px-8 ${className}`}>{children}</div>;
}

export function Block({ id, label, title, intro, children, className = "" }: {
  id?: string; label?: string; title: ReactNode; intro?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <section id={id} className={`scroll-mt-20 border-t border-line py-14 md:py-20 ${className}`}>
      <Wrap>
        <div className="grid gap-4 grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4">
            {label && <Label>{label}</Label>}
            <h2 className="mt-3 text-[1.9rem] leading-[1.05] font-semibold tracking-[-0.035em] text-balance md:text-[2.4rem]">{title}</h2>
            {intro && <p className="mt-4 max-w-md leading-relaxed text-muted">{intro}</p>}
          </div>
          <div className="md:col-span-8">{children}</div>
        </div>
      </Wrap>
    </section>
  );
}

export function PageHead({ crumbs, label, title, lead, children }: {
  crumbs?: [string, string][]; label?: string; title: ReactNode; lead?: ReactNode; children?: ReactNode;
}) {
  return (
    <header className="pt-8 pb-10 md:pt-14 md:pb-14">
      <Wrap>
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 font-mono text-[0.7rem] tracking-wide text-muted uppercase animate-fade">
            {crumbs.map(([name, href], i) => (
              <span key={href} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden>/</span>}
                {i < crumbs.length - 1 ? <Link href={href} className="hover:text-ink">{name}</Link> : <span className="text-ink-2">{name}</span>}
              </span>
            ))}
          </nav>
        )}
        <div className="max-w-3xl animate-rise">
          {label && <Label>{label}</Label>}
          <h1 className="mt-3 text-[2.35rem] leading-[1.02] font-semibold tracking-[-0.045em] text-balance md:text-[3.4rem]">{title}</h1>
          {lead && <p className="mt-5 text-lg leading-relaxed text-ink-2 text-pretty">{lead}</p>}
          {children}
        </div>
      </Wrap>
    </header>
  );
}

/** Short direct answer box at the top of SEO pages (what search and AI answers quote). */
export function Answer({ children }: { children: ReactNode }) {
  return <div className="mt-6 border-l-2 border-brand bg-card py-4 pr-4 pl-5 leading-relaxed text-ink-2 shadow-[0_1px_0_var(--color-line)]">{children}</div>;
}

export function Faq({ items, className = "" }: { items: QA[]; className?: string }) {
  return (
    <div className={`divide-y divide-line border-y border-line ${className}`}>
      {items.map((f) => (
        <details key={f.q} className="group py-1">
          <summary className="press flex cursor-pointer list-none items-start justify-between gap-4 py-4 font-medium tracking-[-0.01em] [&::-webkit-details-marker]:hidden">
            {f.q}
            <span aria-hidden className="mt-1 grid size-5 flex-none place-items-center rounded-full border border-line-2 text-xs transition-transform duration-300 group-open:rotate-45">+</span>
          </summary>
          <p className="pb-5 leading-relaxed text-muted animate-fade">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function Sources({ items, checked }: { items?: Source[]; checked?: string }) {
  if (!items?.length) return null;
  return (
    <aside className="mt-12 border-t border-line pt-6">
      <Label>Sources{checked ? ` · checked ${checked}` : ""}</Label>
      <ol className="mt-3 space-y-2 text-sm text-muted">
        {items.map((s, i) => (
          <li key={s.url} className="flex gap-3">
            <span className="font-mono text-xs tabular">{String(i + 1).padStart(2, "0")}</span>
            <a href={s.url} rel="nofollow noopener" target="_blank" className="underline decoration-line-2 underline-offset-2 hover:text-ink">{s.title}{s.publisher ? `, ${s.publisher}` : ""}</a>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Tiny Markdown subset for our researched copy: paragraphs, "-" and "1." lists, **bold**. No HTML passes through. */
export function Prose({ md, className = "" }: { md: string; className?: string }) {
  const inline = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") ? <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong> : part));
  const blocks = md.trim().split(/\n\s*\n/);
  return (
    <div className={`space-y-4 leading-relaxed text-ink-2 ${className}`}>
      {blocks.map((b, i) => {
        const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.every((l) => /^[-*] /.test(l))) return <ul key={i} className="space-y-2">{lines.map((l, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-2.5 h-px w-3 flex-none bg-ink" />{inline(l.slice(2))}</li>)}</ul>;
        if (lines.every((l) => /^\d+[.)] /.test(l))) return <ol key={i} className="space-y-2">{lines.map((l, k) => <li key={k} className="flex gap-3"><span className="font-mono text-xs text-muted tabular mt-1">{String(k + 1).padStart(2, "0")}</span><span>{inline(l.replace(/^\d+[.)] /, ""))}</span></li>)}</ol>;
        return <p key={i}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}

export function CtaBand({ from, title = "Your next set could be your next Reel.", text = "Film it, upload it, check it for free. Pay $2 only when you like what you see." }: { from: string; title?: string; text?: string }) {
  return (
    <section className="border-t border-line bg-ink py-16 text-paper md:py-24">
      <Wrap className="grid gap-8 grid-cols-1 md:grid-cols-12 md:items-end">
        <div className="md:col-span-8">
          <h2 className="text-[2rem] leading-[1.04] font-semibold tracking-[-0.04em] text-balance md:text-[3rem]">{title}</h2>
          <p className="mt-4 max-w-xl leading-relaxed text-paper/70">{text}</p>
        </div>
        <div className="md:col-span-4">
          <LinkButton href={`/signup?from=${encodeURIComponent(from)}`} arrow className="!bg-paper !text-ink" data-cta={from}>Make your first Reel</LinkButton>
          <p className="mt-3 text-center font-mono text-[0.7rem] tracking-wide text-paper/50 uppercase">Free check · No watermark · Reels never expire</p>
        </div>
      </Wrap>
    </section>
  );
}

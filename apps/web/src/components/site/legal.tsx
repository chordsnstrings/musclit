import type { ReactNode } from "react";
import { PageHead } from "./parts";

/** Layout for Terms and Privacy: numbered plain-English sections. */
export function Legal({ title, lead, updated, sections }: { title: string; lead: string; updated: string; sections: [string, ReactNode][] }) {
  return (
    <>
      <PageHead label={`Updated ${updated}`} title={title} lead={lead} />
      <section className="pb-20">
        <ol className="mx-auto w-full max-w-3xl divide-y divide-line border-y border-line px-5 md:px-8">
          {sections.map(([h, body], i) => (
            <li key={h} className="grid gap-2 py-6 grid-cols-1 md:grid-cols-12 md:gap-6">
              <h2 className="font-semibold tracking-[-0.01em] md:col-span-4"><span className="mr-2 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>{h}</h2>
              <div className="space-y-3 leading-relaxed text-ink-2 md:col-span-8">{body}</div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

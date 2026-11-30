"use client";
import Link from "next/link";
import { useState } from "react";

/** Exercise tiles on the grid, filtered as you type. */
export function ExerciseSearch({ list }: { list: { id: string; name: string; group: string }[] }) {
  const [q, setQ] = useState("");
  const shown = list.filter((e) => (e.name + " " + e.group).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className="relative">
        <svg viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3 3" strokeLinecap="round" />
        </svg>
        <input type="search" placeholder="Search exercises" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)}
          className="h-12 w-full rounded-[12px] border border-line bg-card pr-4 pl-11 outline-none transition-[border-color,box-shadow] duration-200 hover:border-line-2 focus:border-ink focus:shadow-[0_0_0_4px_rgba(20,20,20,0.06)]" />
      </div>
      <ul key={q === "" ? "all" : "filtered"} className="stagger mt-4 grid grid-cols-2 gap-3">
        {shown.map((e) => (
          <li key={e.id}>
            <Link href={`/app/new/${e.id}`} className="press group flex h-[5.5rem] flex-col justify-between rounded-[14px] border border-line bg-card p-3.5 hover:border-ink">
              <span className="font-mono text-[0.65rem] tracking-[0.14em] text-muted uppercase">{e.group}</span>
              <span className="flex items-end justify-between gap-2 font-medium leading-tight tracking-[-0.01em]">
                {e.name}
                <svg viewBox="0 0 20 20" className="h-4 w-4 flex-none text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M4 10h11M11 5.5 15.5 10 11 14.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </Link>
          </li>
        ))}
        <li className="col-span-2">
          <Link href="/app/new/other" className="press flex h-14 items-center justify-center rounded-[14px] border border-dashed border-line-2 text-muted hover:border-ink hover:text-ink">
            {shown.length === 0 ? "No match. Choose “Something else”" : "Something else"}
          </Link>
        </li>
      </ul>
    </>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";

export function ExerciseSearch({ list }: { list: { id: string; name: string; group: string }[] }) {
  const [q, setQ] = useState("");
  const shown = list.filter((e) => (e.name + " " + e.group).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <input type="search" placeholder="Search exercises" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)}
        className="mb-2 h-12 w-full rounded-2xl bg-surface px-4 outline-none focus:ring-2 focus:ring-ink" />
      <ul className="divide-y divide-line">
        {shown.map((e) => (
          <li key={e.id}>
            <Link href={`/app/new/${e.id}`} className="flex items-center justify-between px-2 py-4 text-[1.05rem]">
              <span>{e.name}<span className="ml-2 text-sm text-muted">{e.group}</span></span>
              <span aria-hidden className="text-xl text-muted">›</span>
            </Link>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-4 text-muted">No match. Try another word, or choose “Something else”.</li>}
      </ul>
    </>
  );
}

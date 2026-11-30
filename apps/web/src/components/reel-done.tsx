"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Button, Notice } from "./ui";

/** Done: watch it, save or share it (share sheet: Save Video / Instagram), copy the caption, download. */
export function ReelDone({ id, name, video, poster, caption, hashtags, expiresAt }: {
  id: string; name: string; video: string; poster: string; caption: string; hashtags: string[]; expiresAt: string;
}) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = `${caption}\n\n${hashtags.join(" ")}`.trim();
  const until = new Date(expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  // Known only in the browser (the server can't tell), so read it after hydration without a mismatch.
  const canShareFiles = useSyncExternalStore(() => () => {}, () => "canShare" in navigator, () => false);

  async function share() {
    setError(null);
    setSharing(true);
    try {
      const blob = await (await fetch(video)).blob();
      const file = new File([blob], `musclit-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp4`, { type: "video/mp4" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
      else window.location.assign(new URL(`/api/reels/${id}/download`, window.location.href)); // a file, not a page
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Couldn't open sharing. Use Download instead.");
    } finally {
      setSharing(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Couldn't copy. Press and hold the caption to copy it.");
    }
  }

  return (
    <div className="space-y-5">
      <video src={video} poster={poster} controls playsInline className="mx-auto aspect-[9/16] w-full max-w-[20rem] rounded-3xl bg-black" data-testid="reel-video" />
      <div className="space-y-3">
        <Button onClick={share} disabled={sharing}>{sharing ? "Getting it ready…" : canShareFiles ? "Save to Photos / Share" : "Download"}</Button>
        <Button variant="secondary" onClick={copy}>{copied ? "Caption copied ✓" : "Copy caption"}</Button>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="rounded-3xl bg-surface p-4">
        <p className="text-sm font-semibold text-muted">Caption</p>
        <p className="mt-1 whitespace-pre-line select-all" data-testid="caption">{text}</p>
      </div>
      <p className="text-center text-sm text-muted">
        Available until {until}. <a href={`/api/reels/${id}/download`} className="font-semibold underline">Download</a>
      </p>
      <Link href="/app/new" className="block py-2 text-center font-semibold underline">Make another Reel</Link>
    </div>
  );
}

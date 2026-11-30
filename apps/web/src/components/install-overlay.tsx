"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

// Install overlay (docs/PLAN.md §7.2). Android/desktop Chromium: native prompt. iPhone/iPad: Share -> Add to Home Screen.
// In-app browsers (Instagram, Facebook, TikTok…): can't install and logins don't carry over -> open in Safari/Chrome first.
type Kind = "android" | "ios" | "inapp" | "desktop" | null;
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const KEY = "musclit:install-dismissed";
const SHOW_ON = ["/", "/app"];

type Env = { kind: Kind; ios: boolean; android: boolean; recentlyDismissed: boolean };
let cached: Env | null = null;
function detect(): Env {
  if (cached) return cached;
  const ua = navigator.userAgent;
  const standalone = matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const inapp = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Bytedance|LinkedInApp|Snapchat|Line\//.test(ua);
  let dismissed = 0;
  try { dismissed = Number(localStorage.getItem(KEY) ?? 0); } catch { /* private mode */ }
  const kind: Kind = standalone ? null : inapp ? "inapp" : ios ? "ios" : android ? "android" : "desktop";
  cached = { kind, ios, android, recentlyDismissed: Date.now() - dismissed < 7 * 24 * 3600 * 1000 };
  return cached;
}
const noSubscribe = () => () => {};

export function InstallOverlay() {
  const path = usePathname();
  const env = useSyncExternalStore(noSubscribe, detect, () => null); // null on the server, so hydration matches
  const kind = env?.kind ?? null;
  const [prompt, setPrompt] = useState<BIP | null>(null);
  const [closed, setClosed] = useState(false);
  const [copied, setCopied] = useState(false);
  const open = !!env && !closed && (kind === "inapp" || (!env.recentlyDismissed && kind !== "desktop"));

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BIP); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!kind || !SHOW_ON.includes(path)) return null;
  const dismiss = () => { setClosed(true); try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } };

  if (kind === "desktop") {
    return prompt ? (
      <button onClick={() => prompt.prompt()} className="fixed top-4 right-4 z-40 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">Install app</button>
    ) : null;
  }
  if (!open) return null;

  const sheet = (body: React.ReactNode) => (
    <div className="fixed inset-0 z-50 flex items-end bg-black/30" role="dialog" aria-modal="true" aria-label="Get the Musclit app">
      <div className="safe-bottom mx-auto w-full max-w-md rounded-t-3xl bg-white px-6 pt-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-xl" />
          <div><p className="font-bold">Get the Musclit app</p><p className="text-sm text-muted">Opens from your home screen. No app store needed.</p></div>
        </div>
        <div className="mt-5">{body}</div>
        {kind !== "inapp" && <button onClick={dismiss} className="mt-2 h-12 w-full font-semibold text-muted">Not now</button>}
      </div>
    </div>
  );

  if (kind === "inapp") {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const intent = `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`;
    return sheet(<>
      <p className="text-[1.02rem]">You're inside another app's browser, where Musclit can't be installed and your login won't be saved.
        Open it in {env?.ios ? "Safari" : "Chrome"} first.</p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-[0.95rem]"><li>Tap <b>•••</b> (top or bottom corner)</li><li>Choose <b>Open in {env?.ios ? "browser" : "Chrome"}</b></li></ol>
      <div className="mt-4 space-y-3 pb-2">
        {env?.android && <a href={intent} className="flex h-14 items-center justify-center rounded-full bg-ink font-semibold text-white">Open in Chrome</a>}
        <button onClick={async () => { await navigator.clipboard?.writeText(url); setCopied(true); }}
          className="h-14 w-full rounded-full border-2 border-ink font-semibold">{copied ? "Link copied" : "Copy link"}</button>
        <button onClick={() => setClosed(true)} className="h-12 w-full font-semibold text-muted">Continue here anyway</button>
      </div>
    </>);
  }
  if (kind === "android" && prompt) {
    return sheet(
      <button onClick={async () => { await prompt.prompt(); const c = await prompt.userChoice; if (c.outcome === "accepted") setClosed(true); }}
        className="h-14 w-full rounded-full bg-ink font-semibold text-white">Install</button>,
    );
  }
  if (kind === "android") {
    return sheet(<ol className="list-decimal space-y-1 pl-5 text-[1rem]"><li>Tap the <b>⋮</b> menu</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b></li></ol>);
  }
  return sheet(
    <ol className="space-y-3 text-[1rem]">
      <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand font-bold text-white">1</span>
        <span>Tap <b>Share</b> <svg aria-label="Share icon" viewBox="0 0 24 24" className="inline h-5 w-5 align-[-3px]" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8" /></svg> {"in the browser bar"}</span></li>
      <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand font-bold text-white">2</span>
        <span>Choose <b>Add to Home Screen</b></span></li>
    </ol>,
  );
}

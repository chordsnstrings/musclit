"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

// Install overlay (docs/PLAN.md §7.2). Android/desktop Chromium: native prompt. iPhone/iPad: Share -> Add to Home Screen.
// In-app browsers (Instagram, Facebook, TikTok…): can't install and logins don't carry over -> open in Safari/Chrome first.
type Kind = "android" | "ios" | "inapp" | "desktop" | null;
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const KEY = "musclit:install-dismissed";
/** Fired by the Done screen: the moment to suggest installing is right after the first Reel (docs/ux-audit.md). */
export const INSTALL_MOMENT = "musclit:install-moment";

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
  const [moment, setMoment] = useState(false);
  // In-app browsers (Instagram/TikTok bio links): warn at once, anywhere. Installing: only after the first Reel.
  const open = !!env && !closed && (kind === "inapp" || (moment && !env.recentlyDismissed && kind !== "desktop"));

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BIP); };
    const onMoment = () => setMoment(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener(INSTALL_MOMENT, onMoment);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener(INSTALL_MOMENT, onMoment); };
  }, []);

  if (!kind) return null;
  const dismiss = () => { setClosed(true); try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } };

  if (kind === "desktop") {
    return prompt && path.startsWith("/app") ? (
      <button onClick={() => prompt.prompt()} className="press fixed top-[max(1rem,env(safe-area-inset-top))] right-16 z-40 h-10 rounded-full bg-ink px-4 text-sm font-medium text-paper animate-fade">Install app</button>
    ) : null;
  }
  if (!open) return null;

  const sheet = (body: React.ReactNode) => (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/25 backdrop-blur-[2px] animate-fade" role="dialog" aria-modal="true" aria-label="Get the Musclit app">
      <div className="safe-bottom mx-auto w-full max-w-md rounded-t-[24px] border-t border-line bg-paper px-5 pt-3 animate-sheet [animation-delay:80ms]">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-2" aria-hidden />
        <div className="flex items-center gap-3">
          <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-[12px]" />
          <div><p className="font-semibold tracking-[-0.01em]">{kind === "inapp" ? "Open Musclit in your browser" : "Keep Musclit one tap away"}</p>
            <p className="text-sm text-muted">{kind === "inapp" ? "Your login and uploads work best there." : "Add it to your home screen. No app store needed."}</p></div>
        </div>
        <div className="mt-5">{body}</div>
        {kind !== "inapp" && <button onClick={dismiss} className="press mt-1 h-12 w-full font-medium text-muted hover:text-ink">Not now</button>}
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
        {env?.android && <a href={intent} className="press flex h-14 items-center justify-center rounded-[14px] bg-ink font-medium text-paper">Open in Chrome</a>}
        <button onClick={async () => { await navigator.clipboard?.writeText(url); setCopied(true); }}
          className="press h-14 w-full rounded-[14px] border border-ink/80 font-medium">{copied ? "Link copied" : "Copy link"}</button>
        <button onClick={() => setClosed(true)} className="press h-12 w-full font-medium text-muted">Continue here anyway</button>
      </div>
    </>);
  }
  if (kind === "android" && prompt) {
    return sheet(
      <button onClick={async () => { await prompt.prompt(); const c = await prompt.userChoice; if (c.outcome === "accepted") setClosed(true); }}
        className="press h-14 w-full rounded-[14px] bg-ink font-medium text-paper">Install</button>,
    );
  }
  if (kind === "android") {
    return sheet(<ol className="list-decimal space-y-1 pl-5 text-[1rem]"><li>Tap the <b>⋮</b> menu</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b></li></ol>);
  }
  return sheet(
    <ol className="space-y-3 text-[1rem]">
      <li className="flex items-center gap-3"><span className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-ink font-mono text-sm">1</span>
        <span>Tap <b>Share</b> <svg aria-label="Share icon" viewBox="0 0 24 24" className="inline h-5 w-5 align-[-3px]" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8" /></svg> in the browser bar
          <span className="block text-sm text-muted">Don't see it? Tap <b>•••</b> first (newer iPhones).</span></span></li>
      <li className="flex items-center gap-3"><span className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-ink font-mono text-sm">2</span>
        <span>Choose <b>Add to Home Screen</b></span></li>
    </ol>,
  );
}

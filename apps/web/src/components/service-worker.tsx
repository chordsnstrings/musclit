"use client";
import { useEffect, useState } from "react";

/** Registers /sw.js in production and shows "New version ready, tap to refresh" when an update is waiting. */
export function ServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => w.state === "installed" && navigator.serviceWorker.controller && setWaiting(w));
      });
    });
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
  }, []);
  if (!waiting) return null;
  return (
    <button onClick={() => waiting.postMessage("SKIP_WAITING")}
      className="press fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-[14px] bg-ink px-5 py-4 text-left font-medium text-paper animate-sheet">
      New version ready. Tap to refresh.
    </button>
  );
}

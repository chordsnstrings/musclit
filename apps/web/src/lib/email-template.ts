import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

// Branded email layout (D72), shared with the worker (services/worker/.../email_template.py): the markup lives in
// packages/content/email/{layout,parts}.html. {{key}} is HTML-escaped; keys ending in _html are inserted as-is.
const DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "../../packages/content/email");
let cache: { layout: string; parts: Record<string, string> } | null = null;

function load() {
  if (!cache || process.env.NODE_ENV !== "production") {
    const layout = readFileSync(path.join(/* turbopackIgnore: true */ DIR, "layout.html"), "utf8");
    const raw = readFileSync(path.join(/* turbopackIgnore: true */ DIR, "parts.html"), "utf8");
    const parts: Record<string, string> = {};
    for (const m of raw.matchAll(/<!-- ([a-z_]+) -->\n([\s\S]*?)(?=\n<!-- [a-z_]+ -->|\s*$)/g)) parts[m[1]] = m[2];
    cache = { layout, parts };
  }
  return cache;
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function fill(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{\{([a-z_]+)\}\}/g, (_, k: string) => (k.endsWith("_html") ? (vars[k] ?? "") : esc(vars[k] ?? "")));
}

export const part = (name: string, vars: Record<string, string> = {}) => fill(load().parts[name] ?? "", vars);
export const appUrl = () => (process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "https://musclit.com").replace(/\/$/, "");

export type Email = { subject: string; preheader: string; eyebrow: string; title: string; content_html: string; note: string; text: string };

export function renderEmail(e: Omit<Email, "text">) {
  return fill(load().layout, { ...e, app_url: appUrl() });
}

// Render the app icons (our own mark: a white "M" with a red dot, dedicated CC0) with headless Chromium, in Inter (SIL OFL).
// Run: node apps/web/scripts/make-icons.mjs   (uses services/worker/cards/render.cjs)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "../public/icons");
// Inter (SIL OFL), the same font file the card renderer uses.
const inter = readFileSync(path.join(here, "../../../services/worker/cards/node_modules/@fontsource/inter/files/inter-latin-800-normal.woff2")).toString("base64");
const face = `@font-face{font-family:Inter;font-weight:800;src:url(data:font/woff2;base64,${inter}) format("woff2")}`;
const icon = (size, scale) => `<html><head><style>${face}html,body{margin:0}#card{width:${size}px;height:${size}px;background:#191919;display:flex;
  align-items:center;justify-content:center}.m{font:800 ${Math.round(size * 0.56 * scale)}px/1 Inter;color:#fff;
  letter-spacing:-0.04em;position:relative}.d{position:absolute;width:${Math.round(size * 0.13 * scale)}px;height:${Math.round(size * 0.13 * scale)}px;
  border-radius:50%;background:#ff2d2d;right:-${Math.round(size * 0.16 * scale)}px;bottom:${Math.round(size * 0.06 * scale)}px}</style></head>
  <body><div id="card"><div class="m">M<span class="d"></span></div></div></body></html>`;
const jobs = [
  { html: icon(192, 1), out: path.join(out, "icon-192.png") },
  { html: icon(512, 1), out: path.join(out, "icon-512.png") },
  { html: icon(512, 0.72), out: path.join(out, "maskable-512.png") }, // logo inside the maskable safe zone
  { html: icon(180, 1), out: path.join(out, "apple-touch-icon.png") },
];
const tmp = mkdtempSync(path.join(os.tmpdir(), "icons-"));
writeFileSync(path.join(tmp, "jobs.json"), JSON.stringify(jobs));
execFileSync("node", [path.join(here, "../../../services/worker/cards/render.cjs"), path.join(tmp, "jobs.json")], { stdio: "inherit" });
console.log("icons written");

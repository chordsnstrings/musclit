// Copy the filming-guide media (repo /media/guide) into public/guide so the app can serve it.
// In production the same files are served from the Spaces CDN (guide/), see docs/PLAN.md §10.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "../../../media/guide");
const dst = path.join(here, "../public/guide");
if (existsSync(dst)) rmSync(dst, { recursive: true });
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });
console.log("guide media synced");

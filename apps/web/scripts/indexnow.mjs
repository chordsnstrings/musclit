// Tell IndexNow search engines (Bing, Yandex, Seznam, Naver, ...) about every URL in the live sitemap.
//   node apps/web/scripts/indexnow.mjs https://musclit.com
// The key is public by design: it's the file apps/web/public/<key>.txt, which proves we own the site.
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const site = (process.argv[2] || "https://musclit.com").replace(/\/$/, "");
const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public");
const key = readdirSync(pub).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, -4);
if (!key) throw new Error("no IndexNow key file in apps/web/public");
const xml = await (await fetch(`${site}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(site).hostname, key, keyLocation: `${site}/${key}.txt`, urlList }),
});
console.log(`IndexNow: ${urlList.length} URLs -> HTTP ${res.status} ${res.statusText}`);

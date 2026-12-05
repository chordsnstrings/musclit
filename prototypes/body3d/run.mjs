// Drives render.html in headless Chromium.
//   node run.mjs rest body_male out.png            -> four views of the rest body, all muscles (replay look)
//   node run.mjs anim body_male anim.json outdir   -> PNG frames for each job in anim.json (JOBS=a,b to pick)
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("/opt/node-tools/node_modules/playwright/index.js");

const here = path.dirname(new URL(import.meta.url).pathname);
const [mode, bodyName, a3, a4] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.error("page:", m.text().slice(0, 300)); });
page.on("pageerror", (e) => console.error("pageerror:", e.message));
const TYPES = { ".js": "text/javascript", ".json": "application/json", ".html": "text/html", ".woff2": "font/woff2", ".bin": "application/octet-stream" };
await page.route("http://b3d.local/**", (route) => {
  const p = path.join(here, decodeURIComponent(new URL(route.request().url()).pathname));
  route.fulfill({ body: fs.readFileSync(p), contentType: TYPES[path.extname(p)] || "application/octet-stream" });
});
await page.goto("http://b3d.local/render.html");
const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
const ALL = Object.fromEntries(["biceps", "triceps", "front_delts", "rear_delts", "forearms", "quads", "hamstrings", "calves", "pecs", "abs", "lats", "traps", "erectors", "glutes"].map((m) => [m, 0.9]));

if (mode === "rest") {
  await page.setViewportSize({ width: 720, height: 1100 });
  await page.evaluate(([b]) => window.setup(b, null, { width: 720, height: 1100 }), [bodyName]);
  for (const [i, yaw] of [0, Math.PI, Math.PI / 2, Math.PI * 0.78].entries()) {
    const url = await page.evaluate((v) => window.renderFrame(v), { mode: "replay", holo: 1, t: 0.9, levels: ALL,
      orbit: { yaw, pitch: 0.06, dist: 5.4, target: [0, 0.0, 0], front: [0, 0, 1], up: [0, 1, 0], fov: 22 } });
    save(url, a3.replace(".png", `_${i}.png`));
  }
} else {
  const anim = JSON.parse(fs.readFileSync(path.join(here, a3)));
  const { width, height } = anim;
  await page.setViewportSize({ width, height });
  await page.evaluate(([b, a, w, h]) => window.setup(b, a, { width: w, height: h }), [bodyName, "/" + a3, width, height]);
  fs.mkdirSync(a4, { recursive: true });
  for (const job of anim.jobs) {
    if (process.env.JOBS && !process.env.JOBS.split(",").includes(job.name)) continue;
    const jw = job.width || width, jh = job.height || height;
    await page.setViewportSize({ width: jw, height: jh });
    await page.evaluate(([w, h]) => window.resize(w, h), [jw, jh]);
    fs.mkdirSync(path.join(a4, job.name), { recursive: true });
    for (const [k, v] of job.views.entries()) {
      const url = await page.evaluate((v) => window.renderFrame(v), v);
      save(url, path.join(a4, job.name, `${String(k).padStart(5, "0")}.png`));
    }
    console.log(job.name, job.views.length);
  }
}
await browser.close();

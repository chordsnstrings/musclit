// Drives render.html in headless Chromium. Usage:
//   node run.mjs rest body.json out.png              -> 4 views of the rest body, all muscles
//   node run.mjs anim body.json anim.json outdir     -> overlay/ghost PNG frames per anim.json "jobs"
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("/opt/node-tools/node_modules/playwright/index.js");
import fs from "node:fs";
import path from "node:path";

const here = path.dirname(new URL(import.meta.url).pathname);
const [mode, bodyFile, a3, a4] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("console", (m) => { if (m.type() === "error") console.error("page:", m.text()); });
page.on("pageerror", (e) => console.error("pageerror:", e.message));
await page.route("http://b3d.local/**", (route) => {
  const p = path.join(here, decodeURIComponent(new URL(route.request().url()).pathname));
  const type = p.endsWith(".js") ? "text/javascript" : p.endsWith(".json") ? "application/json" : "text/html";
  route.fulfill({ body: fs.readFileSync(p), contentType: type });
});
await page.goto("http://b3d.local/render.html");
const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
const ALL = Object.fromEntries(["biceps", "triceps", "front_delts", "rear_delts", "forearms", "quads", "hamstrings", "calves", "pecs", "abs", "lats", "traps", "erectors", "glutes"].map((m) => [m, 1]));

if (mode === "rest") {
  await page.setViewportSize({ width: 700, height: 1000 });
  await page.evaluate(([b]) => window.setup(b, null, { width: 700, height: 1000 }), ["/" + bodyFile]);
  const c = await page.evaluate(() => window.centre());
  const views = [0, Math.PI, Math.PI / 2, Math.PI * 0.75];
  for (const [i, yaw] of views.entries()) {
    const url = await page.evaluate((v) => window.renderFrame(v), { mode: "clay", levels: ALL, bg: 0xf4f1ec, orbit: { yaw, pitch: 0.05, dist: 5.2, target: c, fov: 22 } });
    save(url, a3.replace(".png", `_${i}.png`));
  }
} else {
  const anim = JSON.parse(fs.readFileSync(path.join(here, a3)));
  const { width, height } = anim;
  await page.setViewportSize({ width, height });
  await page.evaluate(([b, a, w, h]) => window.setup(b, a, { width: w, height: h }), ["/" + bodyFile, "/" + a3, width, height]);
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

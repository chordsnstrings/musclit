// Renders the 3D turn-around (D79) with three.js in headless Chromium (software WebGL, no GPU needed).
// Usage: node spin.cjs job.json > frames.bin
//   job: {width, height, body: "/path/body_male" (no extension), base: "/path/base.png", colors, pose, views: [...]}
// Writes each frame to stdout as a 4-byte big-endian length followed by that many bytes of JPEG.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');

const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png' };

(async () => {
  const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const three = path.join(__dirname, 'node_modules', 'three');
  const files = { '/spin.html': path.join(__dirname, 'spin.html'), '/body.bin': `${job.body}.bin`,
    '/body.meta.json': `${job.body}.meta.json`, '/base.png': job.base };
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let failed = null;
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: job.width, height: job.height }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => { failed = e; });
    await page.route('http://spin.local/**', (route) => {
      const p = decodeURIComponent(new URL(route.request().url()).pathname);
      const f = p.startsWith('/three/') ? path.join(three, path.normalize(p.slice(7))) : files[p];
      if (!f || (p.startsWith('/three/') && !f.startsWith(three))) return route.fulfill({ status: 404 });
      return route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
    });
    await page.goto('http://spin.local/spin.html');
    await page.waitForFunction(() => typeof window.setup === 'function');
    await page.evaluate((j) => window.setup(j), { width: job.width, height: job.height, colors: job.colors, pose: job.pose });
    return page;
  };
  // Software WebGL keeps about one core busy per page, so frames are shared round-robin across one page per core
  // and written out in order.
  const views = job.views;
  const n = Math.max(1, Math.min(job.pages || os.cpus().length, 4, views.length));
  const pages = await Promise.all(Array.from({ length: n }, open));
  const done = new Array(views.length);
  let next = 0, chain = Promise.resolve();
  const flush = () => { chain = chain.then(async () => {
    while (next < views.length && done[next]) {
      const jpg = done[next]; done[next] = null; next += 1;
      const len = Buffer.alloc(4);
      len.writeUInt32BE(jpg.length);
      if (!process.stdout.write(Buffer.concat([len, jpg]))) await new Promise((r) => process.stdout.once('drain', r));
    }
  }); return chain; };
  await Promise.all(pages.map(async (page, w) => {
    for (let i = w; i < views.length; i += n) {
      if (failed) throw failed;
      const url = await page.evaluate((view) => { window.frame(view); return window.jpeg(); }, views[i]);
      done[i] = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
      await flush();
    }
  }));
  await flush();
  if (failed) throw failed;
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

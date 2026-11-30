// Renders card HTML snippets to transparent PNGs with headless Chromium.
// Usage: node render.cjs jobs.json   (jobs: [{ "html": "...", "out": "/path/card.png" }])
const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (const j of jobs) {
    await page.setContent(j.html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#card').screenshot({ path: j.out, omitBackground: true });
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

// Screens of Real Clutch: the start-screen card, countdown, raiders up, and the pro comparison.
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5173/', outDir = '/tmp/rc', skill = '160'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`${base}?test=1&mute=1`);
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?test=1&mute=1`);
await page.waitForTimeout(1200);
await page.screenshot({ path: `${outDir}/attract.png` });
await page.click('[data-testid=pro-play]');
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/countdown.png` });
const rcv = () => page.evaluate(() => window.__cc.realClutch());
let shotLive = false;
const shot = new Set();
for (let i = 0; i < 2000; i++) {
  const s = await rcv();
  if (!s || s.view.phase === 'done') break;
  if (s.view.phase === 'live') {
    for (const e of s.view.enemies) {
      if (e.state !== 'up') continue;
      if (e.ageMs >= Number(skill) && !shot.has(e.id)) {
        shot.add(e.id);
        const p = await page.evaluate((q) => window.__cc.toScreen(q), e.pos);
        await page.mouse.click(p.x, p.y);
        if (!shotLive) { shotLive = true; await page.screenshot({ path: `${outDir}/live.png` }); }
      }
    }
  }
  await page.waitForTimeout(20);
}
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/result.png` });
console.log(JSON.stringify({ errs, result: (await rcv())?.result?.outcome }));
await browser.close();

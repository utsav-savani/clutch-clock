// Screens of the sponsor slots (start screen, results, second screen) and the skins shop.
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5173/', outDir = '/tmp/mon'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto(`${base}?test=1&quick=1&mute=1`);
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?test=1&quick=1&mute=1`);
await page.waitForTimeout(1200);
await page.screenshot({ path: `${outDir}/attract.png` });
await page.click('[data-testid=shop-open]');
await page.waitForTimeout(500);
await page.click('[data-testid=buy-gold]');
await page.waitForTimeout(300);
await page.screenshot({ path: `${outDir}/shop.png` });
await page.click('[data-testid=shop-close]');
const board = await ctx.newPage();
await board.goto(`${base}board.html`);
await page.mouse.click(300, 300);
const v = () => page.evaluate(() => window.__cc.view());
const fired = new Set();
for (let i = 0; i < 3000; i++) {
  const s = await v();
  if (s.phase === 'results') break;
  if ((s.phase === 'intro' || s.phase === 'flick' || s.phase === 'hold') && s.targets.length) {
    for (const t of s.targets) {
      const k = s.phase + t.id;
      if (fired.has(k) || t.ageMs < 150) continue;
      fired.add(k);
      const p = await page.evaluate((q) => window.__cc.toScreen(q), t.pos);
      await page.mouse.click(p.x, p.y);
    }
  }
  await page.waitForTimeout(25);
}
// Headless Chrome pauses a tab that is behind another; a booth shows both windows at once.
await page.bringToFront();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${outDir}/results.png` });
await board.bringToFront();
await board.waitForTimeout(1500);
await board.screenshot({ path: `${outDir}/board.png` });
console.log(JSON.stringify({ errs }));
await browser.close();

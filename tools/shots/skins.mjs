// Screens of every skin: the start screen with the picker, then a moment of each drill.
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5173/', outDir = '/tmp/skins'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
const seed = async (best) => {
  await page.goto(`${base}?test=1&mute=1`);
  await page.evaluate((best) => {
    localStorage.clear();
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    localStorage.setItem(`cc:board:${d}`, JSON.stringify({ day: d, entries: [{ id: 'x1', initials: 'ACE', score: best, at: Date.now() }] }));
  }, best);
};
await seed(420);
await page.goto(`${base}?test=1&mute=1`);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${outDir}/attract-partly-locked.png` });
await seed(950);
const v = () => page.evaluate(() => window.__cc.view());
for (const id of ['sky', 'dusk', 'neon', 'ink', 'gold']) {
  await page.goto(`${base}?test=1&mute=1&quick=1&seed=7`);
  await page.click(`[data-testid=skin-${id}]`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${outDir}/${id}-attract.png` });
  await page.mouse.click(300, 300);
  const t0 = Date.now();
  const taken = new Set();
  while (Date.now() - t0 < 60000) {
    const s = await v();
    if (s.phase === 'results') break;
    if (s.phase === 'intro' && s.targets[0]) {
      if (!taken.has('intro')) { taken.add('intro'); await page.waitForTimeout(300); await page.screenshot({ path: `${outDir}/${id}-intro.png` }); }
      const p = await page.evaluate((q) => window.__cc.toScreen(q), s.targets[0].pos);
      await page.mouse.click(p.x, p.y);
    }
    if (['flick', 'track', 'hold'].includes(s.phase) && !taken.has(s.phase) && s.phaseElapsedMs > 1500 && (s.phase === 'track' || s.targets.some((t) => t.ageMs > 150))) {
      taken.add(s.phase);
      await page.screenshot({ path: `${outDir}/${id}-${s.phase}.png` });
    }
    if (taken.has('flick') && taken.has('track') && taken.has('hold')) break;
    await page.waitForTimeout(40);
  }
}
console.log(JSON.stringify({ errs }));
await browser.close();

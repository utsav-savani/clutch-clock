// Two quick runs: the first sets today's ghost, the second races it. Screens of every new feature.
import { chromium } from '@playwright/test';
const [base = 'http://localhost:5173/', outDir = '/tmp/tg'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto(`${base}?test=1&quick=1&mute=1`);
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?test=1&quick=1&mute=1`);
const board = await ctx.newPage();
await board.goto(`${base}board.html`);
const v = () => page.evaluate(() => window.__cc.view());
const ts = (p) => page.evaluate((q) => window.__cc.toScreen(q), p);
const snap = (n) => page.screenshot({ path: `${outDir}/${n}.png` });
async function run(tag, reaction, shots) {
  await page.mouse.click(300, 300);
  await page.mouse.move(800, 700);
  await page.waitForTimeout(900);
  await snap(`${tag}-intro`);
  const fired = new Set();
  let holding = false;
  const t0 = Date.now();
  const taken = new Set();
  while (Date.now() - t0 < 120000) {
    const s = await v();
    if (s.phase === 'results') break;
    if (s.phase === 'intro' && s.targets[0]) { const p = await ts(s.targets[0].pos); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); }
    if (s.phase === 'flick' || s.phase === 'hold') {
      for (const t of s.targets) { const k = s.phase + t.id; if (fired.has(k) || t.ageMs < reaction) continue; fired.add(k); const p = await ts(t.pos); await page.mouse.move(p.x + 6, p.y + 3, { steps: 3 }); await page.mouse.down(); await page.mouse.up(); }
    }
    if (s.phase === 'track' && s.targets[0]) { const p = await ts(s.targets[0].pos); await page.mouse.move(p.x + 14, p.y); if (!holding) { await page.mouse.down(); holding = true; } }
    if (s.phase !== 'track' && holding) { await page.mouse.up(); holding = false; }
    if (shots && ['flick', 'track', 'hold'].includes(s.phase) && s.phaseElapsedMs > 3000 && !taken.has(s.phase) && (s.phase === 'track' || s.targets.some((t) => t.ageMs > 110 && t.ageMs < reaction - 40))) { taken.add(s.phase); await snap(`${tag}-${s.phase}`); }
    await page.waitForTimeout(15);
  }
  await page.waitForTimeout(2200);
}
await run('r1', 120, false);
await page.click('[data-testid=dn-0]'); for (let i = 0; i < 14; i++) await page.click('[data-testid=up-1]');
await page.click('[data-testid=save]');
await page.waitForTimeout(500);
await page.click('[data-testid=next]');
await page.waitForTimeout(1500);
await snap('r2-attract');
await run('r2', 300, true);
await snap('r2-results');
await page.waitForTimeout(2500);
await snap('r2-results-later');
await board.waitForTimeout(500);
await board.screenshot({ path: `${outDir}/board.png` });
console.log(JSON.stringify({ errs, ghost: await page.evaluate(() => window.__cc.view().results?.summary.clutch) }));
await browser.close();

// Plays one quick run in headless Chromium and screenshots every screen.
import { chromium } from '@playwright/test';
const chr = await import('/root/chr/node_modules/@sparticuz/chromium/build/index.js');
const [base = 'http://localhost:5173/', outDir = '/tmp/tour', w = '1600', hgt = '900'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: chr.default.args.filter((a) => !a.startsWith('--headless')) });
const ctx = await browser.newContext({ viewport: { width: +w, height: +hgt } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto(`${base}?test=1&quick=1&seed=4`);
await page.waitForTimeout(1200);
const v = () => page.evaluate(() => window.__cc.view());
const ts = (p) => page.evaluate((q) => window.__cc.toScreen(q), p);
const snap = async (n) => page.screenshot({ path: `${outDir}/${n}.png` });
await page.mouse.click(400, 400);
await page.waitForTimeout(600);
await snap('1-intro');
let shots = { brief: 0, flick: 0, track: 0, hold: 0 };
const fired = new Set();
let holding = false;
const t0 = Date.now();
while (Date.now() - t0 < 90000) {
  const s = await v();
  if (s.phase === 'results') break;
  if (s.phase === 'intro' && s.targets[0]) { const p = await ts(s.targets[0].pos); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); }
  if (s.phase === 'brief' && s.phaseElapsedMs > 450 && shots.brief < 1) { shots.brief++; await snap(`2-brief-${s.drill}`); }
  if (s.phase === 'flick' || s.phase === 'hold') {
    for (const t of s.targets) { const k = s.phase + t.id; if (fired.has(k) || t.ageMs < 150) continue; fired.add(k); const p = await ts(t.pos); await page.mouse.move(p.x, p.y, { steps: 3 }); await page.mouse.down(); await page.mouse.up(); }
    if (s.phaseElapsedMs > 3000 && shots[s.phase] < 1 && s.targets.length) { shots[s.phase]++; await snap(`3-${s.phase}`); }
  }
  if (s.phase === 'track' && s.targets[0]) { const p = await ts(s.targets[0].pos); await page.mouse.move(p.x + 6, p.y); if (!holding) { await page.mouse.down(); holding = true; } if (s.phaseElapsedMs > 3000 && shots.track < 1) { shots.track++; await snap('3-track'); } }
  if (s.phase !== 'track' && holding) { await page.mouse.up(); holding = false; }
  if (s.phase === 'brief' && s.phaseElapsedMs < 300) shots.brief = 0;
  await page.waitForTimeout(20);
}
await page.waitForTimeout(1800);
await snap('4-results');
await page.click('[data-testid=up-0]'); await page.click('[data-testid=dn-1]'); await page.click('[data-testid=dn-1]');
await page.click('[data-testid=save]');
await page.waitForTimeout(800);
await snap('5-saved');
const card = await page.evaluate(() => window.__cc.cardLink());
const board = await ctx.newPage();
await board.setViewportSize({ width: +w, height: +hgt });
await board.goto(`${base}board.html`);
await board.waitForTimeout(2000);
await board.screenshot({ path: `${outDir}/6-board.png` });
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await phone.goto(card);
await phone.waitForTimeout(1500);
await phone.screenshot({ path: `${outDir}/7-card.png` });
console.log(JSON.stringify({ errs, card }));
await browser.close();

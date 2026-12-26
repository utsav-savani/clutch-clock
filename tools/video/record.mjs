// Records silent clips for the demo video from a production build (same as the judges' link).
// Usage: node tools/video/record.mjs http://localhost:4173/ /tmp/vid
// Needs ?test=1 only so the bot can read where targets are; nothing on screen changes.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const [base = 'http://localhost:4173/', out = '/tmp/vid'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const launch = { executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const browser = await chromium.launch(launch);
const SIZE = { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) };
const Q = process.env.QUICK ? '?test=1&mute=1&quick=1' : '?test=1&mute=1';

// Headless video has no mouse pointer, so draw the booth's crosshair where the mouse is.
const pointer = () => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:99999;' +
      "background:url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 34'><g fill='none' stroke='%23F4EFE6' stroke-width='2.5'><circle cx='17' cy='17' r='9'/><path d='M17 2v8M17 24v8M2 17h8M24 17h8'/></g><circle cx='17' cy='17' r='2' fill='%23FF5A1F'/></svg>\") center/contain no-repeat;filter:drop-shadow(0 0 2px #07142b);transition:none";
    document.body.appendChild(c);
    addEventListener('pointermove', (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true });
  });
};

async function bot(page, reaction, stop = 'results') {
  const v = () => page.evaluate(() => window.__cc.view());
  const ts = (p) => page.evaluate((q) => window.__cc.toScreen(q), p);
  const fired = new Set();
  let holding = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 200000) {
    const s = await v();
    if (s.phase === stop) break;
    if (s.phase === 'intro' && s.targets[0]) { const p = await ts(s.targets[0].pos); await page.mouse.move(p.x, p.y, { steps: 8 }); await page.mouse.down(); await page.mouse.up(); }
    if (s.phase === 'flick' || s.phase === 'hold') {
      for (const t of s.targets) {
        const k = s.phase + t.id;
        if (fired.has(k) || t.ageMs < reaction) continue;
        fired.add(k);
        const p = await ts(t.pos);
        await page.mouse.move(p.x + 5, p.y + 3, { steps: 4 });
        await page.mouse.down();
        await page.mouse.up();
      }
    }
    if (s.phase === 'track' && s.targets[0]) { const p = await ts(s.targets[0].pos); await page.mouse.move(p.x + 10, p.y, { steps: 2 }); if (!holding) { await page.mouse.down(); holding = true; } }
    if (s.phase !== 'track' && holding) { await page.mouse.up(); holding = false; }
    await page.waitForTimeout(12);
  }
}

async function pick(page, word) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let i = 0; i < 3; i++) {
    const from = A.indexOf((await page.getByTestId(`ch-${i}`).textContent()) ?? 'A');
    const d = (((A.indexOf(word[i]) - from) % A.length) + A.length) % A.length;
    const [b, n] = d <= A.length - d ? [`dn-${i}`, d] : [`up-${i}`, A.length - d];
    for (let k = 0; k < n; k++) { await page.getByTestId(b).click(); await page.waitForTimeout(70); }
  }
}

// 1) Unrecorded warm-up run so today's #1 exists and becomes the ghost to race.
{
  const ctx = await browser.newContext({ viewport: SIZE });
  const p = await ctx.newPage();
  await p.goto(`${base}${Q}`);
  await p.evaluate(() => localStorage.clear());
  await p.goto(`${base}${Q}`);
  await p.mouse.click(300, 300);
  await bot(p, 420);
  await pick(p, 'C9X');
  await p.getByTestId('save').click();
  await p.waitForTimeout(1500);
  await ctx.storageState({ path: `${out}/state.json` });
  await ctx.close();
}

// 2) Recorded: game window and second screen side by side in time.
const marks = {};
const ctx = await browser.newContext({ viewport: SIZE, storageState: `${out}/state.json`, recordVideo: { dir: `${out}/raw`, size: SIZE } });
await ctx.addInitScript(pointer);
const T0 = Date.now();
const mark = (k) => (marks[k] = (Date.now() - T0) / 1000);
const game = await ctx.newPage();
await game.goto(`${base}${Q}`);
const board = await ctx.newPage();
await board.goto(`${base}board.html`);
await game.bringToFront();
mark('attract');
await game.mouse.move(SIZE.width * 0.47, SIZE.height * 0.55, { steps: 20 });
await game.waitForTimeout(9000);
mark('offline');
await ctx.setOffline(true); // booth Wi-Fi off from here on
mark('start');
await game.mouse.click(SIZE.width * 0.36, SIZE.height * 0.48);
await bot(game, 300);
mark('results');
for (let i = 0; i < 7; i++) { await game.mouse.move(SIZE.width * 0.78 + (i % 2) * 30, SIZE.height * 0.4, { steps: 6 }); await game.waitForTimeout(1000); } // verdict, replay, tip
const st = await game.evaluate(() => { const v = window.__cc.view(); return { phase: v.phase, saved: v.results && v.results.saved }; });
console.error('before pick', JSON.stringify(st), 'frame ms p50', await game.evaluate(() => { const f = window.__cc.frameTimes().slice().sort((a, b) => a - b); return f[Math.floor(f.length / 2)]; }));
await game.screenshot({ path: `${out}/before-pick.png` });
mark('pick');
await pick(game, 'UTS');
await game.getByTestId('save').click();
mark('saved');
await game.waitForTimeout(5000); // rank + QR
const card = await game.evaluate(() => window.__cc.cardLink());
await game.getByTestId('next').click();
mark('attractAgain');
await game.waitForTimeout(4000);
// Booth proof: staff menu and frame-time overlay, then a walk-away reset
mark('staff');
await game.keyboard.press('Control+Shift+KeyS');
await game.waitForTimeout(2500);
await game.getByTestId('staff-perf').click();
await game.waitForTimeout(1200);
await game.keyboard.press('Control+Shift+KeyS');
mark('walkaway');
await game.mouse.click(SIZE.width * 0.36, SIZE.height * 0.48);
await game.waitForTimeout(17000); // nobody plays: the intro gives up and the booth resets
mark('end');
await board.bringToFront();
await board.waitForTimeout(3000);
mark('boardEnd');
const gameVideo = await game.video().path();
const boardVideo = await board.video().path();
await ctx.close();

// 3) The phone card, recorded at a phone size
const phone = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, recordVideo: { dir: `${out}/raw`, size: { width: 430, height: 932 } } });
const pp = await phone.newPage();
const local = card.replace(/^https:\/\/[^/]+\/clutch-clock\//, base);
await pp.goto(local);
await pp.waitForTimeout(6000);
const phoneVideo = await pp.video().path();
await phone.close();
await browser.close();
writeFileSync(`${out}/marks.json`, JSON.stringify({ marks, gameVideo, boardVideo, phoneVideo, card }, null, 2));
console.log(JSON.stringify({ marks, gameVideo, boardVideo, phoneVideo }));

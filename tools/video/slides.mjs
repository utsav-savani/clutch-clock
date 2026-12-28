// Captures the video's title cards and captions from plain HTML pages (served from `www`).
// Slides become 30 fps image sequences on a paused clock; captions become transparent PNGs.
// Usage: node tools/video/slides.mjs http://localhost:8765/ /tmp/frames
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [www = 'http://localhost:8765/', out = '/tmp/frames'] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url), 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/tmp/chromium', args: ['--no-sandbox'] });

// Slides: CSS animations pinned to a paused clock, one screenshot per 1/30 s.
for (const s of plan.slides) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.clock.install({ time: new Date('2027-01-01T10:00:00Z') });
  await ctx.addInitScript(() => {
    const born = new WeakMap();
    window.__pin = () => {
      const now = performance.now();
      for (const a of document.getAnimations()) {
        if (!born.has(a)) { born.set(a, now); a.pause(); }
        a.currentTime = now - born.get(a);
      }
    };
  });
  const page = await ctx.newPage();
  await page.goto(`${www}slide.html#${s.id}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  await ctx.clock.pauseAt((await page.evaluate(() => Date.now())) + 200);
  const dir = `${out}/slide-${s.id}`;
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < s.seconds * 30; i++) {
    await page.clock.runFor(i % 3 === 2 ? 34 : 33);
    await page.evaluate(() => window.__pin());
    writeFileSync(`${dir}/${String(i).padStart(6, '0')}.jpg`, await page.screenshot({ type: 'jpeg', quality: 92 }));
  }
  await ctx.close();
  console.error('slide', s.id, s.seconds * 30);
}

// Captions: transparent PNGs laid over the footage by the edit.
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
mkdirSync(`${out}/captions`, { recursive: true });
for (const [i, c] of plan.captions.entries()) {
  const q = new URLSearchParams({ kind: c.kind ?? 'cap', kick: c.kick ?? '', line: c.line, pos: c.pos ?? '' });
  await page.goto(`${www}cap.html?${q}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/captions/${String(i).padStart(2, '0')}.png`, omitBackground: true });
}
await browser.close();
console.error('captions', plan.captions.length);

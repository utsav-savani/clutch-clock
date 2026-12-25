import { chromium } from '@playwright/test';
const chr = await import('/root/chr/node_modules/@sparticuz/chromium/build/index.js');
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: chr.default.args.filter((a) => !a.startsWith('--headless')) });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://localhost:5173/?test=1');
await page.waitForTimeout(4000);
console.log(await page.evaluate(() => {
  const c = document.querySelector('.cta'); const cs = getComputedStyle(c);
  const d = window.__cc.demo();
  return { font: cs.fontFamily, w: cs.fontWeight, demo: d.phase, t: d.targets.length, ft: window.__cc.frameTimes().slice(0,10) };
}));
await browser.close();

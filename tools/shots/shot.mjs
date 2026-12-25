// Usage: node tools/shots/shot.mjs <url> <out.png> [waitMs] [w] [h] [script]
import { chromium } from '@playwright/test';
const [url, out, wait = '1500', w = '1600', hgt = '900', script = ''] = process.argv.slice(2);
const chr = await import('/root/chr/node_modules/@sparticuz/chromium/build/index.js');
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: chr.default.args.filter((a) => !a.startsWith('--headless')) , headless: true });
const page = await browser.newPage({ viewport: { width: +w, height: +hgt } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto(url);
if (script) await page.evaluate(script);
await page.waitForTimeout(+wait);
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, errs }));
await browser.close();

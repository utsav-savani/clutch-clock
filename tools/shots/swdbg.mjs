import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto('http://localhost:4173/');
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
console.log(await page.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); const m = await c.match('/board.html', { ignoreVary: true }); return { hit: !!m, redirected: m?.redirected, type: m?.type, keys: (await c.keys()).map((r) => r.url).filter((u) => u.endsWith('.html') || u.endsWith('/')) }; }));
await ctx.setOffline(true);
const p2 = await ctx.newPage();
try { await p2.goto('http://localhost:4173/board.html'); console.log('board ok', await p2.title()); } catch (e) { console.log('board ERR', String(e).split('\n')[0]); }
try { await page.goto('http://localhost:4173/board.html'); console.log('same-page board ok', await page.title()); } catch (e) { console.log('same ERR', String(e).split('\n')[0]); }
await browser.close();

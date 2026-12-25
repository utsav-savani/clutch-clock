import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [name, url] of [['5 octaves', 'http://localhost:4173/'], ['4 octaves', 'http://localhost:4174/']]) {
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(`${url}?test=1&mute=1`);
    await page.waitForTimeout(6000);
    const ft = await page.evaluate(() => window.__cc.frameTimes().filter((x) => x > 0).sort((a, b) => a - b));
    console.log(name, `${w}x${h}`, 'median', ft[Math.floor(ft.length / 2)]?.toFixed(1), 'p95', ft[Math.floor(ft.length * 0.95)]?.toFixed(1));
    await page.close();
  }
}
await browser.close();

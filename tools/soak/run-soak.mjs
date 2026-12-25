#!/usr/bin/env node
/**
 * Booth soak test: a bot plays Clutch Clock back-to-back for hours and we log
 * frame time, JS heap, DOM size and saved runs every 30 s.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node tools/soak/run-soak.mjs --minutes 480          # 8-hour booth day
 *   node tools/soak/run-soak.mjs --minutes 10 --quick   # smoke run
 *
 * Writes tools/soak/out/soak-<stamp>.csv, .json (summary) and .svg (chart).
 * Uses Playwright's Chromium, or CHROMIUM_PATH if set.
 */
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i < 0 ? d : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true;
};
const minutes = Number(arg('minutes', 480));
const quick = !!arg('quick', false);
const url = String(arg('url', 'http://localhost:4173/'));
const sampleMs = Number(arg('sample', 30)) * 1000;
const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${url}?test=1&mute=1&autoplay=1${quick ? '&quick=1' : ''}`);

const rows = [];
const t0 = Date.now();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
console.log(`soak: ${minutes} min, quick=${quick}`);
while (Date.now() - t0 < minutes * 60_000) {
  await page.waitForTimeout(sampleMs);
  const s = await page.evaluate(() => {
    const cc = window.__cc;
    const ft = cc.frameTimes().filter((x) => x > 0).sort((a, b) => a - b);
    const q = (p) => ft[Math.floor(p * (ft.length - 1))] ?? 0;
    const mem = performance.memory;
    return {
      runs: cc.soakRuns(),
      phase: cc.view().phase,
      p50: q(0.5),
      p95: q(0.95),
      p99: q(0.99),
      heapMB: mem ? mem.usedJSHeapSize / 1048576 : null,
      dom: document.getElementsByTagName('*').length,
      boardSize: cc.board().length,
      storageKB: JSON.stringify(localStorage).length / 1024,
    };
  });
  const row = { min: (Date.now() - t0) / 60_000, ...s };
  rows.push(row);
  console.log(`${row.min.toFixed(1)}m runs=${row.runs} p95=${row.p95.toFixed(1)}ms heap=${row.heapMB?.toFixed(1)}MB dom=${row.dom}`);
}
await browser.close();

const csv = ['min,runs,phase,p50,p95,p99,heapMB,dom,boardSize,storageKB', ...rows.map((r) => [r.min.toFixed(2), r.runs, r.phase, r.p50, r.p95, r.p99, r.heapMB?.toFixed(2), r.dom, r.boardSize, r.storageKB.toFixed(1)].join(','))].join('\n');
const heaps = rows.map((r) => r.heapMB).filter((x) => x !== null);
const summary = {
  minutes,
  quick,
  runs: rows.at(-1)?.runs ?? 0,
  errors,
  p95FrameMsMax: Math.max(...rows.map((r) => r.p95)),
  p95FrameMsMedian: rows.map((r) => r.p95).sort((a, b) => a - b)[Math.floor(rows.length / 2)],
  heapMBFirst: heaps[0],
  heapMBLast: heaps.at(-1),
  heapMBMax: Math.max(...heaps),
  domFirst: rows[0]?.dom,
  domLast: rows.at(-1)?.dom,
};
writeFileSync(join(out, `soak-${stamp}.csv`), csv);
writeFileSync(join(out, `soak-${stamp}.json`), JSON.stringify(summary, null, 2));

// Minimal SVG chart: heap (orange) and p95 frame time (cream) over time.
const W = 900, H = 320, P = 40;
const maxT = Math.max(1, ...rows.map((r) => r.min));
const maxHeap = Math.max(10, ...heaps) * 1.2;
const maxFt = Math.max(40, ...rows.map((r) => r.p95)) * 1.2;
const path = (f, max) => rows.map((r, i) => `${i ? 'L' : 'M'}${(P + (r.min / maxT) * (W - 2 * P)).toFixed(1)},${(H - P - (f(r) / max) * (H - 2 * P)).toFixed(1)}`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="monospace" font-size="12">
<rect width="${W}" height="${H}" fill="#07142B"/>
<text x="${P}" y="24" fill="#F4EFE6">Clutch Clock soak: ${summary.runs} runs in ${maxT.toFixed(0)} min</text>
<path d="${path((r) => r.heapMB ?? 0, maxHeap)}" fill="none" stroke="#FF5A1F" stroke-width="2.5"/>
<path d="${path((r) => r.p95, maxFt)}" fill="none" stroke="#F4EFE6" stroke-width="2"/>
<text x="${W - 300}" y="24" fill="#FF5A1F">JS heap (max ${maxHeap.toFixed(0)} MB)</text>
<text x="${W - 300}" y="40" fill="#F4EFE6">p95 frame ms (max ${maxFt.toFixed(0)})</text>
<line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="#F4EFE6" stroke-opacity=".3"/>
</svg>`;
writeFileSync(join(out, `soak-${stamp}.svg`), svg);
console.log(JSON.stringify(summary, null, 2));

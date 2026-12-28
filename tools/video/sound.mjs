// Renders the edit's sound track with the game's own synth (tools/video/sound.html via Vite dev).
// Usage: node tools/video/sound.mjs http://localhost:5174/ /tmp/cut
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const [dev = 'http://localhost:5174/', cut = '/tmp/cut'] = process.argv.slice(2);
const { seconds, events } = JSON.parse(readFileSync(`${cut}/events.json`, 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/tmp/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto(`${dev}tools/video/sound.html`);
await page.waitForFunction(() => 'renderSounds' in window);
const b64 = await page.evaluate(([e, s]) => window.renderSounds(e, s), [events, seconds]);
writeFileSync(`${cut}/sound.wav`, Buffer.from(b64, 'base64'));
await browser.close();
console.error('sound', events.length, 'events', seconds.toFixed(1), 's');

// Frame-exact recorder for the demo video. The browser's clock is faked, so every frame
// advances the game by exactly 1/30 s however slow this machine renders; the output is a
// smooth 30 fps image sequence plus a log of every sound the game played, frame-stamped.
// Usage: node tools/video/frames.mjs http://localhost:4173/ /tmp/frames
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const [base = 'http://localhost:4173/', out = '/tmp/frames'] = process.argv.slice(2);
const FPS = 30;
const DT = 1000 / FPS;
const SIZE = { width: 1920, height: 1080 };
const launch = { executablePath: process.env.CHROMIUM ?? '/tmp/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

// Headless video has no mouse pointer, so draw the booth crosshair where the mouse is.
// CSS animations run on the real clock, so pin each one to the faked clock every frame.
const initScript = () => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.id = '__pointer';
    c.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;pointer-events:none;z-index:99999;transform:translate(-100px,-100px);' +
      "background:url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 34'><g fill='none' stroke='%23F4EFE6' stroke-width='2.5'><circle cx='17' cy='17' r='9'/><path d='M17 2v8M17 24v8M2 17h8M24 17h8'/></g><circle cx='17' cy='17' r='2' fill='%23FF5A1F'/></svg>\") center/contain no-repeat;filter:drop-shadow(0 0 3px #07142b)";
    document.body.appendChild(c);
    addEventListener('pointermove', (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, { passive: true, capture: true });
  });
  // One render per video frame: animation frames are queued and run once per clock step.
  const queue = new Map();
  let nextId = 1;
  window.requestAnimationFrame = (cb) => { const id = nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { queue.delete(id); };
  window.__flush = () => {
    const cbs = [...queue.values()];
    queue.clear();
    const t = performance.now();
    for (const f of cbs) { try { f(t); } catch (e) { console.error(e); } }
  };
  const born = new WeakMap();
  const pin = () => {
    const now = performance.now();
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, now - (a.currentTime ?? 0)); a.pause(); }
      try { a.currentTime = now - born.get(a); } catch { /* finished */ }
    }
    requestAnimationFrame(pin);
  };
  requestAnimationFrame(pin);
};

/** One screencast per page; `shot()` stores the first frame rendered after the clock step. */
class Cam {
  constructor(page) { this.page = page; this.frames = []; }
  async start() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', (e) => { this.frames.push(e.data); this.cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: SIZE.width, maxHeight: SIZE.height, everyNthFrame: 1 });
  }
}

class Reel {
  constructor(ctx) { this.ctx = ctx; this.seqs = {}; this.cur = null; this.last = null; this.g = 0; }
  seq(name, cam) {
    const dir = `${out}/${name}`;
    mkdirSync(dir, { recursive: true });
    this.seqs[name] ??= { dir, n: 0, marks: {}, runs: [] };
    this.cur = this.seqs[name];
    this.cur.runs.push([this.cur.n, this.g]); // local frame n is global step g; sounds map through this
    this.cam = cam;
    this.last = null;
  }
  mark(k) { this.cur.marks[k] = this.cur.n; log('mark', k, this.cur.n); }
  async step(page) {
    const cam = this.cam;
    const before = cam.frames.length;
    const ms = this.g % 3 === 2 ? 34 : 33; // 33+33+34 ms = 3 frames per 100 ms
    await page.clock.runFor(ms);
    for (const p of page.context().pages()) await p.evaluate(() => window.__flush?.()).catch(() => {});
    const t = Date.now();
    while (cam.frames.length === before && Date.now() - t < 600) await new Promise((r) => setTimeout(r, 4));
    if (cam.frames.length > before) this.last = cam.frames[cam.frames.length - 1];
    cam.frames.length = 0;
    if (this.last) writeFileSync(`${this.cur.dir}/${String(this.cur.n).padStart(6, '0')}.jpg`, Buffer.from(this.last, 'base64'));
    this.cur.n++;
    this.g++;
  }
  async hold(page, ms) { for (let i = 0; i < Math.round(ms / DT); i++) await this.step(page); }
}

// The cursor glides like a hand: ease toward a point over a few frames.
class Hand {
  constructor(page, reel) { this.page = page; this.reel = reel; this.x = SIZE.width * 0.6; this.y = SIZE.height * 0.7; }
  async glide(x, y, frames = 6) {
    const x0 = this.x, y0 = this.y;
    for (let i = 1; i <= frames; i++) {
      const k = 1 - (1 - i / frames) ** 3;
      this.x = x0 + (x - x0) * k; this.y = y0 + (y - y0) * k;
      await this.page.mouse.move(this.x, this.y);
      await this.reel.step(this.page);
    }
  }
  async click(x, y, frames = 8) {
    await this.glide(x, y, frames);
    await this.page.mouse.down(); await this.reel.step(this.page);
    await this.page.mouse.up(); await this.reel.step(this.page);
  }
  async clickEl(testId, frames = 10) {
    const b = await this.page.getByTestId(testId).boundingBox();
    if (!b) throw new Error(`no ${testId}`);
    await this.click(b.x + b.width / 2, b.y + b.height / 2, frames);
  }
}

const view = (p) => p.evaluate(() => window.__cc.view());
const toScreen = (p, q) => p.evaluate((v) => window.__cc.toScreen(v), q);

// Seeded jitter, so a take is repeatable but the player isn't a metronome.
let seed = 9;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);

/** Plays one run like a sharp player, one frame at a time, until `stop`. */
async function play(page, reel, hand, reaction, stop = 'results') {
  const fired = new Set();
  let wait = reaction;
  let holding = false;
  for (let guard = 0; guard < FPS * 240; guard++) {
    const s = await view(page);
    if (s.phase === stop) return;
    if (s.phase === 'intro' && s.targets[0]) {
      const p = await toScreen(page, s.targets[0].pos);
      await hand.click(p.x, p.y, 18);
      continue;
    }
    if (s.phase === 'flick' || s.phase === 'hold') {
      const t = s.targets.find((x) => !fired.has(s.phase + x.id) && x.ageMs >= wait);
      if (t) {
        fired.add(s.phase + t.id);
        const p = await toScreen(page, t.pos);
        await hand.click(p.x + (rnd() - 0.5) * 26, p.y + (rnd() - 0.5) * 26, 3 + Math.floor(rnd() * 4));
        wait = reaction * (0.6 + rnd() * 0.9);
        continue;
      }
    }
    if (s.phase === 'track' && s.targets[0]) {
      const p = await toScreen(page, s.targets[0].pos);
      const k = 0.55 + rnd() * 0.3; hand.x += (p.x + 3 - hand.x) * k; hand.y += (p.y - hand.y) * k;
      await page.mouse.move(hand.x, hand.y);
      if (!holding) { await page.mouse.down(); holding = true; }
    }
    if (s.phase !== 'track' && holding) { await page.mouse.up(); holding = false; }
    await reel.step(page);
  }
  throw new Error(`never reached ${stop}`);
}

async function pickInitials(page, hand, word) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let i = 0; i < 3; i++) {
    const from = A.indexOf((await page.getByTestId(`ch-${i}`).textContent()) ?? 'A');
    const d = (((A.indexOf(word[i]) - from) % A.length) + A.length) % A.length;
    const [b, n] = d <= A.length - d ? [`dn-${i}`, d] : [`up-${i}`, A.length - d];
    for (let k = 0; k < n; k++) await hand.clickEl(b, k === 0 ? 10 : 3);
  }
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch(launch);
const Q = '?test=1&mute=1';
const START = Date.now();

// 1) Warm-up run in real time (not recorded) so today's #1 exists and becomes the ghost.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  await p.goto(`${base}${Q}`);
  await p.evaluate(() => localStorage.clear());
  await p.goto(`${base}${Q}`);
  await p.mouse.click(300, 300);
  const fired = new Set();
  let holding = false;
  for (const t0 = Date.now(); Date.now() - t0 < 240000;) {
    const s = await view(p);
    if (s.phase === 'results') break;
    if (s.phase === 'intro' && s.targets[0]) { const q = await toScreen(p, s.targets[0].pos); await p.mouse.click(q.x, q.y); }
    if (s.phase === 'flick' || s.phase === 'hold') for (const t of s.targets) {
      if (fired.has(s.phase + t.id) || t.ageMs < 430) continue;
      fired.add(s.phase + t.id);
      const q = await toScreen(p, t.pos); await p.mouse.click(q.x + 9, q.y + 5);
    }
    if (s.phase === 'track' && s.targets[0]) { const q = await toScreen(p, s.targets[0].pos); await p.mouse.move(q.x + 14, q.y); if (!holding) { await p.mouse.down(); holding = true; } }
    if (s.phase !== 'track' && holding) { await p.mouse.up(); holding = false; }
    await p.waitForTimeout(15);
  }
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let i = 0; i < 3; i++) {
    const n = (A.indexOf('C9X'[i]) - A.indexOf((await p.getByTestId(`ch-${i}`).textContent()) ?? 'A') + 36) % 36;
    for (let k = 0; k < n; k++) await p.getByTestId(`dn-${i}`).click();
  }
  await p.getByTestId('save').click();
  await p.waitForTimeout(1500);
  await ctx.storageState({ path: `${out}/state.json` });
  log('warm-up saved', JSON.stringify(await p.evaluate(() => window.__cc.board())));
  await ctx.close();
}

// 2) The recorded booth session: game page and second screen share one faked clock.
const ctx = await browser.newContext({ viewport: SIZE, storageState: `${out}/state.json` });
await ctx.clock.install({ time: new Date() });
await ctx.addInitScript(initScript);
const game = await ctx.newPage();
await game.goto(`${base}${Q}`);
// install() lets time flow; pause it so only runFor() moves the clock, exactly one frame per step.
await ctx.clock.pauseAt((await game.evaluate(() => Date.now())) + 300);
const gcam = new Cam(game); await gcam.start();
const reel = new Reel(ctx);
const hand = new Hand(game, reel);
const perf0 = await game.evaluate(() => performance.now());

reel.seq('game', gcam);
reel.mark('attract');
await hand.glide(SIZE.width * 0.55, SIZE.height * 0.62, 30);
await reel.hold(game, 7000);
reel.mark('offline');
await ctx.setOffline(true);
await reel.hold(game, 1500);
reel.mark('start');
await hand.click(SIZE.width * 0.3, SIZE.height * 0.66, 20);
await play(game, reel, hand, 190);
reel.mark('results');
await hand.glide(SIZE.width * 0.86, SIZE.height * 0.3, 40);
await reel.hold(game, 8000);
reel.mark('pick');
// Second screen opens now (it reads today's board and heatmap from storage, then listens live).
const board = await ctx.newPage();
await board.goto(`${base}board.html`);
await game.bringToFront();
const bcam = new Cam(board); await bcam.start();
await pickInitials(game, hand, 'UTS');
reel.mark('save');
await hand.clickEl('save', 12);
await reel.hold(game, 4500);
const card = await game.evaluate(() => window.__cc.cardLink());
reel.mark('afterSave');
const gameUntil = reel.cur.n;
// The second screen, right after the save: announcement, today's board, crowd heatmap.
await board.bringToFront();
reel.seq('board', bcam);
reel.mark('board');
await reel.hold(board, 9000);
await game.bringToFront();
await board.close();
reel.seq('game', gcam);
await reel.hold(game, 1500);
reel.mark('next');
await hand.clickEl('next', 14);
await reel.hold(game, 4000);
reel.mark('staff');
await game.keyboard.press('Control+Shift+KeyS');
await hand.glide(SIZE.width * 0.5, SIZE.height * 0.5, 20);
await reel.hold(game, 3500);
await game.keyboard.press('Control+Shift+KeyS');
await reel.hold(game, 1500);
reel.mark('walkaway');
await hand.click(SIZE.width * 0.3, SIZE.height * 0.66, 16);
await hand.glide(SIZE.width * 0.9, SIZE.height * 0.95, 30);
for (let i = 0; i < FPS * 25; i++) { await reel.step(game); if (i > FPS * 3 && i % 15 === 0 && (await view(game)).phase === 'attract') break; }
reel.mark('reset');
await reel.hold(game, 3000);
reel.mark('end');
const sounds = (await game.evaluate(() => window.__cc.sounds())).map((x) => ({ ...x, step: Math.ceil(((x.t - perf0) * 3) / 100 - 1e-6) - 1 }));
log('game frames', reel.seqs.game.n, 'gameUntil', gameUntil);
await ctx.close();
const dump = () => writeFileSync(`${out}/meta.json`, JSON.stringify({ fps: FPS, size: SIZE, seqs: Object.fromEntries(Object.entries(reel.seqs).map(([k, v]) => [k, { n: v.n, marks: v.marks, runs: v.runs }])), sounds, card, minutes: (Date.now() - START) / 60000 }, null, 2));
dump(); // written before the phone part too, so a failure there loses nothing

// 3) The stats card, as a phone shows it after scanning the QR.
{
  const pctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 });
  await pctx.clock.install({ time: new Date() });
  await pctx.addInitScript(initScript);
  const pp = await pctx.newPage();
  await pp.goto(card.replace(/^https:\/\/[^/]+\/clutch-clock\//, base));
  await pctx.clock.pauseAt((await pp.evaluate(() => Date.now())) + 300);
  const pcam = new Cam(pp); await pcam.start();
  reel.seq('phone', pcam);
  await reel.hold(pp, 6000);
  await pctx.close();
}
await browser.close();
dump();
log('done', Object.entries(reel.seqs).map(([k, v]) => `${k}:${v.n}`).join(' '), 'minutes', ((Date.now() - START) / 60000).toFixed(1));

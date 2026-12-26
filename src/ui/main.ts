import './fonts';
import './styles/game.css';
import { Autoplay } from '../app/autoplay';
import { GameController } from '../app/controller';
import type { Clock } from '../app/ports';
import { Viewport } from '../app/viewport';
import { GameMachine } from '../domain/machine';
import type { Effect, MachineEvent, MachineView } from '../domain/machine';
import type { Vec2 } from '../domain/math';
import { Synth } from '../infra/audio';
import { broadcastBus } from '../infra/broadcastBus';
import { browserStore } from '../infra/browserStore';
import { qrSvg } from '../infra/qr';
import { readSettings } from '../infra/settings';
import { $ } from './dom';
import { ArenaRenderer, COLORS, setFeedbackColors } from './render/arena';
import { applyFeedbackCss, feedbackColors, readColourBlind, writeColourBlind } from './skins/cvd';
import { Sky } from './render/sky';
import { drawMissReplay } from './render/missReplay';
import { AttractScreen, BriefScreen, Hud, introScreen, ResultsScreen, StaffPanel, Toast } from './screens';
import { h } from './dom';
import { SKINS, isUnlocked, newlyUnlocked, resolveSkin } from '../domain/skins';
import { NoStore, parseMonetize, rotate } from '../app/monetize';
import type { MonetizeConfig } from '../app/monetize';
import { ShopPanel } from './shop';
import { paletteFor } from './skins/palettes';
import { PRO_CLUTCHES } from '../app/proClutches';
import { REAL_CLUTCH_DEFAULTS, RealClutchRun, pickClutch } from '../domain/realClutch';
import type { ProClutch, RealClutchEvent } from '../domain/realClutch';
import { RealClutchScreen, clutchContext } from './realClutchScreen';

const settings = readSettings(location.search, location.origin, location.pathname);
const cfg = settings.config;

// ── adapters ──────────────────────────────────────────────
const clock: Clock = { now: () => Date.now(), tzOffsetMinutes: () => -new Date().getTimezoneOffset() };
const store = browserStore();
const bus = broadcastBus();
const synth = new Synth();
synth.muted = settings.mute;
// Everyone plays today's course (one seed per booth day) unless ?seed= pins one.
const fixedSeed = settings.seed;
const controller = new GameController({
  config: cfg,
  store,
  clock,
  bus,
  ...(fixedSeed !== null ? { seed: () => fixedSeed } : {}),
  cardBaseUrl: settings.cardBaseUrl,
});

// Attract-mode ghost: a bot plays a silent demo run behind the title screen.
let demo = new GameMachine(cfg, () => (Math.random() * 2 ** 32) >>> 0);
// Slow on purpose so people walking past see the characters before they pop.
let demoBot = new Autoplay({ reactionMs: 520, jitter: 8, seed: 5 });

// ── DOM ───────────────────────────────────────────────────
const app = $<HTMLElement>(document, '#app');
const ui = $<HTMLElement>(document, '#ui');
const skyCanvas = $<HTMLCanvasElement>(document, '#sky');
const arenaCanvas = $<HTMLCanvasElement>(document, '#arena');
const sky = new Sky(skyCanvas);
const arena = new ArenaRenderer(arenaCanvas);
arena.setHoldAngles(cfg.hold.angles);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
arena.reducedMotion = reduced.matches;

const attract = new AttractScreen();
const brief = new BriefScreen();
const hud = new Hud();
const toast = new Toast();
const perf = h('div.perf', { 'data-testid': 'perf' });
const results = new ResultsScreen({
  save: (initials) => {
    synth.play('save');
    controller.input({ type: 'initials', initials });
  },
  picking: () => controller.input({ type: 'picking' }),
  next: () => {
    synth.play('ui');
    controller.input({ type: 'next' });
  },
  ui: () => synth.play('ui'),
});
// Colour-blind colours for hit / miss feedback (staff menu; kept on this machine).
let colourBlind = readColourBlind(location.search);
const applyColourBlind = () => {
  const fc = feedbackColors(colourBlind);
  setFeedbackColors(fc);
  applyFeedbackCss(document.body, fc);
  document.body.dataset.cvd = colourBlind ? '1' : '0';
};
applyColourBlind();

const staff = new StaffPanel({
  resetBoard: () => {
    controller.staffResetBoard();
    attract.setBoard(controller.leaderboard().top(5));
    attract.setGhost(controller.ghostInfo());
    applySkin();
    toast.show("Today's leaderboard was reset (a copy was archived)");
  },
  hardReset: () => controller.input({ type: 'staffReset' }),
  openBoard: () => {
    const w = window.open('./board.html', 'clutch-board', 'popup,width=1280,height=720');
    if (!w) toast.show('Pop-up blocked: open board.html in a second window');
  },
  togglePerf: () => perf.classList.toggle('on'),
  toggleMute: () => (synth.muted = !synth.muted),
  colourBlind: () => colourBlind,
  toggleColourBlind: () => {
    colourBlind = !colourBlind;
    writeColourBlind(colourBlind);
    applyColourBlind();
    return colourBlind;
  },
  exportBoard: () => {
    const b = controller.leaderboard();
    const blob = new Blob([JSON.stringify(b.toJSON(), null, 2)], { type: 'application/json' });
    const a = h<'a'>('a', { href: URL.createObjectURL(blob), download: `clutch-clock-${b.day}.json` });
    a.click();
  },
  reload: (params) => {
    location.search = params;
  },
});
ui.append(attract.el, introScreen(), brief.el, hud.el, results.el, staff.el, perf, toast.el);
attract.setBoard(controller.leaderboard().top(5));
attract.setGhost(controller.ghostInfo());

// ── skins ─────────────────────────────────────────────────
// The booth unlocks skins together from today's best score; the choice is kept on this machine.
const SKIN_KEY = 'cc:skin';
let skinChoice: string | null = new URLSearchParams(location.search).get('skin');
if (!skinChoice) {
  try {
    skinChoice = localStorage.getItem(SKIN_KEY);
  } catch {
    skinChoice = null;
  }
}
const bestToday = () => controller.leaderboard().top(1)[0]?.score ?? 0;
// Sponsor slots and the skins shop (placeholders until a real ad network or store is plugged in).
const skinStore = new NoStore(store);
let monetize: MonetizeConfig = parseMonetize(null);
fetch('./monetize.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => {
    monetize = parseMonetize(j);
    applySkin();
  })
  .catch(() => undefined);
const shop = new ShopPanel((id) => {
  synth.play('ui');
  void skinStore.buy(id).then((r) => {
    if (r === 'bought') {
      applySkin();
      shop.open(shopItems());
    } else shop.say(r === 'cancelled' ? 'Purchase cancelled.' : 'Purchases aren’t switched on yet. This is where the store will take payment.');
  });
});
ui.append(shop.el);
function shopItems() {
  const best = bestToday();
  const owned = skinStore.owned();
  return SKINS.filter((k) => k.unlockAt > 0).map((k) => ({
    id: k.id,
    name: k.name,
    blurb: k.blurb,
    swatch: paletteFor(k.id).swatch,
    unlockAt: k.unlockAt,
    status: owned.has(k.id) ? ('owned' as const) : best >= k.unlockAt ? ('open' as const) : ('locked' as const),
    price: monetize.prices[k.id] ?? null,
  }));
}
attract.onShop(() => {
  synth.unlock();
  synth.play('ui');
  shop.open(shopItems());
});
let knownBest = bestToday();
function applySkin(): void {
  const best = bestToday();
  knownBest = best;
  const owned = skinStore.owned();
  const id = resolveSkin(skinChoice, best, owned);
  const pal = paletteFor(id);
  sky.setColors(pal.sky);
  arena.setPalette(pal);
  document.documentElement.dataset.skin = id;
  document.documentElement.style.setProperty('--signal', pal.css.signal);
  document.documentElement.style.setProperty('--signal-2', pal.css.signal2);
  attract.setSkins(
    SKINS.map((k) => ({ ...k, unlocked: isUnlocked(k.id, best, owned), selected: k.id === id, swatch: paletteFor(k.id).swatch })),
    (pick) => {
      skinChoice = pick;
      try {
        localStorage.setItem(SKIN_KEY, pick);
      } catch {
        /* storage blocked: keep the choice for this session only */
      }
      synth.unlock();
      synth.play('ui');
      applySkin();
    },
  );
}
applySkin();

// ── Real Clutch (only when this build has the pro rounds) ──
let rc: { run: RealClutchRun; doneAt: number | null } | null = null;
let rcOffset = 0;
const RC_IDLE_MS = 20000;
const todayClutch = (): ProClutch | null => pickClutch(PRO_CLUTCHES, controller.leaderboard().day, rcOffset);
const rcScreen = new RealClutchScreen({
  again: () => {
    if (rc) startRc(rc.run.clutch);
  },
  another: () => {
    rcOffset++;
    const c = todayClutch();
    if (c) startRc(c);
  },
  back: () => endRc(),
});
ui.append(rcScreen.el);
function refreshProCard(): void {
  const c = todayClutch();
  attract.setProClutch(c ? { who: `${c.player}'s 1v${c.vs}`, context: clutchContext(c) } : null, () => {
    const pick = todayClutch();
    if (pick) startRc(pick);
  });
}
function startRc(c: ProClutch): void {
  synth.unlock();
  synth.play('brief');
  arena.fx.clear();
  rc = { run: new RealClutchRun(c, REAL_CLUTCH_DEFAULTS), doneAt: null };
  rcScreen.setClutch(c);
}
function endRc(): void {
  synth.play('ui');
  rc = null;
  arena.fx.clear();
  refreshProCard();
}
function rcEffects(evs: RealClutchEvent[], now: number): void {
  if (!rc) return;
  for (const ev of evs) {
    if (ev.type === 'appear') synth.play('peek', pan(ev.pos.x));
    else if (ev.type === 'kill') {
      const fast = ev.deltaMs <= 0;
      synth.play(fast ? 'perfect' : 'hit', pan(ev.pos.x));
      arena.fx.burst(ev.pos.x, ev.pos.y, 18, fast ? COLORS.signal2 : COLORS.cream);
      arena.fx.ring(ev.pos.x, ev.pos.y, 30, 120, COLORS.cream, 0.35, 5);
      const d = `${fast ? '−' : '+'}${(Math.abs(ev.deltaMs) / 1000).toFixed(2)}s`;
      arena.fx.popup(ev.pos.x, ev.pos.y - 50, d, fast ? COLORS.good : COLORS.bad, 40);
      arena.kick(4);
    } else if (ev.type === 'miss') synth.play('miss', pan(ev.pos.x));
    else if (ev.type === 'end') {
      rc.doneAt = now;
      synth.play(ev.outcome === 'lost' ? 'buzzer' : 'results');
      rcScreen.showResult(rc.run.clutch, rc.run.result()!);
    }
  }
}
refreshProCard();

// ── viewport ──────────────────────────────────────────────
let vp = new Viewport(innerWidth, innerHeight);
function resize(): void {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  vp = new Viewport(innerWidth, innerHeight);
  sky.resize(innerWidth, innerHeight, dpr);
  arena.resize(innerWidth, innerHeight, dpr);
}
addEventListener('resize', resize);
resize();

// ── input ─────────────────────────────────────────────────
let lastFrame = performance.now();
const toArena = (e: PointerEvent): Vec2 => vp.toArena({ x: e.clientX, y: e.clientY });

/** Advance the game to the exact moment of the input event, so reaction times aren't rounded to frames. */
function catchUp(e: Event): void {
  const t = e.timeStamp;
  if (t > lastFrame) {
    controller.step(t - lastFrame);
    lastFrame = t;
  }
}

function send(ev: MachineEvent): void {
  controller.input(ev);
}

app.addEventListener('pointermove', (e) => {
  const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  const last = evs.length ? evs[evs.length - 1]! : e;
  const pos = toArena(last);
  send({ type: 'move', pos });
  arena.setPointer(pos);
  sky.parallax = { x: (e.clientX / innerWidth - 0.5) * 2, y: (e.clientY / innerHeight - 0.5) * 2 };
});
app.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  synth.unlock();
  if ((e.target as HTMLElement).closest('button')) return;
  if (staff.open || shop.isOpen) return;
  if (rc) {
    if (rc.doneAt !== null) rc.doneAt = performance.now();
    rcEffects(rc.run.down(toArena(e)), performance.now());
    return;
  }
  catchUp(e);
  app.setPointerCapture?.(e.pointerId);
  send({ type: 'down', pos: toArena(e) });
});
app.addEventListener('pointerup', (e) => {
  catchUp(e);
  send({ type: 'up', pos: toArena(e) });
});
app.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyS') {
    e.preventDefault();
    staff.toggle();
  }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyF') {
    e.preventDefault();
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  }
});
addEventListener('blur', () => send({ type: 'up', pos: controller.view().cursor }));

// ── effects → juice & sound ───────────────────────────────
const pan = (x: number) => (x / 1600) * 2 - 1;

function director(effects: Effect[], audible: boolean): void {
  for (const e of effects) {
    if (e.type === 'fx' && e.ghost) {
      if (e.event.type === 'hit') arena.fx.ring(e.event.pos.x, e.event.pos.y, 20, 60, '#BFE3FF', 0.35, 3);
      continue;
    }
    if (e.type === 'fx') {
      const ev = e.event;
      if (ev.type === 'hit') {
        const fast = ev.timeMs < (e.drill === 'hold' ? 260 : 380);
        arena.fx.burst(ev.pos.x, ev.pos.y, e.drill === 'intro' ? 36 : 16, fast ? COLORS.signal2 : COLORS.cream);
        arena.fx.burst(ev.pos.x, ev.pos.y, 8, COLORS.signal, 420);
        arena.fx.ring(ev.pos.x, ev.pos.y, 30, fast ? 140 : 100, COLORS.cream, 0.35, 5);
        if (e.drill !== 'intro') arena.fx.popup(ev.pos.x, ev.pos.y - 40, `${Math.round(ev.timeMs)}ms`, fast ? COLORS.signal2 : COLORS.cream, fast ? 40 : 32);
        arena.kick(e.drill === 'intro' ? 8 : 3);
        sky.flash = Math.min(1, sky.flash + 0.6);
        if (audible) synth.play(ev.quality > 0.75 && fast ? 'perfect' : 'hit', pan(ev.pos.x), Math.min(1, ev.quality + 0.2));
        if (audible && e.drill === 'hold' && ev.timeMs < 250) hud.callout('Clutch!');
      } else if (ev.type === 'miss') {
        arena.fx.ring(ev.pos.x, ev.pos.y, 4, 26, COLORS.bad, 0.3, 3);
        if (audible) synth.play('miss', pan(ev.pos.x));
      } else if (ev.type === 'expire') {
        arena.fx.ring(ev.pos.x, ev.pos.y, 38, 12, COLORS.bad, 0.3, 4);
        arena.fx.popup(ev.pos.x, ev.pos.y - 30, 'TOO SLOW', COLORS.bad, 26);
        if (audible) synth.play('expire', pan(ev.pos.x));
      } else if (ev.type === 'falseStart') {
        arena.fx.popup(ev.pos.x, ev.pos.y - 30, 'TOO EARLY', COLORS.bad, 34);
        arena.kick(5);
        if (audible) synth.play('falseStart', pan(ev.pos.x));
      } else if (ev.type === 'spawn' && e.drill === 'hold') {
        if (audible) synth.play('peek', pan(ev.pos.x));
      } else if (ev.type === 'engage' || ev.type === 'disengage') {
        if (audible) synth.setHum(ev.type === 'engage');
      }
    } else if (e.type === 'countdown') {
      if (audible) synth.play('countdown');
    } else if (e.type === 'phase' && audible) {
      if (e.to === 'brief') {
        brief.reset();
        synth.play('brief');
      }
      if (e.to === 'flick' || e.to === 'track' || e.to === 'hold') synth.play('go');
      if ((e.from === 'flick' || e.from === 'track' || e.from === 'hold') && e.to !== 'attract') {
        synth.play('buzzer');
        arena.kick(6);
      }
      if (e.from === 'track') synth.setHum(false);
      if (e.to === 'results') setTimeout(() => synth.play('results'), 350);
      if (e.to === 'attract') {
        synth.setHum(false);
        attract.setBoard(controller.leaderboard().top(5));
        attract.setGhost(controller.ghostInfo());
        results.setQr(null);
        arena.fx.clear();
        demo = new GameMachine(cfg, () => (Math.random() * 2 ** 32) >>> 0);
        demoBot = new Autoplay({ reactionMs: 520, jitter: 8, seed: (Math.random() * 1000) | 0 });
      }
      if (e.to === 'intro') arena.fx.clear();
    }
    if (audible && e.type === 'fx' && e.event.type === 'hit' && e.drill === 'flick') {
      const s = controller.view().hud.streak;
      if (s === 5 || s === 10 || s === 20 || s === 30) hud.callout(`×${s} streak`);
    }
  }
}

controller.onEffects((effects) => {
  director(effects, true);
  if (effects.some((e) => e.type === 'saveEntry')) {
    const link = controller.cardLink();
    results.setQr(link ? qrSvg(link) : null);
    attract.setBoard(controller.leaderboard().top(5));
    attract.setGhost(controller.ghostInfo());
    const opened = newlyUnlocked(knownBest, bestToday());
    applySkin();
    if (opened.length) toast.show(`New skin for everyone today: ${opened.map((k) => k.name).join(', ')}`);
  }
});

// Second screen asked for the board: the controller answers via the bus; nothing else to do here.
bus.subscribe(() => undefined);

// ── frame loop ────────────────────────────────────────────
let lastGhost: { initials: string; score: number } | null = null;
let resultsShown = false;
const frameTimes = new Float32Array(240);
let frameIdx = 0;
let demoT = 0;

function moodFor(v: MachineView): [number, number] {
  switch (v.phase) {
    case 'attract':
      return [0, 0];
    case 'intro':
      return [0.35, 0];
    case 'brief':
      return [0.6, 0];
    case 'results':
      return [0.35, 1];
    default:
      return [1, 0];
  }
}

function stepDemo(dt: number): MachineView {
  if (demo.phase === 'attract') demo.dispatch({ type: 'down', pos: { x: 800, y: 450 } });
  for (const ev of demoBot.act(demo.view(), dt)) director(demo.dispatch(ev), false);
  director(demo.dispatch({ type: 'tick', dtMs: dt }), false);
  if (demo.phase === 'results') {
    demo.dispatch({ type: 'staffReset' });
    demoBot = new Autoplay({ reactionMs: 460 + Math.random() * 160, jitter: 8, seed: (Math.random() * 1000) | 0 });
  }
  return demo.view();
}

// Soak-test bot (only with ?test=1&autoplay=1): plays through the real controller forever.
let soakBot: Autoplay | null = settings.autoplay ? new Autoplay({ reactionMs: 300, jitter: 10, seed: 1 }) : null;
let soakRuns = 0;
function soak(dt: number): void {
  if (!soakBot) return;
  const v = controller.view();
  if (v.phase === 'attract' && v.idleMs > 1000) controller.input({ type: 'down', pos: { x: 800, y: 450 } });
  else if (v.phase === 'results') {
    if (!v.results?.saved && v.phaseElapsedMs > 1500) controller.input({ type: 'initials', initials: 'BOT' });
    else if (v.results?.saved && v.phaseElapsedMs > 1200) {
      controller.input({ type: 'next' });
      soakRuns++;
      soakBot = new Autoplay({ reactionMs: 220 + ((soakRuns * 37) % 200), jitter: 6 + (soakRuns % 20), seed: soakRuns });
    }
  } else for (const ev of soakBot.act(v, dt)) controller.input(ev);
}

function frameRc(now: number, dt: number): void {
  if (!rc) return;
  if (document.body.dataset.phase !== 'realclutch') document.body.dataset.phase = 'realclutch';
  rcEffects(rc.run.tick(dt), now);
  if (rc && rc.doneAt !== null && now - rc.doneAt > RC_IDLE_MS) endRc();
  if (!rc) return;
  const view = rc.run.view();
  rcScreen.update(view);
  sky.setMood(view.phase === 'live' ? 1 : 0.6, view.phase === 'done' ? 0.6 : 0);
  sky.render(now / 1000, dt / 1000);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  arena.renderClutch(view, vp, dpr, dt / 1000, REAL_CLUTCH_DEFAULTS.graceMs);
}

function frame(now: number): void {
  const dt = Math.min(100, Math.max(0, now - lastFrame));
  lastFrame = now;
  soak(dt);
  controller.step(dt);
  const v = controller.view();
  if (rc) {
    frameRc(now, dt);
    requestAnimationFrame(frame);
    return;
  }
  if (document.body.dataset.phase !== v.phase) document.body.dataset.phase = v.phase;

  let drawView = v;
  let drawVp = vp;
  let clip: { x: number; y: number; w: number; h: number } | undefined;
  if (v.phase === 'attract') {
    demoT += dt;
    drawView = stepDemo(dt);
    attract.tick(clock.now());
    const r = attract.demoRect();
    if (r) {
      clip = r;
      drawVp = new Viewport(r.w, r.h, r.x, r.y);
    }
  }
  if (frameIdx % 20 === 0) {
    attract.sponsor.set(rotate(monetize.sponsors, 'attract', now, 8000));
    results.sponsor.set(rotate(monetize.sponsors, 'results', now, 8000));
  }
  if (v.phase === 'brief') {
    brief.update(v);
    hud.update(v);
  }
  if (v.phase === 'flick' || v.phase === 'track' || v.phase === 'hold') hud.update(v);
  if (v.ghost) lastGhost = { initials: v.ghost.initials, score: v.ghost.score };
  if (v.phase === 'intro') lastGhost = null;
  if (v.phase === 'results') {
    if (!resultsShown) {
      results.setGhostRef(lastGhost);
      resultsShown = true;
    }
    results.update(v, now, controller.provisionalRank());
    results.setPersonalBest(controller.personalBest());
    const miss = v.results?.summary.miss;
    if (miss) drawMissReplay(results.missCanvas, miss, now - results.missStartedAt(), cfg.flick.radius);
  } else resultsShown = false;

  const [mood, warm] = moodFor(v);
  sky.setMood(mood, warm);
  sky.render(now / 1000, dt / 1000);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  arena.render(drawView, drawVp, dpr, dt / 1000, clip);

  frameTimes[frameIdx++ % frameTimes.length] = dt;
  if (perf.classList.contains('on') && frameIdx % 15 === 0) {
    const sorted = Array.from(frameTimes).filter((x) => x > 0).sort((a, b) => a - b);
    const p = (q: number) => sorted[Math.floor(q * (sorted.length - 1))]?.toFixed(1) ?? '-';
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    perf.textContent = `frame p50 ${p(0.5)}ms  p95 ${p(0.95)}ms  p99 ${p(0.99)}ms\n${mem ? `heap ${(mem.usedJSHeapSize / 1048576).toFixed(1)} MB` : ''}  phase ${v.phase}`;
  }
  if (staff.open && frameIdx % 30 === 0) {
    const b = controller.leaderboard();
    staff.setMeta(`Day ${b.day} · ${b.size} scores saved\nDays kept: ${controller.boards.history().length}\nMode: ${settings.quick ? 'quick' : 'normal'}${settings.big ? ' · big targets' : ''}`);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ── test hook (only with ?test=1) ─────────────────────────
if (settings.test) {
  (window as unknown as { __cc: unknown }).__cc = {
    view: () => controller.view(),
    feedback: () => feedbackColors(colourBlind),
    day: () => controller.boards.todayKey(),
    toScreen: (p: Vec2) => vp.toScreen(p),
    cardLink: () => controller.cardLink(),
    board: () => controller.leaderboard().top(10),
    frameTimes: () => Array.from(frameTimes),
    demo: () => demo.view(),
    realClutch: () => (rc ? { id: rc.run.clutch.id, view: rc.run.view(), result: rc.run.result() } : null),
    proClutches: () => PRO_CLUTCHES.length,
    soakRuns: () => soakRuns,
  };
}

// ── offline: cache the whole game after first load ────────
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}

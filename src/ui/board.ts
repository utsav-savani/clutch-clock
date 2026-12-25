import './fonts';
import './styles/board.css';
import { LeaderboardService } from '../app/leaderboardService';
import type { BusMessage, Clock } from '../app/ports';
import type { Entry } from '../domain/leaderboard';
import { tierFor } from '../domain/scoring';
import { broadcastBus } from '../infra/broadcastBus';
import { browserStore } from '../infra/browserStore';
import { $, fmtClock, h, setText } from './dom';
import { Particles } from './render/particles';
import { Sky } from './render/sky';
import { DRILL_INFO } from './screens';

/**
 * Second-monitor leaderboard. Reads the same on-device storage as the game and
 * listens on a BroadcastChannel, so it updates live with no network at all.
 */
const clock: Clock = { now: () => Date.now(), tzOffsetMinutes: () => -new Date().getTimezoneOffset() };
const bus = broadcastBus();
const boards = new LeaderboardService(browserStore(), clock, { publish: () => undefined, subscribe: () => () => undefined });

const root = $<HTMLElement>(document, '#board-root');
const list = h<'ol'>('ol.b-list', { 'data-testid': 'board-list' });
const day = h('b');
const time = h('span');
const liveState = h('div.state', { 'data-testid': 'live-state' }, 'Open seat');
const liveClock = h('div.clock');
const liveSub = h('div.sub', {}, 'Step up, click once, play 90 seconds.');
const live = h('section.b-live.idle.chamfer', {}, h('div.label', {}, 'Now playing'), liveState, liveClock, liveSub);
const who = h('div.who');
const score = h('div.score');
const what = h('div.what');
const announce = h('div.announce', { 'data-testid': 'announce' }, h('div.card', {}, who, score, what));

root.append(
  h('header.b-head', {}, h('h1', {}, "Today's ", h('span', {}, 'top 10')), h('div.meta', {}, 'Clutch Clock', day, time)),
  list,
  h(
    'div',
    {},
    live,
    h(
      'div.b-howto',
      {},
      h('div', {}, h('b', {}, '01'), 'Flick: snap to each target.'),
      h('div', {}, h('b', {}, '02'), 'Track: hold the button, stay on it.'),
      h('div', {}, h('b', {}, '03'), 'Hold the angle: wait for the peek.'),
    ),
  ),
  h('footer.b-foot', {}, h('span', {}, 'Scores live on this machine'), h('span.ok', {}, '● Works with Wi-Fi off'), h('span', {}, 'Resets at local midnight')),
);
document.body.append(announce);

let lastTop: Entry[] = [];
function render(top: Entry[], dayKey: string): void {
  const fresh = new Set(top.map((e) => e.id).filter((id) => !lastTop.some((e) => e.id === id)));
  const firstLoad = lastTop.length === 0;
  lastTop = top;
  setText(day, dayKey);
  list.replaceChildren(
    ...(top.length
      ? top.slice(0, 10).map((e, i) =>
          h(
            `li${i === 0 ? '.first' : ''}${fresh.has(e.id) && !firstLoad ? '.new' : ''}`,
            { 'data-testid': 'board-row' },
            h('span.rk', {}, String(i + 1)),
            h('span.in', {}, e.initials),
            h('span.tr', {}, tierFor(e.score).name),
            h('span.sc', {}, String(e.score)),
          ),
        )
      : [h('li.empty', {}, 'No scores yet today. The first player takes the top spot.')]),
  );
}

function refresh(): void {
  const b = boards.today();
  render(b.top(10), b.day);
}

// ── announcement + burst ──────────────────────────────────
const burstCanvas = $<HTMLCanvasElement>(document, '#burst');
const bctx = burstCanvas.getContext('2d')!;
const fx = new Particles();
let announceTimer = 0;
function celebrate(m: Extract<BusMessage, { type: 'result' }>): void {
  setText(who, m.initials);
  setText(score, String(m.score));
  setText(what, `#${m.rank} today · ${m.tier}`);
  announce.classList.add('show');
  for (let i = 0; i < 6; i++)
    setTimeout(() => fx.burst(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * (0.25 + Math.random() * 0.4), 40, i % 2 ? '#FF5A1F' : '#FFB020', 1100), i * 140);
  clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => announce.classList.remove('show'), 6500);
}

function onMessage(m: BusMessage): void {
  if (m.type === 'board') render(m.top, m.day);
  else if (m.type === 'result') celebrate(m);
  else if (m.type === 'live') {
    const idle = m.phase === 'attract' || !m.drill;
    live.classList.toggle('idle', idle);
    if (idle) {
      setText(liveState, 'Open seat');
      setText(liveSub, 'Step up, click once, play 90 seconds.');
      return;
    }
    const info = DRILL_INFO[m.drill!];
    setText(liveState, m.phase === 'brief' ? `Next: ${info.name}` : info.name);
    setText(liveClock, m.timeLeftMs === null ? '' : fmtClock(m.timeLeftMs));
    setText(
      liveSub,
      m.drill === 'flick' ? `${m.hits} hits` : m.drill === 'track' ? `${m.trackPct}% on target` : m.reactionMs ? `${m.reactionMs} ms reaction` : 'Waiting for the peek…',
    );
  }
}
bus.subscribe(onMessage);
bus.publish({ type: 'hello' });
refresh();

// ── loop: sky, clock, particles, midnight roll ────────────
const sky = new Sky($<HTMLCanvasElement>(document, '#sky'));
function resize(): void {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  sky.resize(innerWidth, innerHeight, dpr);
  burstCanvas.width = innerWidth * dpr;
  burstCanvas.height = innerHeight * dpr;
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();
let last = performance.now();
let lastDay = boards.todayKey();
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  sky.setMood(0.2, 0.15);
  sky.render(now / 1000, dt);
  fx.step(dt);
  bctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const s of fx.shards.items) {
    if (!s.alive) continue;
    bctx.globalAlpha = 1 - s.life / s.max;
    bctx.save();
    bctx.translate(s.x, s.y);
    bctx.rotate(s.rot);
    bctx.fillStyle = s.color;
    bctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.6);
    bctx.restore();
  }
  bctx.globalAlpha = 1;
  const d = new Date();
  setText(time, `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  const k = boards.todayKey();
  if (k !== lastDay) {
    lastDay = k;
    refresh();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

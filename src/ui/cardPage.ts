import './fonts';
import './styles/card.css';
import { tipById } from '../domain/diagnosis';
import { tierFor } from '../domain/scoring';
import { cardFromHash } from '../domain/statsCard';
import type { StatsCard } from '../domain/statsCard';
import { $, h } from './dom';

/** Static card page: everything comes from the URL #fragment, nothing is fetched or stored. */
const root = $<HTMLElement>(document, '#card-root');

function show(card: StatsCard | null): void {
  if (!card) {
    root.replaceChildren(
      h('div.bad', {}, h('h1', {}, 'Card not found'), h('p.note', {}, 'This link is incomplete. Scan the QR code on the Clutch Clock results screen again.')),
    );
    return;
  }
  const tip = tipById(card.tipId);
  const row = (n: string, name: string, v: number, s: string) =>
    h('div.sc-row', {}, h('div.t', {}, h('span', {}, `${n} ${name}`), h('span', {}, String(v))), h('div.bar', {}, h('i', { style: `--w:${v / 10}%` })), h('div.s', {}, s));
  const cardEl = h(
    'article.sc-card',
    { 'data-testid': 'stats-card' },
    h('div.sc-top', {}, h('span.brand', {}, h('i'), 'Clutch Clock'), h('span', {}, card.day)),
    h('div.sc-name', { 'data-testid': 'card-initials' }, card.initials),
    h('div.sc-score', { 'data-testid': 'card-score' }, String(card.clutch)),
    h('div.sc-tier', {}, h('span', {}, card.rank ? `#${card.rank} that day` : 'Clutch score'), h('span', {}, tierFor(card.clutch).name)),
    h(
      'div.sc-rows',
      {},
      row('01', 'Flick', card.flick, `${card.hits}/${card.targets} hits · ${card.flickMs} ms avg`),
      row('02', 'Track', card.track, `${card.trackPct}% on target`),
      row('03', 'Hold the angle', card.hold, `${card.reactionMs} ms reaction`),
    ),
    tip ? h('div.sc-tip', {}, h('div.label', {}, "Coach's tip"), h('p', { 'data-testid': 'card-tip' }, tip.text)) : null,
    h('div.sc-foot', {}, 'Flick · Track · Hold the angle'),
  );
  const save = h<'button'>('button', { 'data-testid': 'save-image' }, 'Save card as image');
  save.addEventListener('click', () => void saveImage(card));
  root.replaceChildren(cardEl, h('div.actions', {}, save), h('p.note', {}, 'Your stats live only in this link. Nothing was uploaded or stored anywhere.'));
  requestAnimationFrame(() => requestAnimationFrame(() => cardEl.querySelectorAll<HTMLElement>('.bar i').forEach((i) => (i.style.width = i.style.getPropertyValue('--w')))));
}

/** Draws the card on a canvas and downloads a PNG (works offline, no libraries). */
async function saveImage(c: StatsCard): Promise<void> {
  await document.fonts.ready;
  const W = 1080;
  const H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0B2F7A');
  g.addColorStop(1, '#07142B');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#F4EFE6';
  x.beginPath();
  x.moveTo(110, 60);
  x.lineTo(W - 60, 60);
  x.lineTo(W - 60, H - 110);
  x.lineTo(W - 110, H - 60);
  x.lineTo(60, H - 60);
  x.lineTo(60, 110);
  x.closePath();
  x.fill();
  x.fillStyle = '#07142B';
  x.font = "700 26px 'JetBrains Mono'";
  x.fillText('CLUTCH CLOCK', 110, 140);
  x.textAlign = 'right';
  x.fillText(c.day, W - 110, 140);
  x.textAlign = 'left';
  x.font = "900 150px 'Big Shoulders Display'";
  x.fillText(c.initials, 105, 300);
  x.font = "900 380px 'Big Shoulders Display'";
  x.fillText(String(c.clutch), 95, 620);
  x.fillRect(110, 660, W - 220, 8);
  x.font = "900 64px 'Big Shoulders Display'";
  x.fillText(c.rank ? `#${c.rank} THAT DAY` : 'CLUTCH SCORE', 110, 740);
  x.textAlign = 'right';
  x.fillStyle = '#FF5A1F';
  x.fillText(tierFor(c.clutch).name.toUpperCase(), W - 110, 740);
  x.textAlign = 'left';
  const rows: [string, number][] = [
    ['01 FLICK', c.flick],
    ['02 TRACK', c.track],
    ['03 HOLD THE ANGLE', c.hold],
  ];
  rows.forEach(([n, v], i) => {
    const y = 830 + i * 110;
    x.fillStyle = '#07142B';
    x.font = "900 48px 'Big Shoulders Display'";
    x.fillText(n, 110, y);
    x.textAlign = 'right';
    x.fillText(String(v), W - 110, y);
    x.textAlign = 'left';
    x.fillStyle = 'rgba(7,20,43,0.12)';
    x.fillRect(110, y + 18, W - 220, 22);
    x.fillStyle = '#FF5A1F';
    x.fillRect(110, y + 18, ((W - 220) * v) / 1000, 22);
  });
  const tip = tipById(c.tipId);
  if (tip) {
    x.fillStyle = '#07142B';
    x.fillRect(110, 1140, W - 220, 120);
    x.fillStyle = '#F4EFE6';
    x.font = "900 40px 'Big Shoulders Display'";
    const words = tip.text.toUpperCase().split(' ');
    let line = '';
    let y = 1190;
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (x.measureText(t).width > W - 280) {
        x.fillText(line, 140, y);
        line = w;
        y += 44;
      } else line = t;
    }
    x.fillText(line, 140, y);
  }
  const a = document.createElement('a');
  a.download = `clutch-clock-${c.initials}-${c.clutch}.png`;
  a.href = cv.toDataURL('image/png');
  a.click();
}

const render = () => show(cardFromHash(location.hash));
addEventListener('hashchange', render);
render();

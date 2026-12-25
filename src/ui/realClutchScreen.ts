import type { ProClutch, RealClutchResult, RealClutchView } from '../domain/realClutch';
import { h, setText } from './dom';

const secs = (ms: number) => `${(ms / 1000).toFixed(2)}s`;
const title = (s: string) => s.replace(/\b\w/g, (m) => m.toUpperCase());
/** GRID tags some team names with a broadcast suffix like "MIBR (1)". */
export const teamName = (s: string) => s.replace(/\s*\(\d+\)$/, '');

/** One line that names the real round: teams, event, map and round. */
export function clutchContext(c: ProClutch): string {
  return `${teamName(c.team)} vs ${teamName(c.opponent)} · ${c.event} · ${title(c.map)} · round ${c.round}`;
}

export interface RealClutchActions {
  again: () => void;
  another: () => void;
  back: () => void;
}

/** Overlay for the Real Clutch mode: intro banner, countdown, live strip and the pro comparison. */
export class RealClutchScreen {
  readonly el: HTMLElement;
  private readonly who = h('h2.rc-who', { 'data-testid': 'rc-who' });
  private readonly ctx = h('div.rc-ctx');
  private readonly count = h('div.rc-count', { 'data-testid': 'rc-count' });
  private readonly pips = h('div.rc-pips', { 'data-testid': 'rc-pips' });
  private readonly clock = h('div.rc-clock');
  private readonly card = h('div.rc-card.chamfer', { 'data-testid': 'rc-result' });
  private readonly headline = h('h3.rc-headline', { 'data-testid': 'rc-headline' });
  private readonly sub = h('p.rc-sub');
  private readonly table = h('div.rc-table');
  private lastCount = '';

  constructor(actions: RealClutchActions) {
    const btn = (label: string, id: string, fn: () => void, cls = '') => {
      const b = h(`button.btn${cls}`, { 'data-testid': id }, label);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
      return b;
    };
    this.card.append(
      h('div.label', {}, 'Real Clutch · you vs the pro'),
      this.headline,
      this.sub,
      this.table,
      h('div.rc-actions', {}, btn('Try again', 'rc-again', actions.again), btn('Another clutch', 'rc-another', actions.another, '.ghost'), btn('Back', 'rc-back', actions.back, '.ghost')),
      h('p.rc-credit', {}, 'Enemies come in the order and rhythm of the real round. Waits longer than 2.5 s are shortened and near-instant kills get a 0.55 s floor. Match data: official GRID data from the Sky’s The Limit 2026 hackathon. Not endorsed by Riot Games.'),
    );
    this.el = h(
      'section.screen.rc',
      { 'data-testid': 'real-clutch' },
      h('header.rc-banner.chamfer', {}, h('span.label.rc-tag', {}, 'Real Clutch'), this.who, this.ctx),
      this.count,
      h('div.rc-live', {}, h('span.label', {}, 'Beat the pro to every kill'), this.pips, this.clock),
      this.card,
    );
  }

  setClutch(c: ProClutch): void {
    setText(this.who, `${c.player}’s 1v${c.vs}`);
    setText(this.ctx, clutchContext(c));
    this.el.dataset.state = 'ready';
    this.lastCount = '';
  }

  update(v: RealClutchView): void {
    if (v.phase === 'ready') {
      const n = String(Math.max(1, Math.ceil(v.t / 800)));
      if (n !== this.lastCount) {
        this.lastCount = n;
        setText(this.count, n);
        this.count.classList.remove('pop');
        void this.count.offsetWidth;
        this.count.classList.add('pop');
      }
      this.el.dataset.state = 'ready';
      return;
    }
    if (v.phase === 'live') {
      this.el.dataset.state = 'live';
      setText(this.clock, secs(v.t));
      if (this.pips.childElementCount !== v.enemies.length) this.pips.replaceChildren(...v.enemies.map(() => h('i')));
      v.enemies.forEach((e, i) => {
        const pip = this.pips.children[i] as HTMLElement;
        if (pip.dataset.s !== e.state) pip.dataset.s = e.state;
      });
    }
  }

  showResult(c: ProClutch, r: RealClutchResult): void {
    this.el.dataset.state = 'done';
    this.card.dataset.outcome = r.outcome;
    const beat = r.kills.filter((k) => k.deltaMs !== null && k.deltaMs <= 0).length;
    if (r.outcome === 'outclutched') {
      setText(this.headline, `You out-clutched ${c.player}`);
      setText(this.sub, `You beat ${c.player}'s pace on every kill and won the 1v${c.vs} in ${secs(r.youTotalMs!)}.`);
    } else if (r.outcome === 'clutched') {
      setText(this.headline, `You won the 1v${c.vs}`);
      setText(this.sub, `${c.player}'s pace was quicker on ${c.vs - beat} of ${c.vs} kills. You beat it on ${beat}.`);
    } else {
      setText(this.headline, `${teamName(c.opponent)} took the round`);
      setText(this.sub, `An enemy lived too long. ${c.player} cleared this 1v${c.vs} for real, so it can be done.`);
    }
    this.table.replaceChildren(
      h('div.rc-row.head', {}, h('span', {}, 'Enemy'), h('span', {}, c.player), h('span', {}, 'You'), h('span', {}, '')),
      ...r.kills.map((k) =>
        h(
          'div.rc-row',
          { 'data-win': k.deltaMs !== null && k.deltaMs <= 0 ? '1' : '0' },
          h('span', {}, k.victim),
          h('span', {}, secs(k.proMs)),
          h('span', {}, k.youMs === null ? 'missed' : secs(k.youMs)),
          h('b', {}, k.deltaMs === null ? '' : `${k.deltaMs <= 0 ? '−' : '+'}${secs(Math.abs(k.deltaMs))}`),
        ),
      ),
    );
  }
}

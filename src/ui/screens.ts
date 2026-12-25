import type { Entry } from '../domain/leaderboard';
import type { MachineView } from '../domain/machine';
import type { DrillKind } from '../domain/results';
import { cycleLetter, INITIALS_ALPHABET } from '../domain/initials';
import { $, fmtClock, h, setText } from './dom';

export const DRILL_INFO: Record<DrillKind, { n: string; name: string; how: string; skill: string }> = {
  flick: { n: '01', name: 'Flick', how: 'Click each target before its ring runs out. Faster flicks score more.', skill: 'Trains: flick shots, snap and stop' },
  track: { n: '02', name: 'Track', how: 'Hold the mouse button and keep your crosshair on the moving target.', skill: 'Trains: smooth tracking' },
  hold: { n: '03', name: 'Hold the angle', how: 'Targets peek from cover. Wait for the peek, then click. Early clicks cost you.', skill: 'Trains: pre-aim and reaction time' },
};

// ── attract ───────────────────────────────────────────────
export class AttractScreen {
  readonly el: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly now: HTMLElement;
  private readonly demo: HTMLElement;
  private readonly demoLabel: HTMLElement;

  constructor() {
    this.list = h<'ol'>('ol.board', { 'data-testid': 'attract-board' });
    this.now = h('span.now');
    this.demoLabel = h('span.label', {}, 'Bot demo');
    this.demo = h('div.demo', { 'data-testid': 'demo' }, h('div.demo-bar', {}, h('span.live', {}, 'Live'), this.demoLabel), h('div.demo-frame'));
    this.el = h(
      'section.screen.attract',
      { 'data-testid': 'attract' },
      h('header.brandbar', {}, h('span.mark', {}, ''), 'CLUTCH CLOCK', h('span.label', {}, 'Booth edition'), this.now),
      h(
        'div.hero',
        {},
        h('div.eyebrow.label', {}, '90 seconds · 3 drills · 1 tip'),
        h('h1.title', {}, h('span', {}, 'Clutch'), h('span', { 'data-text': 'Clock' }, 'Clock')),
        h('p.pitch', {}, 'The aim trainer that tells you ', h('em', {}, 'how'), ' you miss.'),
        h('div.cta.chamfer', { 'data-testid': 'cta' }, h('i'), 'Click anywhere to play'),
      ),
      h('div.side', {}, this.demo, h('aside.today.chamfer', {}, h('div.today-head', {}, h('h2', {}, "Today's top 5"), h('div.label', {}, 'Saved on this machine · no Wi-Fi')), this.list)),
      h(
        'div.ticker',
        {},
        h('div', {}, '✦ FLICK ✦ TRACK ✦ HOLD THE ANGLE ✦ WORKS OFFLINE ✦ SCAN YOUR STATS CARD ✦ ONE TIP THAT MAKES YOU BETTER '.repeat(4)),
      ),
    );
  }

  setBoard(top: Entry[]): void {
    this.list.replaceChildren(
      ...(top.length
        ? top.slice(0, 5).map((e, i) => h('li', {}, h('span.rk', {}, String(i + 1)), h('span', {}, e.initials), h('span.sc', {}, String(e.score))))
        : [h('li.empty', {}, 'No scores yet today. Be the first.')]),
    );
  }

  /** Screen rect of the demo monitor (the ghost bot is drawn inside it). */
  demoRect(): { x: number; y: number; w: number; h: number } | null {
    const f = this.demo.lastElementChild as HTMLElement;
    const r = f.getBoundingClientRect();
    return r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  }

  setDemoLabel(text: string): void {
    setText(this.demoLabel, text);
  }

  tick(nowMs: number): void {
    const d = new Date(nowMs);
    setText(this.now, `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  }
}

// ── intro ─────────────────────────────────────────────────
export function introScreen(): HTMLElement {
  return h('section.screen.intro', { 'data-testid': 'intro' }, h('div.hint', {}, 'Click the target', h('small', {}, 'That is the whole tutorial')));
}

// ── brief ─────────────────────────────────────────────────
export class BriefScreen {
  readonly el: HTMLElement;
  private readonly num = h('div.num');
  private readonly name = h('div.name');
  private readonly how = h('div.how');
  private readonly skill = h('div.skill.label');
  private readonly bar = h('div.bar', {}, h('i'));
  private shown: string | null = null;

  constructor() {
    this.el = h('section.screen.brief', { 'data-testid': 'brief' }, h('div.card', {}, this.num, this.name, this.how, this.bar, this.skill));
  }

  update(v: MachineView): void {
    if (!v.drill) return;
    if (this.shown !== v.drill) {
      const info = DRILL_INFO[v.drill];
      setText(this.num, info.n);
      setText(this.name, info.name);
      setText(this.how, info.how);
      setText(this.skill, info.skill);
      this.shown = v.drill;
      // restart the slam animation
      const card = this.el.firstElementChild as HTMLElement;
      card.style.animation = 'none';
      void card.offsetWidth;
      card.style.animation = '';
    }
    const p = v.phaseDurationMs ? Math.min(1, v.phaseElapsedMs / v.phaseDurationMs) : 0;
    this.bar.style.setProperty('--p', p.toFixed(3));
  }

  reset(): void {
    this.shown = null;
  }
}

// ── hud ───────────────────────────────────────────────────
export class Hud {
  readonly el: HTMLElement;
  private readonly tag = h('div.tag.chamfer', { 'data-testid': 'hud-tag' });
  private readonly clock = h('div.clock', { 'data-testid': 'clock' });
  private readonly s1 = h('div.stat.chamfer', {}, h('span.label'), h('b'));
  private readonly s2 = h('div.stat.chamfer', {}, h('span.label'), h('b'));
  private readonly segs: HTMLElement[];
  private readonly call = h('div.callout');
  private lastClock = '';

  constructor() {
    this.segs = (['flick', 'track', 'hold'] as const).map((d) => h('div.seg', {}, h('span.label', {}, DRILL_INFO[d].name), h('i')));
    this.el = h('section.screen.hud', { 'data-testid': 'hud' }, this.tag, this.clock, h('div.stats', {}, this.s1, this.s2), h('div.segments', {}, ...this.segs), this.call);
  }

  update(v: MachineView): void {
    if (!v.drill) return;
    const info = DRILL_INFO[v.drill];
    this.tag.innerHTML = `<b>${info.n}</b>${info.name}`;
    const clock = v.timeLeftMs !== null ? fmtClock(v.timeLeftMs) : '';
    if (clock !== this.lastClock) {
      this.lastClock = clock;
      setText(this.clock, clock);
      const hot = v.timeLeftMs !== null && v.timeLeftMs <= 3000 && v.phase !== 'brief';
      this.clock.classList.toggle('hot', false);
      if (hot) {
        void this.clock.offsetWidth;
        this.clock.classList.add('hot');
      }
    }
    const hud = v.hud;
    if (v.drill === 'flick') {
      this.stat(this.s1, 'Hits', String(hud.hits));
      this.stat(this.s2, 'Streak', `×${hud.streak}`);
    } else if (v.drill === 'track') {
      this.stat(this.s1, 'On target', `${Math.round(hud.trackPct)}%`);
      this.stat(this.s2, 'Hold', v.held ? 'ON' : 'OFF');
    } else {
      this.stat(this.s1, 'Reaction', hud.reactionMs === null ? '—' : `${hud.reactionMs}ms`);
      this.stat(this.s2, 'Too early', String(hud.falseStarts));
    }
    const order = ['flick', 'track', 'hold'];
    this.segs.forEach((s, i) => {
      const idx = order.indexOf(v.drill as string);
      const playing = v.phase !== 'brief';
      const p = i < idx ? 1 : i === idx && playing && v.phaseDurationMs ? v.phaseElapsedMs / v.phaseDurationMs : 0;
      s.style.setProperty('--p', Math.min(1, p).toFixed(3));
      s.classList.toggle('on', i === idx);
    });
  }

  callout(text: string): void {
    setText(this.call, text);
    this.call.classList.remove('show');
    void this.call.offsetWidth;
    this.call.classList.add('show');
  }

  private stat(el: HTMLElement, label: string, value: string): void {
    setText(el.firstElementChild!, label);
    const b = el.lastElementChild as HTMLElement;
    if (b.textContent !== value) {
      b.textContent = value;
      b.classList.remove('bump');
      void b.offsetWidth;
      b.classList.add('bump');
    }
  }
}

// ── results ───────────────────────────────────────────────
export interface ResultsActions {
  save(initials: string): void;
  next(): void;
  ui(): void;
}

export class ResultsScreen {
  readonly el: HTMLElement;
  private readonly big = h('div.big', { 'data-testid': 'score' });
  private readonly tier = h('b', { 'data-testid': 'tier' });
  private readonly tip = h('p', { 'data-testid': 'tip' });
  private readonly rows: Record<DrillKind, HTMLElement>;
  private readonly claim: HTMLElement;
  private readonly chars: HTMLElement[] = [];
  private letters = ['A', 'A', 'A'];
  private readonly rank = h('div.rank', { 'data-testid': 'rank' });
  private readonly preview = h('div.preview', { 'data-testid': 'rank-preview' });
  private readonly qr = h('div.code', { 'data-testid': 'qr' });
  private readonly advance = h('div.advance', {}, h('i'));
  private shownSeed: number | null = null;
  private countFrom = 0;
  private countTarget = 0;
  private countStart = 0;

  constructor(private readonly act: ResultsActions) {
    const row = (d: DrillKind) =>
      h('div.row', { 'data-drill': d }, h('div.top', {}, h('div.rn', {}, h('b', {}, DRILL_INFO[d].n), DRILL_INFO[d].name), h('div.rv', {}, '0')), h('div.bar', {}, h('i')), h('div.rs'));
    this.rows = { flick: row('flick'), track: row('track'), hold: row('hold') };
    const slots = [0, 1, 2].map((i) => {
      const up = h('button.up', { 'aria-label': `Letter ${i + 1} up`, 'data-testid': `up-${i}` });
      const dn = h('button.dn', { 'aria-label': `Letter ${i + 1} down`, 'data-testid': `dn-${i}` });
      const ch = h('div.ch', { 'data-testid': `ch-${i}` }, 'A');
      this.chars.push(ch);
      up.addEventListener('pointerdown', (e) => (e.stopPropagation(), this.bumpLetter(i, -1)));
      dn.addEventListener('pointerdown', (e) => (e.stopPropagation(), this.bumpLetter(i, 1)));
      ch.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          this.bumpLetter(i, e.deltaY > 0 ? 1 : -1);
        },
        { passive: false },
      );
      return h('div.slot', {}, up, ch, dn);
    });
    const save = h('button.btn', { 'data-testid': 'save' }, 'Save my score');
    save.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.act.save(this.letters.join(''));
    });
    const next = h('button.btn.ghost', { 'data-testid': 'next' }, 'Next player');
    next.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.act.next();
    });
    this.claim = h(
      'div.col.claim.chamfer',
      {},
      h('div.unsaved', {}, h('div.label', {}, 'Claim your spot'), h('h3', {}, 'Your initials'), h('div.picker', {}, ...slots), this.preview, save),
      h('div.saved', {}, this.rank, h('div.qr', {}, this.qr, h('p', {}, 'Scan to keep your stats card. It opens on your phone, no booth Wi-Fi needed.')), next),
    );
    this.el = h(
      'section.screen.results',
      { 'data-testid': 'results' },
      h('div.col', {}, h('div.label', {}, 'Clutch score'), this.big, h('div.tier', {}, h('span.label', {}, 'Tier'), this.tier), h('div.tip.chamfer', {}, h('div.label', {}, "Coach's tip"), this.tip)),
      h('div.col.rows', {}, ...Object.values(this.rows)),
      this.claim,
      this.advance,
    );
  }

  update(v: MachineView, nowMs: number, rankPreview: number | null): void {
    const r = v.results;
    if (!r) return;
    const s = r.summary;
    if (this.shownSeed !== s.seed + s.clutch) {
      this.shownSeed = s.seed + s.clutch;
      this.letters = ['A', 'A', 'A'];
      this.chars.forEach((c) => setText(c, 'A'));
      this.countFrom = 0;
      this.countTarget = s.clutch;
      this.countStart = nowMs;
      setText(this.tier, s.tier.name);
      setText(this.tip, s.tip.text);
      const st = s.stats;
      const weakest = (['flick', 'track', 'hold'] as const).reduce((a, b) => (st[b].sub < st[a].sub ? b : a));
      const lines: Record<DrillKind, string> = {
        flick: `${st.flick.hits}/${st.flick.targets} hits · ${st.flick.meanTimeMs || '—'} ms avg · ${Math.round(st.flick.accuracy * 100)}% accuracy`,
        track: `${Math.round(st.track.percent)}% on target`,
        hold: `${st.hold.hits}/${st.hold.peeks} peeks · ${st.hold.meanReactionMs || '—'} ms reaction · ${st.hold.falseStarts} early`,
      };
      for (const d of ['flick', 'track', 'hold'] as const) {
        const row = this.rows[d];
        setText($(row, '.rv'), String(st[d].sub));
        setText($(row, '.rs'), lines[d]);
        row.classList.toggle('weak', d === weakest && s.tip.drill === d);
        const bar = $(row, '.bar i');
        bar.style.width = '0';
        requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.width = `${st[d].sub / 10}%`)));
      }
    }
    const k = Math.min(1, (nowMs - this.countStart) / 1400);
    const e = 1 - (1 - k) ** 4;
    setText(this.big, String(Math.round(this.countFrom + (this.countTarget - this.countFrom) * e)));
    this.claim.classList.toggle('is-saved', r.saved);
    setText(this.preview, !r.saved && rankPreview ? `You would place #${rankPreview} today` : '');
    const rank = r.rank ?? rankPreview;
    this.rank.innerHTML = r.saved && rank ? `#${rank} today<small>${r.initials ?? ''} · saved on this machine</small>` : '';
    const p = v.phaseDurationMs ? Math.min(1, v.phaseElapsedMs / v.phaseDurationMs) : 0;
    this.advance.style.setProperty('--p', p.toFixed(3));
  }

  setQr(svg: string | null): void {
    this.qr.innerHTML = svg ?? '';
  }

  private bumpLetter(i: number, step: number): void {
    this.act.ui();
    this.letters[i] = cycleLetter(this.letters[i] ?? 'A', step);
    const c = this.chars[i]!;
    c.textContent = this.letters[i]!;
    c.classList.remove('flip');
    void c.offsetWidth;
    c.classList.add('flip');
  }
}

export const ALPHABET = INITIALS_ALPHABET;

// ── staff ─────────────────────────────────────────────────
export interface StaffActions {
  resetBoard(): void;
  hardReset(): void;
  openBoard(): void;
  togglePerf(): boolean;
  toggleMute(): boolean;
  exportBoard(): void;
  reload(params: string): void;
}

export class StaffPanel {
  readonly el: HTMLElement;
  private readonly meta = h('div.meta');
  private armed = 0;

  constructor(a: StaffActions) {
    const btn = (label: string, fn: (b: HTMLButtonElement) => void, id: string) => {
      const b = h<'button'>('button', { 'data-testid': id }, label);
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        fn(b);
      });
      return b;
    };
    this.el = h(
      'div.staff',
      { 'data-testid': 'staff' },
      h('h3', {}, 'Staff menu'),
      h('div.label', {}, 'Ctrl + Shift + S to close'),
      btn('Open leaderboard window (2nd screen)', () => a.openBoard(), 'staff-board'),
      btn(
        "Reset today's leaderboard",
        (b) => {
          if (Date.now() - this.armed < 3000) {
            a.resetBoard();
            b.textContent = "Reset today's leaderboard";
            this.armed = 0;
          } else {
            this.armed = Date.now();
            b.textContent = 'Click again to confirm reset';
          }
        },
        'staff-reset',
      ),
      btn('End current run now', () => a.hardReset(), 'staff-hard'),
      btn('Frame-time overlay: off', (b) => (b.textContent = `Frame-time overlay: ${a.togglePerf() ? 'on' : 'off'}`), 'staff-perf'),
      btn('Sound: on', (b) => (b.textContent = `Sound: ${a.toggleMute() ? 'off' : 'on'}`), 'staff-mute'),
      btn("Export today's scores (JSON)", () => a.exportBoard(), 'staff-export'),
      btn('Quick mode (6-second drills)', () => a.reload('quick=1'), 'staff-quick'),
      btn('Bigger targets (accessibility)', () => a.reload('big=1'), 'staff-big'),
      btn('Normal mode', () => a.reload(''), 'staff-normal'),
      this.meta,
    );
  }

  get open(): boolean {
    return this.el.classList.contains('open');
  }
  toggle(): void {
    this.el.classList.toggle('open');
  }
  setMeta(text: string): void {
    setText(this.meta, text);
  }
}

export class Toast {
  readonly el = h('div.toast', { role: 'status' });
  private t = 0;
  show(text: string): void {
    setText(this.el, text);
    this.el.classList.add('show');
    clearTimeout(this.t);
    this.t = window.setTimeout(() => this.el.classList.remove('show'), 2600);
  }
}

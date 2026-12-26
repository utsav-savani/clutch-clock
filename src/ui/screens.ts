import type { Entry } from '../domain/leaderboard';
import type { MachineView } from '../domain/machine';
import type { DrillKind } from '../domain/results';
import { cycleLetter, INITIALS_ALPHABET } from '../domain/initials';
import { $, fmtClock, h, setText } from './dom';
import { SponsorView } from './ads';

export interface SkinChoice {
  id: string;
  name: string;
  blurb: string;
  unlockAt: number;
  unlocked: boolean;
  selected: boolean;
  swatch: readonly [string, string, string];
}

export const DRILL_INFO: Record<DrillKind, { n: string; name: string; how: string; skill: string }> = {
  flick: { n: '01', name: 'Flick', how: 'Storm imps pop up. Click each one before its ring runs out. Faster flicks score more.', skill: 'Trains: flick shots, snap and stop' },
  track: { n: '02', name: 'Track', how: 'Hold the mouse button and stay on the swift as it dives and turns.', skill: 'Trains: smooth tracking' },
  hold: { n: '03', name: 'Hold the angle', how: 'Raiders lean out from cover. Wait for the peek, then click. Early clicks cost you.', skill: 'Trains: pre-aim and reaction time' },
};

// ── attract ───────────────────────────────────────────────
export class AttractScreen {
  readonly el: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly now: HTMLElement;
  private readonly demo: HTMLElement;
  private readonly demoLabel: HTMLElement;
  private readonly ghostLine = h('div.ghostline', { 'data-testid': 'ghost-line' });
  private readonly skins = h('div.skins', { 'data-testid': 'skins' });
  readonly sponsor = new SponsorView('attract');
  private shopHandler: () => void = () => undefined;
  private readonly pro = h('div.procard.chamfer', { 'data-testid': 'pro-card', hidden: true });

  constructor() {
    this.list = h<'ol'>('ol.board', { 'data-testid': 'attract-board' });
    this.now = h('span.now');
    this.demoLabel = h('span.label', {}, 'Bot demo');
    this.demo = h('div.demo', { 'data-testid': 'demo' }, h('div.demo-bar', {}, h('span.live', {}, 'Live'), this.demoLabel), h('div.demo-frame'));
    this.el = h(
      'section.screen.attract',
      { 'data-testid': 'attract' },
      h('header.brandbar', {}, h('span.mark', {}, ''), 'CLUTCH CLOCK', h('span.label', {}, 'Booth edition'), this.now, this.sponsor.el),
      h(
        'div.hero',
        {},
        h('div.eyebrow.label', {}, '90 seconds · 3 drills · 1 tip'),
        h('h1.title', { 'aria-label': 'Clutch Clock' }, h('span', {}, 'Clutch'), h('span', { 'data-text': 'Clock' }, 'Clock')),
        h('p.pitch', {}, 'The aim trainer that tells you ', h('em', {}, 'how'), ' you miss.'),
        h('div.cta.chamfer', { 'data-testid': 'cta' }, h('i'), 'Click anywhere to play'),
        this.skins,
      ),
      h('div.side', {}, this.demo, h('aside.today.chamfer', {}, h('div.today-head', {}, h('h2', {}, "Today's top 5"), h('div.label', {}, 'Saved on this machine · no Wi-Fi')), this.ghostLine, this.list), this.pro),
      h(
        'div.ticker',
        {},
        h('div', {}, '✦ FLICK ✦ TRACK ✦ HOLD THE ANGLE ✦ WORKS OFFLINE ✦ SCAN YOUR STATS CARD ✦ ONE TIP THAT MAKES YOU BETTER '.repeat(4)),
      ),
    );
  }

  /**
   * Skin picker. Locked skins say what today's booth needs to score to open them.
   * Buttons never start a run (the game ignores presses that land on a button).
   */
  setSkins(items: readonly SkinChoice[], onPick: (id: string) => void): void {
    this.skins.replaceChildren(
      h('div.skins-head', {}, h('span.label', {}, 'Skins'), h('span.label.dim', {}, 'The whole booth unlocks them together'), this.shopButton()),
      h(
        'div.skins-row',
        {},
        ...items.map((s) => {
          const b = h(
            'button.skin',
            {
              'data-testid': `skin-${s.id}`,
              'aria-pressed': s.selected ? 'true' : 'false',
              disabled: !s.unlocked,
              title: s.unlocked ? s.blurb : `Unlocks when someone scores ${s.unlockAt} today`,
            },
            h('span.sw', { style: `--a:${s.swatch[0]};--b:${s.swatch[1]};--c:${s.swatch[2]}` }),
            h('b', {}, s.name),
            h('small', {}, s.unlocked ? (s.selected ? 'Selected' : 'Tap to wear') : `Unlocks at ${s.unlockAt}`),
          );
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            if (s.unlocked) onPick(s.id);
          });
          return b;
        }),
      ),
    );
  }

  /** Today's real pro clutch, from official match data, with a button to play it. */
  setProClutch(info: { who: string; context: string } | null, onPlay: () => void): void {
    this.pro.hidden = !info;
    if (!info) return;
    const play = h('button.btn.pro-play', { 'data-testid': 'pro-play' }, 'Play it');
    play.addEventListener('click', (e) => {
      e.stopPropagation();
      onPlay();
    });
    this.pro.replaceChildren(
      h('div.pro-text', {}, h('span.label', {}, 'Real Clutch · from real pro match data'), h('b', {}, `Can you match ${info.who}?`), h('small', {}, info.context)),
      play,
    );
  }

  onShop(fn: () => void): void {
    this.shopHandler = fn;
  }

  private shopButton(): HTMLElement {
    const b = h('button.shop-open', { 'data-testid': 'shop-open' }, 'Shop');
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.shopHandler();
    });
    return b;
  }

  setGhost(g: { initials: string; score: number } | null): void {
    setText(this.ghostLine, g ? `Today's course: race ${g.initials}'s ghost (${g.score})` : "Today's course: no ghost yet. Set the time to beat.");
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
  return h('section.screen.intro', { 'data-testid': 'intro' }, h('div.hint', {}, 'Click the cloud', h('small', {}, 'That is the whole tutorial')));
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
  private readonly race = h('div.race.chamfer', { 'data-testid': 'race' }, h('span.label'), h('b'), h('i'));
  private lastClock = '';

  constructor() {
    this.segs = (['flick', 'track', 'hold'] as const).map((d) => h('div.seg', {}, h('span.label', {}, DRILL_INFO[d].name), h('i')));
    this.el = h('section.screen.hud', { 'data-testid': 'hud' }, this.tag, this.clock, h('div.stats', {}, this.s1, this.s2), this.race, h('div.segments', {}, ...this.segs), this.call);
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
    this.updateRace(v);
    const order = ['flick', 'track', 'hold'];
    this.segs.forEach((s, i) => {
      const idx = order.indexOf(v.drill as string);
      const playing = v.phase !== 'brief';
      const p = i < idx ? 1 : i === idx && playing && v.phaseDurationMs ? v.phaseElapsedMs / v.phaseDurationMs : 0;
      s.style.setProperty('--p', Math.min(1, p).toFixed(3));
      s.classList.toggle('on', i === idx);
    });
  }

  /** "vs ghost" chip: who is ahead on today's course right now. */
  private updateRace(v: MachineView): void {
    const g = v.ghost;
    this.race.classList.toggle('on', !!g && v.phase !== 'brief');
    if (!g) return;
    setText(this.race.firstElementChild!, `vs ghost ${g.initials} · ${g.score}`);
    let diff = 0;
    let text = '';
    if (v.drill === 'flick') {
      diff = v.hud.hits - g.hits;
      text = diff === 0 ? 'Level' : `${diff > 0 ? '+' : ''}${diff} hits`;
    } else if (v.drill === 'track') {
      diff = Math.round(v.hud.trackPct - g.trackPct);
      text = diff === 0 ? 'Level' : `${diff > 0 ? '+' : ''}${diff}%`;
    } else {
      diff = v.hud.hits - g.hits;
      text = diff === 0 ? 'Level' : `${diff > 0 ? '+' : ''}${diff} peeks`;
    }
    setText(this.race.children[1]!, text);
    this.race.dataset.lead = diff > 0 ? 'ahead' : diff < 0 ? 'behind' : 'level';
    setText(this.race.lastElementChild!, diff > 0 ? 'You lead' : diff < 0 ? 'Ghost leads' : '');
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
  /** A letter of the initials changed. */
  picking(): void;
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
  readonly sponsor = new SponsorView('results');
  private readonly chars: HTMLElement[] = [];
  private letters = ['A', 'A', 'A'];
  private readonly rank = h('div.rank', { 'data-testid': 'rank' });
  private readonly pb = h('div.pb', { 'data-testid': 'pb' });
  private readonly preview = h('div.preview', { 'data-testid': 'rank-preview' });
  private readonly verdict = h('div.verdict', { 'data-testid': 'verdict' });
  readonly missCanvas = h<'canvas'>('canvas.miss-canvas', { width: 640, height: 300, 'data-testid': 'miss-replay' });
  private readonly missLabel = h('div.miss-label');
  private readonly missBox = h('div.miss.chamfer', {}, h('div.miss-head', {}, h('span.label', {}, 'Your worst flick · slow motion'), this.missLabel), this.missCanvas);
  private ghostRef: { initials: string; score: number } | null = null;
  private missStart = 0;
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
      h('div.saved', {}, this.rank, this.pb, h('div.qr', {}, this.qr, h('p', {}, 'Scan to keep your stats card. It opens on your phone, no booth Wi-Fi needed.')), next),
    );
    this.el = h(
      'section.screen.results',
      { 'data-testid': 'results' },
      h('div.col', {}, h('div.label', {}, 'Clutch score'), this.big, h('div.tier', {}, h('span.label', {}, 'Tier'), this.tier), this.verdict, h('div.tip.chamfer', {}, h('div.label', {}, "Coach's tip"), this.tip)),
      h('div.col.rows', {}, ...Object.values(this.rows), this.missBox),
      h('div.rightcol', {}, this.claim, this.sponsor.el),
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
      this.missStart = nowMs;
      const g = this.ghostRef;
      setText(this.verdict, g ? (s.clutch > g.score ? `You beat ${g.initials}'s ghost by ${s.clutch - g.score}` : s.clutch === g.score ? `Dead level with ${g.initials}'s ghost` : `${g.initials}'s ghost wins by ${g.score - s.clutch}`) : 'No ghost yet today: your run can become it');
      this.verdict.dataset.win = g && s.clutch > g.score ? '1' : '0';
      this.missBox.style.display = s.miss ? '' : 'none';
      if (s.miss) {
        const a = Math.round(s.miss.along);
        {
          const off = Math.round(Math.hypot(s.miss.along, s.miss.lateral));
          setText(this.missLabel, a > 6 ? `Overshot by ${a}` : a < -6 ? `Stopped ${-a} short` : off >= 3 ? `Off by ${off} sideways` : 'Dead on, even your worst');
        }
      }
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

  /** "New personal best" when the saved initials scored lower earlier today. */
  setPersonalBest(pb: { previous: number; gain: number } | null): void {
    setText(this.pb, pb ? `New personal best: +${pb.gain} on your ${pb.previous} from earlier today` : '');
  }

  /** The ghost this run raced (captured during play, before a save can replace it). */
  setGhostRef(g: { initials: string; score: number } | null): void {
    this.ghostRef = g;
  }

  missStartedAt(): number {
    return this.missStart;
  }

  setQr(svg: string | null): void {
    this.qr.innerHTML = svg ?? '';
  }

  private bumpLetter(i: number, step: number): void {
    this.act.ui();
    this.act.picking();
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
  /** Returns true when colour-blind colours are now on. */
  toggleColourBlind(): boolean;
  colourBlind(): boolean;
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
      btn(
        `Colour-blind colours: ${a.colourBlind() ? 'on' : 'off'}`,
        (b) => (b.textContent = `Colour-blind colours: ${a.toggleColourBlind() ? 'on' : 'off'}`),
        'staff-cvd',
      ),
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

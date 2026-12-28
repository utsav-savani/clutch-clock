import { vi } from 'vitest';
import { Autoplay } from '../../src/app/autoplay';
import { GameController } from '../../src/app/controller';
import { FakeClock, MemoryBus, MemoryStore } from '../../src/app/testing';
import { defaultConfig } from '../../src/domain/config';
import type { DrillEvent } from '../../src/domain/drills/types';
import { GameMachine } from '../../src/domain/machine';
import type { Effect } from '../../src/domain/machine';
import { REAL_CLUTCH_DEFAULTS, RealClutchRun } from '../../src/domain/realClutch';
import type { ProClutch } from '../../src/domain/realClutch';
import { qrSvg } from '../../src/infra/qr';
import { Director } from '../../src/ui/director';
import type { DirectorDeps } from '../../src/ui/director';
import { COLORS } from '../../src/ui/render/arena';

const pos = { x: 400, y: 450 };
const hit = (timeMs = 200, quality = 0.9): DrillEvent => ({ type: 'hit', id: 1, pos, timeMs, quality });
const fx = (event: DrillEvent, drill: Extract<Effect, { type: 'fx' }>['drill'] = 'flick', ghost = false): Effect => ({ type: 'fx', drill, event, ghost });

function setup() {
  const controller = new GameController({
    config: defaultConfig,
    store: new MemoryStore(),
    clock: new FakeClock(Date.parse('2027-01-10T06:30:00Z'), 330),
    bus: new MemoryBus(),
    seed: () => 21,
    cardBaseUrl: 'https://cc.example/card.html',
  });
  const view = controller.view();
  vi.spyOn(controller, 'view').mockReturnValue(view);
  const ghost = { initials: 'ACE', score: 600 };
  vi.spyOn(controller, 'ghostInfo').mockReturnValue(ghost);
  const d = {
    controller,
    synth: { play: vi.fn(), setHum: vi.fn() },
    arena: { kick: vi.fn(), fx: { burst: vi.fn(), ring: vi.fn(), popup: vi.fn(), clear: vi.fn() } },
    sky: { flash: 0 },
    hud: { callout: vi.fn() },
    brief: { reset: vi.fn() },
    attract: { setBoard: vi.fn(), setGhost: vi.fn() },
    results: { setQr: vi.fn() },
    toast: { show: vi.fn() },
    rcScreen: { showResult: vi.fn() },
    resetDemo: vi.fn(),
    skins: { knownBest: vi.fn(() => 0), apply: vi.fn() },
  } satisfies DirectorDeps;
  return { d, director: new Director(d), view, ghost };
}

let saved: Extract<Effect, { type: 'saveEntry' }>;
beforeAll(() => {
  const machine = new GameMachine(defaultConfig, () => 21);
  const bot = new Autoplay({ reactionMs: 300, jitter: 4, seed: 1 });
  machine.dispatch({ type: 'down', pos });
  for (let i = 0; i < 20000 && machine.phase !== 'results'; i++) {
    for (const e of bot.act(machine.view(), 16)) machine.dispatch(e);
    machine.dispatch({ type: 'tick', dtMs: 16 });
  }
  const summary = machine.view().results!.summary;
  saved = { type: 'saveEntry', entry: { initials: 'ACE', score: summary.clutch, summary } };
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Director: gameplay feedback', () => {
  it('renders hit feedback, pans the sound and caps the sky flash', () => {
    const { d, director } = setup();
    d.sky.flash = 0.7;
    director.handle([fx(hit(299.6, 0.6))], true);
    expect(d.arena.fx.burst.mock.calls).toEqual([
      [400, 450, 16, COLORS.signal2],
      [400, 450, 8, COLORS.signal, 420],
    ]);
    expect(d.arena.fx.ring).toHaveBeenCalledExactlyOnceWith(400, 450, 30, 140, COLORS.cream, 0.35, 5);
    expect(d.arena.fx.popup).toHaveBeenCalledExactlyOnceWith(400, 410, '300ms', COLORS.signal2, 40);
    expect(d.arena.kick).toHaveBeenCalledExactlyOnceWith(3);
    expect(d.sky.flash).toBe(1);
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith('hit', -0.5, 0.8);
  });

  it.each([
    ['flick', 379.9, true], ['flick', 380, false],
    ['hold', 259.9, true], ['hold', 260, false],
    ['intro', 379.9, true], ['intro', 380, false],
    ['track', 379.9, true], ['track', 380, false],
  ] as const)('keeps the %s fast-hit threshold at %sms (fast=%s)', (drill, time, fast) => {
    const { d, director } = setup();
    director.handle([fx(hit(time), drill)], true);
    expect(d.arena.fx.burst).toHaveBeenNthCalledWith(1, 400, 450, drill === 'intro' ? 36 : 16, fast ? COLORS.signal2 : COLORS.cream);
    expect(d.arena.fx.ring).toHaveBeenCalledExactlyOnceWith(400, 450, 30, fast ? 140 : 100, COLORS.cream, 0.35, 5);
    expect(d.arena.kick).toHaveBeenCalledExactlyOnceWith(drill === 'intro' ? 8 : 3);
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith(fast ? 'perfect' : 'hit', -0.5, 1);
    if (drill === 'intro') expect(d.arena.fx.popup).not.toHaveBeenCalled();
    else expect(d.arena.fx.popup).toHaveBeenCalledExactlyOnceWith(400, 410, `${Math.round(time)}ms`, fast ? COLORS.signal2 : COLORS.cream, fast ? 40 : 32);
    expect(d.sky.flash).toBe(0.6);
  });

  it.each([[0.75, 'hit'], [0.751, 'perfect']] as const)('requires quality above 0.75 for a perfect sound (%s)', (quality, sound) => {
    const { d, director } = setup();
    director.handle([fx(hit(200, quality))], true);
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith(sound, -0.5, quality + 0.2);
  });

  it.each([249.9, 250])('only calls out hold reactions strictly below 250ms (%s)', (time) => {
    const { d, director } = setup();
    director.handle([fx(hit(time), 'hold')], true);
    expect(d.hud.callout.mock.calls).toEqual(time < 250 ? [['Clutch!']] : []);
  });

  it.each([0, 4, 5, 6, 10, 11, 20, 30, 31])('calls out only the existing flick streak milestones (%s)', (streak) => {
    const { d, director, view } = setup();
    view.hud.streak = streak;
    director.handle([fx(hit())], true);
    expect(d.hud.callout.mock.calls).toEqual([5, 10, 20, 30].includes(streak) ? [[`×${streak} streak`]] : []);
  });

  it('does not announce flick streaks for other drills', () => {
    const { d, director, view } = setup();
    view.hud.streak = 5;
    director.handle([fx(hit(300), 'hold'), fx(hit(), 'track'), fx(hit(), 'intro')], true);
    expect(d.hud.callout).not.toHaveBeenCalled();
  });

  it('renders miss, expiry and false-start feedback in order', () => {
    const { d, director } = setup();
    director.handle([fx({ type: 'miss', pos }), fx({ type: 'expire', id: 1, pos }), fx({ type: 'falseStart', pos })], true);
    expect(d.arena.fx.ring.mock.calls).toEqual([
      [400, 450, 4, 26, COLORS.bad, 0.3, 3],
      [400, 450, 38, 12, COLORS.bad, 0.3, 4],
    ]);
    expect(d.arena.fx.popup.mock.calls).toEqual([
      [400, 420, 'TOO SLOW', COLORS.bad, 26],
      [400, 420, 'TOO EARLY', COLORS.bad, 34],
    ]);
    expect(d.arena.kick).toHaveBeenCalledExactlyOnceWith(5);
    expect(d.synth.play.mock.calls).toEqual([['miss', -0.5], ['expire', -0.5], ['falseStart', -0.5]]);
  });

  it('plays peek only for hold spawns, toggles the tracking hum and plays countdowns', () => {
    const { d, director } = setup();
    director.handle([
      fx({ type: 'spawn', id: 1, pos }, 'flick'),
      fx({ type: 'spawn', id: 1, pos }, 'hold'),
      fx({ type: 'engage' }, 'track'), fx({ type: 'disengage' }, 'track'),
      { type: 'countdown', secondsLeft: 3 },
    ], true);
    expect(d.synth.play.mock.calls).toEqual([['peek', -0.5], ['countdown']]);
    expect(d.synth.setHum.mock.calls).toEqual([[true], [false]]);
    expect(d.arena.fx.burst).not.toHaveBeenCalled();
  });

  it('shows only a pale ring for ghost hits and ignores all other ghost feedback', () => {
    const { d, director, view } = setup();
    view.hud.streak = 5;
    director.handle([
      fx(hit(), 'flick', true), fx({ type: 'miss', pos }, 'flick', true),
      fx({ type: 'expire', id: 1, pos }, 'flick', true), fx({ type: 'falseStart', pos }, 'hold', true),
      fx({ type: 'spawn', id: 1, pos }, 'hold', true), fx({ type: 'engage' }, 'track', true),
      fx({ type: 'disengage' }, 'track', true),
    ], true);
    expect(d.arena.fx.ring).toHaveBeenCalledExactlyOnceWith(400, 450, 20, 60, '#BFE3FF', 0.35, 3);
    expect(d.arena.fx.burst).not.toHaveBeenCalled();
    expect(d.arena.fx.popup).not.toHaveBeenCalled();
    expect(d.arena.kick).not.toHaveBeenCalled();
    expect(d.sky.flash).toBe(0);
    expect(d.synth.play).not.toHaveBeenCalled();
    expect(d.synth.setHum).not.toHaveBeenCalled();
    expect(d.hud.callout).not.toHaveBeenCalled();
  });

  it('continues handling player effects after a ghost effect', () => {
    const { d, director } = setup();
    director.handle([fx(hit(), 'flick', true), fx(hit())], true);
    expect(d.arena.fx.ring).toHaveBeenCalledTimes(2);
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith('perfect', -0.5, 1);
  });

  it('keeps demo visuals but suppresses sounds, callouts, phase UI and save UI', () => {
    const { d, director, view } = setup();
    view.hud.streak = 5;
    director.handle([
      fx(hit()), fx(hit(), 'hold'), fx({ type: 'miss', pos }), fx({ type: 'expire', id: 1, pos }),
      fx({ type: 'falseStart', pos }), fx({ type: 'spawn', id: 1, pos }, 'hold'),
      fx({ type: 'engage' }, 'track'), fx({ type: 'disengage' }, 'track'),
      { type: 'countdown', secondsLeft: 1 },
      { type: 'phase', from: 'intro', to: 'brief' }, { type: 'phase', from: 'brief', to: 'flick' },
      { type: 'phase', from: 'track', to: 'results' }, { type: 'phase', from: 'results', to: 'attract' },
      { type: 'phase', from: 'attract', to: 'intro' }, saved,
    ], false);
    expect(d.arena.fx.burst).toHaveBeenCalledTimes(4);
    expect(d.arena.fx.ring).toHaveBeenCalledTimes(4);
    expect(d.arena.fx.popup).toHaveBeenCalledTimes(4);
    expect(d.arena.kick.mock.calls).toEqual([[3], [3], [5]]);
    expect(d.sky.flash).toBe(1);
    expect(d.synth.play).not.toHaveBeenCalled();
    expect(d.synth.setHum).not.toHaveBeenCalled();
    expect(d.hud.callout).not.toHaveBeenCalled();
    expect(d.brief.reset).not.toHaveBeenCalled();
    expect(d.arena.fx.clear).not.toHaveBeenCalled();
    expect(d.resetDemo).not.toHaveBeenCalled();
    expect(d.attract.setBoard).not.toHaveBeenCalled();
    expect(d.attract.setGhost).not.toHaveBeenCalled();
    expect(d.results.setQr).not.toHaveBeenCalled();
    expect(d.skins.apply).not.toHaveBeenCalled();
    expect(d.toast.show).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Director: phase and saved-score feedback', () => {
  it('resets briefs and plays the brief cue', () => {
    const { d, director } = setup();
    director.handle([{ type: 'phase', from: 'intro', to: 'brief' }], true);
    expect(d.brief.reset).toHaveBeenCalledOnce();
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith('brief');
  });

  it.each(['flick', 'track', 'hold'] as const)('plays go on entering %s', (to) => {
    const { d, director } = setup();
    director.handle([{ type: 'phase', from: 'brief', to }], true);
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith('go');
  });

  it.each(['flick', 'track', 'hold'] as const)('buzzes on leaving %s for a brief', (from) => {
    const { d, director } = setup();
    director.handle([{ type: 'phase', from, to: 'brief' }], true);
    expect(d.synth.play.mock.calls).toEqual([['brief'], ['buzzer']]);
    expect(d.arena.kick).toHaveBeenCalledExactlyOnceWith(6);
    expect(d.synth.setHum.mock.calls).toEqual(from === 'track' ? [[false]] : []);
  });

  it('delays the results cue by exactly 350ms', () => {
    const { d, director } = setup();
    director.handle([{ type: 'phase', from: 'hold', to: 'results' }], true);
    expect(d.synth.play.mock.calls).toEqual([['buzzer']]);
    vi.advanceTimersByTime(349);
    expect(d.synth.play.mock.calls).toEqual([['buzzer']]);
    vi.advanceTimersByTime(1);
    expect(d.synth.play.mock.calls).toEqual([['buzzer'], ['results']]);
  });

  it.each(['flick', 'track', 'hold', 'results'] as const)('refreshes attract mode without a buzzer when leaving %s', (from) => {
    const { d, director, ghost } = setup();
    for (let i = 0; i < 6; i++) d.controller.boards.save(`A${i}A`, 100 + i);
    director.handle([{ type: 'phase', from, to: 'attract' }], true);
    expect(d.synth.play).not.toHaveBeenCalled();
    expect(d.synth.setHum).toHaveBeenCalledWith(false);
    expect(d.attract.setBoard).toHaveBeenCalledExactlyOnceWith(d.controller.leaderboard().top(5));
    expect(d.attract.setGhost).toHaveBeenCalledExactlyOnceWith(ghost);
    expect(d.results.setQr).toHaveBeenCalledExactlyOnceWith(null);
    expect(d.arena.fx.clear).toHaveBeenCalledOnce();
    expect(d.arena.kick).not.toHaveBeenCalled();
    expect(d.resetDemo).toHaveBeenCalledOnce();
  });

  it('clears particles when entering intro', () => {
    const { d, director } = setup();
    director.handle([{ type: 'phase', from: 'attract', to: 'intro' }], true);
    expect(d.arena.fx.clear).toHaveBeenCalledOnce();
    expect(d.resetDemo).not.toHaveBeenCalled();
  });

  it('updates QR, board and skins once per saved batch, detecting unlocks before applying skins', () => {
    const { d, director, ghost } = setup();
    d.controller.boards.save('ACE', 600);
    const link = 'https://cc.example/card.html#test';
    vi.spyOn(d.controller, 'cardLink').mockReturnValue(link);
    d.skins.apply.mockImplementation(() => { d.skins.knownBest.mockReturnValue(600); });
    director.handle([saved, saved], true);
    expect(d.results.setQr).toHaveBeenCalledExactlyOnceWith(qrSvg(link));
    expect(d.attract.setBoard).toHaveBeenCalledExactlyOnceWith(d.controller.leaderboard().top(5));
    expect(d.attract.setGhost).toHaveBeenCalledExactlyOnceWith(ghost);
    expect(d.skins.apply).toHaveBeenCalledOnce();
    expect(d.toast.show).toHaveBeenCalledExactlyOnceWith('New skin for everyone today: Sunset Storm, Neon Night');
  });

  it('clears a missing card link and does not announce already-unlocked skins', () => {
    const { d, director } = setup();
    d.controller.boards.save('ACE', 600);
    d.skins.knownBest.mockReturnValue(600);
    director.handle([saved], true);
    expect(d.results.setQr).toHaveBeenCalledExactlyOnceWith(null);
    expect(d.skins.apply).toHaveBeenCalledOnce();
    expect(d.toast.show).not.toHaveBeenCalled();
  });

  it('handles an empty leaderboard when refreshing saved-score feedback', () => {
    const { d, director } = setup();
    director.handle([saved], true);
    expect(d.attract.setBoard).toHaveBeenCalledExactlyOnceWith([]);
    expect(d.skins.apply).toHaveBeenCalledOnce();
    expect(d.toast.show).not.toHaveBeenCalled();
  });

  it('ignores empty batches and effects handled by the application layer', () => {
    const { d, director } = setup();
    director.handle([], true);
    director.handle([{ type: 'runComplete', summary: saved.entry.summary }, { type: 'abandoned', phase: 'hold' }], true);
    expect(d.synth.play).not.toHaveBeenCalled();
    expect(d.results.setQr).not.toHaveBeenCalled();
    expect(d.attract.setBoard).not.toHaveBeenCalled();
    expect(d.skins.apply).not.toHaveBeenCalled();
  });
});

const clutch: ProClutch = {
  id: 'test', player: 'Pro', team: 'C9', opponent: 'Opp', event: 'Event', stage: 'Final',
  date: '2026-01-01', map: 'Map', round: 1, vs: 1,
  kills: [{ atMs: 550, bearingDeg: 0, distanceM: 10, victim: 'Enemy' }],
};
const session = () => ({ run: new RealClutchRun(clutch, { ...REAL_CLUTCH_DEFAULTS, leadInMs: 0 }), doneAt: null as number | null });

describe('Director: Real Clutch feedback', () => {
  it('pans enemy appearances and misses to the arena edges', () => {
    const { d, director } = setup();
    director.realClutch([{ type: 'appear', id: 1, pos: { x: 0, y: 450 } }, { type: 'miss', pos: { x: 1600, y: 450 } }], 100, session());
    expect(d.synth.play.mock.calls).toEqual([['peek', -1], ['miss', 1]]);
  });

  it.each([[-123, '−0.12s', true], [0, '−0.00s', true], [250, '+0.25s', false]] as const)('compares kill timing to the pro (%sms)', (deltaMs, text, fast) => {
    const { d, director } = setup();
    director.realClutch([{ type: 'kill', id: 1, pos, deltaMs }], 100, session());
    expect(d.synth.play).toHaveBeenCalledExactlyOnceWith(fast ? 'perfect' : 'hit', -0.5);
    expect(d.arena.fx.burst).toHaveBeenCalledExactlyOnceWith(400, 450, 18, fast ? COLORS.signal2 : COLORS.cream);
    expect(d.arena.fx.ring).toHaveBeenCalledExactlyOnceWith(400, 450, 30, 120, COLORS.cream, 0.35, 5);
    expect(d.arena.fx.popup).toHaveBeenCalledExactlyOnceWith(400, 400, text, fast ? COLORS.good : COLORS.bad, 40);
    expect(d.arena.kick).toHaveBeenCalledExactlyOnceWith(4);
  });

  it.each(['lost', 'clutched', 'outclutched'] as const)('shows the %s result and records the end time', (outcome) => {
    const { d, director } = setup();
    const rc = session();
    const evs = rc.run.tick(outcome === 'lost' ? 10000 : outcome === 'clutched' ? 800 : 0);
    if (outcome !== 'lost') evs.push(...rc.run.down(rc.run.view().enemies[0]!.pos));
    expect(rc.run.result()!.outcome).toBe(outcome);
    director.realClutch(evs, 12345, rc);
    expect(rc.doneAt).toBe(12345);
    expect(d.synth.play).toHaveBeenLastCalledWith(outcome === 'lost' ? 'buzzer' : 'results');
    expect(d.rcScreen.showResult).toHaveBeenCalledExactlyOnceWith(clutch, rc.run.result());
  });

  it('ignores Real Clutch effects without an active run', () => {
    const { d, director } = setup();
    director.realClutch([{ type: 'kill', id: 1, pos, deltaMs: 0 }, { type: 'end', outcome: 'lost' }], 100, null);
    expect(d.synth.play).not.toHaveBeenCalled();
    expect(d.arena.fx.burst).not.toHaveBeenCalled();
    expect(d.rcScreen.showResult).not.toHaveBeenCalled();
  });
});
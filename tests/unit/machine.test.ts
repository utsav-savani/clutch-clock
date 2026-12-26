import { GameMachine } from '../../src/domain/machine';
import type { Effect, MachineEvent } from '../../src/domain/machine';
import { defaultConfig, ARENA, withOverrides } from '../../src/domain/config';
import { vec } from '../../src/domain/math';
import { Autoplay } from '../../src/app/autoplay';

const center = vec(ARENA.width / 2, ARENA.height / 2);

function harness(seed = 11) {
  const m = new GameMachine(defaultConfig, () => seed);
  const effects: Effect[] = [];
  const send = (e: MachineEvent) => {
    const out = m.dispatch(e);
    effects.push(...out);
    return out;
  };
  const tick = (ms: number, step = 16) => {
    for (let t = 0; t < ms; t += step) send({ type: 'tick', dtMs: Math.min(step, ms - t) });
  };
  return { m, effects, send, tick };
}

/** Plays one whole run with a bot until the results screen. */
function playRun(h: ReturnType<typeof harness>, skill: 'pro' | 'afk-mover' = 'pro') {
  const bot = new Autoplay(skill === 'pro' ? { reactionMs: 260, jitter: 0 } : { reactionMs: 0, jitter: 0, passive: true });
  h.send({ type: 'down', pos: center });
  expect(h.m.phase).toBe('intro');
  let guard = 0;
  while (h.m.phase !== 'results' && guard++ < 20000) {
    for (const ev of bot.act(h.m.view(), 16)) h.send(ev);
    h.send({ type: 'tick', dtMs: 16 });
  }
  expect(h.m.phase).toBe('results');
}

describe('GameMachine: the booth loop', () => {
  it('starts in attract mode and any click opens the intro target at the centre', () => {
    const h = harness();
    expect(h.m.phase).toBe('attract');
    h.send({ type: 'down', pos: vec(10, 10) });
    expect(h.m.phase).toBe('intro');
    const t = h.m.view().targets;
    expect(t).toHaveLength(1);
    expect(t[0]!.kind).toBe('intro');
    expect(t[0]!.pos).toEqual(center);
  });

  it('clicking the intro target shows the first drill card, then starts the flick drill', () => {
    const h = harness();
    h.send({ type: 'down', pos: center });
    h.send({ type: 'down', pos: vec(50, 50) }); // miss: stays in intro
    expect(h.m.phase).toBe('intro');
    h.send({ type: 'down', pos: center });
    expect(h.m.phase).toBe('brief');
    expect(h.m.view().drill).toBe('flick');
    h.tick(defaultConfig.timing.briefMs + 20);
    expect(h.m.phase).toBe('flick');
  });

  it('runs flick -> track -> hold -> results and reports the run exactly once', () => {
    const h = harness();
    playRun(h);
    const order = h.effects.filter((e) => e.type === 'phase').map((e) => (e as Extract<Effect, { type: 'phase' }>).to);
    expect(order).toEqual(['intro', 'brief', 'flick', 'brief', 'track', 'brief', 'hold', 'results']);
    const done = h.effects.filter((e) => e.type === 'runComplete');
    expect(done).toHaveLength(1);
    const res = h.m.view().results!;
    expect(res.summary.clutch).toBeGreaterThan(500);
    expect(res.summary.tip.text.length).toBeGreaterThan(0);
    expect(res.summary.tier.name.length).toBeGreaterThan(0);
  });

  it('saves the entry once when initials are confirmed, then returns to attract', () => {
    const h = harness();
    playRun(h);
    h.send({ type: 'initials', initials: 'utz' });
    h.send({ type: 'initials', initials: 'XXX' }); // double-click: ignored
    const saves = h.effects.filter((e) => e.type === 'saveEntry') as Extract<Effect, { type: 'saveEntry' }>[];
    expect(saves).toHaveLength(1);
    expect(saves[0]!.entry.initials).toBe('UTZ');
    h.send({ type: 'rank', rank: 3 });
    expect(h.m.view().results!.rank).toBe(3);
    h.tick(defaultConfig.timing.afterSaveMs + 50);
    expect(h.m.phase).toBe('attract');
  });

  it('auto-saves with ??? if the player walks away from the results screen', () => {
    const h = harness();
    playRun(h);
    h.tick(defaultConfig.timing.idleMs + 50);
    const saves = h.effects.filter((e) => e.type === 'saveEntry') as Extract<Effect, { type: 'saveEntry' }>[];
    expect(saves).toHaveLength(1);
    expect(saves[0]!.entry.initials).toBe('???');
    h.tick(defaultConfig.timing.afterSaveMs + 50);
    expect(h.m.phase).toBe('attract');
  });

  it('abandons a run when nobody touches the mouse mid-drill, without saving anything', () => {
    const h = harness();
    h.send({ type: 'down', pos: center });
    h.send({ type: 'down', pos: center });
    h.tick(defaultConfig.timing.briefMs + defaultConfig.timing.drillIdleMs + 100);
    expect(h.m.phase).toBe('attract');
    expect(h.effects.some((e) => e.type === 'abandoned')).toBe(true);
    expect(h.effects.some((e) => e.type === 'runComplete' || e.type === 'saveEntry')).toBe(false);
  });

  it('abandons even when each drill is shorter than the idle limit (quick mode): idle time carries across drills', () => {
    const quick = withOverrides(defaultConfig, { flick: { durationMs: 6000 }, track: { durationMs: 6000 }, hold: { durationMs: 6000 }, timing: { briefMs: 900 } });
    const m = new GameMachine(quick, () => 1);
    const out: Effect[] = [];
    m.dispatch({ type: 'down', pos: center });
    m.dispatch({ type: 'down', pos: center });
    for (let t = 0; t < 40_000 && m.phase !== 'attract'; t += 16) out.push(...m.dispatch({ type: 'tick', dtMs: 16 }));
    expect(m.phase).toBe('attract');
    expect(out.some((e) => e.type === 'abandoned')).toBe(true);
    expect(out.some((e) => e.type === 'runComplete' || e.type === 'saveEntry')).toBe(false);
  });

  it('returns to attract when the intro sits idle', () => {
    const h = harness();
    h.send({ type: 'down', pos: center });
    h.tick(defaultConfig.timing.idleMs + 50);
    expect(h.m.phase).toBe('attract');
  });

  it('staff hard reset goes to attract from anywhere, mid-drill included', () => {
    const h = harness();
    h.send({ type: 'down', pos: center });
    h.send({ type: 'down', pos: center });
    h.tick(defaultConfig.timing.briefMs + 500);
    expect(h.m.phase).toBe('flick');
    h.send({ type: 'staffReset' });
    expect(h.m.phase).toBe('attract');
    expect(h.m.view().targets).toHaveLength(0);
  });

  it('player 2 starts with zero state from player 1', () => {
    const h = harness();
    playRun(h, 'pro');
    const first = h.m.view().results!.summary;
    h.send({ type: 'initials', initials: 'ONE' });
    h.tick(defaultConfig.timing.afterSaveMs + 50);
    expect(h.m.phase).toBe('attract');
    playRun(h, 'afk-mover');
    const second = h.m.view().results!.summary;
    expect(first.stats.flick.hits).toBeGreaterThan(0);
    expect(second.stats.flick.hits).toBe(0);
    expect(second.stats.hold.hits).toBe(0);
    expect(second.clutch).toBeLessThan(first.clutch);
  });

  it('does not save "???" over a player who is still picking initials', () => {
    const h = harness();
    playRun(h);
    const t = defaultConfig.timing;
    // Slowly picking letters for longer than the results window, one tap every 2 s
    for (let ms = 0; ms < t.resultsMs * 2; ms += 2000) {
      h.send({ type: 'picking' });
      h.tick(2000, 50);
    }
    expect(h.m.phase).toBe('results');
    expect(h.m.view().results!.saved).toBe(false);
    h.send({ type: 'initials', initials: 'UTS' });
    expect(h.effects.some((e) => e.type === 'saveEntry' && e.entry.initials === 'UTS')).toBe(true);
  });

  it('still saves "???" when a picker walks away', () => {
    const h = harness();
    playRun(h);
    h.send({ type: 'picking' });
    h.tick(defaultConfig.timing.idleMs + 100, 50);
    expect(h.m.view().results!.saved).toBe(true);
  });

  it('is deterministic for the same seed', () => {
    const a = harness(5);
    const b = harness(5);
    playRun(a);
    playRun(b);
    expect(a.m.view().results!.summary.clutch).toBe(b.m.view().results!.summary.clutch);
  });

  it('keeps a full session (drills, cards, results) under three minutes', () => {
    const t = defaultConfig.timing;
    const total =
      defaultConfig.flick.durationMs + defaultConfig.track.durationMs + defaultConfig.hold.durationMs + 3 * t.briefMs + t.resultsMs;
    expect(total).toBeLessThanOrEqual(180_000);
  });

  it('survives a huge frame gap (tab hidden) without skipping the drill', () => {
    const h = harness();
    h.send({ type: 'down', pos: center });
    h.send({ type: 'down', pos: center });
    h.send({ type: 'tick', dtMs: 60_000 });
    expect(h.m.phase).toBe('brief');
  });
});

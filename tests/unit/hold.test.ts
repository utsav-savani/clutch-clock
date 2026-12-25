import { HoldDrill } from '../../src/domain/drills/hold';
import { Rng } from '../../src/domain/rng';
import { defaultConfig } from '../../src/domain/config';
import { vec } from '../../src/domain/math';

const cfg = defaultConfig.hold;
const make = (seed = 1) => new HoldDrill(cfg, new Rng(seed));
const nowhere = vec(-999, -999);

/** Advance in small steps until a peek is visible; returns elapsed ms. */
function waitForPeek(d: HoldDrill): number {
  let t = 0;
  while (!d.peek() && !d.done && t < 10000) {
    d.update(5);
    t += 5;
  }
  return t;
}

describe('HoldDrill', () => {
  it('starts with nothing visible and peeks after a random delay within bounds', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = make(seed);
      expect(d.peek()).toBeNull();
      const t = waitForPeek(d);
      expect(t).toBeGreaterThanOrEqual(cfg.minDelayMs);
      expect(t).toBeLessThanOrEqual(cfg.maxDelayMs + 5);
    }
  });

  it('peeks only from the configured angles', () => {
    const d = make(3);
    const spots = cfg.angles.map((a) => `${a.x},${a.y}`);
    for (let i = 0; i < 10; i++) {
      waitForPeek(d);
      const p = d.peek();
      if (!p) break;
      expect(spots).toContain(`${p.pos.x},${p.pos.y}`);
      d.pointerDown(p.pos);
    }
  });

  it('a click on a peek is a hit with its reaction time', () => {
    const d = make();
    waitForPeek(d);
    d.update(230);
    const p = d.peek()!;
    const ev = d.pointerDown(p.pos);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'hit', timeMs: 230 }));
    expect(d.peek()).toBeNull();
    expect(d.result().peeks[0]).toEqual({ hit: true, reactionMs: 230 });
  });

  it('clicking before anything peeks is a false start', () => {
    const d = make();
    const ev = d.pointerDown(vec(800, 450));
    expect(ev).toContainEqual(expect.objectContaining({ type: 'falseStart' }));
    expect(d.result().falseStarts).toBe(1);
  });

  it('a peek nobody clicks hides after its window and counts as a miss', () => {
    const d = make();
    waitForPeek(d);
    const ev = d.update(cfg.peekWindowMs + 1);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'expire' }));
    expect(d.peek()).toBeNull();
    expect(d.result().peeks[0]).toEqual({ hit: false, reactionMs: null });
  });

  it('a click beside a visible peek is a miss, not a false start, and the peek stays', () => {
    const d = make();
    waitForPeek(d);
    const ev = d.pointerDown(nowhere);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'miss' }));
    expect(d.peek()).not.toBeNull();
    expect(d.result().falseStarts).toBe(0);
  });

  it('finishes after its duration and ignores clicks afterwards', () => {
    const d = make();
    for (let i = 0; i < 10000 && !d.done; i++) d.update(16);
    expect(d.done).toBe(true);
    expect(d.pointerDown(vec(800, 450))).toEqual([]);
    expect(d.peek()).toBeNull();
  });
});

describe('HoldDrill: a fixed daily course', () => {
  it('peeks at the same times and places whether the player reacts fast or not at all', () => {
    const sharp = make(13);
    const asleep = make(13);
    const spawnsA: string[] = [];
    const spawnsB: string[] = [];
    let t = 0;
    while (!sharp.done) {
      for (const e of sharp.update(10)) if (e.type === 'spawn') spawnsA.push(`${t}:${e.pos.x},${e.pos.y}`);
      for (const e of asleep.update(10)) if (e.type === 'spawn') spawnsB.push(`${t}:${e.pos.x},${e.pos.y}`);
      const p = sharp.peek();
      if (p && p.ageMs >= 200) sharp.pointerDown(p.pos);
      t += 10;
    }
    expect(spawnsA.length).toBeGreaterThan(5);
    expect(spawnsB).toEqual(spawnsA);
  });
});

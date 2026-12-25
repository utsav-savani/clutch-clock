import { FlickDrill } from '../../src/domain/drills/flick';
import { Rng } from '../../src/domain/rng';
import { defaultConfig, ARENA } from '../../src/domain/config';
import { add, dist, norm, scale, sub, vec } from '../../src/domain/math';

const cfg = defaultConfig.flick;
const center = vec(ARENA.width / 2, ARENA.height / 2);
const make = (seed = 1) => new FlickDrill(cfg, new Rng(seed), center);
const only = (d: FlickDrill) => {
  const t = d.targets();
  expect(t).toHaveLength(1);
  return t[0]!;
};

describe('FlickDrill', () => {
  it('spawns one target inside the safe area, a real flick away from the cursor', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const d = make(seed);
      const t = only(d);
      expect(t.pos.x).toBeGreaterThanOrEqual(cfg.margin);
      expect(t.pos.x).toBeLessThanOrEqual(ARENA.width - cfg.margin);
      expect(t.pos.y).toBeGreaterThanOrEqual(cfg.margin);
      expect(t.pos.y).toBeLessThanOrEqual(ARENA.height - cfg.margin);
      expect(dist(t.pos, center)).toBeGreaterThanOrEqual(cfg.minFlickDistance);
    }
  });

  it('a click on the target is a hit with its time-to-hit, and a new target appears', () => {
    const d = make();
    const first = only(d);
    d.update(400, center);
    const events = d.pointerDown(first.pos);
    expect(events).toContainEqual(expect.objectContaining({ type: 'hit', id: first.id, timeMs: 400 }));
    const next = only(d);
    expect(next.id).not.toBe(first.id);
  });

  it('a click off the target is a misclick and the target stays', () => {
    const d = make();
    const t = only(d);
    const away = add(t.pos, vec(t.r * 3, 0));
    const events = d.pointerDown(away);
    expect(events).toContainEqual(expect.objectContaining({ type: 'miss' }));
    expect(only(d).id).toBe(t.id);
    d.pointerDown(t.pos);
    const r = d.result();
    expect(r.targets[0]).toMatchObject({ hit: true, misclicks: 1 });
  });

  it('an unclicked target expires after its lifetime and counts as not hit', () => {
    const d = make();
    const t = only(d);
    const events = d.update(cfg.targetLifeMs + 1, center);
    expect(events).toContainEqual(expect.objectContaining({ type: 'expire', id: t.id }));
    expect(only(d).id).not.toBe(t.id);
    expect(d.result().targets[0]).toMatchObject({ hit: false, timeMs: null });
  });

  it('measures the first click along the flick direction (positive = overshoot)', () => {
    const d = make(3);
    const t = only(d);
    const dir = norm(sub(t.pos, center));
    d.pointerDown(add(t.pos, scale(dir, 20))); // lands 20 units past the centre
    const fc = d.result().targets[0]!.firstClick!;
    expect(fc.along).toBeCloseTo(20, 5);
    expect(Math.abs(fc.lateral)).toBeLessThan(1e-6);

    const d2 = make(3);
    const t2 = only(d2);
    d2.pointerDown(add(t2.pos, scale(dir, -15))); // stops 15 short
    expect(d2.result().targets[0]!.firstClick!.along).toBeCloseTo(-15, 5);
  });

  it('uses the cursor position at spawn time as the flick origin', () => {
    const d = make(4);
    const t1 = only(d);
    d.pointerDown(t1.pos); // cursor is now at t1
    const t2 = only(d);
    const dir = norm(sub(t2.pos, t1.pos));
    d.pointerDown(add(t2.pos, scale(dir, 10)));
    expect(d.result().targets[1]!.firstClick!.along).toBeCloseTo(10, 5);
  });

  it('ends after its duration, ignores later clicks, and drops a target nobody touched', () => {
    const d = make();
    expect(d.done).toBe(false);
    for (let i = 0; i < 2000 && !d.done; i++) d.update(16, center);
    expect(d.done).toBe(true);
    expect(d.timeLeftMs).toBe(0);
    expect(d.targets()).toHaveLength(0);
    const before = d.result().targets.length;
    expect(d.pointerDown(center)).toEqual([]);
    expect(d.result().targets.length).toBe(before);
    expect(d.result().targets.every((t) => !t.hit)).toBe(true);
  });

  it('is deterministic for a seed', () => {
    const a = make(77);
    const b = make(77);
    for (let i = 0; i < 10; i++) {
      const ta = only(a);
      const tb = only(b);
      expect(ta.pos).toEqual(tb.pos);
      a.pointerDown(ta.pos);
      b.pointerDown(tb.pos);
    }
  });
});

describe('FlickDrill: a fixed daily course', () => {
  it('serves the same target sequence however the player plays (so a ghost and a player share a course)', () => {
    const fast = make(21);
    const slow = make(21);
    const seqFast: string[] = [];
    const seqSlow: string[] = [];
    for (let i = 0; i < 12; i++) {
      const t = fast.targets()[0]!;
      seqFast.push(`${t.pos.x.toFixed(3)},${t.pos.y.toFixed(3)}`);
      fast.update(200, t.pos);
      fast.pointerDown(t.pos);
    }
    for (let i = 0; i < 12; i++) {
      const t = slow.targets()[0]!;
      seqSlow.push(`${t.pos.x.toFixed(3)},${t.pos.y.toFixed(3)}`);
      slow.pointerDown(add(t.pos, vec(500, 0))); // a miss first
      slow.update(cfg.targetLifeMs + 5, vec(10, 10)); // then let it expire
    }
    expect(seqSlow).toEqual(seqFast);
  });

  it('keeps every next target a real flick away from the previous one', () => {
    const d = make(8);
    let prev = only(d).pos;
    for (let i = 0; i < 30; i++) {
      d.pointerDown(prev);
      const next = only(d).pos;
      expect(dist(next, prev)).toBeGreaterThanOrEqual(cfg.minFlickDistance - 1e-6);
      prev = next;
    }
  });

  it('records where each target was and when it was first clicked, for the miss replay', () => {
    const d = make(3);
    const t = only(d);
    d.update(300, center);
    d.pointerDown(add(t.pos, vec(5, 0)));
    const r = d.result().targets[0]!;
    expect(r.pos).toEqual(t.pos);
    expect(r.origin).toEqual(center);
    expect(r.bornAt).toBe(0);
    expect(r.firstClickAt).toBe(300);
  });
});

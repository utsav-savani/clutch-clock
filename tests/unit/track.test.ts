import { TrackDrill } from '../../src/domain/drills/track';
import { Rng } from '../../src/domain/rng';
import { defaultConfig, ARENA } from '../../src/domain/config';
import { add, dist, norm, scale, vec } from '../../src/domain/math';

const cfg = defaultConfig.track;
const make = (seed = 1) => new TrackDrill(cfg, new Rng(seed));

describe('TrackDrill', () => {
  it('keeps the target inside the arena and moves it smoothly', () => {
    const d = make(5);
    let prev = d.target().pos;
    for (let i = 0; i < cfg.durationMs / 16; i++) {
      d.update(16, prev, false);
      const p = d.target().pos;
      expect(p.x).toBeGreaterThanOrEqual(cfg.margin);
      expect(p.x).toBeLessThanOrEqual(ARENA.width - cfg.margin);
      expect(p.y).toBeGreaterThanOrEqual(cfg.margin);
      expect(p.y).toBeLessThanOrEqual(ARENA.height - cfg.margin);
      expect(dist(p, prev)).toBeLessThan((cfg.maxSpeed * 16) / 1000 + 1e-6);
      prev = p;
    }
  });

  it('counts time on target only while the button is held and the cursor is on it', () => {
    const d = make();
    for (let i = 0; i < 100; i++) d.update(10, d.target().pos, false); // on target, not held
    expect(d.result().onTargetMs).toBe(0);
    for (let i = 0; i < 100; i++) d.update(10, d.target().pos, true); // on and held
    expect(d.result().onTargetMs).toBeGreaterThanOrEqual(990);
    const far = vec(-500, -500);
    for (let i = 0; i < 100; i++) d.update(10, far, true); // held, off target
    expect(d.result().onTargetMs).toBeLessThanOrEqual(1000);
  });

  it('reports the target as engaged for the renderer', () => {
    const d = make();
    d.update(10, d.target().pos, true);
    expect(d.target().engaged).toBe(true);
    d.update(10, vec(-500, -500), true);
    expect(d.target().engaged).toBe(false);
  });

  it('detects lag: cursor trailing behind the target gives a negative signed lag', () => {
    const d = make(2);
    for (let i = 0; i < 400; i++) {
      const t = d.target();
      const behind = add(t.pos, scale(norm(t.vel!), -(t.r + 30)));
      d.update(16, behind, true);
    }
    expect(d.result().meanSignedLag).toBeLessThan(-20);

    const e = make(2);
    for (let i = 0; i < 400; i++) {
      const t = e.target();
      const ahead = add(t.pos, scale(norm(t.vel!), t.r + 30));
      e.update(16, ahead, true);
    }
    expect(e.result().meanSignedLag).toBeGreaterThan(20);
  });

  it('finishes after its duration with the full duration recorded', () => {
    const d = make();
    for (let i = 0; i < 5000 && !d.done; i++) d.update(16, d.target().pos, true);
    expect(d.done).toBe(true);
    const r = d.result();
    expect(r.durationMs).toBe(cfg.durationMs);
    expect(r.onTargetMs).toBeLessThanOrEqual(cfg.durationMs);
  });

  it('is deterministic for a seed', () => {
    const a = make(9);
    const b = make(9);
    for (let i = 0; i < 300; i++) {
      a.update(16, vec(0, 0), false);
      b.update(16, vec(0, 0), false);
    }
    expect(a.target().pos).toEqual(b.target().pos);
  });
});

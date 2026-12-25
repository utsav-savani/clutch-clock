import { describe, expect, it } from 'vitest';
import { REAL_CLUTCH_DEFAULTS, RealClutchRun, placeEnemies, schedule } from '../../src/domain/realClutch';
import type { ProClutch } from '../../src/domain/realClutch';

const clutch = (atMs: number[], bearings = atMs.map((_, i) => i * 30), dist = atMs.map(() => 15)): ProClutch => ({
  id: 't',
  player: 'Pro',
  team: 'Cloud9',
  opponent: 'Rivals',
  event: 'Test Event',
  stage: 'Final',
  date: '2025-01-01',
  map: 'map',
  round: 7,
  vs: atMs.length,
  kills: atMs.map((a, i) => ({ atMs: a, bearingDeg: bearings[i]!, distanceM: dist[i]!, victim: `E${i}` })),
});
const cfg = REAL_CLUTCH_DEFAULTS;

describe('real clutch: schedule', () => {
  it('keeps the pro rhythm but squeezes dead time and floors instant kills', () => {
    const s = schedule(clutch([123, 2090, 67568]), cfg);
    expect(s.map((x) => x.appearAt)).toEqual([0, cfg.minGapMs, cfg.minGapMs + 1967]);
    expect(s.map((x) => x.deadline)).toEqual([cfg.minGapMs, cfg.minGapMs + 1967, cfg.minGapMs + 1967 + cfg.maxGapMs]);
  });
});

describe('real clutch: placement', () => {
  it('puts enemies where the pro saw them: bearing sets left/right, distance sets size', () => {
    const p = placeEnemies(clutch([1000, 2000, 3000], [0, -60, 60], [6, 15, 40]), cfg);
    expect(p[0]!.x).toBeCloseTo(cfg.arena.width / 2, 0);
    expect(p[1]!.x).toBeLessThan(p[0]!.x);
    expect(p[2]!.x).toBeGreaterThan(p[0]!.x);
    expect(p[0]!.r).toBeGreaterThan(p[1]!.r);
    expect(p[1]!.r).toBeGreaterThan(p[2]!.r);
    for (const q of p) {
      expect(q.x).toBeGreaterThanOrEqual(cfg.margin);
      expect(q.x).toBeLessThanOrEqual(cfg.arena.width - cfg.margin);
      expect(q.y).toBeGreaterThanOrEqual(cfg.margin);
      expect(q.y).toBeLessThanOrEqual(cfg.arena.height - cfg.margin);
    }
  });

  it('never stacks two enemies on the same spot', () => {
    const p = placeEnemies(clutch([1000, 2000, 3000], [-38.5, -37.5, -38], [16, 16, 16]), cfg);
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) expect(Math.hypot(p[i]!.x - p[j]!.x, p[i]!.y - p[j]!.y)).toBeGreaterThan(p[i]!.r + p[j]!.r);
  });
});

function play(run: RealClutchRun, shootAfterAppearMs: number | null, missFirst = false): void {
  if (run.view().phase === 'ready') run.tick(cfg.leadInMs);
  const step = 10;
  for (let t = 0; t < 20000 && !run.done; t += step) {
    run.tick(step);
    const v = run.view();
    for (const e of v.enemies) {
      if (e.state !== 'up') continue;
      if (missFirst) {
        run.down({ x: 5, y: 5 });
        missFirst = false;
      }
      if (shootAfterAppearMs !== null && e.ageMs >= shootAfterAppearMs) run.down(e.pos);
    }
  }
}

describe('real clutch: the run', () => {
  it('counts down, then enemies appear on the pro timeline', () => {
    const run = new RealClutchRun(clutch([1000, 2000]), cfg);
    expect(run.view().phase).toBe('ready');
    expect(run.view().enemies.every((e) => e.state === 'hidden')).toBe(true);
    run.tick(cfg.leadInMs);
    run.tick(1);
    expect(run.view().phase).toBe('live');
    expect(run.view().enemies.map((e) => e.state)).toEqual(['up', 'hidden']);
  });

  it('beating every kill to the pro is an out-clutch', () => {
    const run = new RealClutchRun(clutch([1000, 2000, 3500]), cfg);
    play(run, 200);
    const r = run.result()!;
    expect(r.outcome).toBe('outclutched');
    expect(r.kills.every((k) => k.youMs !== null && k.deltaMs! < 0)).toBe(true);
    expect(r.youTotalMs).toBeLessThan(r.proTotalMs);
  });

  it('getting every kill but slower than the pro still wins the round', () => {
    const run = new RealClutchRun(clutch([600, 1200]), cfg);
    play(run, cfg.minGapMs + 300);
    const r = run.result()!;
    expect(r.outcome).toBe('clutched');
    expect(r.kills.some((k) => k.deltaMs! > 0)).toBe(true);
  });

  it('letting an enemy live past the grace time loses the round', () => {
    const run = new RealClutchRun(clutch([1000, 2000]), cfg);
    play(run, null);
    const r = run.result()!;
    expect(r.outcome).toBe('lost');
    expect(r.kills[0]!.youMs).toBeNull();
    expect(run.done).toBe(true);
  });

  it('clicks before an enemy shows, or off target, are misses and kill nothing', () => {
    const run = new RealClutchRun(clutch([1000, 2000]), cfg);
    run.tick(cfg.leadInMs + 1);
    const hidden = run.view().enemies[1]!;
    run.down(hidden.pos);
    expect(run.view().enemies[1]!.state).toBe('hidden');
    play(run, 150, true);
    expect(run.result()!.misses).toBe(2);
  });
});

import { parseClutches, pickClutch } from '../../src/domain/realClutch';

describe('real clutch: data', () => {
  it('keeps only well-formed rounds and drops anything else', () => {
    const good = clutch([500, 900]);
    const parsed = parseClutches({ rounds: [good, { id: 'x' }, null, { ...good, id: 'y', kills: [] }, { ...good, id: 'z', kills: [{ atMs: 'soon' }] }] });
    expect(parsed.map((c) => c.id)).toEqual(['t']);
    expect(parseClutches(null)).toEqual([]);
    expect(parseClutches({ rounds: 'nope' })).toEqual([]);
  });

  it("picks the same clutch for the whole day and cycles with an offset", () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => ({ ...clutch([500]), id }));
    expect(pickClutch(list, '2026-12-25', 0)!.id).toBe(pickClutch(list, '2026-12-25', 0)!.id);
    const day = [0, 1, 2, 3].map((o) => pickClutch(list, '2026-12-25', o)!.id);
    expect(new Set(day).size).toBe(4);
    expect(pickClutch([], '2026-12-25', 0)).toBeNull();
  });
});

import { defaultConfig } from '../../src/domain/config';
import { scoreFlick, scoreTrack, scoreHold, clutchScore, tierFor, flickSpeedFactor } from '../../src/domain/scoring';
import type { FlickResult, TrackResult, HoldResult } from '../../src/domain/results';

const cfg = defaultConfig.scoring;

const flickTarget = (hit: boolean, timeMs: number | null, misclicks = 0) => ({
  hit,
  timeMs,
  misclicks,
  firstClick: null,
  pos: { x: 0, y: 0 },
  origin: { x: 0, y: 0 },
  bornAt: 0,
  firstClickAt: null,
});

describe('flick scoring', () => {
  it('speed factor is 1 at the fast bound, 0 at the slow bound, linear between', () => {
    expect(flickSpeedFactor(250, cfg)).toBe(1);
    expect(flickSpeedFactor(1200, cfg)).toBe(0);
    expect(flickSpeedFactor(725, cfg)).toBeCloseTo(0.5, 5);
    expect(flickSpeedFactor(100, cfg)).toBe(1);
  });

  it('gives 0 for a run with no hits', () => {
    const r: FlickResult = { kind: 'flick', targets: [flickTarget(false, null), flickTarget(false, null)] };
    expect(scoreFlick(r, cfg).sub).toBe(0);
  });

  it('rewards hits and speed, and caps the sub-score at 1000', () => {
    const slow: FlickResult = { kind: 'flick', targets: Array.from({ length: 30 }, () => flickTarget(true, 1100)) };
    const fast: FlickResult = { kind: 'flick', targets: Array.from({ length: 30 }, () => flickTarget(true, 300)) };
    const godlike: FlickResult = { kind: 'flick', targets: Array.from({ length: 200 }, () => flickTarget(true, 200)) };
    const s = scoreFlick(slow, cfg).sub;
    const f = scoreFlick(fast, cfg).sub;
    expect(f).toBeGreaterThan(s);
    expect(scoreFlick(godlike, cfg).sub).toBe(1000);
  });

  it('penalises misclicks but never goes below 0', () => {
    const clean: FlickResult = { kind: 'flick', targets: Array.from({ length: 20 }, () => flickTarget(true, 500)) };
    const sloppy: FlickResult = { kind: 'flick', targets: Array.from({ length: 20 }, () => flickTarget(true, 500, 2)) };
    expect(scoreFlick(sloppy, cfg).sub).toBeLessThan(scoreFlick(clean, cfg).sub);
    const spam: FlickResult = { kind: 'flick', targets: [flickTarget(false, null, 500)] };
    expect(scoreFlick(spam, cfg).sub).toBe(0);
  });

  it('reports hits, shots, accuracy and mean time to hit', () => {
    const r: FlickResult = {
      kind: 'flick',
      targets: [flickTarget(true, 400, 1), flickTarget(true, 600), flickTarget(false, null)],
    };
    const s = scoreFlick(r, cfg);
    expect(s.hits).toBe(2);
    expect(s.targets).toBe(3);
    expect(s.clicks).toBe(3); // 2 hits + 1 misclick
    expect(s.accuracy).toBeCloseTo(2 / 3, 5);
    expect(s.meanTimeMs).toBe(500);
  });
});

describe('track scoring', () => {
  const base: TrackResult = { kind: 'track', durationMs: 30000, onTargetMs: 0, meanSignedLag: 0, meanOffDistance: 0 };
  it('scales with time on target and caps at par', () => {
    expect(scoreTrack({ ...base, onTargetMs: 0 }, cfg).sub).toBe(0);
    const half = scoreTrack({ ...base, onTargetMs: 15000 }, cfg).sub;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1000);
    expect(scoreTrack({ ...base, onTargetMs: 30000 }, cfg).sub).toBe(1000);
    expect(scoreTrack({ ...base, onTargetMs: 15000 }, cfg).percent).toBeCloseTo(50, 5);
  });
  it('handles a zero-length drill without dividing by zero', () => {
    expect(scoreTrack({ ...base, durationMs: 0 }, cfg).sub).toBe(0);
  });
});

describe('hold-the-angle scoring', () => {
  it('scores fast reactions higher and misses as zero', () => {
    const fast: HoldResult = { kind: 'hold', falseStarts: 0, peeks: [{ hit: true, reactionMs: 200 }] };
    const slow: HoldResult = { kind: 'hold', falseStarts: 0, peeks: [{ hit: true, reactionMs: 600 }] };
    const miss: HoldResult = { kind: 'hold', falseStarts: 0, peeks: [{ hit: false, reactionMs: null }] };
    expect(scoreHold(fast, cfg).sub).toBeGreaterThan(scoreHold(slow, cfg).sub);
    expect(scoreHold(miss, cfg).sub).toBe(0);
  });
  it('subtracts false starts, clamps to 0..1000, and reports mean reaction of hits only', () => {
    const r: HoldResult = {
      kind: 'hold',
      falseStarts: 2,
      peeks: [
        { hit: true, reactionMs: 150 },
        { hit: true, reactionMs: 250 },
        { hit: false, reactionMs: null },
      ],
    };
    const s = scoreHold(r, cfg);
    expect(s.meanReactionMs).toBe(200);
    expect(s.sub).toBeGreaterThanOrEqual(0);
    expect(s.sub).toBeLessThanOrEqual(1000);
    const clean = scoreHold({ ...r, falseStarts: 0 }, cfg);
    expect(s.sub).toBeLessThan(clean.sub);
    expect(scoreHold({ kind: 'hold', falseStarts: 99, peeks: [] }, cfg).sub).toBe(0);
  });
});

describe('clutch score', () => {
  it('is the weighted sum of sub-scores, rounded and clamped to 0..1000', () => {
    expect(clutchScore({ flick: 1000, track: 1000, hold: 1000 }, cfg)).toBe(1000);
    expect(clutchScore({ flick: 0, track: 0, hold: 0 }, cfg)).toBe(0);
    const w = cfg.weights;
    expect(clutchScore({ flick: 500, track: 250, hold: 750 }, cfg)).toBe(
      Math.round(500 * w.flick + 250 * w.track + 750 * w.hold),
    );
  });
  it('weights sum to 1', () => {
    const w = cfg.weights;
    expect(w.flick + w.track + w.hold).toBeCloseTo(1, 9);
  });
});

describe('tiers', () => {
  it('maps scores to sky-themed tiers from lowest to highest', () => {
    expect(tierFor(0).name).toBe('Drizzle');
    expect(tierFor(950).name).toBe('Cloudbreaker');
    const order = [0, 320, 560, 760, 950].map((s) => tierFor(s).name);
    expect(new Set(order).size).toBe(5);
  });
});

describe('flick par scales with drill length', () => {
  it('a 6-second quick drill with a fifth of the hits scores like a full 30-second drill', () => {
    const t = (n: number) => ({ kind: 'flick' as const, targets: Array.from({ length: n }, () => flickTarget(true, 500)) });
    expect(scoreFlick(t(10), cfg, 6000).sub).toBe(scoreFlick(t(50), cfg, 30000).sub);
  });
});

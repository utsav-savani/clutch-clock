import { diagnose, TIP_CODES } from '../../src/domain/diagnosis';
import type { RunStats } from '../../src/domain/results';

const base: RunStats = {
  flick: { sub: 700, hits: 30, targets: 32, clicks: 33, accuracy: 0.9, meanTimeMs: 520, meanAlong: 0, meanLateral: 0 },
  track: { sub: 700, percent: 60, meanSignedLag: 0 },
  hold: { sub: 700, meanReactionMs: 280, hits: 10, peeks: 11, falseStarts: 0 },
};
const withF = (f: Partial<RunStats['flick']>): RunStats => ({ ...base, flick: { ...base.flick, ...f } });
const withT = (t: Partial<RunStats['track']>): RunStats => ({ ...base, track: { ...base.track, ...t } });
const withH = (h: Partial<RunStats['hold']>): RunStats => ({ ...base, hold: { ...base.hold, ...h } });

describe('diagnosis: one plain-language tip for the biggest weakness', () => {
  it('praises a run where every drill is above par', () => {
    const t = diagnose({ ...withF({ sub: 900 }), track: { ...base.track, sub: 900 }, hold: { ...base.hold, sub: 900 } });
    expect(t.code).toBe('allClutch');
  });

  it('picks the weakest drill', () => {
    expect(diagnose(withF({ sub: 200 })).drill).toBe('flick');
    expect(diagnose(withT({ sub: 200 })).drill).toBe('track');
    expect(diagnose(withH({ sub: 200 })).drill).toBe('hold');
  });

  it('flick: overshoot and undershoot from the mean landing point along the flick', () => {
    expect(diagnose(withF({ sub: 200, meanAlong: 14 })).code).toBe('flickOvershoot');
    expect(diagnose(withF({ sub: 200, meanAlong: -14 })).code).toBe('flickUndershoot');
  });

  it('flick: misclick-heavy runs get the accuracy tip before speed', () => {
    expect(diagnose(withF({ sub: 200, accuracy: 0.45 })).code).toBe('flickAccuracy');
    expect(diagnose(withF({ sub: 200, meanTimeMs: 800 })).code).toBe('flickSlow');
  });

  it('track: trailing vs over-correcting vs not holding', () => {
    expect(diagnose(withT({ sub: 200, meanSignedLag: -25 })).code).toBe('trackLag');
    expect(diagnose(withT({ sub: 200, meanSignedLag: 25 })).code).toBe('trackAhead');
    expect(diagnose(withT({ sub: 200 })).code).toBe('trackSteady');
  });

  it('hold: early clicks, then slow reactions', () => {
    expect(diagnose(withH({ sub: 200, falseStarts: 4 })).code).toBe('holdEarly');
    expect(diagnose(withH({ sub: 200, meanReactionMs: 420 })).code).toBe('holdPreAim');
  });

  it('every tip has a short, plain sentence and a stable numeric id for the stats card', () => {
    const ids = new Set<number>();
    for (const [code, info] of Object.entries(TIP_CODES)) {
      expect(info.text.length).toBeGreaterThan(10);
      expect(info.text.length).toBeLessThanOrEqual(80);
      expect(ids.has(info.id)).toBe(false);
      ids.add(info.id);
      expect(code).toMatch(/^[a-z][A-Za-z]+$/);
    }
  });
});

import { worstFlick } from '../../src/domain/missReplay';
import type { FlickTargetResult } from '../../src/domain/results';
import type { RecEvent } from '../../src/domain/replay';

const t = (o: Partial<FlickTargetResult>): FlickTargetResult => ({
  hit: true,
  timeMs: 400,
  misclicks: 0,
  firstClick: { along: 0, lateral: 0 },
  pos: { x: 800, y: 450 },
  origin: { x: 400, y: 450 },
  bornAt: 0,
  firstClickAt: 400,
  ...o,
});

describe('worstFlick: the flick shown in slow motion on the results screen', () => {
  const path: RecEvent[] = [
    { t: 1000, k: 0, x: 400, y: 450 },
    { t: 1100, k: 0, x: 600, y: 450 },
    { t: 1200, k: 0, x: 830, y: 455 },
    { t: 1250, k: 1, x: 830, y: 455 },
    { t: 1300, k: 0, x: 810, y: 452 },
    { t: 5000, k: 0, x: 0, y: 0 },
  ];

  it('picks the flick that landed furthest from the centre and cuts its mouse path', () => {
    const targets = [t({ firstClick: { along: 4, lateral: 1 } }), t({ bornAt: 1000, firstClickAt: 1250, firstClick: { along: 30, lateral: 5 } })];
    const w = worstFlick(targets, path)!;
    expect(w.index).toBe(1);
    expect(w.along).toBe(30);
    expect(w.path[0]).toEqual({ t: 0, x: 400, y: 450 });
    expect(w.path.at(-1)!.t).toBeLessThanOrEqual(250 + 300);
    expect(w.path.some((p) => p.x === 0)).toBe(false);
    expect(w.click).toEqual({ x: 830, y: 455 });
  });

  it('returns null when no flick was ever clicked', () => {
    expect(worstFlick([t({ firstClick: null, firstClickAt: null, hit: false })], path)).toBeNull();
  });
});

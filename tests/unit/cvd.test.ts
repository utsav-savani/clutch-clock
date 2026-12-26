import { FEEDBACK, feedbackColors, simulate, deltaE, CVD_TYPES } from '../../src/ui/skins/cvd';

/** How far apart "good" and "bad" look to someone with this kind of colour blindness. */
const gap = (good: string, bad: string, type: (typeof CVD_TYPES)[number]) => deltaE(simulate(good, type), simulate(bad, type));

describe('colour-blind friendly feedback colours', () => {
  it('measures colour difference (identical = 0, black vs white = 100)', () => {
    expect(deltaE('#336699', '#336699')).toBeCloseTo(0, 5);
    expect(deltaE('#000000', '#FFFFFF')).toBeCloseTo(100, 0);
  });

  it('the default green/red pair is hard to tell apart for red-green colour blindness', () => {
    expect(gap(FEEDBACK.standard.good, FEEDBACK.standard.bad, 'deutan')).toBeLessThan(30);
  });

  it('the colour-blind pair stays clearly different for protan, deutan and tritan vision', () => {
    for (const type of CVD_TYPES) expect(gap(FEEDBACK.cvd.good, FEEDBACK.cvd.bad, type)).toBeGreaterThan(60);
  });

  it('picks the pair from the setting', () => {
    expect(feedbackColors(false)).toEqual(FEEDBACK.standard);
    expect(feedbackColors(true)).toEqual(FEEDBACK.cvd);
  });
});

import { dailySeed } from '../../src/domain/daily';

describe('daily course seed', () => {
  it('is the same all day and different on another day', () => {
    expect(dailySeed('2027-01-10')).toBe(dailySeed('2027-01-10'));
    expect(dailySeed('2027-01-10')).not.toBe(dailySeed('2027-01-11'));
  });
  it('is a valid unsigned 32-bit seed', () => {
    const s = dailySeed('2027-01-10');
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(2 ** 32);
  });
});

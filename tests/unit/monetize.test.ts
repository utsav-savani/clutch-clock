import { describe, expect, it } from 'vitest';
import { AD_SIZES, NoStore, parseMonetize, placeholder, rotate } from '../../src/app/monetize';
import { MemoryStore } from '../../src/app/testing';

describe('sponsor slots', () => {
  it('falls back to a clearly marked placeholder for every slot', () => {
    for (const slot of ['attract', 'results', 'board'] as const) {
      const p = placeholder(slot);
      expect(p.placeholder).toBe(true);
      expect(p.headline).toMatch(/your brand/i);
      expect(p.sub).toContain(AD_SIZES[slot]);
    }
  });

  it('reads sponsors and prices from config, dropping anything unsafe or malformed', () => {
    const m = parseMonetize({
      sponsors: [
        { slot: 'board', headline: 'Energy drink', sub: 'Stay sharp', image: './ads/drink.png' },
        { slot: 'board', headline: 'Bad image', image: 'https://tracker.example/x.png' },
        { slot: 'nowhere', headline: 'Wrong slot' },
        { slot: 'results' },
        null,
      ],
      prices: { gold: '$1.99', neon: 3, nope: '$1' },
    });
    expect(m.sponsors.map((s) => s.headline)).toEqual(['Energy drink', 'Bad image']);
    expect(m.sponsors[1]!.image).toBeUndefined();
    expect(m.prices).toEqual({ gold: '$1.99' });
    expect(parseMonetize(null)).toEqual({ sponsors: [], prices: {} });
  });

  it('rotates a slot\'s sponsors on a fixed beat, or shows the placeholder when there are none', () => {
    const list = parseMonetize({ sponsors: [{ slot: 'board', headline: 'A' }, { slot: 'board', headline: 'B' }, { slot: 'results', headline: 'R' }] }).sponsors;
    expect(rotate(list, 'board', 0, 8000).headline).toBe('A');
    expect(rotate(list, 'board', 8000, 8000).headline).toBe('B');
    expect(rotate(list, 'board', 16000, 8000).headline).toBe('A');
    expect(rotate(list, 'attract', 0, 8000).placeholder).toBe(true);
  });
});

describe('store', () => {
  it('has no payments switched on: buying reports unavailable and grants nothing', async () => {
    const store = new NoStore(new MemoryStore());
    expect(await store.buy('gold')).toBe('unavailable');
    expect(store.owned().size).toBe(0);
  });

  it('remembers skins granted by a future payment provider', () => {
    const mem = new MemoryStore();
    new NoStore(mem).grant('gold');
    expect([...new NoStore(mem).owned()]).toEqual(['gold']);
  });
});

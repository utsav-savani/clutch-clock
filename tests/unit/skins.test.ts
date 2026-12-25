import { describe, expect, it } from 'vitest';
import { DEFAULT_SKIN, SKINS, isUnlocked, newlyUnlocked, resolveSkin, skinById, unlockedSkins } from '../../src/domain/skins';
import { TIERS } from '../../src/domain/scoring';

describe('skins', () => {
  it('has a free default and one skin per tier above it, unlocked by the tier score', () => {
    expect(skinById(DEFAULT_SKIN).unlockAt).toBe(0);
    const tierMins = TIERS.map((t) => t.min).filter((m) => m > 0).sort((a, b) => a - b);
    expect(SKINS.filter((s) => s.unlockAt > 0).map((s) => s.unlockAt)).toEqual(tierMins);
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(SKINS.length);
  });

  it('the booth unlocks skins together from today\'s best score', () => {
    expect(unlockedSkins(0).map((s) => s.id)).toEqual([DEFAULT_SKIN]);
    expect(unlockedSkins(299).length).toBe(1);
    expect(unlockedSkins(300).length).toBe(2);
    expect(unlockedSkins(1000).length).toBe(SKINS.length);
    expect(isUnlocked('gold', 899)).toBe(false);
    expect(isUnlocked('gold', 900)).toBe(true);
  });

  it('a locked or unknown choice falls back to the default skin', () => {
    expect(resolveSkin('gold', 100)).toBe(DEFAULT_SKIN);
    expect(resolveSkin('nope', 1000)).toBe(DEFAULT_SKIN);
    expect(resolveSkin('dusk', 300)).toBe('dusk');
    expect(resolveSkin(null, 1000)).toBe(DEFAULT_SKIN);
  });

  it('reports which skins a new best score just unlocked', () => {
    expect(newlyUnlocked(0, 200)).toEqual([]);
    expect(newlyUnlocked(250, 560).map((s) => s.id)).toEqual(['dusk', 'neon']);
    expect(newlyUnlocked(560, 560)).toEqual([]);
    expect(newlyUnlocked(950, 400)).toEqual([]);
  });

  it('unknown ids throw only through skinById', () => {
    expect(() => skinById('nope')).toThrow();
  });
});

describe('skins you own', () => {
  it('an owned skin can be worn even before the booth unlocks it', () => {
    const owned = new Set(['gold']);
    expect(isUnlocked('gold', 0, owned)).toBe(true);
    expect(resolveSkin('gold', 0, owned)).toBe('gold');
    expect(unlockedSkins(0, owned).map((s) => s.id)).toEqual(['sky', 'gold']);
  });

  it('owning an unknown id changes nothing', () => {
    expect(resolveSkin('nope', 0, new Set(['nope']))).toBe(DEFAULT_SKIN);
  });
});

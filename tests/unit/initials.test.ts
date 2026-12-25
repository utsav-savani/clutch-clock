import { INITIALS_ALPHABET, cycleLetter, sanitizeInitials, isBlocked } from '../../src/domain/initials';

describe('arcade initials (mouse-only, no personal data)', () => {
  it('cycles letters in both directions and wraps', () => {
    expect(cycleLetter('A', 1)).toBe('B');
    expect(cycleLetter('A', -1)).toBe(INITIALS_ALPHABET.at(-1));
    expect(cycleLetter(INITIALS_ALPHABET.at(-1)!, 1)).toBe('A');
  });
  it('sanitizes to exactly three allowed characters', () => {
    expect(sanitizeInitials('ab')).toBe('AB?');
    expect(sanitizeInitials('a$cd')).toBe('A?C');
    expect(sanitizeInitials('')).toBe('???');
  });
  it('blocks offensive three-letter words so the public board stays booth-safe', () => {
    expect(isBlocked('ASS')).toBe(true);
    expect(isBlocked('ACE')).toBe(false);
    expect(sanitizeInitials('ass')).toBe('???');
  });
});

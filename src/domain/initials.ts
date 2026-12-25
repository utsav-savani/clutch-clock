/** Arcade-style initials: picked with clicks or the mouse wheel, never typed, no personal data. */
export const INITIALS_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** Short blocklist so a public booth screen stays family-friendly. */
const BLOCKED = new Set([
  'ASS', 'FUK', 'FUC', 'FCK', 'FKU', 'SEX', 'CUM', 'DIK', 'DIC', 'COK', 'KKK', 'NIG', 'FAG', 'TIT', 'PUS', 'WTF', 'STD', 'SHT', 'JEW', 'NAZ', 'GAY', 'HOE', 'XXX', 'POO', 'PEE', 'VAG', 'ANL',
]);

export const isBlocked = (s: string): boolean => BLOCKED.has(s.toUpperCase());

export function cycleLetter(c: string, step: number): string {
  const n = INITIALS_ALPHABET.length;
  const i = INITIALS_ALPHABET.indexOf(c.toUpperCase());
  const from = i < 0 ? 0 : i;
  return INITIALS_ALPHABET[(((from + step) % n) + n) % n] as string;
}

export function sanitizeInitials(raw: string): string {
  const chars = raw
    .toUpperCase()
    .slice(0, 3)
    .split('')
    .map((c) => (INITIALS_ALPHABET.includes(c) ? c : '?'));
  while (chars.length < 3) chars.push('?');
  const s = chars.join('');
  return isBlocked(s) ? '???' : s;
}

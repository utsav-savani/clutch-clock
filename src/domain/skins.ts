/**
 * Skins: complete looks for the sky, the cast and the crosshair. The whole
 * booth unlocks them together: once anyone today reaches a tier's score, its
 * skin opens for every player after them. Pure rules only; colours live in the UI.
 */
export interface Skin {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  /** Today's best score that unlocks it (a tier threshold). */
  readonly unlockAt: number;
}

export const DEFAULT_SKIN = 'sky';

export const SKINS: readonly Skin[] = [
  { id: 'sky', name: 'Clear Sky', blurb: 'Bright daylight, the classic look', unlockAt: 0 },
  { id: 'dusk', name: 'Sunset Storm', blurb: 'Pink dusk and thunderheads', unlockAt: 300 },
  { id: 'neon', name: 'Neon Night', blurb: 'Glowing outlines on a night sky', unlockAt: 550 },
  { id: 'ink', name: 'Ink Sketch', blurb: 'Hand-drawn ink on paper', unlockAt: 750 },
  { id: 'gold', name: 'Cloudbreaker Gold', blurb: 'Solid gold, for the very best', unlockAt: 900 },
];

export function skinById(id: string): Skin {
  const s = SKINS.find((k) => k.id === id);
  if (!s) throw new Error(`Unknown skin: ${id}`);
  return s;
}

const NONE: ReadonlySet<string> = new Set();

/** Open today (by the booth's best score) or owned (bought in the shop). */
export function isUnlocked(id: string, bestToday: number, owned: ReadonlySet<string> = NONE): boolean {
  const s = SKINS.find((k) => k.id === id);
  return !!s && (bestToday >= s.unlockAt || owned.has(s.id));
}

export function unlockedSkins(bestToday: number, owned: ReadonlySet<string> = NONE): Skin[] {
  return SKINS.filter((s) => isUnlocked(s.id, bestToday, owned));
}

/** The skin to actually use: the player's choice if it is open to them, else the default. */
export function resolveSkin(choice: string | null, bestToday: number, owned: ReadonlySet<string> = NONE): string {
  return choice && isUnlocked(choice, bestToday, owned) ? choice : DEFAULT_SKIN;
}

/** Skins that a new best score opens, in unlock order. */
export function newlyUnlocked(bestBefore: number, bestAfter: number): Skin[] {
  return SKINS.filter((s) => s.unlockAt > 0 && bestBefore < s.unlockAt && bestAfter >= s.unlockAt);
}

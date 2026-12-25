/** Colours for each skin. The rules for unlocking live in src/domain/skins.ts. */
export type RGB = readonly [number, number, number];

export interface SkyColors {
  top: RGB;
  mid: RGB;
  low: RGB;
  cloudLit: RGB;
  cloudShade: RGB;
  sun: RGB;
  /** How much the sky darkens during drills (0 = not at all, 0.45 = default). */
  depth: number;
}

export interface CastColors {
  /** Thick outline around bodies. */
  outline: string;
  /** Eyes, brows, mouths and other face lines. */
  feature: string;
  /** Pupils and the hollow of the ghost's face. */
  dark: string;
  eyeWhite: string;
  impTop: string;
  impBottom: string;
  boltA: string;
  boltB: string;
  nimbusTop: string;
  nimbusBottom: string;
  swiftA: string;
  swiftB: string;
  swiftC: string;
  belly: string;
  helmetA: string;
  helmetB: string;
  visor: string;
  ghost: string;
  /** Rings, ticks, timers and trails drawn over the sky. */
  line: string;
  /** Neon-style glow around bodies. */
  glow: boolean;
}

export interface Palette {
  id: string;
  /** A few colours for the picker swatch. */
  swatch: [string, string, string];
  sky: SkyColors;
  cast: CastColors;
  css: { signal: string; signal2: string };
}

const base: CastColors = {
  outline: '#07142B',
  feature: '#07142B',
  dark: '#07142B',
  eyeWhite: '#FFFFFF',
  impTop: '#FFFFFF',
  impBottom: '#AEB9E8',
  boltA: '#FFB020',
  boltB: '#FF5A1F',
  nimbusTop: '#FFFFFF',
  nimbusBottom: '#D6E6FF',
  swiftA: '#FFB020',
  swiftB: '#FF5A1F',
  swiftC: '#C2380C',
  belly: '#F4EFE6',
  helmetA: '#3C5C9A',
  helmetB: '#14264A',
  visor: '#FF5A1F',
  ghost: '#BFE3FF',
  line: '#F4EFE6',
  glow: false,
};

export const PALETTES: Record<string, Palette> = {
  sky: {
    id: 'sky',
    swatch: ['#2f8cff', '#ffffff', '#ff5a1f'],
    sky: { top: [0.035, 0.13, 0.36], mid: [0.13, 0.47, 0.95], low: [0.8, 0.91, 1], cloudLit: [1, 0.98, 0.95], cloudShade: [0.62, 0.74, 0.92], sun: [1, 0.86, 0.62], depth: 0.45 },
    cast: base,
    css: { signal: '#ff5a1f', signal2: '#ffb020' },
  },
  dusk: {
    id: 'dusk',
    swatch: ['#9c3f8c', '#ffa173', '#ff4f8b'],
    sky: { top: [0.16, 0.06, 0.28], mid: [0.62, 0.25, 0.55], low: [1, 0.62, 0.45], cloudLit: [1, 0.8, 0.72], cloudShade: [0.45, 0.3, 0.55], sun: [1, 0.7, 0.4], depth: 0.35 },
    cast: {
      ...base,
      outline: '#2A1240',
      feature: '#2A1240',
      dark: '#2A1240',
      impTop: '#F6E6FF',
      impBottom: '#9C7BC9',
      boltA: '#FFE066',
      boltB: '#FF8A00',
      nimbusTop: '#FFF4EE',
      nimbusBottom: '#FFC9B8',
      swiftA: '#FF9AC8',
      swiftB: '#E0367A',
      swiftC: '#8E1F55',
      belly: '#FFE9F3',
      helmetA: '#6A4A8A',
      helmetB: '#24123A',
      visor: '#FFB020',
      ghost: '#FFD3E8',
    },
    css: { signal: '#ff4f8b', signal2: '#ffc24b' },
  },
  neon: {
    id: 'neon',
    swatch: ['#0b0820', '#00e5ff', '#ff2bd6'],
    sky: { top: [0.01, 0.01, 0.05], mid: [0.05, 0.03, 0.18], low: [0.17, 0.06, 0.32], cloudLit: [0.35, 0.25, 0.6], cloudShade: [0.08, 0.05, 0.2], sun: [0.4, 1, 0.95], depth: 0.15 },
    cast: {
      ...base,
      outline: '#00E5FF',
      feature: '#00E5FF',
      dark: '#05030F',
      eyeWhite: '#E8FDFF',
      impTop: '#2A1A55',
      impBottom: '#0B0820',
      boltA: '#FF2BD6',
      boltB: '#B000FF',
      nimbusTop: '#1E3A66',
      nimbusBottom: '#0B1630',
      swiftA: '#39FF88',
      swiftB: '#00C26E',
      swiftC: '#006B3C',
      belly: '#0B0820',
      helmetA: '#2A1A55',
      helmetB: '#0B0820',
      visor: '#FF2BD6',
      ghost: '#7DF9FF',
      line: '#7DF9FF',
      glow: true,
    },
    css: { signal: '#ff2bd6', signal2: '#00e5ff' },
  },
  ink: {
    id: 'ink',
    swatch: ['#f3ede0', '#1a1a1a', '#d9381e'],
    sky: { top: [0.86, 0.82, 0.74], mid: [0.94, 0.91, 0.84], low: [0.98, 0.96, 0.9], cloudLit: [1, 1, 1], cloudShade: [0.82, 0.78, 0.7], sun: [0.85, 0.3, 0.2], depth: 0.08 },
    cast: {
      ...base,
      outline: '#1A1A1A',
      feature: '#1A1A1A',
      dark: '#1A1A1A',
      impTop: '#FFFFFF',
      impBottom: '#E9E2D3',
      boltA: '#D9381E',
      boltB: '#D9381E',
      nimbusTop: '#FFFFFF',
      nimbusBottom: '#EFE8DA',
      swiftA: '#FFFFFF',
      swiftB: '#F1EADB',
      swiftC: '#C9BFA9',
      belly: '#D9381E',
      helmetA: '#F4EFE6',
      helmetB: '#CFC6B3',
      visor: '#D9381E',
      ghost: '#FFFFFF',
      line: '#1A1A1A',
    },
    css: { signal: '#d9381e', signal2: '#1a1a1a' },
  },
  gold: {
    id: 'gold',
    swatch: ['#3a2a06', '#ffd34d', '#ffffff'],
    sky: { top: [0.12, 0.08, 0.02], mid: [0.55, 0.38, 0.1], low: [1, 0.85, 0.5], cloudLit: [1, 0.95, 0.75], cloudShade: [0.6, 0.45, 0.2], sun: [1, 0.95, 0.7], depth: 0.3 },
    cast: {
      ...base,
      outline: '#3A2A06',
      feature: '#3A2A06',
      dark: '#3A2A06',
      impTop: '#FFF3C4',
      impBottom: '#E0B23A',
      boltA: '#FFFFFF',
      boltB: '#FFD34D',
      nimbusTop: '#FFFBEA',
      nimbusBottom: '#F7DC8A',
      swiftA: '#FFE680',
      swiftB: '#E5A800',
      swiftC: '#8A5A00',
      belly: '#FFF7DA',
      helmetA: '#F2C94C',
      helmetB: '#8A6400',
      visor: '#FFFFFF',
      ghost: '#FFE9A8',
    },
    css: { signal: '#e5a800', signal2: '#ffe680' },
  },
};

export const paletteFor = (id: string): Palette => PALETTES[id] ?? PALETTES.sky!;

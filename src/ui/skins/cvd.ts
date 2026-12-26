/**
 * Colour-blind friendly feedback colours (hit / miss, on target / off target).
 *
 * The default pair is green vs red, which people with red-green colour blindness
 * (about 1 in 12 men) can barely tell apart. The colour-blind pair is sky blue vs
 * orange from the Okabe-Ito palette. `simulate` uses the Machado et al. (2009)
 * matrices at full severity so tests can check the difference holds.
 */
export interface FeedbackColors {
  good: string;
  bad: string;
}

export const FEEDBACK: { standard: FeedbackColors; cvd: FeedbackColors } = {
  standard: { good: '#36E2A1', bad: '#FF3B5C' },
  cvd: { good: '#56B4E9', bad: '#E69F00' },
};

export const feedbackColors = (colourBlind: boolean): FeedbackColors => (colourBlind ? FEEDBACK.cvd : FEEDBACK.standard);

export const CVD_TYPES = ['protan', 'deutan', 'tritan'] as const;
export type CvdType = (typeof CVD_TYPES)[number];

type M3 = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
const MACHADO: Record<CvdType, M3> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

type Lin = [number, number, number];
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = (c: number) => Math.min(1, Math.max(0, c));

function parse(hex: string): Lin {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1]!, 16);
  return [toLin(((n >> 16) & 255) / 255), toLin(((n >> 8) & 255) / 255), toLin((n & 255) / 255)];
}

function format(l: Lin): string {
  return '#' + l.map((c) => Math.round(clamp(toSrgb(clamp(c))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** How a colour looks to someone with this kind of colour blindness. */
export function simulate(hex: string, type: CvdType): string {
  const l = parse(hex);
  const m = MACHADO[type];
  return format(m.map((row) => row[0] * l[0] + row[1] * l[1] + row[2] * l[2]) as Lin);
}

function lab(hex: string): Lin {
  const [r, g, b] = parse(hex);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIE76 colour difference: about 2 is just noticeable, 50+ is obviously different. */
export function deltaE(a: string, b: string): number {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Where the booth keeps the setting (the second screen reads it too). */
export const CVD_KEY = 'cc:cvd';

export function readColourBlind(search: string): boolean {
  if (new URLSearchParams(search).get('cvd') === '1') return true;
  try {
    return localStorage.getItem(CVD_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeColourBlind(on: boolean): void {
  try {
    if (on) localStorage.setItem(CVD_KEY, '1');
    else localStorage.removeItem(CVD_KEY);
  } catch {
    /* storage blocked: the setting lasts for this visit only */
  }
}

/** Points the CSS colour tokens at the chosen pair. */
export function applyFeedbackCss(el: HTMLElement, fc: FeedbackColors): void {
  el.style.setProperty('--good', fc.good);
  el.style.setProperty('--bad', fc.bad);
}

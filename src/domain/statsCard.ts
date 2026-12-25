import { clamp } from './math';
import { INITIALS_ALPHABET } from './initials';

/**
 * Offline stats card. The whole card is packed into 24 bytes, CRC-checked and
 * base64url-encoded into a URL *fragment*, so a phone scanning the QR code
 * renders it from a static page: the booth never needs a network.
 */
export const CARD_VERSION = 1;
const BYTES = 24;
const EPOCH_DAY = Date.UTC(2026, 0, 1);

export interface StatsCard {
  version: number;
  clutch: number;
  flick: number;
  track: number;
  hold: number;
  hits: number;
  targets: number;
  flickMs: number;
  trackPct: number;
  reactionMs: number;
  tipId: number;
  initials: string;
  day: string;
  rank: number;
}

const u8 = (v: number) => clamp(Math.round(v), 0, 255);
const u16 = (v: number, max = 65535) => clamp(Math.round(v), 0, max);

function crc8(bytes: Uint8Array, len: number): number {
  let c = 0;
  for (let i = 0; i < len; i++) {
    c ^= bytes[i] as number;
    for (let b = 0; b < 8; b++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
  }
  return c;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toB64url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2;
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const chunk = s.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) n = (n << 6) | (k < chunk.length ? B64.indexOf(chunk[k] as string) : 0);
    out.push((n >> 16) & 255);
    if (chunk.length > 2) out.push((n >> 8) & 255);
    if (chunk.length > 3) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

const put16 = (b: Uint8Array, i: number, v: number) => {
  b[i] = (v >> 8) & 255;
  b[i + 1] = v & 255;
};
const get16 = (b: Uint8Array, i: number) => ((b[i] as number) << 8) | (b[i + 1] as number);

const dayToNum = (day: string) => {
  const t = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(t) ? u16((t - EPOCH_DAY) / 86_400_000) : 0;
};
const numToDay = (n: number) => new Date(EPOCH_DAY + n * 86_400_000).toISOString().slice(0, 10);

const ALLOWED = `${INITIALS_ALPHABET}?`;

export function encodeCard(c: StatsCard): string {
  const b = new Uint8Array(BYTES);
  b[0] = CARD_VERSION;
  put16(b, 1, u16(c.clutch, 1000));
  put16(b, 3, u16(c.flick, 1000));
  put16(b, 5, u16(c.track, 1000));
  put16(b, 7, u16(c.hold, 1000));
  b[9] = u8(c.hits);
  b[10] = u8(c.targets);
  put16(b, 11, u16(c.flickMs, 9999));
  b[13] = u8(clamp(c.trackPct, 0, 100));
  put16(b, 14, u16(c.reactionMs, 9999));
  b[16] = u8(c.tipId);
  const ini = c.initials.toUpperCase().padEnd(3, '?').slice(0, 3);
  for (let i = 0; i < 3; i++) {
    const ch = ini[i] as string;
    b[17 + i] = (ALLOWED.includes(ch) ? ch : '?').charCodeAt(0);
  }
  put16(b, 20, dayToNum(c.day));
  b[22] = u8(c.rank);
  b[23] = crc8(b, BYTES - 1);
  return toB64url(b);
}

export function decodeCard(s: string): StatsCard | null {
  const b = fromB64url(s);
  if (!b || b.length !== BYTES) return null;
  if (b[0] !== CARD_VERSION || crc8(b, BYTES - 1) !== b[23]) return null;
  const initials = String.fromCharCode(b[17] as number, b[18] as number, b[19] as number);
  if (![...initials].every((ch) => ALLOWED.includes(ch))) return null;
  return {
    version: b[0],
    clutch: get16(b, 1),
    flick: get16(b, 3),
    track: get16(b, 5),
    hold: get16(b, 7),
    hits: b[9] as number,
    targets: b[10] as number,
    flickMs: get16(b, 11),
    trackPct: b[13] as number,
    reactionMs: get16(b, 14),
    tipId: b[16] as number,
    initials,
    day: numToDay(get16(b, 20)),
    rank: b[22] as number,
  };
}

/** Card URL: the data lives in the #fragment, which browsers never send to a server. */
export function cardUrl(base: string, c: StatsCard): string {
  return `${base}#c${CARD_VERSION}.${encodeCard(c)}`;
}

/** Parse a location.hash like "#c1.xxxx". */
export function cardFromHash(hash: string): StatsCard | null {
  const m = /^#?c(\d+)\.([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m || Number(m[1]) !== CARD_VERSION) return null;
  return decodeCard(m[2] as string);
}

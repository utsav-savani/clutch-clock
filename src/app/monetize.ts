/**
 * Room for sponsors and a skins shop, ready for a real ad network or payment
 * provider later. Nothing here takes money or loads third-party ads:
 *
 *  - Sponsor slots show creatives from public/monetize.json, or a clearly marked
 *    placeholder. Images must be served by the game itself (no trackers), and
 *    nothing is clickable, because a booth kiosk must never navigate away.
 *  - The store is a port. NoStore says purchases are unavailable; a real
 *    provider would implement buy() and call grant() on success.
 *
 * The GRID match data behind Real Clutch may not be used commercially, ads
 * included. ADS_LIVE turns real ads on and, with it, turns Real Clutch off.
 */
import { SKINS } from '../domain/skins';
import type { KeyValueStore } from './ports';

export type AdSlot = 'attract' | 'results' | 'board';
export const AD_SLOTS: readonly AdSlot[] = ['attract', 'results', 'board'];
export const AD_SIZES: Record<AdSlot, string> = { attract: '320×50', results: '728×90', board: '300×250' };

export interface SponsorCreative {
  slot: AdSlot;
  headline: string;
  sub?: string;
  /** Same-origin image path only (./ or /). */
  image?: string;
  placeholder: boolean;
}

export interface MonetizeConfig {
  sponsors: SponsorCreative[];
  /** Price label per skin id, as the store will show it. Missing = "Coming soon". */
  prices: Record<string, string>;
}

export const ADS_LIVE = import.meta.env.VITE_ADS_LIVE === '1';

export function placeholder(slot: AdSlot): SponsorCreative {
  return { slot, headline: 'Your brand here', sub: `Sponsor slot · ${AD_SIZES[slot]}`, placeholder: true };
}

const str = (v: unknown, max = 80): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export function parseMonetize(json: unknown): MonetizeConfig {
  const o = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  const sponsors: SponsorCreative[] = [];
  if (Array.isArray(o.sponsors))
    for (const raw of o.sponsors) {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const slot = r.slot as AdSlot;
      const headline = str(r.headline);
      if (!AD_SLOTS.includes(slot) || !headline) continue;
      const img = str(r.image, 200);
      const c: SponsorCreative = { slot, headline, placeholder: false };
      const sub = str(r.sub, 120);
      if (sub) c.sub = sub;
      if (img && /^\.?\//.test(img) && !img.startsWith('//')) c.image = img;
      sponsors.push(c);
    }
  const prices: Record<string, string> = {};
  if (o.prices && typeof o.prices === 'object')
    for (const [id, v] of Object.entries(o.prices as Record<string, unknown>)) {
      const label = str(v, 16);
      if (label && SKINS.some((s) => s.id === id)) prices[id] = label;
    }
  return { sponsors, prices };
}

/** The creative to show in a slot at time t: the slot's sponsors in turn, or the placeholder. */
export function rotate(list: readonly SponsorCreative[], slot: AdSlot, tMs: number, everyMs: number): SponsorCreative {
  const mine = list.filter((s) => s.slot === slot);
  if (!mine.length) return placeholder(slot);
  return mine[Math.floor(Math.max(0, tMs) / everyMs) % mine.length]!;
}

export type BuyResult = 'bought' | 'unavailable' | 'cancelled';

export interface Store {
  owned(): Set<string>;
  buy(skinId: string): Promise<BuyResult>;
}

const OWNED = 'cc:owned';

/** No payments: every purchase is unavailable. Keeps the owned list so a real provider can slot in. */
export class NoStore implements Store {
  constructor(private readonly kv: KeyValueStore) {}

  owned(): Set<string> {
    try {
      const v = JSON.parse(this.kv.getItem(OWNED) ?? '[]') as unknown;
      return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }

  /** For a real payment provider to call after a successful purchase. */
  grant(skinId: string): void {
    const s = this.owned();
    s.add(skinId);
    try {
      this.kv.setItem(OWNED, JSON.stringify([...s]));
    } catch {
      /* storage full: the grant lasts for this session only */
    }
  }

  buy(_skinId: string): Promise<BuyResult> {
    return Promise.resolve('unavailable');
  }
}

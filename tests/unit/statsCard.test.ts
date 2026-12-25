import { encodeCard, decodeCard, cardUrl, CARD_VERSION } from '../../src/domain/statsCard';
import type { StatsCard } from '../../src/domain/statsCard';

const card: StatsCard = {
  version: CARD_VERSION,
  clutch: 812,
  flick: 845,
  track: 760,
  hold: 820,
  hits: 47,
  targets: 51,
  flickMs: 433,
  trackPct: 71,
  reactionMs: 246,
  tipId: 3,
  initials: 'UTS',
  day: '2027-01-10',
  rank: 2,
};

describe('offline stats card codec', () => {
  it('round-trips a card exactly', () => {
    expect(decodeCard(encodeCard(card))).toEqual(card);
  });
  it('is short and URL-safe so the QR stays scannable', () => {
    const s = encodeCard(card);
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(s.length).toBeLessThanOrEqual(40);
  });
  it('clamps out-of-range values instead of corrupting the card', () => {
    const wild = { ...card, clutch: 99999, hits: 900, trackPct: 140, reactionMs: -5, rank: 0 };
    const d = decodeCard(encodeCard(wild))!;
    expect(d.clutch).toBe(1000);
    expect(d.hits).toBe(255);
    expect(d.trackPct).toBe(100);
    expect(d.reactionMs).toBe(0);
  });
  it('rejects tampered or truncated data via its checksum', () => {
    const s = encodeCard(card);
    const flipped = (s[5] === 'A' ? 'B' : 'A');
    expect(decodeCard(s.slice(0, 5) + flipped + s.slice(6))).toBeNull();
    expect(decodeCard(s.slice(0, 10))).toBeNull();
    expect(decodeCard('')).toBeNull();
    expect(decodeCard('!!!')).toBeNull();
  });
  it('builds a card URL with the data in the fragment so nothing hits a server', () => {
    const url = cardUrl('https://example.com/card.html', card);
    expect(url.startsWith('https://example.com/card.html#c1.')).toBe(true);
    expect(decodeCard(url.split('#c1.')[1]!)).toEqual(card);
  });
});

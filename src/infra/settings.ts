import { defaultConfig, withOverrides } from '../domain/config';
import type { GameConfig } from '../domain/config';

/**
 * Runtime switches from the URL (booth staff can bookmark them):
 *   ?quick=1    6-second drills for demos and e2e tests
 *   ?seed=123   fixed run seed (reproducible runs)
 *   ?test=1     exposes a read-only test hook on window.__cc
 *   ?mute=1     start muted
 *   ?big=1      larger targets (accessibility)
 *   ?autoplay=1 with ?test=1: a bot plays forever (soak test)
 */
export interface Settings {
  config: GameConfig;
  seed: number | null;
  test: boolean;
  mute: boolean;
  quick: boolean;
  big: boolean;
  autoplay: boolean;
  cardBaseUrl: string;
}

export function readSettings(search: string, origin: string, pathname: string): Settings {
  const q = new URLSearchParams(search);
  const quick = q.get('quick') === '1';
  const big = q.get('big') === '1';
  let config = defaultConfig;
  if (quick)
    config = withOverrides(config, {
      flick: { durationMs: 6000 },
      track: { durationMs: 6000 },
      hold: { durationMs: 6000, minDelayMs: 400, maxDelayMs: 900 },
      timing: { briefMs: 900, resultsMs: 20000, afterSaveMs: 4000 },
    });
  if (big)
    config = withOverrides(config, {
      flick: { radius: config.flick.radius * 1.4 },
      track: { radius: config.track.radius * 1.3 },
      hold: { radius: config.hold.radius * 1.4 },
    });
  const seedRaw = q.get('seed');
  const base = pathname.replace(/[^/]*$/, '');
  const cardBaseUrl = (import.meta.env.VITE_CARD_URL as string | undefined) || `${origin}${base}card.html`;
  return {
    config,
    seed: seedRaw !== null && /^\d+$/.test(seedRaw) ? Number(seedRaw) : null,
    test: q.get('test') === '1',
    mute: q.get('mute') === '1',
    quick,
    big,
    autoplay: q.get('test') === '1' && q.get('autoplay') === '1',
    cardBaseUrl,
  };
}

import type { RunSummary } from '../domain/machine';
import { CARD_VERSION } from '../domain/statsCard';
import type { StatsCard } from '../domain/statsCard';

export function buildCard(s: RunSummary, initials: string, rank: number, day: string): StatsCard {
  const { flick, track, hold } = s.stats;
  return {
    version: CARD_VERSION,
    clutch: s.clutch,
    flick: flick.sub,
    track: track.sub,
    hold: hold.sub,
    hits: Math.min(255, flick.hits),
    targets: Math.min(255, flick.targets),
    flickMs: flick.meanTimeMs,
    trackPct: Math.round(track.percent),
    reactionMs: hold.meanReactionMs,
    tipId: s.tip.id,
    initials,
    day,
    rank: Math.min(255, rank),
  };
}

import type { ScoringConfig } from './config';
import { clamp, inverseLerp, mean } from './math';
import type { FlickResult, FlickStats, HoldResult, HoldStats, TrackResult, TrackStats } from './results';

const toSub = (ratio: number) => Math.round(clamp(ratio, 0, 1) * 1000);

/** 1 at (or faster than) the fast bound, 0 at (or slower than) the slow bound. */
export function flickSpeedFactor(timeMs: number, cfg: ScoringConfig): number {
  return inverseLerp(cfg.flickSlowMs, cfg.flickFastMs, timeMs);
}

/** `durationMs` scales the par so short (quick-mode) drills score on the same scale. */
export function scoreFlick(r: FlickResult, cfg: ScoringConfig, durationMs = 30_000): FlickStats {
  let points = 0;
  let hits = 0;
  let misclicks = 0;
  const times: number[] = [];
  const along: number[] = [];
  const lateral: number[] = [];
  for (const t of r.targets) {
    misclicks += t.misclicks;
    if (t.firstClick) {
      along.push(t.firstClick.along);
      lateral.push(t.firstClick.lateral);
    }
    if (t.hit && t.timeMs !== null) {
      hits++;
      times.push(t.timeMs);
      points += cfg.flickHitPoints + cfg.flickSpeedPoints * flickSpeedFactor(t.timeMs, cfg);
    }
  }
  points -= misclicks * cfg.flickMisclickPenalty;
  const clicks = hits + misclicks;
  return {
    sub: toSub(points / (cfg.flickPar * (durationMs / 30_000))),
    hits,
    targets: r.targets.length,
    clicks,
    accuracy: clicks === 0 ? 0 : hits / clicks,
    meanTimeMs: Math.round(mean(times)),
    meanAlong: mean(along),
    meanLateral: mean(lateral),
  };
}

export function scoreTrack(r: TrackResult, cfg: ScoringConfig): TrackStats {
  const ratio = r.durationMs > 0 ? r.onTargetMs / r.durationMs : 0;
  return { sub: toSub(ratio / cfg.trackPar), percent: ratio * 100, meanSignedLag: r.meanSignedLag };
}

export function holdPeekScore(reactionMs: number, cfg: ScoringConfig): number {
  return inverseLerp(cfg.holdWorstMs, cfg.holdBestMs, reactionMs) * 1000;
}

export function scoreHold(r: HoldResult, cfg: ScoringConfig): HoldStats {
  const per = r.peeks.map((p) => (p.hit && p.reactionMs !== null ? holdPeekScore(p.reactionMs, cfg) : 0));
  const hitTimes = r.peeks.filter((p) => p.hit && p.reactionMs !== null).map((p) => p.reactionMs as number);
  const raw = per.length === 0 ? 0 : mean(per) - r.falseStarts * cfg.holdFalseStartPenalty;
  return {
    sub: Math.round(clamp(raw, 0, 1000)),
    meanReactionMs: Math.round(mean(hitTimes)),
    hits: hitTimes.length,
    peeks: r.peeks.length,
    falseStarts: r.falseStarts,
  };
}

export interface SubScores {
  flick: number;
  track: number;
  hold: number;
}

export function clutchScore(s: SubScores, cfg: ScoringConfig): number {
  const w = cfg.weights;
  return Math.round(clamp(s.flick * w.flick + s.track * w.track + s.hold * w.hold, 0, 1000));
}

export interface Tier {
  name: string;
  min: number;
}

/** Original sky-themed tiers (no game-brand rank names). */
export const TIERS: readonly Tier[] = [
  { name: 'Cloudbreaker', min: 900 },
  { name: 'Storm', min: 750 },
  { name: 'Gale', min: 550 },
  { name: 'Breeze', min: 300 },
  { name: 'Drizzle', min: 0 },
];

export function tierFor(score: number): Tier {
  return TIERS.find((t) => score >= t.min) ?? (TIERS[TIERS.length - 1] as Tier);
}

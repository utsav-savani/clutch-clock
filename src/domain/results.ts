/** Raw drill outcomes (what happened) and derived run stats (what it means). */

export interface ClickOffset {
  /** Distance past (+) or short of (−) the target centre, along the flick direction. */
  along: number;
  /** Sideways error, perpendicular to the flick direction. */
  lateral: number;
}

export interface FlickTargetResult {
  hit: boolean;
  timeMs: number | null;
  misclicks: number;
  firstClick: ClickOffset | null;
  /** Where the target was, where the flick started, and when (drill time), for the miss replay. */
  pos: { x: number; y: number };
  origin: { x: number; y: number };
  bornAt: number;
  firstClickAt: number | null;
}

export interface FlickResult {
  kind: 'flick';
  targets: FlickTargetResult[];
}

export interface TrackResult {
  kind: 'track';
  durationMs: number;
  onTargetMs: number;
  /** Mean offset along the target's velocity while held: negative = trailing behind. */
  meanSignedLag: number;
  meanOffDistance: number;
}

export interface HoldPeekResult {
  hit: boolean;
  reactionMs: number | null;
}

export interface HoldResult {
  kind: 'hold';
  peeks: HoldPeekResult[];
  falseStarts: number;
}

export type DrillKind = 'flick' | 'track' | 'hold';

export interface FlickStats {
  sub: number;
  hits: number;
  targets: number;
  clicks: number;
  accuracy: number;
  meanTimeMs: number;
  meanAlong: number;
  meanLateral: number;
}

export interface TrackStats {
  sub: number;
  percent: number;
  meanSignedLag: number;
}

export interface HoldStats {
  sub: number;
  meanReactionMs: number;
  hits: number;
  peeks: number;
  falseStarts: number;
}

export interface RunStats {
  flick: FlickStats;
  track: TrackStats;
  hold: HoldStats;
}

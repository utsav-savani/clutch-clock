import type { Vec2 } from './math';

/** The game plays in a fixed 16:9 arena; the UI letterboxes it onto any screen. */
export const ARENA = { width: 1600, height: 900 } as const;

export interface FlickConfig {
  durationMs: number;
  targetLifeMs: number;
  radius: number;
  margin: number;
  minFlickDistance: number;
  maxFlickDistance: number;
}

export interface TrackConfig {
  durationMs: number;
  radius: number;
  margin: number;
  /** Upper bound on target speed, arena units per second. */
  maxSpeed: number;
}

export interface HoldConfig {
  durationMs: number;
  radius: number;
  minDelayMs: number;
  maxDelayMs: number;
  peekWindowMs: number;
  /** Fixed "angles" (doorways) a target can peek from. */
  angles: readonly Vec2[];
}

export interface ScoringConfig {
  flickFastMs: number;
  flickSlowMs: number;
  flickHitPoints: number;
  flickSpeedPoints: number;
  flickMisclickPenalty: number;
  flickPar: number;
  /** On-target ratio that earns a full track score. */
  trackPar: number;
  holdBestMs: number;
  holdWorstMs: number;
  holdFalseStartPenalty: number;
  weights: { flick: number; track: number; hold: number };
}

export interface TimingConfig {
  briefMs: number;
  resultsMs: number;
  afterSaveMs: number;
  /** No input on a menu screen for this long returns to attract mode. */
  idleMs: number;
  /** No input during a drill for this long abandons the run. */
  drillIdleMs: number;
  /** Frame gaps longer than this are clamped (tab hidden, debugger, GC). */
  maxDtMs: number;
  introRadius: number;
}

export interface GameConfig {
  flick: FlickConfig;
  track: TrackConfig;
  hold: HoldConfig;
  scoring: ScoringConfig;
  timing: TimingConfig;
}

export const defaultConfig: GameConfig = {
  flick: {
    durationMs: 30_000,
    targetLifeMs: 1_200,
    radius: 34,
    margin: 90,
    minFlickDistance: 260,
    maxFlickDistance: 720,
  },
  track: { durationMs: 30_000, radius: 46, margin: 110, maxSpeed: 900 },
  hold: {
    durationMs: 30_000,
    radius: 38,
    minDelayMs: 700,
    maxDelayMs: 2_400,
    peekWindowMs: 900,
    angles: [
      { x: 330, y: 520 },
      { x: 800, y: 300 },
      { x: 1270, y: 520 },
    ],
  },
  scoring: {
    flickFastMs: 250,
    flickSlowMs: 1_200,
    flickHitPoints: 10,
    flickSpeedPoints: 10,
    flickMisclickPenalty: 3,
    flickPar: 1_100,
    trackPar: 0.85,
    holdBestMs: 180,
    holdWorstMs: 700,
    holdFalseStartPenalty: 40,
    weights: { flick: 0.4, track: 0.3, hold: 0.3 },
  },
  timing: {
    briefMs: 1_800,
    resultsMs: 30_000,
    afterSaveMs: 8_000,
    idleMs: 15_000,
    drillIdleMs: 10_000,
    maxDtMs: 100,
    introRadius: 70,
  },
};

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** Merge overrides (e.g. shorter drills for e2e tests or a staff "quick mode"). */
export function withOverrides(base: GameConfig, o: DeepPartial<GameConfig>): GameConfig {
  return {
    flick: { ...base.flick, ...o.flick },
    track: { ...base.track, ...o.track },
    hold: { ...base.hold, ...(o.hold as Partial<HoldConfig>) },
    scoring: { ...base.scoring, ...o.scoring, weights: { ...base.scoring.weights, ...o.scoring?.weights } },
    timing: { ...base.timing, ...o.timing },
  };
}

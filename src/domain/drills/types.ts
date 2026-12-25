import type { Vec2 } from '../math';

export type TargetKind = 'intro' | 'flick' | 'track' | 'peek';

/** What the renderer needs to draw a target. Plain data, safe to share. */
export interface TargetView {
  id: number;
  kind: TargetKind;
  pos: Vec2;
  r: number;
  ageMs: number;
  /** Total lifetime, when the target times out; null if it doesn't. */
  lifeMs: number | null;
  vel?: Vec2;
  engaged?: boolean;
}

export type DrillEvent =
  | { type: 'spawn'; id: number; pos: Vec2 }
  | { type: 'hit'; id: number; pos: Vec2; timeMs: number; quality: number }
  | { type: 'miss'; pos: Vec2 }
  | { type: 'expire'; id: number; pos: Vec2 }
  | { type: 'falseStart'; pos: Vec2 }
  | { type: 'engage' }
  | { type: 'disengage' };

import type { FlickConfig } from '../config';
import { ARENA } from '../config';
import { add, dist, dot, norm, perp, scale, sub, vec } from '../math';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import type { FlickResult, FlickTargetResult } from '../results';
import type { DrillEvent, TargetView } from './types';

interface LiveTarget {
  id: number;
  pos: Vec2;
  origin: Vec2;
  bornAt: number;
  record: FlickTargetResult;
}

/**
 * Flick drill: one static target at a time, each a real flick away from the last.
 * The sequence depends only on the seed (a fixed course the leader's ghost shares).
 * Records time-to-hit and where the first click of each flick landed relative
 * to the flick direction, which drives the overshoot/undershoot diagnosis.
 */
export class FlickDrill {
  private elapsed = 0;
  private nextId = 1;
  private live: LiveTarget | null = null;
  private cursor: Vec2;
  /** The course: each target is placed relative to the previous target, never to the cursor. */
  private prevPos: Vec2 = vec(ARENA.width / 2, ARENA.height / 2);
  private readonly records: FlickTargetResult[] = [];

  constructor(
    private readonly cfg: FlickConfig,
    private readonly rng: Rng,
    startCursor: Vec2,
  ) {
    this.cursor = startCursor;
    this.spawn();
  }

  get done(): boolean {
    return this.elapsed >= this.cfg.durationMs;
  }
  get timeLeftMs(): number {
    return Math.max(0, this.cfg.durationMs - this.elapsed);
  }
  get elapsedMs(): number {
    return this.elapsed;
  }

  targets(): TargetView[] {
    const t = this.live;
    if (!t) return [];
    return [{ id: t.id, kind: 'flick', pos: t.pos, r: this.cfg.radius, ageMs: this.elapsed - t.bornAt, lifeMs: this.cfg.targetLifeMs }];
  }

  update(dtMs: number, cursor: Vec2): DrillEvent[] {
    if (this.done) return [];
    this.cursor = cursor;
    this.elapsed = Math.min(this.cfg.durationMs, this.elapsed + dtMs);
    const events: DrillEvent[] = [];
    const t = this.live;
    if (t && this.elapsed - t.bornAt >= this.cfg.targetLifeMs) {
      events.push({ type: 'expire', id: t.id, pos: t.pos });
      this.records.push(t.record);
      this.live = null;
    }
    if (this.done) {
      this.finishLive();
      return events;
    }
    if (!this.live) events.push(this.spawn());
    return events;
  }

  pointerDown(pos: Vec2): DrillEvent[] {
    if (this.done) return [];
    this.cursor = pos;
    const t = this.live;
    if (!t) return [];
    const dir = norm(sub(t.pos, t.origin));
    const off = sub(pos, t.pos);
    if (!t.record.firstClick) {
      t.record.firstClick = { along: dot(off, dir), lateral: dot(off, perp(dir)) };
      t.record.firstClickAt = this.elapsed;
    }
    const d = dist(pos, t.pos);
    if (d <= this.cfg.radius) {
      const timeMs = this.elapsed - t.bornAt;
      t.record.hit = true;
      t.record.timeMs = timeMs;
      this.records.push(t.record);
      this.live = null;
      return [{ type: 'hit', id: t.id, pos: t.pos, timeMs, quality: 1 - d / this.cfg.radius }, this.spawn()];
    }
    t.record.misclicks++;
    return [{ type: 'miss', pos }];
  }

  result(): FlickResult {
    return { kind: 'flick', targets: this.records.map((r) => ({ ...r, firstClick: r.firstClick && { ...r.firstClick }, pos: { ...r.pos }, origin: { ...r.origin } })) };
  }

  /** A target nobody interacted with when time ran out is dropped, not counted as a miss. */
  private finishLive(): void {
    const t = this.live;
    if (t && (t.record.misclicks > 0 || t.record.firstClick)) this.records.push(t.record);
    this.live = null;
  }

  private spawn(): DrillEvent {
    const { margin, minFlickDistance, maxFlickDistance } = this.cfg;
    const from = this.prevPos;
    let pos = vec(ARENA.width / 2, ARENA.height / 2);
    for (let i = 0; i < 40; i++) {
      const p = vec(this.rng.range(margin, ARENA.width - margin), this.rng.range(margin, ARENA.height - margin));
      const d = dist(p, from);
      pos = p;
      if (d >= minFlickDistance && d <= maxFlickDistance) break;
    }
    // Guarantee the minimum flick distance even if sampling failed.
    if (dist(pos, from) < minFlickDistance) {
      const away = norm(sub(pos, from));
      const dir = away.x === 0 && away.y === 0 ? vec(1, 0) : away;
      pos = clampToArena(add(from, scale(dir, minFlickDistance)), margin);
      if (dist(pos, from) < minFlickDistance) pos = clampToArena(add(from, scale(dir, -minFlickDistance)), margin);
    }
    this.prevPos = pos;
    const id = this.nextId++;
    const origin = this.cursor;
    this.live = {
      id,
      pos,
      origin,
      bornAt: this.elapsed,
      record: { hit: false, timeMs: null, misclicks: 0, firstClick: null, pos, origin, bornAt: this.elapsed, firstClickAt: null },
    };
    return { type: 'spawn', id, pos };
  }
}

function clampToArena(p: Vec2, margin: number): Vec2 {
  return vec(Math.min(Math.max(p.x, margin), ARENA.width - margin), Math.min(Math.max(p.y, margin), ARENA.height - margin));
}

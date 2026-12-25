import type { HoldConfig } from '../config';
import { dist } from '../math';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import type { HoldPeekResult, HoldResult } from '../results';
import type { DrillEvent, TargetView } from './types';

interface Peek {
  id: number;
  pos: Vec2;
  shownAt: number;
}

/**
 * Hold the Angle: targets peek from one of a few fixed doorways after a random
 * delay. Players learn to pre-aim the angle and react, not to spam-click:
 * a click with nothing showing is a false start. The peek schedule is fixed by
 * the seed, so a whole day's players face the same course.
 */
export class HoldDrill {
  private elapsed = 0;
  private nextId = 1;
  private peekNow: Peek | null = null;
  private nextPeekAt: number;
  private falseStarts = 0;
  private readonly peeks: HoldPeekResult[] = [];

  constructor(
    private readonly cfg: HoldConfig,
    private readonly rng: Rng,
  ) {
    this.nextPeekAt = this.delay();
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

  peek(): TargetView | null {
    const p = this.peekNow;
    if (!p) return null;
    return { id: p.id, kind: 'peek', pos: p.pos, r: this.cfg.radius, ageMs: this.elapsed - p.shownAt, lifeMs: this.cfg.peekWindowMs };
  }

  targets(): TargetView[] {
    const p = this.peek();
    return p ? [p] : [];
  }

  update(dtMs: number): DrillEvent[] {
    if (this.done) return [];
    this.elapsed = Math.min(this.cfg.durationMs, this.elapsed + dtMs);
    const events: DrillEvent[] = [];
    const p = this.peekNow;
    if (p && this.elapsed - p.shownAt >= this.cfg.peekWindowMs) {
      this.peeks.push({ hit: false, reactionMs: null });
      events.push({ type: 'expire', id: p.id, pos: p.pos });
      this.peekNow = null;
    }
    if (this.done) {
      this.peekNow = null; // a peek cut off by the buzzer is not counted
      return events;
    }
    if (!this.peekNow && this.elapsed >= this.nextPeekAt) {
      const last = this.lastPos;
      const choices = this.cfg.angles.filter((a) => !last || a.x !== last.x || a.y !== last.y);
      const pos = this.rng.pick(choices.length ? choices : this.cfg.angles);
      const id = this.nextId++;
      this.peekNow = { id, pos, shownAt: this.elapsed };
      this.lastPos = pos;
      // Fixed schedule: the next peek time never depends on how the player reacted,
      // so every player (and the leader's ghost) faces the same course.
      this.nextPeekAt = this.nextPeekAt + this.cfg.peekWindowMs + this.delay();
      events.push({ type: 'spawn', id, pos });
    }
    return events;
  }

  pointerDown(pos: Vec2): DrillEvent[] {
    if (this.done) return [];
    const p = this.peekNow;
    if (!p) {
      this.falseStarts++;
      return [{ type: 'falseStart', pos }];
    }
    const d = dist(pos, p.pos);
    if (d > this.cfg.radius) return [{ type: 'miss', pos }];
    const reactionMs = this.elapsed - p.shownAt;
    this.peeks.push({ hit: true, reactionMs });
    this.peekNow = null;
    return [{ type: 'hit', id: p.id, pos: p.pos, timeMs: reactionMs, quality: 1 - d / this.cfg.radius }];
  }

  result(): HoldResult {
    return { kind: 'hold', peeks: this.peeks.map((p) => ({ ...p })), falseStarts: this.falseStarts };
  }

  private lastPos: Vec2 | null = null;

  private delay(): number {
    return Math.round(this.rng.range(this.cfg.minDelayMs, this.cfg.maxDelayMs));
  }
}

import type { TrackConfig } from '../config';
import { ARENA } from '../config';
import { dist, dot, norm, sub, vec } from '../math';
import type { Vec2 } from '../math';
import type { Rng } from '../rng';
import type { TrackResult } from '../results';
import type { DrillEvent, TargetView } from './types';

interface Wave {
  amp: number;
  omega: number;
  phase: number;
}

/**
 * Track drill: one target glides along a smooth, seeded sum-of-sines path.
 * Time counts while the button is held and the cursor is on the target.
 * The speed bound is analytic (Σ amp·ω), so the path can never outrun maxSpeed.
 */
export class TrackDrill {
  private elapsed = 0;
  private onTarget = 0;
  private engaged = false;
  private lagSum = 0;
  private lagN = 0;
  private offSum = 0;
  private offN = 0;
  private readonly wx: Wave[];
  private readonly wy: Wave[];

  constructor(
    private readonly cfg: TrackConfig,
    rng: Rng,
  ) {
    const halfW = ARENA.width / 2 - cfg.margin;
    const halfH = ARENA.height / 2 - cfg.margin;
    const mix = [0.55, 0.3, 0.15];
    const make = (half: number): Wave[] =>
      mix.map((m, i) => ({ amp: half * m, omega: rng.range(0.55, 1.25) * (1 + i * 0.6), phase: rng.range(0, Math.PI * 2) }));
    this.wx = make(halfW);
    this.wy = make(halfH);
    const bound = (ws: Wave[]) => ws.reduce((s, w) => s + w.amp * w.omega, 0);
    const vmax = Math.hypot(bound(this.wx), bound(this.wy));
    const k = vmax > cfg.maxSpeed * 0.95 ? (cfg.maxSpeed * 0.95) / vmax : 1;
    for (const w of [...this.wx, ...this.wy]) w.omega *= k;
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

  target(): TargetView {
    const s = this.elapsed / 1000;
    return {
      id: 1,
      kind: 'track',
      pos: this.posAt(s),
      vel: this.velAt(s),
      r: this.cfg.radius,
      ageMs: this.elapsed,
      lifeMs: null,
      engaged: this.engaged,
    };
  }

  targets(): TargetView[] {
    return this.done ? [] : [this.target()];
  }

  update(dtMs: number, cursor: Vec2, held: boolean): DrillEvent[] {
    if (this.done) return [];
    const step = Math.min(dtMs, this.cfg.durationMs - this.elapsed);
    this.elapsed += step;
    const t = this.target();
    const on = held && dist(cursor, t.pos) <= t.r;
    if (on) this.onTarget += step;
    if (held && t.vel) {
      const speed = Math.hypot(t.vel.x, t.vel.y);
      if (speed > 1) {
        this.lagSum += dot(sub(cursor, t.pos), norm(t.vel));
        this.lagN++;
      }
      if (!on) {
        this.offSum += dist(cursor, t.pos);
        this.offN++;
      }
    }
    const events: DrillEvent[] = [];
    if (on !== this.engaged) events.push({ type: on ? 'engage' : 'disengage' });
    this.engaged = on;
    return events;
  }

  result(): TrackResult {
    return {
      kind: 'track',
      durationMs: this.elapsed >= this.cfg.durationMs ? this.cfg.durationMs : this.elapsed,
      onTargetMs: this.onTarget,
      meanSignedLag: this.lagN ? this.lagSum / this.lagN : 0,
      meanOffDistance: this.offN ? this.offSum / this.offN : 0,
    };
  }

  private posAt(s: number): Vec2 {
    const f = (ws: Wave[]) => ws.reduce((acc, w) => acc + w.amp * Math.sin(w.omega * s + w.phase), 0);
    return vec(ARENA.width / 2 + f(this.wx), ARENA.height / 2 + f(this.wy));
  }

  private velAt(s: number): Vec2 {
    const f = (ws: Wave[]) => ws.reduce((acc, w) => acc + w.amp * w.omega * Math.cos(w.omega * s + w.phase), 0);
    return vec(f(this.wx), f(this.wy));
  }
}

import type { GameConfig } from './config';
import { ARENA } from './config';
import { drillSeed } from './daily';
import { FlickDrill } from './drills/flick';
import { HoldDrill } from './drills/hold';
import { TrackDrill } from './drills/track';
import type { DrillEvent } from './drills/types';
import { vec } from './math';
import type { Vec2 } from './math';
import type { DrillKind } from './results';
import { Rng } from './rng';

/**
 * Run recording and ghost replay. A run is fully described by its seed plus the
 * mouse events per drill (drill-relative ms). Because each drill's course depends
 * only on the seed, replaying the events re-creates the run: that is the "ghost".
 */
export const REPLAY_VERSION = 1;
export const DRILLS: readonly DrillKind[] = ['flick', 'track', 'hold'];

/** k: 0 = move, 1 = down, 2 = up. Positions rounded to whole arena units. */
export interface RecEvent {
  t: number;
  k: 0 | 1 | 2;
  x: number;
  y: number;
}

export interface Recording {
  v: number;
  seed: number;
  drills: Record<DrillKind, RecEvent[]>;
}

const MOVE_EVERY_MS = 16;

export class Recorder {
  private drills: Record<DrillKind, RecEvent[]> = { flick: [], track: [], hold: [] };
  private cur: RecEvent[] | null = null;
  private lastMove = -Infinity;

  constructor(readonly seed: number) {}

  begin(d: DrillKind): void {
    this.cur = this.drills[d] = [];
    this.lastMove = -Infinity;
  }

  move(t: number, p: Vec2): void {
    if (!this.cur || t - this.lastMove < MOVE_EVERY_MS) return;
    this.lastMove = t;
    this.cur.push({ t: Math.round(t), k: 0, x: Math.round(p.x), y: Math.round(p.y) });
  }

  down(t: number, p: Vec2): void {
    this.cur?.push({ t: Math.round(t), k: 1, x: Math.round(p.x), y: Math.round(p.y) });
  }

  up(t: number, p: Vec2): void {
    this.cur?.push({ t: Math.round(t), k: 2, x: Math.round(p.x), y: Math.round(p.y) });
  }

  finish(): Recording {
    this.cur = null;
    return { v: REPLAY_VERSION, seed: this.seed, drills: this.drills };
  }
}

/** Compact text form: per drill a flat list of [Δt, k, x, y]. ~4 KB per minute of play. */
export function encodeRecording(r: Recording): string {
  const pack = (es: RecEvent[]) => {
    const out: number[] = [];
    let last = 0;
    for (const e of es) {
      out.push(e.t - last, e.k, e.x, e.y);
      last = e.t;
    }
    return out;
  };
  return JSON.stringify({ v: r.v, s: r.seed, f: pack(r.drills.flick), t: pack(r.drills.track), h: pack(r.drills.hold) });
}

export function decodeRecording(s: string): Recording | null {
  try {
    const o = JSON.parse(s) as { v: number; s: number; f: number[]; t: number[]; h: number[] };
    if (o.v !== REPLAY_VERSION || !Number.isInteger(o.s)) return null;
    const unpack = (a: unknown): RecEvent[] => {
      if (!Array.isArray(a) || a.length % 4 !== 0 || !a.every((n) => Number.isFinite(n))) throw new Error('bad');
      const out: RecEvent[] = [];
      let t = 0;
      for (let i = 0; i < a.length; i += 4) {
        t += a[i] as number;
        const k = a[i + 1] as number;
        if (k !== 0 && k !== 1 && k !== 2) throw new Error('bad');
        out.push({ t, k, x: a[i + 2] as number, y: a[i + 3] as number });
      }
      return out;
    };
    return { v: o.v, seed: o.s >>> 0, drills: { flick: unpack(o.f), track: unpack(o.t), hold: unpack(o.h) } };
  } catch {
    return null;
  }
}

/** Creates a drill exactly as the game does for a given run seed. */
export function createDrill(cfg: GameConfig, kind: DrillKind, runSeed: number, cursor: Vec2): FlickDrill | TrackDrill | HoldDrill {
  const rng = new Rng(drillSeed(runSeed, DRILLS.indexOf(kind)));
  return kind === 'flick' ? new FlickDrill(cfg.flick, rng, cursor) : kind === 'track' ? new TrackDrill(cfg.track, rng) : new HoldDrill(cfg.hold, rng);
}

export interface GhostLive {
  cursor: Vec2;
  held: boolean;
  hits: number;
  trackPct: number;
  reactionMs: number | null;
}

/** Plays a recording back in lockstep with a live drill. */
export class GhostRunner {
  private drill: FlickDrill | TrackDrill | HoldDrill | null = null;
  private kind: DrillKind | null = null;
  private events: RecEvent[] = [];
  private idx = 0;
  private now = 0;
  private cur: Vec2 = vec(ARENA.width / 2, ARENA.height / 2);
  private held = false;
  private live: GhostLive = { cursor: this.cur, held: false, hits: 0, trackPct: 0, reactionMs: null };
  private readonly done: Partial<Record<DrillKind, GhostLive>> = {};

  constructor(
    private readonly cfg: GameConfig,
    readonly recording: Recording,
  ) {}

  startDrill(kind: DrillKind): void {
    if (this.kind && this.drill) this.done[this.kind] = { ...this.live };
    this.kind = kind;
    this.events = this.recording.drills[kind];
    this.idx = 0;
    this.now = 0;
    this.held = false;
    const first = this.events[0];
    if (first) this.cur = vec(first.x, first.y);
    this.drill = createDrill(this.cfg, kind, this.recording.seed, this.cur);
    this.live = { cursor: this.cur, held: false, hits: 0, trackPct: 0, reactionMs: null };
  }

  /** Advances the ghost to drill time `t`, returning the ghost's drill events (for faint visuals). */
  advanceTo(t: number): DrillEvent[] {
    const d = this.drill;
    if (!d) return [];
    const out: DrillEvent[] = [];
    while (this.idx < this.events.length && (this.events[this.idx] as RecEvent).t <= t) {
      const e = this.events[this.idx++] as RecEvent;
      out.push(...this.step(e.t - this.now));
      this.cur = vec(e.x, e.y);
      if (e.k === 1) {
        this.held = true;
        if (d instanceof FlickDrill || d instanceof HoldDrill) out.push(...d.pointerDown(this.cur));
      } else if (e.k === 2) this.held = false;
    }
    out.push(...this.step(t - this.now));
    this.refresh(out);
    return out;
  }

  cursor(): Vec2 {
    return this.cur;
  }

  liveStats(): GhostLive {
    return this.live;
  }

  /** Whole-run totals (for tests and the results comparison). */
  totals(): { flickHits: number; trackPct: number; holdHits: number; holdReactionMs: number | null } {
    const all = { ...this.done, ...(this.kind ? { [this.kind]: this.live } : {}) } as Partial<Record<DrillKind, GhostLive>>;
    return {
      flickHits: all.flick?.hits ?? 0,
      trackPct: all.track?.trackPct ?? 0,
      holdHits: all.hold?.hits ?? 0,
      holdReactionMs: all.hold?.reactionMs ?? null,
    };
  }

  private step(dt: number): DrillEvent[] {
    const d = this.drill;
    if (!d || dt <= 0) return [];
    this.now += dt;
    return d instanceof FlickDrill ? d.update(dt, this.cur) : d instanceof TrackDrill ? d.update(dt, this.cur, this.held) : d.update(dt);
  }

  private refresh(events: DrillEvent[]): void {
    const d = this.drill;
    const l = this.live;
    for (const e of events) {
      if (e.type === 'hit') {
        l.hits++;
        if (d instanceof HoldDrill) l.reactionMs = Math.round(((l.reactionMs ?? 0) * (l.hits - 1) + e.timeMs) / l.hits);
      }
    }
    if (d instanceof TrackDrill && d.elapsedMs > 0) l.trackPct = (d.result().onTargetMs / d.elapsedMs) * 100;
    l.cursor = this.cur;
    l.held = this.held;
  }
}

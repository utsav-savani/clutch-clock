/**
 * Real Clutch: replay a real pro clutch round from official match data.
 *
 * The pro's kills become a timeline. Enemy k shows up when the pro finished
 * kill k-1 and the pro's own kill on them is the time to beat. Long waits in
 * the real round (rotations, a bomb timer) are squeezed and near-instant spray
 * transfers get a human floor, so the beat stays the pro's but stays playable.
 * Where each enemy stands comes from the real fight: its bearing from the pro
 * sets left/right, its distance sets height and size.
 *
 * Pure and deterministic: time only moves through tick(), input through down().
 */
import { clamp, lerp } from './math';
import type { Vec2 } from './math';

export interface ProKill {
  /** When the pro got this kill, ms after they became the last one alive. */
  atMs: number;
  /** Direction from the pro to the enemy, relative to the first enemy (degrees, + = right). */
  bearingDeg: number;
  distanceM: number;
  victim: string;
}

export interface ProClutch {
  id: string;
  player: string;
  team: string;
  opponent: string;
  event: string;
  stage: string;
  date: string;
  map: string;
  round: number;
  vs: number;
  kills: ProKill[];
}

export interface RealClutchConfig {
  arena: { width: number; height: number };
  margin: number;
  /** Countdown before the round goes live. */
  leadInMs: number;
  minGapMs: number;
  maxGapMs: number;
  /** How long past the pro's kill an enemy survives before it takes you down. */
  graceMs: number;
  /** Bearings beyond ± this map to the screen edge. */
  halfFovDeg: number;
  near: { m: number; r: number };
  far: { m: number; r: number };
}

export const REAL_CLUTCH_DEFAULTS: RealClutchConfig = {
  arena: { width: 1600, height: 900 },
  margin: 110,
  leadInMs: 2400,
  minGapMs: 550,
  maxGapMs: 2500,
  graceMs: 1200,
  halfFovDeg: 75,
  near: { m: 6, r: 50 },
  far: { m: 35, r: 30 },
};

export interface Slot {
  appearAt: number;
  deadline: number;
}

/** The pro timeline, squeezed: each enemy appears when the last one fell and is due when the pro killed it. */
export function schedule(c: ProClutch, cfg: RealClutchConfig): Slot[] {
  const out: Slot[] = [];
  let prevPro = 0;
  let t = 0;
  for (const k of c.kills) {
    const gap = clamp(k.atMs - prevPro, cfg.minGapMs, cfg.maxGapMs);
    out.push({ appearAt: t, deadline: t + gap });
    t += gap;
    prevPro = k.atMs;
  }
  return out;
}

export interface Placed extends Vec2 {
  r: number;
}

/** Screen spots for every enemy, kept apart so two never overlap. */
export function placeEnemies(c: ProClutch, cfg: RealClutchConfig): Placed[] {
  const W = cfg.arena.width;
  const H = cfg.arena.height;
  const out: Placed[] = [];
  for (const k of c.kills) {
    const nx = clamp(k.bearingDeg / cfg.halfFovDeg, -1, 1);
    const nd = clamp((k.distanceM - cfg.near.m) / (cfg.far.m - cfg.near.m), 0, 1);
    const r = lerp(cfg.near.r, cfg.far.r, nd);
    let x = W / 2 + nx * (W / 2 - cfg.margin);
    let y = lerp(H * 0.64, H * 0.32, nd);
    // Nudge away from earlier enemies along a fixed spiral until clear.
    for (let i = 0; i < 24 && out.some((o) => Math.hypot(o.x - x, o.y - y) <= o.r + r + 12); i++) {
      const a = i * 2.4;
      const d = (o: number) => (r + 40) * (1 + o / 6);
      x += Math.cos(a) * d(i);
      y += Math.sin(a) * d(i) * 0.6;
      x = clamp(x, cfg.margin, W - cfg.margin);
      y = clamp(y, cfg.margin, H - cfg.margin);
    }
    out.push({ x: clamp(x, cfg.margin, W - cfg.margin), y: clamp(y, cfg.margin, H - cfg.margin), r });
  }
  return out;
}

export type EnemyState = 'hidden' | 'up' | 'down';

export interface EnemyView {
  id: number;
  pos: Vec2;
  r: number;
  state: EnemyState;
  /** ms since it appeared (0 while hidden). */
  ageMs: number;
  /** ms from appearing to the pro's kill on it. */
  proWindowMs: number;
  victim: string;
}

export interface RealClutchView {
  phase: 'ready' | 'live' | 'done';
  /** ms of countdown left while ready; ms since go while live. */
  t: number;
  enemies: EnemyView[];
  alive: number;
}

export interface KillCompare {
  victim: string;
  /** The pro's kill time on the squeezed timeline. */
  proMs: number;
  youMs: number | null;
  /** Negative = you were faster than the pro. */
  deltaMs: number | null;
}

export interface RealClutchResult {
  outcome: 'outclutched' | 'clutched' | 'lost';
  kills: KillCompare[];
  misses: number;
  proTotalMs: number;
  youTotalMs: number | null;
}

export type RealClutchEvent = { type: 'appear'; id: number; pos: Vec2 } | { type: 'kill'; id: number; pos: Vec2; deltaMs: number } | { type: 'miss'; pos: Vec2 } | { type: 'end'; outcome: RealClutchResult['outcome'] };

export class RealClutchRun {
  private readonly slots: Slot[];
  private readonly spots: Placed[];
  private readonly killedAt: (number | null)[];
  private readonly shown: boolean[];
  private clock = 0; // ms since go; negative during the countdown
  private misses = 0;
  private res: RealClutchResult | null = null;

  constructor(
    readonly clutch: ProClutch,
    private readonly cfg: RealClutchConfig = REAL_CLUTCH_DEFAULTS,
  ) {
    this.slots = schedule(clutch, cfg);
    this.spots = placeEnemies(clutch, cfg);
    this.killedAt = clutch.kills.map(() => null);
    this.shown = clutch.kills.map(() => false);
    this.clock = -cfg.leadInMs;
  }

  get done(): boolean {
    return this.res !== null;
  }

  tick(dtMs: number): RealClutchEvent[] {
    if (this.res) return [];
    const out: RealClutchEvent[] = [];
    this.clock += Math.max(0, dtMs);
    if (this.clock < 0) return out;
    this.slots.forEach((s, i) => {
      if (!this.shown[i] && this.clock >= s.appearAt) {
        this.shown[i] = true;
        out.push({ type: 'appear', id: i, pos: { x: this.spots[i]!.x, y: this.spots[i]!.y } });
      }
    });
    const late = this.slots.findIndex((s, i) => this.killedAt[i] === null && this.clock > s.deadline + this.cfg.graceMs);
    if (late >= 0) this.finish('lost', out);
    return out;
  }

  down(p: Vec2): RealClutchEvent[] {
    if (this.res || this.clock < 0) return [];
    const out: RealClutchEvent[] = [];
    let best = -1;
    let bestD = Infinity;
    this.spots.forEach((s, i) => {
      if (!this.shown[i] || this.killedAt[i] !== null) return;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d <= s.r && d < bestD) {
        best = i;
        bestD = d;
      }
    });
    if (best < 0) {
      this.misses++;
      out.push({ type: 'miss', pos: p });
      return out;
    }
    this.killedAt[best] = this.clock;
    const s = this.spots[best]!;
    out.push({ type: 'kill', id: best, pos: { x: s.x, y: s.y }, deltaMs: this.clock - this.slots[best]!.deadline });
    if (this.killedAt.every((k) => k !== null)) {
      const faster = this.killedAt.every((k, i) => k! <= this.slots[i]!.deadline);
      this.finish(faster ? 'outclutched' : 'clutched', out);
    }
    return out;
  }

  private finish(outcome: RealClutchResult['outcome'], out: RealClutchEvent[]): void {
    const kills = this.clutch.kills.map((k, i) => {
      const you = this.killedAt[i] ?? null;
      const pro = this.slots[i]!.deadline;
      return { victim: k.victim, proMs: pro, youMs: you, deltaMs: you === null ? null : you - pro };
    });
    const all = this.killedAt.every((k) => k !== null);
    this.res = {
      outcome,
      kills,
      misses: this.misses,
      proTotalMs: this.slots[this.slots.length - 1]!.deadline,
      youTotalMs: all ? Math.max(...(this.killedAt as number[])) : null,
    };
    out.push({ type: 'end', outcome });
  }

  result(): RealClutchResult | null {
    return this.res;
  }

  view(): RealClutchView {
    const live = this.clock >= 0;
    const enemies = this.spots.map((s, i) => {
      const slot = this.slots[i]!;
      const state: EnemyState = this.killedAt[i] !== null ? 'down' : this.shown[i] ? 'up' : 'hidden';
      return {
        id: i,
        pos: { x: s.x, y: s.y },
        r: s.r,
        state,
        ageMs: this.shown[i] ? Math.max(0, (this.killedAt[i] ?? this.clock) - slot.appearAt) : 0,
        proWindowMs: slot.deadline - slot.appearAt,
        victim: this.clutch.kills[i]!.victim,
      };
    });
    return {
      phase: this.res ? 'done' : live ? 'live' : 'ready',
      t: live ? this.clock : -this.clock,
      enemies,
      alive: enemies.filter((e) => e.state !== 'down').length,
    };
  }
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Read the extracted rounds defensively: anything malformed is dropped, never thrown. */
export function parseClutches(json: unknown): ProClutch[] {
  const rounds = (json as { rounds?: unknown } | null)?.rounds;
  if (!Array.isArray(rounds)) return [];
  return rounds.filter((r): r is ProClutch => {
    if (!r || typeof r !== 'object') return false;
    const c = r as Record<string, unknown>;
    if (![c.id, c.player, c.team, c.opponent, c.event, c.stage, c.date, c.map].every(isStr)) return false;
    if (!isNum(c.round) || !isNum(c.vs) || !Array.isArray(c.kills) || c.kills.length < 1) return false;
    return c.kills.every((k: unknown) => {
      const q = k as Record<string, unknown> | null;
      return !!q && isNum(q.atMs) && isNum(q.bearingDeg) && isNum(q.distanceM) && isStr(q.victim);
    });
  });
}

/** Today's featured clutch (same for everyone today); `offset` steps to the next ones. */
export function pickClutch(list: readonly ProClutch[], dayKey: string, offset: number): ProClutch | null {
  if (!list.length) return null;
  let h = 2166136261;
  for (let i = 0; i < dayKey.length; i++) h = Math.imul(h ^ dayKey.charCodeAt(i), 16777619) >>> 0;
  const n = list.length;
  return list[(((h % n) + offset) % n + n) % n]!;
}

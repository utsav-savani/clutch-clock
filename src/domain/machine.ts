import type { GameConfig } from './config';
import { ARENA } from './config';
import { diagnose } from './diagnosis';
import type { Tip } from './diagnosis';
import { FlickDrill } from './drills/flick';
import { createDrill, GhostRunner, Recorder, REPLAY_VERSION } from './replay';
import type { Recording, GhostLive } from './replay';
import { worstFlick } from './missReplay';
import type { MissReplay } from './missReplay';
import { HoldDrill } from './drills/hold';
import { TrackDrill } from './drills/track';
import type { DrillEvent, TargetView } from './drills/types';
import { sanitizeInitials } from './initials';
import { dist, vec } from './math';
import type { Vec2 } from './math';
import type { DrillKind, FlickResult, HoldResult, RunStats, TrackResult } from './results';
import { clutchScore, scoreFlick, scoreHold, scoreTrack, tierFor } from './scoring';
import type { Tier } from './scoring';

export type Phase = 'attract' | 'intro' | 'brief' | DrillKind | 'results';

export const DRILL_ORDER: readonly DrillKind[] = ['flick', 'track', 'hold'];

export type MachineEvent =
  | { type: 'tick'; dtMs: number }
  | { type: 'move'; pos: Vec2 }
  | { type: 'down'; pos: Vec2 }
  | { type: 'up'; pos: Vec2 }
  | { type: 'initials'; initials: string }
  /** The player is changing a letter of their initials. */
  | { type: 'picking' }
  | { type: 'rank'; rank: number }
  | { type: 'next' }
  | { type: 'staffReset' };

export interface RunSummary {
  seed: number;
  stats: RunStats;
  clutch: number;
  tier: Tier;
  tip: Tip;
  /** Every mouse event of the run, so it can be replayed as a ghost. */
  recording: Recording;
  /** The flick that went most wrong, for the slow-motion replay. */
  miss: MissReplay | null;
}

/** The leader's run that the next players race against. */
export interface Ghost {
  initials: string;
  score: number;
  recording: Recording;
}

export interface GhostView extends GhostLive {
  initials: string;
  score: number;
}

export type Effect =
  | { type: 'phase'; from: Phase; to: Phase }
  | { type: 'fx'; drill: DrillKind | 'intro'; event: DrillEvent; ghost?: boolean }
  | { type: 'countdown'; secondsLeft: number }
  | { type: 'runComplete'; summary: RunSummary }
  | { type: 'saveEntry'; entry: { initials: string; score: number; summary: RunSummary } }
  | { type: 'abandoned'; phase: Phase };

export interface HudView {
  hits: number;
  streak: number;
  trackPct: number;
  reactionMs: number | null;
  falseStarts: number;
}

export interface MachineView {
  phase: Phase;
  /** Upcoming drill during a brief, current drill while playing. */
  drill: DrillKind | null;
  drillIndex: number;
  phaseElapsedMs: number;
  phaseDurationMs: number | null;
  timeLeftMs: number | null;
  targets: TargetView[];
  cursor: Vec2;
  held: boolean;
  hud: HudView;
  results: { summary: RunSummary; saved: boolean; rank: number | null; initials: string | null } | null;
  idleMs: number;
  /** The leader's ghost racing you on today's course, if there is one. */
  ghost: GhostView | null;
}

type Drill = FlickDrill | TrackDrill | HoldDrill;

const CENTER = vec(ARENA.width / 2, ARENA.height / 2);

/**
 * The whole booth loop as a deterministic state machine.
 * No DOM, no clock, no storage: time arrives as `tick` events and side effects
 * leave as `Effect`s for the app layer to perform. That makes every rule testable.
 */
export class GameMachine {
  private p: Phase = 'attract';
  private phaseElapsed = 0;
  private idle = 0;
  private cursor: Vec2 = CENTER;
  private held = false;
  private seed = 1;
  private recorder: Recorder = new Recorder(1);
  private ghostSrc: Ghost | null = null;
  private ghost: GhostRunner | null = null;
  private drillIndex = 0;
  private drill: Drill | null = null;
  private flickRes: FlickResult | null = null;
  private trackRes: TrackResult | null = null;
  private holdRes: HoldResult | null = null;
  private hud: HudView = emptyHud();
  private summary: RunSummary | null = null;
  private saved = false;
  /** Set once the player touches the initials picker on this results screen. */
  private picking = false;
  private savedInitials: string | null = null;
  private rank: number | null = null;
  private lastCountdown = -1;

  constructor(
    private readonly cfg: GameConfig,
    private readonly seedSource: () => number,
  ) {}

  get phase(): Phase {
    return this.p;
  }

  /** Set (or clear) the ghost used from the next run on. Ignored if it was recorded on another course. */
  setGhost(g: Ghost | null): void {
    this.ghostSrc = g;
  }

  dispatch(ev: MachineEvent): Effect[] {
    const out: Effect[] = [];
    switch (ev.type) {
      case 'tick':
        this.tick(Math.max(0, Math.min(ev.dtMs, this.cfg.timing.maxDtMs)), out);
        break;
      case 'move':
        this.cursor = ev.pos;
        this.idle = 0;
        if (this.drill) this.recorder.move(this.drill.elapsedMs, ev.pos);
        break;
      case 'down':
        this.cursor = ev.pos;
        this.held = true;
        this.idle = 0;
        if (this.drill && !this.drill.done) this.recorder.down(this.drill.elapsedMs, ev.pos);
        this.pointerDown(ev.pos, out);
        break;
      case 'up':
        this.cursor = ev.pos;
        this.held = false;
        this.idle = 0;
        if (this.drill) this.recorder.up(this.drill.elapsedMs, ev.pos);
        break;
      case 'picking':
        this.idle = 0;
        if (this.p === 'results') this.picking = true;
        break;
      case 'initials':
        this.idle = 0;
        if (this.p === 'results') this.save(ev.initials, out);
        break;
      case 'rank':
        if (this.p === 'results') this.rank = ev.rank;
        break;
      case 'next':
        if (this.p === 'results') {
          this.save('???', out);
          this.go('attract', out);
        }
        break;
      case 'staffReset':
        this.go('attract', out);
        break;
    }
    return out;
  }

  view(): MachineView {
    const d = this.drill;
    const isDrill = this.p === 'flick' || this.p === 'track' || this.p === 'hold';
    const duration = this.phaseDuration();
    return {
      phase: this.p,
      drill: this.p === 'brief' || isDrill ? (DRILL_ORDER[this.drillIndex] ?? null) : null,
      drillIndex: this.drillIndex,
      phaseElapsedMs: this.phaseElapsed,
      phaseDurationMs: duration,
      timeLeftMs: isDrill && d ? d.timeLeftMs : duration === null ? null : Math.max(0, duration - this.phaseElapsed),
      targets: this.p === 'intro' ? [this.introTarget()] : isDrill && d ? d.targets() : [],
      cursor: this.cursor,
      held: this.held,
      hud: { ...this.hud },
      results:
        this.p === 'results' && this.summary
          ? { summary: this.summary, saved: this.saved, rank: this.rank, initials: this.savedInitials }
          : null,
      idleMs: this.idle,
      ghost:
        this.ghost && this.ghostSrc && isDrill
          ? { ...this.ghost.liveStats(), initials: this.ghostSrc.initials, score: this.ghostSrc.score }
          : null,
    };
  }

  // ── internals ──────────────────────────────────────────────

  private phaseDuration(): number | null {
    const t = this.cfg.timing;
    switch (this.p) {
      case 'brief':
        return t.briefMs;
      case 'flick':
        return this.cfg.flick.durationMs;
      case 'track':
        return this.cfg.track.durationMs;
      case 'hold':
        return this.cfg.hold.durationMs;
      case 'results':
        return this.saved ? t.afterSaveMs : t.resultsMs;
      default:
        return null;
    }
  }

  private introTarget(): TargetView {
    return { id: 0, kind: 'intro', pos: CENTER, r: this.cfg.timing.introRadius, ageMs: this.phaseElapsed, lifeMs: null };
  }

  private go(to: Phase, out: Effect[]): void {
    const from = this.p;
    this.p = to;
    this.phaseElapsed = 0;
    this.picking = false;
    // Idle time carries across drill cards and drills, so a player who walks away is
    // caught even when drills are shorter than the idle limit.
    if (to === 'attract' || to === 'intro' || to === 'results') this.idle = 0;
    this.lastCountdown = -1;
    if (to === 'attract') this.clearRun();
    out.push({ type: 'phase', from, to });
  }

  private clearRun(): void {
    this.drill = null;
    this.drillIndex = 0;
    this.flickRes = this.trackRes = this.holdRes = null;
    this.hud = emptyHud();
    this.summary = null;
    this.saved = false;
    this.savedInitials = null;
    this.rank = null;
    this.held = false;
    this.ghost = null;
  }

  private startRun(out: Effect[]): void {
    this.clearRun();
    this.seed = this.seedSource() >>> 0 || 1;
    this.recorder = new Recorder(this.seed);
    const g = this.ghostSrc;
    this.ghost = g && g.recording.seed === this.seed && g.recording.v === REPLAY_VERSION ? new GhostRunner(this.cfg, g.recording) : null;
    this.go('intro', out);
  }

  private startDrill(out: Effect[]): void {
    const kind = DRILL_ORDER[this.drillIndex] as DrillKind;
    this.hud = { ...emptyHud(), falseStarts: 0 };
    this.drill = createDrill(this.cfg, kind, this.seed, this.cursor);
    this.recorder.begin(kind);
    this.recorder.move(0, this.cursor);
    this.ghost?.startDrill(kind);
    this.go(kind, out);
    for (const t of this.drill.targets()) out.push({ type: 'fx', drill: kind, event: { type: 'spawn', id: t.id, pos: t.pos } });
  }

  private pointerDown(pos: Vec2, out: Effect[]): void {
    switch (this.p) {
      case 'attract':
        this.startRun(out);
        return;
      case 'intro': {
        const t = this.introTarget();
        if (dist(pos, t.pos) <= t.r) {
          out.push({ type: 'fx', drill: 'intro', event: { type: 'hit', id: 0, pos: t.pos, timeMs: this.phaseElapsed, quality: 1 } });
          this.drillIndex = 0;
          this.go('brief', out);
        } else out.push({ type: 'fx', drill: 'intro', event: { type: 'miss', pos } });
        return;
      }
      case 'flick':
      case 'hold': {
        const d = this.drill as FlickDrill | HoldDrill;
        this.emit(this.p, d.pointerDown(pos), out);
        return;
      }
      default:
        return;
    }
  }

  private tick(dt: number, out: Effect[]): void {
    this.phaseElapsed += dt;
    this.idle += dt;
    const t = this.cfg.timing;
    switch (this.p) {
      case 'attract':
        return;
      case 'intro':
        if (this.idle >= t.idleMs) this.go('attract', out);
        return;
      case 'brief':
        if (this.phaseElapsed >= t.briefMs) this.startDrill(out);
        return;
      case 'flick':
      case 'track':
      case 'hold':
        this.tickDrill(dt, out);
        return;
      case 'results':
        // The results window keeps the booth moving, but someone choosing their initials keeps it
        // open; only walking away (idle) saves "???" over them.
        if (!this.saved && ((!this.picking && this.phaseElapsed >= t.resultsMs) || this.idle >= t.idleMs)) this.save('???', out);
        else if (this.saved && this.phaseElapsed >= t.afterSaveMs) this.go('attract', out);
        return;
    }
  }

  private tickDrill(dt: number, out: Effect[]): void {
    if (this.idle >= this.cfg.timing.drillIdleMs) {
      const phase = this.p;
      out.push({ type: 'abandoned', phase });
      this.go('attract', out);
      return;
    }
    const kind = this.p as DrillKind;
    const d = this.drill;
    if (!d) return;
    const events =
      d instanceof FlickDrill ? d.update(dt, this.cursor) : d instanceof TrackDrill ? d.update(dt, this.cursor, this.held) : d.update(dt);
    this.emit(kind, events, out);
    if (this.ghost) for (const e of this.ghost.advanceTo(d.elapsedMs)) if (e.type === 'hit' || e.type === 'miss') out.push({ type: 'fx', drill: kind, event: e, ghost: true });
    if (d instanceof TrackDrill) {
      const r = d.result();
      this.hud.trackPct = d.elapsedMs > 0 ? (r.onTargetMs / d.elapsedMs) * 100 : 0;
    }
    const secs = Math.ceil(d.timeLeftMs / 1000);
    if (secs <= 3 && secs > 0 && secs !== this.lastCountdown) {
      this.lastCountdown = secs;
      out.push({ type: 'countdown', secondsLeft: secs });
    }
    if (d.done) this.finishDrill(out);
  }

  private emit(kind: DrillKind, events: DrillEvent[], out: Effect[]): void {
    for (const e of events) {
      if (e.type === 'hit') {
        this.hud.hits++;
        this.hud.streak++;
        if (kind === 'hold') {
          const n = this.hud.hits;
          this.hud.reactionMs = Math.round(((this.hud.reactionMs ?? 0) * (n - 1) + e.timeMs) / n);
        }
      } else if (e.type === 'miss' || e.type === 'expire') this.hud.streak = 0;
      else if (e.type === 'falseStart') {
        this.hud.falseStarts++;
        this.hud.streak = 0;
      }
      out.push({ type: 'fx', drill: kind, event: e });
    }
  }

  private finishDrill(out: Effect[]): void {
    const d = this.drill;
    if (d instanceof FlickDrill) this.flickRes = d.result();
    else if (d instanceof TrackDrill) this.trackRes = d.result();
    else if (d instanceof HoldDrill) this.holdRes = d.result();
    this.drill = null;
    if (this.drillIndex < DRILL_ORDER.length - 1) {
      this.drillIndex++;
      this.go('brief', out);
      return;
    }
    this.summary = this.summarize();
    out.push({ type: 'runComplete', summary: this.summary });
    this.go('results', out);
  }

  private summarize(): RunSummary {
    const s = this.cfg.scoring;
    const flick = scoreFlick(this.flickRes ?? { kind: 'flick', targets: [] }, s, this.cfg.flick.durationMs);
    const track = scoreTrack(this.trackRes ?? { kind: 'track', durationMs: 0, onTargetMs: 0, meanSignedLag: 0, meanOffDistance: 0 }, s);
    const hold = scoreHold(this.holdRes ?? { kind: 'hold', peeks: [], falseStarts: 0 }, s);
    const stats: RunStats = { flick, track, hold };
    const clutch = clutchScore({ flick: flick.sub, track: track.sub, hold: hold.sub }, s);
    const recording = this.recorder.finish();
    const miss = worstFlick(this.flickRes?.targets ?? [], recording.drills.flick);
    return { seed: this.seed, stats, clutch, tier: tierFor(clutch), tip: diagnose(stats), recording, miss };
  }

  private save(initials: string, out: Effect[]): void {
    if (this.saved || !this.summary) return;
    this.saved = true;
    this.savedInitials = sanitizeInitials(initials);
    this.phaseElapsed = 0;
    out.push({ type: 'saveEntry', entry: { initials: this.savedInitials, score: this.summary.clutch, summary: this.summary } });
  }
}

function emptyHud(): HudView {
  return { hits: 0, streak: 0, trackPct: 0, reactionMs: null, falseStarts: 0 };
}

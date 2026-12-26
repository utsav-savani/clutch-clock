import type { GameConfig } from '../domain/config';
import { GameMachine } from '../domain/machine';
import type { Effect, MachineEvent, MachineView } from '../domain/machine';
import { personalBest } from '../domain/leaderboard';
import type { Leaderboard, PersonalBest } from '../domain/leaderboard';
import { cardUrl } from '../domain/statsCard';
import { dailySeed } from '../domain/daily';
import { HeatGrid } from '../domain/heat';
import { decodeRecording, encodeRecording } from '../domain/replay';
import type { Ghost } from '../domain/machine';
import { buildCard } from './card';
import { LeaderboardService } from './leaderboardService';
import type { Bus, Clock, KeyValueStore } from './ports';

export interface ControllerDeps {
  config: GameConfig;
  store: KeyValueStore;
  clock: Clock;
  bus: Bus;
  /** Defaults to today's course (one seed per booth day). */
  seed?: () => number;
  /** Public URL of the static card page that decodes the QR fragment. */
  cardBaseUrl: string;
  liveIntervalMs?: number;
}

/**
 * Application layer: owns the machine, performs its effects (save, rank,
 * broadcast) and exposes a view for the UI. Framework-free and fully testable.
 */
export class GameController {
  readonly machine: GameMachine;
  readonly boards: LeaderboardService;
  private readonly listeners = new Set<(effects: Effect[]) => void>();
  private sinceLive = Number.POSITIVE_INFINITY;
  private lastCard: string | null = null;
  private lastPb: PersonalBest | null = null;
  private readonly unsubscribe: () => void;
  private heatGrid: HeatGrid;
  private heatDay: string;

  constructor(private readonly d: ControllerDeps) {
    this.boards = new LeaderboardService(d.store, d.clock, d.bus);
    this.machine = new GameMachine(d.config, d.seed ?? (() => dailySeed(this.boards.todayKey())));
    this.heatDay = this.boards.todayKey();
    this.heatGrid = this.loadHeat(this.heatDay);
    this.unsubscribe = d.bus.subscribe((m) => {
      if (m.type === 'hello') {
        this.boards.announce();
        this.d.bus.publish({ type: 'heat', day: this.heatDay, heat: this.heat().toJSON() });
      }
    });
  }

  // ── today's ghost (the #1 run) and click heatmap, stored per booth day ──

  private ghostKey(): string {
    return `cc:ghost:${this.boards.todayKey()}`;
  }

  loadGhost(): Ghost | null {
    const raw = this.d.store.getItem(this.ghostKey());
    if (!raw) return null;
    try {
      const o = JSON.parse(raw) as { initials: string; score: number; rec: string };
      const recording = decodeRecording(o.rec);
      return recording && typeof o.initials === 'string' && typeof o.score === 'number' ? { initials: o.initials, score: o.score, recording } : null;
    } catch {
      return null;
    }
  }

  ghostInfo(): { initials: string; score: number } | null {
    const g = this.loadGhost();
    return g ? { initials: g.initials, score: g.score } : null;
  }

  heat(): HeatGrid {
    const day = this.boards.todayKey();
    if (day !== this.heatDay) {
      this.heatDay = day;
      this.heatGrid = this.loadHeat(day);
    }
    return this.heatGrid;
  }

  private loadHeat(day: string): HeatGrid {
    const raw = this.d.store.getItem(`cc:heat:${day}`);
    try {
      return raw ? HeatGrid.fromJSON(JSON.parse(raw)) : new HeatGrid();
    } catch {
      return new HeatGrid();
    }
  }

  private saveHeat(): void {
    try {
      this.d.store.setItem(`cc:heat:${this.heatDay}`, JSON.stringify(this.heatGrid.toJSON()));
    } catch {
      /* storage full: the heatmap is a nice-to-have */
    }
  }

  /** Subscribe to effects (renderer particles, audio). */
  onEffects(fn: (effects: Effect[]) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  input(ev: MachineEvent): void {
    const phase = this.machine.phase;
    if (ev.type === 'down' && phase === 'attract') this.machine.setGhost(this.loadGhost());
    const effects = this.machine.dispatch(ev);
    if (ev.type === 'down' && (phase === 'flick' || phase === 'hold')) {
      const hit = effects.some((e) => e.type === 'fx' && !e.ghost && e.event.type === 'hit');
      this.heat().add(ev.pos, hit);
      this.d.bus.publish({ type: 'click', x: Math.round(ev.pos.x), y: Math.round(ev.pos.y), hit });
    }
    this.handle(effects);
  }

  step(dtMs: number): void {
    this.handle(this.machine.dispatch({ type: 'tick', dtMs }));
    this.sinceLive += dtMs;
    const v = this.machine.view();
    const playing = v.phase === 'flick' || v.phase === 'track' || v.phase === 'hold' || v.phase === 'brief';
    if (playing && this.sinceLive >= (this.d.liveIntervalMs ?? 250)) {
      this.sinceLive = 0;
      this.d.bus.publish({
        type: 'live',
        phase: v.phase,
        drill: v.drill,
        timeLeftMs: v.timeLeftMs,
        hits: v.hud.hits,
        trackPct: Math.round(v.hud.trackPct),
        reactionMs: v.hud.reactionMs,
      });
    }
  }

  view(): MachineView {
    return this.machine.view();
  }

  leaderboard(): Leaderboard {
    return this.boards.today();
  }

  /** Rank this run would get right now (shown before initials are chosen). */
  provisionalRank(): number | null {
    const r = this.machine.view().results;
    return r ? this.boards.rankFor(r.summary.clutch) : null;
  }

  cardLink(): string | null {
    return this.lastCard;
  }

  /** Set once a run is saved under initials that already scored lower earlier today. */
  personalBest(): PersonalBest | null {
    return this.lastPb;
  }

  staffResetBoard(): void {
    this.boards.resetToday();
    this.d.store.removeItem(this.ghostKey());
    this.heatGrid = new HeatGrid();
    this.saveHeat();
    this.d.bus.publish({ type: 'heat', day: this.heatDay, heat: this.heatGrid.toJSON() });
  }

  dispose(): void {
    this.unsubscribe();
    this.listeners.clear();
  }

  private handle(effects: Effect[]): void {
    for (const e of effects) {
      if (e.type === 'runComplete' || e.type === 'abandoned') this.saveHeat();
      if (e.type === 'saveEntry') {
        this.lastPb = personalBest(this.boards.today().top(this.boards.today().capacity), e.entry.initials, e.entry.score);
        const { rank } = this.boards.save(e.entry.initials, e.entry.score);
        if (rank === 1) {
          try {
            this.d.store.setItem(this.ghostKey(), JSON.stringify({ initials: e.entry.initials, score: e.entry.score, rec: encodeRecording(e.entry.summary.recording) }));
          } catch {
            /* no room for the ghost: the race simply has no ghost today */
          }
        }
        const card = buildCard(e.entry.summary, e.entry.initials, rank, this.boards.todayKey());
        this.lastCard = cardUrl(this.d.cardBaseUrl, card);
        this.handle(this.machine.dispatch({ type: 'rank', rank }));
        this.d.bus.publish({ type: 'result', initials: e.entry.initials, score: e.entry.score, rank, tier: e.entry.summary.tier.name });
      } else if (e.type === 'phase' && e.to === 'attract') {
        this.lastCard = null;
        this.lastPb = null;
        this.d.bus.publish({ type: 'live', phase: 'attract', drill: null, timeLeftMs: null, hits: 0, trackPct: 0, reactionMs: null });
      }
    }
    if (effects.length) for (const l of this.listeners) l(effects);
  }
}

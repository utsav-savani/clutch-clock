import type { GameConfig } from '../domain/config';
import { GameMachine } from '../domain/machine';
import type { Effect, MachineEvent, MachineView } from '../domain/machine';
import type { Leaderboard } from '../domain/leaderboard';
import { cardUrl } from '../domain/statsCard';
import { buildCard } from './card';
import { LeaderboardService } from './leaderboardService';
import type { Bus, Clock, KeyValueStore } from './ports';

export interface ControllerDeps {
  config: GameConfig;
  store: KeyValueStore;
  clock: Clock;
  bus: Bus;
  seed: () => number;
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
  private readonly unsubscribe: () => void;

  constructor(private readonly d: ControllerDeps) {
    this.machine = new GameMachine(d.config, d.seed);
    this.boards = new LeaderboardService(d.store, d.clock, d.bus);
    this.unsubscribe = d.bus.subscribe((m) => {
      if (m.type === 'hello') this.boards.announce();
    });
  }

  /** Subscribe to effects (renderer particles, audio). */
  onEffects(fn: (effects: Effect[]) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  input(ev: MachineEvent): void {
    this.handle(this.machine.dispatch(ev));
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

  staffResetBoard(): void {
    this.boards.resetToday();
  }

  dispose(): void {
    this.unsubscribe();
    this.listeners.clear();
  }

  private handle(effects: Effect[]): void {
    for (const e of effects) {
      if (e.type === 'saveEntry') {
        const { rank } = this.boards.save(e.entry.initials, e.entry.score);
        const card = buildCard(e.entry.summary, e.entry.initials, rank, this.boards.todayKey());
        this.lastCard = cardUrl(this.d.cardBaseUrl, card);
        this.handle(this.machine.dispatch({ type: 'rank', rank }));
        this.d.bus.publish({ type: 'result', initials: e.entry.initials, score: e.entry.score, rank, tier: e.entry.summary.tier.name });
      } else if (e.type === 'phase' && e.to === 'attract') {
        this.lastCard = null;
        this.d.bus.publish({ type: 'live', phase: 'attract', drill: null, timeLeftMs: null, hits: 0, trackPct: 0, reactionMs: null });
      }
    }
    if (effects.length) for (const l of this.listeners) l(effects);
  }
}

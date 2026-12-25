import { Leaderboard, dayKey } from '../domain/leaderboard';
import type { Bus, Clock, KeyValueStore } from './ports';

const BOARD = 'cc:board:';
const isBoardKey = (k: string) => k.startsWith(BOARD) && /^\d{4}-\d{2}-\d{2}$/.test(k.slice(BOARD.length));

/**
 * Offline daily leaderboard on top of a key-value store.
 * - One key per local day, so the board rolls over at midnight by itself.
 * - Corrupt data is set aside (never thrown at the player) and a clean board starts.
 * - When storage is full, the oldest days are pruned before giving up.
 */
export class LeaderboardService {
  constructor(
    private readonly store: KeyValueStore,
    private readonly clock: Clock,
    private readonly bus: Bus,
    private readonly capacity = 100,
  ) {}

  todayKey(): string {
    return dayKey(this.clock.now(), this.clock.tzOffsetMinutes());
  }

  today(): Leaderboard {
    return this.board(this.todayKey());
  }

  board(day: string): Leaderboard {
    const raw = this.store.getItem(BOARD + day);
    if (raw === null) return Leaderboard.empty(day, this.capacity);
    try {
      const b = Leaderboard.fromJSON(JSON.parse(raw), this.capacity);
      if (b.day !== day) throw new Error('board: day mismatch');
      return b;
    } catch {
      this.setAside('cc:corrupt:', day, raw);
      this.store.removeItem(BOARD + day);
      return Leaderboard.empty(day, this.capacity);
    }
  }

  /** Days with saved boards, newest first. */
  history(): string[] {
    return this.store
      .keys()
      .filter(isBoardKey)
      .map((k) => k.slice(BOARD.length))
      .sort()
      .reverse();
  }

  save(initials: string, score: number): { rank: number; board: Leaderboard } {
    const now = this.clock.now();
    const entry = { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, initials, score, at: now };
    const { board, rank } = this.today().insert(entry);
    this.write(board);
    this.announce(board);
    return { rank, board };
  }

  rankFor(score: number): number {
    return this.today().rankFor(score);
  }

  resetToday(): void {
    const day = this.todayKey();
    const raw = this.store.getItem(BOARD + day);
    if (raw !== null) this.setAside('cc:archive:', day, raw);
    this.store.removeItem(BOARD + day);
    this.announce(Leaderboard.empty(day, this.capacity));
  }

  announce(board: Leaderboard = this.today()): void {
    this.bus.publish({ type: 'board', day: board.day, top: board.top(10) });
  }

  private write(board: Leaderboard): void {
    const key = BOARD + board.day;
    const json = JSON.stringify(board.toJSON());
    for (let attempt = 0; attempt < 50; attempt++) {
      try {
        this.store.setItem(key, json);
        return;
      } catch {
        if (!this.pruneOldest(board.day)) break;
      }
    }
    // Last resort: keep only the top 10 so today's board still saves.
    const slim = JSON.stringify({ day: board.day, entries: board.top(10) });
    try {
      this.store.setItem(key, slim);
    } catch {
      /* storage unusable: the in-memory board keeps working for this session */
    }
  }

  /** Removes the oldest non-today item (side files first, then boards). Returns false if nothing left. */
  private pruneOldest(today: string): boolean {
    const keys = this.store.keys();
    const oldExtras = keys.filter((k) => (k.startsWith('cc:ghost:') || k.startsWith('cc:heat:')) && !k.endsWith(today));
    const side = [...keys.filter((k) => k.startsWith('cc:corrupt:') || k.startsWith('cc:archive:')), ...oldExtras].sort();
    const victim = side[0] ?? keys.filter((k) => isBoardKey(k) && k !== BOARD + today).sort()[0];
    if (!victim) return false;
    this.store.removeItem(victim);
    return true;
  }

  private setAside(prefix: string, day: string, raw: string): void {
    try {
      this.store.setItem(`${prefix}${day}:${this.clock.now()}`, raw);
    } catch {
      /* no room to keep a copy; dropping it is better than crashing the booth */
    }
  }
}

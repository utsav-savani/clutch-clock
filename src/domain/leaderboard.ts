export interface Entry {
  id: string;
  initials: string;
  score: number;
  /** Epoch ms when the run was saved. */
  at: number;
}

export interface BoardJSON {
  day: string;
  entries: Entry[];
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Local calendar day for a timestamp, given the booth's UTC offset in minutes (IST = +330). */
export function dayKey(epochMs: number, tzOffsetMinutes: number): string {
  return new Date(epochMs + tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

export const isSameDay = (a: number, b: number, tz: number): boolean => dayKey(a, tz) === dayKey(b, tz);

const byRank = (a: Entry, b: Entry) => b.score - a.score || a.at - b.at || (a.id < b.id ? -1 : 1);

function isEntry(e: unknown): e is Entry {
  if (!e || typeof e !== 'object') return false;
  const o = e as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.initials === 'string' &&
    o.initials.length === 3 &&
    typeof o.score === 'number' &&
    Number.isFinite(o.score) &&
    typeof o.at === 'number'
  );
}

/** One day's board. Immutable: every change returns a new board. */
export class Leaderboard {
  private constructor(
    readonly day: string,
    private readonly entries: readonly Entry[],
    readonly capacity: number,
  ) {}

  static empty(day: string, capacity = 100): Leaderboard {
    return new Leaderboard(day, [], capacity);
  }

  static fromJSON(data: unknown, capacity = 100): Leaderboard {
    if (!data || typeof data !== 'object') throw new Error('board: not an object');
    const o = data as Record<string, unknown>;
    if (typeof o.day !== 'string' || !DAY_RE.test(o.day)) throw new Error('board: bad day');
    if (!Array.isArray(o.entries) || !o.entries.every(isEntry)) throw new Error('board: bad entries');
    return new Leaderboard(o.day, [...(o.entries as Entry[])].sort(byRank).slice(0, capacity), capacity);
  }

  get size(): number {
    return this.entries.length;
  }

  top(n: number): Entry[] {
    return this.entries.slice(0, n).map((e) => ({ ...e }));
  }

  /** 1-based rank a score would get if saved now (ties go to whoever was first). */
  rankFor(score: number): number {
    return this.entries.filter((e) => e.score >= score).length + 1;
  }

  insert(entry: Entry): { board: Leaderboard; rank: number } {
    const all = [...this.entries, { ...entry }].sort(byRank);
    const rank = all.findIndex((e) => e.id === entry.id) + 1;
    return { board: new Leaderboard(this.day, all.slice(0, this.capacity), this.capacity), rank };
  }

  toJSON(): BoardJSON {
    return { day: this.day, entries: this.top(this.capacity) };
  }
}

export interface PersonalBest {
  /** The player's best score earlier today. */
  previous: number;
  gain: number;
}

/**
 * Did this run beat the same initials' best from earlier today? `earlier` is today's board
 * before this run is saved. Anonymous "???" runs never count.
 */
export function personalBest(earlier: readonly Entry[], initials: string, score: number): PersonalBest | null {
  const me = initials.toUpperCase();
  if (me === '???') return null;
  const mine = earlier.filter((e) => e.initials.toUpperCase() === me);
  if (mine.length === 0) return null;
  const previous = Math.max(...mine.map((e) => e.score));
  return score > previous ? { previous, gain: score - previous } : null;
}

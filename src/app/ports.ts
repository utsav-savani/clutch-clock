import type { Entry } from '../domain/leaderboard';
import type { HeatJSON } from '../domain/heat';
import type { DrillKind } from '../domain/results';
import type { Phase } from '../domain/machine';

/** Synchronous key-value storage (localStorage in the browser, a Map in tests). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  /** May throw when storage is full. */
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
}

export interface Clock {
  now(): number;
  /** Booth's local UTC offset in minutes (IST = +330). */
  tzOffsetMinutes(): number;
}

/** Messages between the game window and the second-monitor leaderboard window. */
export type BusMessage =
  | { type: 'hello' }
  | { type: 'board'; day: string; top: Entry[] }
  | { type: 'live'; phase: Phase; drill: DrillKind | null; timeLeftMs: number | null; hits: number; trackPct: number; reactionMs: number | null }
  | { type: 'result'; initials: string; score: number; rank: number; tier: string }
  | { type: 'click'; x: number; y: number; hit: boolean }
  | { type: 'heat'; day: string; heat: HeatJSON };

export interface Bus {
  publish(msg: BusMessage): void;
  subscribe(fn: (msg: BusMessage) => void): () => void;
}

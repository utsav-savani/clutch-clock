import type { Bus, BusMessage, Clock, KeyValueStore } from './ports';

/** In-memory adapters for tests and for running without a browser. */
export class MemoryStore implements KeyValueStore {
  private readonly m = new Map<string, string>();
  /** Simulated storage quota in bytes (Infinity = unlimited). */
  quotaBytes = Number.POSITIVE_INFINITY;

  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    const prev = this.m.get(k);
    const next = this.usedBytes() - (prev ? k.length + prev.length : 0) + k.length + v.length;
    if (next > this.quotaBytes) throw new DOMExceptionLike('QuotaExceededError');
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  keys(): string[] {
    return [...this.m.keys()];
  }
  usedBytes(): number {
    let n = 0;
    for (const [k, v] of this.m) n += k.length + v.length;
    return n;
  }
}

class DOMExceptionLike extends Error {
  constructor(name: string) {
    super(name);
    this.name = name;
  }
}

export class FakeClock implements Clock {
  constructor(
    private t: number,
    private readonly tz: number,
  ) {}
  now(): number {
    return this.t;
  }
  tzOffsetMinutes(): number {
    return this.tz;
  }
  advance(ms: number): void {
    this.t += ms;
  }
}

/** Synchronous bus: every subscriber (including the sender) gets each message. */
export class MemoryBus implements Bus {
  private readonly subs = new Set<(m: BusMessage) => void>();
  publish(m: BusMessage): void {
    for (const s of [...this.subs]) s(m);
  }
  subscribe(fn: (m: BusMessage) => void): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
}

/** One course per booth day: FNV-1a hash of the day key → a non-zero 32-bit seed. */
export function dailySeed(day: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) {
    h ^= day.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h || 1;
}

/** Each drill gets its own RNG stream, so how long one drill lasts never shifts the next drill's course. */
export function drillSeed(runSeed: number, drillIndex: number): number {
  return (Math.imul(runSeed ^ (0x9e3779b9 * (drillIndex + 1)), 0x85ebca6b) >>> 0) || 1;
}

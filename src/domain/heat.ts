import { ARENA } from './config';
import type { Vec2 } from './math';

export interface HeatJSON {
  cols: number;
  rows: number;
  cells: number[];
  hits: number;
}

/** Where today's players clicked, binned over the arena (for the second-screen heatmap). */
export class HeatGrid {
  private readonly cells: Uint32Array;
  total = 0;
  hits = 0;
  max = 0;

  constructor(
    readonly cols = 48,
    readonly rows = 27,
  ) {
    this.cells = new Uint32Array(cols * rows);
  }

  add(p: Vec2, hit: boolean): void {
    if (p.x < 0 || p.y < 0 || p.x >= ARENA.width || p.y >= ARENA.height) return;
    const c = Math.floor((p.x / ARENA.width) * this.cols);
    const r = Math.floor((p.y / ARENA.height) * this.rows);
    const i = r * this.cols + c;
    const v = ((this.cells[i] ?? 0) + 1) >>> 0;
    this.cells[i] = v;
    if (v > this.max) this.max = v;
    this.total++;
    if (hit) this.hits++;
  }

  cell(col: number, row: number): number {
    return this.cells[row * this.cols + col] ?? 0;
  }

  toJSON(): HeatJSON {
    return { cols: this.cols, rows: this.rows, cells: Array.from(this.cells), hits: this.hits };
  }

  static fromJSON(o: unknown): HeatGrid {
    const j = o as Partial<HeatJSON> | null;
    if (!j || !Number.isInteger(j.cols) || !Number.isInteger(j.rows) || !Array.isArray(j.cells) || j.cells.length !== (j.cols as number) * (j.rows as number))
      throw new Error('heat: bad data');
    const g = new HeatGrid(j.cols, j.rows);
    j.cells.forEach((v, i) => {
      const n = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
      g.cells[i] = n;
      g.total += n;
      if (n > g.max) g.max = n;
    });
    g.hits = Math.min(g.total, Math.max(0, Math.floor(j.hits ?? 0)));
    return g;
  }
}

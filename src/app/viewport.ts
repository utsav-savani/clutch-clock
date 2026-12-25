import { ARENA } from '../domain/config';
import type { Vec2 } from '../domain/math';

/** Fits the fixed 16:9 arena into any screen (letterbox / pillarbox) and maps coordinates both ways. */
export class Viewport {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;

  constructor(
    readonly width: number,
    readonly height: number,
    originX = 0,
    originY = 0,
  ) {
    this.scale = Math.min(width / ARENA.width, height / ARENA.height);
    this.offsetX = originX + (width - ARENA.width * this.scale) / 2;
    this.offsetY = originY + (height - ARENA.height * this.scale) / 2;
  }

  toArena(p: Vec2): Vec2 {
    return { x: (p.x - this.offsetX) / this.scale, y: (p.y - this.offsetY) / this.scale };
  }

  toScreen(p: Vec2): Vec2 {
    return { x: p.x * this.scale + this.offsetX, y: p.y * this.scale + this.offsetY };
  }
}

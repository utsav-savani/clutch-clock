import type { MachineEvent, MachineView } from '../domain/machine';
import type { Vec2 } from '../domain/math';
import { Rng } from '../domain/rng';

export interface AutoplayOptions {
  /** Delay before reacting to a new target. */
  reactionMs: number;
  /** Random aim error radius, arena units. */
  jitter: number;
  /** Only keeps the mouse alive (and starts the run); never shoots. */
  passive?: boolean;
  seed?: number;
}

/**
 * A scripted player that reads the same view the renderer reads and produces
 * the same events a mouse would. Used by unit tests, the attract-mode demo,
 * Playwright and the 8-hour soak test.
 */
export class Autoplay {
  private readonly rng: Rng;
  private sinceMove = 0;
  private trackHeld = false;
  private readonly shot = new Set<string>();

  constructor(private readonly o: AutoplayOptions) {
    this.rng = new Rng(o.seed ?? 99);
  }

  act(v: MachineView, dtMs: number): MachineEvent[] {
    const out: MachineEvent[] = [];
    this.sinceMove += dtMs;
    const aim = (p: Vec2): Vec2 =>
      this.o.jitter ? { x: p.x + this.rng.range(-this.o.jitter, this.o.jitter), y: p.y + this.rng.range(-this.o.jitter, this.o.jitter) } : p;
    const click = (p: Vec2) => {
      const q = aim(p);
      out.push({ type: 'move', pos: q }, { type: 'down', pos: q }, { type: 'up', pos: q });
      this.sinceMove = 0;
    };

    if (v.phase !== 'track' && this.trackHeld) {
      this.trackHeld = false;
      out.push({ type: 'up', pos: v.cursor });
    }

    switch (v.phase) {
      case 'intro': {
        const t = v.targets[0];
        if (t && t.ageMs >= this.o.reactionMs) click(t.pos);
        break;
      }
      case 'flick':
      case 'hold': {
        if (this.o.passive) break;
        for (const t of v.targets) {
          const key = `${v.phase}:${t.id}`;
          if (t.ageMs >= this.o.reactionMs && !this.shot.has(key)) {
            this.shot.add(key);
            click(t.pos);
          }
        }
        break;
      }
      case 'track': {
        if (this.o.passive) break;
        const t = v.targets[0];
        if (t) {
          const p = aim(t.pos);
          out.push({ type: 'move', pos: p });
          if (!this.trackHeld) {
            out.push({ type: 'down', pos: p });
            this.trackHeld = true;
          }
          this.sinceMove = 0;
        }
        break;
      }
      case 'attract':
      case 'results':
        this.shot.clear();
        break;
      default:
        break;
    }
    // Keep the "mouse" alive so idle detection doesn't abandon the run.
    if (this.sinceMove > 1000 && v.phase !== 'attract' && v.phase !== 'results') {
      out.push({ type: 'move', pos: { x: v.cursor.x + 1, y: v.cursor.y } });
      this.sinceMove = 0;
    }
    return out;
  }
}

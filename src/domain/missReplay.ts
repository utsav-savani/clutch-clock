import type { Vec2 } from './math';
import type { RecEvent } from './replay';
import type { FlickTargetResult } from './results';

export interface MissReplay {
  index: number;
  along: number;
  lateral: number;
  target: Vec2;
  origin: Vec2;
  click: Vec2;
  /** Mouse path relative to the target's appearance (t = 0), through 300 ms after the click. */
  path: { t: number; x: number; y: number }[];
  clickAtMs: number;
}

/** Picks the flick whose first click landed furthest off-centre and cuts its mouse path out of the recording. */
export function worstFlick(targets: readonly FlickTargetResult[], flickEvents: readonly RecEvent[]): MissReplay | null {
  let best = -1;
  let score = -1;
  targets.forEach((t, i) => {
    if (!t.firstClick || t.firstClickAt === null) return;
    const s = Math.hypot(t.firstClick.along, t.firstClick.lateral * 0.5);
    if (s > score) {
      score = s;
      best = i;
    }
  });
  if (best < 0) return null;
  const t = targets[best] as FlickTargetResult;
  const clickAt = t.firstClickAt as number;
  const end = clickAt + 300;
  const path = [{ t: 0, x: t.origin.x, y: t.origin.y }];
  let click: Vec2 | null = null;
  for (const e of flickEvents) {
    if (e.t < t.bornAt || e.t > end) continue;
    path.push({ t: e.t - t.bornAt, x: e.x, y: e.y });
    if (e.k === 1 && e.t === clickAt && !click) click = { x: e.x, y: e.y };
  }
  return {
    index: best,
    along: (t.firstClick as { along: number }).along,
    lateral: (t.firstClick as { lateral: number }).lateral,
    target: t.pos,
    origin: t.origin,
    click: click ?? { x: t.pos.x, y: t.pos.y },
    path,
    clickAtMs: clickAt - t.bornAt,
  };
}

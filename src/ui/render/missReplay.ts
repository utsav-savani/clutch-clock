import type { MissReplay } from '../../domain/missReplay';

const SLOW = 0.25;
const HOLD_MS = 1400;

/** Draws the worst flick in slow motion: ideal line, your mouse path, the click and the miss vector. */
export function drawMissReplay(canvas: HTMLCanvasElement, m: MissReplay, elapsedMs: number, radius: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const pts = [m.origin, m.target, m.click, ...m.path];
  let x0 = Math.min(...pts.map((p) => p.x)) - 90;
  let x1 = Math.max(...pts.map((p) => p.x)) + 90;
  let y0 = Math.min(...pts.map((p) => p.y)) - 90;
  let y1 = Math.max(...pts.map((p) => p.y)) + 90;
  // keep the canvas aspect
  const want = W / H;
  if ((x1 - x0) / (y1 - y0) > want) {
    const extra = (x1 - x0) / want - (y1 - y0);
    y0 -= extra / 2;
    y1 += extra / 2;
  } else {
    const extra = (y1 - y0) * want - (x1 - x0);
    x0 -= extra / 2;
    x1 += extra / 2;
  }
  const k = W / (x1 - x0);
  const X = (x: number) => (x - x0) * k;
  const Y = (y: number) => (y - y0) * k;

  // replay grid
  ctx.strokeStyle = 'rgba(244,239,230,0.07)';
  ctx.lineWidth = 1;
  for (let gx = Math.ceil(x0 / 50) * 50; gx < x1; gx += 50) {
    ctx.beginPath();
    ctx.moveTo(X(gx), 0);
    ctx.lineTo(X(gx), H);
    ctx.stroke();
  }
  for (let gy = Math.ceil(y0 / 50) * 50; gy < y1; gy += 50) {
    ctx.beginPath();
    ctx.moveTo(0, Y(gy));
    ctx.lineTo(W, Y(gy));
    ctx.stroke();
  }

  const end = (m.path.at(-1)?.t ?? m.clickAtMs) + 60;
  const loop = end / SLOW + HOLD_MS;
  const t = ((elapsedMs % loop) * SLOW);

  // ideal line
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(244,239,230,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(X(m.origin.x), Y(m.origin.y));
  ctx.lineTo(X(m.target.x), Y(m.target.y));
  ctx.stroke();
  ctx.setLineDash([]);

  // target
  ctx.fillStyle = '#FF5A1F';
  ctx.beginPath();
  ctx.arc(X(m.target.x), Y(m.target.y), radius * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F4EFE6';
  ctx.lineWidth = Math.max(2, radius * k * 0.09);
  ctx.beginPath();
  ctx.arc(X(m.target.x), Y(m.target.y), radius * k * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  // path up to time t
  let head = m.path[0]!;
  ctx.strokeStyle = '#BFE3FF';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(X(head.x), Y(head.y));
  for (let i = 1; i < m.path.length; i++) {
    const a = m.path[i - 1]!;
    const b = m.path[i]!;
    if (b.t <= t) {
      ctx.lineTo(X(b.x), Y(b.y));
      head = b;
    } else {
      if (a.t <= t && b.t > a.t) {
        const f = (t - a.t) / (b.t - a.t);
        head = { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        ctx.lineTo(X(head.x), Y(head.y));
      }
      break;
    }
  }
  ctx.stroke();
  ctx.fillStyle = '#BFE3FF';
  ctx.beginPath();
  ctx.arc(X(head.x), Y(head.y), 6, 0, Math.PI * 2);
  ctx.fill();

  // the click and its miss vector
  if (t >= m.clickAtMs) {
    const cx = X(m.click.x);
    const cy = Y(m.click.y);
    ctx.strokeStyle = '#FF3B5C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 9);
    ctx.lineTo(cx + 9, cy + 9);
    ctx.moveTo(cx + 9, cy - 9);
    ctx.lineTo(cx - 9, cy + 9);
    ctx.stroke();
    const tx = X(m.target.x);
    const ty = Y(m.target.y);
    ctx.strokeStyle = '#FFB020';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = '#FFB020';
    ctx.beginPath();
    ctx.arc(tx, ty, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.fillStyle = 'rgba(244,239,230,0.75)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('×0.25', W - 14, 12);
}

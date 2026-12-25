import type { Viewport } from '../../app/viewport';
import { ARENA } from '../../domain/config';
import type { HoldConfig } from '../../domain/config';
import type { TargetView } from '../../domain/drills/types';
import type { MachineView } from '../../domain/machine';
import { Particles } from './particles';

const C = {
  ink: '#07142B',
  cream: '#F4EFE6',
  signal: '#FF5A1F',
  signal2: '#FFB020',
  good: '#36E2A1',
  bad: '#FF3B5C',
};

const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Canvas2D layer for targets, cover and juice. Draws in arena units through the viewport transform. */
export class ArenaRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  readonly fx = new Particles();
  private shake = 0;
  private trail: { x: number; y: number }[] = [];
  private time = 0;
  private holdAngles: HoldConfig['angles'] = [];
  reducedMotion = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: true })!;
  }

  setHoldAngles(a: HoldConfig['angles']): void {
    this.holdAngles = a;
  }

  kick(amount: number): void {
    if (!this.reducedMotion) this.shake = Math.min(14, this.shake + amount);
  }

  resize(w: number, h: number, dpr: number): void {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  render(v: MachineView, vp: Viewport, dpr: number, dt: number, clip?: { x: number; y: number; w: number; h: number }): void {
    const ctx = this.ctx;
    this.time += dt;
    this.fx.step(dt);
    this.shake *= Math.exp(-dt * 14);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(clip.x * dpr, clip.y * dpr, clip.w * dpr, clip.h * dpr);
      ctx.clip();
    }
    ctx.setTransform(vp.scale * dpr, 0, 0, vp.scale * dpr, (vp.offsetX + sx) * dpr, (vp.offsetY + sy) * dpr);

    if (v.phase === 'hold' || (v.phase === 'brief' && v.drill === 'hold')) this.drawCover(v);
    if (v.phase !== 'track') this.trail.length = 0;
    if (!v.ghost) this.ghostTrail.length = 0;
    for (const t of v.targets) {
      if (t.kind === 'flick') this.drawFlick(t);
      else if (t.kind === 'track') this.drawTrack(t);
      else if (t.kind === 'peek') this.drawPeek(t);
      else this.drawIntro(t);
    }
    if (v.phase === 'hold') this.drawCoverFront();
    if (v.ghost) this.drawGhost(v.ghost.cursor, v.ghost.initials, v.ghost.held);
    this.drawFx();
    ctx.restore();
  }

  // ── targets ───────────────────────────────────────────────

  private disc(x: number, y: number, r: number, alpha = 1): void {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = C.ink;
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, C.signal2);
    g.addColorStop(1, C.signal);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.strokeStyle = C.cream;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = C.ink;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private ticks(x: number, y: number, r: number, rot: number, color: string, len = 10): void {
    const ctx = this.ctx;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'square';
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
      ctx.lineTo(x + Math.cos(a) * (r + 6 + len), y + Math.sin(a) * (r + 6 + len));
      ctx.stroke();
    }
  }

  private drawFlick(t: TargetView): void {
    const ctx = this.ctx;
    const k = this.reducedMotion ? 1 : easeOutBack(clamp01(t.ageMs / 140));
    const r = t.r * k;
    const left = t.lifeMs ? 1 - t.ageMs / t.lifeMs : 1;
    // life arc
    ctx.lineWidth = 4;
    ctx.strokeStyle = left < 0.3 ? C.bad : C.cream;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(t.pos.x, t.pos.y, t.r + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    ctx.stroke();
    ctx.globalAlpha = 1;
    this.disc(t.pos.x, t.pos.y, r);
  }

  private drawTrack(t: TargetView): void {
    const ctx = this.ctx;
    this.trail.push({ x: t.pos.x, y: t.pos.y });
    if (this.trail.length > 18) this.trail.shift();
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i]!;
      const a = i / this.trail.length;
      ctx.globalAlpha = a * 0.22;
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fillStyle = C.cream;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (t.engaged) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 18);
      ctx.beginPath();
      ctx.arc(t.pos.x, t.pos.y, t.r + 16 + pulse * 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(54, 226, 161, 0.18)';
      ctx.fill();
      this.ticks(t.pos.x, t.pos.y, t.r + 4, this.time * 3, C.good, 14);
    } else this.ticks(t.pos.x, t.pos.y, t.r, Math.PI / 4, C.cream, 8);
    this.disc(t.pos.x, t.pos.y, t.r);
    if (t.engaged) {
      ctx.beginPath();
      ctx.arc(t.pos.x, t.pos.y, t.r * 0.58, 0, Math.PI * 2);
      ctx.strokeStyle = C.good;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }

  /** Cover the peeks hide behind: chamfered ink slabs with hatching, drawn behind and in front of the target. */
  private coverRects(): { x: number; y: number; w: number; h: number; dir: number }[] {
    return this.holdAngles.map((a) => {
      if (a.x < ARENA.width / 3) return { x: a.x - 150 - 40, y: a.y - 110, w: 150, h: 220, dir: 1 };
      if (a.x > (2 * ARENA.width) / 3) return { x: a.x + 40, y: a.y - 110, w: 150, h: 220, dir: -1 };
      return { x: a.x - 120, y: a.y + 40, w: 240, h: 90, dir: 0 };
    });
  }

  private drawCover(v: MachineView): void {
    const ctx = this.ctx;
    // Pre-aim markers: faint rings where peeks appear, the skill this drill teaches.
    for (const a of this.holdAngles) {
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(244,239,230,0.35)';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    void v;
  }

  private drawCoverFront(): void {
    const ctx = this.ctx;
    for (const r of this.coverRects()) {
      const c = 14;
      const outline = () => {
        ctx.beginPath();
        ctx.moveTo(r.x + c, r.y);
        ctx.lineTo(r.x + r.w, r.y);
        ctx.lineTo(r.x + r.w, r.y + r.h - c);
        ctx.lineTo(r.x + r.w - c, r.y + r.h);
        ctx.lineTo(r.x, r.y + r.h);
        ctx.lineTo(r.x, r.y + c);
        ctx.closePath();
      };
      outline();
      ctx.fillStyle = 'rgba(7,20,43,0.92)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(244,239,230,0.08)';
      ctx.lineWidth = 3;
      for (let i = -r.h; i < r.w; i += 12) {
        ctx.beginPath();
        ctx.moveTo(r.x + i, r.y + r.h);
        ctx.lineTo(r.x + i + r.h, r.y);
        ctx.stroke();
      }
      ctx.restore();
      outline();
      ctx.strokeStyle = 'rgba(244,239,230,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // lit edge on the side the target peeks from
      ctx.strokeStyle = '#FF5A1F';
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (r.dir > 0) {
        ctx.moveTo(r.x + r.w, r.y + 8);
        ctx.lineTo(r.x + r.w, r.y + r.h - c - 6);
      } else if (r.dir < 0) {
        ctx.moveTo(r.x, r.y + c + 6);
        ctx.lineTo(r.x, r.y + r.h - 8);
      } else {
        ctx.moveTo(r.x + c + 6, r.y);
        ctx.lineTo(r.x + r.w - 8, r.y);
      }
      ctx.stroke();
    }
  }

  private drawPeek(t: TargetView): void {
    const cover = this.coverRects().find((r) => Math.abs((r.dir === 0 ? r.x + r.w / 2 : r.dir > 0 ? r.x + r.w + 40 : r.x - 40) - t.pos.x) < 2);
    const k = this.reducedMotion ? 1 : clamp01(t.ageMs / 90);
    const ease = 1 - (1 - k) ** 3;
    let x = t.pos.x;
    let y = t.pos.y;
    if (cover) {
      if (cover.dir === 0) y += (1 - ease) * t.r * 2.4;
      else x -= cover.dir * (1 - ease) * t.r * 2.4;
    }
    const left = t.lifeMs ? 1 - t.ageMs / t.lifeMs : 1;
    this.disc(x, y, t.r);
    this.ticks(x, y, t.r, Math.PI / 4, left < 0.35 ? C.bad : C.cream, 9);
  }

  private drawIntro(t: TargetView): void {
    const ctx = this.ctx;
    const s = this.time;
    for (let i = 0; i < 3; i++) {
      const ph = (s * 0.8 + i / 3) % 1;
      ctx.globalAlpha = (1 - ph) * 0.5;
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.cream;
      ctx.beginPath();
      ctx.arc(t.pos.x, t.pos.y, t.r + ph * 160, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const breathe = this.reducedMotion ? 1 : 1 + Math.sin(s * 4) * 0.04;
    this.disc(t.pos.x, t.pos.y, t.r * breathe);
    this.ticks(t.pos.x, t.pos.y, t.r * breathe, s * 0.8, C.cream, 16);
  }

  /** The leader's ghost: a translucent crosshair with their initials, trailing a short tail. */
  private ghostTrail: { x: number; y: number }[] = [];
  private drawGhost(p: { x: number; y: number }, initials: string, held: boolean): void {
    const ctx = this.ctx;
    this.ghostTrail.push({ x: p.x, y: p.y });
    if (this.ghostTrail.length > 10) this.ghostTrail.shift();
    ctx.lineCap = 'round';
    for (let i = 1; i < this.ghostTrail.length; i++) {
      const a = this.ghostTrail[i - 1]!;
      const b = this.ghostTrail[i]!;
      ctx.globalAlpha = (i / this.ghostTrail.length) * 0.35;
      ctx.strokeStyle = '#BFE3FF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#BFE3FF';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, held ? 15 : 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22);
      ctx.lineTo(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30);
      ctx.stroke();
    }
    ctx.font = "700 15px 'JetBrains Mono', monospace";
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = `GHOST ${initials}`;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(7,20,43,0.75)';
    ctx.fillRect(p.x + 26, p.y - 34, w, 22);
    ctx.fillStyle = '#BFE3FF';
    ctx.fillText(label, p.x + 33, p.y - 23);
    ctx.globalAlpha = 1;
  }

  // ── effects ──────────────────────────────────────────────

  private drawFx(): void {
    const ctx = this.ctx;
    for (const r of this.fx.rings.items) {
      if (!r.alive) continue;
      const k = r.life / r.max;
      const e = 1 - (1 - k) ** 3;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const s of this.fx.shards.items) {
      if (!s.alive) continue;
      const k = s.life / s.max;
      ctx.globalAlpha = 1 - k;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(0, -s.size);
      ctx.lineTo(s.size * 0.5, s.size * 0.6);
      ctx.lineTo(-s.size * 0.5, s.size * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.fx.popups.items) {
      if (!p.alive) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const rise = (1 - (1 - k) ** 2) * 46;
      const pop = this.reducedMotion ? 1 : easeOutBack(clamp01(k * 4));
      ctx.font = `900 ${Math.round(p.size * pop)}px 'Big Shoulders Display', sans-serif`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = C.ink;
      ctx.strokeText(p.text, p.x, p.y - rise);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - rise);
    }
    ctx.globalAlpha = 1;
  }
}

export const COLORS = C;

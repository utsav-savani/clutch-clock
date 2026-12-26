import type { Viewport } from '../../app/viewport';
import { ARENA } from '../../domain/config';
import type { HoldConfig } from '../../domain/config';
import type { TargetView } from '../../domain/drills/types';
import type { MachineView } from '../../domain/machine';
import type { RealClutchView } from '../../domain/realClutch';
import { Cast } from './characters';
import type { Palette } from '../skins/palettes';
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
  readonly cast: Cast;
  private _reduced = false;
  get reducedMotion(): boolean {
    return this._reduced;
  }
  set reducedMotion(v: boolean) {
    this._reduced = v;
    this.cast.reducedMotion = v;
  }

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: true })!;
    this.cast = new Cast(this.ctx);
  }

  /** Colour for rings, timers, ticks and trails drawn over the sky. */
  private line = C.cream;

  /** Switch the arena and every character to a skin. */
  setPalette(p: Palette): void {
    this.line = p.cast.line;
    this.cast.setColors(p.cast);
  }

  /** Where the player's pointer is (arena units), so characters can look at it. */
  setPointer(p: { x: number; y: number } | null): void {
    this.cast.pointer = p;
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
    this.dt = dt;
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
    if (!v.ghost) {
      this.ghostTrail.length = 0;
      this.ghostBody.live = false;
    } else this.drawGhost(v.ghost.cursor, v.ghost.initials, v.ghost.held);
    for (const t of v.targets) {
      if (t.kind === 'flick') this.drawFlick(t);
      else if (t.kind === 'track') this.drawTrack(t);
      else if (t.kind === 'peek') this.drawPeek(t);
      else this.drawIntro(t);
    }
    if (v.phase === 'hold') this.drawCoverFront();
    this.drawFx();
    ctx.restore();
  }

  /**
   * Real Clutch: raiders rise from low cover where the pro's enemies stood. A ring
   * around each one runs down to the moment the pro got that kill, then turns red.
   */
  renderClutch(v: RealClutchView, vp: Viewport, dpr: number, dt: number, graceMs: number): void {
    const ctx = this.ctx;
    this.time += dt;
    this.dt = dt;
    this.fx.step(dt);
    this.shake *= Math.exp(-dt * 14);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    ctx.save();
    ctx.setTransform(vp.scale * dpr, 0, 0, vp.scale * dpr, (vp.offsetX + sx) * dpr, (vp.offsetY + sy) * dpr);
    for (const e of v.enemies) {
      const x = e.pos.x;
      const y = e.pos.y;
      const r = e.r;
      // cover crate the raider rises from
      const cw = r * 3.2;
      const ch = r * 1.3;
      const top = y + r * 0.55;
      ctx.globalAlpha = e.state === 'hidden' ? 0.35 : 0.92;
      ctx.fillStyle = 'rgba(7,20,43,0.92)';
      ctx.beginPath();
      ctx.moveTo(x - cw / 2 + 10, top);
      ctx.lineTo(x + cw / 2, top);
      ctx.lineTo(x + cw / 2, top + ch - 10);
      ctx.lineTo(x + cw / 2 - 10, top + ch);
      ctx.lineTo(x - cw / 2, top + ch);
      ctx.lineTo(x - cw / 2, top + 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = this.line;
      ctx.lineWidth = 2;
      ctx.globalAlpha *= 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (e.state !== 'up') continue;
      const k = this.reducedMotion ? 1 : clamp01(e.ageMs / 110);
      const rise = (1 - (1 - k) ** 3) * r * 1.6;
      const lean = x < 700 ? 1 : x > 900 ? -1 : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - cw, top - r * 4, cw * 2, r * 4);
      ctx.clip();
      const left = 1 - e.ageMs / (e.proWindowMs + graceMs);
      this.cast.raider(e.id + 100, x, top - rise + r * 1.05, r, this.time, lean, Math.max(0, left));
      ctx.restore();
      // ring: time to the pro's kill (cream), then the grace before they take you (red)
      const pro = clamp01(e.ageMs / e.proWindowMs);
      const late = e.ageMs > e.proWindowMs;
      ctx.lineWidth = 4;
      ctx.strokeStyle = late ? C.bad : this.line;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      const cy = top - rise + r * 1.05;
      const g = late ? clamp01((e.ageMs - e.proWindowMs) / graceMs) : pro;
      ctx.arc(x, cy, r + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - g));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    this.drawFx();
    ctx.restore();
  }

  // ── targets ───────────────────────────────────────────────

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
    ctx.strokeStyle = left < 0.3 ? C.bad : this.line;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(t.pos.x, t.pos.y, t.r + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    ctx.stroke();
    ctx.globalAlpha = 1;
    void r;
    this.cast.zap(t.id, t.pos.x, t.pos.y, t.r, this.time, k, left);
  }

  private drawTrack(t: TargetView): void {
    const ctx = this.ctx;
    this.trail.push({ x: t.pos.x, y: t.pos.y });
    if (this.trail.length > 22) this.trail.shift();
    // contrail
    ctx.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1]!;
      const b = this.trail[i]!;
      const f = i / this.trail.length;
      ctx.globalAlpha = f * 0.35;
      ctx.strokeStyle = t.engaged ? C.good : this.line;
      ctx.lineWidth = 4 + f * 10;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (t.engaged) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 18);
      ctx.beginPath();
      ctx.arc(t.pos.x, t.pos.y, t.r + 16 + pulse * 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(54, 226, 161, 0.18)';
      ctx.fill();
      this.ticks(t.pos.x, t.pos.y, t.r + 10, this.time * 3, C.good, 14);
    } else this.ticks(t.pos.x, t.pos.y, t.r + 8, Math.PI / 4, this.line, 8);
    const vel = t.vel ?? this.trailVel();
    this.cast.swift(t.pos.x, t.pos.y, t.r, this.time, vel, !!t.engaged);
  }

  private trailVel(): { x: number; y: number } {
    const n = this.trail.length;
    if (n < 2) return { x: 1, y: 0 };
    const a = this.trail[Math.max(0, n - 4)]!;
    const b = this.trail[n - 1]!;
    return { x: b.x - a.x, y: b.y - a.y };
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
      ctx.strokeStyle = this.line;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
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
    this.cast.raider(t.id, x, y, t.r, this.time, cover ? cover.dir : 0, left);
  }

  private drawIntro(t: TargetView): void {
    const ctx = this.ctx;
    const s = this.time;
    for (let i = 0; i < 3; i++) {
      const ph = (s * 0.8 + i / 3) % 1;
      ctx.globalAlpha = (1 - ph) * 0.5;
      ctx.lineWidth = 3;
      ctx.strokeStyle = this.line;
      ctx.beginPath();
      ctx.arc(t.pos.x, t.pos.y, t.r + ph * 160, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.ticks(t.pos.x, t.pos.y, t.r + 14, s * 0.8, this.line, 16);
    this.cast.nimbus(t.pos.x, t.pos.y, t.r, s);
  }

  /**
   * The leader's ghost: Wisp floats up-left of the recorded cursor and flies
   * there on a critically damped spring, so a flick reads as a swoop rather
   * than a teleport. It is drawn behind the player's targets so it never hides one.
   */
  private ghostTrail: { x: number; y: number }[] = [];
  private ghostBody = { x: 0, y: 0, live: false };
  private dt = 0;
  private drawGhost(p: { x: number; y: number }, initials: string, held: boolean): void {
    const g = this.ghostBody;
    const tx = p.x - 44;
    const ty = p.y - 46;
    if (!g.live) {
      g.x = tx;
      g.y = ty;
      g.live = true;
    } else {
      // Exponential approach: unconditionally stable at any frame time.
      const f = Math.exp(-14 * Math.min(this.dt, 0.1));
      g.x = tx + (g.x - tx) * f;
      g.y = ty + (g.y - ty) * f;
    }
    const last = this.ghostTrail[this.ghostTrail.length - 1];
    if (!last || Math.hypot(last.x - g.x, last.y - g.y) > 0.5) {
      const pt = this.ghostTrail.length >= 14 ? this.ghostTrail.shift()! : { x: 0, y: 0 };
      pt.x = g.x;
      pt.y = g.y;
      this.ghostTrail.push(pt);
    }
    // Keep the tail to a fixed length so a fast swoop leaves a short streak, not a line across the screen.
    let len = 0;
    for (let i = this.ghostTrail.length - 1; i > 0; i--) {
      const a = this.ghostTrail[i]!;
      const b = this.ghostTrail[i - 1]!;
      len += Math.hypot(a.x - b.x, a.y - b.y);
      if (len > 120) {
        this.ghostTrail.splice(0, i - 1);
        break;
      }
    }
    this.cast.wisp(p, this.ghostTrail, this.time, held, initials);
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

/** Hit / miss colours: green and red by default, a colour-blind pair when staff switch it on. */
export function setFeedbackColors(fc: { good: string; bad: string }): void {
  C.good = fc.good;
  C.bad = fc.bad;
}

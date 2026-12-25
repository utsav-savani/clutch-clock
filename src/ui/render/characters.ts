/**
 * The cast. Original characters drawn in code, so they scale to any booth screen
 * and cost no image downloads:
 *
 *  - Zap:    a cross little storm-cloud imp with lightning horns (Flick targets)
 *  - Swift:  a fast orange bird-drone that banks into its turns (Track target)
 *  - Raider: a helmeted rival who leans out from cover (Hold the Angle peeks)
 *  - Nimbus: a friendly cloud, the very first target (the tutorial)
 *  - Wisp:   the ghost of today's #1, a hooded spectre with a streaming tail
 *
 * Static bodies with gradients are baked once into offscreen sprites; only cheap
 * solid-fill parts (eyes, wings, mouths, tails) are drawn per frame, so the hot
 * path allocates nothing. Every body fits inside its target's hit radius, so what
 * the player sees is what they can hit.
 */

import { paletteFor } from '../skins/palettes';
import type { CastColors } from '../skins/palettes';

const GOOD = '#36E2A1';
const BAD = '#FF3B5C';
/** The active skin's colours; sprites are baked per skin and cached. */
let P: CastColors = paletteFor('sky').cast;

/** Sprites are baked for a reference radius of 100 px, with room around for outlines and glow. */
const REF = 100;
const PAD = 3; // sprite is PAD * REF square, body centred

type Ctx = CanvasRenderingContext2D;

function bake(draw: (c: Ctx) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = PAD * REF;
  const c = cv.getContext('2d')!;
  c.translate((PAD * REF) / 2, (PAD * REF) / 2);
  draw(c);
  return cv;
}

/** Cloud silhouette from overlapping puffs, all inside radius ~1.0 (unit = REF). */
const CLOUD_PUFFS: [number, number, number][] = [
  [0, 0.12, 0.74],
  [-0.56, 0.2, 0.44],
  [0.56, 0.2, 0.44],
  [-0.26, -0.36, 0.5],
  [0.3, -0.3, 0.54],
];

function cloudPath(c: Ctx, grow = 0): void {
  c.beginPath();
  for (const [x, y, r] of CLOUD_PUFFS) {
    c.moveTo(x * REF + (r * REF + grow), y * REF);
    c.arc(x * REF, y * REF, r * REF + grow, 0, Math.PI * 2);
  }
}

function bolt(c: Ctx, x: number, y: number, s: number, tilt: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.beginPath();
  c.moveTo(0.05 * s, -0.5 * s);
  c.lineTo(-0.22 * s, 0.05 * s);
  c.lineTo(0.0 * s, 0.05 * s);
  c.lineTo(-0.1 * s, 0.5 * s);
  c.lineTo(0.24 * s, -0.08 * s);
  c.lineTo(0.02 * s, -0.08 * s);
  c.closePath();
  const g = c.createLinearGradient(0, -0.5 * s, 0, 0.5 * s);
  g.addColorStop(0, P.boltA);
  g.addColorStop(1, P.boltB);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 0.07 * s;
  c.strokeStyle = P.outline;
  c.lineJoin = 'round';
  c.stroke();
  c.restore();
}

function cloudBody(c: Ctx, top: string, bottom: string, horns: boolean): void {
  if (horns) {
    bolt(c, -0.5 * REF, -0.9 * REF, 0.72 * REF, -0.42);
    bolt(c, 0.56 * REF, -0.86 * REF, 0.72 * REF, 0.42);
  }
  // ink outline under the body
  cloudPath(c, 7);
  c.fillStyle = P.outline;
  c.fill();
  const g = c.createLinearGradient(0, -REF, 0, REF);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  cloudPath(c);
  c.fillStyle = g;
  c.fill();
  // soft shading: a darker belly band and a highlight puff
  c.save();
  cloudPath(c);
  c.clip();
  c.fillStyle = 'rgba(7,20,43,0.13)';
  c.beginPath();
  c.ellipse(0, 0.95 * REF, 1.3 * REF, 0.5 * REF, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath();
  c.ellipse(-0.3 * REF, -0.5 * REF, 0.28 * REF, 0.14 * REF, -0.5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function swiftBody(c: Ctx): void {
  // Facing +x. Teardrop hull, unit radius ~0.95.
  const hull = () => {
    c.beginPath();
    c.moveTo(0.95 * REF, 0);
    c.bezierCurveTo(0.7 * REF, -0.62 * REF, -0.45 * REF, -0.62 * REF, -0.9 * REF, -0.08 * REF);
    c.lineTo(-0.9 * REF, 0.08 * REF);
    c.bezierCurveTo(-0.45 * REF, 0.62 * REF, 0.7 * REF, 0.62 * REF, 0.95 * REF, 0);
    c.closePath();
  };
  c.save();
  c.lineWidth = 14;
  c.lineJoin = 'round';
  hull();
  c.strokeStyle = P.outline;
  c.stroke();
  const g = c.createLinearGradient(0, -0.6 * REF, 0, 0.6 * REF);
  g.addColorStop(0, P.swiftA);
  g.addColorStop(0.55, P.swiftB);
  g.addColorStop(1, P.swiftC);
  hull();
  c.fillStyle = g;
  c.fill();
  // cream belly stripe
  c.save();
  hull();
  c.clip();
  c.fillStyle = P.belly;
  c.beginPath();
  c.ellipse(-0.05 * REF, 0.42 * REF, 0.85 * REF, 0.22 * REF, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.4)';
  c.beginPath();
  c.ellipse(0.1 * REF, -0.32 * REF, 0.45 * REF, 0.08 * REF, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
  // visor
  c.beginPath();
  c.ellipse(0.45 * REF, -0.12 * REF, 0.28 * REF, 0.2 * REF, 0.15, 0, Math.PI * 2);
  c.fillStyle = P.dark;
  c.fill();
  c.restore();
}

function raiderBody(c: Ctx): void {
  // Helmeted head centred at origin (radius ~0.92), shoulders below (drawn behind cover).
  // shoulders
  c.beginPath();
  c.moveTo(-1.25 * REF, 1.45 * REF);
  c.bezierCurveTo(-1.2 * REF, 0.75 * REF, -0.7 * REF, 0.62 * REF, 0, 0.62 * REF);
  c.bezierCurveTo(0.7 * REF, 0.62 * REF, 1.2 * REF, 0.75 * REF, 1.25 * REF, 1.45 * REF);
  c.closePath();
  c.fillStyle = P.helmetB;
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = 'rgba(244,239,230,0.6)';
  c.stroke();
  // shoulder stripe
  c.fillStyle = P.visor;
  c.fillRect(-1.05 * REF, 1.0 * REF, 0.4 * REF, 0.09 * REF);
  c.fillRect(0.65 * REF, 1.0 * REF, 0.4 * REF, 0.09 * REF);
  // helmet
  c.beginPath();
  c.arc(0, 0, 0.92 * REF + 7, 0, Math.PI * 2);
  c.fillStyle = P.outline;
  c.fill();
  const g = c.createRadialGradient(-0.35 * REF, -0.45 * REF, 0.1 * REF, 0, 0, 0.95 * REF);
  g.addColorStop(0, P.helmetA);
  g.addColorStop(1, P.helmetB);
  c.beginPath();
  c.arc(0, 0, 0.92 * REF, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  // crest
  c.beginPath();
  c.moveTo(-0.1 * REF, -0.92 * REF);
  c.lineTo(0.1 * REF, -0.92 * REF);
  c.lineTo(0.06 * REF, -0.2 * REF);
  c.lineTo(-0.06 * REF, -0.2 * REF);
  c.closePath();
  c.fillStyle = P.visor;
  c.fill();
  // jaw vents
  c.fillStyle = 'rgba(244,239,230,0.35)';
  for (const vx of [-0.3, -0.1, 0.1, 0.3]) c.fillRect((vx - 0.04) * REF, 0.48 * REF, 0.08 * REF, 0.2 * REF);
  // highlight
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.beginPath();
  c.ellipse(-0.38 * REF, -0.5 * REF, 0.26 * REF, 0.12 * REF, -0.6, 0, Math.PI * 2);
  c.fill();
}

type Sprites = { zap: HTMLCanvasElement; nimbus: HTMLCanvasElement; swift: HTMLCanvasElement; raider: HTMLCanvasElement };
const spriteCache = new Map<CastColors, Sprites>();
function getSprites(): Sprites {
  let sp = spriteCache.get(P);
  if (!sp) {
    sp = {
      zap: bake((c) => cloudBody(c, P.impTop, P.impBottom, true)),
      nimbus: bake((c) => cloudBody(c, P.nimbusTop, P.nimbusBottom, false)),
      swift: bake(swiftBody),
      raider: bake(raiderBody),
    };
    spriteCache.set(P, sp);
  }
  return sp;
}

function blit(ctx: Ctx, img: HTMLCanvasElement, x: number, y: number, r: number, sx = 1, sy = 1, rot = 0): void {
  const k = r / REF;
  const half = (PAD * REF) / 2;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(k * sx, k * sy);
  if (P.glow) {
    ctx.shadowColor = P.outline;
    ctx.shadowBlur = 22;
  }
  ctx.drawImage(img, -half, -half);
  ctx.restore();
}

/** A stable pseudo-random in [0,1) per character id, for blink timing and personality. */
const hash01 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function blinkAmount(time: number, id: number): number {
  const period = 2.6 + hash01(id) * 2;
  const ph = (time + hash01(id + 9) * period) % period;
  return ph < 0.12 ? Math.sin((ph / 0.12) * Math.PI) : 0;
}

export interface Look {
  x: number;
  y: number;
}

export class Cast {
  /** Where the player's pointer is, in arena units; characters glance at it. */
  pointer: Look | null = null;
  reducedMotion = false;

  constructor(private readonly ctx: Ctx) {
    getSprites();
  }

  /** Switch every character to a skin's colours (sprites are baked once per skin). */
  setColors(c: CastColors): void {
    P = c;
    getSprites();
  }

  private gaze(x: number, y: number, max: number): Look {
    const p = this.pointer;
    if (!p) return { x: 0, y: 0 };
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 300) * max;
    return { x: (dx / d) * k, y: (dy / d) * k };
  }

  private eye(x: number, y: number, rx: number, ry: number, look: Look, blink: number, white: string, pupil: string): void {
    const ctx = this.ctx;
    const h = ry * (1 - blink * 0.92);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, Math.max(0.5, h), 0, 0, Math.PI * 2);
    ctx.fillStyle = P.feature;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.8, Math.max(0.3, h * 0.8), 0, 0, Math.PI * 2);
    ctx.fillStyle = white;
    ctx.fill();
    if (blink < 0.6) {
      ctx.beginPath();
      ctx.arc(x + look.x * rx * 0.45, y + look.y * h * 0.45, Math.min(rx, h) * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = pupil;
      ctx.fill();
    }
  }

  /**
   * Zap, the storm imp (Flick). `t01` is spawn progress, `left` is life left (1 → 0).
   * Gets angrier and shakes as its time runs out.
   */
  zap(id: number, x: number, y: number, r: number, time: number, spawn: number, left: number): void {
    const ctx = this.ctx;
    const s = getSprites();
    const panic = left < 0.3 ? 1 - left / 0.3 : 0;
    const jitter = this.reducedMotion ? 0 : panic * 3;
    const bob = this.reducedMotion ? 0 : Math.sin(time * 5 + id) * r * 0.04;
    const jx = jitter ? Math.sin(time * 70 + id) * jitter : 0;
    // squash and stretch on spawn
    const sq = this.reducedMotion ? 1 : 1 + Math.sin(Math.min(1, spawn) * Math.PI) * 0.18;
    const cx = x + jx;
    const cy = y + bob;
    blit(ctx, s.zap, cx, cy, r * spawn, 1 / sq, sq);
    if (spawn < 0.5) return;
    const k = r / REF;
    const look = this.gaze(cx, cy, 1);
    const blink = this.reducedMotion ? 0 : blinkAmount(time, id);
    const white = panic > 0.5 ? '#FFD6DC' : P.eyeWhite;
    const pupil = panic > 0.5 ? BAD : P.dark;
    this.eye(cx - 26 * k, cy - 2 * k, 15 * k, 17 * k, look, blink, white, pupil);
    this.eye(cx + 26 * k, cy - 2 * k, 15 * k, 17 * k, look, blink, white, pupil);
    // angry brows
    ctx.strokeStyle = P.feature;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7 * k;
    const lift = panic * 4 * k;
    ctx.beginPath();
    ctx.moveTo(cx - 44 * k, cy - 26 * k - lift);
    ctx.lineTo(cx - 12 * k, cy - 16 * k);
    ctx.moveTo(cx + 44 * k, cy - 26 * k - lift);
    ctx.lineTo(cx + 12 * k, cy - 16 * k);
    ctx.stroke();
    // jagged grin with one fang
    ctx.beginPath();
    ctx.moveTo(cx - 18 * k, cy + 26 * k);
    ctx.lineTo(cx - 9 * k, cy + 32 * k);
    ctx.lineTo(cx, cy + 26 * k);
    ctx.lineTo(cx + 9 * k, cy + 32 * k);
    ctx.lineTo(cx + 18 * k, cy + 26 * k);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 6 * k, cy + 29 * k);
    ctx.lineTo(cx + 10 * k, cy + 38 * k);
    ctx.lineTo(cx + 13 * k, cy + 28 * k);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  /** Nimbus, the friendly tutorial cloud: happy, bouncing, waving you in. */
  nimbus(x: number, y: number, r: number, time: number): void {
    const ctx = this.ctx;
    const s = getSprites();
    const bounce = this.reducedMotion ? 0 : Math.abs(Math.sin(time * 3)) * r * 0.08;
    const sq = this.reducedMotion ? 1 : 1 + Math.sin(time * 6) * 0.03;
    const cy = y - bounce;
    blit(ctx, s.nimbus, x, cy, r, sq, 1 / sq);
    const k = r / REF;
    // happy closed eyes ^ ^
    ctx.strokeStyle = P.feature;
    ctx.lineCap = 'round';
    ctx.lineWidth = 8 * k;
    for (const dx of [-26, 26]) {
      ctx.beginPath();
      ctx.arc(x + dx * k, cy + 4 * k, 12 * k, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // smile
    ctx.beginPath();
    ctx.arc(x, cy + 18 * k, 16 * k, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    // cheeks
    ctx.fillStyle = 'rgba(255,90,31,0.35)';
    for (const dx of [-48, 48]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * k, cy + 22 * k, 11 * k, 7 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Swift, the bird-drone (Track). Faces where it flies, banks into turns and
   * beats its wings faster when it speeds up. Glows green while you're on it.
   */
  swift(x: number, y: number, r: number, time: number, vel: Look, engaged: boolean): void {
    const ctx = this.ctx;
    const s = getSprites();
    const speed = Math.hypot(vel.x, vel.y);
    const ang = speed > 1 ? Math.atan2(vel.y, vel.x) : 0;
    const flip = Math.cos(ang) < 0;
    const k = r / REF;
    const beat = this.reducedMotion ? 0.5 : Math.sin(time * (10 + Math.min(18, speed / 50)));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    if (flip) ctx.scale(1, -1);
    // far wing (behind body)
    this.wing(-10 * k, -18 * k, k, beat, 0.7, P.swiftC);
    ctx.restore();
    // body
    blit(ctx, s.swift, x, y, r, 1, flip ? -1 : 1, ang);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    if (flip) ctx.scale(1, -1);
    // visor glint and eye
    ctx.fillStyle = engaged ? GOOD : P.boltA;
    ctx.beginPath();
    ctx.ellipse(52 * k, -14 * k, 9 * k, 8 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(56 * k, -17 * k, 3 * k, 0, Math.PI * 2);
    ctx.fill();
    // tail streamers
    ctx.strokeStyle = engaged ? GOOD : P.line;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6 * k;
    for (const off of [-14, 14]) {
      const wob = this.reducedMotion ? 0 : Math.sin(time * 14 + off) * 10 * k;
      ctx.beginPath();
      ctx.moveTo(-88 * k, off * 0.4 * k);
      ctx.quadraticCurveTo(-120 * k, off * k + wob, -150 * k, off * 1.6 * k - wob);
      ctx.stroke();
    }
    // near wing (in front)
    this.wing(-6 * k, -2 * k, k, beat, 1, P.swiftA);
    ctx.restore();
  }

  private wing(x: number, y: number, k: number, beat: number, scale: number, fill: string): void {
    const ctx = this.ctx;
    const lift = 0.25 + (beat + 1) * 0.45; // 0.25 (down) .. 1.15 (up)
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(30 * k, 0);
    ctx.bezierCurveTo(10 * k, -60 * k * lift, -70 * k, -120 * k * lift, -120 * k, -110 * k * lift);
    ctx.bezierCurveTo(-80 * k, -70 * k * lift, -60 * k, -30 * k * lift, -50 * k, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = P.outline;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // feather lines
    ctx.lineWidth = 3 * k;
    ctx.beginPath();
    ctx.moveTo(-20 * k, -8 * k);
    ctx.lineTo(-70 * k, -70 * k * lift);
    ctx.moveTo(-38 * k, -4 * k);
    ctx.lineTo(-95 * k, -85 * k * lift);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Raider, the rival peeking from cover (Hold the Angle). Leans out in the
   * direction it peeks (`lean`: -1 left, 0 up, 1 right). The visor charges red
   * as its peek window closes, like it is about to take the shot.
   */
  raider(id: number, x: number, y: number, r: number, time: number, lean: number, left: number): void {
    const ctx = this.ctx;
    const s = getSprites();
    const tilt = lean * 0.22;
    blit(ctx, s.raider, x, y, r, 1, 1, tilt);
    const k = r / REF;
    const charge = left < 0.4 ? 1 - left / 0.4 : 0;
    const flash = charge > 0 && !this.reducedMotion ? 0.5 + 0.5 * Math.sin(time * (10 + charge * 30)) : charge;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // visor band
    ctx.beginPath();
    ctx.moveTo(-72 * k, -14 * k);
    ctx.quadraticCurveTo(0, -36 * k, 72 * k, -14 * k);
    ctx.lineTo(66 * k, 16 * k);
    ctx.quadraticCurveTo(0, 2 * k, -66 * k, 16 * k);
    ctx.closePath();
    ctx.fillStyle = P.dark;
    ctx.fill();
    ctx.globalAlpha = 0.85 + flash * 0.15;
    ctx.fillStyle = charge > 0.05 && flash > 0.5 ? BAD : P.visor;
    ctx.beginPath();
    ctx.moveTo(-62 * k, -10 * k);
    ctx.quadraticCurveTo(0, -28 * k, 62 * k, -10 * k);
    ctx.lineTo(58 * k, 8 * k);
    ctx.quadraticCurveTo(0, -6 * k, -58 * k, 8 * k);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    // eye slits that track the player
    const look = this.gaze(x, y, 1);
    const blink = this.reducedMotion ? 0 : blinkAmount(time, id + 3);
    ctx.fillStyle = '#FFF3E0';
    for (const dx of [-24, 24]) {
      ctx.beginPath();
      ctx.ellipse((dx + look.x * 8) * k, (-8 + look.y * 3) * k, 10 * k, Math.max(0.5, 4 * k * (1 - blink)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Wisp, the ghost of today's #1. A sheet ghost that floats just above and
   * behind the recorded cursor, reaching out with one arm to a glowing aim orb
   * that sits exactly on the cursor. Its hem ripples and a wispy tail streams
   * back along the path it flew. `trail` is oldest → newest cursor points.
   */
  wisp(aim: Look, body: readonly Look[], time: number, held: boolean, initials: string): void {
    const ctx = this.ctx;
    const n = body.length;
    if (!n) return;
    const p = aim;
    const cur = body[n - 1]!;
    const q = n > 4 ? body[n - 5]! : cur;
    const vx = cur.x - q.x;
    const vy = cur.y - q.y;
    const sp = Math.hypot(vx, vy);
    const wave = this.reducedMotion ? 0 : 1;
    const R = 26;
    const bob = Math.sin(time * 3.2) * 4 * wave;
    const bx = cur.x;
    const by = cur.y + bob;
    const lean = Math.max(-0.35, Math.min(0.35, vx / 60));
    const glow = held ? P.boltA : '#EAF7FF';

    // tail: a tapering ribbon along the body's own recent path
    if (n > 3 && sp > 1) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = P.ghost;
      ctx.beginPath();
      for (let pass = 0; pass < 2; pass++) {
        const sign = pass === 0 ? 1 : -1;
        for (let j = 0; j < n; j++) {
          const i = pass === 0 ? j : n - 1 - j;
          const a = body[i]!;
          const b2 = body[Math.min(n - 1, i + 1)]!;
          const c0 = body[Math.max(0, i - 1)]!;
          let tx = b2.x - c0.x;
          let ty = b2.y - c0.y;
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl;
          ty /= tl;
          const f = i / (n - 1);
          const w = R * 0.7 * f * f + wave * Math.sin(time * 8 - i * 0.8) * 2.5 * (1 - f);
          const x = a.x - ty * w * sign;
          const y = a.y + R * 0.9 * f + tx * w * sign;
          if (pass === 0 && j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.closePath();
      ctx.fill();
    }

    // soft aura
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = P.ghost;
    ctx.beginPath();
    ctx.arc(bx, by + R * 0.3, R * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(lean);
    // sheet body: dome head, straight sides, rippling scalloped hem
    const hemY = R * 1.35;
    ctx.beginPath();
    ctx.moveTo(-R, 0);
    ctx.arc(0, 0, R, Math.PI, 0);
    ctx.lineTo(R, hemY);
    const sc = 4;
    for (let i = sc; i > 0; i--) {
      const x0 = -R + ((i - 0.5) * 2 * R) / sc;
      const x1 = -R + ((i - 1) * 2 * R) / sc;
      const dip = R * 0.32 + wave * Math.sin(time * 7 + i * 1.7) * R * 0.12;
      ctx.quadraticCurveTo(x0, hemY + dip, x1, hemY);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = P.ghost;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.stroke();
    // shading on the far side
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = P.dark;
    ctx.beginPath();
    ctx.ellipse(R * 0.45, R * 0.6, R * 0.4, R * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // eyes looking at the aim orb, and a small round mouth
    const ad = Math.hypot(p.x - bx, p.y - by) || 1;
    const ex = ((p.x - bx) / ad) * 3;
    const ey = ((p.y - by) / ad) * 3;
    ctx.fillStyle = P.dark;
    for (const sx of [-9, 9]) {
      ctx.beginPath();
      ctx.ellipse(sx, -2, 5.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = glow;
    for (const sx of [-9, 9]) {
      ctx.beginPath();
      ctx.arc(sx + ex, -2 + ey, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = P.dark;
    ctx.beginPath();
    ctx.ellipse(1, 13, 3.5, held ? 5 : 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // reaching arm, from the body's side to the aim orb (only when within reach)
    const sx0 = bx + R * 0.85;
    const sy0 = by + R * 0.55;
    const reach = Math.hypot(p.x - sx0, p.y - sy0);
    ctx.globalAlpha = reach < 110 ? 0.82 : 0;
    ctx.strokeStyle = P.ghost;
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(sx0, sy0);
    ctx.quadraticCurveTo(sx0 + 10, p.y + 4, p.x - 8, p.y - 4);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // aim orb on the exact cursor
    const pulse = this.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 10);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
    ctx.stroke();

    // name tag over its head
    ctx.font = "700 14px 'JetBrains Mono', monospace";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = `${initials}'S GHOST`;
    const w = ctx.measureText(label).width + 16;
    const ty = by - R - 22;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(7,20,43,0.82)';
    ctx.fillRect(bx - w / 2, ty - 11, w, 22);
    ctx.fillStyle = P.ghost;
    ctx.fillText(label, bx, ty + 1);
    ctx.globalAlpha = 1;
  }
}

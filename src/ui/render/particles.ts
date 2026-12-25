/** Fixed-size pools so the render loop allocates nothing during play. */
export interface Shard {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  life: number;
  max: number;
  color: string;
}
export interface Ring {
  alive: boolean;
  x: number;
  y: number;
  r0: number;
  r1: number;
  width: number;
  life: number;
  max: number;
  color: string;
}
export interface Popup {
  alive: boolean;
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  color: string;
  size: number;
}

function pool<T extends { alive: boolean }>(n: number, make: () => T): { items: T[]; take: () => T } {
  const items = Array.from({ length: n }, make);
  let cursor = 0;
  return {
    items,
    take() {
      for (let i = 0; i < n; i++) {
        const it = items[(cursor + i) % n] as T;
        if (!it.alive) {
          cursor = (cursor + i + 1) % n;
          return it;
        }
      }
      const it = items[cursor] as T; // recycle the oldest
      cursor = (cursor + 1) % n;
      return it;
    },
  };
}

export class Particles {
  readonly shards = pool<Shard>(360, () => ({ alive: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, size: 0, life: 0, max: 1, color: '' }));
  readonly rings = pool<Ring>(48, () => ({ alive: false, x: 0, y: 0, r0: 0, r1: 0, width: 0, life: 0, max: 1, color: '' }));
  readonly popups = pool<Popup>(24, () => ({ alive: false, x: 0, y: 0, text: '', life: 0, max: 1, color: '', size: 0 }));

  burst(x: number, y: number, count: number, color: string, speed = 700): void {
    for (let i = 0; i < count; i++) {
      const s = this.shards.take();
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.75);
      s.alive = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v;
      s.rot = Math.random() * 6.28;
      s.vr = (Math.random() - 0.5) * 24;
      s.size = 5 + Math.random() * 9;
      s.life = 0;
      s.max = 0.35 + Math.random() * 0.35;
      s.color = color;
    }
  }

  ring(x: number, y: number, r0: number, r1: number, color: string, max = 0.4, width = 4): void {
    const r = this.rings.take();
    Object.assign(r, { alive: true, x, y, r0, r1, color, max, width, life: 0 });
  }

  popup(x: number, y: number, text: string, color: string, size = 34, max = 0.7): void {
    const p = this.popups.take();
    Object.assign(p, { alive: true, x, y, text, color, size, max, life: 0 });
  }

  step(dt: number): void {
    for (const s of this.shards.items) {
      if (!s.alive) continue;
      s.life += dt;
      if (s.life >= s.max) {
        s.alive = false;
        continue;
      }
      s.vx *= 1 - 3.2 * dt;
      s.vy = s.vy * (1 - 3.2 * dt) + 900 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
    }
    for (const r of this.rings.items) if (r.alive && (r.life += dt) >= r.max) r.alive = false;
    for (const p of this.popups.items) if (p.alive && (p.life += dt) >= p.max) p.alive = false;
  }

  clear(): void {
    for (const s of this.shards.items) s.alive = false;
    for (const r of this.rings.items) r.alive = false;
    for (const p of this.popups.items) p.alive = false;
  }
}

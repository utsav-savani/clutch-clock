import { Viewport } from '../../src/app/viewport';

describe('Viewport: letterboxed arena on any screen', () => {
  it('fits 16:9 exactly on a 1920x1080 screen', () => {
    const v = new Viewport(1920, 1080);
    expect(v.scale).toBeCloseTo(1.2, 9);
    expect(v.toArena({ x: 960, y: 540 })).toEqual({ x: 800, y: 450 });
    expect(v.toScreen({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });
  it('pillarboxes on an ultrawide screen and maps back and forth', () => {
    const v = new Viewport(3440, 1440);
    expect(v.offsetX).toBeGreaterThan(0);
    expect(v.offsetY).toBe(0);
    const p = { x: 321, y: 654 };
    const back = v.toArena(v.toScreen(p));
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });
  it('letterboxes on a tall screen', () => {
    const v = new Viewport(1000, 1000);
    expect(v.offsetY).toBeGreaterThan(0);
    expect(v.offsetX).toBe(0);
  });
});

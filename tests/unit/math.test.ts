import { add, clamp, dist, dot, len, lerp, norm, sub, vec, scale, inverseLerp } from '../../src/domain/math';

describe('vector math', () => {
  it('adds, subtracts and scales', () => {
    expect(add(vec(1, 2), vec(3, 4))).toEqual({ x: 4, y: 6 });
    expect(sub(vec(5, 5), vec(2, 1))).toEqual({ x: 3, y: 4 });
    expect(scale(vec(1, -2), 3)).toEqual({ x: 3, y: -6 });
  });
  it('measures length, distance and dot product', () => {
    expect(len(vec(3, 4))).toBe(5);
    expect(dist(vec(0, 0), vec(6, 8))).toBe(10);
    expect(dot(vec(1, 0), vec(0, 1))).toBe(0);
  });
  it('normalises, and returns zero for a zero vector instead of NaN', () => {
    expect(norm(vec(10, 0))).toEqual({ x: 1, y: 0 });
    expect(norm(vec(0, 0))).toEqual({ x: 0, y: 0 });
  });
  it('clamps and interpolates', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(inverseLerp(1200, 250, 1200)).toBe(0);
    expect(inverseLerp(1200, 250, 250)).toBe(1);
  });
});

import { HeatGrid } from '../../src/domain/heat';

describe('HeatGrid: where the crowd clicks today', () => {
  it('bins clicks by arena position and counts hits and misses', () => {
    const h = new HeatGrid(16, 9);
    h.add({ x: 10, y: 10 }, true);
    h.add({ x: 20, y: 20 }, false);
    h.add({ x: 1590, y: 890 }, true);
    expect(h.total).toBe(3);
    expect(h.hits).toBe(2);
    expect(h.cell(0, 0)).toBe(2);
    expect(h.cell(15, 8)).toBe(1);
    expect(h.max).toBe(2);
  });
  it('ignores clicks outside the arena and round-trips through JSON', () => {
    const h = new HeatGrid(16, 9);
    h.add({ x: -5, y: 10 }, true);
    h.add({ x: 800, y: 450 }, true);
    expect(h.total).toBe(1);
    const back = HeatGrid.fromJSON(JSON.parse(JSON.stringify(h.toJSON())));
    expect(back.total).toBe(1);
    expect(back.cell(8, 4)).toBe(1);
    expect(() => HeatGrid.fromJSON({ cols: 2 })).toThrow();
  });
});

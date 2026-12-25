import { LeaderboardService } from '../../src/app/leaderboardService';
import { MemoryStore, FakeClock, MemoryBus } from '../../src/app/testing';
import type { BusMessage } from '../../src/app/ports';

const IST = 330;
const setup = (iso = '2027-01-10T06:30:00Z') => {
  const store = new MemoryStore();
  const clock = new FakeClock(Date.parse(iso), IST);
  const bus = new MemoryBus();
  const sent: BusMessage[] = [];
  bus.subscribe((m) => sent.push(m));
  const svc = new LeaderboardService(store, clock, bus);
  return { store, clock, bus, sent, svc };
};

describe('LeaderboardService (offline, per-day)', () => {
  it('saves entries to today and reports rank', () => {
    const { svc } = setup();
    expect(svc.save('AAA', 500).rank).toBe(1);
    expect(svc.save('BBB', 800).rank).toBe(1);
    expect(svc.save('CCC', 100).rank).toBe(3);
    expect(svc.today().top(3).map((e) => e.initials)).toEqual(['BBB', 'AAA', 'CCC']);
  });

  it('persists across a restart (new service, same store)', () => {
    const { store, clock, bus, svc } = setup();
    svc.save('AAA', 500);
    const again = new LeaderboardService(store, clock, bus);
    expect(again.today().top(1)[0]!.initials).toBe('AAA');
  });

  it('rolls to a fresh board at local midnight and keeps yesterday as history', () => {
    const { clock, svc } = setup('2027-01-10T18:00:00Z'); // 23:30 IST
    svc.save('OLD', 900);
    clock.advance(60 * 60_000); // 00:30 IST next day
    expect(svc.today().day).toBe('2027-01-11');
    expect(svc.today().size).toBe(0);
    expect(svc.history()).toContain('2027-01-10');
    expect(svc.board('2027-01-10').top(1)[0]!.initials).toBe('OLD');
  });

  it('recovers from a corrupt file: keeps the bad data aside and starts clean', () => {
    const { store, svc } = setup();
    store.setItem('cc:board:2027-01-10', '{not json');
    expect(svc.today().size).toBe(0);
    expect(store.keys().some((k) => k.startsWith('cc:corrupt:2027-01-10'))).toBe(true);
    expect(svc.save('NEW', 10).rank).toBe(1);
  });

  it('staff reset archives today and starts an empty board', () => {
    const { store, svc } = setup();
    svc.save('AAA', 500);
    svc.resetToday();
    expect(svc.today().size).toBe(0);
    expect(store.keys().some((k) => k.startsWith('cc:archive:2027-01-10'))).toBe(true);
  });

  it('broadcasts the new top 10 to the second screen after every save and reset', () => {
    const { sent, svc } = setup();
    svc.save('AAA', 500);
    svc.resetToday();
    const boards = sent.filter((m) => m.type === 'board');
    expect(boards).toHaveLength(2);
    expect(boards[0]).toMatchObject({ type: 'board', day: '2027-01-10' });
    expect((boards[1] as Extract<BusMessage, { type: 'board' }>).top).toEqual([]);
  });

  it('frees space by pruning the oldest history when storage is full', () => {
    const { store, clock, svc } = setup();
    for (let d = 0; d < 5; d++) {
      svc.save('OLD', d);
      clock.advance(24 * 60 * 60_000);
    }
    store.quotaBytes = store.usedBytes(); // full
    expect(() => svc.save('NEW', 999)).not.toThrow();
    expect(svc.today().top(1)[0]!.initials).toBe('NEW');
    expect(svc.history().length).toBeLessThan(5);
  });
});

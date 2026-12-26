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

  describe('edge cases', () => {
    it('a tie right across midnight is two #1s on two different days', () => {
      const { clock, svc } = setup('2027-01-10T18:29:59Z'); // 23:59:59 IST
      expect(svc.save('EVE', 700).rank).toBe(1);
      clock.advance(2_000); // 00:00:01 IST
      expect(svc.save('DAY', 700).rank).toBe(1);
      expect(svc.board('2027-01-10').top(5).map((e) => e.initials)).toEqual(['EVE']);
      expect(svc.board('2027-01-11').top(5).map((e) => e.initials)).toEqual(['DAY']);
    });

    it('on the same day a tie goes to whoever saved first', () => {
      const { clock, svc } = setup();
      svc.save('ONE', 700);
      clock.advance(1_000);
      expect(svc.rankFor(700)).toBe(2);
      expect(svc.save('TWO', 700).rank).toBe(2);
      expect(svc.today().top(2).map((e) => e.initials)).toEqual(['ONE', 'TWO']);
    });

    it('keeps the best 100 of a busy day: a weak 101st run is ranked but not kept, a strong one pushes the weakest out', () => {
      const { clock, svc } = setup();
      for (let i = 0; i < 100; i++) {
        svc.save('AAA', 100 + i);
        clock.advance(10);
      }
      expect(svc.save('LOW', 1).rank).toBe(101);
      expect(svc.today().size).toBe(100);
      expect(svc.today().top(100).some((e) => e.initials === 'LOW')).toBe(false);
      expect(svc.save('TOP', 5000).rank).toBe(1);
      expect(svc.today().size).toBe(100);
      expect(svc.today().top(100).at(-1)!.score).toBe(101); // 100 (the weakest) went out
    });

    it('survives 300 saves in a day without losing the leader', () => {
      const { svc } = setup();
      for (let i = 0; i < 300; i++) svc.save('BOT', i % 997);
      svc.save('ACE', 9999);
      expect(svc.today().top(1)[0]!.initials).toBe('ACE');
      expect(svc.today().size).toBe(100);
    });

    it('ignores odd keys that only look like boards in the history', () => {
      const { store, svc } = setup();
      svc.save('AAA', 1);
      store.setItem('cc:board:junk', '{}');
      store.setItem('cc:board:2027-01-09-copy', '{}');
      store.setItem('cc:boardx:2027-01-08', '{}');
      expect(svc.history()).toEqual(['2027-01-10']);
    });

    it('a board saved under the wrong day is set aside, not shown', () => {
      const { store, svc } = setup();
      store.setItem('cc:board:2027-01-10', JSON.stringify({ day: '2027-01-09', entries: [] }));
      expect(svc.today().size).toBe(0);
      expect(store.getItem('cc:board:2027-01-10')).toBeNull();
      expect(store.keys().some((k) => k.startsWith('cc:corrupt:2027-01-10:'))).toBe(true);
    });

    it('rejects entries with bad initials or a non-number score as corrupt', () => {
      const { store, svc } = setup();
      const bad = { id: 'x', initials: 'TOOLONG', score: 'NaN', at: 0 };
      store.setItem('cc:board:2027-01-10', JSON.stringify({ day: '2027-01-10', entries: [bad] }));
      expect(svc.today().size).toBe(0);
      expect(svc.save('OK!', 5).rank).toBe(1);
    });

    it('when storage is full it drops set-aside copies and odd archive keys before any real board', () => {
      const { store, clock, svc } = setup();
      svc.save('OLD', 1);
      clock.advance(24 * 60 * 60_000);
      svc.save('NOW', 2);
      store.setItem('cc:archive:2027-01-11:garbage', 'x'.repeat(200));
      store.setItem('cc:corrupt:not-a-date', 'y'.repeat(200));
      store.quotaBytes = store.usedBytes();
      expect(() => svc.save('NEW', 999)).not.toThrow();
      expect(svc.history()).toEqual(['2027-01-11', '2027-01-10']);
      expect(svc.today().top(1)[0]!.initials).toBe('NEW');
    });
  });
});

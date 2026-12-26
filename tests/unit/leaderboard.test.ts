import { Leaderboard, dayKey, isSameDay, personalBest } from '../../src/domain/leaderboard';

const at = (iso: string) => Date.parse(iso);

describe('dayKey (local booth day)', () => {
  it('uses the booth time-zone offset so the day rolls at local midnight', () => {
    // 2027-01-10 23:30 IST == 18:00 UTC; IST offset = +330 minutes
    expect(dayKey(at('2027-01-10T18:00:00Z'), 330)).toBe('2027-01-10');
    // 00:10 IST next day
    expect(dayKey(at('2027-01-10T18:40:00Z'), 330)).toBe('2027-01-11');
    expect(dayKey(at('2027-01-10T18:40:00Z'), -480)).toBe('2027-01-10');
    expect(isSameDay(at('2027-01-10T18:00:00Z'), at('2027-01-10T18:40:00Z'), 330)).toBe(false);
  });
});

describe('Leaderboard', () => {
  it('ranks by score, then by who got there first', () => {
    let b = Leaderboard.empty('2027-01-10');
    b = b.insert({ id: 'a', initials: 'AAA', score: 500, at: 1 }).board;
    b = b.insert({ id: 'b', initials: 'BBB', score: 700, at: 2 }).board;
    const res = b.insert({ id: 'c', initials: 'CCC', score: 500, at: 3 });
    expect(res.rank).toBe(3);
    expect(res.board.top(3).map((e) => e.id)).toEqual(['b', 'a', 'c']);
  });

  it('is immutable: insert returns a new board', () => {
    const a = Leaderboard.empty('2027-01-10');
    const b = a.insert({ id: 'x', initials: 'XXX', score: 1, at: 1 }).board;
    expect(a.size).toBe(0);
    expect(b.size).toBe(1);
  });

  it('keeps at most the configured number of entries but still reports rank for low scores', () => {
    let b = Leaderboard.empty('2027-01-10', 5);
    for (let i = 0; i < 5; i++) b = b.insert({ id: `e${i}`, initials: 'AAA', score: 100 + i, at: i }).board;
    const r = b.insert({ id: 'low', initials: 'LOW', score: 1, at: 99 });
    expect(r.rank).toBe(6);
    expect(r.board.size).toBe(5);
    expect(r.board.top(10).some((e) => e.id === 'low')).toBe(false);
  });

  it('round-trips through plain JSON and rejects malformed data', () => {
    let b = Leaderboard.empty('2027-01-10');
    b = b.insert({ id: 'a', initials: 'AAA', score: 500, at: 1 }).board;
    const copy = Leaderboard.fromJSON(JSON.parse(JSON.stringify(b.toJSON())));
    expect(copy.top(1)[0]).toEqual(b.top(1)[0]);
    expect(() => Leaderboard.fromJSON({ day: '2027-01-10', entries: [{ id: 1 }] })).toThrow();
    expect(() => Leaderboard.fromJSON(null)).toThrow();
    expect(() => Leaderboard.fromJSON({ day: 'nope', entries: [] })).toThrow();
  });

  it('rankFor tells a player where a score would land without inserting it', () => {
    let b = Leaderboard.empty('2027-01-10');
    b = b.insert({ id: 'a', initials: 'AAA', score: 500, at: 1 }).board;
    expect(b.rankFor(600)).toBe(1);
    expect(b.rankFor(500)).toBe(2);
    expect(b.size).toBe(1);
  });
});

describe('personalBest (same initials, earlier today on this machine)', () => {
  const e = (initials: string, score: number, at = 0) => ({ id: `${initials}${score}${at}`, initials, score, at });

  it('reports the gain when a player beats their own best from earlier', () => {
    expect(personalBest([e('UTS', 500), e('UTS', 612), e('ZED', 900)], 'UTS', 700)).toEqual({ previous: 612, gain: 88 });
  });

  it('says nothing on a first run, a slower run or an equal run', () => {
    expect(personalBest([e('ZED', 900)], 'UTS', 700)).toBeNull();
    expect(personalBest([e('UTS', 800)], 'UTS', 700)).toBeNull();
    expect(personalBest([e('UTS', 700)], 'UTS', 700)).toBeNull();
  });

  it('matches initials whatever the case, and never for the anonymous "???"', () => {
    expect(personalBest([e('UTS', 100)], 'uts', 200)).toEqual({ previous: 100, gain: 100 });
    expect(personalBest([e('???', 100)], '???', 900)).toBeNull();
  });
});

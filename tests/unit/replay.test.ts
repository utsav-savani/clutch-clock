import { Recorder, decodeRecording, encodeRecording, GhostRunner, REPLAY_VERSION } from '../../src/domain/replay';
import { GameMachine } from '../../src/domain/machine';
import { defaultConfig, ARENA, withOverrides } from '../../src/domain/config';
import { Autoplay } from '../../src/app/autoplay';
import { vec } from '../../src/domain/math';

const quick = withOverrides(defaultConfig, { flick: { durationMs: 6000 }, track: { durationMs: 6000 }, hold: { durationMs: 6000 }, timing: { briefMs: 900 } });
const center = vec(ARENA.width / 2, ARENA.height / 2);

function play(m: GameMachine, reaction = 260) {
  const bot = new Autoplay({ reactionMs: reaction, jitter: 3 });
  m.dispatch({ type: 'down', pos: center });
  for (let g = 0; g < 20000 && m.phase !== 'results'; g++) {
    for (const e of bot.act(m.view(), 16)) m.dispatch(e);
    m.dispatch({ type: 'tick', dtMs: 16 });
  }
  return m.view().results!.summary;
}

describe('Recorder', () => {
  it('keeps clicks exactly and thins mouse moves to one per frame', () => {
    const r = new Recorder(7);
    r.begin('flick');
    for (let t = 0; t < 100; t++) r.move(t, vec(t, t)); // 1 ms apart
    r.down(100, vec(5, 5));
    r.up(101, vec(5, 5));
    const rec = r.finish();
    const flick = rec.drills.flick;
    const moves = flick.filter((e) => e.k === 0).length;
    expect(moves).toBeLessThanOrEqual(8);
    expect(flick.filter((e) => e.k === 1)).toEqual([{ t: 100, k: 1, x: 5, y: 5 }]);
    expect(rec.seed).toBe(7);
    expect(rec.v).toBe(REPLAY_VERSION);
  });

  it('round-trips through a compact string', () => {
    const r = new Recorder(99);
    r.begin('track');
    r.move(0, vec(10.4, 20.6));
    r.down(5, vec(11, 21));
    r.move(30, vec(400, 300));
    r.up(60, vec(400, 300));
    const rec = r.finish();
    const back = decodeRecording(encodeRecording(rec))!;
    expect(back.seed).toBe(99);
    expect(back.drills.track).toEqual([
      { t: 0, k: 0, x: 10, y: 21 },
      { t: 5, k: 1, x: 11, y: 21 },
      { t: 30, k: 0, x: 400, y: 300 },
      { t: 60, k: 2, x: 400, y: 300 },
    ]);
    expect(decodeRecording('garbage')).toBeNull();
  });
});

describe('a finished run carries its recording', () => {
  it('records all three drills with the run seed', () => {
    const m = new GameMachine(quick, () => 31);
    const s = play(m);
    expect(s.recording.seed).toBe(31);
    for (const d of ['flick', 'track', 'hold'] as const) expect(s.recording.drills[d].length).toBeGreaterThan(0);
  });
});

describe('GhostRunner: replays a recorded run on the same course', () => {
  it('reproduces the original run closely (hits, track %, reaction)', () => {
    const m = new GameMachine(quick, () => 31);
    const original = play(m, 260);
    const g = new GhostRunner(quick, original.recording);
    for (const d of ['flick', 'track', 'hold'] as const) {
      g.startDrill(d);
      for (let t = 0; t <= 6000; t += 16) g.advanceTo(t);
    }
    const h = g.totals();
    expect(Math.abs(h.flickHits - original.stats.flick.hits)).toBeLessThanOrEqual(1);
    expect(Math.abs(h.trackPct - original.stats.track.percent)).toBeLessThanOrEqual(3);
    expect(Math.abs(h.holdHits - original.stats.hold.hits)).toBeLessThanOrEqual(1);
  });

  it('moves a ghost cursor along the recorded path', () => {
    const m = new GameMachine(quick, () => 31);
    const original = play(m, 260);
    const g = new GhostRunner(quick, original.recording);
    g.startDrill('track');
    g.advanceTo(1000);
    const a = g.cursor();
    g.advanceTo(2000);
    const b = g.cursor();
    expect(a).not.toEqual(b);
  });
});

describe('GameMachine with a ghost', () => {
  it("shows the leader's ghost and the live gap while you play the same course", () => {
    const first = play(new GameMachine(quick, () => 31), 230);
    const m = new GameMachine(quick, () => 31);
    m.setGhost({ initials: 'PRO', score: first.clutch, recording: first.recording });
    m.dispatch({ type: 'down', pos: center });
    m.dispatch({ type: 'down', pos: center });
    for (let t = 0; t < quick.timing.briefMs + 3000; t += 16) m.dispatch({ type: 'tick', dtMs: 16 });
    const v = m.view();
    expect(v.phase).toBe('flick');
    expect(v.ghost).not.toBeNull();
    expect(v.ghost!.initials).toBe('PRO');
    expect(v.ghost!.hits).toBeGreaterThan(0); // the ghost has been shooting while we idled
    expect(v.ghost!.cursor).toBeDefined();
  });

  it('ignores a ghost recorded on a different course (seed)', () => {
    const first = play(new GameMachine(quick, () => 31), 230);
    const m = new GameMachine(quick, () => 32);
    m.setGhost({ initials: 'PRO', score: first.clutch, recording: first.recording });
    m.dispatch({ type: 'down', pos: center });
    m.dispatch({ type: 'down', pos: center });
    for (let t = 0; t < quick.timing.briefMs + 500; t += 16) m.dispatch({ type: 'tick', dtMs: 16 });
    expect(m.view().ghost).toBeNull();
  });
});

import { GameController } from '../../src/app/controller';
import { MemoryStore, FakeClock, MemoryBus } from '../../src/app/testing';
import { defaultConfig } from '../../src/domain/config';
import { Autoplay } from '../../src/app/autoplay';
import type { BusMessage } from '../../src/app/ports';

function setup() {
  const store = new MemoryStore();
  const clock = new FakeClock(Date.parse('2027-01-10T06:30:00Z'), 330);
  const bus = new MemoryBus();
  const msgs: BusMessage[] = [];
  bus.subscribe((m) => msgs.push(m));
  const c = new GameController({ config: defaultConfig, store, clock, bus, seed: () => 21, cardBaseUrl: 'https://cc.example/card.html' });
  return { c, store, clock, bus, msgs };
}

function play(c: GameController, clock: FakeClock) {
  const bot = new Autoplay({ reactionMs: 300, jitter: 4 });
  c.input({ type: 'down', pos: { x: 800, y: 450 } });
  for (let g = 0; g < 20000 && c.view().phase !== 'results'; g++) {
    for (const e of bot.act(c.view(), 16)) c.input(e);
    clock.advance(16);
    c.step(16);
  }
}

describe('GameController: wires the machine to storage, the second screen and the card', () => {
  it('saves a finished run to the offline board and shows its rank and card link', () => {
    const { c, clock } = setup();
    play(c, clock);
    c.input({ type: 'initials', initials: 'UTS' });
    const r = c.view().results!;
    expect(r.rank).toBe(1);
    expect(c.leaderboard().top(1)[0]).toMatchObject({ initials: 'UTS', score: r.summary.clutch });
    const url = c.cardLink();
    expect(url).toMatch(/^https:\/\/cc\.example\/card\.html#c1\.[A-Za-z0-9_-]+$/);
  });

  it('tells a returning player when they beat their own earlier score today', () => {
    const { c, clock } = setup();
    c.boards.save('UTS', 1);
    play(c, clock);
    expect(c.personalBest()).toBeNull(); // not known until they say who they are
    c.input({ type: 'initials', initials: 'UTS' });
    const score = c.view().results!.summary.clutch;
    expect(c.personalBest()).toEqual({ previous: 1, gain: score - 1 });
    for (let t = 0; t < 10_000; t += 16) {
      clock.advance(16);
      c.step(16);
    }
    expect(c.view().phase).toBe('attract');
    expect(c.personalBest()).toBeNull();
  });

  it('says nothing about a personal best for a new player', () => {
    const { c, clock } = setup();
    play(c, clock);
    c.input({ type: 'initials', initials: 'NEW' });
    expect(c.personalBest()).toBeNull();
  });

  it('publishes live progress and board updates for the second monitor', () => {
    const { c, clock, msgs } = setup();
    play(c, clock);
    c.input({ type: 'initials', initials: 'UTS' });
    expect(msgs.some((m) => m.type === 'live' && m.phase === 'flick')).toBe(true);
    expect(msgs.some((m) => m.type === 'board' && m.top[0]?.initials === 'UTS')).toBe(true);
  });

  it('throttles live messages instead of flooding the channel every frame', () => {
    const { c, clock, msgs } = setup();
    play(c, clock);
    const live = msgs.filter((m) => m.type === 'live').length;
    expect(live).toBeLessThan(500); // ~95 s of play at 60 fps would be ~5700 frames
    expect(live).toBeGreaterThan(50);
  });

  it('answers a second screen that asks for the current board', () => {
    const { c, bus, msgs } = setup();
    msgs.length = 0;
    bus.publish({ type: 'hello' });
    expect(msgs.some((m) => m.type === 'board')).toBe(true);
    c.dispose();
  });

  it('staff can wipe today for a new event day', () => {
    const { c, clock } = setup();
    play(c, clock);
    c.input({ type: 'initials', initials: 'UTS' });
    c.staffResetBoard();
    expect(c.leaderboard().size).toBe(0);
  });
});

describe('GameController: daily course, ghost and heatmap', () => {
  it("everyone plays today's course, and the #1 run becomes the ghost for the next player", () => {
    const store = new MemoryStore();
    const clock = new FakeClock(Date.parse('2027-01-10T06:30:00Z'), 330);
    const bus = new MemoryBus();
    const c = new GameController({ config: defaultConfig, store, clock, bus, cardBaseUrl: 'https://x/card.html' });
    expect(c.view().ghost).toBeNull();
    play(c, clock);
    c.input({ type: 'initials', initials: 'TOP' });
    expect(c.ghostInfo()).toMatchObject({ initials: 'TOP' });
    c.input({ type: 'next' });
    // next player
    c.input({ type: 'down', pos: { x: 800, y: 450 } });
    c.input({ type: 'down', pos: { x: 800, y: 450 } });
    for (let i = 0; i < 200; i++) {
      clock.advance(16);
      c.step(16);
    }
    expect(c.view().phase).toBe('flick');
    expect(c.view().ghost?.initials).toBe('TOP');
  });

  it('publishes every click for the second-screen heatmap and keeps the day total', () => {
    const { c, clock, msgs } = setup();
    play(c, clock);
    const clicks = msgs.filter((m) => m.type === 'click');
    expect(clicks.length).toBeGreaterThan(10);
    expect(c.heat().total).toBe(clicks.length);
    c.input({ type: 'initials', initials: 'HTM' });
    const again = new GameController({ config: defaultConfig, store: (c as unknown as { d: { store: MemoryStore } }).d.store, clock, bus: new MemoryBus(), cardBaseUrl: 'x' });
    expect(again.heat().total).toBe(clicks.length);
  });
});

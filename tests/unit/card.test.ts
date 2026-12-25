import { buildCard } from '../../src/app/card';
import { GameMachine } from '../../src/domain/machine';
import { defaultConfig } from '../../src/domain/config';
import { Autoplay } from '../../src/app/autoplay';
import { decodeCard, encodeCard } from '../../src/domain/statsCard';

describe('buildCard', () => {
  it('turns a run summary into a stats card that survives the QR round trip', () => {
    const m = new GameMachine(defaultConfig, () => 3);
    const bot = new Autoplay({ reactionMs: 300, jitter: 5 });
    m.dispatch({ type: 'down', pos: { x: 800, y: 450 } });
    for (let g = 0; g < 20000 && m.phase !== 'results'; g++) {
      for (const e of bot.act(m.view(), 16)) m.dispatch(e);
      m.dispatch({ type: 'tick', dtMs: 16 });
    }
    const s = m.view().results!.summary;
    const card = buildCard(s, 'UTS', 4, '2027-01-10');
    expect(card).toMatchObject({ clutch: s.clutch, initials: 'UTS', rank: 4, day: '2027-01-10', tipId: s.tip.id });
    expect(card.trackPct).toBe(Math.round(s.stats.track.percent));
    expect(decodeCard(encodeCard(card))).toEqual(card);
  });
});

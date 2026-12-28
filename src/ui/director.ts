import type { GameController } from '../app/controller';
import type { Effect } from '../domain/machine';
import type { RealClutchEvent, RealClutchRun } from '../domain/realClutch';
import { newlyUnlocked } from '../domain/skins';
import type { Synth } from '../infra/audio';
import { qrSvg } from '../infra/qr';
import { COLORS } from './render/arena';
import type { ArenaRenderer } from './render/arena';
import type { Sky } from './render/sky';
import type { RealClutchScreen } from './realClutchScreen';
import type { AttractScreen, BriefScreen, Hud, ResultsScreen, Toast } from './screens';

export interface DirectorDeps {
  controller: Pick<GameController, 'view' | 'leaderboard' | 'ghostInfo' | 'cardLink'>;
  synth: Pick<Synth, 'play' | 'setHum'>;
  arena: Pick<ArenaRenderer, 'kick'> & { fx: Pick<ArenaRenderer['fx'], 'burst' | 'ring' | 'popup' | 'clear'> };
  sky: Pick<Sky, 'flash'>;
  hud: Pick<Hud, 'callout'>;
  brief: Pick<BriefScreen, 'reset'>;
  attract: Pick<AttractScreen, 'setBoard' | 'setGhost'>;
  results: Pick<ResultsScreen, 'setQr'>;
  toast: Pick<Toast, 'show'>;
  rcScreen: Pick<RealClutchScreen, 'showResult'>;
  resetDemo: () => void;
  skins: { knownBest: () => number; apply: () => void };
}

const pan = (x: number) => (x / 1600) * 2 - 1;

/** Turns game effects into particles, sound and screen feedback. */
export class Director {
  constructor(private readonly d: DirectorDeps) {}

  handle(effects: Effect[], audible: boolean): void {
    const { arena, sky, synth, hud, brief, results, controller } = this.d;
    for (const e of effects) {
      if (e.type === 'fx' && e.ghost) {
        if (e.event.type === 'hit') arena.fx.ring(e.event.pos.x, e.event.pos.y, 20, 60, '#BFE3FF', 0.35, 3);
        continue;
      }
      if (e.type === 'fx') {
        const ev = e.event;
        if (ev.type === 'hit') {
          const fast = ev.timeMs < (e.drill === 'hold' ? 260 : 380);
          arena.fx.burst(ev.pos.x, ev.pos.y, e.drill === 'intro' ? 36 : 16, fast ? COLORS.signal2 : COLORS.cream);
          arena.fx.burst(ev.pos.x, ev.pos.y, 8, COLORS.signal, 420);
          arena.fx.ring(ev.pos.x, ev.pos.y, 30, fast ? 140 : 100, COLORS.cream, 0.35, 5);
          if (e.drill !== 'intro') arena.fx.popup(ev.pos.x, ev.pos.y - 40, `${Math.round(ev.timeMs)}ms`, fast ? COLORS.signal2 : COLORS.cream, fast ? 40 : 32);
          arena.kick(e.drill === 'intro' ? 8 : 3);
          sky.flash = Math.min(1, sky.flash + 0.6);
          if (audible) synth.play(ev.quality > 0.75 && fast ? 'perfect' : 'hit', pan(ev.pos.x), Math.min(1, ev.quality + 0.2));
          if (audible && e.drill === 'hold' && ev.timeMs < 250) hud.callout('Clutch!');
        } else if (ev.type === 'miss') {
          arena.fx.ring(ev.pos.x, ev.pos.y, 4, 26, COLORS.bad, 0.3, 3);
          if (audible) synth.play('miss', pan(ev.pos.x));
        } else if (ev.type === 'expire') {
          arena.fx.ring(ev.pos.x, ev.pos.y, 38, 12, COLORS.bad, 0.3, 4);
          arena.fx.popup(ev.pos.x, ev.pos.y - 30, 'TOO SLOW', COLORS.bad, 26);
          if (audible) synth.play('expire', pan(ev.pos.x));
        } else if (ev.type === 'falseStart') {
          arena.fx.popup(ev.pos.x, ev.pos.y - 30, 'TOO EARLY', COLORS.bad, 34);
          arena.kick(5);
          if (audible) synth.play('falseStart', pan(ev.pos.x));
        } else if (ev.type === 'spawn' && e.drill === 'hold') {
          if (audible) synth.play('peek', pan(ev.pos.x));
        } else if (ev.type === 'engage' || ev.type === 'disengage') {
          if (audible) synth.setHum(ev.type === 'engage');
        }
      } else if (e.type === 'countdown') {
        if (audible) synth.play('countdown');
      } else if (e.type === 'phase' && audible) {
        if (e.to === 'brief') {
          brief.reset();
          synth.play('brief');
        }
        if (e.to === 'flick' || e.to === 'track' || e.to === 'hold') synth.play('go');
        if ((e.from === 'flick' || e.from === 'track' || e.from === 'hold') && e.to !== 'attract') {
          synth.play('buzzer');
          arena.kick(6);
        }
        if (e.from === 'track') synth.setHum(false);
        if (e.to === 'results') setTimeout(() => synth.play('results'), 350);
        if (e.to === 'attract') {
          synth.setHum(false);
          this.refreshBoard();
          results.setQr(null);
          arena.fx.clear();
          this.d.resetDemo();
        }
        if (e.to === 'intro') arena.fx.clear();
      }
      if (audible && e.type === 'fx' && e.event.type === 'hit' && e.drill === 'flick') {
        const s = controller.view().hud.streak;
        if (s === 5 || s === 10 || s === 20 || s === 30) hud.callout(`×${s} streak`);
      }
    }
    if (audible && effects.some((e) => e.type === 'saveEntry')) this.savedEntry();
  }

  realClutch(evs: RealClutchEvent[], now: number, rc: { run: RealClutchRun; doneAt: number | null } | null): void {
    if (!rc) return;
    const { synth, arena, rcScreen } = this.d;
    for (const ev of evs) {
      if (ev.type === 'appear') synth.play('peek', pan(ev.pos.x));
      else if (ev.type === 'kill') {
        const fast = ev.deltaMs <= 0;
        synth.play(fast ? 'perfect' : 'hit', pan(ev.pos.x));
        arena.fx.burst(ev.pos.x, ev.pos.y, 18, fast ? COLORS.signal2 : COLORS.cream);
        arena.fx.ring(ev.pos.x, ev.pos.y, 30, 120, COLORS.cream, 0.35, 5);
        const d = `${fast ? '−' : '+'}${(Math.abs(ev.deltaMs) / 1000).toFixed(2)}s`;
        arena.fx.popup(ev.pos.x, ev.pos.y - 50, d, fast ? COLORS.good : COLORS.bad, 40);
        arena.kick(4);
      } else if (ev.type === 'miss') synth.play('miss', pan(ev.pos.x));
      else if (ev.type === 'end') {
        rc.doneAt = now;
        synth.play(ev.outcome === 'lost' ? 'buzzer' : 'results');
        rcScreen.showResult(rc.run.clutch, rc.run.result()!);
      }
    }
  }

  private refreshBoard(): void {
    this.d.attract.setBoard(this.d.controller.leaderboard().top(5));
    this.d.attract.setGhost(this.d.controller.ghostInfo());
  }

  private savedEntry(): void {
    const { controller, results, skins, toast } = this.d;
    const link = controller.cardLink();
    results.setQr(link ? qrSvg(link) : null);
    this.refreshBoard();
    const best = controller.leaderboard().top(1)[0]?.score ?? 0;
    const opened = newlyUnlocked(skins.knownBest(), best);
    skins.apply();
    if (opened.length) toast.show(`New skin for everyone today: ${opened.map((k) => k.name).join(', ')}`);
  }
}
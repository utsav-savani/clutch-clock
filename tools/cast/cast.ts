// Dev-only character sheet: every member of the cast, big, in a few states.
import '../../src/ui/fonts';
import { Cast } from '../../src/ui/render/characters';

const cv = document.getElementById('c') as HTMLCanvasElement;
const ctx = cv.getContext('2d')!;
const cast = new Cast(ctx);
cast.pointer = { x: 800, y: 820 };
const t = Number(new URLSearchParams(location.search).get('t') ?? '0.4');
const label = (s: string, x: number, y: number) => {
  ctx.font = "700 18px 'JetBrains Mono', monospace";
  ctx.fillStyle = '#F4EFE6';
  ctx.textAlign = 'center';
  ctx.fillText(s, x, y);
};
function draw(time: number) {
  ctx.clearRect(0, 0, 1600, 900);
  // row 1: Zap at life 1, 0.5, 0.1 ; Nimbus
  cast.zap(1, 180, 190, 90, time, 1, 1);
  label('ZAP · flick', 180, 330);
  cast.zap(2, 450, 190, 90, time, 1, 0.12);
  label('ZAP · time running out', 450, 330);
  cast.nimbus(760, 190, 110, time);
  label('NIMBUS · first target', 760, 340);
  cast.swift(1100, 190, 100, time, { x: 600, y: -200 }, false);
  label('SWIFT · track', 1100, 330);
  cast.swift(1400, 190, 100, time, { x: -500, y: 300 }, true);
  label('SWIFT · on target', 1400, 330);
  // row 2: Raider lean -1,0,1 + charging ; Wisp
  cast.raider(1, 180, 560, 90, time, 1, 1);
  label('RAIDER · peeks right', 180, 760);
  cast.raider(2, 450, 560, 90, time, 0, 0.1);
  label('RAIDER · about to fire', 450, 760);
  const big = (cx: number, cy: number, pts: { x: number; y: number }[], held: boolean, who: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(2, 2);
    ctx.translate(-pts[pts.length - 1]!.x, -pts[pts.length - 1]!.y);
    cast.wisp({ x: pts[pts.length - 1]!.x + 44, y: pts[pts.length - 1]!.y + 46 }, pts, time, held, who);
    ctx.restore();
  };
  big(1130, 640, Array.from({ length: 16 }, (_, i) => ({ x: i * 14, y: -Math.sin(i / 3) * 18 + i * 2 })), false, 'BWA');
  label("WISP · today's #1 ghost", 1000, 800);
  big(1470, 640, Array.from({ length: 4 }, () => ({ x: 0, y: 0 })), true, 'UTS');
  label('WISP · aiming (held)', 1400, 800);
}
draw(t);
(window as unknown as { draw: (t: number) => void }).draw = draw;

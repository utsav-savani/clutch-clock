// Renders the game's own synthesised sounds offline, sample-exact, for the demo video.
// Open through the Vite dev server; tools/video/edit.mjs calls window.renderSounds.
import { Synth } from '../../src/infra/audio';
import type { Sfx } from '../../src/infra/audio';

interface Ev { at: number; s: Sfx | 'hum'; pan?: number; intensity?: number; on?: boolean }

function wav(buf: AudioBuffer): string {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, buf.sampleRate, true);
  out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch).keys()].map((c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, Math.max(-1, Math.min(1, data[c]![i]!)) * 0x7fff, true);
  let bin = '';
  const bytes = new Uint8Array(out.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

(window as unknown as { renderSounds: (evs: Ev[], seconds: number) => Promise<string> }).renderSounds = async (evs, seconds) => {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const synth = new Synth();
  const master = ctx.createGain();
  master.gain.value = 0.55;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  Object.assign(synth as unknown as { ctx: BaseAudioContext; master: GainNode }, { ctx, master });
  // Group events into render quanta; the context pauses at each one and the synth plays as it would live.
  const q = 128 / rate;
  const groups = new Map<number, Ev[]>();
  for (const e of evs) {
    const k = Math.max(1, Math.round(e.at / q));
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const [k, list] of groups) {
    void ctx.suspend(k * q).then(() => {
      for (const e of list) {
        if (e.s === 'hum') synth.setHum(!!e.on, e.intensity);
        else synth.play(e.s, e.pan, e.intensity);
      }
      void ctx.resume();
    });
  }
  return wav(await ctx.startRendering());
};

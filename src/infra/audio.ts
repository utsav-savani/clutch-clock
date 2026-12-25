/**
 * Every sound is synthesised with WebAudio at runtime: no audio files, no licences,
 * near-zero latency. One shared AudioContext, created on the first user gesture.
 */
export type Sfx = 'hit' | 'perfect' | 'miss' | 'expire' | 'peek' | 'falseStart' | 'countdown' | 'go' | 'buzzer' | 'brief' | 'results' | 'save' | 'ui';

export class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hum: { osc: OscillatorNode; gain: GainNode } | null = null;
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  play(s: Sfx, pan = 0, intensity = 1): void {
    const c = this.ctx;
    const out = this.master;
    if (!c || !out || this.muted) return;
    const t = c.currentTime;
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(out);
    switch (s) {
      case 'hit':
        this.tone(p, t, 'triangle', 880 + 500 * intensity, 1320 + 700 * intensity, 0.07, 0.35);
        this.noise(p, t, 0.03, 4000, 0.18);
        break;
      case 'perfect':
        this.tone(p, t, 'triangle', 1320, 1980, 0.08, 0.4);
        this.tone(p, t + 0.05, 'sine', 1980, 2640, 0.12, 0.25);
        this.noise(p, t, 0.04, 6000, 0.2);
        break;
      case 'miss':
        this.tone(p, t, 'sine', 180, 90, 0.09, 0.35);
        break;
      case 'expire':
        this.tone(p, t, 'square', 320, 240, 0.07, 0.07);
        break;
      case 'peek':
        this.tone(p, t, 'sine', 2400, 2400, 0.03, 0.08);
        break;
      case 'falseStart':
        this.tone(p, t, 'sawtooth', 140, 110, 0.18, 0.14);
        break;
      case 'countdown':
        this.tone(p, t, 'square', 880, 880, 0.08, 0.12);
        break;
      case 'go':
        this.tone(p, t, 'square', 1320, 1320, 0.16, 0.14);
        break;
      case 'buzzer':
        this.tone(p, t, 'sawtooth', 220, 200, 0.35, 0.16);
        this.tone(p, t, 'square', 110, 100, 0.35, 0.1);
        break;
      case 'brief':
        this.noise(p, t, 0.45, 1200, 0.22, true);
        break;
      case 'results':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(p, t + i * 0.09, 'triangle', f, f, 0.35, 0.22));
        break;
      case 'save':
        this.tone(p, t, 'sine', 660, 990, 0.12, 0.3);
        this.tone(p, t + 0.08, 'sine', 990, 1320, 0.16, 0.25);
        break;
      case 'ui':
        this.tone(p, t, 'sine', 1200, 1200, 0.025, 0.12);
        break;
    }
  }

  /** Continuous hum while the cursor rides the tracking target. */
  setHum(on: boolean, intensity = 1): void {
    const c = this.ctx;
    const out = this.master;
    if (!c || !out) return;
    if (!this.hum) {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 220;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      const gain = c.createGain();
      gain.gain.value = 0;
      osc.connect(f).connect(gain).connect(out);
      osc.start();
      this.hum = { osc, gain };
    }
    const target = on && !this.muted ? 0.05 * intensity : 0;
    this.hum.gain.gain.setTargetAtTime(target, c.currentTime, 0.03);
    this.hum.osc.frequency.setTargetAtTime(on ? 220 + 80 * intensity : 180, c.currentTime, 0.1);
  }

  private tone(dst: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, vol: number): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dst);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dst: AudioNode, t: number, dur: number, freq: number, vol: number, sweep = false): void {
    const c = this.ctx!;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * 5, t + dur);
    f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dst);
    src.start(t);
  }
}

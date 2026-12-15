/**
 * Tiny Web Audio synthesizer. All sounds are generated procedurally so the
 * game needs no audio assets and works fully offline.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  enabled = true;

  /** Must be triggered from a user gesture at least once. */
  unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor: typeof AudioContext | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (this.master) this.master.gain.value = value ? 0.55 : 0;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.16, slideTo?: number, delay = 0): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    } catch {
      /* audio is non-critical */
    }
  }

  private noise(dur: number, gain: number, freq: number, q = 1, delay = 0, type: BiquadFilterType = 'bandpass'): void {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuffer) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.03);
    } catch {
      /* audio is non-critical */
    }
  }

  uiClick(): void {
    this.tone(560, 0.06, 'triangle', 0.07, 760);
  }

  jump(): void {
    this.tone(280, 0.14, 'sine', 0.06, 540);
  }

  whoosh(kind: 'punch' | 'kick'): void {
    if (kind === 'kick') {
      this.noise(0.2, 0.07, 760, 1.6);
    } else {
      this.noise(0.11, 0.05, 1700, 2.2);
    }
  }

  hit(points: number, blocked: boolean): void {
    if (blocked) {
      this.noise(0.09, 0.14, 1100, 1.2);
      this.tone(230, 0.08, 'square', 0.045, 150);
      return;
    }
    const heavy = points >= 3;
    this.noise(0.11, heavy ? 0.24 : 0.16, heavy ? 300 : 420, 0.9);
    this.tone(heavy ? 96 : 130, heavy ? 0.22 : 0.15, 'sine', heavy ? 0.3 : 0.2, 48);
    if (points >= 5) this.tone(64, 0.36, 'triangle', 0.18, 34);
  }

  guardBreak(): void {
    this.noise(0.22, 0.17, 620, 0.8);
    this.tone(170, 0.3, 'sawtooth', 0.11, 62);
  }

  bell(): void {
    this.tone(920, 0.5, 'sine', 0.13);
    this.tone(1380, 0.42, 'sine', 0.06, undefined, 0.01);
    this.tone(460, 0.5, 'triangle', 0.07, undefined, 0.01);
  }

  fight(): void {
    this.tone(196, 0.24, 'sawtooth', 0.09, 392);
    this.tone(392, 0.34, 'triangle', 0.1, 587, 0.12);
  }

  ko(): void {
    this.noise(0.7, 0.16, 900, 0.5);
    this.tone(140, 0.6, 'sawtooth', 0.16, 46);
    this.tone(880, 0.7, 'sine', 0.1, 220, 0.05);
  }

  crowd(strong = false): void {
    this.noise(strong ? 1.1 : 0.6, strong ? 0.1 : 0.06, 1300, 0.4, 0, 'bandpass');
    this.noise(strong ? 1.0 : 0.5, strong ? 0.07 : 0.04, 600, 0.5, 0.05, 'bandpass');
  }

  victory(): void {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((n, i) => this.tone(n, 0.28, 'triangle', 0.11, undefined, i * 0.11));
    this.crowd(true);
  }

  defeat(): void {
    const notes = [392, 349, 294, 220];
    notes.forEach((n, i) => this.tone(n, 0.32, 'sawtooth', 0.08, n * 0.92, i * 0.14));
  }
}

export const sfx = new Sfx();

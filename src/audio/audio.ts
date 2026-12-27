// Sons de nature et bruitages synthétisés, sans instrument ni fichier externe.
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private water!: GainNode;
  private next = 0;
  muted = false;

  /** À appeler depuis un clic : les navigateurs l'exigent. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const wind = this.loop('lowpass', 420, 0.09);
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.09;
    depth.gain.value = 0.05;
    lfo.connect(depth).connect(wind.gain);
    lfo.start();
    this.water = this.loop('bandpass', 1700, 0);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.05);
  }

  setWater(level: number): void {
    if (this.ctx) this.water.gain.setTargetAtTime(level * 0.12, this.ctx.currentTime, 0.2);
  }

  /** Chants d'oiseaux le jour, grillons la nuit ; à appeler à chaque image. */
  ambience(night: boolean, birds: number): void {
    if (!this.ctx || this.muted || this.ctx.currentTime < this.next) return;
    const r = Math.random;
    if (night) {
      this.next = this.ctx.currentTime + 0.7 + r() * 0.9;
      const f = 4100 + r() * 300;
      for (let i = 0; i < 4; i++) this.drop(f, f * 1.01, 0.045, 0.018, i * 0.07);
      return;
    }
    this.next = this.ctx.currentTime + (1.5 + r() * 4) / Math.max(0.2, birds);
    const base = 2200 + r() * 1400, n = 2 + Math.floor(r() * 4), up = r() < 0.5;
    for (let i = 0; i < n; i++) this.drop(base * (1 + r() * 0.2), base * (up ? 1.45 : 0.75), 0.07 + r() * 0.05, 0.03, i * (0.1 + r() * 0.05));
  }
  /** Battements d'ailes. */
  wings(): void { for (let i = 0; i < 7; i++) this.puff(1500, 0.05, 0.16, i * 0.065); }

  step(): void { this.puff(700 + Math.random() * 300, 0.06, 0.1); }
  jump(): void { this.puff(1200, 0.12, 0.09); }
  land(): void { this.puff(260, 0.12, 0.3); }
  coin(): void { this.drop(900, 1500, 0.1, 0.15); }
  star(): void { this.drop(600, 1300, 0.12, 0.2); this.drop(900, 1900, 0.12, 0.14, 0.09); }
  good(): void { [0, 0.1, 0.2].forEach((t, i) => this.drop(500 + i * 180, 1000 + i * 320, 0.14, 0.2, t)); }
  bad(): void { this.puff(180, 0.22, 0.4); }
  gate(): void { this.puff(140, 1.3, 0.9); this.puff(90, 1.6, 0.9); }

  private loop(type: BiquadFilterType, freq: number, gain: number): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return g;
  }

  private puff(freq: number, dur: number, gain: number, delay = 0): void {
    if (!this.ctx) return;
    const { ctx } = this, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.2, dur);
  }

  /** Goutte d'eau : glissement rapide vers l'aigu. */
  private drop(from: number, to: number, dur: number, gain: number, delay = 0): void {
    if (!this.ctx) return;
    const { ctx } = this, t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }
}

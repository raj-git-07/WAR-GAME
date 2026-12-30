// Procedural Web Audio API sound synthesizer — zero external audio dependencies
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterGain: GainNode | null = null;
  private masterVolume = 0.45;

  // Continuous helicopter rotor loop
  private rotorTimer = 0;
  private unlocked = false;

  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Build reusable white noise buffer (2s)
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.unlocked = true;
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  setVolume(v: number) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  getVolume(): number {
    return this.masterVolume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playCannon(volume = 0.9) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    // Low punch oscillator
    const osc = this.ctx.createOscillator();
    const oscG = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.36);
    oscG.gain.setValueAtTime(0.8 * volume, t);
    oscG.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(oscG).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.46);

    // Filtered noise blast
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.48);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.75 * volume, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    src.connect(filter).connect(ng).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.54);
  }

  playRifle(volume = 0.35, pitch = 1.0) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 * pitch + Math.random() * 260, t);
    filter.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45 * volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.095);
  }

  playRocket(volume = 0.55) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, t);
    filter.frequency.exponentialRampToValueAtTime(2200, t + 0.14);
    filter.frequency.exponentialRampToValueAtTime(360, t + 0.42);
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.linearRampToValueAtTime(0.55 * volume, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.48);
  }

  playExplosion(distance = 0, big = false) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const atten = Math.max(0.08, Math.min(1, 1 - distance / 210));
    const vol = (big ? 1.0 : 0.72) * atten;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(big ? 92 : 115, t);
    osc.frequency.exponentialRampToValueAtTime(20, t + (big ? 0.95 : 0.55));
    og.gain.setValueAtTime(vol * 0.85, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + (big ? 1.0 : 0.58));
    osc.connect(og).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (big ? 1.05 : 0.6));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 1600 : 1200, t);
    filter.frequency.exponentialRampToValueAtTime(110, t + (big ? 1.15 : 0.65));
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.9, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + (big ? 1.2 : 0.7));
    src.connect(filter).connect(ng).connect(this.masterGain);
    src.start(t);
    src.stop(t + (big ? 1.25 : 0.72));
  }

  playHitmarker() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1850, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.045);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  playReload() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const click = (offset: number, freq: number) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + offset + 0.045);
      g.gain.setValueAtTime(0.22, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.05);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + offset);
      osc.stop(t + offset + 0.06);
    };
    click(0, 620);
    click(0.32, 860);
    click(0.65, 1180);
  }

  playPickup() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    [520, 740, 980].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.055);
      g.gain.setValueAtTime(0.16, t + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.14);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.16);
    });
  }

  playJetFlyby() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(1400, t + 0.8);
    filter.frequency.exponentialRampToValueAtTime(220, t + 2.1);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.85);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 2.3);
  }

  playClick() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, t);
    osc.frequency.exponentialRampToValueAtTime(360, t + 0.05);
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  // Terrain-aware footstep SFX ('road' | 'dirt' | 'water')
  playFootstep(surface: 'road' | 'dirt' | 'water' = 'dirt') {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'water' ? 'bandpass' : 'lowpass';
    filter.frequency.value = surface === 'road' ? 520 : surface === 'water' ? 980 : 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(surface === 'water' ? 0.14 : 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (surface === 'water' ? 0.12 : 0.055));
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.13);
  }

  playShotgun() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.32);
  }

  // Continuous engine, drift, rain & thunder ambience timers
  private engineTimer = 0;
  private driftTimer = 0;
  private rainTimer = 0;

  tickEngine(dt: number, speedRatio: number, boosting: boolean, isSportscar: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const clamped = Math.max(0.05, Math.min(1.4, speedRatio));
    const interval = isSportscar ? Math.max(0.042, 0.09 - clamped * 0.036) : Math.max(0.075, 0.13 - clamped * 0.03);
    this.engineTimer -= dt;
    if (this.engineTimer > 0) return;
    this.engineTimer = interval;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isSportscar ? 'sawtooth' : 'triangle';
    const baseFreq = isSportscar ? (58 + clamped * 135 + (boosting ? 38 : 0)) : (36 + clamped * 44);
    osc.frequency.setValueAtTime(baseFreq, t);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = isSportscar ? (280 + clamped * 520) : 180;
    g.gain.setValueAtTime(isSportscar ? 0.042 + clamped * 0.035 : 0.04, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + interval * 1.15);
    osc.connect(filter).connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + interval * 1.2);
  }

  tickDrift(dt: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    this.driftTimer -= dt;
    if (this.driftTimer > 0) return;
    this.driftTimer = 0.09;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650 + Math.random() * 250, t);
    filter.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.12);
  }

  tickRainAmbience(dt: number, heavy: boolean) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    this.rainTimer -= dt;
    if (this.rainTimer > 0) return;
    this.rainTimer = 0.22;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = heavy ? 1200 : 1850;
    filter.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.065 : 0.036, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.3);
  }

  playThunder() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, t);
    filter.frequency.exponentialRampToValueAtTime(55, t + 2.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(t);
    src.stop(t + 2.5);
  }

  // Call every frame while player pilots helicopter
  tickRotor(dt: number, boosting: boolean) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const interval = boosting ? 0.078 : 0.105;
    this.rotorTimer -= dt;
    if (this.rotorTimer <= 0) {
      this.rotorTimer = interval;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = boosting ? 280 : 210;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(filter).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.075);
    }
  }
}

// Grainworks — synthesized sound effects.
// No audio files: every sound is built from oscillators and filtered noise
// through the Web Audio API. Created lazily on the first user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
    this.lastPour = 0;
  }

  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  resume() {
    if (this.ensure() && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) { this.muted = m; }

  noise(dur, filterFreq, gain, type = 'lowpass') {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  tone(freq, dur, gain, type = 'sine', slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Soft granular patter while pouring material.
  pour() {
    const now = performance.now();
    if (now - this.lastPour < 90) return;
    this.lastPour = now;
    this.noise(0.09, 900 + Math.random() * 700, 0.05, 'bandpass');
  }

  pop() { this.tone(320, 0.09, 0.12, 'triangle', 180); }

  thud() { this.tone(90, 0.16, 0.2, 'sine', 45); this.noise(0.1, 300, 0.1); }

  boom() {
    this.noise(0.7, 420, 0.5);
    this.tone(70, 0.6, 0.45, 'sine', 28);
    this.noise(0.25, 3200, 0.12, 'highpass');
  }

  splash() { this.noise(0.3, 1400, 0.14, 'bandpass'); }

  grow() { this.tone(660, 0.12, 0.08, 'sine', 880); }

  // Little major arpeggio when a quest completes.
  chime() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.35, 0.12, 'sine'), i * 90);
    });
  }
}

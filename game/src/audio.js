// audio.js — all sound is synthesised with WebAudio: the low rumble of granite
// on pebbled ice, the clack of a takeout, brush swishes, harbour bells for a score.
// No audio files, nothing loaded over the network.

export class HarbourAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.sweepGain = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const noise = this.noiseBuffer();
    // Continuous ice rumble, gain follows the fastest moving stone.
    this.slideGain = this.loopedNoise(noise, 320, 0.7);
    // Brush swish, gain follows sweeping intensity.
    this.sweepGain = this.loopedNoise(noise, 2400, 0.9);
  }

  noiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {           // pinkish noise, softer than white
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    return buffer;
  }

  loopedNoise(buffer, filterFreq, q) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = q;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start();
    return gain;
  }

  setSlideLevel(speed) {
    if (!this.ctx || this.muted) return;
    const target = Math.min(0.16, speed / 2600);
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }
  setSweepLevel(intensity) {
    if (!this.ctx || this.muted) return;
    this.sweepGain.gain.setTargetAtTime(Math.min(0.12, intensity * 0.12), this.ctx.currentTime, 0.05);
  }

  stoneClack(strength) {
    if (!this.ctx || this.muted || strength <= 0.02) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900 + strength * 900, t);
    osc.frequency.exponentialRampToValueAtTime(720, t + 0.09);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05 + strength * 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.16);
  }

  releaseThud() { this.tone(140, 0.12, 0.10, 'sine'); }
  uiClick() { this.tone(660, 0.05, 0.05, 'triangle'); }

  scoreBells(points) {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < Math.max(1, points); i++)
      setTimeout(() => this.tone(523 * Math.pow(1.335, i), 0.5, 0.09, 'sine'), i * 160);
  }

  tone(freq, seconds, volume, type) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type; osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this.slideGain.gain.value = 0;
      this.sweepGain.gain.value = 0;
    }
    return this.muted;
  }
}

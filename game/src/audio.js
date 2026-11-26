// audio.js — one job: every sound, synthesised live with WebAudio (no audio files).
export class SoundEngine {
  constructor() {
    this.ctx = null; this.engineOsc = null; this.engineGain = null; this.windGain = null; this.muted = false;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 68;
    const osc2 = this.ctx.createOscillator(); osc2.type = 'sawtooth'; osc2.frequency.value = 69.5;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(filt); osc2.connect(filt); filt.connect(this.engineGain); this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start(); osc2.start();
    // Wind: looped filtered noise.
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const band = this.ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 500;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.0;
    noise.connect(band); band.connect(this.windGain); this.windGain.connect(this.ctx.destination);
    noise.start();
  }
  update(throttle, speed, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.05 : 0, t, 0.15);
    this.engineOsc.frequency.setTargetAtTime(58 + throttle * 70 + speed * 0.25, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed * 0.0006) : 0, t, 0.2);
  }
  blip(freq, dur = 0.12, type = 'sine', vol = 0.18) {
    if (!this.ctx || this.muted) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + dur);
  }
  ring() { this.blip(880, 0.18); setTimeout(() => this.blip(1320, 0.22), 90); }
  alarm() { this.blip(220, 0.25, 'square', 0.12); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.3, 'triangle', 0.2), i * 130)); }
  thud() { this.blip(70, 0.4, 'sine', 0.3); }
}

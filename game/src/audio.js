// Ember Ridge GP — sound. Everything is synthesised live with the
// Web Audio API: no audio files, no network, nothing to load. The
// engine is two detuned oscillators through a low-pass filter, the
// skid is filtered noise, and the countdown and boost are short
// blips. Audio starts on the first user gesture, as browsers require.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidGain = null;
    this.started = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Engine: a sawtooth and a square an octave up, low-passed so it
    // growls instead of buzzing.
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 140;
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.4;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Skid: a looped noise buffer through a band-pass filter.
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    noise.start();
    this.started = true;
  }

  // Called every frame while racing: engine pitch follows speed,
  // skid volume follows how sideways the car is.
  update(speed, maxSpeed, skidAmount, boosting) {
    if (!this.ctx || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
      return;
    }
    const t = this.ctx.currentTime;
    const ratio = Math.min(1, Math.abs(speed) / maxSpeed);
    const freq = 62 + ratio * 210 + (boosting ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(500 + ratio * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.045 + ratio * 0.05, t, 0.1);
    this.skidGain.gain.setTargetAtTime(Math.min(0.12, skidAmount * 0.14), t, 0.05);
  }

  beep(freq, dur, when = 0, type = 'sine', vol = 0.16) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'square', 0.12);
  }

  boost() {
    this.beep(220, 0.35, 0, 'sawtooth', 0.08);
    this.beep(440, 0.3, 0.08, 'sawtooth', 0.06);
  }

  toggleMute() {
    // Muting silences the engine and skid loop at once; the beeps
    // check the same flag before they play.
    this.muted = !this.muted;
    return this.muted;
  }
}

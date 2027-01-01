// ---------------------------------------------------------------------------
// audio.js — synthesized sound, in the spirit of the 1982 PC speaker.
//
// No audio files: everything is generated with the Web Audio API.
//   engine   four-cylinder firing frequency + harmonics + vibrato,
//            pitch/volume/brightness follow RPM (throttle)
//   wind     band-passed noise rising with airspeed
//   rumble   low-passed noise while rolling on the ground
//   horn     intermittent stall warning
//   one-shot touchdown thump, crash, flap click
//
// The AudioContext is created on the first user gesture (dismiss boot),
// as required by browser autoplay policies.
// ---------------------------------------------------------------------------

import { clamp } from './world.js';

export class AudioSystem {
  constructor() {
    this.ready = false;
    this.muted = false;
    this.ctx = null;
  }

  start() {
    if (this.ready) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Shared white-noise buffer (2 s).
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // ------------------------------------------------------------- engine
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 700;
    this.engFilter.Q.value = 0.8;
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.master);

    const mkOsc = (type, freq, gain, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(this.engFilter);
      o.start();
      return o;
    };
    // firing frequency of a 4-cylinder 4-stroke at idle ≈ 26 Hz
    this.osc1 = mkOsc('sawtooth', 26, 0.5);
    this.osc2 = mkOsc('sawtooth', 52, 0.3, 7);
    this.osc3 = mkOsc('sine', 78, 0.2);

    // Mechanical roughness: slow vibrato on the saws.
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 12;
    this.lfoGain = ctx.createGain();
    this.lfoGain.gain.value = 1.8;
    this.lfo.connect(this.lfoGain);
    this.lfoGain.connect(this.osc1.frequency);
    this.lfoGain.connect(this.osc2.frequency);
    this.lfo.start();

    // --------------------------------------------------------------- wind
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 0.6;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuf;
    windSrc.loop = true;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // ------------------------------------------------------------- rumble
    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 220;
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = this.noiseBuf;
    rumbleSrc.loop = true;
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(this.rumbleGain);
    this.rumbleGain.connect(this.master);
    rumbleSrc.start();

    // ---------------------------------------------------------- stall horn
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.hornOsc = ctx.createOscillator();
    this.hornOsc.type = 'square';
    this.hornOsc.frequency.value = 760;
    this.hornOsc.connect(this.hornGain);
    this.hornGain.connect(this.master);
    this.hornOsc.start();

    this.ready = true;
  }

  setMuted(m) {
    this.muted = m;
  }

  // Called every animation frame with the latest telemetry.
  update(tel, opts = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    const tc = 0.08;
    const alive = ctx.state === 'running' && !opts.paused && !tel.crashed;

    // Engine: firing frequency = RPM / 60 * (cylinders / 2).
    const rpm = alive ? tel.rpm : 0;
    const fire = (rpm / 60) * 2;
    const eg = rpm > 60 ? 0.05 + 0.32 * clamp((rpm - 700) / 2000, 0, 1) : 0;
    if (fire > 0) {
      this.osc1.frequency.setTargetAtTime(Math.max(24, fire), t, tc);
      this.osc2.frequency.setTargetAtTime(Math.max(48, fire * 2.02), t, tc);
      this.osc3.frequency.setTargetAtTime(Math.max(72, fire * 3.02), t, tc);
      this.engFilter.frequency.setTargetAtTime(300 + rpm * 0.5, t, tc);
    }
    this.engGain.gain.setTargetAtTime(eg, t, tc);

    // Wind noise grows with airspeed.
    const v = alive ? tel.airspeedMs : 0;
    this.windGain.gain.setTargetAtTime(clamp((v - 14) / 70, 0, 1) * 0.13, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(400 + v * 9, t, 0.15);

    // Tire rumble on the ground.
    const gs = alive && tel.onGround ? tel.groundSpeedKt : 0;
    this.rumbleGain.gain.setTargetAtTime(clamp(gs / 60, 0, 1) * 0.12, t, 0.05);

    // Stall horn: intermittent, ~4 Hz.
    let hg = 0;
    if (alive && tel.stall) hg = (t * 4) % 1 < 0.5 ? 0.16 : 0;
    this.hornGain.gain.setTargetAtTime(hg, t, 0.01);

    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, 0.03);
  }

  // ---------------------------------------------------------------------
  // One-shots
  // ---------------------------------------------------------------------
  _burst(dur, freq, peak) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  thump(fpm = 300) {
    if (!this.ready) return;
    const k = clamp(fpm / 900, 0.2, 1);
    this._burst(0.25 + 0.2 * k, 420, 0.5 * k);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35 * k, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.35);
  }

  crash() {
    if (!this.ready) return;
    this._burst(0.9, 900, 0.6);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.9);
  }

  click() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 1150;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.06);
  }
}

// Web Audio API Procedural Sound Synthesizer for Hogwarts Wizard's Chess
// Produces carved stone scrapes, heavy footsteps, sword clangs, and shattering rock without external MP3 dependencies.

class WizardSoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
  }

  createNoiseBuffer(ctx, durationSec) {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  playStoneSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.09);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playStoneSlide(durationSec = 0.55) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Grinding granite noise filtered through low bandpass
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, durationSec);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(210, now);
    filter.frequency.linearRampToValueAtTime(155, now + durationSec);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.08);
    gain.gain.setValueAtTime(0.14, now + Math.max(0.09, durationSec - 0.1));
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + durationSec);
  }

  playFootstepThud(volume = 0.24) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.12);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playPieceProtest() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Double grumbling stone knock
    [0, 0.13].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 0 ? 130 : 98, now + offset);
      osc.frequency.exponentialRampToValueAtTime(58, now + offset + 0.11);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      gain.gain.setValueAtTime(0.16, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.13);
    });
  }

  playSwordSwing() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.22);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.18);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  playStoneShatter(intensity = 1.0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Sub-bass impact boom
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(115 * intensity, now);
    boom.frequency.exponentialRampToValueAtTime(26, now + 0.42);
    boomGain.gain.setValueAtTime(Math.min(0.55, 0.42 * intensity), now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    boom.connect(boomGain);
    boomGain.connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.45);

    // 2. Metallic steel clang harmonics
    [680, 1140, 1790].forEach((freq, i) => {
      const clang = ctx.createOscillator();
      const cGain = ctx.createGain();
      clang.type = i === 0 ? 'triangle' : 'sine';
      clang.frequency.setValueAtTime(freq, now);
      clang.frequency.exponentialRampToValueAtTime(freq * 0.76, now + 0.28);
      cGain.gain.setValueAtTime(0.11 / (i + 1), now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
      clang.connect(cGain);
      cGain.connect(ctx.destination);
      clang.start(now);
      clang.stop(now + 0.31);
    });

    // 3. Explosive stone crack + cascading rubble debris
    const crack = ctx.createBufferSource();
    crack.buffer = this.createNoiseBuffer(ctx, 0.65);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.38, now);
    crackGain.gain.exponentialRampToValueAtTime(0.04, now + 0.22);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    crack.connect(hp);
    hp.connect(crackGain);
    crackGain.connect(ctx.destination);
    crack.start(now);
    crack.stop(now + 0.65);

    // 4. Scattered pebble bounces
    for (let i = 0; i < 6; i++) {
      const delay = 0.14 + i * 0.075 + Math.random() * 0.04;
      const pOsc = ctx.createOscillator();
      const pGain = ctx.createGain();
      pOsc.type = 'triangle';
      pOsc.frequency.setValueAtTime(280 + Math.random() * 420, now + delay);
      pOsc.frequency.exponentialRampToValueAtTime(110, now + delay + 0.05);
      pGain.gain.setValueAtTime(0.08 * (1 - i * 0.12), now + delay);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.055);
      pOsc.connect(pGain);
      pGain.connect(ctx.destination);
      pOsc.start(now + delay);
      pOsc.stop(now + delay + 0.06);
    }
  }

  playSwordDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    [0.0, 0.19, 0.31].forEach((t, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 - idx * 90, now + t);
      osc.frequency.exponentialRampToValueAtTime(180, now + t + 0.14);
      gain.gain.setValueAtTime(0.22 / (idx + 1), now + t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + 0.16);
    });
  }
}

export const soundEngine = new WizardSoundEngine();

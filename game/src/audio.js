// audio.js — procedural WebAudio bleeps. No audio files: every sound is a
// few oscillators shaped on the fly, so the game stays fully offline.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  /** Browsers only allow audio after a gesture; call this from input handlers. */
  unlockAudio() {
    if (!this.context) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) this.context = new Ctor();
    }
    if (this.context && this.context.state === 'suspended') this.context.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
    if (this.muted || !this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + seconds);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  stepSound() { this.tone(190 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.03 }); }
  bumpSound() { this.tone(90, 0.12, { type: 'square', gain: 0.05, slideTo: 55 }); }
  coinSound() { this.tone(1180, 0.09, { gain: 0.07 }); this.tone(1560, 0.14, { gain: 0.06, delay: 0.06 }); }
  gemSound() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.16, { gain: 0.07, delay: i * 0.07 })); }
  oilSound() { this.tone(420, 0.25, { type: 'triangle', gain: 0.09, slideTo: 760 }); }
  keySound() { this.tone(660, 0.12, { type: 'square', gain: 0.05 }); this.tone(990, 0.22, { type: 'square', gain: 0.05, delay: 0.1 }); }
  gateUnlockSound() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', gain: 0.09, delay: i * 0.11 })); }
  lockedSound() { this.tone(160, 0.16, { type: 'square', gain: 0.06 }); this.tone(140, 0.2, { type: 'square', gain: 0.06, delay: 0.13 }); }
  wraithHitSound() { this.tone(720, 0.4, { type: 'sawtooth', gain: 0.08, slideTo: 110 }); }
  levelCompleteSound() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.1, delay: i * 0.13 })); }
  victorySound() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', gain: 0.1, delay: i * 0.16 })); }
  gameOverSound() { [440, 349, 262, 196].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.1, delay: i * 0.22 })); }
}

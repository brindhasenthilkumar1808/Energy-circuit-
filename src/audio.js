// ENERGY CIRCUIT — Phase 20: Procedural Web Audio Synthesizer & Music Engine
// Zero external assets: dual-oscillator turbine + sub rumble, electronic racing music
// step sequencer, level-specific environment ambience, energy collection & crunchy collision SFX.

const LEVEL_THEMES = {
  training: { bpm: 126, root: 73.42, bassPattern: [0, 0, 12, 0, 3, 0, 7, 5], ambFreq: 98, ambVol: 0.04 },
  split_stream: { bpm: 136, root: 82.41, bassPattern: [0, 0, 7, 12, 0, 3, 10, 7], ambFreq: 128, ambVol: 0.045 },
  voltage_overview: { bpm: 142, root: 92.5, bassPattern: [0, 12, 0, 7, 3, 10, 0, 12], ambFreq: 146, ambVol: 0.05 },
  reactor_run: { bpm: 138, root: 65.41, bassPattern: [0, 0, 1, 0, 7, 0, 3, 1], ambFreq: 56, ambVol: 0.068 },
  breaker: { bpm: 150, root: 98.0, bassPattern: [0, 12, 7, 12, 3, 10, 7, 15], ambFreq: 68, ambVol: 0.072 },
  default: { bpm: 134, root: 82.41, bassPattern: [0, 0, 12, 7, 3, 0, 10, 7], ambFreq: 110, ambVol: 0.045 },
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ready = false;

    // Continuous engine nodes
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;

    this.conduitOsc = null;
    this.conduitGain = null;
    this.conduitFilter = null;

    // Level-specific environment ambience drone
    this.ambOsc = null;
    this.ambGain = null;
    this.ambFilter = null;

    // Electronic music sequencer state
    this.theme = LEVEL_THEMES.default;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicPlaying = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.36;
    this.master.connect(this.ctx.destination);

    // Pre-generate short white noise buffer for hi-hats & crunchy collisions
    const bufLen = this.ctx.sampleRate * 0.4;
    this.noiseBuffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    // Turbine engine synth (dual detuned oscillators + sub rumble through lowpass)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 4.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 68;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 136;

    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 44;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineSub.connect(this.engineGain);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSub.start();

    // Conduit magnetic lock resonance
    this.conduitFilter = this.ctx.createBiquadFilter();
    this.conduitFilter.type = 'bandpass';
    this.conduitFilter.frequency.value = 640;
    this.conduitFilter.Q.value = 8;

    this.conduitGain = this.ctx.createGain();
    this.conduitGain.gain.value = 0.0;

    this.conduitOsc = this.ctx.createOscillator();
    this.conduitOsc.type = 'sawtooth';
    this.conduitOsc.frequency.value = 180;
    this.conduitOsc.connect(this.conduitFilter);
    this.conduitFilter.connect(this.conduitGain);
    this.conduitGain.connect(this.master);
    this.conduitOsc.start();

    // Level-specific ambient environment hum
    this.ambFilter = this.ctx.createBiquadFilter();
    this.ambFilter.type = 'lowpass';
    this.ambFilter.frequency.value = 210;
    this.ambGain = this.ctx.createGain();
    this.ambGain.gain.value = 0.0;
    this.ambOsc = this.ctx.createOscillator();
    this.ambOsc.type = 'sawtooth';
    this.ambOsc.frequency.value = this.theme.ambFreq;
    this.ambOsc.connect(this.ambFilter);
    this.ambFilter.connect(this.ambGain);
    this.ambGain.connect(this.master);
    this.ambOsc.start();

    this.ready = true;
  }

  setEnvironment(trackKey) {
    this.theme = LEVEL_THEMES[trackKey] || LEVEL_THEMES.default;
    if (this.ready && this.ambOsc && this.ctx) {
      this.ambOsc.frequency.setTargetAtTime(this.theme.ambFreq, this.ctx.currentTime, 0.25);
    }
    if (this.musicPlaying) {
      this.stopMusic();
      this.startMusic();
    }
  }

  startMusic() {
    if (!this.ready || this.musicPlaying) return;
    this.musicPlaying = true;
    const stepMs = (60 / this.theme.bpm / 2) * 1000; // 8th-note grid
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => this.tickMusicStep(), stepMs);
  }

  stopMusic() {
    if (this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicPlaying = false;
  }

  tickMusicStep() {
    if (!this.ready || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const step = this.musicStep % 8;
    const t = this.theme;

    // 4-on-the-floor punchy electronic kick
    if (step % 2 === 0) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(145, now);
      kOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kGain.gain.setValueAtTime(0.22, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      kOsc.connect(kGain);
      kGain.connect(this.master);
      kOsc.start(now);
      kOsc.stop(now + 0.15);
    } else if (this.noiseBuffer) {
      // Crisp off-beat hi-hat tick
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5400;
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(0.06, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(hp);
      hp.connect(hGain);
      hGain.connect(this.master);
      src.start(now);
      src.stop(now + 0.05);
    }

    // Driving octave synthwave bassline
    const semi = t.bassPattern[step];
    const freq = t.root * Math.pow(2, semi / 12);
    const bOsc = this.ctx.createOscillator();
    const bFilter = this.ctx.createBiquadFilter();
    const bGain = this.ctx.createGain();
    bOsc.type = 'sawtooth';
    bOsc.frequency.setValueAtTime(freq, now);
    bFilter.type = 'lowpass';
    bFilter.frequency.setValueAtTime(step % 2 === 0 ? 540 : 380, now);
    bGain.gain.setValueAtTime(0.085, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    bOsc.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(this.master);
    bOsc.start(now);
    bOsc.stop(now + 0.18);

    this.musicStep += 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.36, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  updateContinuous({ active, speedRatio, boosting, inConduit, chain }) {
    if (!this.ready || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.conduitGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.ambGain) this.ambGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    const pitch = 58 + speedRatio * 185 + (boosting ? 65 : 0);
    this.engineOsc1.frequency.setTargetAtTime(pitch, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(pitch * 2.01, now, 0.05);
    if (this.engineSub) this.engineSub.frequency.setTargetAtTime(pitch * 0.5, now, 0.06);
    if (this.ambGain) this.ambGain.gain.setTargetAtTime(this.theme.ambVol, now, 0.16);
    this.engineFilter.frequency.setTargetAtTime(
      260 + speedRatio * 1450 + (boosting ? 1100 : 0),
      now,
      0.06
    );
    this.engineGain.gain.setTargetAtTime(0.08 + speedRatio * 0.14 + (boosting ? 0.06 : 0), now, 0.06);

    if (inConduit) {
      const cFreq = 210 + Math.min(chain, 3.0) * 110 + speedRatio * 90;
      this.conduitOsc.frequency.setTargetAtTime(cFreq, now, 0.04);
      this.conduitFilter.frequency.setTargetAtTime(cFreq * 3.1, now, 0.05);
      this.conduitGain.gain.setTargetAtTime(0.09, now, 0.04);
    } else {
      this.conduitGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  playBoost() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Layer 1: rising plasma turbine sweep
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.48);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(840, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.52);

    // Layer 2: sub-bass sonic ignition punch
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    subGain.gain.setValueAtTime(0.32, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.28);
  }

  playShock() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.26);

    // Crunchy metallic/plasma collision noise burst
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilt = this.ctx.createBiquadFilter();
      nFilt.type = 'bandpass';
      nFilt.frequency.setValueAtTime(1200, now);
      nFilt.frequency.exponentialRampToValueAtTime(280, now + 0.18);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      nSrc.connect(nFilt);
      nFilt.connect(nGain);
      nGain.connect(this.master);
      nSrc.start(now);
      nSrc.stop(now + 0.21);
    }
  }

  playPad() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playBeep(go = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = go ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(go ? 880 : 440, now);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.36 : 0.16));
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + (go ? 0.4 : 0.2));
  }

  playAchievement() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playDeplete() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.34);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playSuperCollect() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880, 1318.5];
    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.032;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playCollect() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playCheckpoint() {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playLap(final = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = final ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}

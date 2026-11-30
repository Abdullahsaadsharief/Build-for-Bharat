/**
 * BolBill Web Audio Feedback & Real-Time Garage Noise Monitor
 * Zero audio asset files — all chimes and waveform analysis use native Web Audio API.
 */

let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Short rising chime played on single tap / headset trigger
 */
export function playStartChime() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [523.25, 783.99]; // C5 -> G5

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.085);
    gain.gain.setValueAtTime(0.001, now + idx * 0.085);
    gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.085 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.085);
    osc.stop(now + idx * 0.085 + 0.14);
  });
}

/**
 * Warm confirmation chime when bill is locked & saved
 */
export function playConfirmChime() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 1046.5]; // C5 -> E5 -> C6

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.07);
    gain.gain.setValueAtTime(0.001, now + idx * 0.07);
    gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.07 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.07);
    osc.stop(now + idx * 0.07 + 0.24);
  });
}

/**
 * Soft tone played after 2 speech recognition failures before opening single-field keypad
 */
export function playSoftFailTone() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [392.0, 329.63]; // G4 -> E4 (soft, non-jarring)

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.13);
    gain.gain.setValueAtTime(0.001, now + idx * 0.13);
    gain.gain.exponentialRampToValueAtTime(0.13, now + idx * 0.13 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.13);
    osc.stop(now + idx * 0.13 + 0.2);
  });
}

/**
 * Subtle keypad tap sound
 */
export function playTapTick() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(640, now);
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

/**
 * Real-time microphone waveform + sustained garage noise detector
 * Triggers noisy-environment banner & press-and-hold fallback when sustained RMS stays high.
 */
export class AudioWaveformMonitor {
  constructor({ barCount = 24, onLevels, onSustainedNoise }) {
    this.barCount = barCount;
    this.onLevels = onLevels || (() => {});
    this.onSustainedNoise = onSustainedNoise || (() => {});
    this.stream = null;
    this.analyser = null;
    this.source = null;
    this.rafId = null;
    this.active = false;
    this.simulatedMode = false;
    this.simulatedNoise = false;
    this.highNoiseSince = 0;
    this.noisyTriggered = false;
    this.noiseThreshold = 0.18; // Sustained loud ambient RMS (engines/compressor)
  }

  async start(useMic = true) {
    this.stop();
    this.active = true;
    this.highNoiseSince = 0;

    if (useMic && navigator?.mediaDevices?.getUserMedia) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false, // Keep raw ambient level visible for noise detection
            autoGainControl: true
          }
        });
        const ctx = getAudioContext();
        if (ctx) {
          this.source = ctx.createMediaStreamSource(this.stream);
          this.analyser = ctx.createAnalyser();
          this.analyser.fftSize = 128;
          this.analyser.smoothingTimeConstant = 0.75;
          this.source.connect(this.analyser);
          this.simulatedMode = false;
          this._tick();
          return;
        }
      } catch {
        // Gracefully fall back to animated simulated waveform if mic unavailable
      }
    }

    this.simulatedMode = true;
    this._tick();
  }

  setSimulatedNoise(enabled) {
    this.simulatedNoise = Boolean(enabled);
    this.noisyTriggered = Boolean(enabled);
    this.onSustainedNoise(this.noisyTriggered);
  }

  _tick() {
    if (!this.active) return;

    const levels = new Array(this.barCount).fill(0.12);

    if (!this.simulatedMode && this.analyser) {
      const freqData = new Uint8Array(this.analyser.frequencyBinCount);
      const timeData = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteFrequencyData(freqData);
      this.analyser.getByteTimeDomainData(timeData);

      // Compute RMS ambient energy
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const norm = (timeData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      const now = performance.now();

      if (rms > this.noiseThreshold) {
        if (!this.highNoiseSince) this.highNoiseSince = now;
        if (!this.noisyTriggered && now - this.highNoiseSince > 1600) {
          this.noisyTriggered = true;
          this.onSustainedNoise(true);
        }
      } else {
        this.highNoiseSince = 0;
      }

      const step = Math.max(1, Math.floor(freqData.length / this.barCount));
      for (let i = 0; i < this.barCount; i++) {
        const val = freqData[Math.min(freqData.length - 1, i * step)] / 255;
        levels[i] = Math.max(0.12, Math.min(1, val * 1.25));
      }
    } else {
      const t = performance.now() / 160;
      const baseAmp = this.simulatedNoise ? 0.58 : 0.34;
      for (let i = 0; i < this.barCount; i++) {
        const centerWeight = 1 - Math.abs(i - this.barCount / 2) / (this.barCount / 1.6);
        const wave = Math.abs(Math.sin(t + i * 0.45) * Math.cos(t * 0.6 - i * 0.2));
        levels[i] = Math.max(0.14, Math.min(1, (0.18 + wave * baseAmp) * Math.max(0.45, centerWeight)));
      }
    }

    this.onLevels(levels);
    this.rafId = requestAnimationFrame(() => this._tick());
  }

  stop() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.source) {
      try { this.source.disconnect(); } catch {}
      this.source = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((tr) => tr.stop());
      this.stream = null;
    }
    this.analyser = null;
    this.onLevels(new Array(this.barCount).fill(0.14));
  }
}

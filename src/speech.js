/**
 * BolBill Speech Input & Spoken Reply Engine
 * Uses Web Speech API (SpeechRecognition) + SpeechSynthesis with:
 *  - 2-second silence auto-parse countdown
 *  - <0.6s short non-speech burst filter (ignores horns / workshop bangs)
 *  - Indian voice selection (en-IN / hi-IN / kn-IN / ta-IN)
 *  - Concise spoken replies (< 10 words)
 */

const SPEECH_LANG_MAP = {
  auto: 'en-IN',
  hinglish: 'en-IN',
  hindi: 'hi-IN',
  kanglish: 'en-IN',
  tanglish: 'en-IN',
  english: 'en-IN'
};

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.speechSynthesis);
}

/**
 * Speak a short, warm reply (<= 10 words) matched to Indian accent
 */
export function speakText(text, langKey = 'hinglish') {
  return new Promise((resolve) => {
    if (!text || !isSpeechSynthesisSupported()) {
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const preferredCode = langKey === 'hindi' ? 'hi-IN' : 'en-IN';
      utter.lang = preferredCode;
      utter.rate = 1.03;
      utter.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const indianVoice =
        voices.find((v) => v.lang.toLowerCase() === preferredCode.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().endsWith('-in')) ||
        voices.find((v) => /india|neerja|heera|ravi|hindi/i.test(v.name));

      if (indianVoice) {
        utter.voice = indianVoice;
      }

      let finished = false;
      const done = () => {
        if (!finished) {
          finished = true;
          resolve(true);
        }
      };

      utter.onend = done;
      utter.onerror = done;
      // Failsafe timeout so TTS never hangs a hands-free workflow
      setTimeout(done, 5500);
      window.speechSynthesis.speak(utter);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Managed voice session with 2-second silence auto-parse & 0.6s noise-burst rejection
 */
export class VoiceSessionController {
  constructor({
    silenceMs = 2000,
    minBurstMs = 600,
    onInterim,
    onSilenceCountdown,
    onFinalTranscript,
    onNoiseBurstIgnored,
    onNoSpeechError,
    onStateChange
  }) {
    this.silenceMs = silenceMs;
    this.minBurstMs = minBurstMs;
    this.onInterim = onInterim || (() => {});
    this.onSilenceCountdown = onSilenceCountdown || (() => {});
    this.onFinalTranscript = onFinalTranscript || (() => {});
    this.onNoiseBurstIgnored = onNoiseBurstIgnored || (() => {});
    this.onNoSpeechError = onNoSpeechError || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.recognition = null;
    this.isListening = false;
    this.holdMode = false;
    this.startTs = 0;
    this.accumulatedFinal = '';
    this.latestInterim = '';
    this.silenceTimer = null;
    this.countdownInterval = null;
    this.silenceDeadline = 0;
    this.manuallyStopped = false;
    this.delivered = false;
  }

  start({ langKey = 'hinglish', holdMode = false } = {}) {
    if (!isSpeechRecognitionSupported()) {
      this.onNoSpeechError('unsupported');
      return false;
    }

    this.abort();

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = SPEECH_LANG_MAP[langKey] || 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    this.recognition = rec;
    this.isListening = true;
    this.holdMode = holdMode;
    this.startTs = performance.now();
    this.accumulatedFinal = '';
    this.latestInterim = '';
    this.manuallyStopped = false;
    this.delivered = false;

    this.onStateChange({ listening: true, holdMode });

    rec.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += `${transcript} `;
        } else {
          interimChunk += transcript;
        }
      }

      if (finalChunk.trim()) {
        this.accumulatedFinal = `${this.accumulatedFinal} ${finalChunk}`.trim();
      }
      this.latestInterim = interimChunk.trim();

      const combined = `${this.accumulatedFinal} ${this.latestInterim}`.trim();
      this.onInterim(combined);

      // In standard tap-to-talk mode, reset 2-second silence timer after every spoken token
      if (!this.holdMode && combined.length > 0) {
        this._resetSilenceTimer();
      }
    };

    rec.onerror = (event) => {
      const code = event?.error || 'unknown';
      this._clearTimers();
      this.isListening = false;
      this.onStateChange({ listening: false, holdMode: this.holdMode });

      if (code === 'aborted') return;
      if (code === 'no-speech' || code === 'audio-capture' || code === 'not-allowed') {
        this.onNoSpeechError(code);
      } else {
        this.onNoSpeechError(code);
      }
    };

    rec.onend = () => {
      this._clearTimers();
      const elapsed = performance.now() - this.startTs;
      const combined = `${this.accumulatedFinal} ${this.latestInterim}`.trim();
      this.isListening = false;
      this.onStateChange({ listening: false, holdMode: this.holdMode });

      if (this.delivered) return;

      // Ignore non-speech bursts shorter than 0.6 seconds
      if (elapsed < this.minBurstMs && combined.split(/\s+/).filter(Boolean).length < 2) {
        if (!this.manuallyStopped || !combined) {
          this.onNoiseBurstIgnored(elapsed);
          return;
        }
      }

      if (combined) {
        this.delivered = true;
        this.onFinalTranscript(combined);
      } else if (!this.manuallyStopped) {
        this.onNoSpeechError('no-speech');
      }
    };

    try {
      rec.start();
      return true;
    } catch {
      this.isListening = false;
      this.onStateChange({ listening: false, holdMode });
      this.onNoSpeechError('start-failed');
      return false;
    }
  }

  _resetSilenceTimer() {
    this._clearTimers();
    this.silenceDeadline = performance.now() + this.silenceMs;

    this.countdownInterval = setInterval(() => {
      const remaining = Math.max(0, this.silenceDeadline - performance.now());
      this.onSilenceCountdown(remaining / this.silenceMs);
    }, 80);

    this.silenceTimer = setTimeout(() => {
      this.stopAndFinalize();
    }, this.silenceMs);
  }

  _clearTimers() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
    this.onSilenceCountdown(0);
  }

  stopAndFinalize() {
    this._clearTimers();
    this.manuallyStopped = true;
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {
        this.isListening = false;
      }
    }
  }

  abort() {
    this._clearTimers();
    this.manuallyStopped = true;
    this.delivered = true;
    if (this.recognition) {
      try {
        this.recognition.onresult = null;
        this.recognition.onerror = null;
        this.recognition.onend = null;
        this.recognition.abort();
      } catch {}
      this.recognition = null;
    }
    this.isListening = false;
    this.onStateChange({ listening: false, holdMode: this.holdMode });
  }
}

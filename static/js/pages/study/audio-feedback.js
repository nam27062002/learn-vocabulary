/* Study audio feedback (correct/incorrect chimes with Web Audio API fallback) */
import { showStudyToast } from './state.js';

export function createAudioFeedback(audioToggle) {
  const state = {
    correctSound: null,
    incorrectSound: null,
    correctSoundBuffer: null,
    incorrectSoundBuffer: null,
    enabled: true,
    audioContext: null,
  };

  function ensureAudioContext() {
    if (!state.audioContext) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        try { state.audioContext = new Ctx(); } catch { /* ignore */ }
      }
    }
    return state.audioContext;
  }

  function createFallbackAudio(type) {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const duration = type === 'correct' ? 0.6 : 0.4;
    const frequencies = type === 'correct' ? [523.25, 659.25, 783.99] : [220.0, 246.94];
    const sampleRate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, duration * sampleRate, sampleRate);
    const data = buffer.getChannelData(0);
    const fadeFrames = sampleRate * 0.01;

    for (let i = 0; i < buffer.length; i++) {
      let sample = 0;
      for (const freq of frequencies) {
        sample += Math.sin((2 * Math.PI * freq * i) / sampleRate);
      }
      data[i] = (sample / frequencies.length) * 0.3;
      if (i < fadeFrames) data[i] *= i / fadeFrames;
      else if (i > buffer.length - fadeFrames) data[i] *= (buffer.length - i) / fadeFrames;
    }

    if (type === 'correct') {
      state.correctSoundBuffer = buffer;
      state.correctSound = null;
    } else {
      state.incorrectSoundBuffer = buffer;
      state.incorrectSound = null;
    }
  }

  function playFallbackAudio(type) {
    const buffer = type === 'correct' ? state.correctSoundBuffer : state.incorrectSoundBuffer;
    const ctx = ensureAudioContext();
    if (!ctx || !buffer) {
      showStudyToast(
        type === 'correct' ? '✅ Correct!' : '❌ Try again!',
        type === 'correct' ? '#10b981' : '#ef4444',
      );
      return;
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      showStudyToast(
        type === 'correct' ? '✅ Correct!' : '❌ Try again!',
        type === 'correct' ? '#10b981' : '#ef4444',
      );
    }
  }

  function init() {
    try {
      state.correctSound = new Audio('/static/audio/correct.wav');
      state.incorrectSound = new Audio('/static/audio/incorrect.wav');
      state.correctSound.volume = 0.6;
      state.incorrectSound.volume = 0.6;

      state.correctSound.addEventListener('error', () => createFallbackAudio('correct'));
      state.incorrectSound.addEventListener('error', () => createFallbackAudio('incorrect'));

      const saved = localStorage.getItem('audioFeedbackEnabled');
      if (saved !== null) state.enabled = saved === 'true';

      if (audioToggle) {
        audioToggle.checked = state.enabled;
        audioToggle.addEventListener('change', (e) => {
          state.enabled = e.target.checked;
          localStorage.setItem('audioFeedbackEnabled', state.enabled.toString());
        });
      }

      const unlock = () => ensureAudioContext();
      document.addEventListener('click', unlock, { once: true });
      document.addEventListener('keydown', unlock, { once: true });
      document.addEventListener('touchstart', unlock, { once: true });
    } catch {
      state.enabled = false;
    }
  }

  function play(type) {
    if (!state.enabled) return;
    const audioEl = type === 'correct' ? state.correctSound : state.incorrectSound;
    const buffer = type === 'correct' ? state.correctSoundBuffer : state.incorrectSoundBuffer;
    try {
      if (audioEl && audioEl.src) {
        audioEl.currentTime = 0;
        const p = audioEl.play();
        if (p !== undefined) {
          p.catch(() => playFallbackAudio(type));
        }
      } else if (buffer) {
        playFallbackAudio(type);
      } else {
        showStudyToast(
          type === 'correct' ? '✅ Correct!' : '❌ Try again!',
          type === 'correct' ? '#10b981' : '#ef4444',
        );
      }
    } catch {
      playFallbackAudio(type);
    }
  }

  init();

  return {
    playCorrect: () => play('correct'),
    playIncorrect: () => play('incorrect'),
  };
}

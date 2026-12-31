/* Study audio feedback (subtle Web Audio / wav chimes, no toast spam) */

export function createAudioFeedback(audioToggle) {
  const state = {
    correctSound: null,
    incorrectSound: null,
    correctBuffer: null,
    incorrectBuffer: null,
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
    const duration = type === 'correct' ? 0.25 : 0.2;
    const freqs = type === 'correct' ? [523.25, 659.25] : [220.0, 196.0];
    const buffer = ctx.createBuffer(1, Math.floor(duration * ctx.sampleRate), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      let s = 0;
      for (const f of freqs) s += Math.sin((2 * Math.PI * f * i) / ctx.sampleRate);
      data[i] = (s / freqs.length) * 0.2 * (1 - i / data.length);
    }
    if (type === 'correct') {
      state.correctBuffer = buffer;
      state.correctSound = null;
    } else {
      state.incorrectBuffer = buffer;
      state.incorrectSound = null;
    }
  }

  function playBuffer(type) {
    const buffer = type === 'correct' ? state.correctBuffer : state.incorrectBuffer;
    const ctx = ensureAudioContext();
    if (!ctx || !buffer) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch { /* ignore */ }
  }

  try {
    state.correctSound = new Audio('/static/audio/correct.wav');
    state.incorrectSound = new Audio('/static/audio/incorrect.wav');
    state.correctSound.volume = 0.5;
    state.incorrectSound.volume = 0.5;
    state.correctSound.addEventListener('error', () => createFallbackAudio('correct'));
    state.incorrectSound.addEventListener('error', () => createFallbackAudio('incorrect'));

    const saved = localStorage.getItem('audioFeedbackEnabled');
    if (saved !== null) state.enabled = saved === 'true';
    if (audioToggle) {
      audioToggle.checked = state.enabled;
      audioToggle.addEventListener('change', (e) => {
        state.enabled = e.target.checked;
        localStorage.setItem('audioFeedbackEnabled', String(state.enabled));
      });
    }
  } catch {
    state.enabled = false;
  }

  function play(type) {
    if (!state.enabled) return;
    const el = type === 'correct' ? state.correctSound : state.incorrectSound;
    try {
      if (el?.src) {
        el.currentTime = 0;
        const p = el.play();
        if (p) p.catch(() => playBuffer(type));
      } else {
        playBuffer(type);
      }
    } catch {
      playBuffer(type);
    }
  }

  return {
    playCorrect: () => play('correct'),
    playIncorrect: () => play('incorrect'),
  };
}

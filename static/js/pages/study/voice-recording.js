/* Study pronunciation voice recording and SpeechRecognition scorer (token-only UI) */
import { iconSvg } from '../../core/icons.js';

function levenshteinDistance(a, b) {
  const m = Array.from({ length: b.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= a.length; j++) m[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      m[i][j] = b[i - 1] === a[j - 1]
        ? m[i - 1][j - 1]
        : Math.min(m[i - 1][j - 1] + 1, m[i][j - 1] + 1, m[i - 1][j] + 1);
    }
  }
  return m[b.length][a.length];
}

function calculateSimilarityScore(expected, spoken, confidence) {
  if (expected === spoken) return Math.min(95 + confidence * 5, 100);
  if (spoken.includes(expected) || expected.includes(spoken)) return Math.min(80 + confidence * 15, 95);
  const dist = levenshteinDistance(expected, spoken);
  const maxLen = Math.max(expected.length, spoken.length, 1);
  return Math.max(0, Math.min(100, ((maxLen - dist) / maxLen) * 70 + confidence * 30));
}

export function createVoiceRecording({ getCurrentQuestion }) {
  let mediaRecorder = null;
  let audioChunks = [];
  let recordedAudioUrl = null;
  let isRecording = false;
  let recordingTimeout = null;
  let recognition = null;
  let recognizedText = null;

  function assessPronunciation(text, confidence) {
    const q = getCurrentQuestion();
    if (!q?.word) return;
    const expected = q.word.toLowerCase().trim();
    const spoken = text.toLowerCase().trim();
    const score = Math.round(calculateSimilarityScore(expected, spoken, confidence));
    if (expected === spoken || score >= 80) {
      window.Notify?.success(`Pronunciation matched "${spoken}" (${score}%).`);
    } else {
      window.Notify?.warning(`Heard "${spoken}" — expected "${expected}" (${score}%).`);
    }
  }

  function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    try {
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.onresult = (event) => {
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
        }
        if (finalText) {
          recognizedText = finalText.toLowerCase().trim();
          const confidence = event.results[event.results.length - 1][0].confidence || 0.5;
          assessPronunciation(recognizedText, confidence);
        }
      };
      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') window.Notify?.warning('Microphone permission required.');
        else if (event.error === 'no-speech') window.Notify?.warning('No speech detected.');
      };
    } catch {
      recognition = null;
    }
  }

  function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    if (recordingTimeout) {
      clearTimeout(recordingTimeout);
      recordingTimeout = null;
    }
    if (mediaRecorder?.state === 'recording') mediaRecorder.stop();
    try { recognition?.stop(); } catch { /* ignore */ }
    const icon = document.getElementById('recordIcon');
    const lbl = document.getElementById('recordLabel');
    if (icon) icon.innerHTML = iconSvg('mic', 16);
    if (lbl) lbl.textContent = 'Practice pronunciation';
  }

  async function startRecording() {
    if (isRecording) return;
    try {
      document.getElementById('cardMoreMenu')?.classList.add('hidden');
      recognizedText = null;
      audioChunks = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunks, { type: 'audio/wav' });
        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        recordedAudioUrl = URL.createObjectURL(blob);
        document.getElementById('playRecordingButton')?.classList.remove('hidden');
        stream.getTracks().forEach((t) => t.stop());
      };
      isRecording = true;
      mediaRecorder.start();
      try { recognition?.start(); } catch { /* ignore */ }
      recordingTimeout = setTimeout(() => { if (isRecording) stopRecording(); }, 4000);

      const icon = document.getElementById('recordIcon');
      const lbl = document.getElementById('recordLabel');
      if (icon) icon.innerHTML = iconSvg('stop', 16);
      if (lbl) lbl.textContent = 'Stop recording';
      window.Notify?.info('Listening...');
    } catch {
      window.Notify?.error('Microphone access denied.');
      isRecording = false;
    }
  }

  function clearRecording() {
    document.getElementById('playRecordingButton')?.classList.add('hidden');
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      recordedAudioUrl = null;
    }
    audioChunks = [];
    recognizedText = null;
  }

  if (navigator.mediaDevices && typeof window.MediaRecorder !== 'undefined') {
    initSpeechRecognition();
    document.getElementById('recordButton')?.addEventListener('click', () => {
      if (isRecording) stopRecording();
      else startRecording();
    });
    document.getElementById('playRecordingButton')?.addEventListener('click', () => {
      if (recordedAudioUrl) new Audio(recordedAudioUrl).play().catch(() => {});
    });
  }

  return { isRecording: () => isRecording, stopRecording, clearRecording };
}

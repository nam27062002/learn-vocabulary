/* Study pronunciation voice recording and SpeechRecognition scorer */

function levenshteinDistance(str1, str2) {
  const matrix = [];
  for (let i = 0; i <= str2.length; i++) matrix[i] = [i];
  for (let j = 0; j <= str1.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      matrix[i][j] =
        str2.charAt(i - 1) === str1.charAt(j - 1)
          ? matrix[i - 1][j - 1]
          : Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1);
    }
  }
  return matrix[str2.length][str1.length];
}

function calculateSimilarityScore(expected, spoken, confidence) {
  if (expected === spoken) return Math.min(95 + confidence * 5, 100);
  if (spoken.includes(expected) || expected.includes(spoken)) return Math.min(80 + confidence * 15, 95);
  const distance = levenshteinDistance(expected, spoken);
  const maxLength = Math.max(expected.length, spoken.length);
  const similarity = (maxLength - distance) / maxLength;
  return Math.max(0, Math.min(100, similarity * 70 + confidence * 30));
}

export function createVoiceRecording({ getCurrentQuestion, labels }) {
  let mediaRecorder = null;
  let audioChunks = [];
  let recordedAudioUrl = null;
  let isRecording = false;
  let recordingTimeout = null;
  let recognition = null;
  let recognizedText = null;

  function insertBanner(el) {
    const metadataStrip = document.getElementById('cardMetadataStrip');
    if (metadataStrip?.parentNode) {
      metadataStrip.parentNode.insertBefore(el, metadataStrip.nextSibling);
    }
  }

  function clearPronunciationFeedback() {
    document.querySelector('.pronunciation-feedback')?.remove();
  }

  function renderFeedbackBanner({ className, background, message, scoreText = '', fadeMs = 4000 }) {
    clearPronunciationFeedback();
    const feedbackEl = document.createElement('div');
    feedbackEl.className = `pronunciation-feedback ${className}`;
    insertBanner(feedbackEl);
    feedbackEl.innerHTML = `
      <div class="feedback-content">
        <div class="feedback-text">
          <div class="feedback-message">${message}</div>
          ${scoreText ? `<div class="feedback-score">${scoreText}</div>` : ''}
        </div>
      </div>
    `;
    feedbackEl.style.cssText = `
      background: ${background}; color: white; margin-top: 12px;
      padding: 12px 16px; border-radius: 12px; animation: slideIn 0.3s ease;
    `;
    setTimeout(() => { feedbackEl.style.opacity = '0.7'; }, fadeMs);
  }

  function showNoSpeechFeedback() {
    renderFeedbackBanner({
      className: 'feedback-warning',
      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
      message: '🤐 No speech detected',
      scoreText: 'Try speaking louder or closer to microphone',
    });
  }

  function showErrorFeedback(message) {
    renderFeedbackBanner({
      className: 'feedback-error',
      background: 'linear-gradient(135deg, #ef4444, #dc2626)',
      message: `❌ ${message}`,
      fadeMs: 5000,
    });
  }

  function showLiveTranscription(transcript) {
    const q = getCurrentQuestion();
    if (!transcript || !q?.word) return;
    const expected = q.word.toLowerCase().trim();
    const spoken = transcript.toLowerCase().trim();
    const isCorrect = expected === spoken || spoken.includes(expected);

    let el = document.querySelector('.live-transcription');
    if (!el) {
      el = document.createElement('div');
      el.className = 'live-transcription';
      insertBanner(el);
    }
    el.innerHTML = `
      <div class="transcription-content">
        <span class="transcription-icon">${isCorrect ? '✅' : '❌'}</span>
        <span class="transcription-text">"${spoken}"</span>
      </div>
    `;
    el.style.cssText = `
      background: ${isCorrect ? '#10b981' : '#ef4444'}; color: white;
      padding: 8px 12px; border-radius: 8px; margin-top: 8px;
      font-size: 0.9rem; font-weight: 500; animation: fadeIn 0.2s ease; display: block;
    `;
  }

  function assessPronunciation(text, confidence) {
    const q = getCurrentQuestion();
    if (!q?.word) return;
    const expected = q.word.toLowerCase().trim();
    const spoken = text.toLowerCase().trim();
    const score = calculateSimilarityScore(expected, spoken, confidence);
    const isCorrect = expected === spoken || score >= 80;

    renderFeedbackBanner({
      className: isCorrect ? 'feedback-correct' : 'feedback-incorrect',
      background: isCorrect
        ? 'linear-gradient(135deg, #10b981, #059669)'
        : 'linear-gradient(135deg, #ef4444, #dc2626)',
      message: isCorrect ? `✅ Correct: "${spoken}"` : `❌ You said: "${spoken}" (Expected: "${expected}")`,
      scoreText: `Score: ${Math.round(score)}%`,
    });
  }

  function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    try {
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        let interim = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += t;
          else interim += t;
        }
        const current = (finalTranscript || interim).toLowerCase().trim();
        showLiveTranscription(current);
        if (finalTranscript) {
          const cleaned = finalTranscript.toLowerCase().trim();
          const confidence = event.results[event.results.length - 1][0].confidence || 0.5;
          recognizedText = cleaned;
          assessPronunciation(cleaned, confidence);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech') showNoSpeechFeedback();
        else if (event.error === 'not-allowed') {
          window.Notify?.warning('Microphone permission is required for pronunciation checking');
        } else if (event.error === 'network') {
          showErrorFeedback('Network error - please check your internet connection');
        } else {
          showErrorFeedback(`Speech recognition error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        if (!recognizedText && isRecording) {
          setTimeout(() => { if (!recognizedText) showNoSpeechFeedback(); }, 500);
        }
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
    if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
    if (recognition) {
      try { recognition.stop(); } catch { /* ignore */ }
    }
    const recordBtn = document.getElementById('recordButton');
    const recordIcon = document.getElementById('recordIcon');
    if (recordBtn && recordIcon) {
      recordBtn.classList.remove('recording');
      recordIcon.className = 'fas fa-microphone';
      recordBtn.title = labels.record_pronunciation || 'Record pronunciation';
    }
    setTimeout(() => { if (!recognizedText) showNoSpeechFeedback(); }, 1000);
  }

  async function startRecording() {
    if (isRecording) return;
    try {
      clearPronunciationFeedback();
      document.querySelector('.live-transcription')?.remove();
      recognizedText = null;
      audioChunks = [];

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunks.push(event.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunks, { type: 'audio/wav' });
        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        recordedAudioUrl = URL.createObjectURL(blob);
        const playBtn = document.getElementById('playRecordingButton');
        if (playBtn) playBtn.style.display = 'block';
        stream.getTracks().forEach((track) => track.stop());
      };

      isRecording = true;
      mediaRecorder.start();
      if (recognition) recognition.start();

      recordingTimeout = setTimeout(() => { if (isRecording) stopRecording(); }, 4000);

      const recordBtn = document.getElementById('recordButton');
      const recordIcon = document.getElementById('recordIcon');
      if (recordBtn && recordIcon) {
        recordBtn.classList.add('recording');
        recordIcon.className = 'fas fa-stop';
        recordBtn.title = labels.stop_recording || 'Stop recording';
      }
    } catch {
      window.Notify?.error(labels.microphone_error || 'Microphone access denied');
      isRecording = false;
    }
  }

  function playRecording() {
    if (!recordedAudioUrl) return;
    new Audio(recordedAudioUrl).play().catch(() => {});
  }

  function clearRecording() {
    const playBtn = document.getElementById('playRecordingButton');
    if (playBtn) playBtn.style.display = 'none';
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      recordedAudioUrl = null;
    }
    audioChunks = [];
    clearPronunciationFeedback();
    document.querySelector('.live-transcription')?.remove();
    recognizedText = null;
  }

  if (navigator.mediaDevices && typeof window.MediaRecorder !== 'undefined') {
    initSpeechRecognition();
    document.getElementById('recordButton')?.addEventListener('click', () => {
      if (isRecording) stopRecording();
      else startRecording();
    });
    document.getElementById('playRecordingButton')?.addEventListener('click', playRecording);
  }

  return {
    isRecording: () => isRecording,
    stopRecording,
    clearRecording,
  };
}

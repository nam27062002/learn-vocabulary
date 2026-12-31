/* Study session timer with automatic visibility & focus pause/resume */

export function createStudyTimer() {
  const timerDisplay = document.getElementById('timerDisplay');
  const timerText = document.getElementById('timerText');

  let studyStartTime = null;
  let timerInterval = null;
  let timerPaused = false;
  let pausedTime = 0;
  let pauseStartTime = null;

  if (timerDisplay) timerDisplay.style.display = 'none';
  if (timerText) timerText.textContent = '00:00';

  function updateDisplay() {
    if (!studyStartTime || !timerText) return;
    const rawElapsed = timerPaused && pauseStartTime
      ? (pauseStartTime - studyStartTime) - pausedTime
      : (Date.now() - studyStartTime) - pausedTime;
    const totalSeconds = Math.floor(Math.max(0, rawElapsed) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    let timeString = hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    if (timerPaused) {
      timeString += ' (Paused)';
      timerText.style.color = '#f59e0b';
      timerText.style.opacity = '0.8';
    } else {
      timerText.style.color = '';
      timerText.style.opacity = '';
    }
    timerText.textContent = timeString;
  }

  function start() {
    if (timerInterval) clearInterval(timerInterval);
    studyStartTime = Date.now();
    timerPaused = false;
    pausedTime = 0;
    pauseStartTime = null;
    updateDisplay();
    timerInterval = setInterval(updateDisplay, 1000);
    if (timerDisplay) timerDisplay.style.display = 'flex';
  }

  function stop() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (timerDisplay) timerDisplay.style.display = 'none';
  }

  function reset() {
    stop();
    studyStartTime = null;
    timerPaused = false;
    pausedTime = 0;
    pauseStartTime = null;
    timerDisplay?.classList.remove('paused');
    if (timerText) {
      timerText.textContent = '00:00';
      timerText.style.color = '';
      timerText.style.opacity = '';
    }
  }

  function pause() {
    if (!timerInterval || timerPaused) return;
    timerPaused = true;
    pauseStartTime = Date.now();
    clearInterval(timerInterval);
    timerInterval = null;
    timerDisplay?.classList.add('paused');
    updateDisplay();
  }

  function resume() {
    if (!studyStartTime || !timerPaused) return;
    if (pauseStartTime) {
      pausedTime += Date.now() - pauseStartTime;
      pauseStartTime = null;
    }
    timerPaused = false;
    timerDisplay?.classList.remove('paused');
    timerInterval = setInterval(updateDisplay, 1000);
    updateDisplay();
  }

  document.addEventListener('visibilitychange', () => {
    if (!studyStartTime) return;
    if (document.hidden) pause();
    else resume();
  });
  window.addEventListener('blur', () => { if (studyStartTime) pause(); });
  window.addEventListener('focus', () => { if (studyStartTime) resume(); });

  return { start, stop, reset, pause, resume };
}

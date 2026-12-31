/* Dictation video list page: YouTube URL processing */
import { apiFetch } from '../core/api.js';

document.addEventListener('DOMContentLoaded', () => {
  const processBtn = document.getElementById('processBtn');
  const processBtnText = document.getElementById('processBtnText');
  const processBtnIcon = document.getElementById('processBtnIcon');
  const processStatus = document.getElementById('processStatus');
  const urlInput = document.getElementById('videoUrlInput');
  if (!processBtn || !urlInput) return;

  function showStatus(msg, type = 'info') {
    const colors = {
      info: 'text-blue-600 dark:text-blue-400',
      success: 'text-green-600 dark:text-green-400',
      error: 'text-red-600 dark:text-red-400',
      warning: 'text-yellow-600 dark:text-yellow-400',
    };
    processStatus.className = `mt-3 text-sm ${colors[type]}`;
    processStatus.textContent = msg;
    processStatus.classList.remove('hidden');
  }

  async function processVideo(url, confirmLong = false) {
    processBtn.disabled = true;
    processBtnText.textContent = 'Processing…';
    processBtnIcon.textContent = '⏳';

    try {
      const data = await apiFetch('/api/dictation/process-video/', {
        method: 'POST',
        body: { url, confirm_long: confirmLong },
      });

      if (data.warning) {
        if (window.confirm(`${data.warning}\n\nProceed?`)) {
          return processVideo(url, true);
        }
        showStatus('Cancelled.', 'warning');
        return;
      }

      if (data.already_exists) {
        showStatus(`Video already exists: "${data.title}" (${data.segment_count} segments). Redirecting…`, 'success');
      } else {
        showStatus(`Processed "${data.title}" — ${data.segment_count} segments created. Redirecting…`, 'success');
      }

      setTimeout(() => {
        window.location.href = `/dictation/${data.video_id}/`;
      }, 1200);
    } catch (err) {
      showStatus(`Error: ${err.message || 'Unknown error'}`, 'error');
    } finally {
      processBtn.disabled = false;
      processBtnText.textContent = 'Process';
      processBtnIcon.textContent = '🔍';
    }
  }

  processBtn.addEventListener('click', () => {
    const url = urlInput.value.trim();
    if (!url) {
      showStatus('Please enter a YouTube URL.', 'error');
      return;
    }
    showStatus('Fetching subtitles from YouTube…', 'info');
    processVideo(url);
  });

  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') processBtn.click();
  });
});

/* Dictation video list page: YouTube URL processing (zero emojis / Tailwind classes) */
import { apiFetch } from '../core/api.js';

document.addEventListener('DOMContentLoaded', () => {
  const processBtn = document.getElementById('processBtn');
  const processBtnText = document.getElementById('processBtnText');
  const processStatus = document.getElementById('processStatus');
  const urlInput = document.getElementById('videoUrlInput');
  if (!processBtn || !urlInput) return;

  function showStatus(msg, type = 'info') {
    const cls = {
      info: 'alert alert--info',
      success: 'alert alert--success',
      error: 'alert alert--danger',
      warning: 'alert alert--warning',
    }[type] || 'alert';
    processStatus.className = cls;
    processStatus.textContent = msg;
    processStatus.classList.remove('hidden');
  }

  async function processVideo(url, confirmLong = false) {
    processBtn.disabled = true;
    processBtnText.textContent = 'Processing...';
    try {
      const data = await apiFetch('/api/dictation/process-video/', {
        method: 'POST',
        body: { url, confirm_long: confirmLong },
      });

      if (data.warning) {
        const proceed = await window.Notify?.confirm({
          title: 'Long video',
          message: `${data.warning} Continue?`,
          confirmText: 'Continue',
        });
        if (proceed) return processVideo(url, true);
        showStatus('Cancelled.', 'warning');
        return;
      }

      const msg = data.already_exists
        ? `Video already exists: "${data.title}" (${data.segment_count} segments). Opening...`
        : `Processed "${data.title}" (${data.segment_count} segments). Opening...`;
      showStatus(msg, 'success');
      setTimeout(() => { window.location.href = `/dictation/${data.video_id}/`; }, 900);
    } catch (err) {
      showStatus(`Error: ${err.message || 'Unknown error'}`, 'error');
    } finally {
      processBtn.disabled = false;
      processBtnText.textContent = 'Process';
    }
  }

  processBtn.addEventListener('click', () => {
    const url = urlInput.value.trim();
    if (!url) {
      showStatus('Enter a YouTube URL.', 'error');
      return;
    }
    showStatus('Fetching subtitles from YouTube...', 'info');
    processVideo(url);
  });

  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') processBtn.click();
  });
});

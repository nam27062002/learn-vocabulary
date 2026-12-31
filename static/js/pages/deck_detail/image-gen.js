/* Deck detail bulk AI image generation */
import { getCSRFToken } from '../../core/api.js';

export function updateImageStats() {
  const allCards = document.querySelectorAll('[data-card-id][data-has-image]');
  let withImage = 0;
  let withoutImage = 0;
  allCards.forEach((el) => {
    if (el.dataset.hasImage === 'true') withImage++;
    else withoutImage++;
  });
  const withEl = document.getElementById('cards-with-image-count');
  const withoutEl = document.getElementById('cards-without-image-count');
  if (withEl) withEl.textContent = withImage;
  if (withoutEl) withoutEl.textContent = withoutImage;
}

export function initializeImageFetching() {
  const fetchBtn = document.getElementById('fetch-missing-images-btn');
  if (!fetchBtn) return;

  fetchBtn.addEventListener('click', async () => {
    const cardIds = [...document.querySelectorAll("[data-card-id][data-has-image='false']")].map(
      (el) => el.dataset.cardId,
    );
    if (cardIds.length === 0) {
      window.Notify?.info('No cards need images');
      return;
    }

    fetchBtn.disabled = true;
    const originalText = fetchBtn.innerHTML;
    fetchBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating images...';

    const progressDiv = document.createElement('div');
    progressDiv.className = 'audio-fetch-progress';
    progressDiv.innerHTML = `
      <button type="button" class="close-btn"><i class="fas fa-times"></i></button>
      <div class="progress-header">
        <i class="fas fa-image"></i>
        <span>Generating images... 0/${cardIds.length}</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style="width: 0%"></div></div>
      <div class="progress-text"><span class="current-word">Starting...</span></div>
    `;
    progressDiv.querySelector('.close-btn')?.addEventListener('click', () => progressDiv.remove());
    document.body.appendChild(progressDiv);

    const header = progressDiv.querySelector('.progress-header span');
    const progressFill = progressDiv.querySelector('.progress-fill');
    const currentWordEl = progressDiv.querySelector('.current-word');
    const csrfToken = getCSRFToken();

    let generated = 0;
    let failed = 0;
    let completed = 0;
    const enginesUsed = new Set();

    const getEngineLabel = (data) =>
      data?.engine_label || data?.model_label || data?.model || 'unknown model';

    const buildStatusLabel = (data, word) => {
      const engineLabel = getEngineLabel(data);
      const wordLabel = word || 'image';
      return data?.source === 'cache'
        ? `${wordLabel} (${engineLabel}, cache)`
        : `${wordLabel} (${engineLabel})`;
    };

    const updateProgress = (statusText) => {
      progressFill.style.width = `${(completed / cardIds.length) * 100}%`;
      header.textContent = `Generating images... ${completed}/${cardIds.length}`;
      if (statusText) currentWordEl.textContent = statusText;
    };

    try {
      for (let i = 0; i < cardIds.length; i++) {
        const cardId = cardIds[i];
        currentWordEl.textContent = `Generating ${i + 1}/${cardIds.length}...`;

        let statusText = '✗ error';
        try {
          const res = await fetch('/api/ai/save-generated-image/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRFToken': csrfToken,
            },
            body: JSON.stringify({ flashcard_id: cardId }),
          });
          if (!res.ok) {
            failed++;
            statusText = `✗ failed (${res.status})`;
          } else {
            const data = await res.json();
            if (data.success) {
              generated++;
              enginesUsed.add(getEngineLabel(data));
              statusText = `✓ ${buildStatusLabel(data, data.word)}`;
            } else {
              failed++;
              statusText = `✗ ${buildStatusLabel(data, data.word || 'failed')}`;
            }
          }
        } catch (err) {
          console.error(`Image generation request failed for card ${cardId}:`, err);
          failed++;
        }

        completed++;
        updateProgress(statusText);
      }

      header.textContent = 'Image generation complete';
      currentWordEl.textContent = `Generated: ${generated} / Failed: ${failed}`;
      progressFill.style.width = '100%';

      if (generated > 0) {
        const engineSummary = Array.from(enginesUsed).join(', ');
        window.Notify?.success(
          engineSummary
            ? `${generated} images generated using ${engineSummary}!`
            : `${generated} images generated!`,
        );
        setTimeout(() => window.location.reload(), 2000);
      } else {
        window.Notify?.info('No images could be generated');
        setTimeout(() => progressDiv.remove(), 3000);
      }
    } finally {
      fetchBtn.disabled = false;
      fetchBtn.innerHTML = originalText;
    }
  });
}

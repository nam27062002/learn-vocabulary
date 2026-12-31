/* Favorites page interactions (unfavorite + pronunciation playback) */
import { apiFetch } from '../core/api.js';

document.addEventListener('DOMContentLoaded', () => {
  const page = document.querySelector('.favorites-page');
  const labelRemoving = page?.dataset.labelRemoving || 'Removing...';
  const labelRemove = page?.dataset.labelRemove || 'Remove';
  const labelError = page?.dataset.labelError || 'Error removing favorite';

  document.querySelectorAll('.unfavorite-btn').forEach((button) => {
    button.addEventListener('click', async () => {
      const cardId = button.dataset.cardId;
      const card = button.closest('.favorite-card');

      button.disabled = true;
      button.textContent = `⏳ ${labelRemoving}`;

      try {
        const data = await apiFetch('/api/favorites/toggle/', {
          method: 'POST',
          body: { card_id: cardId },
        });

        if (data.success) {
          card.style.transition = 'all 0.3s ease';
          card.style.opacity = '0';
          card.style.transform = 'scale(0.8)';
          setTimeout(() => {
            card.remove();
            if (document.querySelectorAll('.favorite-card').length === 0) {
              location.reload();
            }
          }, 300);
        } else {
          window.Notify?.error(`${labelError}: ${data.error}`);
          button.disabled = false;
          button.textContent = `💔 ${labelRemove}`;
        }
      } catch (err) {
        window.Notify?.error(labelError);
        button.disabled = false;
        button.textContent = `💔 ${labelRemove}`;
      }
    });
  });

  document.querySelectorAll('.audio-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const audioUrl = button.dataset.audioUrl;
      if (!audioUrl) return;
      const src = window.resolveAudioUrl ? window.resolveAudioUrl(audioUrl) : audioUrl;
      new Audio(src).play().catch(() => {});
    });
  });
});

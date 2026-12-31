/* Favorites page interactions (unfavorite + pronunciation playback, zero emojis) */
import { apiFetch } from '../core/api.js';

document.addEventListener('DOMContentLoaded', () => {
  const page = document.querySelector('.favorites-page');
  const labelRemoving = page?.dataset.labelRemoving || 'Removing...';
  const labelRemove = page?.dataset.labelRemove || 'Remove';
  const labelError = page?.dataset.labelError || 'Could not remove favorite.';

  document.querySelectorAll('.unfavorite-btn').forEach((button) => {
    button.addEventListener('click', async () => {
      const cardId = button.dataset.cardId;
      const card = button.closest('.favorite-card');
      button.disabled = true;
      button.textContent = labelRemoving;

      try {
        const data = await apiFetch('/api/favorites/toggle/', {
          method: 'POST',
          body: { card_id: cardId },
        });
        if (data.success) {
          card?.remove();
          window.updateFavoritesCount?.();
          window.Notify?.success('Removed from favorites.');
          if (document.querySelectorAll('.favorite-card').length === 0) {
            window.location.reload();
          }
        } else {
          window.Notify?.error(data.error || labelError);
          button.disabled = false;
          button.textContent = labelRemove;
        }
      } catch {
        window.Notify?.error(labelError);
        button.disabled = false;
        button.textContent = labelRemove;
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

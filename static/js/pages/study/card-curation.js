/* Study card favorite & blacklist menu actions (inline SVG icons, Notify toasts) */
import { iconSvg } from '../../core/icons.js';

export function createCardCuration({ state, config, onFavoritesChanged }) {
  function updateFavoriteButton(button, isFavorited) {
    const icon = button.querySelector('.favorite-icon');
    const label = button.querySelector('.favorite-label');
    if (icon) icon.innerHTML = iconSvg(isFavorited ? 'heart-filled' : 'heart', 16);
    if (label) label.textContent = isFavorited ? 'Remove favorite' : 'Add to favorites';
    button.classList.toggle('favorited', isFavorited);
  }

  function updateBlacklistButton(button, isBlacklisted) {
    const icon = button.querySelector('.blacklist-icon');
    const label = button.querySelector('.blacklist-label');
    if (icon) icon.innerHTML = iconSvg('ban', 16);
    if (label) label.textContent = isBlacklisted ? 'Remove from blacklist' : 'Blacklist word';
    button.classList.toggle('blacklisted', isBlacklisted);
  }

  function handleFavoriteToggle(event) {
    event.preventDefault();
    const button = event.currentTarget;
    const cardId = button.getAttribute('data-card-id');
    if (!cardId) return;

    button.disabled = true;
    fetch('/api/favorites/toggle/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify({ card_id: cardId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          updateFavoriteButton(button, data.is_favorited);
          window.Notify?.success(data.is_favorited ? 'Added to favorites.' : 'Removed from favorites.');
          window.updateFavoritesCount?.();
          if (state.currentStudyMode === 'favorites') onFavoritesChanged?.();
        }
      })
      .finally(() => { button.disabled = false; });
  }

  function handleBlacklistToggle(event) {
    event.preventDefault();
    const button = event.currentTarget;
    const cardId = button.getAttribute('data-card-id');
    if (!cardId) return;

    button.disabled = true;
    fetch('/api/blacklist/toggle/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify({ card_id: cardId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          updateBlacklistButton(button, data.is_blacklisted);
          window.Notify?.success(data.is_blacklisted ? 'Added to blacklist.' : 'Removed from blacklist.');
        } else {
          window.Notify?.error(data.error || 'Could not update blacklist.');
        }
      })
      .catch(() => window.Notify?.error('Could not update blacklist.'))
      .finally(() => { button.disabled = false; });
  }

  function resetButtons() {
    document.getElementById('cardMoreToggle')?.classList.add('hidden');
    document.getElementById('cardMoreMenu')?.classList.add('hidden');
    const favBtn = document.getElementById('favoriteButton');
    if (favBtn) {
      updateFavoriteButton(favBtn, false);
      favBtn.removeAttribute('data-card-id');
    }
    const blBtn = document.getElementById('blacklistButton');
    if (blBtn) {
      updateBlacklistButton(blBtn, false);
      blBtn.removeAttribute('data-card-id');
    }
  }

  function revealForCard(cardId) {
    if (!cardId) return;
    document.getElementById('cardMoreToggle')?.classList.remove('hidden');

    const favBtn = document.getElementById('favoriteButton');
    if (favBtn) {
      favBtn.setAttribute('data-card-id', cardId);
      const clone = favBtn.cloneNode(true);
      favBtn.parentNode?.replaceChild(clone, favBtn);
      clone.addEventListener('click', handleFavoriteToggle);
      updateFavoriteButton(clone, false);

      fetch(`/api/favorites/check/?card_ids[]=${cardId}`, {
        headers: { 'X-CSRFToken': config.csrfToken },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.favorites?.[cardId] !== undefined) {
            const btn = document.getElementById('favoriteButton');
            if (btn) updateFavoriteButton(btn, data.favorites[cardId]);
          }
        })
        .catch(() => {});
    }

    const blBtn = document.getElementById('blacklistButton');
    if (blBtn) {
      blBtn.setAttribute('data-card-id', cardId);
      const clone = blBtn.cloneNode(true);
      blBtn.parentNode?.replaceChild(clone, blBtn);
      clone.addEventListener('click', handleBlacklistToggle);
      updateBlacklistButton(clone, false);

      fetch(`/api/blacklist/check/?card_ids[]=${cardId}`, {
        headers: { 'X-CSRFToken': config.csrfToken },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.blacklists) {
            const btn = document.getElementById('blacklistButton');
            if (btn) updateBlacklistButton(btn, Boolean(data.blacklists[cardId]));
          }
        })
        .catch(() => {});
    }
  }

  return { resetButtons, revealForCard };
}

/* Study card favorite & blacklist button controls */
import { showStudyToast } from './state.js';

export function createCardCuration({ state, config, onFavoritesChanged }) {
  function updateFavoriteButton(button, isFavorited) {
    const icon = button.querySelector('.favorite-icon');
    if (icon) icon.textContent = isFavorited ? '❤️' : '🤍';
    button.classList.toggle('favorited', isFavorited);
    button.title = isFavorited ? 'Remove from favorites' : 'Add to favorites';
  }

  function updateBlacklistButton(button, isBlacklisted) {
    const icon = button.querySelector('.blacklist-icon');
    if (icon) icon.textContent = isBlacklisted ? '🚫' : '🔘';
    button.classList.toggle('blacklisted', isBlacklisted);
    button.title = isBlacklisted ? 'Remove from blacklist' : 'Add to blacklist';
  }

  function handleFavoriteToggle(event) {
    event.preventDefault();
    event.stopPropagation();
    const button = event.currentTarget;
    const cardId = button.getAttribute('data-card-id');
    if (!cardId) return;

    const icon = button.querySelector('.favorite-icon');
    const original = icon.textContent;
    icon.textContent = '⏳';
    button.disabled = true;

    fetch('/api/favorites/toggle/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': config.csrfToken,
      },
      body: JSON.stringify({ card_id: cardId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          updateFavoriteButton(button, data.is_favorited);
          showStudyToast(
            data.is_favorited ? '❤️ Added to favorites!' : '💔 Removed from favorites',
            data.is_favorited ? '#10b981' : '#ef4444',
          );
          if (state.currentStudyMode === 'favorites') onFavoritesChanged?.();
        } else {
          icon.textContent = original;
        }
      })
      .catch(() => { icon.textContent = original; })
      .finally(() => { button.disabled = false; });
  }

  function handleBlacklistToggle(event) {
    event.preventDefault();
    event.stopPropagation();
    const button = event.currentTarget;
    const cardId = button.getAttribute('data-card-id');
    if (!cardId) return;

    const icon = button.querySelector('.blacklist-icon');
    const original = icon.textContent;
    icon.textContent = '⏳';
    button.disabled = true;

    fetch('/api/blacklist/toggle/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': config.csrfToken,
      },
      body: JSON.stringify({ card_id: cardId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          updateBlacklistButton(button, data.is_blacklisted);
          showStudyToast(
            data.is_blacklisted ? '⛔ Added to blacklist!' : '✅ Removed from blacklist',
            data.is_blacklisted ? '#ef4444' : '#10b981',
          );
        } else {
          icon.textContent = original;
          window.Notify?.error(`Error toggling blacklist: ${data.error}`);
        }
      })
      .catch(() => {
        icon.textContent = original;
        window.Notify?.error('Error toggling blacklist');
      })
      .finally(() => { button.disabled = false; });
  }

  function resetButtons() {
    const favBtn = document.getElementById('favoriteButton');
    if (favBtn) {
      favBtn.style.display = 'none';
      const icon = favBtn.querySelector('.favorite-icon');
      if (icon) icon.textContent = '🤍';
      favBtn.classList.remove('favorited');
      favBtn.title = 'Add to favorites';
      favBtn.removeAttribute('data-card-id');
    }

    const blBtn = document.getElementById('blacklistButton');
    if (blBtn) {
      blBtn.style.display = 'none';
      const icon = blBtn.querySelector('.blacklist-icon');
      if (icon) icon.textContent = '🔘';
      blBtn.classList.remove('blacklisted');
      blBtn.title = 'Add to blacklist';
      blBtn.removeAttribute('data-card-id');
    }
  }

  function revealForCard(cardId) {
    if (!cardId) return;

    const favBtn = document.getElementById('favoriteButton');
    if (favBtn) {
      favBtn.style.display = 'flex';
      favBtn.setAttribute('data-card-id', cardId);
      let cleanFav = favBtn;
      if (favBtn.parentNode) {
        cleanFav = favBtn.cloneNode(true);
        favBtn.parentNode.replaceChild(cleanFav, favBtn);
      }
      cleanFav.addEventListener('click', handleFavoriteToggle);

      fetch(`/api/favorites/check/?card_ids[]=${cardId}`, {
        headers: { 'X-CSRFToken': config.csrfToken },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.favorites[cardId] !== undefined) {
            const btn = document.getElementById('favoriteButton');
            if (btn) updateFavoriteButton(btn, data.favorites[cardId]);
          }
        })
        .catch(() => {});
    }

    const blBtn = document.getElementById('blacklistButton');
    if (blBtn) {
      blBtn.style.display = 'flex';
      blBtn.setAttribute('data-card-id', cardId);
      let cleanBl = blBtn;
      if (blBtn.parentNode) {
        cleanBl = blBtn.cloneNode(true);
        blBtn.parentNode.replaceChild(cleanBl, blBtn);
      }
      cleanBl.addEventListener('click', handleBlacklistToggle);

      fetch(`/api/blacklist/check/?card_ids[]=${cardId}`, {
        headers: { 'X-CSRFToken': config.csrfToken },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.blacklists) {
            const btn = document.getElementById('blacklistButton');
            if (btn) updateBlacklistButton(btn, data.blacklists[cardId]);
          }
        })
        .catch(() => {});
    }
  }

  return { resetButtons, revealForCard };
}

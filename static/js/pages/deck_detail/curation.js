/* Deck detail favorites, blacklist, delete card modal, and dictionary links */
import { getCSRFToken } from '../../core/api.js';

function showToast(message, isSuccess = true) {
  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = `
    position: fixed; top: 20px; right: 20px;
    background: ${isSuccess ? '#10b981' : '#ef4444'};
    color: white; padding: 12px 20px; border-radius: 8px;
    font-weight: 600; z-index: 10001; animation: slideIn 0.3s ease;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  `;
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => el.remove(), 300);
  }, 3000);
}

export function initializeDictionaryLinks() {
  if (typeof window.DictionaryUtils === 'undefined') return;
  document.querySelectorAll('.dictionary-word-link').forEach((link) => {
    const word = link.getAttribute('data-word') || link.textContent.trim();
    if (word) window.DictionaryUtils.enhanceExistingLink(link, word);
  });
}

function updateFavoriteButton(button, isFavorited) {
  const icon = button.querySelector('.favorite-icon');
  if (icon) icon.textContent = isFavorited ? '❤️' : '🤍';
  button.classList.toggle('favorited', isFavorited);
  button.title = isFavorited ? 'Remove from favorites' : 'Add to favorites';
}

export function initializeFavorites() {
  const buttons = document.querySelectorAll('.favorite-btn');
  const cardIds = Array.from(buttons).map((btn) => btn.getAttribute('data-card-id')).filter(Boolean);

  if (cardIds.length > 0) {
    const params = new URLSearchParams();
    cardIds.forEach((id) => params.append('card_ids[]', id));
    fetch(`/api/favorites/check/?${params.toString()}`, {
      method: 'GET',
      headers: { 'X-CSRFToken': getCSRFToken() },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) return;
        Object.entries(data.favorites).forEach(([cardId, isFavorited]) => {
          const btn = document.querySelector(`.favorite-btn[data-card-id="${cardId}"]`);
          if (btn) updateFavoriteButton(btn, isFavorited);
        });
      })
      .catch((error) => console.error('Error loading favorite status:', error));
  }

  buttons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const cardId = button.getAttribute('data-card-id');
      if (!cardId) return;

      const icon = button.querySelector('.favorite-icon');
      const originalIcon = icon.textContent;
      icon.textContent = '⏳';
      button.disabled = true;

      fetch('/api/favorites/toggle/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCSRFToken(),
        },
        body: JSON.stringify({ card_id: cardId }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            updateFavoriteButton(button, data.is_favorited);
            showToast(data.is_favorited ? '❤️ Added to favorites!' : '💔 Removed from favorites', data.is_favorited);
          } else {
            icon.textContent = originalIcon;
            window.Notify?.error(`Error toggling favorite: ${data.error}`);
          }
        })
        .catch(() => {
          icon.textContent = originalIcon;
          window.Notify?.error('Error toggling favorite');
        })
        .finally(() => { button.disabled = false; });
    });
  });
}

function updateBlacklistButton(button, isBlacklisted) {
  const icon = button.querySelector('.blacklist-icon');
  if (icon) icon.textContent = isBlacklisted ? '🚫' : '🔘';
  button.classList.toggle('blacklisted', isBlacklisted);
  button.title = isBlacklisted ? 'Remove from blacklist' : 'Add to blacklist';
}

export function initializeBlacklist() {
  const buttons = document.querySelectorAll('.blacklist-btn');
  const cardIds = Array.from(buttons).map((btn) => btn.getAttribute('data-card-id')).filter(Boolean);

  if (cardIds.length > 0) {
    const params = new URLSearchParams();
    cardIds.forEach((id) => params.append('card_ids[]', id));
    fetch(`/api/blacklist/check/?${params.toString()}`, {
      method: 'GET',
      headers: { 'X-CSRFToken': getCSRFToken() },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) return;
        Object.entries(data.blacklists).forEach(([cardId, isBlacklisted]) => {
          const btn = document.querySelector(`.blacklist-btn[data-card-id="${cardId}"]`);
          if (btn) updateBlacklistButton(btn, isBlacklisted);
        });
      })
      .catch((error) => console.error('Error loading blacklist status:', error));
  }

  buttons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const cardId = button.getAttribute('data-card-id');
      if (!cardId) return;

      const icon = button.querySelector('.blacklist-icon');
      const originalIcon = icon.textContent;
      icon.textContent = '⏳';
      button.disabled = true;

      fetch('/api/blacklist/toggle/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCSRFToken(),
        },
        body: JSON.stringify({ card_id: cardId }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            updateBlacklistButton(button, data.is_blacklisted);
            showToast(data.is_blacklisted ? '⛔ Added to blacklist!' : '✅ Removed from blacklist', !data.is_blacklisted);
          } else {
            icon.textContent = originalIcon;
            window.Notify?.error(`Error toggling blacklist: ${data.error}`);
          }
        })
        .catch(() => {
          icon.textContent = originalIcon;
          window.Notify?.error('Error toggling blacklist');
        })
        .finally(() => { button.disabled = false; });
    });
  });
}

export function createDeleteCardController({ onDeleted }) {
  let cardToDelete = null;

  function showDeleteCardModal(word, partOfSpeech) {
    const modal = document.getElementById('deleteCardModal');
    const wordEl = document.getElementById('deleteCardWord');
    const posEl = document.getElementById('deleteCardPartOfSpeech');
    if (wordEl) wordEl.textContent = word;
    if (posEl) posEl.textContent = partOfSpeech ? `(${partOfSpeech})` : '';
    if (modal) {
      modal.style.display = 'block';
      document.body.style.overflow = 'hidden';
    }
  }

  function hideDeleteCardModal() {
    const modal = document.getElementById('deleteCardModal');
    if (modal) modal.style.display = 'none';
    document.body.style.overflow = '';
    cardToDelete = null;
  }

  async function confirmDeleteCard() {
    if (!cardToDelete) return;
    const deleteBtn = document.querySelector('.btn-delete');
    const originalText = deleteBtn.innerHTML;
    const target = cardToDelete;

    try {
      deleteBtn.disabled = true;
      deleteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Deleting...';

      const response = await fetch('/api/delete-flashcard/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCSRFToken(),
        },
        body: JSON.stringify({ id: target.id }),
      });
      const data = await response.json();

      if (data.success) {
        hideDeleteCardModal();
        if (target.element) {
          target.element.style.transition = 'all 0.3s ease';
          target.element.style.transform = 'scale(0.8)';
          target.element.style.opacity = '0';
          setTimeout(() => {
            target.element.remove();
            if (document.querySelectorAll('[data-card-id]').length === 0) {
              window.location.reload();
            } else {
              onDeleted?.();
            }
          }, 300);
        }
        showToast(`Card "${target.word}" deleted successfully`, true);
      } else {
        showToast(data.error || 'Failed to delete card', false);
      }
    } catch {
      showToast('Network error occurred', false);
    } finally {
      deleteBtn.disabled = false;
      deleteBtn.innerHTML = originalText;
    }
  }

  document.querySelectorAll('.delete-card-btn').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const cardId = button.getAttribute('data-card-id');
      const cardElement = button.closest('[data-card-id]');
      if (!cardId || !cardElement) return;

      const word = cardElement.querySelector('.word-text, .dictionary-word-link')?.textContent.trim() || 'Unknown';
      const partOfSpeech = cardElement.querySelector('.part-of-speech, .deck-part-of-speech')?.textContent.trim() || '';
      cardToDelete = { id: cardId, word, partOfSpeech, element: cardElement };
      showDeleteCardModal(word, partOfSpeech);
    });
  });

  return { showDeleteCardModal, hideDeleteCardModal, confirmDeleteCard };
}

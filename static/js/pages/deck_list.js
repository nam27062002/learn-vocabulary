/* Deck list page: word search, autocomplete, and deck deletion modal */
import { apiFetch } from '../core/api.js';
import { escapeHtml } from '../core/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  const searchInput = document.getElementById('wordSearchInput');
  const searchBtn = document.getElementById('searchBtn');
  const searchResults = document.getElementById('searchResults');
  const suggestionsDropdown = document.getElementById('suggestionsDropdown');
  const modal = document.getElementById('deleteConfirmationModal');
  const deckNameTarget = document.getElementById('deckNameToDelete');
  const cancelBtn = modal?.querySelector('.btn-cancel');
  const confirmBtn = modal?.querySelector('.btn-delete');

  let suggestionTimeout = null;
  let currentSuggestionIndex = -1;
  let deckToDelete = null;
  let deckElementToRemove = null;

  function hideSuggestions() {
    suggestionsDropdown?.classList.remove('show');
    if (suggestionsDropdown) suggestionsDropdown.innerHTML = '';
    currentSuggestionIndex = -1;
  }

  function selectSuggestion(word) {
    if (searchInput) searchInput.value = word;
    hideSuggestions();
    performSearch();
  }

  function highlightSuggestion(index) {
    const items = suggestionsDropdown.querySelectorAll('.suggestion-item');
    items.forEach((item) => item.classList.remove('highlighted'));
    if (index >= 0 && index < items.length) {
      items[index].classList.add('highlighted');
      currentSuggestionIndex = index;
    }
  }

  function displaySuggestions(list) {
    if (!list.length) {
      hideSuggestions();
      return;
    }
    suggestionsDropdown.innerHTML = list
      .map(
        (s, idx) => `
          <div class="suggestion-item" data-index="${idx}" data-word="${escapeHtml(s.word)}">
            <div>
              <div class="suggestion-word">${escapeHtml(s.word)}</div>
              <div class="suggestion-details">
                ${s.phonetic ? `<span class="suggestion-phonetic">/${escapeHtml(s.phonetic)}/</span>` : ''}
                ${s.part_of_speech ? `<span class="suggestion-pos">${escapeHtml(s.part_of_speech)}</span>` : ''}
              </div>
              ${s.definition_preview ? `<div class="suggestion-details">${escapeHtml(s.definition_preview)}${s.definition_preview.length >= 50 ? '...' : ''}</div>` : ''}
            </div>
            <div class="suggestion-deck">📚 ${escapeHtml(s.deck_name)}</div>
          </div>`
      )
      .join('');
    suggestionsDropdown.classList.add('show');
    currentSuggestionIndex = -1;
    suggestionsDropdown.querySelectorAll('.suggestion-item').forEach((item) => {
      item.addEventListener('click', () => selectSuggestion(item.dataset.word));
    });
  }

  async function fetchSuggestions(partial) {
    if (!partial || partial.length < 2) {
      hideSuggestions();
      return;
    }
    try {
      const data = await apiFetch(`/api/get-word-suggestions/?partial=${encodeURIComponent(partial)}`);
      if (data.success && data.suggestions.length > 0) displaySuggestions(data.suggestions);
      else hideSuggestions();
    } catch (_) {
      hideSuggestions();
    }
  }

  function displaySearchResults(data) {
    if (!data.found) {
      searchResults.innerHTML = `
        <div class="search-result-header not-found"><i class="fas fa-search"></i> No Results Found</div>
        <div class="search-result-content"><div class="deck-result">
          <p>${escapeHtml(data.message)}</p>
          <p><small>Try searching for a different word or check your spelling.</small></p>
        </div></div>`;
      return;
    }

    searchResults.innerHTML = `
      <div class="search-result-header">
        <i class="fas fa-check-circle"></i>
        Found "${escapeHtml(data.search_word)}" in ${data.deck_count} deck${data.deck_count !== 1 ? 's' : ''}
        (${data.total_matches} match${data.total_matches !== 1 ? 'es' : ''})
      </div>
      <div class="search-result-content">
        ${data.results
          .map(
            (deck) => `
            <div class="deck-result">
              <div class="deck-result-header">
                <h4 class="deck-name">📚 ${escapeHtml(deck.deck_name)}</h4>
                ${deck.deck_id ? `<a href="/decks/${deck.deck_id}/" class="edit-deck-btn"><i class="fas fa-edit"></i> Edit Deck</a>` : ''}
              </div>
              <div class="word-matches">
                ${deck.words
                  .map(
                    (w) => `
                    <div class="word-match ${w.exact_match ? 'exact-match' : ''}">
                      <div class="word-info">
                        <div class="word-text ${w.exact_match ? 'exact-match' : ''}">
                          ${escapeHtml(w.word)} ${w.exact_match ? '<i class="fas fa-star" title="Exact match"></i>' : ''}
                        </div>
                        <div class="word-details">
                          ${w.phonetic ? `<span class="word-phonetic">/${escapeHtml(w.phonetic)}/</span>` : ''}
                          ${w.part_of_speech ? `<span class="word-pos">${escapeHtml(w.part_of_speech)}</span>` : ''}
                        </div>
                        ${w.definition_preview ? `<div class="word-definition">${escapeHtml(w.definition_preview)}${w.definition_preview.length >= 100 ? '...' : ''}</div>` : ''}
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>
            </div>`
          )
          .join('')}
      </div>`;
  }

  async function performSearch() {
    const word = searchInput?.value.trim() || '';
    if (!word) {
      window.Notify?.warning('Please enter a word to search for.');
      return;
    }
    searchBtn.disabled = true;
    searchBtn.innerHTML = '<span class="loading-spinner"></span> Searching...';
    searchResults.classList.remove('hidden');
    searchResults.innerHTML = '<div class="search-result-header">Searching...</div>';
    try {
      const data = await apiFetch(`/api/search-word-in-decks/?word=${encodeURIComponent(word)}`);
      if (!data.success) throw new Error(data.error || 'Search failed');
      displaySearchResults(data);
    } catch (err) {
      searchResults.innerHTML = `
        <div class="search-result-header not-found"><i class="fas fa-exclamation-triangle"></i> Search Error</div>
        <div class="search-result-content"><div class="deck-result"><p>An error occurred: ${escapeHtml(err.message)}</p></div></div>`;
    } finally {
      searchBtn.disabled = false;
      searchBtn.innerHTML = '<i class="fas fa-search"></i> Search';
    }
  }

  function showDeleteModal(deckId, deckName, wrapper) {
    deckToDelete = deckId;
    deckElementToRemove = wrapper;
    if (deckNameTarget) deckNameTarget.textContent = deckName;
    modal?.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function hideDeleteModal() {
    modal?.classList.remove('show');
    document.body.style.overflow = '';
    deckToDelete = null;
    deckElementToRemove = null;
  }

  async function confirmDelete() {
    if (!deckToDelete || !confirmBtn) return;
    const orig = confirmBtn.textContent;
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<span class="loading-spinner"></span> Deleting...';
    try {
      const data = await apiFetch(`/decks/${deckToDelete}/delete/`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!data.success) throw new Error(data.error || 'Failed to delete deck');
      const targetEl = deckElementToRemove;
      hideDeleteModal();
      window.Notify?.success(data.message);
      if (targetEl) {
        targetEl.style.opacity = '0';
        targetEl.style.transition = 'opacity 0.25s ease';
        setTimeout(() => {
          targetEl.remove();
          if (document.querySelectorAll('.deck-card-wrapper').length === 0) window.location.reload();
        }, 250);
      } else {
        window.location.reload();
      }
    } catch (err) {
      window.Notify?.error(`Failed to delete deck: ${err.message}`);
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = orig;
    }
  }

  searchBtn?.addEventListener('click', performSearch);
  searchInput?.addEventListener('keydown', (e) => {
    const visible = suggestionsDropdown?.classList.contains('show');
    const items = suggestionsDropdown?.querySelectorAll('.suggestion-item') || [];
    if (e.key === 'Enter') {
      e.preventDefault();
      if (visible && currentSuggestionIndex >= 0 && items[currentSuggestionIndex]) {
        selectSuggestion(items[currentSuggestionIndex].dataset.word);
      } else {
        performSearch();
      }
    } else if (e.key === 'ArrowDown' && visible && items.length) {
      e.preventDefault();
      highlightSuggestion((currentSuggestionIndex + 1) % items.length);
    } else if (e.key === 'ArrowUp' && visible && items.length) {
      e.preventDefault();
      highlightSuggestion(currentSuggestionIndex <= 0 ? items.length - 1 : currentSuggestionIndex - 1);
    } else if (e.key === 'Escape') {
      hideSuggestions();
    }
  });

  searchInput?.addEventListener('input', () => {
    const val = searchInput.value.trim();
    clearTimeout(suggestionTimeout);
    if (!val) {
      searchResults?.classList.add('hidden');
      hideSuggestions();
      return;
    }
    suggestionTimeout = setTimeout(() => fetchSuggestions(val), 300);
  });

  document.addEventListener('click', (e) => {
    if (searchInput && suggestionsDropdown && !searchInput.contains(e.target) && !suggestionsDropdown.contains(e.target)) {
      hideSuggestions();
    }
  });
  suggestionsDropdown?.addEventListener('click', (e) => e.stopPropagation());

  // Delegate delete button clicks (no inline onclick)
  document.querySelectorAll('.delete-deck-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showDeleteModal(btn.dataset.deckId, btn.dataset.deckName, btn.closest('.deck-card-wrapper'));
    });
  });

  cancelBtn?.addEventListener('click', hideDeleteModal);
  confirmBtn?.addEventListener('click', confirmDelete);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) hideDeleteModal();
  });
});

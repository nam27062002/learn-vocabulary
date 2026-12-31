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
    const items = suggestionsDropdown?.querySelectorAll('.suggestion-item') || [];
    items.forEach((item) => item.classList.remove('highlighted'));
    if (index >= 0 && index < items.length) {
      items[index].classList.add('highlighted');
      currentSuggestionIndex = index;
    }
  }

  function displaySuggestions(list) {
    if (!list.length || !suggestionsDropdown) {
      hideSuggestions();
      return;
    }
    suggestionsDropdown.innerHTML = list
      .map(
        (s, idx) => `
          <div class="suggestion-item" data-index="${idx}" data-word="${escapeHtml(s.word)}">
            <div>
              <div class="text-sm text-semibold">${escapeHtml(s.word)}</div>
              <div class="text-xs text-muted">
                ${s.phonetic ? `/${escapeHtml(s.phonetic)}/ ` : ''}${s.part_of_speech ? escapeHtml(s.part_of_speech) : ''}
              </div>
            </div>
            <span class="badge">${escapeHtml(s.deck_name)}</span>
          </div>`,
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
    } catch {
      hideSuggestions();
    }
  }

  function displaySearchResults(data) {
    if (!searchResults) return;
    if (!data.found) {
      searchResults.innerHTML = `<p class="text-sm text-muted">${escapeHtml(data.message || 'No matching words found.')}</p>`;
      return;
    }

    searchResults.innerHTML = `
      <div class="cluster cluster--between">
        <span class="text-sm text-semibold">Found "${escapeHtml(data.search_word)}" in ${data.deck_count} deck${data.deck_count !== 1 ? 's' : ''} (${data.total_matches})</span>
        <button type="button" class="btn btn--ghost btn--sm" id="clearSearchResultsBtn">Close</button>
      </div>
      <div class="stack stack--sm">
        ${data.results
          .map(
            (deck) => `
            <div class="list">
              <div class="list-row">
                <span class="text-sm text-semibold">${escapeHtml(deck.deck_name)}</span>
                ${deck.deck_id ? `<a href="/decks/${deck.deck_id}/" class="btn btn--secondary btn--sm">Open deck</a>` : ''}
              </div>
              ${deck.words
                .map(
                  (w) => `
                  <div class="list-row">
                    <div>
                      <span class="text-sm text-semibold">${escapeHtml(w.word)}</span>
                      ${w.phonetic ? `<span class="text-xs text-muted text-mono">/${escapeHtml(w.phonetic)}/</span>` : ''}
                      ${w.definition_preview ? `<div class="text-xs text-muted">${escapeHtml(w.definition_preview)}</div>` : ''}
                    </div>
                    ${w.exact_match ? '<span class="badge badge--accent">Exact</span>' : ''}
                  </div>`,
                )
                .join('')}
            </div>`,
          )
          .join('')}
      </div>`;

    document.getElementById('clearSearchResultsBtn')?.addEventListener('click', () => {
      searchResults.classList.add('hidden');
    });
  }

  async function performSearch() {
    const word = searchInput?.value.trim() || '';
    if (!word) {
      window.Notify?.warning('Enter a word to search.');
      return;
    }
    if (searchBtn) {
      searchBtn.disabled = true;
      searchBtn.textContent = 'Searching...';
    }
    searchResults?.classList.remove('hidden');
    if (searchResults) searchResults.innerHTML = '<p class="text-sm text-muted">Searching...</p>';
    try {
      const data = await apiFetch(`/api/search-word-in-decks/?word=${encodeURIComponent(word)}`);
      if (!data.success) throw new Error(data.error || 'Search failed');
      displaySearchResults(data);
    } catch (err) {
      if (searchResults) searchResults.innerHTML = `<p class="text-sm text-danger">${escapeHtml(err.message)}</p>`;
    } finally {
      if (searchBtn) {
        searchBtn.disabled = false;
        searchBtn.textContent = 'Search';
      }
    }
  }

  function showDeleteModal(deckId, deckName, wrapper) {
    deckToDelete = deckId;
    deckElementToRemove = wrapper;
    if (deckNameTarget) deckNameTarget.textContent = deckName;
    modal?.classList.add('is-open');
  }

  function hideDeleteModal() {
    modal?.classList.remove('is-open');
    deckToDelete = null;
    deckElementToRemove = null;
  }

  async function confirmDelete() {
    if (!deckToDelete || !confirmBtn) return;
    const orig = confirmBtn.textContent;
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Deleting...';
    try {
      const data = await apiFetch(`/decks/${deckToDelete}/delete/`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!data.success) throw new Error(data.error || 'Could not delete deck.');
      const targetEl = deckElementToRemove;
      hideDeleteModal();
      window.Notify?.success(data.message || 'Deck deleted.');
      targetEl?.remove();
      if (document.querySelectorAll('.deck-card-wrapper').length === 0) window.location.reload();
    } catch (err) {
      window.Notify?.error(err.message || 'Could not delete deck.');
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = orig;
    }
  }

  searchInput?.addEventListener('input', (e) => {
    clearTimeout(suggestionTimeout);
    suggestionTimeout = setTimeout(() => fetchSuggestions(e.target.value.trim()), 250);
  });

  searchInput?.addEventListener('keydown', (e) => {
    const items = suggestionsDropdown?.querySelectorAll('.suggestion-item') || [];
    if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault();
      highlightSuggestion((currentSuggestionIndex + 1) % items.length);
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault();
      highlightSuggestion((currentSuggestionIndex - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (currentSuggestionIndex >= 0 && items[currentSuggestionIndex]) {
        selectSuggestion(items[currentSuggestionIndex].dataset.word);
      } else {
        hideSuggestions();
        performSearch();
      }
    } else if (e.key === 'Escape') {
      hideSuggestions();
    }
  });

  searchBtn?.addEventListener('click', () => {
    hideSuggestions();
    performSearch();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.deck-search__wrap')) hideSuggestions();
  });

  document.querySelectorAll('.delete-deck-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showDeleteModal(btn.dataset.deckId, btn.dataset.deckName, btn.closest('.deck-card-wrapper'));
    });
  });

  modal?.querySelectorAll('.btn-cancel').forEach((btn) => btn.addEventListener('click', hideDeleteModal));
  confirmBtn?.addEventListener('click', confirmDelete);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal?.classList.contains('is-open')) hideDeleteModal();
  });
});

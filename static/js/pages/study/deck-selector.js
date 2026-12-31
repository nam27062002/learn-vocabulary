/* Study deck checklist filter and select/deselect helpers */

export function initDeckSelector() {
  const searchInput = document.getElementById('deckSearchInput');
  const clearBtn = document.getElementById('clearDeckSearch');
  const selectAllBtn = document.getElementById('selectAllDecks');
  const deselectAllBtn = document.getElementById('deselectAllDecks');
  const selectedCountEl = document.getElementById('selectedCount');
  const deckCheckboxes = document.querySelectorAll('.deck-checkbox');
  const deckCards = document.querySelectorAll('.deck-card');

  function updateCount() {
    const count = Array.from(deckCheckboxes).filter((cb) => cb.checked).length;
    if (selectedCountEl) selectedCountEl.textContent = String(count);
  }

  function filterDecks(term) {
    const q = term.toLowerCase().trim();
    deckCards.forEach((card) => {
      const name = card.dataset.deckName || '';
      card.classList.toggle('hidden', q !== '' && !name.includes(q));
    });
    clearBtn?.classList.toggle('hidden', q === '');
  }

  deckCheckboxes.forEach((cb) => cb.addEventListener('change', updateCount));

  searchInput?.addEventListener('input', (e) => filterDecks(e.target.value));
  clearBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    filterDecks('');
    searchInput?.focus();
  });

  selectAllBtn?.addEventListener('click', () => {
    deckCards.forEach((card) => {
      if (!card.classList.contains('hidden')) {
        const cb = card.querySelector('.deck-checkbox');
        if (cb) cb.checked = true;
      }
    });
    updateCount();
  });

  deselectAllBtn?.addEventListener('click', () => {
    deckCheckboxes.forEach((cb) => { cb.checked = false; });
    updateCount();
  });

  // Pre-select all decks by default so user can start in 1 click
  if (deckCheckboxes.length > 0 && Array.from(deckCheckboxes).every((cb) => !cb.checked)) {
    deckCheckboxes.forEach((cb) => { cb.checked = true; });
  }
  updateCount();

  return { updateCount };
}

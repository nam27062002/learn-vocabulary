/* Study deck selector popup modal with search and Ctrl+Click range selection */

export function initDeckSelector({ labels }) {
  const deckModal = document.getElementById('deckSelectorModal');
  const openDeckSelector = document.getElementById('openDeckSelector');
  const closeDeckModal = document.getElementById('closeDeckModal');
  const cancelDeckSelection = document.getElementById('cancelDeckSelection');
  const confirmDeckSelection = document.getElementById('confirmDeckSelection');
  const selectedDecksPreview = document.getElementById('selectedDecksPreview');

  const deckSearchInput = document.getElementById('deckSearchInput');
  const clearDeckSearch = document.getElementById('clearDeckSearch');
  const selectAllDecks = document.getElementById('selectAllDecks');
  const deselectAllDecks = document.getElementById('deselectAllDecks');
  const selectFilteredDecks = document.getElementById('selectFilteredDecks');
  const selectedCount = document.getElementById('selectedCount');
  const deckCheckboxes = document.querySelectorAll('.deck-checkbox');
  const deckCards = document.querySelectorAll('.deck-card');

  let tempSelectedDecks = [];
  let lastClickedDeckIndex = -1;

  function updateDeckSelection() {
    const selected = Array.from(deckCheckboxes).filter((cb) => cb.checked);
    if (selectedCount) selectedCount.textContent = selected.length;
    deckCards.forEach((card) => {
      const cb = card.querySelector('.deck-checkbox');
      card.classList.toggle('selected', Boolean(cb?.checked));
    });
  }

  function updatePreviewText() {
    if (!selectedDecksPreview) return;
    const selected = Array.from(deckCheckboxes).filter((cb) => cb.checked);
    if (selected.length === 0) {
      selectedDecksPreview.textContent = labels.no_decks_selected || 'No decks selected';
    } else if (selected.length === 1) {
      selectedDecksPreview.textContent = selected[0].closest('.deck-card').querySelector('.deck-name').textContent;
    } else {
      selectedDecksPreview.textContent = `${selected.length} decks selected`;
    }
  }

  function filterDecks(searchTerm) {
    const term = searchTerm.toLowerCase().trim();
    deckCards.forEach((card) => {
      const deckName = card.dataset.deckName || '';
      card.style.display = deckName.includes(term) ? 'block' : 'none';
    });
  }

  function getVisibleDeckCards() {
    return Array.from(deckCards).filter(
      (card) => card.style.display !== 'none' && getComputedStyle(card).display !== 'none',
    );
  }

  function handleRangeSelection(clickedIndex, isCtrlHeld) {
    if (!isCtrlHeld || lastClickedDeckIndex === -1) {
      lastClickedDeckIndex = clickedIndex;
      return;
    }
    const visibleCards = getVisibleDeckCards();
    const startIndex = Math.min(lastClickedDeckIndex, clickedIndex);
    const endIndex = Math.max(lastClickedDeckIndex, clickedIndex);
    const clickedCheckbox = visibleCards[clickedIndex]?.querySelector('.deck-checkbox');
    if (!clickedCheckbox) return;
    const targetState = !clickedCheckbox.checked;

    for (let i = startIndex; i <= endIndex; i++) {
      const cb = visibleCards[i]?.querySelector('.deck-checkbox');
      if (cb) cb.checked = targetState;
    }
    updateDeckSelection();
    lastClickedDeckIndex = clickedIndex;
  }

  function saveTempSelections() {
    tempSelectedDecks = Array.from(deckCheckboxes).filter((cb) => cb.checked).map((cb) => cb.value);
  }

  function restoreTempSelections() {
    deckCheckboxes.forEach((cb) => { cb.checked = tempSelectedDecks.includes(cb.value); });
    updateDeckSelection();
  }

  function openModal() {
    saveTempSelections();
    deckModal?.classList.add('show');
    document.body.style.overflow = 'hidden';
    setTimeout(() => deckSearchInput?.focus(), 100);
  }

  function closeModal() {
    deckModal?.classList.remove('show');
    document.body.style.overflow = '';
    restoreTempSelections();
    if (deckSearchInput) {
      deckSearchInput.value = '';
      filterDecks('');
    }
  }

  function confirmSelections() {
    saveTempSelections();
    updatePreviewText();
    deckModal?.classList.remove('show');
    document.body.style.overflow = '';
    if (deckSearchInput) {
      deckSearchInput.value = '';
      filterDecks('');
    }
  }

  function updateRangeHover(hoveredIndex, isCtrlHeld) {
    deckCards.forEach((card) => card.classList.remove('range-hover'));
    if (!isCtrlHeld || lastClickedDeckIndex === -1 || hoveredIndex === -1) return;
    const visibleCards = getVisibleDeckCards();
    const startIndex = Math.min(lastClickedDeckIndex, hoveredIndex);
    const endIndex = Math.max(lastClickedDeckIndex, hoveredIndex);
    for (let i = startIndex; i <= endIndex; i++) {
      visibleCards[i]?.classList.add('range-hover');
    }
  }

  openDeckSelector?.addEventListener('click', openModal);
  closeDeckModal?.addEventListener('click', closeModal);
  cancelDeckSelection?.addEventListener('click', closeModal);
  confirmDeckSelection?.addEventListener('click', confirmSelections);
  deckModal?.addEventListener('click', (e) => { if (e.target === deckModal) closeModal(); });

  document.addEventListener('keydown', (e) => {
    if (!deckModal?.classList.contains('show')) return;
    if (e.key === 'Escape') closeModal();
    else if (e.key === 'Enter' && e.ctrlKey) confirmSelections();
    else if (e.key === 'Control') {
      const hovered = document.querySelector('.deck-card:hover');
      if (hovered) updateRangeHover(getVisibleDeckCards().indexOf(hovered), true);
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Control') deckCards.forEach((card) => card.classList.remove('range-hover'));
  });

  deckSearchInput?.addEventListener('input', (e) => {
    filterDecks(e.target.value);
    lastClickedDeckIndex = -1;
    if (clearDeckSearch) clearDeckSearch.style.display = e.target.value ? 'block' : 'none';
  });

  clearDeckSearch?.addEventListener('click', () => {
    deckSearchInput.value = '';
    filterDecks('');
    clearDeckSearch.style.display = 'none';
    deckSearchInput.focus();
  });

  selectAllDecks?.addEventListener('click', () => {
    deckCheckboxes.forEach((cb) => {
      const card = cb.closest('.deck-card');
      if (card && card.style.display !== 'none') cb.checked = true;
    });
    lastClickedDeckIndex = -1;
    updateDeckSelection();
  });

  deselectAllDecks?.addEventListener('click', () => {
    deckCheckboxes.forEach((cb) => { cb.checked = false; });
    lastClickedDeckIndex = -1;
    updateDeckSelection();
  });

  selectFilteredDecks?.addEventListener('click', () => {
    getVisibleDeckCards().forEach((card) => {
      const cb = card.querySelector('.deck-checkbox');
      if (cb) cb.checked = true;
    });
    lastClickedDeckIndex = -1;
    updateDeckSelection();
  });

  deckCards.forEach((card) => {
    card.addEventListener('click', (e) => {
      e.preventDefault();
      const cb = card.querySelector('.deck-checkbox');
      if (!cb) return;
      const visibleIndex = getVisibleDeckCards().indexOf(card);
      if (visibleIndex === -1) return;

      if (e.ctrlKey && lastClickedDeckIndex !== -1) {
        handleRangeSelection(visibleIndex, true);
      } else {
        cb.checked = !cb.checked;
        lastClickedDeckIndex = visibleIndex;
        updateDeckSelection();
      }
    });

    card.addEventListener('mouseenter', (e) => {
      updateRangeHover(getVisibleDeckCards().indexOf(card), e.ctrlKey);
    });
    card.addEventListener('mouseleave', () => card.classList.remove('range-hover'));
  });

  deckCheckboxes.forEach((cb) => cb.addEventListener('change', updateDeckSelection));

  updateDeckSelection();
  updatePreviewText();
}

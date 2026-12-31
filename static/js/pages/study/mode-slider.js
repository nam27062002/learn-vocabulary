/* Study mode segmented tabs, CEFR filters, and review/favorites counts */

export function createModeSelection({ state }) {
  const modeTabs = document.querySelectorAll('[data-mode-tab]');
  const panels = {
    decks: document.getElementById('deckStudyOptions'),
    random: document.getElementById('randomStudyOptions'),
    review: document.getElementById('reviewStudyOptions'),
    favorites: document.getElementById('favoritesStudyOptions'),
  };

  const randomWordCountInput = document.getElementById('randomWordCount');
  const startBtnReview = document.getElementById('startReviewBtn');
  const startBtnFavorites = document.getElementById('startFavoritesBtn');
  const reviewCountBadge = document.getElementById('reviewCountBadge');
  const favoritesCountBadge = document.getElementById('favoritesCountBadge');
  const reviewDetails = document.getElementById('reviewDetails');
  const mcCount = document.getElementById('mcCount');
  const typeCount = document.getElementById('typeCount');
  const dictationCount = document.getElementById('dictationCount');

  function selectMode(mode) {
    if (!panels[mode]) return;
    state.currentStudyMode = mode;
    modeTabs.forEach((tab) => {
      const active = tab.dataset.modeTab === mode;
      tab.classList.toggle('segmented__item--active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    Object.entries(panels).forEach(([key, panel]) => {
      panel?.classList.toggle('hidden', key !== mode);
    });
  }

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => selectMode(tab.dataset.modeTab));
  });

  randomWordCountInput?.addEventListener('input', (e) => {
    state.wordCount = parseInt(e.target.value, 10) || 10;
  });

  // CEFR filter controls
  const cefrFilterModeRadios = document.querySelectorAll('input[name="cefrFilterMode"]');
  const cefrLevelsGrid = document.getElementById('cefrLevelsGrid');
  const cefrLevelCheckboxes = document.querySelectorAll('input[name="cefrLevels"]');

  cefrFilterModeRadios.forEach((radio) => {
    radio.addEventListener('change', (e) => {
      const specific = e.target.value === 'specific';
      cefrLevelsGrid?.classList.toggle('hidden', !specific);
      if (!specific) cefrLevelCheckboxes.forEach((cb) => { cb.checked = false; });
    });
  });

  function getSelectedCefrLevels() {
    const anyMode = document.querySelector('input[name="cefrFilterMode"][value="any"]');
    if (anyMode?.checked) return [];
    return Array.from(document.querySelectorAll('input[name="cefrLevels"]:checked')).map((cb) => cb.value);
  }

  function loadIncorrectWordsCount() {
    fetch('/api/incorrect-words/count/')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.success) return;
        const total = Number(data.counts?.total || 0);
        if (reviewCountBadge) {
          reviewCountBadge.textContent = String(total);
          reviewCountBadge.classList.toggle('hidden', total <= 0);
        }
        if (mcCount) mcCount.textContent = String(data.counts?.mc || 0);
        if (typeCount) typeCount.textContent = String(data.counts?.type || 0);
        if (dictationCount) dictationCount.textContent = String(data.counts?.dictation || 0);
        reviewDetails?.classList.toggle('hidden', total <= 0);
        if (startBtnReview) startBtnReview.disabled = total <= 0;
      })
      .catch(() => {});
  }

  function loadFavoritesCount() {
    fetch('/api/favorites/count/')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const count = data?.success ? Number(data.count || 0) : 0;
        if (favoritesCountBadge) {
          favoritesCountBadge.textContent = String(count);
          favoritesCountBadge.classList.toggle('hidden', count <= 0);
        }
        const detailCount = document.getElementById('favoritesDetailCount');
        if (detailCount) detailCount.textContent = String(count);
        document.getElementById('favoritesDetails')?.classList.toggle('hidden', count <= 0);
        if (startBtnFavorites) startBtnFavorites.disabled = count <= 0;
      })
      .catch(() => {});
  }

  loadIncorrectWordsCount();
  loadFavoritesCount();

  return {
    selectMode,
    handleStudyModeChange: () => selectMode(state.currentStudyMode),
    getSelectedCefrLevels,
    loadIncorrectWordsCount,
    loadFavoritesCount,
  };
}

/* Study mode carousel slider, CEFR filters, and review/favorites counts */

export function createModeSelection({ state, config }) {
  const modeSlider = document.getElementById('modeSlider');
  const sliderPrev = document.getElementById('sliderPrev');
  const sliderNext = document.getElementById('sliderNext');
  const indicators = document.querySelectorAll('.indicator');
  const modeSlides = document.querySelectorAll('.mode-slide');

  const deckStudyOptions = document.getElementById('deckStudyOptions');
  const randomStudyOptions = document.getElementById('randomStudyOptions');
  const reviewStudyOptions = document.getElementById('reviewStudyOptions');
  const favoritesStudyOptions = document.getElementById('favoritesStudyOptions');
  const studyModeRadios = document.querySelectorAll('input[name="study_mode"]');
  const randomWordCountInput = document.getElementById('randomWordCount');

  const startBtnReview = document.getElementById('startReviewBtn');
  const startBtnFavorites = document.getElementById('startFavoritesBtn');
  const reviewModeOption = document.getElementById('reviewModeOption');
  const reviewCount = document.getElementById('reviewCount');
  const reviewCountText = document.getElementById('reviewCountText');
  const reviewDetails = document.getElementById('reviewDetails');
  const mcCount = document.getElementById('mcCount');
  const typeCount = document.getElementById('typeCount');
  const dictationCount = document.getElementById('dictationCount');

  function handleStudyModeChange() {
    const checked = document.querySelector('input[name="study_mode"]:checked');
    if (!checked) return;
    const selectedMode = checked.value;
    state.currentStudyMode = selectedMode;

    deckStudyOptions?.classList.toggle('hidden', selectedMode !== 'decks');
    randomStudyOptions?.classList.toggle('hidden', selectedMode !== 'random');
    reviewStudyOptions?.classList.toggle('hidden', selectedMode !== 'review');
    favoritesStudyOptions?.classList.toggle('hidden', selectedMode !== 'favorites');
  }

  class ModeSlider {
    constructor() {
      this.currentSlide = 0;
      this.totalSlides = modeSlides.length;
      this.isTransitioning = false;
      this.touchStartX = 0;
      this.touchEndX = 0;
      this.isEnabled = false;
      this.indicatorHandlers = [];

      this.boundPrevSlide = () => this.prevSlide();
      this.boundNextSlide = () => this.nextSlide();
      this.boundKeydown = (e) => {
        if (!this.isEnabled) return;
        if (e.key === 'ArrowLeft') this.prevSlide();
        if (e.key === 'ArrowRight') this.nextSlide();
      };
      this.boundTouchStart = (e) => { this.touchStartX = e.touches[0].clientX; };
      this.boundTouchEnd = (e) => {
        this.touchEndX = e.changedTouches[0].clientX;
        const diff = this.touchStartX - this.touchEndX;
        if (Math.abs(diff) > 50) {
          if (diff > 0) this.nextSlide();
          else this.prevSlide();
        }
      };
      this.boundTouchMove = (e) => e.preventDefault();

      this.updateSlider();
      this.updateIndicators();
      this.updateNavButtons();
      this.enableEventListeners();
    }

    enableEventListeners() {
      if (this.isEnabled) return;
      this.isEnabled = true;
      sliderPrev?.addEventListener('click', this.boundPrevSlide);
      sliderNext?.addEventListener('click', this.boundNextSlide);

      this.indicatorHandlers = [];
      indicators.forEach((indicator, index) => {
        const handler = () => this.goToSlide(index);
        this.indicatorHandlers.push({ indicator, handler });
        indicator.addEventListener('click', handler);
      });

      if (modeSlider) {
        modeSlider.addEventListener('touchstart', this.boundTouchStart);
        modeSlider.addEventListener('touchend', this.boundTouchEnd);
        modeSlider.addEventListener('touchmove', this.boundTouchMove);
      }
      document.addEventListener('keydown', this.boundKeydown);
    }

    disableEventListeners() {
      if (!this.isEnabled) return;
      this.isEnabled = false;
      sliderPrev?.removeEventListener('click', this.boundPrevSlide);
      sliderNext?.removeEventListener('click', this.boundNextSlide);
      this.indicatorHandlers.forEach(({ indicator, handler }) => indicator.removeEventListener('click', handler));
      this.indicatorHandlers = [];
      if (modeSlider) {
        modeSlider.removeEventListener('touchstart', this.boundTouchStart);
        modeSlider.removeEventListener('touchend', this.boundTouchEnd);
        modeSlider.removeEventListener('touchmove', this.boundTouchMove);
      }
      document.removeEventListener('keydown', this.boundKeydown);
    }

    updateSlider() {
      if (!modeSlider) return;
      modeSlider.style.transform = `translateX(${-this.currentSlide * 100}%)`;
      modeSlides.forEach((slide, index) => slide.classList.toggle('active', index === this.currentSlide));
      const radio = modeSlides[this.currentSlide]?.querySelector('input[type="radio"]');
      if (radio) {
        radio.checked = true;
        handleStudyModeChange();
      }
    }

    updateIndicators() {
      indicators.forEach((indicator, index) => indicator.classList.toggle('active', index === this.currentSlide));
    }

    updateNavButtons() {
      if (sliderPrev) sliderPrev.disabled = this.currentSlide === 0;
      if (sliderNext) sliderNext.disabled = this.currentSlide === this.totalSlides - 1;
    }

    goToSlide(index) {
      if (!this.isEnabled || this.isTransitioning || index === this.currentSlide) return;
      this.isTransitioning = true;
      this.currentSlide = Math.max(0, Math.min(index, this.totalSlides - 1));
      this.updateSlider();
      this.updateIndicators();
      this.updateNavButtons();
      setTimeout(() => { this.isTransitioning = false; }, 400);
    }

    nextSlide() {
      if (this.isEnabled && this.currentSlide < this.totalSlides - 1) this.goToSlide(this.currentSlide + 1);
    }

    prevSlide() {
      if (this.isEnabled && this.currentSlide > 0) this.goToSlide(this.currentSlide - 1);
    }
  }

  const slider = modeSlider ? new ModeSlider() : null;

  studyModeRadios.forEach((radio) => radio.addEventListener('change', handleStudyModeChange));
  randomWordCountInput?.addEventListener('input', (e) => {
    state.wordCount = parseInt(e.target.value, 10) || 10;
  });

  // CEFR filter controls
  const cefrFilterModeRadios = document.querySelectorAll('input[name="cefrFilterMode"]');
  const cefrLevelsGrid = document.getElementById('cefrLevelsGrid');
  const cefrQuickFilters = document.getElementById('cefrQuickFilters');
  const cefrLevelCheckboxes = document.querySelectorAll('input[name="cefrLevels"]');
  const quickFilterBtns = document.querySelectorAll('.quick-filter-btn');

  cefrFilterModeRadios.forEach((radio) => {
    radio.addEventListener('change', (e) => {
      const specific = e.target.value === 'specific';
      if (cefrLevelsGrid) cefrLevelsGrid.style.display = specific ? 'grid' : 'none';
      if (cefrQuickFilters) cefrQuickFilters.style.display = specific ? 'flex' : 'none';
      if (!specific) cefrLevelCheckboxes.forEach((cb) => { cb.checked = false; });
    });
  });

  quickFilterBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const levels = e.target.dataset.levels;
      if (levels === '') {
        cefrLevelCheckboxes.forEach((cb) => { cb.checked = false; });
      } else if (levels === 'all') {
        cefrLevelCheckboxes.forEach((cb) => { cb.checked = true; });
      } else {
        cefrLevelCheckboxes.forEach((cb) => { cb.checked = false; });
        levels.split(',').forEach((lvl) => {
          const cb = document.querySelector(`input[name="cefrLevels"][value="${lvl}"]`);
          if (cb) cb.checked = true;
        });
      }
    });
  });

  function getSelectedCefrLevels() {
    const anyMode = document.querySelector('input[name="cefrFilterMode"][value="any"]');
    if (anyMode?.checked) return [];
    return Array.from(document.querySelectorAll('input[name="cefrLevels"]:checked')).map((cb) => cb.value);
  }

  function loadIncorrectWordsCount() {
    if (!reviewCountText || !reviewCount || !reviewModeOption) return;
    fetch('/api/incorrect-words/count/', { headers: { 'Content-Type': 'application/json' } })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!data.success) return;
        const counts = data.counts;
        const total = counts.total;
        if (total > 0) {
          reviewCountText.textContent = `${total} ${config.labels.incorrect_words_count || 'incorrect words to review'}`;
          reviewCount.style.display = 'block';
          reviewModeOption.classList.remove('disabled');
          if (mcCount) mcCount.textContent = counts.mc || 0;
          if (typeCount) typeCount.textContent = counts.type || 0;
          if (dictationCount) dictationCount.textContent = counts.dictation || 0;
          if (reviewDetails) reviewDetails.style.display = 'block';
          if (startBtnReview) {
            startBtnReview.disabled = false;
            startBtnReview.classList.remove('disabled');
          }
        } else {
          reviewCount.style.display = 'none';
          reviewModeOption.classList.add('disabled');
          if (reviewDetails) reviewDetails.style.display = 'none';
          if (startBtnReview) {
            startBtnReview.disabled = true;
            startBtnReview.classList.add('disabled');
          }
          if (state.currentStudyMode === 'review') {
            const decksRadio = document.querySelector('input[name="study_mode"][value="decks"]');
            if (decksRadio) {
              decksRadio.checked = true;
              handleStudyModeChange();
            }
          }
        }
      })
      .catch(() => {
        reviewCount.style.display = 'none';
        reviewModeOption.classList.add('disabled');
      });
  }

  function loadFavoritesCount() {
    const favoritesCountText = document.getElementById('favoritesCountText');
    const favoritesCount = document.getElementById('favoritesCount');
    const favoritesModeOption = document.getElementById('favoritesModeOption');
    if (!favoritesCountText || !favoritesCount || !favoritesModeOption) return;

    fetch('/api/favorites/count/', { headers: { 'X-CSRFToken': config.csrfToken } })
      .then((res) => res.json())
      .then((data) => {
        const count = data.success ? data.count : 0;
        if (data.success) {
          favoritesCountText.textContent = `${count} ${config.labels.favorite_words_count || 'favorite words'}`;
        }
        if (count > 0) {
          favoritesCount.style.display = 'block';
          favoritesModeOption.classList.remove('disabled');
          if (startBtnFavorites) {
            startBtnFavorites.disabled = false;
            startBtnFavorites.classList.remove('disabled');
          }
          const detailCount = document.getElementById('favoritesDetailCount');
          if (detailCount) detailCount.textContent = count;
          const details = document.getElementById('favoritesDetails');
          if (details) details.style.display = 'block';
        } else {
          favoritesCount.style.display = 'none';
          favoritesModeOption.classList.add('disabled');
          if (startBtnFavorites) {
            startBtnFavorites.disabled = true;
            startBtnFavorites.classList.add('disabled');
          }
        }
      })
      .catch(() => {
        favoritesCount.style.display = 'none';
        favoritesModeOption.classList.add('disabled');
        if (startBtnFavorites) startBtnFavorites.disabled = true;
      });
  }

  loadIncorrectWordsCount();
  loadFavoritesCount();

  return {
    slider,
    handleStudyModeChange,
    getSelectedCefrLevels,
    loadIncorrectWordsCount,
    loadFavoritesCount,
  };
}

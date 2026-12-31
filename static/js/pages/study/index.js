/* Study page entry point */
import { createAudioFeedback } from './audio-feedback.js';
import { createCardCuration } from './card-curation.js';
import { initDeckSelector } from './deck-selector.js';
import { createStudyEditModal } from './edit-modal.js';
import { createStudyFeedback } from './feedback.js';
import { createModeSelection } from './mode-slider.js';
import { createStudySession } from './session.js';
import { createStudyState, loadStudyConfig } from './state.js';
import { createStudyTimer } from './timer.js';
import { createVoiceRecording } from './voice-recording.js';

function mountStudyPage() {
  const config = loadStudyConfig();
  const state = createStudyState();

  // Keep read-only window.STUDY_CFG for any external script/debugging
  window.STUDY_CFG = config;

  const studyArea = document.getElementById('studyArea');
  const studyHeader = document.querySelector('.study-header');
  const deckStudyOptions = document.getElementById('deckStudyOptions');
  const randomStudyOptions = document.getElementById('randomStudyOptions');
  const reviewStudyOptions = document.getElementById('reviewStudyOptions');
  const favoritesStudyOptions = document.getElementById('favoritesStudyOptions');

  const audioFeedback = createAudioFeedback(document.getElementById('audioToggle'));
  const timer = createStudyTimer();
  const feedback = createStudyFeedback({ state, config });
  const modeSelection = createModeSelection({ state, config });
  const curation = createCardCuration({
    state,
    config,
    onFavoritesChanged: () => modeSelection.loadFavoritesCount(),
  });
  const editModal = createStudyEditModal({ state, config, feedback });
  const voiceRecording = createVoiceRecording({
    getCurrentQuestion: () => state.currentQuestion,
    labels: config.labels,
  });

  initDeckSelector({ labels: config.labels });

  function returnToStudySelection() {
    feedback.resetProgressBar();
    if (studyArea) {
      studyArea.style.display = 'none';
      studyArea.className = 'study-area';
    }

    const cardWordEl = document.getElementById('cardWord');
    const cardPhoneticEl = document.getElementById('cardPhonetic');
    const cardCefrLevelEl = document.getElementById('cardCefrLevel');
    const cardImageEl = document.getElementById('cardImage');
    const cardDefsEl = document.getElementById('cardDefs');
    const optionsArea = document.getElementById('optionsArea');
    const feedbackMsg = document.getElementById('feedbackMsg');
    const gradeButtons = document.getElementById('gradeButtons');
    const noCardMsg = document.getElementById('noCardMsg');

    if (cardWordEl) cardWordEl.innerHTML = '';
    if (cardPhoneticEl) cardPhoneticEl.style.display = 'none';
    if (cardCefrLevelEl) cardCefrLevelEl.style.display = 'none';
    if (cardImageEl) cardImageEl.style.display = 'none';
    if (cardDefsEl) cardDefsEl.innerHTML = '';
    if (optionsArea) optionsArea.innerHTML = '';
    if (feedbackMsg) feedbackMsg.style.display = 'none';
    if (gradeButtons) {
      gradeButtons.className = 'grade-buttons';
      gradeButtons.style.display = '';
      gradeButtons.style.visibility = '';
    }
    if (noCardMsg) noCardMsg.className = 'no-cards-message';

    const studyModeSection = document.querySelector('.study-mode-section');
    if (studyModeSection) studyModeSection.style.display = 'block';
    modeSelection.slider?.enableEventListeners();
    modeSelection.handleStudyModeChange();

    timer.reset();
    state.correctCnt = 0;
    state.incorrectCnt = 0;
    feedback.updateStats();
    if (studyHeader) studyHeader.style.display = '';
    modeSelection.loadIncorrectWordsCount();
  }

  function showReviewCompletionModal() {
    const modal = document.getElementById('reviewCompletionModal');
    const continueBtn = document.getElementById('continueStudyingBtn');
    if (!modal) return;
    modal.style.display = 'flex';
    const closeAndReturn = () => {
      modal.style.display = 'none';
      returnToStudySelection();
    };
    if (continueBtn) continueBtn.onclick = closeAndReturn;
    modal.onclick = (e) => { if (e.target === modal) closeAndReturn(); };
  }

  const session = createStudySession({
    state,
    config,
    audioFeedback,
    voiceRecording,
    feedback,
    curation,
    editModal,
    modeSelection,
    onReviewCompleted: showReviewCompletionModal,
  });

  function enterStudyView() {
    state.correctCnt = 0;
    state.incorrectCnt = 0;
    state.seenCardIds = [];
    feedback.updateStats();

    const studyModeSection = document.querySelector('.study-mode-section');
    if (studyModeSection) studyModeSection.style.display = 'none';
    deckStudyOptions?.classList.add('hidden');
    randomStudyOptions?.classList.add('hidden');
    reviewStudyOptions?.classList.add('hidden');
    favoritesStudyOptions?.classList.add('hidden');
    if (studyArea) {
      studyArea.style.display = 'block';
      studyArea.className = 'study-area active';
    }
    if (studyHeader) studyHeader.style.display = 'none';

    modeSelection.slider?.disableEventListeners();
    timer.start();
    session.getNextQuestion();
  }

  document.getElementById('startBtn')?.addEventListener('click', () => {
    if (state.currentStudyMode === 'decks') {
      const selectedDeckIds = Array.from(document.querySelectorAll('input[name="deck_ids"]:checked')).map(
        (cb) => cb.value,
      );
      if (selectedDeckIds.length === 0) {
        window.Notify?.warning(config.labels.select_deck_alert || 'Please select at least one deck to study.');
        return;
      }
      const totalCards = selectedDeckIds.reduce((sum, deckId) => {
        const card = document.querySelector(`input[value="${deckId}"]`)?.closest('.deck-card');
        const txt = card?.querySelector('.deck-count')?.textContent || '0';
        return sum + parseInt((txt.match(/\d+/) || ['0'])[0], 10);
      }, 0);
      feedback.initializeProgressBar(totalCards);
    } else if (state.currentStudyMode === 'review') {
      const reviewModeOption = document.getElementById('reviewModeOption');
      if (!reviewModeOption || reviewModeOption.classList.contains('disabled')) {
        window.Notify?.warning('No incorrect words to review. Answer some questions incorrectly first!');
        return;
      }
    }
    enterStudyView();
  });

  document.getElementById('startRandomBtn')?.addEventListener('click', () => {
    feedback.initializeProgressBar(state.wordCount);
    enterStudyView();
  });

  const startBtnReview = document.getElementById('startReviewBtn');
  startBtnReview?.addEventListener('click', () => {
    if (startBtnReview.disabled) {
      window.Notify?.warning('No incorrect words to review. Answer some questions incorrectly first!');
      return;
    }
    enterStudyView();
  });

  const startBtnFavorites = document.getElementById('startFavoritesBtn');
  startBtnFavorites?.addEventListener('click', () => {
    if (startBtnFavorites.disabled) {
      window.Notify?.warning('No favorite words to study. Add some words to favorites first!');
      return;
    }
    enterStudyView();
  });

  document.getElementById('backBtn')?.addEventListener('click', returnToStudySelection);

  document.getElementById('cardExampleAudioBtn')?.addEventListener('click', () => {
    const text = document.getElementById('cardExampleText')?.textContent || '';
    if (typeof window.speakText === 'function') window.speakText(text);
  });

  window.addEventListener('beforeunload', () => session.endStudySession());
  window.addEventListener('pagehide', () => session.endStudySession());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountStudyPage);
} else {
  mountStudyPage();
}

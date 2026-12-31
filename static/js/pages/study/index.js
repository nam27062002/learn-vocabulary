/* Study page entry point — setup, active session, options modal & full keyboard loop */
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
  const pageEl = document.querySelector('.study-page');
  const config = loadStudyConfig();
  const state = createStudyState();
  window.STUDY_CFG = config;

  const studySetup = document.getElementById('studySetup');
  const studyArea = document.getElementById('studyArea');
  const optionsModal = document.getElementById('studyOptionsModal');
  const cardMoreToggle = document.getElementById('cardMoreToggle');
  const cardMoreMenu = document.getElementById('cardMoreMenu');

  const audioFeedback = createAudioFeedback(document.getElementById('audioToggle'));
  const timer = createStudyTimer();
  const feedback = createStudyFeedback({ state, config });
  const modeSelection = createModeSelection({ state, config });
  const deckSelector = initDeckSelector();
  const curation = createCardCuration({
    state,
    config,
    onFavoritesChanged: () => modeSelection.loadFavoritesCount(),
  });
  const editModal = createStudyEditModal({ state, config, feedback });
  const voiceRecording = createVoiceRecording({ getCurrentQuestion: () => state.currentQuestion });

  function returnToSetup() {
    state.isActiveSession = false;
    state.isRevealed = false;
    feedback.resetProgressBar();
    studyArea?.classList.remove('active');
    studySetup?.classList.remove('hidden');
    timer.reset();
    state.correctCnt = 0;
    state.incorrectCnt = 0;
    feedback.updateStats();
    modeSelection.loadIncorrectWordsCount();
    modeSelection.loadFavoritesCount();
  }

  function showReviewCompletionModal() {
    const modal = document.getElementById('reviewCompletionModal');
    const btn = document.getElementById('continueStudyingBtn');
    if (!modal) return;
    modal.classList.add('is-open');
    const close = () => {
      modal.classList.remove('is-open');
      returnToSetup();
    };
    if (btn) btn.onclick = close;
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
    state.isActiveSession = true;
    state.isRevealed = false;
    state.correctCnt = 0;
    state.incorrectCnt = 0;
    state.seenCardIds = [];
    feedback.updateStats();

    studySetup?.classList.add('hidden');
    studyArea?.classList.add('active');
    timer.start();
    session.getNextQuestion();
  }

  function startDeckStudy() {
    const selected = Array.from(document.querySelectorAll('input[name="deck_ids"]:checked'));
    if (selected.length === 0) {
      window.Notify?.warning(config.labels.select_deck_alert || 'Select at least one deck.');
      return;
    }
    const totalCards = selected.reduce((sum, cb) => {
      const txt = cb.closest('.deck-card')?.querySelector('.deck-count')?.textContent || '0';
      return sum + parseInt((txt.match(/\d+/) || ['0'])[0], 10);
    }, 0);
    feedback.initializeProgressBar(totalCards);
    enterStudyView();
  }

  document.getElementById('startBtn')?.addEventListener('click', startDeckStudy);
  document.getElementById('startRandomBtn')?.addEventListener('click', () => {
    feedback.initializeProgressBar(state.wordCount);
    enterStudyView();
  });
  document.getElementById('startReviewBtn')?.addEventListener('click', () => {
    const count = parseInt(document.getElementById('reviewCountBadge')?.textContent || '0', 10);
    feedback.initializeProgressBar(count);
    enterStudyView();
  });
  document.getElementById('startFavoritesBtn')?.addEventListener('click', () => {
    const count = parseInt(document.getElementById('favoritesCountBadge')?.textContent || '0', 10);
    feedback.initializeProgressBar(count);
    enterStudyView();
  });

  document.getElementById('backBtn')?.addEventListener('click', returnToSetup);
  document.getElementById('noCardBackBtn')?.addEventListener('click', returnToSetup);

  // Study Options modal
  document.getElementById('openOptionsBtn')?.addEventListener('click', () => {
    optionsModal?.classList.add('is-open');
  });
  document.querySelectorAll('[data-close-options]').forEach((el) => {
    el.addEventListener('click', () => optionsModal?.classList.remove('is-open'));
  });
  document.getElementById('changeModeBtn')?.addEventListener('click', () => {
    optionsModal?.classList.remove('is-open');
    returnToSetup();
  });

  // Card overflow menu (···)
  cardMoreToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = cardMoreMenu?.classList.contains('hidden');
    cardMoreMenu?.classList.toggle('hidden', !willOpen);
    cardMoreToggle.setAttribute('aria-expanded', String(Boolean(willOpen)));
  });
  document.addEventListener('click', (e) => {
    if (cardMoreMenu && !cardMoreMenu.contains(e.target) && !cardMoreToggle?.contains(e.target)) {
      cardMoreMenu.classList.add('hidden');
      cardMoreToggle?.setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('cardExampleAudioBtn')?.addEventListener('click', () => {
    const text = document.getElementById('cardExampleText')?.textContent || '';
    if (typeof window.speakText === 'function') window.speakText(text);
  });

  // Full keyboard-only study loop
  document.addEventListener('keydown', (e) => {
    if (!state.isActiveSession) return;
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    // Escape closes modals first, otherwise exits session
    if (e.key === 'Escape') {
      if (optionsModal?.classList.contains('is-open')) {
        optionsModal.classList.remove('is-open');
        return;
      }
      if (editModal.isOpen()) {
        editModal.close();
        return;
      }
      if (document.getElementById('aiExamplesModal')?.classList.contains('is-open')) return;
      returnToSetup();
      return;
    }

    if (optionsModal?.classList.contains('is-open') || editModal.isOpen()) return;
    if (isTyping) return;

    // R replays audio
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      const dictBtn = document.getElementById('dictationPlayBtn');
      if (dictBtn) dictBtn.click();
      else session.playCurrentAudio();
      return;
    }

    // 1-4: select MC option before reveal, or grade Again/Hard/Good/Easy after reveal
    if (['1', '2', '3', '4'].includes(e.key)) {
      const idx = parseInt(e.key, 10) - 1;
      if (state.isRevealed) {
        e.preventDefault();
        session.submitGrade(idx);
      } else {
        const optBtn = document.querySelector(`#optionsArea .option-btn[data-option-index="${e.key}"]`);
        if (optBtn) {
          e.preventDefault();
          optBtn.click();
        }
      }
      return;
    }

    // Space / Enter after reveal = Good (1 keypress to advance)
    if ((e.key === ' ' || e.key === 'Enter') && state.isRevealed) {
      e.preventDefault();
      session.submitGrade(2);
    }
  });

  // Support 1-click deep-linking from Dashboard / Deck Detail / Favorites
  const initialMode = pageEl?.dataset.initialMode || '';
  const initialDeck = pageEl?.dataset.initialDeck || '';
  const autoStart = pageEl?.dataset.autoStart === '1';

  if (initialMode) modeSelection.selectMode(initialMode);
  if (initialDeck) {
    document.querySelectorAll('input[name="deck_ids"]').forEach((cb) => {
      cb.checked = cb.value === initialDeck;
    });
    deckSelector.updateCount();
  }
  if (autoStart) {
    if (initialMode === 'favorites') {
      modeSelection.selectMode('favorites');
      enterStudyView();
    } else if (initialMode === 'review') {
      modeSelection.selectMode('review');
      enterStudyView();
    } else if (document.querySelectorAll('input[name="deck_ids"]:checked').length > 0) {
      startDeckStudy();
    } else if (parseInt(document.getElementById('totalWordsAvailable')?.textContent || '0', 10) > 0) {
      modeSelection.selectMode('random');
      feedback.initializeProgressBar(state.wordCount);
      enterStudyView();
    }
  }

  window.addEventListener('beforeunload', () => session.endStudySession());
  window.addEventListener('pagehide', () => session.endStudySession());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountStudyPage);
} else {
  mountStudyPage();
}

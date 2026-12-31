/* Study question fetching, session orchestration, answer submission & grading */
import { iconSvg } from '../../core/icons.js';
import {
  renderDictationMode,
  renderMultipleChoice,
  renderRetypePrompt,
  renderRevealedWord,
  renderTypeMode,
  resolveAudioUrl,
} from './question-renderer.js';
import { escapeHtml } from './state.js';

const MAX_SAFE_URL_LENGTH = 1500;
const SEEN_CARDS_POST_THRESHOLD = 50;

export function createStudySession({
  state,
  config,
  audioFeedback,
  voiceRecording,
  feedback,
  curation,
  editModal,
  modeSelection,
  onReviewCompleted,
}) {
  const cardBox = document.getElementById('cardBox');
  const loadingIndicator = document.getElementById('loadingIndicator');
  const cardWordEl = document.getElementById('cardWord');
  const cardPhoneticEl = document.getElementById('cardPhonetic');
  const cardImageEl = document.getElementById('cardImage');
  const cardPartOfSpeechEl = document.getElementById('cardPartOfSpeech');
  const cardDefsEl = document.getElementById('cardDefs');
  const feedbackMsg = document.getElementById('feedbackMsg');
  const noCardMsg = document.getElementById('noCardMsg');
  const optionsArea = document.getElementById('optionsArea');
  const audioButton = document.getElementById('audioButton');
  const gradeButtons = document.getElementById('gradeButtons');

  const showLoading = () => {
    if (loadingIndicator) loadingIndicator.style.display = 'flex';
    cardBox?.classList.add('loading-state');
  };

  const hideLoading = () => {
    if (loadingIndicator) loadingIndicator.style.display = 'none';
    cardBox?.classList.remove('loading-state');
  };

  function buildNextQuestionRequest() {
    let requestData;
    if (state.currentStudyMode === 'random') {
      requestData = {
        study_mode: 'random',
        word_count: state.wordCount,
        seen_card_ids: state.seenCardIds,
        cefr_levels: modeSelection.getSelectedCefrLevels(),
      };
    } else if (state.currentStudyMode === 'review' || state.currentStudyMode === 'favorites') {
      requestData = { study_mode: state.currentStudyMode, seen_card_ids: state.seenCardIds };
    } else {
      const deckIds = Array.from(document.querySelectorAll('input[name="deck_ids"]:checked')).map((cb) => cb.value);
      requestData = { deck_ids: deckIds, seen_card_ids: state.seenCardIds };
    }

    const usePost = state.seenCardIds.length > SEEN_CARDS_POST_THRESHOLD || JSON.stringify(requestData).length > MAX_SAFE_URL_LENGTH;
    if (usePost) {
      return {
        url: config.nextUrl,
        options: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
          body: JSON.stringify(requestData),
        },
      };
    }

    const params = new URLSearchParams();
    if (requestData.study_mode) params.append('study_mode', requestData.study_mode);
    if (requestData.word_count) params.append('word_count', requestData.word_count);
    (requestData.deck_ids || []).forEach((id) => params.append('deck_ids[]', id));
    (requestData.cefr_levels || []).forEach((lvl) => params.append('cefr_levels[]', lvl));
    (requestData.seen_card_ids || []).forEach((id) => params.append('seen_card_ids[]', id));

    return {
      url: `${config.nextUrl}?${params.toString()}`,
      options: { headers: { 'X-CSRFToken': config.csrfToken } },
    };
  }

  function submitGrade(grade) {
    if (state.submittingGrade || !state.currentQuestion?.id) return;

    const q = state.currentQuestion;
    const start = state.questionStartTime;
    const correctness = state.currentAnswerCorrectness !== undefined ? state.currentAnswerCorrectness : grade >= 2;

    state.submittingGrade = true;
    state.isRevealed = false;
    showLoading();

    const responseTime = start ? (Date.now() - start) / 1000 : 0;
    fetch(config.submitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify({
        card_id: q.id,
        correct: correctness,
        response_time: responseTime,
        question_type: q.type || 'multiple_choice',
        grade,
      }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (data.success) feedback.updateProgressBar();
      })
      .catch(() => {
        window.Notify?.error('Could not save answer. Loading next card...');
      })
      .finally(() => {
        state.submittingGrade = false;
        getNextQuestion();
      });
  }

  function playCurrentAudio() {
    const q = state.currentQuestion;
    if (q?.audio_url) {
      new Audio(resolveAudioUrl(q.audio_url)).play().catch(() => {});
    } else if (q?.word && typeof window.speakText === 'function') {
      window.speakText(q.word);
    }
  }

  function submitAnswer(correct, userAnswer = null, expectedAnswer = null) {
    const q = state.currentQuestion;
    if (!q) return;

    state.currentAnswerCorrectness = correct;
    if (state.nextTimeout) {
      clearTimeout(state.nextTimeout);
      state.nextTimeout = null;
    }

    if (correct) {
      state.correctCnt++;
      audioFeedback.playCorrect();
    } else {
      state.incorrectCnt++;
      audioFeedback.playIncorrect();
    }
    feedback.updateStats();

    if (optionsArea) optionsArea.innerHTML = '';

    // Brief accessible 1-line feedback banner
    if (feedbackMsg) {
      feedbackMsg.className = `alert study-feedback show ${correct ? 'alert--success' : 'alert--danger'}`;
      feedbackMsg.innerHTML = correct
        ? `${iconSvg('check', 16)} <span>${escapeHtml(config.labels.correct_answer || 'Correct')}</span>`
        : `${iconSvg('alert', 16)} <span>${escapeHtml(config.labels.incorrect_answer || 'Incorrect')} · <strong>${escapeHtml(q.word || expectedAnswer || '')}</strong></span>`;
    }

    if ((q.type === 'type' || q.type === 'dictation') && userAnswer !== null && expectedAnswer !== null && !correct) {
      feedback.showDetailedInputFeedback(correct, userAnswer, expectedAnswer);
    }

    renderRevealedWord(cardWordEl, q);

    if (cardPhoneticEl) {
      cardPhoneticEl.textContent = q.phonetic ? `/${q.phonetic}/` : '';
      cardPhoneticEl.classList.toggle('hidden', !q.phonetic);
    }

    const cardExampleEl = document.getElementById('cardExample');
    const cardExampleTextEl = document.getElementById('cardExampleText');
    if (cardExampleEl && cardExampleTextEl) {
      cardExampleTextEl.textContent = q.example_sentence || '';
      cardExampleEl.style.display = q.example_sentence ? 'block' : 'none';
    }

    if (cardDefsEl && q.definitions) {
      cardDefsEl.innerHTML = feedback.renderStudyDefinitions(q.definitions);
      cardDefsEl.classList.add('show');
    }

    curation.revealForCard(q.id);
    editModal.showEditButton();

    if (audioButton) {
      audioButton.classList.toggle('hidden', !q.audio_url);
      audioButton.onclick = playCurrentAudio;
    }
    if (q.audio_url) setTimeout(playCurrentAudio, 350);

    // Require retype on wrong typing/dictation
    if ((q.type === 'type' || q.type === 'dictation') && !correct) {
      state.isRevealed = false;
      renderRetypePrompt({
        optionsArea,
        expectedAnswer,
        config,
        audioFeedback,
        onComplete: () => submitGrade(0),
      });
      return;
    }

    // Optional auto-advance on correct
    const skipToggle = document.getElementById('skipFeedbackToggle');
    if (skipToggle?.checked && correct) {
      state.isRevealed = true;
      state.nextTimeout = setTimeout(() => submitGrade(3), 1000);
      return;
    }

    state.isRevealed = true;
    gradeButtons?.classList.add('show');
  }

  function renderQuestion(q) {
    hideLoading();
    if (voiceRecording.isRecording()) voiceRecording.stopRecording();

    state.currentQuestion = q;
    state.questionStartTime = Date.now();
    state.submittingGrade = false;
    state.currentAnswerCorrectness = undefined;
    state.isRevealed = false;

    if (state.nextTimeout) {
      clearTimeout(state.nextTimeout);
      state.nextTimeout = null;
    }

    noCardMsg?.classList.remove('show');
    if (feedbackMsg) {
      feedbackMsg.className = 'alert study-feedback';
      feedbackMsg.innerHTML = '';
    }
    feedback.hideDetailedInputFeedback();
    if (cardWordEl) {
      cardWordEl.innerHTML = '';
      cardWordEl.classList.remove('hidden', 'study-word--prompt');
    }
    cardPhoneticEl?.classList.add('hidden');
    cardDefsEl?.classList.remove('show');
    if (cardDefsEl) cardDefsEl.innerHTML = '';
    gradeButtons?.classList.remove('show');

    const cardExampleEl = document.getElementById('cardExample');
    if (cardExampleEl) cardExampleEl.style.display = 'none';
    audioButton?.classList.add('hidden');

    voiceRecording.clearRecording();
    curation.resetButtons();

    if (cardImageEl) {
      if (q.image_url) {
        cardImageEl.src = q.image_url;
        cardImageEl.alt = q.word || '';
        cardImageEl.classList.remove('hidden');
      } else {
        cardImageEl.classList.add('hidden');
      }
    }

    if (optionsArea) optionsArea.innerHTML = '';
    feedback.displayCefrLevel(q.cefr_level);
    if (cardPartOfSpeechEl) cardPartOfSpeechEl.textContent = q.part_of_speech || '';

    if (q.type === 'mc') {
      renderMultipleChoice({ q, cardWordEl, optionsArea, onSubmit: submitAnswer });
    } else if (q.type === 'dictation') {
      renderDictationMode({ q, cardWordEl, cardPhoneticEl, optionsArea, config, onSubmit: submitAnswer });
    } else {
      renderTypeMode({ q, cardDefsEl, optionsArea, config, feedback, onSubmit: submitAnswer });
    }
  }

  function getNextQuestion() {
    if (state.currentStudyMode === 'random' && state.seenCardIds.length > 150) {
      state.seenCardIds = [];
    }
    const { url, options } = buildNextQuestionRequest();

    fetch(url, options)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (data.done) {
          hideLoading();
          if (state.currentStudyMode === 'review') {
            if (data.session_completed) {
              onReviewCompleted?.();
              return;
            }
            state.seenCardIds = [];
            getNextQuestion();
            return;
          }
          if (state.currentStudyMode === 'decks' && state.seenCardIds.length > 0) {
            state.seenCardIds = [];
            getNextQuestion();
            return;
          }
          noCardMsg?.classList.add('show');
          return;
        }
        if (data.question?.id) state.seenCardIds.push(data.question.id);
        renderQuestion(data.question);
      })
      .catch(() => {
        hideLoading();
        window.Notify?.error('Could not load next card.');
      });
  }

  function endStudySession() {
    fetch('/api/study/end-session/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
    }).catch(() => {});
  }

  document.querySelectorAll('.grade-btn').forEach((btn) => {
    btn.addEventListener('click', () => submitGrade(parseInt(btn.dataset.grade, 10)));
  });

  return { getNextQuestion, endStudySession, submitGrade, playCurrentAudio };
}

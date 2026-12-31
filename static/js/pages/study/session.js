/* Study question fetching, session orchestration, answer submission & grading */
import {
  renderDictationMode,
  renderMultipleChoice,
  renderRetypePrompt,
  renderRevealedWord,
  renderTypeMode,
  resolveAudioUrl,
} from './question-renderer.js';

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
  const studyArea = document.getElementById('studyArea');
  const cardBox = document.getElementById('cardBox');
  const loadingIndicator = document.getElementById('loadingIndicator');
  const cardWordEl = document.getElementById('cardWord');
  const cardPhoneticEl = document.getElementById('cardPhonetic');
  const cardImageEl = document.getElementById('cardImage');
  const cardPartOfSpeechEl = document.getElementById('cardPartOfSpeech');
  const metadataSeparatorEl = document.querySelector('.metadata-separator');
  const cardDefsEl = document.getElementById('cardDefs');
  const answerArea = document.getElementById('answerSection');
  const feedbackMsg = document.getElementById('feedbackMsg');
  const noCardMsg = document.getElementById('noCardMsg');
  const optionsArea = document.getElementById('optionsArea') || answerArea;
  const audioButton = document.getElementById('audioButton');

  const showLoadingState = () => {
    if (loadingIndicator) loadingIndicator.style.display = 'flex';
    cardBox?.classList.add('loading-state');
  };

  const hideLoadingState = () => {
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
      const selectedDeckIds = Array.from(document.querySelectorAll('input[name="deck_ids"]:checked')).map(
        (cb) => cb.value,
      );
      requestData = { deck_ids: selectedDeckIds, seen_card_ids: state.seenCardIds };
    }

    const estimatedParams = Object.keys(requestData).reduce((acc, key) => {
      if (key === 'seen_card_ids') return acc + requestData[key].length * 24;
      if (key === 'deck_ids') return acc + requestData[key].length * 15;
      return acc + 30;
    }, 0);

    const usePost =
      config.nextUrl.length + estimatedParams > MAX_SAFE_URL_LENGTH ||
      state.seenCardIds.length > SEEN_CARDS_POST_THRESHOLD;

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

    const questionToSubmit = state.currentQuestion;
    const answeredStart = state.questionStartTime;
    const answerCorrectness =
      state.currentAnswerCorrectness !== undefined ? state.currentAnswerCorrectness : grade >= 2;

    state.submittingGrade = true;
    showLoadingState();
    getNextQuestion();

    const responseTime = answeredStart ? (Date.now() - answeredStart) / 1000 : 0;

    fetch(config.submitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify({
        card_id: questionToSubmit.id,
        correct: answerCorrectness,
        response_time: responseTime,
        question_type: questionToSubmit.type || 'multiple_choice',
        grade,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) feedback.updateProgressBar();
        else console.error('Grade submission failed:', data.error || 'Unknown error');
      })
      .catch((error) => console.error('Error submitting grade:', error))
      .finally(() => { state.submittingGrade = false; });
  }

  function hideQuestionInputs(type) {
    if (type === 'mc') {
      optionsArea?.querySelectorAll('.option-btn').forEach((btn) => {
        btn.classList.add('hidden');
        btn.style.display = 'none';
      });
    } else if (type === 'dictation') {
      const hero = optionsArea?.querySelector('.dictation-hero-container');
      if (hero) hero.style.display = 'none';
      if (optionsArea) {
        optionsArea.style.minHeight = '0';
        optionsArea.style.display = 'none';
      }
    } else {
      const inputRow = optionsArea?.querySelector('.input-row');
      if (inputRow) {
        inputRow.classList.add('hidden');
        inputRow.style.cssText = 'display: none; visibility: hidden; opacity: 0; height: 0; overflow: hidden;';
      }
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

    if (correct) audioFeedback.playCorrect();
    else audioFeedback.playIncorrect();

    hideQuestionInputs(q.type);

    if (correct) state.correctCnt++;
    else state.incorrectCnt++;
    feedback.updateStats();

    if ((q.type === 'type' || q.type === 'dictation') && userAnswer !== null && expectedAnswer !== null && !correct) {
      feedback.showDetailedInputFeedback(correct, userAnswer, expectedAnswer);
    }

    if (feedbackMsg) {
      feedbackMsg.textContent = '';
      feedbackMsg.className = 'feedback-message';
    }
    cardBox?.classList.remove('flashcard-correct', 'flashcard-incorrect');
    cardBox?.classList.add(correct ? 'flashcard-correct' : 'flashcard-incorrect');

    renderRevealedWord(cardWordEl, q);

    if (cardPhoneticEl && q.phonetic) {
      cardPhoneticEl.textContent = `/${q.phonetic}/`;
      cardPhoneticEl.style.display = 'block';
    }
    feedback.showCefrLevelAfterAnswer();

    const cardExampleEl = document.getElementById('cardExample');
    const cardExampleTextEl = document.getElementById('cardExampleText');
    if (cardExampleEl && cardExampleTextEl && q.example_sentence) {
      cardExampleTextEl.textContent = q.example_sentence;
      cardExampleEl.style.display = 'block';
    } else if (cardExampleEl) {
      cardExampleEl.style.display = 'none';
    }

    curation.revealForCard(q.id);
    editModal.showEditButton();

    if (cardDefsEl && q.definitions) {
      cardDefsEl.innerHTML = feedback.renderStudyDefinitions(q.definitions);
      cardDefsEl.className = 'card-definitions show';
    }

    if (audioButton && q.audio_url) {
      audioButton.style.display = 'flex';
      audioButton.onclick = () => new Audio(resolveAudioUrl(q.audio_url)).play().catch(() => {});
    }

    const recordingControls = document.querySelector('.recording-controls');
    if (recordingControls) {
      recordingControls.style.display = 'flex';
      voiceRecording.clearRecording();
    }

    if (q.audio_url) {
      setTimeout(() => new Audio(resolveAudioUrl(q.audio_url)).play().catch(() => {}), 500);
    }

    if ((q.type === 'type' || q.type === 'dictation') && !correct) {
      renderRetypePrompt({
        optionsArea,
        expectedAnswer,
        config,
        feedback,
        audioFeedback,
        onComplete: () => submitGrade(0),
      });
      return;
    }

    const skipFeedbackToggle = document.getElementById('skipFeedbackToggle');
    if (skipFeedbackToggle?.checked && correct) {
      setTimeout(() => submitGrade(3), 1200);
      return;
    }

    const gradeButtons = document.getElementById('gradeButtons');
    if (gradeButtons) {
      gradeButtons.classList.remove('hidden');
      gradeButtons.classList.add('show', 'grade-buttons');
      gradeButtons.style.display = 'grid';
      gradeButtons.style.visibility = 'visible';
    }

    document.querySelectorAll('.grade-btn').forEach((btn) => {
      if (!btn.hasAttribute('data-listener-attached')) {
        btn.setAttribute('data-listener-attached', 'true');
        btn.addEventListener('click', () => submitGrade(parseInt(btn.dataset.grade, 10)));
      }
    });
  }

  function renderQuestion(q) {
    hideLoadingState();
    if (voiceRecording.isRecording()) voiceRecording.stopRecording();

    cardBox?.classList.remove('flashcard-correct', 'flashcard-incorrect', 'dictation-layout');
    state.currentQuestion = q;
    state.questionStartTime = Date.now();
    state.submittingGrade = false;
    state.currentAnswerCorrectness = undefined;

    if (state.nextTimeout) {
      clearTimeout(state.nextTimeout);
      state.nextTimeout = null;
    }

    if (feedbackMsg) feedbackMsg.className = 'feedback-message';
    feedback.hideDetailedInputFeedback();
    if (cardWordEl) {
      cardWordEl.innerHTML = '';
      cardWordEl.style.display = '';
    }
    if (cardPhoneticEl) cardPhoneticEl.style.display = 'none';
    if (cardDefsEl) cardDefsEl.className = 'card-definitions';

    const gradeButtons = document.getElementById('gradeButtons');
    if (gradeButtons) {
      gradeButtons.className = 'grade-buttons';
      gradeButtons.style.display = '';
      gradeButtons.style.visibility = '';
    }

    const cardExampleEl = document.getElementById('cardExample');
    if (cardExampleEl) cardExampleEl.style.display = 'none';
    if (audioButton) audioButton.style.display = 'none';

    const recordingControls = document.querySelector('.recording-controls');
    if (recordingControls) recordingControls.style.display = 'none';
    voiceRecording.clearRecording();

    curation.resetButtons();
    editModal.hideEditButton();
    document.getElementById('tempAudioContainer')?.remove();

    if (cardImageEl) {
      if (q.image_url) {
        cardImageEl.src = q.image_url;
        cardImageEl.style.display = 'block';
      } else {
        cardImageEl.style.display = 'none';
      }
    }

    if (optionsArea) {
      optionsArea.innerHTML = '';
      optionsArea.style.display = '';
      optionsArea.style.minHeight = '';
    }

    feedback.displayCefrLevel(q.cefr_level);

    if (cardPartOfSpeechEl) {
      const hasPos = Boolean(q.part_of_speech);
      cardPartOfSpeechEl.textContent = q.part_of_speech || '';
      cardPartOfSpeechEl.style.display = hasPos ? '' : 'none';
      if (metadataSeparatorEl) metadataSeparatorEl.style.display = hasPos ? '' : 'none';
    }

    if (q.type === 'mc') {
      renderMultipleChoice({ q, cardWordEl, optionsArea, config, onSubmit: submitAnswer });
    } else if (q.type === 'dictation') {
      renderDictationMode({ q, cardBox, cardWordEl, cardPhoneticEl, optionsArea, config, onSubmit: submitAnswer });
    } else {
      renderTypeMode({ q, cardDefsEl, optionsArea, config, feedback, onSubmit: submitAnswer });
    }

    if (answerArea) answerArea.className = 'answer-section active';
    if (q.type === 'mc' && cardDefsEl) cardDefsEl.className = 'card-definitions';
  }

  function getNextQuestion() {
    if (state.currentStudyMode === 'random' && state.seenCardIds.length > 150) {
      state.seenCardIds = [];
    }

    const { url, options } = buildNextQuestionRequest();

    fetch(url, options)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}: ${r.statusText}`);
        return r.json();
      })
      .then((data) => {
        if (data.done) {
          hideLoadingState();
          if (state.currentStudyMode === 'review') {
            if (data.session_completed) {
              onReviewCompleted?.();
              return;
            }
            state.seenCardIds = [];
            getNextQuestion();
            return;
          }
          if (state.currentStudyMode === 'decks') {
            state.seenCardIds = [];
            getNextQuestion();
            return;
          }
          if (noCardMsg) noCardMsg.className = 'no-cards-message show';
          if (studyArea) studyArea.className = 'study-area';
          return;
        }

        if (data.question?.id) state.seenCardIds.push(data.question.id);
        renderQuestion(data.question);
      })
      .catch((error) => {
        console.error('Error fetching next question:', error);
        hideLoadingState();
        const errorMsg = document.createElement('div');
        errorMsg.className = 'alert alert-danger mt-3';
        errorMsg.innerHTML = `
          <strong>Error loading next question:</strong> ${error.message}<br>
          <small>This might be due to a network issue or server problem. Please try refreshing the page.</small>
        `;
        const studyContainer = document.querySelector('.study-container');
        if (studyContainer) {
          studyContainer.insertBefore(errorMsg, studyContainer.firstChild);
          setTimeout(() => errorMsg.remove(), 10000);
        }
      });
  }

  function endStudySession() {
    fetch('/api/study/end-session/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
    }).catch(() => {});
  }

  return { getNextQuestion, endStudySession };
}

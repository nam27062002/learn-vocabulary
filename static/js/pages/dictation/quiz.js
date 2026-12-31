/* Dictation comprehension quiz modal controller */

const CHOICE_IDS = { a: 'choiceA', b: 'choiceB', c: 'choiceC', d: 'choiceD' };

function escHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function initDictationQuiz(config) {
  const quizModal = document.getElementById('quizModal');
  if (!quizModal) return;

  const quizScreenLoading = document.getElementById('quizScreenLoading');
  const quizScreenQuestions = document.getElementById('quizScreenQuestions');
  const quizScreenResults = document.getElementById('quizScreenResults');
  const quizProgressFill = document.getElementById('quizProgressFill');
  const quizProgressLabel = document.getElementById('quizProgressLabel');
  const quizQuestionText = document.getElementById('quizQuestionText');
  const quizBtnPrev = document.getElementById('quizBtnPrev');
  const quizBtnNext = document.getElementById('quizBtnNext');
  const quizBtnSubmit = document.getElementById('quizBtnSubmit');
  const quizScoreCircle = document.getElementById('quizScoreCircle');
  const quizScoreText = document.getElementById('quizScoreText');
  const quizScoreLabel = document.getElementById('quizScoreLabel');
  const quizResultsList = document.getElementById('quizResultsList');

  let quizId = null;
  let quizQuestions = [];
  let quizAnswers = {};
  let quizCurrentIdx = 0;

  function showScreen(name) {
    quizScreenLoading.classList.toggle('hidden', name !== 'loading');
    quizScreenQuestions.classList.toggle('hidden', name !== 'questions');
    quizScreenResults.classList.toggle('hidden', name !== 'results');
  }

  function closeModal() {
    quizModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function renderQuestion(idx) {
    const q = quizQuestions[idx];
    const total = quizQuestions.length;

    quizProgressFill.style.width = `${Math.round(((idx + 1) / total) * 100)}%`;
    quizProgressLabel.textContent = `Question ${idx + 1} / ${total}`;
    quizQuestionText.textContent = q.question_text;

    const choiceMap = { a: q.choice_a, b: q.choice_b, c: q.choice_c, d: q.choice_d };
    for (const [letter, elId] of Object.entries(CHOICE_IDS)) {
      const el = document.getElementById(elId);
      el.querySelector('.quiz-choice-text').textContent = choiceMap[letter];
      el.classList.remove('selected');
      el.querySelector('input').checked = false;
    }

    const saved = quizAnswers[q.order];
    if (saved) {
      const el = document.getElementById(CHOICE_IDS[saved]);
      if (el) {
        el.classList.add('selected');
        el.querySelector('input').checked = true;
      }
    }

    quizBtnPrev.disabled = idx === 0;
    const isLast = idx === total - 1;
    quizBtnNext.classList.toggle('hidden', isLast);
    quizBtnSubmit.classList.toggle('hidden', !isLast);
  }

  function getSelectedAnswer() {
    for (const [letter, elId] of Object.entries(CHOICE_IDS)) {
      if (document.getElementById(elId).querySelector('input').checked) return letter;
    }
    return null;
  }

  function saveCurrentAnswer() {
    const q = quizQuestions[quizCurrentIdx];
    const ans = getSelectedAnswer();
    if (q && ans) quizAnswers[q.order] = ans;
  }

  async function fetchQuestions() {
    try {
      const resp = await fetch(config.quizGenerateUrl, {
        method: 'POST',
        headers: { 'X-CSRFToken': config.csrfToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        alert(err.error || 'Failed to generate quiz. Please try again.');
        closeModal();
        return;
      }
      const data = await resp.json();
      quizId = data.quiz_id;
      quizQuestions = data.questions;
      quizAnswers = {};
      quizCurrentIdx = 0;
      showScreen('questions');
      renderQuestion(0);
    } catch {
      alert('Could not connect to the quiz service.');
      closeModal();
    }
  }

  function openModal() {
    quizModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    quizAnswers = {};
    quizCurrentIdx = 0;
    showScreen('loading');
    fetchQuestions();
  }

  function showResults(data) {
    showScreen('results');
    const pct = Math.round(data.score * 100);
    quizScoreText.textContent = `${pct}%`;
    quizScoreCircle.className = `quiz-score-circle ${pct >= 70 ? 'score-high' : pct >= 40 ? 'score-mid' : 'score-low'}`;
    quizScoreLabel.textContent = `${data.correct_count} / ${data.total} correct`;

    quizResultsList.innerHTML = '';
    for (const r of data.results) {
      const q = quizQuestions[r.order - 1];
      const item = document.createElement('div');
      item.className = `quiz-result-item ${r.correct ? 'correct' : 'wrong'}`;
      const choiceMap = { a: q.choice_a, b: q.choice_b, c: q.choice_c, d: q.choice_d };
      const correctText = choiceMap[r.correct_choice];
      const userText = r.user_choice ? choiceMap[r.user_choice] : '(no answer)';
      item.innerHTML = `
        <div class="quiz-result-icon">${r.correct ? '✓' : '✗'}</div>
        <div class="quiz-result-detail">
          <div class="quiz-result-q">Q${r.order}. ${escHtml(q.question_text)}</div>
          <div class="quiz-result-ans">
            ${r.correct
              ? `<strong>${r.correct_choice.toUpperCase()}. ${escHtml(correctText)}</strong>`
              : `Your answer: ${r.user_choice ? `${r.user_choice.toUpperCase()}. ${escHtml(userText)}` : '(none)'}
                 &nbsp;·&nbsp; Correct: <strong>${r.correct_choice.toUpperCase()}. ${escHtml(correctText)}</strong>`}
          </div>
        </div>`;
      quizResultsList.appendChild(item);
    }
  }

  async function submitQuiz() {
    saveCurrentAnswer();
    const unanswered = quizQuestions.filter((q) => !quizAnswers[q.order]);
    if (unanswered.length && !confirm(`You have ${unanswered.length} unanswered question(s). Submit anyway?`)) {
      return;
    }
    try {
      const resp = await fetch(`${config.quizSubmitUrl}${quizId}/`, {
        method: 'POST',
        headers: { 'X-CSRFToken': config.csrfToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: quizAnswers }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        alert(err.error || 'Failed to submit quiz.');
        return;
      }
      showResults(await resp.json());
    } catch {
      alert('Failed to submit quiz.');
    }
  }

  document.getElementById('btnOpenQuiz')?.addEventListener('click', openModal);
  document.getElementById('quizModalClose')?.addEventListener('click', closeModal);
  document.getElementById('quizBtnCloseResults')?.addEventListener('click', closeModal);
  document.getElementById('quizBtnRetake')?.addEventListener('click', () => {
    quizAnswers = {};
    quizCurrentIdx = 0;
    showScreen('questions');
    renderQuestion(0);
  });

  quizBtnPrev?.addEventListener('click', () => {
    saveCurrentAnswer();
    quizCurrentIdx--;
    renderQuestion(quizCurrentIdx);
  });
  quizBtnNext?.addEventListener('click', () => {
    saveCurrentAnswer();
    quizCurrentIdx++;
    renderQuestion(quizCurrentIdx);
  });
  quizBtnSubmit?.addEventListener('click', submitQuiz);

  for (const elId of Object.values(CHOICE_IDS)) {
    document.getElementById(elId)?.addEventListener('click', () => {
      document.querySelectorAll('.quiz-choice').forEach((el) => el.classList.remove('selected'));
      const el = document.getElementById(elId);
      el.classList.add('selected');
      el.querySelector('input').checked = true;
    });
  }

  document.addEventListener('keydown', (e) => {
    if (quizModal.classList.contains('hidden') || quizScreenQuestions.classList.contains('hidden')) return;
    const key = e.key.toLowerCase();
    if (['a', 'b', 'c', 'd'].includes(key)) {
      e.preventDefault();
      document.getElementById(CHOICE_IDS[key]).click();
    } else if ((e.key === 'ArrowRight' || e.key === 'Enter') && !quizBtnNext.classList.contains('hidden')) {
      e.preventDefault();
      quizBtnNext.click();
    } else if (e.key === 'Enter' && !quizBtnSubmit.classList.contains('hidden')) {
      e.preventDefault();
      quizBtnSubmit.click();
    } else if (e.key === 'ArrowLeft' && !quizBtnPrev.disabled) {
      e.preventDefault();
      quizBtnPrev.click();
    } else if (e.key === 'Escape') {
      closeModal();
    }
  });

  quizModal.addEventListener('click', (e) => {
    if (e.target === quizModal) closeModal();
  });
}

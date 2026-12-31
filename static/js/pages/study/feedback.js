/* Study progress bar, CEFR badge, stats, definitions & letter-by-letter spelling feedback */
import { escapeHtml, getCefrLevelInfo } from './state.js';

export function createStudyFeedback({ state, config }) {
  const cardBox = document.getElementById('cardBox');
  const cardCefrLevelEl = document.getElementById('cardCefrLevel');
  const statsInfo = document.getElementById('statsInfo');
  const progressContainer = document.getElementById('progressContainer');
  const progressText = document.getElementById('progressText');
  const progressPercentage = document.getElementById('progressPercentage');
  const progressBarFill = document.getElementById('progressBarFill');

  function displayCefrLevel(level) {
    if (!cardCefrLevelEl) return;
    if (level) {
      const info = getCefrLevelInfo(level);
      cardCefrLevelEl.innerHTML = `
        <div class="cefr-level-badge" style="background-color: ${info.color};" title="CEFR Level: ${info.description}">
          ${info.level}
        </div>
      `;
      cardCefrLevelEl.style.display = 'inline-flex';
    } else {
      cardCefrLevelEl.innerHTML = '';
      cardCefrLevelEl.style.display = 'none';
    }
  }

  function showCefrLevelAfterAnswer() {
    if (cardCefrLevelEl) cardCefrLevelEl.style.display = 'block';
  }

  function updateProgressDisplay() {
    if (!progressText || !progressPercentage || !progressBarFill) return;
    const pct = state.totalQuestions > 0 ? Math.round((state.answeredQuestions / state.totalQuestions) * 100) : 0;
    const str = state.totalQuestions > 0 ? `${state.answeredQuestions}/${state.totalQuestions}` : '0/0';
    progressText.textContent = `Progress: ${str}`;
    progressPercentage.textContent = `${pct}%`;
    progressBarFill.style.width = `${pct}%`;

    if (pct >= 100) {
      progressBarFill.style.background = 'linear-gradient(90deg, #10b981, #059669)';
      setTimeout(() => {
        if (progressBarFill) {
          progressBarFill.style.background = 'linear-gradient(90deg, var(--primary-color), #8b5cf6)';
        }
      }, 2000);
    }
  }

  function initializeProgressBar(total) {
    state.totalQuestions = total;
    state.answeredQuestions = 0;
    if (progressContainer && total > 0) {
      progressContainer.style.display = 'block';
      updateProgressDisplay();
    } else if (progressContainer) {
      progressContainer.style.display = 'none';
    }
  }

  function updateProgressBar() {
    state.answeredQuestions++;
    updateProgressDisplay();
  }

  function resetProgressBar() {
    if (progressContainer) progressContainer.style.display = 'none';
    state.totalQuestions = 0;
    state.answeredQuestions = 0;
  }

  function updateStats() {
    if (!statsInfo) return;
    const correctLabel = config.labels.correct || 'Correct';
    const incorrectLabel = config.labels.incorrect || 'Incorrect';
    statsInfo.innerHTML = `
      <span class="study-stat study-stat-correct">${escapeHtml(correctLabel)}: <strong>${state.correctCnt}</strong></span>
      <span class="study-stat-divider">|</span>
      <span class="study-stat study-stat-incorrect">${escapeHtml(incorrectLabel)}: <strong>${state.incorrectCnt}</strong></span>
    `;
  }

  function scrollStudyCardIntoView() {
    if (!cardBox) return;
    requestAnimationFrame(() => {
      const rect = cardBox.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      if (rect.top >= 0 && rect.top < vh) return;
      cardBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function renderStudyDefinitions(definitions) {
    if (!Array.isArray(definitions) || definitions.length === 0) return '';
    return definitions
      .map((def) => {
        const items = [];
        if (def.english_definition) {
          items.push(`
            <div class="definition-item english">
              <span class="definition-item-label">${escapeHtml(config.labels.english_label || 'English')}</span>
              <span class="definition-item-value">${escapeHtml(def.english_definition)}</span>
            </div>
          `);
        }
        if (def.vietnamese_definition) {
          items.push(`
            <div class="definition-item vietnamese">
              <span class="definition-item-label">${escapeHtml(config.labels.vietnamese_label || 'Vietnamese')}</span>
              <span class="definition-item-value">${escapeHtml(def.vietnamese_definition)}</span>
            </div>
          `);
        }
        return items.length ? `<div class="study-definition-card">${items.join('')}</div>` : '';
      })
      .filter(Boolean)
      .join('');
  }

  function hideDetailedInputFeedback() {
    const feedbackArea = document.getElementById('detailedFeedbackArea');
    if (feedbackArea) {
      feedbackArea.classList.remove('show');
      feedbackArea.style.display = 'none';
      feedbackArea.innerHTML = '';
    }
    cardBox?.classList.remove('has-detailed-feedback', 'dictation-feedback-state');
    document.querySelector('.detailed-input-feedback')?.remove();
  }

  function generateLetterComparison(userAnswer, expectedAnswer) {
    const userChars = Array.from(userAnswer || '');
    const expectedChars = Array.from(expectedAnswer || '');
    const maxLen = Math.max(userChars.length, expectedChars.length);
    const stats = { correct: 0, wrong: 0, missing: 0, extra: 0 };
    const displayChar = (ch) => (!ch || ch === ' ' ? '&middot;' : escapeHtml(ch));
    const readable = (ch) => (!ch ? 'blank' : ch === ' ' ? 'space' : ch);

    let html = '';
    for (let i = 0; i < maxLen; i++) {
      const u = userChars[i] || '';
      const e = expectedChars[i] || '';
      let cls = '';
      let shown = '';
      let tip = '';

      if (i >= userChars.length) {
        cls = 'detailed-char-missing';
        shown = displayChar(e);
        tip = `Missing: "${readable(e)}"`;
        stats.missing++;
      } else if (i >= expectedChars.length) {
        cls = 'detailed-char-extra';
        shown = displayChar(u);
        tip = `Extra: "${readable(u)}"`;
        stats.extra++;
      } else if (u.toLowerCase() === e.toLowerCase()) {
        cls = 'detailed-char-correct';
        shown = displayChar(u);
        tip = `Correct: "${readable(u)}"`;
        stats.correct++;
      } else {
        cls = 'detailed-char-wrong';
        shown = displayChar(u);
        tip = `Incorrect: "${readable(u)}" should be "${readable(e)}"`;
        stats.wrong++;
      }
      html += `<span class="detailed-char-comparison ${cls}" title="${escapeHtml(tip)}">${shown}</span>`;
    }
    return { html, stats };
  }

  function showDetailedInputFeedback(correct, userAnswer, expectedAnswer) {
    if (correct) return;
    const feedbackArea = document.getElementById('detailedFeedbackArea');
    const answerSection = document.getElementById('answerSection');
    const optionsArea = document.getElementById('optionsArea');
    if (!feedbackArea || !answerSection) return;

    hideDetailedInputFeedback();
    const submitted = (userAnswer || '').trim();
    const expected = (expectedAnswer || '').trim();
    const comparison = generateLetterComparison(submitted, expected);
    const issueCount = comparison.stats.wrong + comparison.stats.missing + comparison.stats.extra;
    const issueLabel = issueCount === 1 ? '1 issue to fix' : `${issueCount} issues to fix`;
    const modeLabel =
      state.currentQuestion?.type === 'dictation'
        ? config.labels.listen_and_type || 'Listen and type'
        : 'Type from definition';

    const makeSummary = (type, count, label, note) => `
      <span class="detailed-summary-item ${type}">
        <span class="detailed-summary-label">${escapeHtml(label)}</span>
        <strong>${count}</strong>
        <span class="detailed-summary-note">${escapeHtml(note)}</span>
      </span>
    `;

    feedbackArea.innerHTML = `
      <div class="detailed-feedback-content">
        <div class="detailed-feedback-panel-header">
          <div class="detailed-feedback-heading">
            <span class="detailed-feedback-kicker">Spelling Feedback</span>
            <p class="detailed-feedback-title">See exactly where the answer broke, then retype the full word.</p>
          </div>
          <div class="detailed-feedback-meta">
            <span class="detailed-feedback-mode">${escapeHtml(modeLabel)}</span>
            <span class="detailed-feedback-caption">${issueCount > 0 ? issueLabel : 'Check the full spelling before continuing.'}</span>
          </div>
        </div>
        <div class="detailed-feedback-summary">
          ${makeSummary('correct', comparison.stats.correct, config.labels.correct || 'Correct', 'Matched')}
          ${makeSummary('incorrect', comparison.stats.wrong, config.labels.incorrect || 'Incorrect', 'Wrong spot')}
          ${makeSummary('missing', comparison.stats.missing, 'Missing', 'Need add')}
          ${makeSummary('extra', comparison.stats.extra, 'Extra', 'Remove')}
        </div>
        <div class="detailed-feedback-main">
          <div class="detailed-answer-section">
            <div class="detailed-answer-box detailed-answer-box-user">
              <span class="detailed-answer-label">You typed</span>
              <span class="detailed-user-answer">${escapeHtml(submitted || 'No answer')}</span>
            </div>
            <div class="detailed-answer-box detailed-answer-box-expected">
              <span class="detailed-answer-label">Correct word</span>
              <span class="detailed-expected-answer">${escapeHtml(expected || '—')}</span>
            </div>
          </div>
          <div class="detailed-letter-comparison">
            <div class="detailed-comparison-header">
              <span class="detailed-comparison-label">Letter by letter</span>
              <span class="detailed-comparison-caption">Green = correct, orange = wrong, purple = missing, gray = extra.</span>
            </div>
            <div class="detailed-comparison-display">${comparison.html}</div>
          </div>
        </div>
        <div class="detailed-feedback-legend">
          <span class="detailed-legend-item correct"><span class="detailed-legend-swatch"></span>Match</span>
          <span class="detailed-legend-item incorrect"><span class="detailed-legend-swatch"></span>Wrong letter</span>
          <span class="detailed-legend-item missing"><span class="detailed-legend-swatch"></span>Missing letter</span>
          <span class="detailed-legend-item extra"><span class="detailed-legend-swatch"></span>Extra letter</span>
        </div>
      </div>
    `;

    if (optionsArea && feedbackArea.parentNode === answerSection) {
      answerSection.insertBefore(feedbackArea, optionsArea);
    }

    const expanded = state.currentQuestion?.type === 'dictation' || state.currentQuestion?.type === 'type';
    cardBox?.classList.add('has-detailed-feedback');
    cardBox?.classList.toggle('dictation-feedback-state', expanded);
    feedbackArea.style.display = 'block';
    feedbackArea.classList.add('show');
    scrollStudyCardIntoView();
  }

  return {
    displayCefrLevel,
    showCefrLevelAfterAnswer,
    initializeProgressBar,
    updateProgressBar,
    resetProgressBar,
    updateStats,
    scrollStudyCardIntoView,
    renderStudyDefinitions,
    hideDetailedInputFeedback,
    showDetailedInputFeedback,
  };
}

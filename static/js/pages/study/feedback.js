/* Study progress bar, CEFR tag, definitions, and concise collapsible spelling diff */
import { escapeHtml, getCefrLevelInfo } from './state.js';

export function createStudyFeedback({ state, config }) {
  const cardCefrLevelEl = document.getElementById('cardCefrLevel');
  const statsInfo = document.getElementById('statsInfo');
  const progressText = document.getElementById('progressText');
  const progressBarFill = document.getElementById('progressBarFill');

  function displayCefrLevel(level) {
    if (!cardCefrLevelEl) return;
    if (level) {
      const info = getCefrLevelInfo(level);
      cardCefrLevelEl.textContent = info.level;
      cardCefrLevelEl.title = `CEFR ${info.level}: ${info.description}`;
      cardCefrLevelEl.classList.remove('hidden');
    } else {
      cardCefrLevelEl.textContent = '';
      cardCefrLevelEl.classList.add('hidden');
    }
  }

  function updateProgressDisplay() {
    const total = state.totalQuestions;
    const answered = state.answeredQuestions;
    const pct = total > 0 ? Math.min(100, Math.round((answered / total) * 100)) : 0;
    if (progressText) {
      progressText.textContent = total > 0 ? `${answered} / ${total}` : `${answered} done`;
    }
    if (progressBarFill) {
      progressBarFill.style.width = `${pct}%`;
    }
  }

  function initializeProgressBar(total) {
    state.totalQuestions = total || 0;
    state.answeredQuestions = 0;
    updateProgressDisplay();
  }

  function updateProgressBar() {
    state.answeredQuestions++;
    updateProgressDisplay();
  }

  function resetProgressBar() {
    state.totalQuestions = 0;
    state.answeredQuestions = 0;
    updateProgressDisplay();
  }

  function updateStats() {
    if (!statsInfo) return;
    const ok = config.labels.correct || 'Correct';
    const no = config.labels.incorrect || 'Incorrect';
    statsInfo.textContent = `${ok}: ${state.correctCnt} · ${no}: ${state.incorrectCnt}`;
  }

  function renderStudyDefinitions(definitions) {
    if (!Array.isArray(definitions) || definitions.length === 0) return '';
    return definitions
      .map((def) => {
        const parts = [];
        if (def.english_definition) {
          parts.push(`<p class="study-def__en">${escapeHtml(def.english_definition)}</p>`);
        }
        if (def.vietnamese_definition) {
          parts.push(`<p class="study-def__vi">${escapeHtml(def.vietnamese_definition)}</p>`);
        }
        return parts.length ? `<div class="study-def">${parts.join('')}</div>` : '';
      })
      .filter(Boolean)
      .join('');
  }

  function hideDetailedInputFeedback() {
    const el = document.getElementById('detailedFeedbackArea');
    if (el) {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
  }

  function showDetailedInputFeedback(correct, userAnswer, expectedAnswer) {
    if (correct) return;
    const feedbackArea = document.getElementById('detailedFeedbackArea');
    if (!feedbackArea) return;

    const uChars = Array.from((userAnswer || '').trim());
    const eChars = Array.from((expectedAnswer || '').trim());
    const maxLen = Math.max(uChars.length, eChars.length);

    let tiles = '';
    for (let i = 0; i < maxLen; i++) {
      const u = uChars[i] || '';
      const e = eChars[i] || '';
      if (i >= uChars.length) {
        tiles += `<span class="diff-char diff-char--missing" title="Missing">${escapeHtml(e)}</span>`;
      } else if (i >= eChars.length) {
        tiles += `<span class="diff-char diff-char--extra" title="Extra">${escapeHtml(u)}</span>`;
      } else if (u.toLowerCase() === e.toLowerCase()) {
        tiles += `<span class="diff-char diff-char--correct">${escapeHtml(u)}</span>`;
      } else {
        tiles += `<span class="diff-char diff-char--wrong" title="Expected ${escapeHtml(e)}">${escapeHtml(u)}</span>`;
      }
    }

    feedbackArea.innerHTML = `
      <details class="spelling-diff">
        <summary>Spelling diff (you typed "${escapeHtml((userAnswer || '').trim() || '—')}")</summary>
        <div class="spelling-diff__body">
          <div class="text-xs text-muted">Correct: <strong>${escapeHtml(expectedAnswer || '')}</strong></div>
          <div class="spelling-diff__chars">${tiles}</div>
        </div>
      </details>
    `;
    feedbackArea.classList.remove('hidden');
  }

  return {
    displayCefrLevel,
    showCefrLevelAfterAnswer: () => {},
    initializeProgressBar,
    updateProgressBar,
    resetProgressBar,
    updateStats,
    scrollStudyCardIntoView: () => {},
    renderStudyDefinitions,
    hideDetailedInputFeedback,
    showDetailedInputFeedback,
  };
}

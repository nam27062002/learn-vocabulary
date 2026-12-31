/* Study session shared state, config loader, and pure UI helpers */
import { getCSRFToken } from '../../core/api.js';
import { readJsonScript } from '../../core/dom.js';

export function loadStudyConfig() {
  const parsed = readJsonScript('study-config', {});
  return {
    ...parsed,
    labels: parsed.labels || {},
    csrfToken: getCSRFToken(),
  };
}

export function createStudyState() {
  return {
    correctCnt: 0,
    incorrectCnt: 0,
    nextTimeout: null,
    currentStudyMode: 'decks',
    seenCardIds: [],
    wordCount: 10,
    currentQuestion: null,
    questionStartTime: null,
    submittingGrade: false,
    currentAnswerCorrectness: undefined,
    totalQuestions: 0,
    answeredQuestions: 0,
  };
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const POS_ABBREVIATIONS = {
  noun: 'n',
  verb: 'v',
  adjective: 'adj',
  adverb: 'adv',
  pronoun: 'pron',
  preposition: 'prep',
  conjunction: 'conj',
  interjection: 'interj',
  determiner: 'det',
  auxiliary: 'aux',
  'auxiliary verb': 'aux.v',
  modal: 'modal',
  article: 'art',
  numeral: 'num',
  participle: 'part',
  gerund: 'ger',
  infinitive: 'inf',
};

export function abbreviatePartOfSpeech(partOfSpeech) {
  if (!partOfSpeech) return '';
  return POS_ABBREVIATIONS[partOfSpeech.toLowerCase()] || partOfSpeech;
}

const CEFR_COLORS = {
  A1: '#4CAF50',
  A2: '#8BC34A',
  B1: '#FFC107',
  B2: '#FF9800',
  C1: '#FF5722',
  C2: '#F44336',
};

const CEFR_DESCRIPTIONS = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper Intermediate',
  C1: 'Advanced',
  C2: 'Proficient',
};

export function getCefrLevelInfo(level) {
  if (!level) return null;
  return {
    level,
    color: CEFR_COLORS[level] || '#9E9E9E',
    description: CEFR_DESCRIPTIONS[level] || 'Unknown',
  };
}

export function showStudyToast(message, color = '#10b981', durationMs = 2000) {
  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = `
    position: fixed; top: 20px; right: 20px; background: ${color};
    color: white; padding: 12px 20px; border-radius: 8px;
    font-weight: 600; z-index: 10001; animation: slideIn 0.3s ease;
  `;
  document.body.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => el.remove(), 300);
  }, durationMs);
}

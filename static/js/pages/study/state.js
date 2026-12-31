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
    isRevealed: false,
    isActiveSession: false,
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
    description: CEFR_DESCRIPTIONS[level] || 'Level',
  };
}

export function showStudyToast(message, type = 'info') {
  if (type === 'error' || type === '#ef4444') window.Notify?.error(message);
  else if (type === 'warning') window.Notify?.warning(message);
  else if (type === 'success' || type === '#10b981') window.Notify?.success(message);
  else window.Notify?.info(message);
}

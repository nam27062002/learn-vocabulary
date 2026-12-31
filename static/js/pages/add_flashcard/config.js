/* Add Flashcard configuration, constants and utilities */
import { readJsonScript } from '../../core/dom.js';

export const CEFR_DESCRIPTIONS = {
  A1: 'A1 - Beginner',
  A2: 'A2 - Elementary',
  B1: 'B1 - Intermediate',
  B2: 'B2 - Upper-Intermediate',
  C1: 'C1 - Advanced',
  C2: 'C2 - Proficiency',
};

export const IMAGE_GEN_LABELS = {
  loading: 'Generating...',
  queued: 'Queued...',
  overlay: 'Generating image...',
  overlayQueued: 'Queued for generation...',
};

export function loadAddFlashcardConfig(flashcardContainer) {
  const raw = readJsonScript('add-flashcard-config', {});
  return {
    urls: {
      suggestWords: flashcardContainer.dataset.suggestWordsUrl || '',
      wordDetails: flashcardContainer.dataset.wordDetailsUrl || '',
      translate: flashcardContainer.dataset.translateUrl || '',
      checkWordExists: flashcardContainer.dataset.checkWordExistsUrl || '',
      generateImage: flashcardContainer.dataset.generateImageUrl || '',
      createDeck: raw.urls?.createDeck || '',
      vstepSuggestions: raw.urls?.vstepSuggestions || '',
      saveFlashcards: raw.urls?.saveFlashcards || '',
    },
    labels: raw.labels || {},
  };
}

export function debounce(fn, delay) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), delay);
  };
}

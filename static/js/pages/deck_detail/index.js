/* Deck detail page entry point */
import { initializeAudioFetching, playAudio, updateCardDisplayForAudio } from './audio.js';
import { createCarousel } from './carousel.js';
import {
  createDeleteCardController,
  initializeBlacklist,
  initializeDictionaryLinks,
  initializeFavorites,
} from './curation.js';
import { createCardEditor, initializeDeckNameEditing } from './editor.js';
import { initializeImageFetching, updateImageStats } from './image-gen.js';

function initDeckKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (
      document.activeElement.tagName === 'INPUT' ||
      document.activeElement.tagName === 'TEXTAREA' ||
      document.activeElement.isContentEditable ||
      document.querySelector('#deck-name-edit:not(.hidden)')
    ) {
      return;
    }
    if (e.key === 'ArrowLeft' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const prevBtn = document.querySelector('.deck-nav-prev');
      if (prevBtn && !prevBtn.classList.contains('deck-nav-disabled')) window.location.href = prevBtn.href;
    }
    if (e.key === 'ArrowRight' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const nextBtn = document.querySelector('.deck-nav-next');
      if (nextBtn && !nextBtn.classList.contains('deck-nav-disabled')) window.location.href = nextBtn.href;
    }
  });

  const prevBtn = document.querySelector('.deck-nav-prev');
  const nextBtn = document.querySelector('.deck-nav-next');
  if (prevBtn) prevBtn.title = `${prevBtn.title} (Ctrl+←)`;
  if (nextBtn) nextBtn.title = `${nextBtn.title} (Ctrl+→)`;

  document.querySelectorAll('.deck-nav-btn:not(.deck-nav-disabled)').forEach((btn) => {
    btn.addEventListener('mouseenter', () => { btn.style.transform = 'translateY(-2px)'; });
    btn.addEventListener('mouseleave', () => { btn.style.transform = 'translateY(0)'; });
  });
}

function mountDeckDetail() {
  initDeckKeyboardShortcuts();
  initializeDeckNameEditing();
  initializeAudioFetching();
  initializeImageFetching();
  updateImageStats();

  const carousel = createCarousel({ playAudio });
  const editor = createCardEditor();
  const deleter = createDeleteCardController({
    onDeleted: () => carousel?.refreshAfterDelete(),
  });

  if (carousel) {
    carousel.carouselSlides.addEventListener('click', (event) => {
      const audioIcon = event.target.closest('.audio-icon-tailwind');
      if (audioIcon) {
        event.preventDefault();
        event.stopPropagation();
        if (audioIcon.dataset.audioUrl) playAudio(audioIcon.dataset.audioUrl, audioIcon);
        return;
      }

      const editBtn = event.target.closest('.edit-card-btn');
      if (editBtn) {
        const cardContainer = editBtn.closest('[data-card-id]');
        if (cardContainer) editor.showEditCardModal(cardContainer);
        return;
      }

      const enhancedAudioBtn = event.target.closest('.enhanced-audio-btn');
      if (enhancedAudioBtn) {
        const { cardId, word } = enhancedAudioBtn.dataset;
        if (cardId && word && window.EnhancedAudioManager) {
          window.EnhancedAudioManager.showAudioSelectionModal(cardId, word);
        }
      }
    });
  }

  document.addEventListener('click', (e) => {
    const exampleAudioBtn = e.target.closest('.deck-example-audio-btn');
    if (exampleAudioBtn) {
      const sentence = exampleAudioBtn.dataset.exampleSentence || '';
      if (typeof window.speakText === 'function') window.speakText(sentence);
      return;
    }

    const actionEl = e.target.closest('[data-modal-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.modalAction;
    if (action === 'close-edit') editor.hideEditCardModal();
    if (action === 'save-edit') editor.saveEditCardModal();
    if (action === 'close-delete') deleter.hideDeleteCardModal();
    if (action === 'confirm-delete') deleter.confirmDeleteCard();
  });

  initializeDictionaryLinks();
  initializeFavorites();
  initializeBlacklist();

  // Single compatibility hook called by EnhancedAudioManager
  window.updateCardDisplayForAudio = updateCardDisplayForAudio;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountDeckDetail);
} else {
  mountDeckDetail();
}

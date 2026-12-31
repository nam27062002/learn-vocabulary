/* Enhanced Audio Manager modal controller */
import { getCSRFToken } from '../../core/api.js';
import {
  buildModalHTML,
  renderAudioOptionsHTML,
  renderCurrentAudioHTML,
  renderErrorHTML,
  renderLoadingHTML,
  renderNoOptionsHTML,
} from './ui.js';

export class EnhancedAudioManager {
  constructor() {
    this.modal = null;
    this.currentCardId = null;
    this.currentWord = null;
    this.audioOptions = [];
    this.selectedAudioUrl = null;
    this.currentAudio = null;
    this.isInitialized = false;
    this.audioOptionsClickHandler = null;
    this.audioOptionsChangeHandler = null;
    this.currentAudioClickHandler = null;
    this.init();
  }

  get texts() {
    return window.manual_texts || {};
  }

  init() {
    if (this.isInitialized) return;
    document.body.insertAdjacentHTML('beforeend', buildModalHTML(this.texts));
    this.modal = document.getElementById('enhanced-audio-modal');
    this.bindEventListeners();
    this.isInitialized = true;
  }

  bindEventListeners() {
    if (!this.modal) return;
    this.modal.querySelector('.audio-modal-close')?.addEventListener('click', () => this.closeModal());
    this.modal.querySelector('.audio-modal-overlay')?.addEventListener('click', () => this.closeModal());
    this.modal.querySelector('.btn-cancel')?.addEventListener('click', () => this.closeModal());
    this.modal.querySelector('.btn-keep-current')?.addEventListener('click', () => this.closeModal());
    this.modal.querySelector('.btn-confirm-selection')?.addEventListener('click', () => this.confirmSelection());

    document.addEventListener('keydown', (e) => {
      if (this.modal?.classList.contains('show') && e.key === 'Escape') {
        this.closeModal();
      }
    });
  }

  async showAudioSelectionModal(cardId, word) {
    if (!this.modal || !cardId || !word) return;

    this.cleanupAudio();
    this.resetModalUI();

    this.currentCardId = cardId;
    this.currentWord = word;
    this.selectedAudioUrl = null;
    this.audioOptions = [];

    const wordDisplay = this.modal.querySelector('.word-display');
    if (wordDisplay) wordDisplay.textContent = word;

    this.modal.classList.add('show');
    document.body.style.overflow = 'hidden';
    this.showLoadingState();

    try {
      const response = await this.fetchAudioOptions(cardId, word);
      if (response.success) {
        this.audioOptions = response.audio_options || [];
        this.renderCurrentAudio(response.current_audio);
        this.renderAudioOptions(this.audioOptions);
        if (this.audioOptions.length === 0) this.showNoOptionsState();
      } else {
        this.showErrorState(response.error || 'Failed to fetch audio options');
      }
    } catch (error) {
      console.error('Error fetching audio options:', error);
      this.showErrorState('Network error occurred while fetching audio options');
    }
  }

  async fetchAudioOptions(cardId, word) {
    const response = await fetch('/api/fetch-enhanced-audio/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCSRFToken(),
      },
      body: JSON.stringify({ card_id: cardId, word }),
    });
    return response.json();
  }

  renderCurrentAudio(currentAudioUrl) {
    const container = this.modal.querySelector('.current-audio-content');
    if (!container) return;
    container.innerHTML = renderCurrentAudioHTML(currentAudioUrl, this.texts);
    this.bindCurrentAudioEvents();
  }

  renderAudioOptions(options) {
    const container = this.modal.querySelector('.audio-options-content');
    if (!container) return;
    if (options.length === 0) {
      this.showNoOptionsState();
      return;
    }
    container.innerHTML = renderAudioOptionsHTML(options, this.texts);
    this.bindAudioOptionEvents();
  }

  bindAudioOptionEvents() {
    const container = this.modal.querySelector('.audio-options-content');
    if (!container) return;

    this.unbindAudioOptionEvents();
    this.bindCurrentAudioEvents();

    this.audioOptionsClickHandler = (e) => {
      const previewBtn = e.target.closest('.btn-preview');
      if (previewBtn) {
        if (previewBtn.dataset.audioUrl) this.previewAudio(previewBtn.dataset.audioUrl, previewBtn);
        return;
      }

      const audioOption = e.target.closest('.audio-option');
      if (audioOption && !audioOption.classList.contains('error')) {
        const radioButton = audioOption.querySelector('input[type="radio"]');
        if (radioButton && !radioButton.disabled) {
          radioButton.checked = true;
          radioButton.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    };

    this.audioOptionsChangeHandler = (e) => {
      if (e.target.type !== 'radio') return;
      this.handleAudioSelection(e.target.value);
      container.querySelectorAll('.audio-option').forEach((option) => option.classList.remove('selected'));
      e.target.closest('.audio-option')?.classList.add('selected');
    };

    container.addEventListener('click', this.audioOptionsClickHandler);
    container.addEventListener('change', this.audioOptionsChangeHandler);
  }

  unbindAudioOptionEvents() {
    const container = this.modal?.querySelector('.audio-options-content');
    if (!container) return;
    if (this.audioOptionsClickHandler) {
      container.removeEventListener('click', this.audioOptionsClickHandler);
      this.audioOptionsClickHandler = null;
    }
    if (this.audioOptionsChangeHandler) {
      container.removeEventListener('change', this.audioOptionsChangeHandler);
      this.audioOptionsChangeHandler = null;
    }
    this.unbindCurrentAudioEvents();
  }

  bindCurrentAudioEvents() {
    const currentAudioContainer = this.modal.querySelector('.current-audio-content');
    if (!currentAudioContainer) return;
    if (this.currentAudioClickHandler) {
      currentAudioContainer.removeEventListener('click', this.currentAudioClickHandler);
    }
    this.currentAudioClickHandler = (e) => {
      const previewBtn = e.target.closest('.btn-preview');
      if (previewBtn && previewBtn.dataset.audioUrl) {
        this.previewAudio(previewBtn.dataset.audioUrl, previewBtn);
      }
    };
    currentAudioContainer.addEventListener('click', this.currentAudioClickHandler);
  }

  unbindCurrentAudioEvents() {
    const currentAudioContainer = this.modal?.querySelector('.current-audio-content');
    if (currentAudioContainer && this.currentAudioClickHandler) {
      currentAudioContainer.removeEventListener('click', this.currentAudioClickHandler);
      this.currentAudioClickHandler = null;
    }
  }

  previewAudio(audioUrl, buttonElement) {
    this.cleanupAudio();
    try {
      const resolved = typeof window.resolveAudioUrl === 'function' ? window.resolveAudioUrl(audioUrl) : audioUrl;
      this.currentAudio = new Audio(resolved);

      this.currentAudio.addEventListener('ended', () => {
        buttonElement.classList.remove('playing');
        buttonElement.innerHTML = `<i class="fas fa-play"></i> ${this.texts.preview || 'Preview'}`;
        this.currentAudio = null;
      });
      this.currentAudio.addEventListener('error', () => {
        this.showAudioError(buttonElement, 'Audio load failed');
      });

      buttonElement.classList.add('playing');
      buttonElement.innerHTML = `<i class="fas fa-pause"></i> ${this.texts.playing || 'Playing'}`;

      const playPromise = this.currentAudio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => this.showAudioError(buttonElement, 'Playback failed'));
      }
    } catch {
      this.showAudioError(buttonElement, 'Audio not supported');
    }
  }

  showAudioError(buttonElement, message) {
    buttonElement.classList.remove('playing');
    buttonElement.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${this.texts.error || 'Error'}`;
    buttonElement.disabled = true;
    const statusText = buttonElement.parentElement?.querySelector('.status-text');
    if (statusText) statusText.textContent = message;
  }

  handleAudioSelection(audioUrl) {
    this.selectedAudioUrl = audioUrl;
    const confirmBtn = this.modal.querySelector('.btn-confirm-selection');
    if (confirmBtn) confirmBtn.disabled = false;
  }

  async confirmSelection() {
    if (!this.selectedAudioUrl) {
      window.Notify?.error(this.texts.please_select_audio || 'Please select an audio option');
      return;
    }

    const confirmBtn = this.modal.querySelector('.btn-confirm-selection');
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = this.texts.saving || 'Saving...';
    }

    try {
      const response = await this.updateFlashcardAudio(this.currentCardId, this.selectedAudioUrl);
      if (response.success) {
        const cardId = this.currentCardId;
        const audioUrl = this.selectedAudioUrl;
        window.Notify?.success(this.texts.audio_selection_updated || 'Audio pronunciation updated successfully!');
        if (typeof window.updateCardDisplayForAudio === 'function') {
          window.updateCardDisplayForAudio(cardId, { audio_url: audioUrl });
        }
        this.closeModal();
      } else {
        window.Notify?.error(response.error || this.texts.error_updating_audio || 'Error updating audio selection');
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = this.texts.confirm_selection || 'Confirm Selection';
        }
      }
    } catch (error) {
      console.error('Network error updating flashcard audio:', error);
      window.Notify?.error(this.texts.error_updating_audio || 'Network error occurred while updating audio selection');
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = this.texts.confirm_selection || 'Confirm Selection';
      }
    }
  }

  async updateFlashcardAudio(cardId, audioUrl) {
    const csrfToken =
      getCSRFToken() ||
      document.querySelector('[name=csrfmiddlewaretoken]')?.value ||
      '';
    const response = await fetch('/api/update-flashcard-audio/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
      },
      body: JSON.stringify({ card_id: cardId, audio_url: audioUrl }),
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }
    return response.json();
  }

  showLoadingState() {
    const container = this.modal.querySelector('.audio-options-content');
    if (container) container.innerHTML = renderLoadingHTML(this.texts);
  }

  showNoOptionsState() {
    const container = this.modal.querySelector('.audio-options-content');
    if (container) container.innerHTML = renderNoOptionsHTML(this.texts);
  }

  showErrorState(errorMessage) {
    const container = this.modal.querySelector('.audio-options-content');
    if (container) container.innerHTML = renderErrorHTML(errorMessage, this.texts);
  }

  closeModal() {
    if (!this.modal) return;
    this.cleanupAudio();
    this.unbindAudioOptionEvents();
    this.modal.classList.remove('show');
    document.body.style.overflow = '';
    this.currentCardId = null;
    this.currentWord = null;
    this.audioOptions = [];
    this.selectedAudioUrl = null;
    this.resetModalUI();
  }

  cleanupAudio() {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // Ignore media reset errors
      }
      this.currentAudio = null;
    }
    if (this.modal) {
      this.modal.querySelectorAll('.btn-preview').forEach((btn) => {
        btn.classList.remove('playing');
        btn.innerHTML = `<i class="fas fa-play"></i> ${this.texts.preview || 'Preview'}`;
        btn.disabled = false;
      });
    }
  }

  resetModalUI() {
    if (!this.modal) return;
    const confirmBtn = this.modal.querySelector('.btn-confirm-selection');
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = this.texts.confirm_selection || 'Confirm Selection';
    }
    const currentAudioContent = this.modal.querySelector('.current-audio-content');
    if (currentAudioContent) currentAudioContent.innerHTML = '';
    const audioOptionsContent = this.modal.querySelector('.audio-options-content');
    if (audioOptionsContent) audioOptionsContent.innerHTML = '';
    const wordDisplay = this.modal.querySelector('.word-display');
    if (wordDisplay) wordDisplay.textContent = '';
  }
}

function mountAudioManager() {
  window.EnhancedAudioManager = new EnhancedAudioManager();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountAudioManager);
} else {
  mountAudioManager();
}

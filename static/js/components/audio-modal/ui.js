/* Enhanced Audio Modal HTML builders and state renderers (inline SVG icons) */
import { iconSvg } from '../../core/icons.js';

export function buildModalHTML(texts = {}) {
  return `
    <div id="enhanced-audio-modal" class="audio-modal" role="dialog" aria-modal="true">
      <div class="audio-modal-overlay"></div>
      <div class="audio-modal-content">
        <div class="audio-modal-header">
          <h3 class="audio-modal-title">
            ${texts.select_audio_pronunciation || 'Select audio pronunciation:'}
            <span class="word-display"></span>
          </h3>
          <button class="audio-modal-close" type="button" aria-label="Close">${iconSvg('x', 18)}</button>
        </div>
        <div class="audio-modal-body">
          <div class="current-audio-section">
            <div class="current-audio-title">
              ${iconSvg('volume', 16)}
              <span>${texts.current_audio || 'Current audio'}</span>
            </div>
            <div class="current-audio-content"></div>
          </div>
          <div class="audio-options-container">
            <div class="audio-options-title">
              ${iconSvg('list', 16)}
              <span>${texts.available_audio_options || 'Available options'}</span>
            </div>
            <div class="audio-options-content"></div>
          </div>
        </div>
        <div class="audio-modal-footer">
          <button class="btn-cancel" type="button">${texts.cancel || 'Cancel'}</button>
          <button class="btn-keep-current" type="button">${texts.keep_current || 'Keep current'}</button>
          <button class="btn-confirm-selection" type="button" disabled>
            ${texts.confirm_selection || 'Save audio'}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderCurrentAudioHTML(currentAudioUrl, texts = {}) {
  if (currentAudioUrl && currentAudioUrl.trim()) {
    return `
      <div class="current-audio-item">
        <div class="current-audio-info">${texts.current_audio || 'Current audio'}</div>
        <button class="btn-preview" type="button" data-audio-url="${currentAudioUrl}">
          ${iconSvg('play', 14)} ${texts.preview || 'Preview'}
        </button>
      </div>
    `;
  }
  return `<div class="no-current-audio">${texts.no_current_audio || 'No current audio'}</div>`;
}

export function renderAudioOptionsHTML(options, texts = {}) {
  return options
    .map((option, index) => {
      if (!option.is_valid) {
        return `
          <div class="audio-option error">
            <div class="audio-option-header">
              <input type="radio" name="audio-selection" value="${option.url}" id="audio-${index}" disabled>
              <label for="audio-${index}" class="audio-label">${option.label}</label>
            </div>
            <div class="audio-controls">
              <div class="audio-status">
                <span class="status-indicator error"></span>
                <span class="status-text">${option.error_message || 'Error'}</span>
              </div>
            </div>
          </div>
        `;
      }
      return `
        <div class="audio-option" data-audio-url="${option.url}">
          <div class="audio-option-header">
            <input type="radio" name="audio-selection" value="${option.url}" id="audio-${index}">
            <label for="audio-${index}" class="audio-label">${option.label}</label>
          </div>
          <div class="audio-controls">
            <button class="btn-preview" type="button" data-audio-url="${option.url}">
              ${iconSvg('play', 14)} ${texts.preview || 'Preview'}
            </button>
            <div class="audio-status">
              <span class="status-indicator ready"></span>
              <span class="status-text">${texts.ready || 'Ready'}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderLoadingHTML(texts = {}) {
  return `
    <div class="audio-loading-state">
      <span class="spinner" aria-hidden="true"></span>
      <p class="audio-loading-text">${texts.fetching_audio_options || 'Fetching audio options...'}</p>
    </div>
  `;
}

export function renderNoOptionsHTML(texts = {}) {
  return `
    <div class="no-audio-options">
      <p class="no-audio-message">${texts.no_audio_options_found || 'No audio options found'}</p>
      <p class="no-audio-suggestion">
        ${texts.try_checking_spelling || 'Try checking the word spelling or search manually on Cambridge Dictionary.'}
      </p>
    </div>
  `;
}

export function renderErrorHTML(errorMessage, texts = {}) {
  return `
    <div class="audio-error-state">
      <p class="audio-error-message">${texts.error || 'Error'}</p>
      <p class="audio-error-details">${errorMessage}</p>
    </div>
  `;
}

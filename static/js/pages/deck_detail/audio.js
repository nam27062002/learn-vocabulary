/* Deck detail audio playback, display sync, and bulk audio fetch */
import { getCSRFToken } from '../../core/api.js';

export function playAudio(audioUrl, audioIcon) {
  if (!audioUrl) return;
  try {
    const resolved = typeof window.resolveAudioUrl === 'function' ? window.resolveAudioUrl(audioUrl) : audioUrl;
    const audio = new Audio(resolved);

    audio.addEventListener('play', () => {
      if (audioIcon) {
        audioIcon.style.color = '#10b981';
        setTimeout(() => { audioIcon.style.color = ''; }, 1000);
      }
    });
    audio.addEventListener('error', () => {
      if (audioIcon) {
        audioIcon.style.color = '#ef4444';
        setTimeout(() => { audioIcon.style.color = ''; }, 2000);
      }
    });

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch((e) => {
        if (e.name !== 'AbortError') console.error('Audio playback failed:', e);
      });
    }
  } catch (e) {
    console.error('Error creating Audio object:', e);
  }
}

export function updateAudioButtonVisibility(viewMode, cardData) {
  const hasAudio = Boolean(cardData.audio_url && cardData.audio_url.trim());
  const phoneticContainer = viewMode.querySelector('.deck-phonetic-row');
  const listenLabel = window.manual_texts?.listen || 'Listen';

  if (hasAudio) {
    if (cardData.phonetic) {
      if (phoneticContainer) {
        const existingAudioBtn = phoneticContainer.querySelector('.audio-icon-tailwind');
        if (!existingAudioBtn) {
          const audioBtn = document.createElement('button');
          audioBtn.className = 'audio-icon-tailwind text-gray-500 hover:text-primary-color transition-colors duration-200';
          audioBtn.setAttribute('data-audio-url', cardData.audio_url);
          audioBtn.title = listenLabel;
          audioBtn.innerHTML = '<i class="fas fa-volume-up text-xl"></i>';
          phoneticContainer.appendChild(audioBtn);
        } else {
          existingAudioBtn.setAttribute('data-audio-url', cardData.audio_url);
        }
      }
    } else {
      phoneticContainer?.remove();
      const audioContainer = document.createElement('div');
      audioContainer.className = 'deck-phonetic-row text-lg text-gray-400 font-serif flex items-center space-x-2';
      audioContainer.innerHTML = `
        <span class="text-gray-500 text-sm">${listenLabel}:</span>
        <button class="audio-icon-tailwind text-gray-500 hover:text-primary-color transition-colors duration-200" data-audio-url="${cardData.audio_url}" title="${listenLabel}">
          <i class="fas fa-volume-up text-xl"></i>
        </button>
      `;
      const insertAfter = viewMode.querySelector('.deck-word-meta') || viewMode.querySelector('.deck-word-title');
      insertAfter?.parentNode?.insertBefore(audioContainer, insertAfter.nextSibling);
    }
  } else {
    viewMode.querySelector('.audio-icon-tailwind')?.remove();
    if (phoneticContainer && !cardData.phonetic) phoneticContainer.remove();
  }
}

export function updateAudioStatusAfterSave(cardContainer, cardData) {
  const viewMode = cardContainer.querySelector('.card-view-mode');
  if (!viewMode) return;
  const hasAudio = Boolean(cardData.audio_url && cardData.audio_url.trim());
  viewMode.setAttribute('data-has-audio', hasAudio ? 'true' : 'false');
  updateAudioButtonVisibility(viewMode, cardData);
}

export function updateCardDisplayForAudio(cardId, updatedData) {
  if (!cardId || !updatedData?.audio_url) return;
  const cardContainer = document.querySelector(`[data-card-id="${cardId}"]`);
  const viewMode = cardContainer?.querySelector('.card-view-mode');
  if (!viewMode) return;

  viewMode.setAttribute('data-has-audio', 'true');
  let audioContainer =
    viewMode.querySelector('.deck-phonetic-row') ||
    viewMode.querySelector('.audio-icon-tailwind')?.closest('div');

  if (!audioContainer) {
    audioContainer = document.createElement('div');
    audioContainer.className = 'deck-phonetic-row text-lg text-gray-400 font-serif flex items-center space-x-2';
    const anchor = viewMode.querySelector('.deck-word-meta') || viewMode.querySelector('.deck-word-title');
    if (!anchor) return;
    anchor.insertAdjacentElement('afterend', audioContainer);
  } else {
    audioContainer.className = 'deck-phonetic-row text-lg text-gray-400 font-serif flex items-center space-x-2';
  }

  const existingPhoneticSpan = audioContainer.querySelector('span:first-child');
  const phoneticText =
    existingPhoneticSpan && !existingPhoneticSpan.classList.contains('text-gray-500')
      ? existingPhoneticSpan.textContent
      : '';
  const listenLabel = window.manual_texts?.listen || 'Listen';

  audioContainer.innerHTML = `
    ${phoneticText ? `<span>${phoneticText}</span>` : `<span class="text-gray-500 text-sm">${listenLabel}:</span>`}
    <button
      class="audio-icon-tailwind text-gray-500 hover:text-primary-color transition-colors duration-200"
      data-audio-url="${updatedData.audio_url}"
      title="${listenLabel}"
    >
      <i class="fas fa-volume-up text-xl"></i>
    </button>
  `;
}

function createProgressIndicator() {
  const progressDiv = document.createElement('div');
  progressDiv.className = 'audio-fetch-progress';
  progressDiv.innerHTML = `
    <button type="button" class="close-btn"><i class="fas fa-times"></i></button>
    <div class="progress-header">
      <i class="fas fa-download"></i>
      <span>${window.manual_texts?.fetching_audio || 'Fetching audio...'}</span>
    </div>
    <div class="progress-bar"><div class="progress-fill" style="width: 0%"></div></div>
    <div class="progress-text"><span class="current-word">Starting...</span></div>
  `;
  progressDiv.querySelector('.close-btn')?.addEventListener('click', () => progressDiv.remove());
  return progressDiv;
}

export function initializeAudioFetching() {
  const fetchBtn = document.getElementById('fetch-missing-audio-btn');
  if (!fetchBtn) return;

  fetchBtn.addEventListener('click', () => {
    const pathParts = window.location.pathname.split('/');
    const deckId = pathParts[pathParts.length - 2];

    fetchBtn.disabled = true;
    fetchBtn.classList.add('loading');
    const originalText = fetchBtn.innerHTML;
    fetchBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${window.manual_texts?.fetching_audio || 'Fetching audio...'}`;

    const progressDiv = createProgressIndicator();
    document.body.appendChild(progressDiv);

    fetch('/api/fetch-missing-audio/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCSRFToken(),
      },
      body: JSON.stringify({ deck_id: deckId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          const fill = progressDiv.querySelector('.progress-fill');
          const text = progressDiv.querySelector('.progress-text');
          const header = progressDiv.querySelector('.progress-header span');
          if (data.total_processed > 0) {
            fill.style.width = `${(data.updated_count / data.total_processed) * 100}%`;
          }
          header.textContent = window.manual_texts?.audio_fetch_complete || 'Audio fetch complete';
          text.innerHTML = `
            <div>${window.manual_texts?.found_label || 'Found:'} ${data.updated_count} / ${data.total_processed}</div>
            <div class="text-xs mt-1">${(data.words_processed || []).filter((w) => w.found).map((w) => w.word).join(', ')}</div>
          `;

          if (data.updated_count > 0) {
            setTimeout(() => window.location.reload(), 2000);
            window.Notify?.success(
              `${window.manual_texts?.audio_fetched_successfully || 'Audio fetched successfully!'} ${data.updated_count} ${window.manual_texts?.cards_updated || 'cards updated'}`,
            );
          } else {
            window.Notify?.info(window.manual_texts?.no_audio_found || 'No audio found for some words');
          }
        } else {
          window.Notify?.error(data.error || window.manual_texts?.audio_fetch_error || 'Error fetching audio');
        }
      })
      .catch((error) => {
        console.error('Error fetching audio:', error);
        window.Notify?.error(window.manual_texts?.audio_fetch_error || 'Error fetching audio');
      })
      .finally(() => {
        fetchBtn.disabled = false;
        fetchBtn.classList.remove('loading');
        fetchBtn.innerHTML = originalText;
        setTimeout(() => progressDiv.remove(), 3000);
      });
  });
}

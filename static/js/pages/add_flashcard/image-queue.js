/* Add Flashcard concurrent AI image generation queue */
import { IMAGE_GEN_LABELS } from './config.js';

const IMAGE_GEN_MAX_CONCURRENT = 3;

export function createImageGenerator({ generateImageUrl, defaultButtonLabel }) {
  const imageGenCache = {};
  const imageGenQueue = [];
  let imageGenRunning = 0;

  function setImageGenerationState(card, state = 'idle') {
    const imageUpload = card.querySelector('.image-upload');
    const generateBtn = card.querySelector('.afc-img-gen-btn');
    const overlay = card.querySelector('.image-generation-overlay');
    const overlayText = card.querySelector('.image-generation-text');

    if (!imageUpload || !generateBtn) return;

    imageUpload.classList.remove('is-pending', 'generating', 'queued');
    imageUpload.removeAttribute('aria-busy');

    if (overlay) {
      overlay.setAttribute('aria-hidden', state === 'idle' ? 'true' : 'false');
    }

    if (state === 'generating' || state === 'queued') {
      imageUpload.classList.add('is-pending', state);
      imageUpload.setAttribute('aria-busy', 'true');
    }

    if (overlayText) {
      overlayText.textContent = state === 'queued'
        ? IMAGE_GEN_LABELS.overlayQueued
        : IMAGE_GEN_LABELS.overlay;
    }

    generateBtn.disabled = state === 'generating' || state === 'queued';
    if (state === 'queued') {
      generateBtn.textContent = IMAGE_GEN_LABELS.queued;
    } else if (state === 'generating') {
      generateBtn.textContent = IMAGE_GEN_LABELS.loading;
    } else {
      generateBtn.textContent = generateBtn.dataset.defaultLabel || defaultButtonLabel;
    }
  }

  function setCardImageFromBase64(card, b64Data) {
    const imgPreview = card.querySelector('.preview');
    const deleteImgBtn = card.querySelector('.delete-img-btn');
    const termWord = card.querySelector('.term-input').value.trim() || 'image';

    imgPreview.src = `data:image/png;base64,${b64Data}`;
    imgPreview.style.display = 'block';
    deleteImgBtn.style.display = 'flex';

    const byteChars = atob(b64Data);
    const byteArray = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteArray[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([byteArray], { type: 'image/png' });
    card._generatedImageFile = new File([blob], `ai_${termWord}_${Date.now()}.png`, { type: 'image/png' });
  }

  async function runGeneration(word, definition, card) {
    setImageGenerationState(card, 'generating');
    try {
      const params = new URLSearchParams({ word, definition: definition || '' });
      const res = await fetch(`${generateImageUrl}?${params}`);
      if (!res.ok) throw new Error('Generation failed');

      const data = await res.json();
      if (data.success && data.image_b64) {
        imageGenCache[word.toLowerCase()] = data.image_b64;
        setCardImageFromBase64(card, data.image_b64);
      }
    } catch (err) {
      console.error('Image generation error for', word, ':', err);
    } finally {
      setImageGenerationState(card, 'idle');
    }
  }

  function processQueue() {
    while (imageGenRunning < IMAGE_GEN_MAX_CONCURRENT && imageGenQueue.length > 0) {
      const { word, definition, card, resolve } = imageGenQueue.shift();
      imageGenRunning++;
      runGeneration(word, definition, card)
        .then(resolve)
        .finally(() => {
          imageGenRunning--;
          processQueue();
        });
    }
  }

  function generateImageForCard(word, definition, card) {
    if (!word || !generateImageUrl) {
      setImageGenerationState(card, 'idle');
      return Promise.resolve();
    }
    const lowerWord = word.toLowerCase();
    if (imageGenCache[lowerWord]) {
      setCardImageFromBase64(card, imageGenCache[lowerWord]);
      setImageGenerationState(card, 'idle');
      return Promise.resolve();
    }

    setImageGenerationState(card, imageGenRunning < IMAGE_GEN_MAX_CONCURRENT ? 'generating' : 'queued');
    return new Promise((resolve) => {
      imageGenQueue.push({ word, definition, card, resolve });
      processQueue();
    });
  }

  return {
    setImageGenerationState,
    generateImageForCard,
    setCardImageFromBase64,
  };
}

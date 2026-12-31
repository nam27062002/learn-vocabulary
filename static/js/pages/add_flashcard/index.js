/* Add Flashcard page entry point */
import { getCSRFToken } from '../../core/api.js';
import { debounce, loadAddFlashcardConfig } from './config.js';
import { createImageGenerator } from './image-queue.js';
import { createWordLookup } from './lookup.js';
import { createQuickAddController } from './quick-add.js';

document.addEventListener('DOMContentLoaded', () => {
  const flashcardContainer = document.getElementById('flashcard-container');
  if (!flashcardContainer) return;

  const { urls, labels } = loadAddFlashcardConfig(flashcardContainer);
  const addCardBtn = document.getElementById('add-card-btn');
  const saveAllBtn = document.getElementById('save-all-btn');
  const saveLoadingOverlay = document.getElementById('save-loading-overlay');
  const saveLoadingText = document.querySelector('.save-loading-text');
  const deckSelector = document.getElementById('deck-selector');
  const autoImageToggle = document.getElementById('auto-image-toggle');
  const autoImageToggleState = document.getElementById('auto-image-toggle-state');

  let cardCount = 1;
  let autoImageEnabled = false;

  if (autoImageToggle && autoImageToggleState) {
    autoImageToggle.addEventListener('change', function () {
      autoImageEnabled = this.checked;
      autoImageToggleState.textContent = autoImageEnabled ? 'ON' : 'OFF';
      autoImageToggleState.classList.toggle('is-on', autoImageEnabled);
    });
  }

  function validateCard(card) {
    const term = card.querySelector('.term-input')?.value?.trim() || '';
    const phonetic = card.querySelector('.phonetic-input')?.value?.trim() || '';
    const englishDef = card.querySelector('.definition-textarea')?.value?.trim() || '';
    const vietnameseDef = card.querySelector('.vietnamese-textarea')?.value?.trim() || '';
    const isValid = Boolean(term && phonetic && englishDef && vietnameseDef);
    card.classList.remove('valid', 'invalid');
    card.classList.add(isValid ? 'valid' : 'invalid');
    return isValid;
  }

  const imageGen = createImageGenerator({
    generateImageUrl: urls.generateImage,
    defaultButtonLabel: labels.generateAiImageBtn || 'Generate AI Image',
  });

  const lookup = createWordLookup({
    urls,
    labels,
    imageGen,
    validateCard,
    isAutoImageEnabled: () => autoImageEnabled,
  });

  function updateCardNumbers() {
    flashcardContainer.querySelectorAll('.flashcard-section').forEach((card, index) => {
      card.querySelector('.card-number').textContent = index + 1;
    });
  }

  function createCardElement() {
    cardCount++;
    const template = document.querySelector('.flashcard-section');
    const newCard = template.cloneNode(true);
    newCard.dataset.cardIndex = cardCount;
    newCard.querySelector('.card-number').textContent = cardCount;

    newCard.querySelectorAll('input, textarea').forEach((input) => { input.value = ''; });
    newCard.querySelectorAll('.suggestions-list, .definition-suggestions').forEach((el) => {
      el.innerHTML = '';
      el.style.display = 'none';
    });
    newCard.querySelector('.term-input').classList.remove('correct-spelling', 'incorrect-spelling', 'duplicate-warning');
    lookup.resetCardUI(newCard);

    newCard.querySelectorAll('[id]').forEach((el) => {
      el.id = el.id.replace(/\d+$/, '') + cardCount;
    });
    newCard.querySelectorAll('[for]').forEach((el) => {
      el.htmlFor = el.htmlFor.replace(/\d+$/, '') + cardCount;
    });

    const imgPreview = newCard.querySelector('.preview');
    const deleteImgBtn = newCard.querySelector('.delete-img-btn');
    imgPreview.src = '';
    imgPreview.style.display = 'none';
    deleteImgBtn.style.display = 'none';
    return newCard;
  }

  function deleteCard(cardElement) {
    if (flashcardContainer.children.length > 1) {
      cardElement.remove();
      updateCardNumbers();
    } else {
      window.Notify.warning(labels.cannotDeleteOnlyCard);
    }
  }

  function initializeCard(card) {
    const termInput = card.querySelector('.term-input');
    const suggestionsList = card.querySelector('.suggestions-list');
    const autoAudio = card.querySelector('.auto-audio');
    const deleteBtn = card.querySelector('.delete-card-btn');
    const generateImgBtn = card.querySelector('.afc-img-gen-btn');

    const debouncedDuplicateCheck = debounce((input, list, targetCard) => {
      const word = input.value.trim();
      if (word.length >= 2) {
        lookup.checkDuplicates(word, input, list, targetCard);
      } else {
        list.style.display = 'none';
        list.innerHTML = '';
        input.classList.remove('correct-spelling', 'incorrect-spelling', 'duplicate-warning');
      }
    }, 300);

    termInput.addEventListener('input', () => {
      lookup.validateWordInput(termInput, suggestionsList);
      debouncedDuplicateCheck(termInput, suggestionsList, card);
    });

    if (autoAudio) {
      autoAudio.addEventListener('click', () => {
        const audioUrl = autoAudio.dataset.audioUrl;
        if (audioUrl) {
          const resolved = typeof window.resolveAudioUrl === 'function' ? window.resolveAudioUrl(audioUrl) : audioUrl;
          new Audio(resolved).play();
        }
      });
    }

    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => deleteCard(card));
    }

    card.querySelector('.move-up-btn')?.addEventListener('click', () => {
      const prev = card.previousElementSibling;
      if (prev) {
        flashcardContainer.insertBefore(card, prev);
        updateCardNumbers();
      }
    });

    card.querySelector('.move-down-btn')?.addEventListener('click', () => {
      const next = card.nextElementSibling;
      if (next) {
        flashcardContainer.insertBefore(next, card);
        updateCardNumbers();
      }
    });

    if (generateImgBtn) {
      if (!generateImgBtn.dataset.defaultLabel) {
        generateImgBtn.dataset.defaultLabel = generateImgBtn.textContent.trim() || labels.generateAiImageBtn;
      }
      generateImgBtn.addEventListener('click', () => {
        const termValue = termInput.value.trim();
        const definitionValue = card.querySelector('.definition-textarea')?.value.trim() || '';
        if (!termValue) {
          termInput.focus();
          return;
        }
        imageGen.generateImageForCard(termValue, definitionValue, card);
      });
    }

    const imageUpload = card.querySelector('.image-upload');
    const fileInput = card.querySelector('input[type="file"]');
    const imgPreview = card.querySelector('.preview');
    const deleteImgBtn = card.querySelector('.delete-img-btn');

    if (imageUpload && fileInput && imgPreview && deleteImgBtn) {
      imageUpload.addEventListener('click', (e) => {
        if (e.target !== deleteImgBtn && !deleteImgBtn.contains(e.target)) {
          fileInput.click();
        }
      });

      fileInput.addEventListener('change', () => {
        const file = fileInput.files[0];
        if (file) {
          imageGen.setImageGenerationState(card, 'idle');
          const reader = new FileReader();
          reader.onload = (ev) => {
            imgPreview.src = ev.target.result;
            imgPreview.style.display = 'block';
            deleteImgBtn.style.display = 'flex';
          };
          reader.readAsDataURL(file);
        }
      });

      deleteImgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.value = '';
        imgPreview.src = '';
        imgPreview.style.display = 'none';
        deleteImgBtn.style.display = 'none';
        card._generatedImageFile = null;
        imageGen.setImageGenerationState(card, 'idle');
      });
    }

    const phoneticInput = card.querySelector('.phonetic-input');
    const englishDefTextarea = card.querySelector('.definition-textarea');
    const vietnameseDefTextarea = card.querySelector('.vietnamese-textarea');
    [termInput, phoneticInput, englishDefTextarea, vietnameseDefTextarea].forEach((input) => {
      if (input) {
        input.addEventListener('input', () => validateCard(card));
        input.addEventListener('blur', () => validateCard(card));
      }
    });

    imageGen.setImageGenerationState(card, 'idle');
    validateCard(card);
  }

  function createNewCard() {
    const newCard = createCardElement();
    flashcardContainer.appendChild(newCard);
    initializeCard(newCard);
    updateCardNumbers();
  }

  function showSaveLoadingOverlay(show, text = labels.saving) {
    if (show) {
      saveLoadingText.textContent = text;
      saveLoadingOverlay.classList.add('active');
      document.body.style.overflow = 'hidden';
    } else {
      saveLoadingOverlay.classList.remove('active');
      document.body.style.overflow = '';
    }
  }

  if (deckSelector) {
    deckSelector.addEventListener('change', async function () {
      if (this.value !== 'new_deck') return;
      const deckName = await window.Notify.prompt({
        title: labels.createNewDeckTitle,
        label: labels.deckNameLabel,
        placeholder: labels.deckNamePlaceholder,
        cancelText: labels.cancel,
      });

      if (!deckName) {
        deckSelector.value = '';
        return;
      }

      try {
        const response = await fetch(urls.createDeck, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCSRFToken(),
          },
          body: JSON.stringify({ name: deckName }),
        });
        const data = await response.json();
        if (!data.success) throw new Error(data.error || labels.unknownError);

        const newOption = new Option(data.deck.name, data.deck.id, true, true);
        deckSelector.add(newOption, deckSelector.options[2]);
        window.Notify.success((labels.deckCreatedSuccess || '').replace('{deck_name}', data.deck.name));
      } catch (error) {
        window.Notify.error(error.message);
        deckSelector.value = '';
      }
    });
  }

  const quickAdd = createQuickAddController({
    flashcardContainer,
    deckSelector,
    urls,
    labels,
    lookup,
    cards: {
      createCardElement,
      initializeCard,
      updateCardNumbers,
      resetCounter: () => { cardCount = 1; },
    },
  });
  quickAdd.bindEvents();

  document.querySelectorAll('.flashcard-section').forEach(initializeCard);
  if (addCardBtn) addCardBtn.addEventListener('click', createNewCard);

  // Pre-fill deck and word when arriving from Dashboard Quick Add
  const urlParams = new URLSearchParams(window.location.search);
  const presetDeck = urlParams.get('deck');
  const presetWord = (urlParams.get('word') || '').trim();
  if (presetDeck && deckSelector) {
    deckSelector.value = presetDeck;
  }
  if (presetWord) {
    const firstTerm = flashcardContainer.querySelector('.term-input');
    if (firstTerm) {
      firstTerm.value = presetWord;
      firstTerm.dispatchEvent(new Event('input', { bubbles: true }));
      firstTerm.focus();
    }
  }

  if (saveAllBtn) {
    saveAllBtn.addEventListener('click', () => {
      const formData = new FormData();
      const selectedDeckId = deckSelector.value;
      if (!selectedDeckId || selectedDeckId === 'new_deck') {
        window.Notify.warning(labels.selectDeckBeforeSaving);
        return;
      }

      const duplicateInputs = document.querySelectorAll('.term-input.duplicate-warning');
      if (duplicateInputs.length > 0) {
        const duplicateWords = Array.from(duplicateInputs)
          .map((input) => input.value.trim())
          .filter(Boolean);
        window.Notify.alert({
          type: 'warning',
          title: labels.duplicateWordsDetected,
          html: (labels.duplicateWordsMessageHtml || '').replace('{words}', `<strong>${duplicateWords.join(', ')}</strong>`),
        });
        return;
      }

      formData.append('deck_id', selectedDeckId);
      const cards = document.querySelectorAll('.flashcard-section');
      let hasData = false;

      cards.forEach((card, idx) => {
        const word = card.querySelector('.term-input').value.trim();
        if (!word) return;
        hasData = true;

        formData.append(`flashcards-${idx}-word`, word);
        formData.append(`flashcards-${idx}-phonetic`, card.querySelector('.phonetic-input').value.trim());
        formData.append(`flashcards-${idx}-part_of_speech`, card.querySelector('.auto-pos').textContent.trim());
        formData.append(`flashcards-${idx}-english_definition`, card.querySelector('.definition-textarea').value.trim());
        formData.append(`flashcards-${idx}-vietnamese_definition`, card.querySelector('.vietnamese-textarea').value.trim());
        formData.append(`flashcards-${idx}-example_sentence`, card.querySelector('.example-textarea')?.value.trim() || '');
        formData.append(`flashcards-${idx}-example_source`, card.querySelector('.example-source-input')?.value || '');
        formData.append(`flashcards-${idx}-audio_url`, card.querySelector('.auto-audio').dataset.audioUrl || '');
        formData.append(`flashcards-${idx}-cefr_level`, card.querySelector('.cefr-badge')?.dataset?.level || '');

        const imageInput = card.querySelector('input[type="file"]');
        if (imageInput.files[0]) {
          formData.append(`flashcards-${idx}-image`, imageInput.files[0]);
        } else if (card._generatedImageFile) {
          formData.append(`flashcards-${idx}-image`, card._generatedImageFile);
        }
      });

      if (!hasData) {
        window.Notify.warning(labels.enterAtLeastOneWord);
        return;
      }

      showSaveLoadingOverlay(true);
      fetch(urls.saveFlashcards, {
        method: 'POST',
        headers: { 'X-CSRFToken': getCSRFToken() },
        body: formData,
      })
        .then((res) => res.json())
        .then((data) => {
          showSaveLoadingOverlay(false);
          if (data.success) {
            window.Notify.success((labels.wordsAddedToCollection || '').replace('{words}', data.saved.join(', ')));
            quickAdd.clearAllCardsExceptFirst();
            const firstFile = flashcardContainer.querySelector('.flashcard-section input[type="file"]');
            if (firstFile) firstFile.value = '';
            window.scrollTo(0, 0);
          } else {
            window.Notify.error((labels.errorOccurredMessage || '').replace('{error}', data.error || labels.unknownError));
          }
        })
        .catch((err) => {
          showSaveLoadingOverlay(false);
          window.Notify.error((labels.connectionErrorMessage || '').replace('{error}', err));
        });
    });
  }

  const countEl = document.getElementById('afc-card-count');
  const statusEl = document.getElementById('afc-save-status');
  function updateCounts() {
    const total = flashcardContainer.querySelectorAll('.flashcard-section').length;
    const valid = flashcardContainer.querySelectorAll('.flashcard-section.valid').length;
    if (countEl) countEl.textContent = `${total} ${labels.cardCountUnit || 'cards'}`;
    if (statusEl) {
      if (total === 0) {
        statusEl.innerHTML = '';
      } else if (valid === total) {
        statusEl.innerHTML = `<strong>${valid}/${total}</strong> ${labels.statusCardsReady || ''}`;
      } else {
        statusEl.innerHTML = `<strong>${valid}/${total}</strong> ${labels.statusCardsValid || ''}`;
      }
    }
  }
  setInterval(updateCounts, 600);
  updateCounts();
});

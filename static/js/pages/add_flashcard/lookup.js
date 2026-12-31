/* Add Flashcard word lookup, duplicate validation, translation and card UI updates */
import { CEFR_DESCRIPTIONS } from './config.js';

const SPEAKER_ICON_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"></path></svg>';

export function createWordLookup({ urls, labels, imageGen, validateCard, isAutoImageEnabled }) {
  const wordApiCache = {};

  function clearDuplicateWarning(input, suggestionsList) {
    input.classList.remove('duplicate-warning');
    const duplicateWarningItem = suggestionsList.querySelector('.duplicate-warning-item');
    if (duplicateWarningItem) {
      suggestionsList.style.display = 'none';
      suggestionsList.innerHTML = '';
    }
  }

  function showDuplicateWarning(suggestionsList, word) {
    suggestionsList.innerHTML = '';
    const warningItem = document.createElement('div');
    warningItem.className = 'duplicate-warning-item';
    warningItem.innerHTML = `
      <strong>⚠️ ${labels.duplicateWordDetected}</strong><br>
      ${(labels.wordAlreadyExists || '').replace('{word}', `<strong>${word}</strong>`)}<br>
      ${labels.useDifferentWord}
    `;
    suggestionsList.appendChild(warningItem);
    suggestionsList.style.display = 'block';
  }

  function validateWordInput(input, suggestionsList) {
    const word = input.value.trim();
    if (word.length < 2) {
      clearDuplicateWarning(input, suggestionsList);
      return;
    }
    if (input.classList.contains('duplicate-warning')) {
      const currentWarningItem = suggestionsList.querySelector('.duplicate-warning-item');
      if (currentWarningItem && !currentWarningItem.innerHTML.includes(`<strong>${word}</strong>`)) {
        clearDuplicateWarning(input, suggestionsList);
      }
    }
  }

  function resetCardUI(card) {
    card._generatedImageFile = null;
    imageGen.setImageGenerationState(card, 'idle');

    const phoneticInput = card.querySelector('.phonetic-input');
    if (phoneticInput) phoneticInput.value = '';

    const autoInfo = card.querySelector('.auto-info');
    if (autoInfo) {
      autoInfo.classList.add('inactive');
      const autoPos = card.querySelector('.auto-pos');
      if (autoPos) autoPos.textContent = labels.partOfSpeech || '';
      const autoAudio = card.querySelector('.auto-audio');
      if (autoAudio) {
        autoAudio.dataset.audioUrl = '';
        autoAudio.innerHTML = `${SPEAKER_ICON_SVG}<span>${labels.listen || 'Listen'}</span>`;
      }
    }

    const definitionTextarea = card.querySelector('.definition-textarea');
    if (definitionTextarea) definitionTextarea.value = '';

    const vietnameseTextarea = card.querySelector('.vietnamese-textarea');
    if (vietnameseTextarea) vietnameseTextarea.value = '';

    const definitionSuggestions = card.querySelector('.definition-suggestions');
    if (definitionSuggestions) {
      definitionSuggestions.innerHTML = '';
      definitionSuggestions.style.display = 'none';
    }

    const cefrBadge = card.querySelector('.cefr-badge');
    if (cefrBadge) {
      cefrBadge.style.display = 'none';
      cefrBadge.classList.remove('visible');
      cefrBadge.dataset.level = '';
      cefrBadge.querySelector('.cefr-text').textContent = '';
      cefrBadge.querySelector('.cefr-tooltip').textContent = '';
    }

    const exampleTextarea = card.querySelector('.example-textarea');
    const exampleSourceInput = card.querySelector('.example-source-input');
    const exampleBadge = card.querySelector('.example-auto-badge');
    if (exampleTextarea) exampleTextarea.value = '';
    if (exampleSourceInput) exampleSourceInput.value = '';
    if (exampleBadge) exampleBadge.style.display = 'none';
    const speakBtn = card.querySelector('.example-speak-btn');
    if (speakBtn) speakBtn.style.display = 'none';
  }

  function updateCardUI(card, data) {
    const phoneticInput = card.querySelector('.phonetic-input');
    const autoInfo = card.querySelector('.auto-info');
    const autoPos = card.querySelector('.auto-pos');
    const autoAudio = card.querySelector('.auto-audio');
    const definitionTextarea = card.querySelector('.definition-textarea');
    const vietnameseTextarea = card.querySelector('.vietnamese-textarea');
    const definitionSuggestions = card.querySelector('.definition-suggestions');
    const cefrBadge = card.querySelector('.cefr-badge');

    resetCardUI(card);

    const phoneticText = data.phonetic || data.phonetics?.find((p) => p.text)?.text || '';
    phoneticInput.value = phoneticText;

    if (autoInfo) {
      autoInfo.style.display = 'flex';
      autoInfo.classList.remove('inactive');
    }

    const partOfSpeech = data.part_of_speech || data.meanings?.[0]?.part_of_speech || '';
    if (autoPos) autoPos.textContent = partOfSpeech;

    const audioUrl = data.audio_url || data.phonetics?.find((p) => p.audio)?.audio || '';
    if (autoAudio) {
      autoAudio.dataset.audioUrl = audioUrl;
      autoAudio.innerHTML = audioUrl
        ? `${SPEAKER_ICON_SVG}<span>${labels.listen || 'Listen'}</span>`
        : '';
    }

    if (cefrBadge) {
      if (data.cefr_level && CEFR_DESCRIPTIONS[data.cefr_level]) {
        cefrBadge.dataset.level = data.cefr_level;
        cefrBadge.querySelector('.cefr-text').textContent = data.cefr_level;
        cefrBadge.querySelector('.cefr-tooltip').textContent = CEFR_DESCRIPTIONS[data.cefr_level];
        cefrBadge.style.display = '';
        requestAnimationFrame(() => cefrBadge.classList.add('visible'));
      } else {
        cefrBadge.style.display = 'none';
        cefrBadge.classList.remove('visible');
      }
    }

    if (data.definition_vi) {
      vietnameseTextarea.value = data.definition_vi;
    }

    const exampleTextarea = card.querySelector('.example-textarea');
    const exampleSourceInput = card.querySelector('.example-source-input');
    const exampleBadge = card.querySelector('.example-auto-badge');
    if (exampleTextarea && data.example_sentence) {
      exampleTextarea.value = data.example_sentence;
      if (exampleSourceInput) exampleSourceInput.value = data.example_source || '';
      if (exampleBadge) exampleBadge.style.display = 'inline';
    }
    const speakBtn = card.querySelector('.example-speak-btn');
    if (speakBtn && data.example_sentence) {
      speakBtn.style.display = 'inline';
      speakBtn.onclick = () => {
        if (typeof window.speakText === 'function') {
          window.speakText(card.querySelector('.example-textarea').value.trim());
        }
      };
    }
    if (exampleTextarea) {
      exampleTextarea.addEventListener(
        'input',
        () => {
          if (exampleSourceInput) exampleSourceInput.value = 'manual';
          if (exampleBadge) exampleBadge.style.display = 'none';
        },
        { once: true },
      );
    }

    definitionSuggestions.innerHTML = '';
    const allDefinitions =
      data.meanings?.flatMap((m) => m.definitions.map((d) => ({ ...d, part_of_speech: m.part_of_speech }))) || [];

    if (allDefinitions.length > 0) {
      allDefinitions.forEach((def) => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `<span style="color:#b0b0ff;font-style:italic;">(${def.part_of_speech})</span> ${def.en}`;
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          definitionTextarea.value = def.en;
          definitionSuggestions.style.display = 'none';
          validateCard(card);
        });
        definitionSuggestions.appendChild(item);
      });

      definitionTextarea.addEventListener('focus', () => {
        if (definitionSuggestions.innerHTML !== '') definitionSuggestions.style.display = 'block';
      });
      definitionTextarea.addEventListener('blur', () => {
        setTimeout(() => { definitionSuggestions.style.display = 'none'; }, 200);
      });

      definitionTextarea.value = data.definition_en || allDefinitions[0].en;
      if (!data.definition_vi) vietnameseTextarea.value = '';
    } else {
      definitionTextarea.value = data.definition_en || '';
      if (!data.definition_vi) vietnameseTextarea.value = '';
    }

    validateCard(card);

    const termValue = card.querySelector('.term-input').value.trim();
    const firstDef = data.definition_en || data.meanings?.[0]?.definitions?.[0]?.en || '';
    if (isAutoImageEnabled()) {
      imageGen.generateImageForCard(termValue, firstDef, card);
    }
  }

  function fetchWordDetailsAndCache(word, card) {
    if (!word) return Promise.resolve();
    const lowerCaseWord = word.toLowerCase();

    if (wordApiCache[lowerCaseWord]) {
      updateCardUI(card, wordApiCache[lowerCaseWord]);
      return Promise.resolve();
    }

    return fetch(`${urls.wordDetails}?word=${encodeURIComponent(word)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('API error'))))
      .then((data) => {
        if (data && !data.error) {
          wordApiCache[lowerCaseWord] = data;
          updateCardUI(card, data);
        } else {
          console.error('Word details error:', data?.error);
          resetCardUI(card);
        }
      })
      .catch((err) => {
        console.error('Fetch details error:', err);
        resetCardUI(card);
      });
  }

  function checkDuplicates(word, input, suggestionsList, card) {
    fetch(`${urls.checkWordExists}?word=${encodeURIComponent(word)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Network error'))))
      .then((data) => {
        if (data.exists) {
          input.classList.add('duplicate-warning');
          showDuplicateWarning(suggestionsList, word);
        } else {
          clearDuplicateWarning(input, suggestionsList);
          fetchWordDetailsAndCache(word, card);
        }
      })
      .catch((err) => {
        console.error('Duplicate check error:', err);
        clearDuplicateWarning(input, suggestionsList);
        fetchWordDetailsAndCache(word, card);
      });
  }

  function fetchSuggestions(query, suggestionsList, card) {
    fetch(`${urls.suggestWords}?q=${encodeURIComponent(query)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Network error'))))
      .then((data) => {
        suggestionsList.innerHTML = '';
        if (data && data.length > 0) {
          data.forEach((word) => {
            const item = document.createElement('div');
            item.className = 'suggestion-item';
            item.textContent = word;
            item.addEventListener('click', () => {
              const termInput = card.querySelector('.term-input');
              termInput.value = word;
              suggestionsList.style.display = 'none';
              checkDuplicates(word, termInput, suggestionsList, card);
            });
            suggestionsList.appendChild(item);
          });
          suggestionsList.style.display = 'block';
        } else {
          suggestionsList.style.display = 'none';
        }
      })
      .catch((err) => {
        console.error('Suggestion fetch error:', err);
        suggestionsList.style.display = 'none';
      });
  }

  function translateToVietnamese(text, targetTextarea) {
    if (!text) {
      targetTextarea.value = '';
      return;
    }
    targetTextarea.value = labels.translating || 'Translating...';
    fetch(`${urls.translate}?text=${encodeURIComponent(text)}`)
      .then((res) => (res.ok ? res.json() : res.json().then((err) => Promise.reject(err))))
      .then((data) => {
        targetTextarea.value = data.translated_text || labels.translationNotAvailable || '';
        const card = targetTextarea.closest('.flashcard-section');
        if (card) validateCard(card);
      })
      .catch((err) => {
        console.error('Translation error:', err);
        targetTextarea.value = labels.translationError || 'Translation error';
      });
  }

  return {
    checkDuplicates,
    clearDuplicateWarning,
    validateWordInput,
    fetchSuggestions,
    fetchWordDetailsAndCache,
    updateCardUI,
    resetCardUI,
    translateToVietnamese,
  };
}

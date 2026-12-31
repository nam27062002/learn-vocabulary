/* Add Flashcard Quick Add and VSTEP AI suggestion controller */
import { getCSRFToken } from '../../core/api.js';

export function parseQuickAddInput(input) {
  if (!input || typeof input !== 'string') return [];

  return input
    .split('|')
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && word.length <= 255)
    .filter(
      (word, _index, arr) =>
        arr.indexOf(word.toLowerCase()) === arr.findIndex((w) => w.toLowerCase() === word.toLowerCase()),
    );
}

export function createQuickAddController({
  flashcardContainer,
  deckSelector,
  urls,
  labels,
  lookup,
  cards,
}) {
  const quickAddInput = document.getElementById('quick-add-input');
  const generateCardsBtn = document.getElementById('generate-cards-btn');
  const processingIndicator = document.getElementById('processing-indicator');
  const processingText = document.getElementById('processing-text');
  const vstepSuggestBtn = document.getElementById('vstep-suggest-btn');
  const vstepProcessing = document.getElementById('vstep-processing');
  const vstepProcessingText = document.getElementById('vstep-processing-text');

  function showProcessingIndicator(show, text = labels.processingWords) {
    if (show) {
      processingText.textContent = text;
      processingIndicator.classList.add('active');
      generateCardsBtn.disabled = true;
    } else {
      processingIndicator.classList.remove('active');
      generateCardsBtn.disabled = false;
    }
  }

  function clearAllCardsExceptFirst() {
    const allCards = flashcardContainer.querySelectorAll('.flashcard-section');
    allCards.forEach((card, index) => {
      if (index > 0) card.remove();
    });

    const firstCard = flashcardContainer.querySelector('.flashcard-section');
    if (firstCard) {
      firstCard.querySelectorAll('input, textarea').forEach((input) => { input.value = ''; });
      firstCard.querySelectorAll('.suggestions-list, .definition-suggestions').forEach((el) => {
        el.innerHTML = '';
        el.style.display = 'none';
      });
      firstCard.querySelector('.term-input').classList.remove('correct-spelling', 'incorrect-spelling', 'duplicate-warning');
      lookup.resetCardUI(firstCard);

      const imgPreview = firstCard.querySelector('.preview');
      const deleteImgBtn = firstCard.querySelector('.delete-img-btn');
      if (imgPreview) {
        imgPreview.src = '';
        imgPreview.style.display = 'none';
      }
      if (deleteImgBtn) deleteImgBtn.style.display = 'none';

      firstCard.querySelector('.card-number').textContent = '1';
      firstCard.dataset.cardIndex = '1';
    }

    cards.resetCounter();
    cards.updateCardNumbers();
  }

  function createNewCardForWord(word) {
    try {
      const newCard = cards.createCardElement();
      newCard.querySelector('.term-input').value = word;
      flashcardContainer.appendChild(newCard);
      cards.initializeCard(newCard);
      cards.updateCardNumbers();
      return newCard;
    } catch (error) {
      console.error('Error creating card for word:', word, error);
      return null;
    }
  }

  function showQuickAddResults(results) {
    let message = '';
    let icon = 'success';

    if (results.successful.length > 0) {
      message += `✅ ${(labels.wordsAddedSuccessfully || '')
        .replace('{count}', results.successful.length)
        .replace('{words}', results.successful.join(', '))}\n\n`;
    }
    if (results.duplicates.length > 0) {
      message += `⚠️ ${(labels.duplicateWordsSkipped || '')
        .replace('{count}', results.duplicates.length)
        .replace('{words}', results.duplicates.join(', '))}\n\n`;
      icon = 'warning';
    }
    if (results.errors.length > 0) {
      message += `❌ ${(labels.wordsWithErrors || '')
        .replace('{count}', results.errors.length)
        .replace('{words}', results.errors.join(', '))}\n\n`;
      icon = results.successful.length > 0 ? 'warning' : 'error';
    }
    if (results.successful.length === 0 && results.duplicates.length === 0 && results.errors.length === 0) {
      message = labels.noWordsProcessed || '';
      icon = 'warning';
    }

    window.Notify.alert({
      type: icon,
      title: labels.quickAddResults,
      html: message.replace(/\n/g, '<br>'),
    });
  }

  function hasExistingContent() {
    const existingCards = flashcardContainer.querySelectorAll('.flashcard-section');
    const hasContent = Array.from(existingCards).some((card) => {
      const termInput = card.querySelector('.term-input');
      return termInput && termInput.value.trim().length > 0;
    });
    return hasContent && existingCards.length > 0;
  }

  function confirmReplaceCards(wordCount) {
    return window.Notify.confirm({
      type: 'warning',
      title: labels.replaceExistingCards,
      html: (labels.replaceCardsConfirmationHtml || '').replace('{count}', wordCount),
      confirmText: labels.yesReplaceAll,
      cancelText: labels.cancel,
    });
  }

  async function generateCardsFromWords(words) {
    if (!words || words.length === 0) {
      window.Notify.warning(labels.enterWordsPipe);
      return;
    }

    const selectedDeckId = deckSelector.value;
    if (!selectedDeckId || selectedDeckId === 'new_deck') {
      window.Notify.warning(labels.selectDeckBeforeAdding);
      return;
    }

    showProcessingIndicator(true, labels.processingWords);
    clearAllCardsExceptFirst();
    showProcessingIndicator(true, `${labels.processingWords} (${words.length})`);

    const results = { successful: [], duplicates: [], errors: [] };

    try {
      for (let i = 0; i < words.length; i++) {
        const word = words[i];
        showProcessingIndicator(
          true,
          (labels.processingWordIndividual || '')
            .replace('{word}', word)
            .replace('{current}', i + 1)
            .replace('{total}', words.length),
        );

        try {
          const duplicateCheck = await fetch(`${urls.checkWordExists}?word=${encodeURIComponent(word)}`);
          const duplicateData = await duplicateCheck.json();
          if (duplicateData.exists) {
            results.duplicates.push(word);
            continue;
          }

          let targetCard;
          if (i === 0) {
            targetCard = flashcardContainer.querySelector('.flashcard-section');
            targetCard.querySelector('.term-input').value = word;
          } else {
            targetCard = createNewCardForWord(word);
          }

          if (targetCard) {
            results.successful.push(word);
            await lookup.fetchWordDetailsAndCache(word, targetCard);
          }
        } catch (error) {
          console.error(`Error processing word "${word}":`, error);
          results.errors.push(word);
        }
      }

      showProcessingIndicator(false);
      showQuickAddResults(results);
      if (results.successful.length > 0 && quickAddInput) {
        quickAddInput.value = '';
      }
    } catch (error) {
      console.error('Error in generateCardsFromWords:', error);
      showProcessingIndicator(false);
      window.Notify.error(labels.processingErrorMessage);
    }
  }

  function bindEvents() {
    if (vstepSuggestBtn) {
      vstepSuggestBtn.addEventListener('click', async () => {
        const selectedDeckId = deckSelector.value;
        if (!selectedDeckId || selectedDeckId === 'new_deck') {
          window.Notify.warning(labels.selectDeckBeforeAdding);
          return;
        }

        vstepSuggestBtn.disabled = true;
        vstepProcessing.classList.add('active');
        vstepProcessingText.textContent = labels.vstepProcessingText;

        try {
          const response = await fetch(urls.vstepSuggestions, {
            method: 'POST',
            headers: {
              'X-CSRFToken': getCSRFToken(),
              'Content-Type': 'application/json',
            },
          });
          const data = await response.json();
          if (!response.ok || !data.success) {
            throw new Error(data.error || labels.vstepErrorMessage);
          }
          if (!data.words || data.words.length === 0) {
            window.Notify.info('No new VSTEP words found. You may have learned them all!');
            return;
          }

          if (hasExistingContent()) {
            const confirmed = await confirmReplaceCards(data.words.length);
            if (!confirmed) return;
          }

          await generateCardsFromWords(data.words);
          window.Notify.success(`Generated ${data.words.length} VSTEP vocabulary cards!`);
        } catch (error) {
          console.error('VSTEP suggestion error:', error);
          window.Notify.error(error.message || labels.vstepErrorMessage);
        } finally {
          vstepSuggestBtn.disabled = false;
          vstepProcessing.classList.remove('active');
        }
      });
    }

    if (generateCardsBtn) {
      generateCardsBtn.addEventListener('click', async () => {
        const input = quickAddInput.value.trim();
        if (!input) {
          window.Notify.warning(labels.enterWordsPipe);
          return;
        }

        const words = parseQuickAddInput(input);
        if (hasExistingContent()) {
          const confirmed = await confirmReplaceCards(words.length);
          if (confirmed) generateCardsFromWords(words);
        } else {
          generateCardsFromWords(words);
        }
      });
    }

    if (quickAddInput) {
      quickAddInput.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          generateCardsBtn.click();
        }
      });
    }

    const toggleBtn = document.getElementById('quick-add-toggle-btn');
    const panel = document.getElementById('quick-add-panel');
    if (toggleBtn && panel) {
      toggleBtn.addEventListener('click', () => {
        panel.classList.toggle('is-open');
        toggleBtn.classList.toggle('primary', !panel.classList.contains('is-open'));
      });
    }
  }

  return {
    bindEvents,
    clearAllCardsExceptFirst,
    createNewCardForWord,
    generateCardsFromWords,
    showProcessingIndicator,
    showQuickAddResults,
  };
}

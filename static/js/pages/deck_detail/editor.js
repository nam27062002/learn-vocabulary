/* Deck detail card editing modal and deck name inline editor */
import { getCSRFToken } from '../../core/api.js';
import { updateAudioStatusAfterSave } from './audio.js';

export function createCardEditor() {
  let currentEditingCard = null;
  const defsContainer = document.getElementById('modal-definitions-container');

  function updateDefinitionNumbers() {
    if (!defsContainer) return;
    defsContainer.querySelectorAll('.modal-definition-pair').forEach((pair, index) => {
      const span = pair.querySelector('.definition-pair-number');
      if (span) span.textContent = `#${index + 1}`;
    });
  }

  function addDefinitionPair(englishText = '', vietnameseText = '') {
    if (!defsContainer) return;
    const pairDiv = document.createElement('div');
    pairDiv.className = 'modal-definition-pair';
    pairDiv.innerHTML = `
      <div class="definition-pair-header">
        <span class="definition-pair-number">#${defsContainer.children.length + 1}</span>
        <button type="button" class="remove-definition"><i class="fas fa-times"></i></button>
      </div>
      <div class="definition-inputs">
        <div class="definition-input-group">
          <div class="input-label">
            <i class="fas fa-flag text-blue-400"></i>
            <span>English</span>
          </div>
          <textarea class="modal-edit-english-def definition-textarea" rows="2" placeholder="The encountering of risks; a bold undertaking..."></textarea>
        </div>
        <div class="definition-input-group">
          <div class="input-label">
            <i class="fas fa-flag text-red-400"></i>
            <span>Vietnamese</span>
          </div>
          <textarea class="modal-edit-vietnamese-def definition-textarea" rows="2" placeholder="cuộc phiêu lưu"></textarea>
        </div>
      </div>
    `;
    pairDiv.querySelector('.modal-edit-english-def').value = englishText;
    pairDiv.querySelector('.modal-edit-vietnamese-def').value = vietnameseText;
    defsContainer.appendChild(pairDiv);
    updateDefinitionNumbers();
  }

  defsContainer?.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('.remove-definition');
    if (!removeBtn) return;
    if (defsContainer.children.length > 1) {
      removeBtn.closest('.modal-definition-pair')?.remove();
      updateDefinitionNumbers();
    } else {
      window.Notify?.error('At least one definition is required');
    }
  });

  document.getElementById('add-definition-btn')?.addEventListener('click', () => addDefinitionPair());

  function loadDefinitionsToModal(viewMode) {
    if (!defsContainer) return;
    defsContainer.innerHTML = '';
    const definitionElements = viewMode.querySelectorAll('.deck-definition-line');
    const definitions = [];

    for (let i = 0; i < definitionElements.length; i += 2) {
      const englishEl = definitionElements[i];
      const vietnameseEl = definitionElements[i + 1];
      if (!englishEl || !vietnameseEl) continue;

      let englishText = englishEl.textContent.replace(/^English:\s*/i, '').trim();
      let vietnameseText = vietnameseEl.textContent.replace(/^Vietnamese:\s*/i, '').trim();
      const englishSpan = englishEl.querySelector('.deck-definition-label');
      if (englishSpan) englishText = englishEl.textContent.replace(englishSpan.textContent, '').trim();
      const vietnameseSpan = vietnameseEl.querySelector('.deck-definition-label');
      if (vietnameseSpan) vietnameseText = vietnameseEl.textContent.replace(vietnameseSpan.textContent, '').trim();

      if (englishText && vietnameseText) {
        definitions.push({ english: englishText, vietnamese: vietnameseText });
      }
    }

    if (definitions.length === 0) addDefinitionPair('', '');
    else definitions.forEach((def) => addDefinitionPair(def.english, def.vietnamese));
  }

  function showEditCardModal(cardContainer) {
    currentEditingCard = cardContainer;
    const modal = document.getElementById('editCardModal');
    const viewMode = cardContainer.querySelector('.card-view-mode');

    const word = viewMode.querySelector('.dictionary-word-link')?.textContent || '';
    const phonetic = viewMode.querySelector('.deck-phonetic-row span')?.textContent || '';
    const posText = viewMode.querySelector('.deck-part-of-speech')?.textContent || '';
    const partOfSpeech = posText.replace(/[()]/g, '').trim();
    const audioUrl = viewMode.querySelector('.audio-icon-tailwind')?.dataset.audioUrl || '';

    document.getElementById('modal-edit-word').value = word;
    document.getElementById('modal-edit-phonetic').value = phonetic;
    document.getElementById('modal-edit-part-of-speech').value = partOfSpeech.toLowerCase();
    document.getElementById('modal-edit-audio-url').value = audioUrl;

    loadDefinitionsToModal(viewMode);
    modal.style.display = 'block';
    document.body.style.overflow = 'hidden';
  }

  function hideEditCardModal() {
    const modal = document.getElementById('editCardModal');
    if (modal) modal.style.display = 'none';
    document.body.style.overflow = '';
    currentEditingCard = null;
  }

  function updateCardDisplay(cardContainer, cardData) {
    const viewMode = cardContainer.querySelector('.card-view-mode');
    const wordLink = viewMode.querySelector('.dictionary-word-link');
    if (wordLink) {
      wordLink.textContent = cardData.word;
      wordLink.href = `https://dictionary.cambridge.org/dictionary/english/${cardData.word}`;
      wordLink.setAttribute('data-word', cardData.word);
      if (typeof window.DictionaryUtils !== 'undefined') {
        window.DictionaryUtils.enhanceExistingLink(wordLink, cardData.word);
      }
    }

    const posElement = viewMode.querySelector('.deck-part-of-speech');
    if (posElement) {
      if (cardData.part_of_speech) {
        posElement.textContent = `(${cardData.part_of_speech})`;
        posElement.style.display = 'block';
      } else {
        posElement.style.display = 'none';
      }
    }

    const phoneticContainer = viewMode.querySelector('.deck-phonetic-row');
    if (phoneticContainer) {
      const phoneticSpan = phoneticContainer.querySelector('span');
      const audioBtn = phoneticContainer.querySelector('.audio-icon-tailwind');
      if (cardData.phonetic) {
        phoneticSpan.textContent = cardData.phonetic;
        phoneticContainer.style.display = 'flex';
        if (cardData.audio_url && audioBtn) {
          audioBtn.dataset.audioUrl = cardData.audio_url;
          audioBtn.style.display = 'block';
        } else if (audioBtn) {
          audioBtn.style.display = 'none';
        }
      } else {
        phoneticContainer.style.display = 'none';
      }
    }

    viewMode.querySelectorAll('.deck-definition-line, .deck-definition-empty').forEach((el) => el.remove());

    if (cardData.definitions && cardData.definitions.length > 0) {
      cardData.definitions.forEach((def) => {
        const englishDiv = document.createElement('div');
        englishDiv.className = 'deck-definition-line';
        englishDiv.innerHTML = `<span class="deck-definition-label">${window.manual_texts?.english_label || 'English:'}</span> ${def.english_definition}`;

        const vietnameseDiv = document.createElement('div');
        vietnameseDiv.className = 'deck-definition-line';
        vietnameseDiv.innerHTML = `<span class="deck-definition-label">${window.manual_texts?.vietnamese_label || 'Vietnamese:'}</span> ${def.vietnamese_definition}`;

        viewMode.appendChild(englishDiv);
        viewMode.appendChild(vietnameseDiv);
      });
    } else {
      const noDefDiv = document.createElement('div');
      noDefDiv.className = 'deck-definition-empty text-base text-gray-400 leading-relaxed mb-2 italic';
      noDefDiv.textContent = window.manual_texts?.no_definitions_available || 'No definitions available';
      viewMode.appendChild(noDefDiv);
    }

    updateAudioStatusAfterSave(cardContainer, cardData);
  }

  function saveEditCardModal() {
    if (!currentEditingCard) return;

    const formData = {
      card_id: currentEditingCard.dataset.cardId,
      word: document.getElementById('modal-edit-word').value.trim(),
      phonetic: document.getElementById('modal-edit-phonetic').value.trim(),
      part_of_speech: document.getElementById('modal-edit-part-of-speech').value.trim(),
      audio_url: document.getElementById('modal-edit-audio-url').value.trim(),
      definitions: [],
    };

    const englishDefs = document.querySelectorAll('.modal-edit-english-def');
    const vietnameseDefs = document.querySelectorAll('.modal-edit-vietnamese-def');
    for (let i = 0; i < englishDefs.length; i++) {
      const en = englishDefs[i].value.trim();
      const vi = vietnameseDefs[i] ? vietnameseDefs[i].value.trim() : '';
      if (en && vi) formData.definitions.push({ english_definition: en, vietnamese_definition: vi });
    }

    if (!formData.word) {
      window.Notify?.error(window.manual_texts?.word_required || 'Word is required');
      return;
    }
    if (formData.definitions.length === 0) {
      window.Notify?.error(window.manual_texts?.definition_required || 'At least one definition is required');
      return;
    }

    const saveBtn = document.querySelector('.btn-save');
    const originalText = saveBtn.innerHTML;
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    saveBtn.disabled = true;

    fetch('/api/update-flashcard/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCSRFToken(),
      },
      body: JSON.stringify(formData),
    })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) throw new Error('Server did not return JSON response');
        return response.json();
      })
      .then((data) => {
        if (data.success) {
          updateCardDisplay(currentEditingCard, data.card);
          hideEditCardModal();
          window.Notify?.success(window.manual_texts?.card_updated_successfully || 'Card updated successfully!');
        } else {
          window.Notify?.error(data.error || window.manual_texts?.error_updating_card || 'Error updating card');
        }
      })
      .catch((error) => {
        console.error('Error updating card:', error);
        let msg = window.manual_texts?.error_updating_card || 'Error updating card';
        if (error.message.includes('HTTP 405')) msg = window.manual_texts?.method_not_allowed || 'Method not allowed.';
        else if (error.message.includes('HTTP 403')) msg = window.manual_texts?.permission_denied || 'Permission denied.';
        else if (error.message.includes('HTTP 404')) msg = window.manual_texts?.card_not_found || 'Card not found.';
        else if (error.message.includes('JSON')) msg = window.manual_texts?.server_response_error || 'Server response error.';
        window.Notify?.error(msg);
      })
      .finally(() => {
        saveBtn.innerHTML = originalText;
        saveBtn.disabled = false;
      });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const editModal = document.getElementById('editCardModal');
      if (editModal && editModal.style.display === 'block') hideEditCardModal();
    }
  });

  return { showEditCardModal, hideEditCardModal, saveEditCardModal, updateCardDisplay };
}

export function initializeDeckNameEditing() {
  const editBtn = document.getElementById('edit-deck-name-btn');
  const saveBtn = document.getElementById('save-deck-name-btn');
  const cancelBtn = document.getElementById('cancel-deck-edit-btn');
  const deckNameView = document.getElementById('deck-name-view');
  const deckNameEdit = document.getElementById('deck-name-edit');
  const deckNameInput = document.getElementById('deck-name-input');
  if (!editBtn || !saveBtn || !cancelBtn || !deckNameView || !deckNameEdit || !deckNameInput) return;

  let originalName = deckNameInput.value;

  const exitEdit = () => {
    deckNameView.classList.remove('hidden');
    deckNameEdit.classList.add('hidden');
  };

  function saveDeckName() {
    const newName = deckNameInput.value.trim();
    if (!newName) {
      window.Notify?.error(window.manual_texts?.deck_name_required || 'Deck name is required');
      deckNameInput.focus();
      return;
    }
    if (newName === originalName) {
      exitEdit();
      return;
    }

    saveBtn.textContent = window.manual_texts?.saving || 'Saving...';
    saveBtn.disabled = true;
    cancelBtn.disabled = true;

    const pathParts = window.location.pathname.split('/');
    const deckId = pathParts[pathParts.length - 2];

    fetch('/api/update-deck-name/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCSRFToken(),
      },
      body: JSON.stringify({ deck_id: deckId, name: newName }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          deckNameView.querySelector('h1').textContent = data.deck.name;
          originalName = data.deck.name;
          deckNameInput.value = data.deck.name;
          exitEdit();
          window.Notify?.success(window.manual_texts?.deck_name_updated || 'Deck name updated successfully!');
        } else {
          window.Notify?.error(data.error || window.manual_texts?.error_updating_deck || 'Error updating deck name');
        }
      })
      .catch((error) => {
        console.error('Error updating deck name:', error);
        window.Notify?.error(window.manual_texts?.error_updating_deck || 'Error updating deck name');
      })
      .finally(() => {
        saveBtn.textContent = window.manual_texts?.save_deck_name || 'Save Name';
        saveBtn.disabled = false;
        cancelBtn.disabled = false;
      });
  }

  editBtn.addEventListener('click', () => {
    originalName = deckNameInput.value;
    deckNameView.classList.add('hidden');
    deckNameEdit.classList.remove('hidden');
    deckNameInput.focus();
    deckNameInput.select();
  });
  cancelBtn.addEventListener('click', () => {
    deckNameInput.value = originalName;
    exitEdit();
  });
  saveBtn.addEventListener('click', saveDeckName);
  deckNameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveDeckName();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      deckNameInput.value = originalName;
      exitEdit();
    }
  });
}

/* Study page inline edit card modal (shared .modal component, zero inline styles) */
import { renderRevealedWord, resolveAudioUrl } from './question-renderer.js';

export function createStudyEditModal({ state, config, feedback }) {
  let currentEditingCard = null;

  const editButton = document.getElementById('editCardButton');
  const editModal = document.getElementById('editCardModal');
  const closeModalBtn = document.getElementById('closeEditModal');
  const cancelBtn = document.getElementById('cancelEditBtn');
  const saveBtn = document.getElementById('saveEditBtn');

  function openEditModal(card) {
    if (!editModal) return;
    currentEditingCard = card;
    document.getElementById('cardMoreMenu')?.classList.add('hidden');

    document.getElementById('editWord').value = card.word || '';
    document.getElementById('editPartOfSpeech').value = card.part_of_speech || '';
    document.getElementById('editPhonetic').value = card.phonetic || '';
    document.getElementById('editAudioUrl').value = card.audio_url || '';

    const firstDef = card.definitions?.[0] || { english_definition: '', vietnamese_definition: '' };
    document.getElementById('editEnglishDefinition').value = firstDef.english_definition || '';
    document.getElementById('editVietnameseDefinition').value = firstDef.vietnamese_definition || '';

    editModal.classList.add('is-open');
    setTimeout(() => document.getElementById('editWord')?.focus(), 40);
  }

  function closeEditModal() {
    editModal?.classList.remove('is-open');
    currentEditingCard = null;
  }

  function updateStudyCardDisplay(updatedCard) {
    const q = state.currentQuestion;
    if (q && q.id === updatedCard.id) {
      q.word = updatedCard.word;
      q.part_of_speech = updatedCard.part_of_speech;
      q.phonetic = updatedCard.phonetic;
      q.audio_url = updatedCard.audio_url;
      q.definitions = updatedCard.definitions;
    }

    renderRevealedWord(document.getElementById('cardWord'), updatedCard);
    feedback.displayCefrLevel(updatedCard.cefr_level);

    const cardPhoneticEl = document.getElementById('cardPhonetic');
    if (cardPhoneticEl) {
      cardPhoneticEl.textContent = updatedCard.phonetic ? `/${updatedCard.phonetic}/` : '';
      cardPhoneticEl.classList.toggle('hidden', !updatedCard.phonetic);
    }

    const cardDefsEl = document.getElementById('cardDefs');
    if (cardDefsEl && updatedCard.definitions) {
      cardDefsEl.innerHTML = feedback.renderStudyDefinitions(updatedCard.definitions);
      cardDefsEl.classList.add('show');
    }

    const audioButton = document.getElementById('audioButton');
    if (audioButton) {
      audioButton.classList.toggle('hidden', !updatedCard.audio_url);
      if (updatedCard.audio_url) {
        audioButton.onclick = () => new Audio(resolveAudioUrl(updatedCard.audio_url)).play().catch(() => {});
      }
    }
  }

  function saveCardChanges() {
    if (!currentEditingCard) return;

    const formData = {
      card_id: currentEditingCard.id,
      word: document.getElementById('editWord').value.trim(),
      part_of_speech: document.getElementById('editPartOfSpeech').value.trim(),
      phonetic: document.getElementById('editPhonetic').value.trim(),
      audio_url: document.getElementById('editAudioUrl').value.trim(),
      definitions: [],
    };

    const enDef = document.getElementById('editEnglishDefinition').value.trim();
    const viDef = document.getElementById('editVietnameseDefinition').value.trim();
    if (enDef || viDef) {
      formData.definitions.push({ english_definition: enDef, vietnamese_definition: viDef });
    }

    if (!formData.word) {
      window.Notify?.error('Word is required.');
      return;
    }
    if (formData.definitions.length === 0) {
      window.Notify?.error('At least one definition is required.');
      return;
    }

    const originalText = saveBtn.textContent;
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;

    fetch('/api/update-flashcard/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify(formData),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (!data.success) throw new Error(data.error || 'Could not update card.');
        updateStudyCardDisplay(data.card);
        closeEditModal();
        window.Notify?.success('Card updated.');
      })
      .catch((error) => window.Notify?.error(error.message || 'Could not update card.'))
      .finally(() => {
        saveBtn.textContent = originalText;
        saveBtn.disabled = false;
      });
  }

  if (editButton && editModal) {
    editButton.addEventListener('click', () => {
      if (state.currentQuestion) openEditModal(state.currentQuestion);
    });
    closeModalBtn?.addEventListener('click', closeEditModal);
    cancelBtn?.addEventListener('click', closeEditModal);
    saveBtn?.addEventListener('click', saveCardChanges);
    editModal.querySelector('[data-close-edit]')?.addEventListener('click', closeEditModal);
  }

  return {
    showEditButton: () => {},
    hideEditButton: () => {},
    isOpen: () => Boolean(editModal?.classList.contains('is-open')),
    close: closeEditModal,
  };
}

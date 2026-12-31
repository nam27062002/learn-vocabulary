/* Study page inline edit card modal */

export function createStudyEditModal({ state, config, feedback }) {
  let currentEditingCard = null;

  const editButton = document.getElementById('editCardButton');
  const editModal = document.getElementById('editCardModal');
  const closeModalBtn = document.getElementById('closeEditModal');
  const cancelBtn = document.getElementById('cancelEditBtn');
  const saveBtn = document.getElementById('saveEditBtn');

  function showStudyMessage(message, type = 'info') {
    let messageEl = document.querySelector('.study-edit-message');
    if (!messageEl) {
      messageEl = document.createElement('div');
      document.body.appendChild(messageEl);
    }
    const bg =
      type === 'success'
        ? 'linear-gradient(135deg, #10b981, #059669)'
        : type === 'error'
          ? 'linear-gradient(135deg, #ef4444, #dc2626)'
          : 'linear-gradient(135deg, #6366f1, #8b5cf6)';

    messageEl.className = `study-edit-message ${type}`;
    messageEl.textContent = message;
    messageEl.style.cssText = `
      position: fixed; top: 20px; right: 20px; padding: 12px 20px;
      border-radius: 8px; color: white; font-weight: 600; z-index: 10001;
      animation: slideInRight 0.3s ease; max-width: 300px; word-wrap: break-word;
      background: ${bg};
    `;
    setTimeout(() => {
      if (!messageEl) return;
      messageEl.style.animation = 'slideOutRight 0.3s ease';
      setTimeout(() => messageEl.remove(), 300);
    }, 3000);
  }

  function showEditButton() {
    if (editButton && state.currentQuestion) editButton.style.display = 'flex';
  }

  function hideEditButton() {
    if (editButton) editButton.style.display = 'none';
  }

  function openEditModal(card) {
    if (!editModal) return;
    currentEditingCard = card;

    document.getElementById('editWord').value = card.word || '';
    document.getElementById('editPartOfSpeech').value = card.part_of_speech || '';
    document.getElementById('editPhonetic').value = card.phonetic || '';
    document.getElementById('editAudioUrl').value = card.audio_url || '';

    const firstDef = card.definitions?.[0] || { english_definition: '', vietnamese_definition: '' };
    document.getElementById('editEnglishDefinition').value = firstDef.english_definition || '';
    document.getElementById('editVietnameseDefinition').value = firstDef.vietnamese_definition || '';

    editModal.style.display = 'block';
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('editWord')?.focus(), 100);
  }

  function closeEditModal() {
    if (!editModal) return;
    editModal.style.display = 'none';
    document.body.style.overflow = 'auto';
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

    const cardWordEl = document.getElementById('cardWord');
    if (cardWordEl && q?.type !== 'dictation') {
      if (q?.type === 'mc') {
        cardWordEl.innerHTML = updatedCard.definitions
          .map(
            (def) => `<div class="definition-item">
              <strong>${def.english_definition}</strong><br>
              <span class="vietnamese-def">${def.vietnamese_definition}</span>
            </div>`,
          )
          .join('');
      } else {
        cardWordEl.innerHTML = `
          <a href="https://dictionary.cambridge.org/dictionary/english/${updatedCard.word}"
             target="_blank" class="dictionary-word-link">${updatedCard.word}</a>
        `;
      }
      if (updatedCard.part_of_speech && q?.type === 'type') {
        cardWordEl.innerHTML += ` <span class="part-of-speech">(${updatedCard.part_of_speech})</span>`;
      }
    }

    feedback.displayCefrLevel(updatedCard.cefr_level);

    const cardPhoneticEl = document.getElementById('cardPhonetic');
    if (cardPhoneticEl) {
      if (updatedCard.phonetic) {
        cardPhoneticEl.textContent = updatedCard.phonetic;
        cardPhoneticEl.style.display = 'block';
      } else {
        cardPhoneticEl.style.display = 'none';
      }
    }

    const cardDefsEl = document.getElementById('cardDefs');
    if (cardDefsEl && q?.type === 'type') {
      cardDefsEl.innerHTML = feedback.renderStudyDefinitions(updatedCard.definitions);
    }

    const audioButton = document.getElementById('audioButton');
    if (audioButton) {
      if (updatedCard.audio_url) {
        audioButton.style.display = 'flex';
        audioButton.onclick = () => {
          const url = typeof window.resolveAudioUrl === 'function'
            ? window.resolveAudioUrl(updatedCard.audio_url)
            : updatedCard.audio_url;
          new Audio(url).play().catch(() => {});
        };
      } else {
        audioButton.style.display = 'none';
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

    const englishDef = document.getElementById('editEnglishDefinition').value.trim();
    const vietnameseDef = document.getElementById('editVietnameseDefinition').value.trim();
    if (englishDef || vietnameseDef) {
      formData.definitions.push({ english_definition: englishDef, vietnamese_definition: vietnameseDef });
    }

    if (!formData.word) {
      showStudyMessage('Word is required', 'error');
      return;
    }
    if (formData.definitions.length === 0) {
      showStudyMessage('At least one definition is required', 'error');
      return;
    }

    const originalText = saveBtn.innerHTML;
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    saveBtn.disabled = true;

    fetch('/api/update-flashcard/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': config.csrfToken,
      },
      body: JSON.stringify(formData),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return res.json();
      })
      .then((data) => {
        if (!data.success) throw new Error(data.error || 'Failed to update card');
        updateStudyCardDisplay(data.card);
        closeEditModal();
        showStudyMessage('Card updated successfully!', 'success');
      })
      .catch((error) => {
        console.error('Error updating card:', error);
        showStudyMessage(error.message || 'Error updating card', 'error');
      })
      .finally(() => {
        saveBtn.innerHTML = originalText;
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
    editModal.addEventListener('click', (e) => { if (e.target === editModal) closeEditModal(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && editModal.style.display !== 'none') closeEditModal();
    });
  }

  return { showEditButton, hideEditButton };
}

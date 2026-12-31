/* Deck detail page — scannable word list, filter, rename, edit, delete, curation, audio & image tools */
import { apiFetch, getCSRFToken } from '../../core/api.js';
import { escapeHtml } from '../../core/dom.js';
import { iconSvg } from '../../core/icons.js';

function playAudioUrl(url) {
  if (!url) return;
  const resolved = typeof window.resolveAudioUrl === 'function' ? window.resolveAudioUrl(url) : url;
  new Audio(resolved).play().catch(() => window.Notify?.error('Could not play audio.'));
}

function createProgressToast(title) {
  const box = document.createElement('div');
  box.className = 'audio-fetch-progress';
  box.innerHTML = `
    <div class="progress-header">
      <span class="progress-title">${escapeHtml(title)}</span>
      <button type="button" class="close-btn" aria-label="Close">${iconSvg('x', 14)}</button>
    </div>
    <div class="progress-bar"><div class="progress-fill" style="width: 0%"></div></div>
    <div class="progress-text"><span class="current-word">Starting...</span></div>
  `;
  box.querySelector('.close-btn')?.addEventListener('click', () => box.remove());
  document.body.appendChild(box);
  return box;
}

document.addEventListener('DOMContentLoaded', () => {
  const root = document.querySelector('[data-deck-id]');
  const deckId = root?.dataset.deckId;
  const tbody = document.getElementById('deckWordsBody');

  // Tools dropdown
  const toolsToggle = document.getElementById('deck-tools-toggle');
  const toolsMenu = document.getElementById('deck-tools-menu');
  toolsToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = toolsMenu?.classList.contains('hidden');
    toolsMenu?.classList.toggle('hidden', !open);
    toolsToggle.setAttribute('aria-expanded', String(Boolean(open)));
  });
  document.addEventListener('click', (e) => {
    if (toolsMenu && !toolsMenu.contains(e.target) && !toolsToggle?.contains(e.target)) {
      toolsMenu.classList.add('hidden');
      toolsToggle?.setAttribute('aria-expanded', 'false');
    }
  });

  // Inline word filter
  const filterInput = document.getElementById('deckWordFilter');
  const clearFilterBtn = document.getElementById('clearDeckWordFilter');
  function applyFilter(query) {
    const q = query.trim().toLowerCase();
    tbody?.querySelectorAll('tr[data-card-id]').forEach((row) => {
      const text = `${row.dataset.wordLower || ''} ${(row.dataset.enDef || '').toLowerCase()} ${(row.dataset.viDef || '').toLowerCase()}`;
      row.classList.toggle('hidden', q !== '' && !text.includes(q));
    });
    clearFilterBtn?.classList.toggle('hidden', q === '');
  }
  filterInput?.addEventListener('input', (e) => applyFilter(e.target.value));
  clearFilterBtn?.addEventListener('click', () => {
    if (filterInput) filterInput.value = '';
    applyFilter('');
    filterInput?.focus();
  });

  // Rename deck
  const nameView = document.getElementById('deck-name-view');
  const nameEdit = document.getElementById('deck-name-edit');
  const nameInput = document.getElementById('deck-name-input');
  const titleText = document.getElementById('deck-title-text');

  document.getElementById('edit-deck-name-btn')?.addEventListener('click', () => {
    nameView?.classList.add('hidden');
    nameEdit?.classList.remove('hidden');
    nameInput?.focus();
    nameInput?.select();
  });
  document.getElementById('cancel-deck-edit-btn')?.addEventListener('click', () => {
    nameEdit?.classList.add('hidden');
    nameView?.classList.remove('hidden');
    if (nameInput && titleText) nameInput.value = titleText.textContent.trim();
  });
  document.getElementById('save-deck-name-btn')?.addEventListener('click', async () => {
    const newName = nameInput?.value.trim() || '';
    if (!newName) {
      window.Notify?.error('Deck name is required.');
      return;
    }
    try {
      const data = await apiFetch('/api/update-deck-name/', {
        method: 'POST',
        body: JSON.stringify({ deck_id: deckId, name: newName }),
      });
      if (!data.success) throw new Error(data.error || 'Could not rename deck.');
      if (titleText) titleText.textContent = newName;
      nameEdit?.classList.add('hidden');
      nameView?.classList.remove('hidden');
      window.Notify?.success('Deck renamed.');
    } catch (err) {
      window.Notify?.error(err.message || 'Could not rename deck.');
    }
  });

  // Edit card modal
  const editModal = document.getElementById('editCardModal');
  const saveCardBtn = document.getElementById('saveDeckCardBtn');
  let editingRow = null;

  function openEdit(row) {
    editingRow = row;
    document.getElementById('modalEditWord').value = row.dataset.word || '';
    document.getElementById('modalEditPos').value = row.dataset.pos || '';
    document.getElementById('modalEditPhonetic').value = row.dataset.phonetic || '';
    document.getElementById('modalEditAudioUrl').value = row.dataset.audioUrl || '';
    document.getElementById('modalEditEnDef').value = row.dataset.enDef || '';
    document.getElementById('modalEditViDef').value = row.dataset.viDef || '';
    editModal?.classList.add('is-open');
    setTimeout(() => document.getElementById('modalEditWord')?.focus(), 40);
  }
  function closeEdit() {
    editModal?.classList.remove('is-open');
    editingRow = null;
  }

  async function saveEdit() {
    if (!editingRow) return;
    const cardId = editingRow.dataset.cardId;
    const word = document.getElementById('modalEditWord').value.trim();
    const pos = document.getElementById('modalEditPos').value.trim();
    const phonetic = document.getElementById('modalEditPhonetic').value.trim();
    const audioUrl = document.getElementById('modalEditAudioUrl').value.trim();
    const enDef = document.getElementById('modalEditEnDef').value.trim();
    const viDef = document.getElementById('modalEditViDef').value.trim();

    if (!word || (!enDef && !viDef)) {
      window.Notify?.error('Word and definition are required.');
      return;
    }

    saveCardBtn.disabled = true;
    saveCardBtn.textContent = 'Saving...';
    try {
      const data = await apiFetch('/api/update-flashcard/', {
        method: 'POST',
        body: JSON.stringify({
          card_id: cardId,
          word,
          part_of_speech: pos,
          phonetic,
          audio_url: audioUrl,
          definitions: [{ english_definition: enDef, vietnamese_definition: viDef }],
        }),
      });
      if (!data.success) throw new Error(data.error || 'Could not update card.');
      editingRow.dataset.word = word;
      editingRow.dataset.wordLower = word.toLowerCase();
      editingRow.dataset.pos = pos;
      editingRow.dataset.phonetic = phonetic;
      editingRow.dataset.audioUrl = audioUrl;
      editingRow.dataset.enDef = enDef;
      editingRow.dataset.viDef = viDef;

      const link = editingRow.querySelector('.dictionary-word-link');
      if (link) {
        link.textContent = word;
        link.href = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(word)}`;
      }
      const defsCell = editingRow.querySelector('.card-defs-cell');
      if (defsCell) {
        defsCell.innerHTML = `<div><div class="text-sm">${escapeHtml(enDef)}</div><div class="text-xs text-muted">${escapeHtml(viDef)}</div></div>`;
      }
      closeEdit();
      window.Notify?.success('Card updated.');
    } catch (err) {
      window.Notify?.error(err.message || 'Could not update card.');
    } finally {
      saveCardBtn.disabled = false;
      saveCardBtn.textContent = 'Save changes';
    }
  }

  // Delete card modal
  const deleteModal = document.getElementById('deleteCardModal');
  const deleteWordEl = document.getElementById('deleteCardWord');
  const confirmDeleteBtn = document.getElementById('confirmDeleteCardBtn');
  let deletingRow = null;

  function openDelete(row) {
    deletingRow = row;
    if (deleteWordEl) deleteWordEl.textContent = row.dataset.word || '';
    deleteModal?.classList.add('is-open');
  }
  function closeDelete() {
    deleteModal?.classList.remove('is-open');
    deletingRow = null;
  }
  async function confirmDelete() {
    if (!deletingRow) return;
    const cardId = deletingRow.dataset.cardId;
    confirmDeleteBtn.disabled = true;
    try {
      const data = await apiFetch('/api/delete-flashcard/', {
        method: 'POST',
        body: JSON.stringify({ card_id: cardId }),
      });
      if (!data.success) throw new Error(data.error || 'Could not delete card.');
      deletingRow.remove();
      const countEl = document.getElementById('deck-card-count');
      if (countEl) countEl.textContent = String(tbody?.querySelectorAll('tr[data-card-id]').length || 0);
      closeDelete();
      window.Notify?.success('Card deleted.');
    } catch (err) {
      window.Notify?.error(err.message || 'Could not delete card.');
    } finally {
      confirmDeleteBtn.disabled = false;
    }
  }

  // Hydrate initial favorite & blacklist states
  const cardIds = Array.from(tbody?.querySelectorAll('tr[data-card-id]') || []).map((r) => r.dataset.cardId);
  if (cardIds.length) {
    const qs = cardIds.map((id) => `card_ids[]=${encodeURIComponent(id)}`).join('&');
    fetch(`/api/favorites/check/?${qs}`)
      .then((r) => r.json())
      .then((data) => {
        if (!data.success || !data.favorites) return;
        Object.entries(data.favorites).forEach(([id, isFav]) => {
          const btn = tbody?.querySelector(`.favorite-btn[data-card-id="${id}"]`);
          if (btn) {
            btn.classList.toggle('icon-btn--active', Boolean(isFav));
            btn.innerHTML = iconSvg(isFav ? 'heart-filled' : 'heart', 16);
          }
        });
      })
      .catch(() => {});

    fetch(`/api/blacklist/check/?${qs}`)
      .then((r) => r.json())
      .then((data) => {
        if (!data.success || !data.blacklists) return;
        Object.entries(data.blacklists).forEach(([id, isBl]) => {
          const btn = tbody?.querySelector(`.blacklist-btn[data-card-id="${id}"]`);
          if (btn) btn.classList.toggle('icon-btn--danger', Boolean(isBl));
        });
      })
      .catch(() => {});
  }

  // Row event delegation
  tbody?.addEventListener('click', async (e) => {
    const row = e.target.closest('tr[data-card-id]');
    if (!row) return;

    const audioBtn = e.target.closest('.audio-play-btn');
    if (audioBtn) {
      playAudioUrl(audioBtn.dataset.audioUrl);
      return;
    }

    const exBtn = e.target.closest('.deck-example-audio-btn');
    if (exBtn) {
      window.speakText?.(exBtn.dataset.exampleSentence || '');
      return;
    }

    if (e.target.closest('.edit-card-btn')) {
      openEdit(row);
      return;
    }

    if (e.target.closest('.delete-card-btn')) {
      openDelete(row);
      return;
    }

    const enhBtn = e.target.closest('.enhanced-audio-btn');
    if (enhBtn && window.EnhancedAudioManager) {
      window.EnhancedAudioManager.showAudioSelectionModal(enhBtn.dataset.cardId, enhBtn.dataset.word);
      return;
    }

    const favBtn = e.target.closest('.favorite-btn');
    if (favBtn) {
      favBtn.disabled = true;
      try {
        const data = await apiFetch('/api/favorites/toggle/', {
          method: 'POST',
          body: JSON.stringify({ card_id: favBtn.dataset.cardId }),
        });
        if (data.success) {
          favBtn.classList.toggle('icon-btn--active', Boolean(data.is_favorited));
          favBtn.innerHTML = iconSvg(data.is_favorited ? 'heart-filled' : 'heart', 16);
          window.updateFavoritesCount?.();
          window.Notify?.success(data.is_favorited ? 'Added to favorites.' : 'Removed from favorites.');
        }
      } finally {
        favBtn.disabled = false;
      }
      return;
    }

    const blBtn = e.target.closest('.blacklist-btn');
    if (blBtn) {
      blBtn.disabled = true;
      try {
        const data = await apiFetch('/api/blacklist/toggle/', {
          method: 'POST',
          body: JSON.stringify({ card_id: blBtn.dataset.cardId }),
        });
        if (data.success) {
          blBtn.classList.toggle('icon-btn--danger', Boolean(data.is_blacklisted));
          window.Notify?.success(data.is_blacklisted ? 'Added to blacklist.' : 'Removed from blacklist.');
        }
      } finally {
        blBtn.disabled = false;
      }
    }
  });

  // Modal actions + Escape
  document.addEventListener('click', (e) => {
    const action = e.target.closest('[data-modal-action]')?.dataset.modalAction;
    if (action === 'close-edit') closeEdit();
    if (action === 'save-edit') saveEdit();
    if (action === 'close-delete') closeDelete();
    if (action === 'confirm-delete') confirmDelete();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeEdit();
      closeDelete();
    }
  });

  // Bulk fetch missing audio
  document.getElementById('fetch-missing-audio-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    toolsMenu?.classList.add('hidden');
    btn.disabled = true;
    const box = createProgressToast('Fetching missing audio...');
    try {
      const data = await apiFetch('/api/fetch-missing-audio/', {
        method: 'POST',
        body: JSON.stringify({ deck_id: deckId }),
      });
      box.querySelector('.progress-fill').style.width = '100%';
      if (data.success) {
        box.querySelector('.current-word').textContent = `Updated ${data.updated_count || 0} cards.`;
        window.Notify?.success(`Updated audio for ${data.updated_count || 0} cards.`);
        if (data.updated_count > 0) setTimeout(() => window.location.reload(), 1200);
      } else {
        window.Notify?.error(data.error || 'Audio fetch failed.');
      }
    } catch {
      window.Notify?.error('Audio fetch failed.');
    } finally {
      btn.disabled = false;
      setTimeout(() => box.remove(), 2500);
    }
  });

  // Bulk fetch missing images
  document.getElementById('fetch-missing-images-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    toolsMenu?.classList.add('hidden');
    const missing = Array.from(tbody?.querySelectorAll('tr[data-has-image="false"]') || []).map((r) => r.dataset.cardId);
    if (!missing.length) {
      window.Notify?.info('All cards already have images.');
      return;
    }
    btn.disabled = true;
    const box = createProgressToast(`Generating images (0/${missing.length})`);
    const fill = box.querySelector('.progress-fill');
    const titleEl = box.querySelector('.progress-title');
    const wordEl = box.querySelector('.current-word');
    let generated = 0;

    try {
      for (let i = 0; i < missing.length; i++) {
        wordEl.textContent = `Generating ${i + 1}/${missing.length}...`;
        try {
          const res = await fetch('/api/ai/save-generated-image/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': getCSRFToken() },
            body: JSON.stringify({ flashcard_id: missing[i] }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success) generated++;
          }
        } catch { /* continue */ }
        fill.style.width = `${Math.round(((i + 1) / missing.length) * 100)}%`;
        titleEl.textContent = `Generating images (${i + 1}/${missing.length})`;
      }
      if (generated > 0) {
        window.Notify?.success(`Generated ${generated} images.`);
        setTimeout(() => window.location.reload(), 1200);
      } else {
        window.Notify?.info('No images could be generated.');
      }
    } finally {
      btn.disabled = false;
      setTimeout(() => box.remove(), 2500);
    }
  });

  // Compatibility hook for EnhancedAudioManager
  window.updateCardDisplayForAudio = (cardId, updatedData) => {
    const row = tbody?.querySelector(`tr[data-card-id="${cardId}"]`);
    if (!row || !updatedData?.audio_url) return;
    row.dataset.audioUrl = updatedData.audio_url;
    const btn = row.querySelector('.audio-play-btn');
    if (btn) btn.dataset.audioUrl = updatedData.audio_url;
    else window.location.reload();
  };
});

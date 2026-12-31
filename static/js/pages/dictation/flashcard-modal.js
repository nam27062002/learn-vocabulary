/* Dictation Add-to-Flashcard modal controller */

function escHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function createFlashcardModal(config) {
  const fcModal = document.getElementById('fcModal');
  const fcModalClose = document.getElementById('fcModalClose');
  const fcCancelBtn = document.getElementById('fcCancelBtn');
  const fcSaveBtn = document.getElementById('fcSaveBtn');
  const fcWord = document.getElementById('fcWord');
  const fcPhonetic = document.getElementById('fcPhonetic');
  const fcPos = document.getElementById('fcPos');
  const fcLoading = document.getElementById('fcLoading');
  const fcFields = document.getElementById('fcFields');
  const fcEnDef = document.getElementById('fcEnDef');
  const fcViDef = document.getElementById('fcViDef');
  const fcDeckSelect = document.getElementById('fcDeckSelect');
  const fcExistsNote = document.getElementById('fcExistsNote');
  const fcSaveStatus = document.getElementById('fcSaveStatus');

  let fcCurrentWord = '';
  let fcCurrentAudio = '';
  let fcCurrentPos = '';
  let decksCache = null;

  async function fetchWordDetails(word) {
    try {
      const resp = await fetch(`${config.wordDetailsUrl}?word=${encodeURIComponent(word)}`);
      return resp.ok ? resp.json() : null;
    } catch { return null; }
  }

  async function fetchViTranslation(word) {
    try {
      const resp = await fetch(`/api/translate-to-vietnamese/?text=${encodeURIComponent(word)}`);
      return resp.ok ? resp.json() : null;
    } catch { return null; }
  }

  async function checkWordExists(word) {
    try {
      const resp = await fetch(`${config.checkWordUrl}?word=${encodeURIComponent(word)}`);
      return resp.ok ? (await resp.json()).exists : false;
    } catch { return false; }
  }

  async function loadDecks() {
    if (decksCache) return decksCache;
    try {
      const resp = await fetch(config.decksUrl);
      decksCache = resp.ok ? (await resp.json()).decks : [];
      return decksCache;
    } catch { return []; }
  }

  function closeModal() {
    fcModal?.classList.add('hidden');
  }

  async function openAddWord(word) {
    fcCurrentWord = word.toLowerCase().trim();
    fcCurrentAudio = '';
    fcCurrentPos = '';

    fcWord.textContent = fcCurrentWord;
    fcPhonetic.textContent = '';
    fcPos.textContent = '';
    fcEnDef.value = '';
    fcViDef.value = '';
    fcSaveStatus.textContent = '';
    fcExistsNote.classList.add('hidden');
    fcLoading.classList.remove('hidden');
    fcFields.classList.add('hidden');
    fcSaveBtn.disabled = true;
    fcModal.classList.remove('hidden');

    const [details, viResp, exists, decks] = await Promise.all([
      fetchWordDetails(fcCurrentWord),
      fetchViTranslation(fcCurrentWord),
      checkWordExists(fcCurrentWord),
      loadDecks(),
    ]);

    fcLoading.classList.add('hidden');
    fcFields.classList.remove('hidden');

    if (details && !details.error) {
      const ph = details.phonetics?.find((p) => p.text) || {};
      fcPhonetic.textContent = ph.text || '';
      fcCurrentAudio = details.phonetics?.find((p) => p.audio)?.audio || '';

      const meaning = details.meanings?.[0] || {};
      fcCurrentPos = meaning.part_of_speech || '';
      fcPos.textContent = fcCurrentPos;
      fcPos.style.display = fcCurrentPos ? '' : 'none';

      const defObj = meaning.definitions?.[0] || {};
      fcEnDef.value = defObj.en || '';
    }

    if (viResp && !viResp.error) {
      fcViDef.value = viResp.translated_text || '';
    }

    fcDeckSelect.innerHTML = '';
    if (decks.length === 0) {
      fcDeckSelect.innerHTML = '<option value="">No decks — create one first</option>';
    } else {
      decks.forEach((d, i) => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        if (i === 0) opt.selected = true;
        fcDeckSelect.appendChild(opt);
      });
      fcSaveBtn.disabled = false;
    }

    if (exists) fcExistsNote.classList.remove('hidden');
  }

  fcModalClose?.addEventListener('click', closeModal);
  fcCancelBtn?.addEventListener('click', closeModal);
  fcModal?.addEventListener('click', (e) => { if (e.target === fcModal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  fcSaveBtn?.addEventListener('click', async () => {
    const deckId = fcDeckSelect.value;
    if (!deckId || !fcCurrentWord) return;

    fcSaveBtn.disabled = true;
    fcSaveStatus.textContent = 'Saving…';

    const form = new FormData();
    form.append('deck_id', deckId);
    form.append('flashcards-0-word', fcCurrentWord);
    form.append('flashcards-0-phonetic', fcPhonetic.textContent || '');
    form.append('flashcards-0-part_of_speech', fcCurrentPos || '');
    form.append('flashcards-0-english_definition', fcEnDef.value.trim());
    form.append('flashcards-0-vietnamese_definition', fcViDef.value.trim());
    form.append('flashcards-0-audio_url', fcCurrentAudio || '');

    try {
      const resp = await fetch(config.saveFlashcardUrl, {
        method: 'POST',
        headers: { 'X-CSRFToken': config.csrfToken },
        body: form,
      });
      const data = await resp.json();
      if (data.success) {
        fcSaveStatus.innerHTML = '<span class="text-green-600 font-semibold">✓ Saved!</span>';
        document.querySelectorAll(`.token-add-btn[data-word="${CSS.escape(fcCurrentWord)}"]`).forEach((btn) => {
          btn.textContent = '✓';
          btn.classList.add('added');
        });
        setTimeout(closeModal, 900);
      } else {
        fcSaveStatus.innerHTML = `<span class="text-red-500">${escHtml(data.error || 'Error')}</span>`;
        fcSaveBtn.disabled = false;
      }
    } catch {
      fcSaveStatus.innerHTML = '<span class="text-red-500">Network error</span>';
      fcSaveBtn.disabled = false;
    }
  });

  function createAddWordButton(word) {
    const btn = document.createElement('button');
    btn.className = 'token-add-btn';
    btn.title = `Add "${word}" to flashcards`;
    btn.dataset.word = word;
    btn.textContent = '+';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!btn.classList.contains('added')) openAddWord(word);
    });
    return btn;
  }

  return { openAddWord, closeModal, createAddWordButton };
}

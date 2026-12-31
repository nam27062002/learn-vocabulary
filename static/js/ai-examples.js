/* Context examples modal controller (uses shared .modal CSS, zero inline style injection) */

(function () {
  'use strict';

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function buildSentenceLi(sentence, word, index) {
    const li = document.createElement('li');
    const num = document.createElement('span');
    num.className = 'text-xs text-muted';
    num.textContent = `${index + 1}. `;
    li.appendChild(num);

    const re = new RegExp(`(${escapeRegex(word)})`, 'gi');
    sentence.split(re).forEach((part) => {
      if (re.test(part)) {
        const strong = document.createElement('strong');
        strong.textContent = part;
        li.appendChild(strong);
      } else {
        li.appendChild(document.createTextNode(part));
      }
      re.lastIndex = 0;
    });
    return li;
  }

  function openAiExamplesModal(word) {
    const modal = document.getElementById('aiExamplesModal');
    const loading = document.getElementById('aiExamplesLoading');
    const list = document.getElementById('aiExamplesList');
    const errorEl = document.getElementById('aiExamplesError');
    const wordEl = document.getElementById('aiExamplesWord');
    if (!modal) return;

    if (wordEl) wordEl.textContent = word;
    if (loading) loading.style.display = 'flex';
    list?.classList.add('hidden');
    if (list) list.innerHTML = '';
    errorEl?.classList.add('hidden');
    modal.classList.add('is-open');

    fetch('/api/ai/word-examples/?word=' + encodeURIComponent(word))
      .then((r) => r.json())
      .then((data) => {
        if (loading) loading.style.display = 'none';
        if (data.success && data.sentences?.length && list) {
          data.sentences.forEach((s, i) => list.appendChild(buildSentenceLi(s, word, i)));
          list.classList.remove('hidden');
        } else if (errorEl) {
          errorEl.textContent = data.error || 'No examples returned.';
          errorEl.classList.remove('hidden');
        }
      })
      .catch(() => {
        if (loading) loading.style.display = 'none';
        if (errorEl) {
          errorEl.textContent = 'Could not load context examples.';
          errorEl.classList.remove('hidden');
        }
      });
  }

  function closeAiExamplesModal() {
    document.getElementById('aiExamplesModal')?.classList.remove('is-open');
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('closeAiExamplesModal')?.addEventListener('click', closeAiExamplesModal);
    document.getElementById('aiExamplesOverlay')?.addEventListener('click', closeAiExamplesModal);

    document.addEventListener('keydown', (e) => {
      const modal = document.getElementById('aiExamplesModal');
      if (e.key === 'Escape' && modal?.classList.contains('is-open')) {
        closeAiExamplesModal();
      }
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.ai-examples-btn');
      if (btn?.dataset.word) openAiExamplesModal(btn.dataset.word);
    });

    document.getElementById('aiExamplesButton')?.addEventListener('click', () => {
      const raw = document.getElementById('cardWord')?.querySelector('a')?.textContent
        || document.getElementById('cardWord')?.textContent
        || '';
      const word = raw.trim();
      if (word) openAiExamplesModal(word);
    });
  });
})();

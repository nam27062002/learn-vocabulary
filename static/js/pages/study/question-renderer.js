/* Study question & answer UI renderers (MC, dictation, typing, retype, reveal) */
import { abbreviatePartOfSpeech } from './state.js';

export function resolveAudioUrl(url) {
  return typeof window.resolveAudioUrl === 'function' ? window.resolveAudioUrl(url) : url;
}

export function renderRevealedWord(cardWordEl, q) {
  if (!cardWordEl) return;
  cardWordEl.style.display = '';
  if (!q.word) return;

  if (typeof window.DictionaryUtils !== 'undefined') {
    const wordLink = window.DictionaryUtils.createDictionaryLink(q.word, {
      className: 'word-link',
      text: q.word,
    });
    const strongEl = document.createElement('strong');
    strongEl.appendChild(wordLink);
    if (q.part_of_speech) {
      const posSpan = document.createElement('span');
      posSpan.textContent = ` (${abbreviatePartOfSpeech(q.part_of_speech)})`;
      posSpan.style.cssText = 'font-style: italic; color: var(--primary-color); font-weight: normal; font-size: 0.7em;';
      strongEl.appendChild(posSpan);
    }
    cardWordEl.innerHTML = '';
    cardWordEl.appendChild(strongEl);
    return;
  }

  const cambridgeUrl = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(q.word)}`;
  const posHtml = q.part_of_speech
    ? ` <span style="font-style: italic; color: var(--primary-color); font-weight: normal; font-size: 0.7em;">(${abbreviatePartOfSpeech(q.part_of_speech)})</span>`
    : '';
  cardWordEl.innerHTML = `<a href="${cambridgeUrl}" target="_blank" class="word-link"><strong>${q.word}${posHtml}</strong></a>`;
}

export function renderRetypePrompt({ optionsArea, expectedAnswer, config, feedback, audioFeedback, onComplete }) {
  const gradeButtons = document.getElementById('gradeButtons');
  if (gradeButtons) {
    gradeButtons.classList.remove('show');
    gradeButtons.classList.add('hidden');
  }
  if (!optionsArea) return;

  optionsArea.innerHTML = '';
  optionsArea.style.display = '';
  optionsArea.style.minHeight = '';

  const retypeMessage = document.createElement('p');
  retypeMessage.textContent = 'Retype the full word to continue:';
  retypeMessage.className = 'retype-prompt';
  optionsArea.appendChild(retypeMessage);

  const inputRow = document.createElement('div');
  inputRow.className = 'input-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.placeholder = config.labels.placeholder || '';
  inp.className = 'type-input';

  const btn = document.createElement('button');
  btn.textContent = config.labels.check || 'Check';
  btn.className = 'check-btn';

  const handleRetype = () => {
    if (inp.value.trim().toLowerCase() === (expectedAnswer || '').toLowerCase()) {
      onComplete();
    } else {
      inp.classList.add('shake-animation');
      setTimeout(() => inp.classList.remove('shake-animation'), 500);
      audioFeedback.playIncorrect();
    }
  };

  btn.addEventListener('click', handleRetype);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleRetype();
    }
  });

  inputRow.append(inp, btn);
  optionsArea.appendChild(inputRow);
  feedback.scrollStudyCardIntoView();
  setTimeout(() => inp.focus(), 100);
}

export function renderMultipleChoice({ q, cardWordEl, optionsArea, config, onSubmit }) {
  if (cardWordEl && q.definitions?.length > 0) {
    cardWordEl.innerHTML = q.definitions
      .map((def) => {
        let html = '';
        if (def.english_definition) {
          html += `<div class="definition-item"><strong>${config.labels.english_label}</strong> ${def.english_definition}</div>`;
        }
        if (def.vietnamese_definition) {
          html += `<div class="definition-item"><strong>${config.labels.vietnamese_label}</strong> ${def.vietnamese_definition}</div>`;
        }
        return html;
      })
      .join('');
  }
  if (optionsArea) optionsArea.className = 'options-area';

  q.options.forEach((option) => {
    const btn = document.createElement('button');
    btn.textContent = option;
    btn.className = 'option-btn';
    btn.addEventListener('click', () => onSubmit(option === q.word));
    optionsArea?.appendChild(btn);
  });
}

export function renderDictationMode({ q, cardBox, cardWordEl, cardPhoneticEl, optionsArea, config, onSubmit }) {
  if (cardWordEl) {
    cardWordEl.innerHTML = '';
    cardWordEl.style.display = 'none';
  }
  if (cardPhoneticEl) cardPhoneticEl.style.display = 'none';
  if (optionsArea) optionsArea.className = 'options-area dictation-mode';
  cardBox?.classList.add('dictation-layout');

  const container = document.createElement('div');
  container.className = 'dictation-hero-container';

  const heroBtn = document.createElement('button');
  heroBtn.className = 'dictation-hero-btn';
  heroBtn.innerHTML = `
    <span class="hero-ring"></span>
    <span class="hero-ring hero-ring-outer"></span>
    <i class="fas fa-play hero-icon"></i>
  `;
  heroBtn.title = config.labels.play_audio || 'Play audio';

  let dictationAudio = null;
  const playDictationAudio = () => {
    if (dictationAudio) {
      dictationAudio.pause();
      dictationAudio.currentTime = 0;
    }
    dictationAudio = new Audio(resolveAudioUrl(q.audio_url));
    heroBtn.classList.add('playing');
    heroBtn.querySelector('.hero-icon').className = 'fas fa-volume-up hero-icon';
    dictationAudio.play().catch(() => {});
    dictationAudio.addEventListener('ended', () => {
      heroBtn.classList.remove('playing');
      heroBtn.querySelector('.hero-icon').className = 'fas fa-redo hero-icon';
    });
  };

  if (q.audio_url) {
    heroBtn.addEventListener('click', playDictationAudio);
    setTimeout(playDictationAudio, 800);
  }

  const hint = document.createElement('div');
  hint.className = 'dictation-hero-hint';
  hint.textContent = config.labels.type_what_you_hear || 'Type what you hear';

  const inputRow = document.createElement('div');
  inputRow.className = 'dictation-input-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.placeholder = config.labels.type_what_you_hear || '';
  inp.className = 'type-input';

  const btn = document.createElement('button');
  btn.textContent = config.labels.check || 'Check';
  btn.className = 'check-btn';

  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    const userAnswer = inp.value.trim();
    onSubmit(userAnswer.toLowerCase() === q.answer.toLowerCase(), userAnswer, q.answer);
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!btn.disabled) btn.click();
    }
  });

  inputRow.append(inp, btn);
  container.append(heroBtn, hint, inputRow);
  optionsArea?.appendChild(container);
  setTimeout(() => inp.focus(), 100);
}

export function renderTypeMode({ q, cardDefsEl, optionsArea, config, feedback, onSubmit }) {
  if (cardDefsEl && q.definitions?.length > 0) {
    cardDefsEl.innerHTML = feedback.renderStudyDefinitions(q.definitions);
    cardDefsEl.className = 'card-definitions show';
  }
  if (optionsArea) optionsArea.className = 'options-area input-mode';

  const inputRow = document.createElement('div');
  inputRow.className = 'input-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.placeholder = config.labels.placeholder || '';
  inp.className = 'type-input';

  const btn = document.createElement('button');
  btn.textContent = config.labels.check || 'Check';
  btn.className = 'check-btn';

  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    const userAnswer = inp.value.trim();
    onSubmit(userAnswer.toLowerCase() === q.answer.toLowerCase(), userAnswer, q.answer);
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!btn.disabled) btn.click();
    }
  });

  inputRow.append(inp, btn);
  optionsArea?.appendChild(inputRow);
  setTimeout(() => inp.focus(), 100);
}

/* Study question & answer renderers (MC, listening dictation, typing, retype, reveal) */
import { iconSvg } from '../../core/icons.js';
import { abbreviatePartOfSpeech, escapeHtml } from './state.js';

export function resolveAudioUrl(url) {
  return typeof window.resolveAudioUrl === 'function' ? window.resolveAudioUrl(url) : url;
}

export function renderRevealedWord(cardWordEl, q) {
  if (!cardWordEl) return;
  cardWordEl.classList.remove('hidden', 'study-word--prompt');
  if (!q.word) return;

  const cambridgeUrl = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(q.word)}`;
  const posHtml = q.part_of_speech
    ? ` <span class="text-sm text-muted">(${escapeHtml(abbreviatePartOfSpeech(q.part_of_speech))})</span>`
    : '';
  cardWordEl.innerHTML = `<a href="${cambridgeUrl}" target="_blank" rel="noopener">${escapeHtml(q.word)}</a>${posHtml}`;
}

export function renderRetypePrompt({ optionsArea, expectedAnswer, config, audioFeedback, onComplete }) {
  const gradeButtons = document.getElementById('gradeButtons');
  gradeButtons?.classList.remove('show');
  if (!optionsArea) return;

  optionsArea.innerHTML = '';
  optionsArea.className = 'study-options';

  const msg = document.createElement('p');
  msg.className = 'retype-prompt';
  msg.textContent = 'Type the correct word to continue:';

  const row = document.createElement('div');
  row.className = 'input-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'input type-input';
  inp.placeholder = config.labels.placeholder || 'Type the English word...';
  inp.autocomplete = 'off';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn--primary';
  btn.textContent = config.labels.check || 'Check';

  const handleRetype = () => {
    if (inp.value.trim().toLowerCase() === (expectedAnswer || '').toLowerCase()) {
      onComplete();
    } else {
      audioFeedback.playIncorrect();
      inp.select();
    }
  };

  btn.addEventListener('click', handleRetype);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleRetype();
    }
  });

  row.append(inp, btn);
  optionsArea.append(msg, row);
  setTimeout(() => inp.focus(), 40);
}

export function renderMultipleChoice({ q, cardWordEl, optionsArea, onSubmit }) {
  if (cardWordEl && q.definitions?.length > 0) {
    cardWordEl.classList.add('study-word--prompt');
    cardWordEl.classList.remove('hidden');
    cardWordEl.innerHTML = q.definitions
      .map((def) => {
        const lines = [];
        if (def.english_definition) lines.push(`<div class="study-def__en">${escapeHtml(def.english_definition)}</div>`);
        if (def.vietnamese_definition) lines.push(`<div class="study-def__vi">${escapeHtml(def.vietnamese_definition)}</div>`);
        return lines.join('');
      })
      .join('');
  }
  if (!optionsArea) return;
  optionsArea.className = 'study-options study-options--mc';

  q.options.forEach((option, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-btn';
    btn.dataset.optionIndex = String(idx + 1);
    btn.innerHTML = `<kbd class="kbd">${idx + 1}</kbd><span>${escapeHtml(option)}</span>`;
    btn.addEventListener('click', () => onSubmit(option === q.word));
    optionsArea.appendChild(btn);
  });
}

export function renderDictationMode({ q, cardWordEl, cardPhoneticEl, optionsArea, config, onSubmit }) {
  cardWordEl?.classList.add('hidden');
  cardPhoneticEl?.classList.add('hidden');
  if (!optionsArea) return;
  optionsArea.className = 'study-options';

  const wrap = document.createElement('div');
  wrap.className = 'dictation-prompt';

  const playRow = document.createElement('div');
  playRow.className = 'dictation-play-row';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.id = 'dictationPlayBtn';
  playBtn.className = 'btn btn--secondary';
  playBtn.innerHTML = `${iconSvg('volume', 16)} <span>${escapeHtml(config.labels.play_audio || 'Play audio')}</span> <kbd class="kbd">R</kbd>`;

  let dictationAudio = null;
  const playAudio = () => {
    if (!q.audio_url) return;
    if (dictationAudio) {
      dictationAudio.pause();
      dictationAudio.currentTime = 0;
    }
    dictationAudio = new Audio(resolveAudioUrl(q.audio_url));
    dictationAudio.play().catch(() => {});
  };

  playBtn.addEventListener('click', playAudio);
  if (q.audio_url) setTimeout(playAudio, 300);

  const hint = document.createElement('span');
  hint.className = 'text-sm text-muted';
  hint.textContent = config.labels.listen_and_type || 'Listen and type what you hear';

  playRow.append(playBtn, hint);

  const row = document.createElement('div');
  row.className = 'input-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'input type-input';
  inp.placeholder = config.labels.type_what_you_hear || 'Type what you hear...';
  inp.autocomplete = 'off';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn--primary';
  btn.textContent = config.labels.check || 'Check';

  const submit = () => {
    const val = inp.value.trim();
    onSubmit(val.toLowerCase() === (q.answer || '').toLowerCase(), val, q.answer);
  };

  btn.addEventListener('click', submit);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });

  row.append(inp, btn);
  wrap.append(playRow, row);
  optionsArea.appendChild(wrap);
  setTimeout(() => inp.focus(), 40);
}

export function renderTypeMode({ q, cardDefsEl, optionsArea, config, feedback, onSubmit }) {
  if (cardDefsEl && q.definitions?.length > 0) {
    cardDefsEl.innerHTML = feedback.renderStudyDefinitions(q.definitions);
    cardDefsEl.classList.add('show');
  }
  if (!optionsArea) return;
  optionsArea.className = 'study-options';

  const row = document.createElement('div');
  row.className = 'input-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'input type-input';
  inp.placeholder = config.labels.placeholder || 'Type the English word...';
  inp.autocomplete = 'off';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn--primary';
  btn.textContent = config.labels.check || 'Check';

  const submit = () => {
    const val = inp.value.trim();
    onSubmit(val.toLowerCase() === (q.answer || '').toLowerCase(), val, q.answer);
  };

  btn.addEventListener('click', submit);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });

  row.append(inp, btn);
  optionsArea.appendChild(row);
  setTimeout(() => inp.focus(), 40);
}

/* Dictation practice page entry point */
import { readJsonScript } from '../../core/dom.js';
import { createFlashcardModal } from './flashcard-modal.js';
import { createDictationPlayer } from './player.js';
import { initDictationQuiz } from './quiz.js';

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function escHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function scoreBadgeHTML(result) {
  const pct = Math.round(result.score * 100);
  const cls = pct >= 80 ? 'high' : pct >= 50 ? 'medium' : 'low';
  const emoji = pct >= 80 ? '🎉' : pct >= 50 ? '👍' : '🔄';
  const properNote = result.proper_count > 0
    ? ` <span class="text-xs text-purple-500 ml-1">(${result.proper_count} proper noun${result.proper_count > 1 ? 's' : ''} accepted)</span>`
    : '';
  const semanticNote = result.semantic_count > 0
    ? ` <span class="text-xs text-teal-500 ml-1">(${result.semantic_count} AI-accepted)</span>`
    : '';
  return `<span class="score-badge ${cls}">${emoji} ${pct}%</span>
          <span class="text-sm text-gray-500">${result.correct_count} / ${result.total_count} words${properNote}${semanticNote}</span>`;
}

const config = readJsonScript('dictation-config', window.DICTATION_DATA || {});
const segments = config.segments || [];
let activeSegIdx = null;
let progress = {};

const lsDraftKey = (segId) => `d_draft_${config.videoId}_${segId}`;
const lsResultKey = (segId) => `d_result_${config.videoId}_${segId}`;
const saveDraft = (segId, text) => {
  if (text) localStorage.setItem(lsDraftKey(segId), text);
  else localStorage.removeItem(lsDraftKey(segId));
};
const loadDraft = (segId) => localStorage.getItem(lsDraftKey(segId)) || '';
const clearDraft = (segId) => localStorage.removeItem(lsDraftKey(segId));
const saveResult = (segId, resultObj, userInput) => {
  localStorage.setItem(lsResultKey(segId), JSON.stringify({ result: resultObj, input: userInput }));
};
const loadResult = (segId) => {
  try { return JSON.parse(localStorage.getItem(lsResultKey(segId))); } catch { return null; }
};

const segmentListEl = document.getElementById('segmentList');
const segmentHeading = document.getElementById('segmentHeading');
const segTitle = document.getElementById('segTitle');
const segTime = document.getElementById('segTime');
const segDuration = document.getElementById('segDuration');
const playControls = document.getElementById('playControls');
const inputArea = document.getElementById('inputArea');
const resultArea = document.getElementById('resultArea');
const dictationInput = document.getElementById('dictationInput');
const scoreRow = document.getElementById('scoreRow');
const tokenDisplay = document.getElementById('tokenDisplay');
const btnPlay = document.getElementById('btnPlay');
const btnPause = document.getElementById('btnPause');
const btnReplay = document.getElementById('btnReplay');
const btnCheck = document.getElementById('btnCheck');
const btnReveal = document.getElementById('btnReveal');
const btnNext = document.getElementById('btnNext');
const btnRetry = document.getElementById('btnRetry');
const answerReveal = document.getElementById('answerReveal');
const answerText = document.getElementById('answerText');
const progressBar = document.getElementById('progressBar');
const progressLabel = document.getElementById('progressLabel');
const avgScoreEl = document.getElementById('avgScore');
const audioStatus = document.getElementById('audioStatus');
const prevAttemptWrap = document.getElementById('prevAttemptWrap');
const btnTogglePrev = document.getElementById('btnTogglePrev');
const prevAttemptBody = document.getElementById('prevAttemptBody');
const prevAttemptLabel = document.getElementById('prevAttemptLabel');
const prevChevron = document.getElementById('prevChevron');
const prevScoreRow = document.getElementById('prevScoreRow');
const prevTokenDisplay = document.getElementById('prevTokenDisplay');
const draftBadge = document.getElementById('draftBadge');

const player = createDictationPlayer({
  videoId: config.videoId,
  getActiveSegment: () => (activeSegIdx !== null ? segments[activeSegIdx] : null),
});
const flashcardModal = createFlashcardModal(config);
initDictationQuiz(config);

function renderTokensInto(tokens, container) {
  container.innerHTML = '';
  tokens.forEach((tok) => {
    const span = document.createElement('span');
    span.className = `token ${tok.status}`;
    if (tok.status === 'correct') {
      span.textContent = tok.word;
      span.appendChild(flashcardModal.createAddWordButton(tok.word));
    } else if (tok.status === 'proper') {
      const typed = tok.user_word || tok.word;
      const same = typed.toLowerCase() === tok.word.toLowerCase();
      span.innerHTML = escHtml(typed) + (same ? '' : `<span class="proper-hint">${escHtml(tok.word)}</span>`);
      span.title = 'Proper noun — accepted';
      span.appendChild(flashcardModal.createAddWordButton(tok.word));
    } else if (tok.status === 'semantic') {
      const typed = tok.user_word || tok.word;
      span.innerHTML = `${escHtml(typed)}<span class="semantic-hint">${escHtml(tok.word)}</span>`;
      span.title = 'Semantically equivalent — accepted by AI';
      span.appendChild(flashcardModal.createAddWordButton(tok.word));
    } else if (tok.status === 'wrong') {
      span.innerHTML = `<span style="text-decoration:line-through">${escHtml(tok.user_word)}</span><span class="correct-hint">${escHtml(tok.word)}</span>`;
      span.appendChild(flashcardModal.createAddWordButton(tok.word));
    } else if (tok.status === 'missing') {
      span.textContent = `[${tok.word}]`;
      span.title = 'Missing';
      span.appendChild(flashcardModal.createAddWordButton(tok.word));
    } else {
      span.textContent = tok.word;
      span.title = 'Extra';
    }
    container.appendChild(span);
    container.appendChild(document.createTextNode(' '));
  });
}

function applyBadge(badge, prog) {
  if (!prog) {
    badge.textContent = '–';
    badge.className = 'segment-badge badge-pending';
  } else if (prog.revealed) {
    badge.textContent = '👁';
    badge.className = 'segment-badge badge-revealed';
  } else if (prog.score >= 0.8) {
    badge.textContent = `${Math.round(prog.score * 100)}%`;
    badge.className = 'segment-badge badge-correct';
  } else {
    badge.textContent = `${Math.round(prog.score * 100)}%`;
    badge.className = 'segment-badge badge-partial';
  }
}

function updateOverallProgress() {
  const attempted = Object.keys(progress).length;
  const total = segments.length;
  progressBar.style.width = `${total ? Math.round((attempted / total) * 100) : 0}%`;
  progressLabel.textContent = `${attempted} / ${total}`;

  const scores = Object.values(progress).filter((p) => !p.revealed).map((p) => p.score);
  if (scores.length) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    avgScoreEl.textContent = `Avg ${Math.round(avg * 100)}%`;
  } else {
    avgScoreEl.textContent = '';
  }
}

function refreshBadge(segId, prog) {
  progress[segId] = prog;
  const badge = document.getElementById(`badge-${segId}`);
  if (badge) applyBadge(badge, prog);
  updateOverallProgress();
}

function activateSegment(idx) {
  activeSegIdx = idx;
  const seg = segments[idx];

  document.querySelectorAll('.segment-item').forEach((el, i) => el.classList.toggle('active', i === idx));

  segmentHeading.classList.remove('hidden');
  segTitle.textContent = `Segment ${seg.order}`;
  segTime.textContent = `${formatTime(seg.start_time)} – ${formatTime(seg.end_time)}`;
  segDuration.textContent = `${(seg.end_time - seg.start_time).toFixed(1)}s`;

  playControls.style.display = 'flex';
  inputArea.style.display = 'block';
  resultArea.style.display = 'none';
  answerReveal.style.display = 'none';
  btnNext.style.display = 'none';
  btnRetry.style.display = 'none';

  const draft = loadDraft(seg.id);
  const savedResult = loadResult(seg.id);

  if (savedResult) {
    prevAttemptWrap.classList.remove('hidden');
    prevScoreRow.innerHTML = scoreBadgeHTML(savedResult.result);
    renderTokensInto(savedResult.result.tokens, prevTokenDisplay);
    prevAttemptLabel.textContent = `Last attempt · ${Math.round(savedResult.result.score * 100)}%`;
    prevAttemptBody.classList.add('hidden');
    prevChevron.style.transform = '';
  } else {
    prevAttemptWrap.classList.add('hidden');
  }

  if (draft) {
    dictationInput.value = draft;
    draftBadge.classList.remove('hidden');
  } else if (savedResult) {
    dictationInput.value = savedResult.input || '';
    draftBadge.classList.add('hidden');
  } else {
    dictationInput.value = '';
    draftBadge.classList.add('hidden');
  }

  if (audioStatus) audioStatus.textContent = `Segment ${seg.order} — ready`;
  player.initTimeline(seg.start_time, seg.end_time);
  if (player.isReady()) player.playSegment(seg.start_time, seg.end_time);
  dictationInput.focus();
}

function buildSegmentList() {
  segmentListEl.innerHTML = '';
  segments.forEach((seg, idx) => {
    const item = document.createElement('div');
    item.className = 'segment-item';
    item.dataset.idx = idx;

    const num = document.createElement('span');
    num.className = 'segment-num';
    num.textContent = seg.order;

    const time = document.createElement('span');
    time.className = 'segment-time';
    time.textContent = formatTime(seg.start_time);

    const badge = document.createElement('span');
    badge.className = 'segment-badge';
    badge.id = `badge-${seg.id}`;
    applyBadge(badge, progress[seg.id]);

    item.append(num, time, badge);
    item.addEventListener('click', () => activateSegment(idx));
    segmentListEl.appendChild(item);
  });
}

async function checkAnswer() {
  if (activeSegIdx === null) return;
  const seg = segments[activeSegIdx];
  const input = dictationInput.value.trim();
  if (!input) { dictationInput.focus(); return; }

  btnCheck.disabled = true;
  const orig = btnCheck.innerHTML;
  btnCheck.innerHTML = '<svg class="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg> Checking…';

  try {
    const resp = await fetch(config.checkUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify({ segment_id: seg.id, user_input: input }),
    });
    const result = await resp.json();

    await fetch(config.saveUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
      body: JSON.stringify({ segment_id: seg.id, user_input: input, score: result.score, revealed_answer: false }),
    });

    resultArea.style.display = 'block';
    scoreRow.innerHTML = scoreBadgeHTML(result);
    renderTokensInto(result.tokens, tokenDisplay);

    saveResult(seg.id, result, input);
    clearDraft(seg.id);
    draftBadge.classList.add('hidden');
    refreshBadge(seg.id, { score: result.score, revealed: false });

    if (activeSegIdx < segments.length - 1) btnNext.style.display = 'inline-flex';
    btnRetry.style.display = 'inline-flex';
  } finally {
    btnCheck.disabled = false;
    btnCheck.innerHTML = orig;
  }
}

function goNext() {
  if (activeSegIdx < segments.length - 1) {
    activateSegment(activeSegIdx + 1);
    const items = segmentListEl.querySelectorAll('.segment-item');
    items[activeSegIdx]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

btnTogglePrev?.addEventListener('click', () => {
  const open = !prevAttemptBody.classList.contains('hidden');
  prevAttemptBody.classList.toggle('hidden', open);
  prevChevron.style.transform = open ? '' : 'rotate(180deg)';
});

let draftTimer = null;
dictationInput?.addEventListener('input', () => {
  if (activeSegIdx === null) return;
  const segId = segments[activeSegIdx].id;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => saveDraft(segId, dictationInput.value), 600);
});

btnPlay?.addEventListener('click', () => player.playOrResume());
btnPause?.addEventListener('click', () => player.togglePause());
btnReplay?.addEventListener('click', () => {
  if (activeSegIdx === null) return;
  const seg = segments[activeSegIdx];
  player.playSegment(seg.start_time, seg.end_time);
});
btnCheck?.addEventListener('click', checkAnswer);
btnNext?.addEventListener('click', goNext);

btnReveal?.addEventListener('click', async () => {
  if (activeSegIdx === null) return;
  const seg = segments[activeSegIdx];
  const resp = await fetch(config.checkUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
    body: JSON.stringify({ segment_id: seg.id, user_input: '' }),
  });
  const result = await resp.json();
  answerText.textContent = result.transcript || '';
  answerReveal.style.display = 'block';

  await fetch(config.saveUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': config.csrfToken },
    body: JSON.stringify({ segment_id: seg.id, user_input: dictationInput.value, score: 0, revealed_answer: true }),
  });

  clearDraft(seg.id);
  draftBadge.classList.add('hidden');
  refreshBadge(seg.id, { score: 0, revealed: true });
});

btnRetry?.addEventListener('click', () => {
  resultArea.style.display = 'none';
  answerReveal.style.display = 'none';
  btnNext.style.display = 'none';
  btnRetry.style.display = 'none';
  dictationInput.value = '';
  dictationInput.focus();
  if (activeSegIdx !== null && player.isReady()) {
    const seg = segments[activeSegIdx];
    player.playSegment(seg.start_time, seg.end_time);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); checkAnswer(); return; }
  if (e.ctrlKey && !e.shiftKey && e.key === ' ') { e.preventDefault(); btnPlay.click(); return; }
  if (e.ctrlKey && e.key === 'p') { e.preventDefault(); player.togglePause(); return; }
  if (e.key === 'Tab' && document.activeElement === dictationInput) { e.preventDefault(); goNext(); }
});

(async function init() {
  player.setVideoVisible(false);
  player.setSpeed(1.0);
  try {
    const resp = await fetch(config.progressUrl);
    if (resp.ok) progress = (await resp.json()).progress || {};
  } catch { /* ignore */ }
  buildSegmentList();
  updateOverallProgress();
})();

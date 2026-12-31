/* Blacklist page DOM rendering helpers */
import { escapeHtml, formatDate, getCefrLevelColor, getCefrLevelDescription } from './helpers.js';

export function renderCefrBadge(level) {
  if (level) {
    return `<div class="cefr-level-badge" data-level="${escapeHtml(level)}" style="background: ${getCefrLevelColor(level)};" title="CEFR Level: ${getCefrLevelDescription(level)}">${escapeHtml(level)}</div>`;
  }
  return '<div class="cefr-level-badge" data-level="N/A" style="background: linear-gradient(135deg, #9E9E9E 0%, #BDBDBD 100%);" title="CEFR Level: Not classified">N/A</div>';
}

export function renderTableRows(tableBody, state, labels) {
  tableBody.innerHTML = '';

  state.items.forEach((item) => {
    const tr = document.createElement('tr');
    const isSelected = state.selectedIds.has(item.flashcard_id);

    tr.innerHTML = `
      <td class="checkbox-column">
        <input type="checkbox" class="row-checkbox" data-id="${item.flashcard_id}" ${isSelected ? 'checked' : ''}>
      </td>
      <td class="word-column">
        <strong>${escapeHtml(item.word)}</strong>
        ${item.part_of_speech ? `<div style="font-size: 0.8rem; color: #93c5fd; margin-top: 0.25rem;">${escapeHtml(item.part_of_speech)}</div>` : ''}
      </td>
      <td class="deck-column">${escapeHtml(item.deck)}</td>
      <td class="cefr-column">${renderCefrBadge(item.cefr_level)}</td>
      <td class="date-column">${formatDate(item.blacklisted_at)}</td>
      <td class="actions-column">
        <button class="remove-btn" data-id="${item.flashcard_id}" title="${escapeHtml(labels.removeFromBlacklist || 'Remove from blacklist')}">
          <i class="fas fa-trash-alt"></i>
        </button>
      </td>
    `;

    if (isSelected) tr.classList.add('selected-row');
    tableBody.appendChild(tr);
  });
}

export function renderGridItems(gridContainer, state, labels) {
  gridContainer.innerHTML = '';

  state.items.forEach((item) => {
    const isSelected = state.selectedIds.has(item.flashcard_id);
    const card = document.createElement('div');
    card.className = `grid-item ${isSelected ? 'selected-card' : ''}`;
    card.dataset.id = item.flashcard_id;

    card.innerHTML = `
      <div class="card-content">
        <div class="card-header">
          <div class="card-word-details">
            <div class="card-word">${escapeHtml(item.word)}</div>
            ${item.part_of_speech ? `<div class="card-part-of-speech">${escapeHtml(item.part_of_speech)}</div>` : ''}
            ${renderCefrBadge(item.cefr_level)}
          </div>
          <input type="checkbox" class="card-checkbox row-checkbox" data-id="${item.flashcard_id}" ${isSelected ? 'checked' : ''}>
        </div>
        <div class="card-deck">
          <i class="fas fa-layer-group"></i>
          <span>${escapeHtml(item.deck)}</span>
        </div>
      </div>
      <div class="card-footer">
        <div class="card-date">
          <i class="fas fa-calendar-alt"></i>
          <span>${formatDate(item.blacklisted_at)}</span>
        </div>
        <div class="card-actions">
          <button class="remove-btn" data-id="${item.flashcard_id}" title="${escapeHtml(labels.removeFromBlacklist || 'Remove from blacklist')}">
            <i class="fas fa-trash-alt"></i>
          </button>
        </div>
      </div>
    `;

    gridContainer.appendChild(card);
  });
}

export function renderPageNumbers(pageNumbersEl, state, goToPage) {
  pageNumbersEl.innerHTML = '';
  if (state.totalPages <= 1) return;

  const maxVisiblePages = 5;
  let startPage = Math.max(1, state.currentPage - Math.floor(maxVisiblePages / 2));
  const endPage = Math.min(state.totalPages, startPage + maxVisiblePages - 1);
  if (endPage - startPage < maxVisiblePages - 1) {
    startPage = Math.max(1, endPage - maxVisiblePages + 1);
  }

  const addButton = (pageNum) => {
    const btn = document.createElement('button');
    btn.textContent = pageNum;
    btn.className = `page-number ${pageNum === state.currentPage ? 'active' : ''}`;
    btn.addEventListener('click', () => goToPage(pageNum));
    pageNumbersEl.appendChild(btn);
  };

  const addEllipsis = () => {
    const el = document.createElement('span');
    el.textContent = '...';
    el.className = 'page-ellipsis';
    pageNumbersEl.appendChild(el);
  };

  if (startPage > 1) {
    addButton(1);
    if (startPage > 2) addEllipsis();
  }
  for (let i = startPage; i <= endPage; i++) addButton(i);
  if (endPage < state.totalPages) {
    if (endPage < state.totalPages - 1) addEllipsis();
    addButton(state.totalPages);
  }
}

export function updateSortIndicators(tableHeaders, sortBy) {
  tableHeaders.forEach((th) => {
    const indicator = th.querySelector('.sort-indicator');
    const sortField = th.dataset.sort;
    if (sortField === sortBy.replace('-', '')) {
      indicator.className = sortBy.startsWith('-') ? 'sort-indicator desc' : 'sort-indicator asc';
    } else {
      indicator.className = 'sort-indicator';
    }
  });
}

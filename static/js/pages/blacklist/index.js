/* Blacklist management page — clean table, search, CEFR filter, bulk remove, Prev/Next */
import { apiFetch } from '../../core/api.js';
import { escapeHtml, readJsonScript } from '../../core/dom.js';
import { iconSvg } from '../../core/icons.js';

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

document.addEventListener('DOMContentLoaded', () => {
  const app = document.getElementById('blacklist-app');
  if (!app) return;

  const { labels = {} } = readJsonScript('blacklist-config', {});
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  const cefrFilter = document.getElementById('cefr-filter');
  const tableWrap = document.getElementById('blacklist-table-wrap');
  const tableBody = document.getElementById('table-body');
  const emptyState = document.getElementById('empty-state');
  const loadingEl = document.getElementById('loading-indicator');
  const selectAllPage = document.getElementById('select-all-checkbox');
  const selectAllGlobal = document.getElementById('select-all-global');
  const selectNoneBtn = document.getElementById('select-none');
  const bulkRemoveBtn = document.getElementById('bulk-remove-btn');
  const selectionSummary = document.getElementById('selection-summary');
  const selectionText = document.getElementById('selection-text');
  const confirmBulkBtn = document.getElementById('confirm-bulk-remove');
  const cancelSelectionBtn = document.getElementById('cancel-selection');
  const paginationText = document.getElementById('pagination-text');
  const pageInfo = document.getElementById('current-page-info');
  const pageSizeSelect = document.getElementById('page-size');
  const prevBtn = document.getElementById('prev-page-btn');
  const nextBtn = document.getElementById('next-page-btn');

  const state = {
    items: [],
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    searchQuery: '',
    cefrFilter: '',
    sortBy: '-blacklisted_at',
    pageSize: 20,
    selectedIds: new Set(),
  };

  function updateSelectionUI() {
    const count = state.selectedIds.size;
    if (bulkRemoveBtn) {
      bulkRemoveBtn.disabled = count === 0;
      bulkRemoveBtn.textContent = count > 0
        ? `${labels.removeSelected || 'Remove selected'} (${count})`
        : (labels.removeSelected || 'Remove selected');
    }
    if (selectionText) {
      selectionText.textContent = (labels.wordsSelected || '{count} selected').replace('{count}', String(count));
    }
    if (count === 0) selectionSummary?.classList.add('hidden');
    const cbs = Array.from(tableBody?.querySelectorAll('.row-checkbox') || []);
    if (selectAllPage) {
      selectAllPage.checked = cbs.length > 0 && cbs.every((cb) => cb.checked);
    }
  }

  function render() {
    if (!tableBody) return;
    if (state.items.length === 0) {
      tableWrap?.classList.add('hidden');
      emptyState?.classList.remove('hidden');
    } else {
      emptyState?.classList.add('hidden');
      tableWrap?.classList.remove('hidden');
      tableBody.innerHTML = state.items
        .map((item) => {
          const checked = state.selectedIds.has(item.flashcard_id) ? 'checked' : '';
          return `
            <tr>
              <td><input type="checkbox" class="row-checkbox" data-id="${item.flashcard_id}" ${checked} aria-label="Select ${escapeHtml(item.word)}" /></td>
              <td>
                <div class="text-semibold">${escapeHtml(item.word)}</div>
                ${item.part_of_speech ? `<div class="text-xs text-muted">${escapeHtml(item.part_of_speech)}</div>` : ''}
              </td>
              <td>${escapeHtml(item.deck || '—')}</td>
              <td><span class="badge">${escapeHtml(item.cefr_level || 'N/A')}</span></td>
              <td class="text-muted">${formatDate(item.blacklisted_at)}</td>
              <td>
                <button type="button" class="icon-btn icon-btn--danger remove-btn" data-id="${item.flashcard_id}" aria-label="Remove ${escapeHtml(item.word)}" title="${escapeHtml(labels.removeFromBlacklist || 'Remove')}">
                  ${iconSvg('trash', 16)}
                </button>
              </td>
            </tr>`;
        })
        .join('');
    }

    const start = state.totalItems === 0 ? 0 : (state.currentPage - 1) * state.pageSize + 1;
    const end = Math.min(state.currentPage * state.pageSize, state.totalItems);
    if (paginationText) {
      paginationText.textContent = (labels.showingWords || 'Showing {start}-{end} of {total}')
        .replace('{start}', String(start))
        .replace('{end}', String(end))
        .replace('{total}', String(state.totalItems));
    }
    if (pageInfo) pageInfo.textContent = `${state.currentPage} / ${Math.max(1, state.totalPages)}`;
    if (prevBtn) prevBtn.disabled = state.currentPage <= 1;
    if (nextBtn) nextBtn.disabled = state.currentPage >= state.totalPages;
    updateSelectionUI();
  }

  async function fetchData() {
    loadingEl?.classList.remove('hidden');
    const params = new URLSearchParams({
      q: state.searchQuery,
      cefr_level: state.cefrFilter,
      sort: state.sortBy,
      page: String(state.currentPage),
      page_size: String(state.pageSize),
    });
    try {
      const data = await apiFetch(`/api/blacklist/?${params.toString()}`);
      const p = data.pagination || {};
      state.items = data.items || [];
      state.totalItems = p.total_items ?? data.total_items ?? state.items.length;
      state.totalPages = p.total_pages ?? data.total_pages ?? 1;
      state.currentPage = p.current_page ?? data.current_page ?? 1;
      render();
    } catch {
      window.Notify?.error(labels.errorLoadingBlacklistedWords || 'Could not load blacklist.');
    } finally {
      loadingEl?.classList.add('hidden');
    }
  }

  async function removeIds(ids) {
    if (!ids.length) return;
    try {
      const data = await apiFetch('/api/blacklist/', {
        method: 'POST',
        body: { card_ids: ids },
      });
      if (!data.success) throw new Error(data.error || 'Failed');
      ids.forEach((id) => state.selectedIds.delete(id));
      selectionSummary?.classList.add('hidden');
      window.Notify?.success(
        ids.length === 1
          ? (labels.wordRemovedFromBlacklist || 'Removed from blacklist.')
          : (labels.successfullyRemovedWords || 'Removed {count} words.').replace('{count}', String(ids.length)),
      );
      await fetchData();
    } catch (err) {
      window.Notify?.error(err.message || 'Could not remove from blacklist.');
    }
  }

  searchInput?.addEventListener('input', debounce((e) => {
    state.searchQuery = e.target.value.trim();
    clearSearchBtn?.classList.toggle('hidden', !state.searchQuery);
    state.currentPage = 1;
    fetchData();
  }, 250));

  clearSearchBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    state.searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    state.currentPage = 1;
    fetchData();
  });

  cefrFilter?.addEventListener('change', (e) => {
    state.cefrFilter = e.target.value;
    state.currentPage = 1;
    fetchData();
  });

  app.querySelectorAll('thead th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const field = th.dataset.sort;
      state.sortBy = state.sortBy === field ? `-${field}` : field;
      fetchData();
    });
  });

  tableBody?.addEventListener('change', (e) => {
    const cb = e.target.closest('.row-checkbox');
    if (!cb) return;
    const id = parseInt(cb.dataset.id, 10);
    if (cb.checked) state.selectedIds.add(id);
    else state.selectedIds.delete(id);
    updateSelectionUI();
  });

  tableBody?.addEventListener('click', (e) => {
    const btn = e.target.closest('.remove-btn');
    if (!btn) return;
    removeIds([parseInt(btn.dataset.id, 10)]);
  });

  selectAllPage?.addEventListener('change', (e) => {
    tableBody?.querySelectorAll('.row-checkbox').forEach((cb) => {
      cb.checked = e.target.checked;
      const id = parseInt(cb.dataset.id, 10);
      if (e.target.checked) state.selectedIds.add(id);
      else state.selectedIds.delete(id);
    });
    updateSelectionUI();
  });

  selectAllGlobal?.addEventListener('click', async () => {
    try {
      const data = await apiFetch('/api/blacklist/?all_ids=true');
      if (data.success && Array.isArray(data.all_ids)) {
        data.all_ids.forEach((id) => state.selectedIds.add(Number(id)));
        render();
      }
    } catch {
      window.Notify?.error(labels.errorSelectingAllItems || 'Could not select all.');
    }
  });

  selectNoneBtn?.addEventListener('click', () => {
    state.selectedIds.clear();
    render();
  });

  bulkRemoveBtn?.addEventListener('click', () => {
    if (state.selectedIds.size > 0) selectionSummary?.classList.remove('hidden');
  });

  cancelSelectionBtn?.addEventListener('click', () => selectionSummary?.classList.add('hidden'));
  confirmBulkBtn?.addEventListener('click', () => removeIds(Array.from(state.selectedIds)));

  pageSizeSelect?.addEventListener('change', (e) => {
    state.pageSize = parseInt(e.target.value, 10) || 20;
    state.currentPage = 1;
    fetchData();
  });

  prevBtn?.addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      fetchData();
    }
  });

  nextBtn?.addEventListener('click', () => {
    if (state.currentPage < state.totalPages) {
      state.currentPage++;
      fetchData();
    }
  });

  fetchData();
});

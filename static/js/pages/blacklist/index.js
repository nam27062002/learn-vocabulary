/* Blacklist management page entry point */
import { getCSRFToken } from '../../core/api.js';
import { debounce, loadBlacklistLabels, showNotification } from './helpers.js';
import {
  renderGridItems,
  renderPageNumbers,
  renderTableRows,
  updateSortIndicators,
} from './render.js';

document.addEventListener('DOMContentLoaded', () => {
  const app = document.getElementById('blacklist-app');
  if (!app) return;

  const i18n = loadBlacklistLabels();

  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  const searchStatus = document.getElementById('search-status');
  const tableBody = document.getElementById('table-body');
  const selectAllCheckbox = document.getElementById('select-all-checkbox');
  const selectAllGlobalBtn = document.getElementById('select-all-global');
  const cefrFilter = document.getElementById('cefr-filter');
  const selectNoneBtn = document.getElementById('select-none');
  const bulkRemoveBtn = document.getElementById('bulk-remove-btn');
  const confirmBulkRemoveBtn = document.getElementById('confirm-bulk-remove');
  const cancelSelectionBtn = document.getElementById('cancel-selection');
  const selectionSummary = document.getElementById('selection-summary');
  const selectionText = document.getElementById('selection-text');
  const loadingIndicator = document.getElementById('loading-indicator');
  const emptyState = document.getElementById('empty-state');
  const tableHeaders = app.querySelectorAll('thead th.sortable');
  const gridContainer = document.getElementById('grid-container');
  const viewGridBtn = document.getElementById('view-grid');
  const viewTableBtn = document.getElementById('view-table');

  const totalBlacklistedEl = document.getElementById('total-blacklisted');
  const filteredCountEl = document.getElementById('filtered-count');
  const selectedCountEl = document.getElementById('selected-count');
  const currentPageInfoEl = document.getElementById('current-page-info');
  const tableShowingInfoEl = document.getElementById('table-showing-info');

  const paginationTextEl = document.getElementById('pagination-text');
  const pageSizeSelect = document.getElementById('page-size');
  const firstPageBtn = document.getElementById('first-page-btn');
  const prevPageBtn = document.getElementById('prev-page-btn');
  const nextPageBtn = document.getElementById('next-page-btn');
  const lastPageBtn = document.getElementById('last-page-btn');
  const pageNumbersEl = document.getElementById('page-numbers');
  const gotoPageInput = document.getElementById('goto-page');
  const gotoPageBtn = document.getElementById('goto-page-btn');

  const state = {
    items: [],
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    filteredItems: 0,
    searchQuery: '',
    cefrFilter: '',
    sortBy: '-blacklisted_at',
    pageSize: 20,
    selectedIds: new Set(),
    globalSelectAll: false,
    isLoading: true,
    viewMode: 'table',
  };

  function updateLoadingState() {
    const tableContainer = app.querySelector('.table-container');
    loadingIndicator.style.display = state.isLoading ? 'flex' : 'none';
    tableContainer.style.opacity = state.isLoading ? '0.6' : '1';
    tableContainer.style.pointerEvents = state.isLoading ? 'none' : 'auto';
  }

  function updateStatistics() {
    totalBlacklistedEl.textContent = state.totalItems.toLocaleString();
    filteredCountEl.textContent = state.filteredItems.toLocaleString();
    selectedCountEl.textContent = state.selectedIds.size.toLocaleString();
    currentPageInfoEl.textContent = `${state.currentPage}/${state.totalPages}`;

    const startItem = state.totalItems === 0 ? 0 : (state.currentPage - 1) * state.pageSize + 1;
    const endItem = Math.min(state.currentPage * state.pageSize, state.totalItems);
    const showingText = (i18n.showingWords || 'Showing {start}-{end} of {total} words')
      .replace('{start}', startItem)
      .replace('{end}', endItem)
      .replace('{total}', state.totalItems);
    tableShowingInfoEl.textContent = showingText;
    paginationTextEl.textContent = showingText;
  }

  function updateSearchStatus() {
    if (state.searchQuery) {
      const template = i18n.searchingFor || 'Searching for "{query}" - {count} results found';
      searchStatus.textContent = template
        .replace('{query}', state.searchQuery)
        .replace('{count}', state.filteredItems);
      searchStatus.style.display = 'block';
    } else {
      searchStatus.style.display = 'none';
    }
  }

  function updateTable() {
    const tableContainer = app.querySelector('.table-container');
    if (!state.isLoading && state.items.length === 0) {
      tableContainer.style.display = 'none';
      gridContainer.style.display = 'none';
      emptyState.style.display = 'block';
    } else {
      emptyState.style.display = 'none';
      if (state.viewMode === 'table') {
        tableContainer.style.display = 'block';
        gridContainer.style.display = 'none';
        renderTableRows(tableBody, state, i18n);
      } else {
        tableContainer.style.display = 'none';
        gridContainer.style.display = 'grid';
        renderGridItems(gridContainer, state, i18n);
      }
    }
    updateSortIndicators(tableHeaders, state.sortBy);
  }

  function goToPage(page) {
    if (page >= 1 && page <= state.totalPages && page !== state.currentPage) {
      state.currentPage = page;
      fetchData();
    }
  }

  function updatePagination() {
    firstPageBtn.disabled = state.currentPage <= 1;
    prevPageBtn.disabled = state.currentPage <= 1;
    nextPageBtn.disabled = state.currentPage >= state.totalPages;
    lastPageBtn.disabled = state.currentPage >= state.totalPages;
    gotoPageInput.max = state.totalPages;
    gotoPageInput.placeholder = state.currentPage.toString();
    renderPageNumbers(pageNumbersEl, state, goToPage);
  }

  function updateSelectionControls() {
    const numSelected = state.selectedIds.size;
    bulkRemoveBtn.disabled = numSelected === 0;
    const bulkRemoveBtnText = bulkRemoveBtn.querySelector('span');
    if (bulkRemoveBtnText) {
      bulkRemoveBtnText.textContent = numSelected > 0
        ? `${i18n.removeSelected} (${numSelected})`
        : i18n.removeSelected;
    }

    const allCheckboxes = app.querySelectorAll('.row-checkbox');
    const allVisibleChecked = allCheckboxes.length > 0 && [...allCheckboxes].every((cb) => cb.checked);
    selectAllCheckbox.checked = allVisibleChecked;
    selectAllCheckbox.indeterminate = numSelected > 0 && !allVisibleChecked;

    selectAllGlobalBtn.disabled = state.totalItems === 0;
    const selectAllText = selectAllGlobalBtn.querySelector('span');
    if (selectAllText) {
      selectAllText.textContent = state.globalSelectAll
        ? `${i18n.selectAll} (${state.totalItems})`
        : i18n.selectAll;
      selectAllGlobalBtn.classList.toggle('active', state.globalSelectAll);
    }

    if (numSelected > 0) {
      selectionSummary.style.display = 'block';
      if (state.globalSelectAll) {
        selectionText.textContent = i18n.allWordsSelected.replace('{count}', state.totalItems);
      } else {
        const plural = numSelected !== 1 ? 's' : '';
        selectionText.textContent = i18n.wordsSelected
          .replace('{count}', numSelected)
          .replace('{plural}', plural);
      }
    } else {
      selectionSummary.style.display = 'none';
    }
  }

  function updateUI() {
    updateLoadingState();
    updateStatistics();
    updateTable();
    updatePagination();
    updateSelectionControls();
  }

  async function fetchData() {
    state.isLoading = true;
    updateUI();

    const params = new URLSearchParams({
      page: state.currentPage,
      sort: state.sortBy,
      q: state.searchQuery,
      page_size: state.pageSize,
    });
    if (state.cefrFilter) params.append('cefr_level', state.cefrFilter);

    try {
      const response = await fetch(`/api/blacklist/?${params.toString()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      const data = await response.json();

      state.items = data.items;
      state.currentPage = data.pagination.current_page;
      state.totalPages = data.pagination.total_pages;
      state.totalItems = data.pagination.total_items;
      state.filteredItems = data.pagination.total_items;
      updateSearchStatus();
    } catch (error) {
      console.error('Fetch error:', error);
      showNotification(i18n.errorLoadingBlacklistedWords, 'error');
    } finally {
      state.isLoading = false;
      updateUI();
    }
  }

  const handleSearch = debounce((e) => {
    const query = e.target.value.trim();
    state.searchQuery = query;
    state.currentPage = 1;
    state.selectedIds.clear();
    state.globalSelectAll = false;
    clearSearchBtn.style.display = query ? 'block' : 'none';
    fetchData();
  }, 300);

  function clearSearch() {
    searchInput.value = '';
    state.searchQuery = '';
    state.currentPage = 1;
    clearSearchBtn.style.display = 'none';
    fetchData();
  }

  function handleCefrFilter(e) {
    state.cefrFilter = e.target.value;
    state.currentPage = 1;
    state.selectedIds.clear();
    state.globalSelectAll = false;
    fetchData();
  }

  function handleSort(e) {
    const newSortBy = e.currentTarget.dataset.sort;
    state.sortBy = state.sortBy === newSortBy ? `-${newSortBy}` : newSortBy;
    state.currentPage = 1;
    fetchData();
  }

  function toggleRowVisual(checkbox, isChecked) {
    checkbox.closest('tr')?.classList.toggle('selected-row', isChecked);
    checkbox.closest('.grid-item')?.classList.toggle('selected-card', isChecked);
  }

  function handleSelectionChange(e) {
    const target = e.target;
    if (!target.matches('.row-checkbox, #select-all-checkbox')) return;

    if (target.id === 'select-all-checkbox') {
      const isChecked = target.checked;
      app.querySelectorAll('.row-checkbox').forEach((checkbox) => {
        checkbox.checked = isChecked;
        const id = parseInt(checkbox.dataset.id, 10);
        if (isChecked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
        toggleRowVisual(checkbox, isChecked);
      });
      if (!isChecked) state.globalSelectAll = false;
    } else {
      const id = parseInt(target.dataset.id, 10);
      if (target.checked) state.selectedIds.add(id);
      else {
        state.selectedIds.delete(id);
        state.globalSelectAll = false;
      }
      toggleRowVisual(target, target.checked);
    }

    updateSelectionControls();
    updateStatistics();
  }

  async function handleGlobalSelectAll() {
    if (state.globalSelectAll) {
      state.selectedIds.clear();
      state.globalSelectAll = false;
      app.querySelectorAll('.row-checkbox').forEach((cb) => {
        cb.checked = false;
        toggleRowVisual(cb, false);
      });
    } else {
      try {
        const response = await fetch('/api/blacklist/?all_ids=true');
        const data = await response.json();
        if (data.success && data.all_ids) {
          data.all_ids.forEach((id) => state.selectedIds.add(id));
          state.globalSelectAll = true;
          app.querySelectorAll('.row-checkbox').forEach((cb) => {
            cb.checked = true;
            toggleRowVisual(cb, true);
          });
        }
      } catch (error) {
        console.error('Error fetching all IDs:', error);
        showNotification(i18n.errorSelectingAllItems, 'error');
      }
    }
    updateSelectionControls();
    updateStatistics();
  }

  function handleSelectNone() {
    state.selectedIds.clear();
    state.globalSelectAll = false;
    app.querySelectorAll('.row-checkbox').forEach((cb) => {
      cb.checked = false;
      toggleRowVisual(cb, false);
    });
    updateSelectionControls();
    updateStatistics();
  }

  function handleBulkRemove() {
    if (state.selectedIds.size === 0) return;
    selectionSummary.style.display = 'block';
    bulkRemoveBtn.style.display = 'none';
  }

  async function confirmBulkRemove() {
    const idsToRemove = Array.from(state.selectedIds);
    const numToRemove = idsToRemove.length;
    if (numToRemove === 0) return;

    try {
      confirmBulkRemoveBtn.disabled = true;
      confirmBulkRemoveBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${i18n.removing}`;

      const response = await fetch('/api/blacklist/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCSRFToken(),
        },
        body: JSON.stringify({ card_ids: idsToRemove }),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to remove items.');

      state.selectedIds.clear();
      state.globalSelectAll = false;
      selectionSummary.style.display = 'none';
      bulkRemoveBtn.style.display = 'flex';

      const plural = numToRemove !== 1 ? 's' : '';
      showNotification(
        i18n.successfullyRemovedWords.replace('{count}', numToRemove).replace('{plural}', plural),
        'success',
      );
      fetchData();
    } catch (error) {
      console.error('Bulk remove error:', error);
      showNotification(i18n.errorRemovingItems.replace('{error}', error.message), 'error');
    } finally {
      confirmBulkRemoveBtn.disabled = false;
      confirmBulkRemoveBtn.innerHTML = `<i class="fas fa-check"></i> ${i18n.confirmRemoval}`;
    }
  }

  function cancelSelection() {
    selectionSummary.style.display = 'none';
    bulkRemoveBtn.style.display = 'flex';
    handleSelectNone();
  }

  async function handleIndividualRemove(id) {
    try {
      const response = await fetch('/api/blacklist/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': getCSRFToken(),
        },
        body: JSON.stringify({ card_ids: [id] }),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'Failed to remove item.');

      state.selectedIds.delete(id);
      showNotification(i18n.wordRemovedFromBlacklist, 'success');
      fetchData();
    } catch (error) {
      console.error('Individual remove error:', error);
      showNotification(i18n.errorRemovingWord.replace('{error}', error.message), 'error');
    }
  }

  function switchView(view) {
    state.viewMode = view;
    viewGridBtn.classList.toggle('active', view === 'grid');
    viewTableBtn.classList.toggle('active', view === 'table');
    updateUI();
  }

  searchInput.addEventListener('input', handleSearch);
  clearSearchBtn.addEventListener('click', clearSearch);
  cefrFilter.addEventListener('change', handleCefrFilter);
  selectAllGlobalBtn.addEventListener('click', handleGlobalSelectAll);
  selectNoneBtn.addEventListener('click', handleSelectNone);
  bulkRemoveBtn.addEventListener('click', handleBulkRemove);
  confirmBulkRemoveBtn.addEventListener('click', confirmBulkRemove);
  cancelSelectionBtn.addEventListener('click', cancelSelection);
  viewGridBtn.addEventListener('click', () => switchView('grid'));
  viewTableBtn.addEventListener('click', () => switchView('table'));

  firstPageBtn.addEventListener('click', () => goToPage(1));
  prevPageBtn.addEventListener('click', () => goToPage(state.currentPage - 1));
  nextPageBtn.addEventListener('click', () => goToPage(state.currentPage + 1));
  lastPageBtn.addEventListener('click', () => goToPage(state.totalPages));
  pageSizeSelect.addEventListener('change', () => {
    state.pageSize = parseInt(pageSizeSelect.value, 10);
    state.currentPage = 1;
    fetchData();
  });

  const handleGotoPage = () => {
    const page = parseInt(gotoPageInput.value, 10);
    if (page && page >= 1 && page <= state.totalPages) {
      goToPage(page);
      gotoPageInput.value = '';
    }
  };
  gotoPageBtn.addEventListener('click', handleGotoPage);
  gotoPageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleGotoPage();
  });

  tableHeaders.forEach((th) => th.addEventListener('click', handleSort));
  app.addEventListener('change', handleSelectionChange);
  app.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('.remove-btn');
    if (removeBtn) {
      handleIndividualRemove(parseInt(removeBtn.dataset.id, 10));
      return;
    }
    const card = e.target.closest('.grid-item');
    if (card && !e.target.matches('.row-checkbox')) {
      const checkbox = card.querySelector('.row-checkbox');
      if (checkbox) {
        checkbox.checked = !checkbox.checked;
        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'a') {
        e.preventDefault();
        handleGlobalSelectAll();
      } else if (e.key === 'f') {
        e.preventDefault();
        searchInput.focus();
      }
    }
    if (e.key === 'Escape' && selectionSummary.style.display !== 'none') {
      cancelSelection();
    }
  });

  fetchData();
});

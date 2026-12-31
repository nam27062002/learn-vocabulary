/* Deck detail carousel navigation, drag/touch, keyboard & card hover effects */

export function createCarousel({ playAudio }) {
  const carouselContainer = document.querySelector('#carousel-container');
  if (!carouselContainer) return null;

  const carouselSlides = carouselContainer.querySelector('#carousel-slides');
  const prevBtn = document.querySelector('#prevBtn');
  const nextBtn = document.querySelector('#nextBtn');
  const paginationDotsContainer = document.querySelector('#pagination-dots');

  let currentSlideIndex = 0;
  let scrollSyncTimeoutId = null;

  const getSlides = () => Array.from(carouselSlides.children);

  function isNavBlocked() {
    if (document.body.getAttribute('data-edit-mode') === 'true') return true;
    const deckNameEdit = document.getElementById('deck-name-edit');
    return Boolean(deckNameEdit && !deckNameEdit.classList.contains('hidden'));
  }

  function updateSlideVisualState() {
    getSlides().forEach((slide, i) => {
      if (i === currentSlideIndex) {
        slide.style.opacity = '1';
        slide.style.transform = 'scale(1)';
        slide.style.zIndex = '2';
      } else {
        slide.style.opacity = '0.7';
        slide.style.transform = 'scale(0.9)';
        slide.style.zIndex = '1';
      }
    });
  }

  function blurCarouselInteractiveFocus() {
    const activeEl = document.activeElement;
    if (!activeEl || activeEl === document.body) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) || activeEl.isContentEditable) return;
    if (carouselContainer.contains(activeEl)) activeEl.blur();
  }

  function getClosestSlideIndex() {
    const currentScrollLeft = carouselSlides.scrollLeft;
    let closestIndex = currentSlideIndex;
    let smallestDistance = Number.POSITIVE_INFINITY;

    getSlides().forEach((slide, index) => {
      const distance = Math.abs(slide.offsetLeft - currentScrollLeft);
      if (distance < smallestDistance) {
        smallestDistance = distance;
        closestIndex = index;
      }
    });
    return closestIndex;
  }

  function updatePagination() {
    if (!paginationDotsContainer) return;
    paginationDotsContainer.innerHTML = '';
    const slides = getSlides();
    slides.forEach((_, index) => {
      const dot = document.createElement('span');
      dot.classList.add('pagination-dot');
      if (index === currentSlideIndex) dot.classList.add('active');
      dot.addEventListener('click', () => {
        if (!isNavBlocked()) showSlide(index, { releaseFocus: true });
      });
      paginationDotsContainer.appendChild(dot);
    });
  }

  function showSlide(index, options = {}) {
    const slides = getSlides();
    if (slides.length === 0) return;
    const { behavior = 'smooth', releaseFocus = false } = options;

    if (index < 0) currentSlideIndex = slides.length - 1;
    else if (index >= slides.length) currentSlideIndex = 0;
    else currentSlideIndex = index;

    const currentSlide = slides[currentSlideIndex];
    if (releaseFocus) blurCarouselInteractiveFocus();

    carouselSlides.scrollTo({ left: currentSlide.offsetLeft, behavior });
    updateSlideVisualState();

    window.clearTimeout(scrollSyncTimeoutId);
    scrollSyncTimeoutId = window.setTimeout(() => {
      carouselSlides.scrollLeft = currentSlide.offsetLeft;
      updateSlideVisualState();
    }, behavior === 'smooth' ? 220 : 0);

    updatePagination();
  }

  const nextSlide = () => showSlide(currentSlideIndex + 1, { releaseFocus: true });
  const prevSlide = () => showSlide(currentSlideIndex - 1, { releaseFocus: true });

  function syncCurrentSlideFromScroll() {
    const closestIndex = getClosestSlideIndex();
    if (closestIndex !== currentSlideIndex) {
      currentSlideIndex = closestIndex;
      updateSlideVisualState();
      updatePagination();
    }
  }

  prevBtn?.addEventListener('click', (event) => {
    if (isNavBlocked()) return;
    event.preventDefault();
    prevSlide();
  });

  nextBtn?.addEventListener('click', (event) => {
    if (isNavBlocked()) return;
    event.preventDefault();
    nextSlide();
  });

  document.addEventListener('keydown', (event) => {
    if (isNavBlocked()) return;
    if (
      document.activeElement &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) ||
        document.activeElement.isContentEditable)
    ) {
      return;
    }

    if (event.key === 'ArrowLeft' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      prevSlide();
    } else if (event.key === 'ArrowRight' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      nextSlide();
    } else if (event.key === ' ') {
      event.preventDefault();
      const currentSlide = getSlides()[currentSlideIndex];
      const audioIcon = currentSlide?.querySelector('.audio-icon-tailwind');
      if (audioIcon?.dataset.audioUrl) {
        playAudio(audioIcon.dataset.audioUrl, audioIcon);
      }
    }
  });

  let startX = 0;
  let isDragging = false;
  let initialScrollLeft = 0;

  carouselSlides.addEventListener('mousedown', (e) => {
    if (isNavBlocked()) return;
    isDragging = true;
    startX = e.pageX;
    initialScrollLeft = carouselSlides.scrollLeft;
    carouselSlides.style.cursor = 'grabbing';
  });

  carouselSlides.addEventListener('mouseleave', () => {
    if (isDragging) {
      isDragging = false;
      carouselSlides.style.cursor = 'grab';
    }
  });

  carouselSlides.addEventListener('mouseup', () => {
    isDragging = false;
    carouselSlides.style.cursor = 'grab';
  });

  carouselSlides.addEventListener('mousemove', (e) => {
    if (!isDragging || isNavBlocked()) return;
    e.preventDefault();
    const walk = (e.pageX - startX) * 1.5;
    carouselSlides.scrollLeft = initialScrollLeft - walk;
  });

  carouselSlides.addEventListener('scroll', () => {
    window.clearTimeout(scrollSyncTimeoutId);
    scrollSyncTimeoutId = window.setTimeout(syncCurrentSlideFromScroll, 90);
  });

  carouselSlides.addEventListener('touchstart', (e) => {
    if (isNavBlocked()) {
      e.preventDefault();
      return;
    }
    startX = e.touches[0].pageX;
    initialScrollLeft = carouselSlides.scrollLeft;
  });

  carouselSlides.addEventListener('touchmove', (e) => {
    if (isNavBlocked()) {
      e.preventDefault();
      return;
    }
    const walk = (e.touches[0].pageX - startX) * 1.5;
    carouselSlides.scrollLeft = initialScrollLeft - walk;
  });

  carouselSlides.addEventListener('touchend', (e) => {
    if (isNavBlocked()) {
      e.preventDefault();
      return;
    }
    const endX = e.changedTouches[0].pageX;
    if (startX - endX > 50) nextSlide();
    else if (endX - startX > 50) prevSlide();
  });

  function initHoverAndTooltips() {
    document.querySelectorAll('.card-view-mode').forEach((card) => {
      if (card.hasAttribute('title')) card.removeAttribute('title');
      card.style.cursor = 'default';

      card.querySelectorAll('*:not(.card-action-btn):not(.audio-icon-tailwind)[title]').forEach((el) => {
        const val = (el.getAttribute('title') || '').toLowerCase();
        if (val.includes('favorite') || val.includes('add to') || val.includes('toggle')) {
          el.removeAttribute('title');
        }
      });

      card.querySelectorAll('.audio-icon-tailwind').forEach((icon) => {
        icon.style.cursor = 'pointer';
        icon.style.pointerEvents = 'auto';
        icon.style.zIndex = '15';
      });

      const actionButtons = card.querySelector('.card-action-buttons');
      if (!actionButtons) return;
      card.addEventListener('mouseenter', () => { actionButtons.style.opacity = '1'; });
      card.addEventListener('mouseleave', () => {
        if (window.innerWidth > 480) actionButtons.style.opacity = '0';
      });
      actionButtons.addEventListener('mouseenter', () => { actionButtons.style.opacity = '1'; });
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth <= 480) {
        document.querySelectorAll('.card-action-buttons').forEach((el) => { el.style.opacity = '1'; });
      }
    });
  }

  function refreshAfterDelete() {
    const slides = getSlides();
    if (slides.length === 0) return;
    currentSlideIndex = Math.min(currentSlideIndex, slides.length - 1);
    showSlide(currentSlideIndex, { behavior: 'smooth' });
  }

  showSlide(0);
  initHoverAndTooltips();

  return { carouselSlides, showSlide, nextSlide, prevSlide, refreshAfterDelete };
}

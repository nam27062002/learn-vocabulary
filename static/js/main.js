/* Learn Vocabulary — Global navigation, dropdowns, avatar upload, audio proxy */

function speakText(text) {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}
window.speakText = speakText;

// Route cross-origin blocked audio (e.g. Cambridge Dictionary) through server proxy.
window.resolveAudioUrl = function (url) {
  if (!url) return '';
  try {
    const parsed = new URL(url, window.location.origin);
    if (
      parsed.hostname === 'dictionary.cambridge.org' ||
      parsed.hostname.endsWith('.dictionary.cambridge.org')
    ) {
      return '/api/audio-proxy/?url=' + encodeURIComponent(parsed.href);
    }
  } catch {
    // Fall through and return original URL
  }
  return url;
};

document.addEventListener('DOMContentLoaded', () => {
  const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.content || '';

  // Graceful avatar fallback when image fails to load
  document.querySelectorAll('[data-avatar-img]').forEach((img) => {
    const showFallback = () => {
      img.classList.add('hidden');
      const fallback = img.parentElement?.querySelector('[data-avatar-fallback]');
      fallback?.classList.remove('hidden');
    };
    img.addEventListener('error', showFallback);
    if (img.complete && img.naturalWidth === 0) showFallback();
  });

  // Mutual-exclusion dropdowns (More, Language, User)
  const dropdowns = [];
  const closeAllDropdowns = (exceptMenu = null) => {
    dropdowns.forEach(({ toggle, menu }) => {
      if (menu !== exceptMenu) {
        menu.classList.add('hidden');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  };

  const setupDropdown = (toggleId, menuId) => {
    const toggle = document.getElementById(toggleId);
    const menu = document.getElementById(menuId);
    if (!toggle || !menu) return;
    dropdowns.push({ toggle, menu });

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains('hidden');
      closeAllDropdowns(menu);
      menu.classList.toggle('hidden', !willOpen);
      toggle.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target) && !toggle.contains(e.target)) {
        menu.classList.add('hidden');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  };

  setupDropdown('more-toggle', 'more-menu');
  setupDropdown('lang-toggle', 'lang-menu');
  setupDropdown('user-toggle', 'user-menu');

  // Mobile navigation drawer
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileMenu = document.getElementById('mobile-menu');
  if (mobileToggle && mobileMenu) {
    mobileToggle.addEventListener('click', () => {
      closeAllDropdowns();
      const willOpen = mobileMenu.classList.contains('hidden');
      mobileMenu.classList.toggle('hidden', !willOpen);
      mobileToggle.setAttribute('aria-expanded', String(willOpen));
      mobileToggle.querySelectorAll('svg').forEach((svg) => svg.classList.toggle('hidden'));
    });
  }

  // Escape closes open menus and mobile drawer
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeAllDropdowns();
    if (mobileMenu && !mobileMenu.classList.contains('hidden')) {
      mobileMenu.classList.add('hidden');
      mobileToggle?.setAttribute('aria-expanded', 'false');
      const svgs = mobileToggle?.querySelectorAll('svg') || [];
      if (svgs.length > 1) {
        svgs[0].classList.remove('hidden');
        svgs[1].classList.add('hidden');
      }
    }
  });

  // Avatar upload (desktop + mobile)
  const bindAvatarInput = (inputId) => {
    const input = document.getElementById(inputId);
    if (!input) return;
    input.addEventListener('change', function () {
      const file = this.files?.[0];
      if (!file) return;
      const formData = new FormData();
      formData.append('avatar', file);
      const loading = document.getElementById('avatarLoading');
      loading?.classList.remove('hidden');

      fetch('/profile/avatar/', {
        method: 'POST',
        headers: { 'X-CSRFToken': csrfToken() },
        body: formData,
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.avatar_url) {
            const img = document.querySelector('[data-avatar-img]');
            const fallback = document.querySelector('[data-avatar-fallback]');
            if (img) {
              img.src = data.avatar_url;
              img.classList.remove('hidden');
            }
            fallback?.classList.add('hidden');
            window.Notify?.success('Avatar updated.');
          } else {
            window.Notify?.error(data.error || 'Could not update avatar.');
          }
        })
        .catch(() => window.Notify?.error('Could not update avatar.'))
        .finally(() => {
          loading?.classList.add('hidden');
          this.value = '';
        });
    });
  };
  bindAvatarInput('avatarInput');
  bindAvatarInput('avatarInputMobile');

  // Language switcher
  const langMenu = document.getElementById('lang-menu');
  langMenu?.querySelectorAll('button[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-lang');
      fetch('/api/set-language/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken() },
        body: JSON.stringify({ language: target }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data?.success) {
            closeAllDropdowns();
            window.location.reload();
          }
        })
        .catch(() => {});
    });
  });

  // Favorites count in More menu & mobile drawer
  function initializeFavoritesCount() {
    const navCount = document.getElementById('nav-favorites-count');
    const mobileCount = document.getElementById('mobile-favorites-count');
    if (!navCount && !mobileCount) return;

    fetch('/api/favorites/count/', { headers: { 'X-CSRFToken': csrfToken() } })
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) return;
        const count = Number(data.count || 0);
        [navCount, mobileCount].forEach((el) => {
          if (!el) return;
          el.textContent = String(count);
          el.classList.toggle('hidden', count <= 0);
        });
      })
      .catch(() => {});
  }

  initializeFavoritesCount();
  window.updateFavoritesCount = initializeFavoritesCount;
});

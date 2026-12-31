/* Auth page dropdown & keyboard interactions */
(function () {
  const menus = [];

  function closeAll(except) {
    menus.forEach((menu) => {
      if (menu && menu !== except) menu.classList.add('hidden');
    });
  }

  window.toggleLanguage = function toggleLanguage() {
    const menu = document.getElementById('language-menu');
    const dropdown = document.getElementById('language-dropdown');
    if (!menu || !dropdown) return;
    if (!menus.includes(menu)) menus.push(menu);
    closeAll(menu);
    menu.classList.toggle('hidden');
  };

  document.addEventListener('click', (event) => {
    const dropdown = document.getElementById('language-dropdown');
    const menu = document.getElementById('language-menu');
    if (dropdown && menu && !dropdown.contains(event.target)) {
      menu.classList.add('hidden');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAll(null);
  });
})();

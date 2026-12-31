/* Bootstrap manual_texts & gettext fallbacks from JSON data element */
(function () {
  const el = document.getElementById('i18n-data');
  try {
    window.manual_texts = el ? JSON.parse(el.textContent) : {};
  } catch (_) {
    window.manual_texts = {};
  }
  window.gettext = window.gettext || function (s) { return s; };
  window.ngettext = window.ngettext || function (s, p, n) { return n == 1 ? s : p; };
  window.interpolate = window.interpolate || function (s) { return s; };
})();

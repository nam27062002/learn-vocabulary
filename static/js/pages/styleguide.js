/* Interactive triggers for the dev-only style guide */

document.addEventListener('DOMContentLoaded', () => {
  const modal = document.getElementById('sg-demo-modal');
  const openBtn = document.getElementById('sg-open-modal');
  const closeBtns = document.querySelectorAll('[data-sg-close]');

  openBtn?.addEventListener('click', () => modal?.classList.add('is-open'));
  closeBtns.forEach((btn) => btn.addEventListener('click', () => modal?.classList.remove('is-open')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') modal?.classList.remove('is-open');
  });

  document.getElementById('sg-toast-success')?.addEventListener('click', () => {
    window.Notify?.success('Card saved to Academic Core B2.');
  });
  document.getElementById('sg-toast-error')?.addEventListener('click', () => {
    window.Notify?.error('Could not reach server. Try again.');
  });
  document.getElementById('sg-toast-warning')?.addEventListener('click', () => {
    window.Notify?.warning('Select at least one deck first.');
  });
});

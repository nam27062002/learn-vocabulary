/* Blacklist page pure UI helpers & i18n loader */
import { readJsonScript } from '../../core/dom.js';

export function loadBlacklistLabels() {
  return readJsonScript('blacklist-config', {}).labels || {};
}

export function getCefrLevelColor(level) {
  const gradients = {
    A1: 'linear-gradient(135deg, #4CAF50 0%, #66BB6A 100%)',
    A2: 'linear-gradient(135deg, #8BC34A 0%, #9CCC65 100%)',
    B1: 'linear-gradient(135deg, #FFC107 0%, #FFD54F 100%)',
    B2: 'linear-gradient(135deg, #FF9800 0%, #FFB74D 100%)',
    C1: 'linear-gradient(135deg, #FF5722 0%, #FF7043 100%)',
    C2: 'linear-gradient(135deg, #F44336 0%, #EF5350 100%)',
  };
  return gradients[level] || 'linear-gradient(135deg, #9E9E9E 0%, #BDBDBD 100%)';
}

export function getCefrLevelDescription(level) {
  const descriptions = {
    A1: 'Beginner',
    A2: 'Elementary',
    B1: 'Intermediate',
    B2: 'Upper Intermediate',
    C1: 'Advanced',
    C2: 'Proficient',
  };
  return descriptions[level] || 'Unknown';
}

export function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

export function formatDate(dateString) {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function debounce(fn, delay) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), delay);
  };
}

export function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.innerHTML = `
    <div class="notification-content">
      <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
      <span>${message}</span>
    </div>
  `;
  const colors = {
    success: 'linear-gradient(135deg, #10b981, #059669)',
    error: 'linear-gradient(135deg, #ef4444, #dc2626)',
    info: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
  };
  notification.style.cssText = `
    position: fixed; top: 20px; right: 20px; background: ${colors[type] || colors.info};
    color: white; padding: 14px 20px; border-radius: 12px;
    box-shadow: 0 10px 25px rgba(0,0,0,0.2); z-index: 10000;
    transform: translateX(400px); transition: transform 0.3s ease;
    max-width: 400px; font-weight: 500;
  `;
  document.body.appendChild(notification);
  setTimeout(() => { notification.style.transform = 'translateX(0)'; }, 100);
  setTimeout(() => {
    notification.style.transform = 'translateX(400px)';
    setTimeout(() => { if (notification.parentNode) notification.parentNode.removeChild(notification); }, 300);
  }, 4000);
}

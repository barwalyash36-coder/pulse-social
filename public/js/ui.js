(function initUiModule() {
  const AVATAR_PALETTE = [
    '#E04F33',
    '#2563EB',
    '#0D9488',
    '#7C3AED',
    '#D97706',
    '#DB2777',
    '#059669',
    '#4F46E5',
  ];

  function getMonogramColor(seedText) {
    const str = String(seedText || 'U');
    let hash = 0;
    for (let i = 0; i < str.length; i += 1) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
  }

  function getInitials(displayName, username) {
    const source = (displayName || username || 'U').trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }

  /**
   * Create an XSS-safe avatar element with uploaded image or monogram fallback.
   */
  function createAvatar(user, sizeClass = '') {
    const wrapper = document.createElement('div');
    wrapper.className = `avatar ${sizeClass}`.trim();

    if (user && user.profile_pic) {
      const img = document.createElement('img');
      img.src = user.profile_pic;
      img.alt = `${user.display_name || user.username || 'User'} avatar`;
      img.loading = 'lazy';
      wrapper.appendChild(img);
      return wrapper;
    }

    const label = getInitials(user && user.display_name, user && user.username);
    wrapper.style.backgroundColor = getMonogramColor((user && user.username) || label);
    wrapper.textContent = label;
    return wrapper;
  }

  function formatRelativeTime(isoDate) {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '';
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 45) return 'just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`.trim();
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function renderSkeletons(container, count = 3) {
    container.replaceChildren();
    for (let i = 0; i < count; i += 1) {
      const card = document.createElement('div');
      card.className = 'skeleton-card';

      const avatar = document.createElement('div');
      avatar.className = 'skeleton-box skeleton-avatar';

      const lines = document.createElement('div');
      lines.className = 'skeleton-lines';

      const l1 = document.createElement('div');
      l1.className = 'skeleton-box';
      l1.style.height = '14px';
      l1.style.width = '40%';

      const l2 = document.createElement('div');
      l2.className = 'skeleton-box';
      l2.style.height = '14px';
      l2.style.width = '92%';

      const l3 = document.createElement('div');
      l3.className = 'skeleton-box';
      l3.style.height = '14px';
      l3.style.width = '68%';

      lines.append(l1, l2, l3);
      card.append(avatar, lines);
      container.appendChild(card);
    }
  }

  function renderEmptyState(container, { title, description, actionLabel, onAction } = {}) {
    container.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'empty-state';

    const h3 = document.createElement('h3');
    h3.textContent = title || 'Nothing here yet';
    wrap.appendChild(h3);

    if (description) {
      const p = document.createElement('p');
      p.textContent = description;
      wrap.appendChild(p);
    }

    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = actionLabel;
      btn.addEventListener('click', onAction);
      wrap.appendChild(btn);
    }

    container.appendChild(wrap);
  }

  function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = true;
  }

  function bindModalCloseHandlers() {
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeModal(backdrop);
        }
      });
      backdrop.querySelectorAll('[data-modal-close]').forEach((btn) => {
        btn.addEventListener('click', () => closeModal(backdrop));
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop:not([hidden])').forEach((m) => closeModal(m));
      }
    });
  }

  function openLightbox(imageUrl) {
    const modal = document.getElementById('lightbox-modal');
    const img = document.getElementById('lightbox-img');
    if (!modal || !img || !imageUrl) return;
    img.src = imageUrl;
    openModal(modal);
  }

  document.addEventListener('DOMContentLoaded', bindModalCloseHandlers);

  window.PulseUI = {
    createAvatar,
    formatRelativeTime,
    showToast,
    renderSkeletons,
    renderEmptyState,
    openModal,
    closeModal,
    openLightbox,
  };
})();

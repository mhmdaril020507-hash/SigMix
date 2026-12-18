(() => {
  'use strict';

  function bindHideShortcutToggle() {
    const toggleBtn = document.getElementById('dockHideToggleBtn');
    const panel = document.getElementById('quickShortcutPanel');
    const labelEl = document.getElementById('dockHideLabel');
    const iconEl = document.getElementById('dockHideIcon');
    const appShell = document.querySelector('.app-shell');

    if (!toggleBtn || !panel) return;

    // Pastikan panel awal tertutup sesuai atribut hidden pada HTML
    const setPanelOpen = (isOpen) => {
      panel.hidden = !isOpen;
      panel.style.display = isOpen ? '' : 'none';
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      toggleBtn.classList.toggle('active', isOpen);
      if (labelEl) labelEl.textContent = isOpen ? 'Show' : 'Hide';
      if (iconEl) iconEl.textContent = isOpen ? '▲' : '▼';
    };

    setPanelOpen(!panel.hasAttribute('hidden'));

    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      // Pastikan mixer-hidden tidak menyembunyikan seluruh grid secara tidak sengaja
      if (appShell) appShell.classList.remove('mixer-hidden');
      const nextOpen = panel.hidden;
      setPanelOpen(nextOpen);
    });
  }

  function bindDockScrollTabs() {
    const dock = document.getElementById('channelBottomDock');
    if (!dock) return;

    dock.querySelectorAll('.dock-tab-btn[data-scroll-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetSel = btn.getAttribute('data-scroll-target');
        if (!targetSel) return;

        if (targetSel === '#openSettingsButton') {
          document.getElementById('openSettingsButton')?.click();
          return;
        }

        const targetEl = document.querySelector(targetSel);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      });
    });
  }

  function initLabelsDock() {
    bindHideShortcutToggle();
    bindDockScrollTabs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLabelsDock, { once: true });
  } else {
    initLabelsDock();
  }
})();

(() => {
  'use strict';

  function ensureBrowserChannelVisible() {
    const appShell = document.querySelector('.app-shell');
    if (appShell) {
      appShell.classList.remove('mixer-hidden');
    }

    const browserStrip = document.querySelector('.channel-strip[data-channel="3"]');
    if (browserStrip) {
      browserStrip.style.removeProperty('display');
      browserStrip.style.removeProperty('visibility');
    }
  }

  function bindHideShortcutToggle() {
    const toggleBtn = document.getElementById('dockHideToggleBtn');
    const panel = document.getElementById('quickShortcutPanel');
    const labelEl = document.getElementById('dockHideLabel');
    const iconEl = document.getElementById('dockHideIcon');
    const appShell = document.querySelector('.app-shell');

    if (!toggleBtn || !panel) return;
    if (toggleBtn.dataset.hideBound === '1') return;
    toggleBtn.dataset.hideBound = '1';

    const setPanelOpen = (isOpen) => {
      const open = Boolean(isOpen);
      panel.hidden = !open;
      panel.setAttribute('aria-hidden', String(!open));
      panel.style.display = open ? 'block' : 'none';

      toggleBtn.setAttribute('aria-expanded', String(open));
      toggleBtn.classList.toggle('active', open);

      // Saat panel shortcut terbuka, label tombol menjadi "Hide" untuk menutupnya; saat tertutup menjadi "Show"
      if (labelEl) labelEl.textContent = open ? 'Hide' : 'Show';
      if (iconEl) iconEl.textContent = open ? '▼' : '▲';
    };

    setPanelOpen(!panel.hasAttribute('hidden'));

    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (appShell) appShell.classList.remove('mixer-hidden');
      setPanelOpen(panel.hidden);
    });
  }

  function bindDockScrollTabs() {
    const dock = document.getElementById('channelBottomDock');
    if (!dock) return;

    const buttons = Array.from(dock.querySelectorAll('.dock-tab-btn[data-scroll-target]'));
    buttons.forEach((btn) => {
      if (btn.dataset.scrollBound === '1') return;
      btn.dataset.scrollBound = '1';

      btn.addEventListener('click', () => {
        const targetSel = btn.getAttribute('data-scroll-target');
        if (!targetSel) return;

        ensureBrowserChannelVisible();

        if (targetSel === '#openSettingsButton') {
          const settingsBtn = document.getElementById('openSettingsButton');
          const settingsDialog = document.getElementById('settingsDialog');
          if (settingsBtn) {
            settingsBtn.click();
          } else if (settingsDialog && typeof settingsDialog.showModal === 'function') {
            settingsDialog.showModal();
          }
          return;
        }

        const targetEl = document.querySelector(targetSel);
        if (targetEl) {
          targetEl.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center'
          });
        }

        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
  }

  function initLabelsDock() {
    ensureBrowserChannelVisible();
    bindHideShortcutToggle();
    bindDockScrollTabs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLabelsDock, { once: true });
  } else {
    initLabelsDock();
  }
})();

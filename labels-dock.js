(() => {
  'use strict';

  function getAppShell() {
    return document.querySelector('.app-shell');
  }

  function getShortcutPanel() {
    return document.getElementById('quickShortcutPanel');
  }

  function getPadPanel() {
    return document.getElementById('padDetailPanel');
  }

  function syncMixerVisibilityToNative(visible) {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setMixerVisible === 'function') {
        window.AndroidBridge.setMixerVisible(Boolean(visible));
      }
    } catch (_) {}
  }

  function setMixerVisible(visible) {
    const appShell = getAppShell();
    if (!appShell) return;

    const show = Boolean(visible);
    appShell.classList.toggle('mixer-hidden', !show);
    appShell.classList.toggle('is-hidden', !show);
    if (show) {
      appShell.removeAttribute('hidden');
    }

    const kontrolBtn = document.querySelector('[data-dock-tab="kontrol"]');
    if (kontrolBtn) {
      kontrolBtn.classList.toggle('active', show);
      kontrolBtn.setAttribute('aria-pressed', String(show));
    }

    syncMixerVisibilityToNative(show);
  }

  function ensureBrowserChannelVisible() {
    const browserStrip = document.querySelector('.channel-strip[data-channel="3"]');
    if (browserStrip) {
      browserStrip.style.removeProperty('display');
      browserStrip.style.removeProperty('visibility');
    }
  }

  function closePadPanelIfOpen() {
    const padPanel = getPadPanel();
    if (!padPanel) return;
    padPanel.classList.remove('is-open');
    padPanel.setAttribute('aria-hidden', 'true');
    padPanel.hidden = true;
    padPanel.style.display = 'none';
  }

  function bindHideShortcutToggle() {
    const toggleBtn = document.getElementById('dockHideToggleBtn');
    const panel = getShortcutPanel();
    const labelEl = document.getElementById('dockHideLabel');
    const iconEl = document.getElementById('dockHideIcon');

    if (!toggleBtn || !panel) return;
    if (toggleBtn.dataset.hideBound === '1') return;
    toggleBtn.dataset.hideBound = '1';

    const setPanelOpen = (isOpen) => {
      const open = Boolean(isOpen);
      if (open) {
        closePadPanelIfOpen();
      }

      panel.hidden = !open;
      panel.setAttribute('aria-hidden', String(!open));
      panel.style.display = open ? 'block' : 'none';

      toggleBtn.setAttribute('aria-expanded', String(open));
      toggleBtn.classList.toggle('active', open);

      if (labelEl) labelEl.textContent = open ? 'Hide' : 'Show';
      if (iconEl) iconEl.textContent = open ? '▼' : '▲';
    };

    setPanelOpen(!panel.hasAttribute('hidden'));

    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setPanelOpen(panel.hidden);
    });
  }

  function bindControlToggle() {
    const dock = document.getElementById('channelBottomDock');
    if (!dock) return;

    const controlBtn = dock.querySelector('[data-dock-tab="kontrol"]');
    if (!controlBtn || controlBtn.dataset.controlBound === '1') return;
    controlBtn.dataset.controlBound = '1';

    const appShell = getAppShell();
    const initiallyHidden = appShell
      ? (appShell.classList.contains('mixer-hidden')
          || appShell.classList.contains('is-hidden')
          || appShell.hasAttribute('hidden'))
      : false;
    controlBtn.classList.toggle('active', !initiallyHidden);
    controlBtn.setAttribute('aria-pressed', String(!initiallyHidden));

    controlBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const shell = getAppShell();
      if (!shell) return;

      const isCurrentlyHidden = shell.classList.contains('mixer-hidden')
        || shell.classList.contains('is-hidden')
        || shell.hasAttribute('hidden');
      setMixerVisible(isCurrentlyHidden);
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

        // Pastikan mixer terlihat saat menggulir ke channel/target tertentu
        setMixerVisible(true);

        const targetEl = document.querySelector(targetSel);
        if (targetEl) {
          targetEl.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center'
          });
        }

        buttons.forEach((b) => {
          if (b.getAttribute('data-dock-tab') !== 'kontrol') {
            b.classList.remove('active');
          }
        });
        if (btn.getAttribute('data-dock-tab') !== 'kontrol') {
          btn.classList.add('active');
        }
      });
    });
  }

  function initLabelsDock() {
    ensureBrowserChannelVisible();
    bindHideShortcutToggle();
    bindControlToggle();
    bindDockScrollTabs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLabelsDock, { once: true });
  } else {
    initLabelsDock();
  }
})();

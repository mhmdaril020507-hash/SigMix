(() => {
  'use strict';

  const GRIP_VISIBLE_HEIGHT = 14;

  function getAppShell() {
    return document.querySelector('.app-shell') || document.getElementById('mixerAppShell');
  }

  function getShortcutPanel() {
    return document.getElementById('quickShortcutPanel');
  }

  function getPadPanel() {
    return document.getElementById('padDetailPanel');
  }

  function getBottomDock() {
    return document.getElementById('channelBottomDock') || document.querySelector('.channel-bottom-dock');
  }

  function anchorFixedBarsToBody() {
    if (!document.body) return;
    const dock = getBottomDock();
    const shortcutPanel = getShortcutPanel();
    const padPanel = getPadPanel();

    if (dock && dock.parentElement !== document.body) {
      document.body.appendChild(dock);
    }
    if (shortcutPanel && shortcutPanel.parentElement !== document.body) {
      document.body.appendChild(shortcutPanel);
    }
    if (padPanel && padPanel.parentElement !== document.body) {
      document.body.appendChild(padPanel);
    }
  }

  function isMixerHidden(appShell) {
    if (!appShell) return false;
    return (
      appShell.classList.contains('mixer-hidden') ||
      appShell.classList.contains('is-hidden') ||
      appShell.hasAttribute('hidden')
    );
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
      const currentHeight = appShell.getBoundingClientRect().height;
      if (currentHeight <= 60) {
        document.documentElement.style.removeProperty('--mixer-height');
      }
    }

    const dock = getBottomDock();
    if (dock) {
      dock.style.display = 'flex';
      dock.style.visibility = 'visible';
    }

    document.querySelectorAll('[data-dock-tab="kontrol"]').forEach((btn) => {
      btn.classList.toggle('active', show);
      btn.setAttribute('aria-pressed', String(show));
    });

    syncMixerVisibilityToNative(show);
  }

  function ensureBrowserChannelVisible() {
    const browserStrip = document.querySelector('.channel-strip[data-channel="3"]');
    if (browserStrip) {
      browserStrip.style.removeProperty('display');
      browserStrip.style.removeProperty('visibility');
    }
  }

  function syncPadDockButtons(isOpen) {
    const open = Boolean(isOpen);
    document.querySelectorAll('[data-dock-tab="pad"]').forEach((btn) => {
      btn.classList.toggle('pad-dock-active', open);
      btn.classList.toggle('active', open);
      btn.setAttribute('aria-pressed', String(open));
    });
  }

  function isPadPanelOpen() {
    const padPanel = getPadPanel();
    if (!padPanel) return false;
    return (
      !padPanel.hidden &&
      padPanel.classList.contains('is-open') &&
      padPanel.getAttribute('aria-hidden') === 'false'
    );
  }

  function closePadPanelIfOpen() {
    const padPanel = getPadPanel();
    if (padPanel) {
      padPanel.classList.remove('is-open');
      padPanel.setAttribute('aria-hidden', 'true');
      padPanel.hidden = true;
      padPanel.style.display = 'none';
    }
    syncPadDockButtons(false);
  }

  function togglePadPanelFallback() {
    const padPanel = getPadPanel();
    if (!padPanel) return;

    if (isPadPanelOpen()) {
      closePadPanelIfOpen();
      return;
    }

    setShortcutPanelOpen(false);

    padPanel.hidden = false;
    padPanel.classList.add('is-open');
    padPanel.setAttribute('aria-hidden', 'false');
    padPanel.style.display = '';
    syncPadDockButtons(true);
  }

  function getClosedTranslateY(panel) {
    const h = panel ? panel.getBoundingClientRect().height : 0;
    return Math.max(0, h - GRIP_VISIBLE_HEIGHT);
  }

  function setShortcutPanelOpen(isOpen) {
    const panel = getShortcutPanel();
    if (!panel) return;

    const open = Boolean(isOpen);
    if (open) {
      closePadPanelIfOpen();
    }

    panel.removeAttribute('hidden');
    panel.classList.remove('is-dragging');
    panel.classList.toggle('is-open', open);
    panel.setAttribute('aria-hidden', String(!open));
    panel.style.display = 'flex';
    panel.style.transform = '';
  }

  function bindHideShortcutToggle() {
    const panel = getShortcutPanel();
    if (!panel) return;

    const grip = document.getElementById('hideSheetGrip');
    if (grip && grip.dataset.gripBound !== '1') {
      grip.dataset.gripBound = '1';

      let startY = 0;
      let startTranslate = 0;
      let currentTranslate = 0;
      let dragging = false;
      let moved = false;
      let rafId = 0;
      let pendingTranslate = null;

      const flushTransform = () => {
        rafId = 0;
        if (pendingTranslate !== null) {
          panel.style.transform = `translate3d(0, ${Math.round(pendingTranslate)}px, 0)`;
        }
      };

      const onPointerDown = (e) => {
        e.preventDefault();
        startY = e.clientY;
        const maxClosed = getClosedTranslateY(panel);
        const isOpen = panel.classList.contains('is-open');
        startTranslate = isOpen ? 0 : maxClosed;
        currentTranslate = startTranslate;
        dragging = true;
        moved = false;
        panel.classList.add('is-dragging');

        if (grip.setPointerCapture) {
          try { grip.setPointerCapture(e.pointerId); } catch (_) {}
        }
      };

      const onPointerMove = (e) => {
        if (!dragging) return;
        const dy = e.clientY - startY;
        if (Math.abs(dy) > 5) moved = true;

        const maxClosed = getClosedTranslateY(panel);
        currentTranslate = Math.min(maxClosed, Math.max(0, startTranslate + dy));
        pendingTranslate = currentTranslate;

        if (!rafId) {
          rafId = requestAnimationFrame(flushTransform);
        }
      };

      const onPointerUp = (e) => {
        if (!dragging) return;
        dragging = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        pendingTranslate = null;
        panel.classList.remove('is-dragging');

        if (grip.releasePointerCapture) {
          try { grip.releasePointerCapture(e.pointerId); } catch (_) {}
        }

        const wasOpen = panel.classList.contains('is-open');
        if (!moved) {
          setShortcutPanelOpen(!wasOpen);
          return;
        }

        const maxClosed = getClosedTranslateY(panel);
        const shouldOpen = currentTranslate < maxClosed * 0.5;
        setShortcutPanelOpen(shouldOpen);
      };

      grip.addEventListener('pointerdown', onPointerDown);
      grip.addEventListener('pointermove', onPointerMove);
      grip.addEventListener('pointerup', onPointerUp);
      grip.addEventListener('pointercancel', onPointerUp);
    }

    setShortcutPanelOpen(panel.classList.contains('is-open'));
  }

  function bindMixerHeightGrip() {
    const grip = document.getElementById('mixerHeightGrip');
    const appShell = getAppShell();
    if (!grip || !appShell || grip.dataset.mixerGripBound === '1') return;
    grip.dataset.mixerGripBound = '1';

    let startY = 0;
    let startHeight = 0;
    let lastHeight = 0;
    let dragging = false;
    let rafId = 0;
    let pendingHeight = null;

    const getMaxHeight = () => {
      const dock = getBottomDock();
      const dockH = dock ? dock.getBoundingClientRect().height : 46;
      return Math.max(120, window.innerHeight - dockH - 14);
    };

    const flushHeight = () => {
      rafId = 0;
      if (pendingHeight !== null) {
        document.documentElement.style.setProperty('--mixer-height', `${Math.round(pendingHeight)}px`);
      }
    };

    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      startY = e.clientY;
      startHeight = appShell.getBoundingClientRect().height;
      lastHeight = startHeight;
      dragging = true;
      appShell.classList.add('is-resizing');
      if (grip.setPointerCapture) {
        try { grip.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    grip.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const deltaY = e.clientY - startY;
      const nextH = Math.min(getMaxHeight(), Math.max(24, startHeight - deltaY));
      lastHeight = nextH;
      pendingHeight = nextH;

      if (!rafId) {
        rafId = requestAnimationFrame(flushHeight);
      }
    });

    const stopDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pendingHeight = null;
      appShell.classList.remove('is-resizing');
      if (e && grip.releasePointerCapture) {
        try { grip.releasePointerCapture(e.pointerId); } catch (_) {}
      }

      if (lastHeight <= 60) {
        setMixerVisible(false);
      } else {
        document.documentElement.style.setProperty('--mixer-height', `${Math.round(lastHeight)}px`);
        setMixerVisible(true);
      }
    };

    grip.addEventListener('pointerup', stopDrag);
    grip.addEventListener('pointercancel', stopDrag);
  }

  function setActiveDockTab(activeBtn) {
    const dock = getBottomDock();
    if (!dock) return;
    const allTabs = Array.from(dock.querySelectorAll('.dock-tab-btn'));
    allTabs.forEach((b) => {
      const tabName = b.getAttribute('data-dock-tab');
      if (tabName === 'kontrol') return;
      if (tabName === 'pad') {
        const padOpen = b === activeBtn ? isPadPanelOpen() : false;
        b.classList.toggle('pad-dock-active', padOpen);
        b.classList.toggle('active', padOpen);
        b.setAttribute('aria-pressed', String(padOpen));
        return;
      }
      b.classList.toggle('active', b === activeBtn);
    });
  }

  function bindBottomDockTabs() {
    const dock = getBottomDock();
    if (!dock) return;

    const appShell = getAppShell();
    const initiallyVisible = appShell ? !isMixerHidden(appShell) : true;

    const buttons = Array.from(dock.querySelectorAll('.dock-tab-btn'));
    buttons.forEach((btn) => {
      const tabName = btn.getAttribute('data-dock-tab');

      if (tabName === 'kontrol') {
        btn.classList.toggle('active', initiallyVisible);
        btn.setAttribute('aria-pressed', String(initiallyVisible));
      } else if (tabName === 'pad') {
        syncPadDockButtons(isPadPanelOpen());
      }

      if (btn.dataset.dockTabBound === '1') return;
      btn.dataset.dockTabBound = '1';

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        ensureBrowserChannelVisible();

        if (tabName === 'kontrol') {
          const shell = getAppShell();
          if (!shell) return;
          const nextVisible = isMixerHidden(shell);
          setMixerVisible(nextVisible);
          return;
        }

        if (tabName === 'pad') {
          setMixerVisible(true);
          if (typeof window.__sigitalllTogglePadPanel === 'function') {
            window.__sigitalllTogglePadPanel(e);
          } else {
            togglePadPanelFallback();
          }
          setActiveDockTab(btn);
          return;
        }

        closePadPanelIfOpen();

        const targetSel = btn.getAttribute('data-scroll-target');
        if (targetSel === '#openSettingsButton') {
          const settingsBtn = document.getElementById('openSettingsButton');
          const settingsDialog = document.getElementById('settingsDialog');
          if (settingsBtn) {
            settingsBtn.click();
          } else if (settingsDialog && typeof settingsDialog.showModal === 'function') {
            settingsDialog.showModal();
          }
          setActiveDockTab(btn);
          return;
        }

        setMixerVisible(true);
        setActiveDockTab(btn);

        if (targetSel) {
          const targetEl = document.querySelector(targetSel);
          if (targetEl) {
            targetEl.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
              inline: 'center'
            });
          }
        }
      });
    });
  }

  function initLabelsDock() {
    anchorFixedBarsToBody();
    ensureBrowserChannelVisible();
    bindHideShortcutToggle();
    bindMixerHeightGrip();
    bindBottomDockTabs();
    syncPadDockButtons(isPadPanelOpen());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLabelsDock, { once: true });
  } else {
    initLabelsDock();
  }
})();

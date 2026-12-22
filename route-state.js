(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const BOTTOM_LABEL_STORAGE_KEY = 'sigitalll_channel_bottom_labels_v1';

  const defaultBottomLabels = new WeakMap();
  let activeBottomLabelEditor = null;
  let cleanupBottomLabelEditor = null;

  const presetBgColors = [
    '#2b2f36',
    '#32363b',
    '#3a86ff',
    '#27321d',
    '#3b3118',
    '#4a2222'
  ];

  const channelRoutes = {
    1: '1',
    2: '1'
  };

  let activeInputRoute = '1';
  let mixerPageHidden = false;
  let shortcutKeyOffset = 0;
  let activeDockKey = null;

  const hiddenDockBarContents = new Set();

  function notify(message) {
    const core = window.__sigitalllPadCore;
    if (typeof core?.notify === 'function') {
      core.notify(message);
      return;
    }
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast.__timer);
    toast.__timer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  }

  function syncMixerVisibilityToNative(visible) {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setMixerVisible === 'function') {
        window.AndroidBridge.setMixerVisible(Boolean(visible));
      }
    } catch (_) {}
  }

  function normalizeInputRoute(val) {
    const clean = String(val ?? '').trim().toLowerCase();
    if (clean === '2' || clean === 'in 2' || clean === 'ch2') return '2';
    if (clean === '1+2' || clean === '1 + 2' || clean === 'both' || clean === 'stereo') return '1+2';
    return '1';
  }

  function getSelectChannelNumber(sel, index = 0) {
    const fromAttr = Number(sel?.dataset?.channel);
    if (fromAttr === 1 || fromAttr === 2) return fromAttr;

    const strip = sel?.closest?.('.channel-strip[data-channel]');
    const fromStrip = Number(strip?.dataset?.channel);
    if (fromStrip === 1 || fromStrip === 2) return fromStrip;

    return index === 1 ? 2 : 1;
  }

  function getTargetsForChannel(sourceCh) {
    const ch = Number(sourceCh);
    const route = ch === 1 || ch === 2 ? channelRoutes[ch] : activeInputRoute;
    if (route === '2') return [2];
    if (route === '1+2') return [1, 2];
    return [1];
  }

  function getRouteMicTargets() {
    const merged = new Set([...getTargetsForChannel(1), ...getTargetsForChannel(2)]);
    const validIds = [1, 2];
    const targets = [...merged].filter(ch => validIds.includes(ch));
    return targets.length > 0 ? targets : [validIds[0]];
  }

  function syncRouteSelectsUI() {
    $$('.input-target-select').forEach((sel, idx) => {
      const ch = getSelectChannelNumber(sel, idx);
      const route = channelRoutes[ch] || '1';
      if (sel.value !== route) {
        sel.value = route;
      }
    });

    activeInputRoute = channelRoutes[1] || '1';
    window.__sigitalllPadCore?.wireUsbSplitterToChannels?.();
    syncShortcutPanelState();
    window.__sigitalllPadCore?.syncAudioDialogUI?.();
  }

  function setChannelInputRoute(ch, nextRoute, silent = false) {
    const channelNum = Number(ch) === 2 ? 2 : 1;
    channelRoutes[channelNum] = normalizeInputRoute(nextRoute);
    syncRouteSelectsUI();

    if (!silent) {
      notify(`Channel ${channelNum} → IN ${channelRoutes[channelNum].toUpperCase()}`);
    }
  }

  function setInputRoute(nextRoute, silent = false) {
    const norm = normalizeInputRoute(nextRoute);
    channelRoutes[1] = norm;
    channelRoutes[2] = norm;
    syncRouteSelectsUI();

    if (!silent) {
      notify(`Target input efek/insert: IN ${norm.toUpperCase()}`);
    }
  }

  function updateKeyResetLabel() {
    const resetBtn = $('#shortcutKeyReset');
    if (!resetBtn) return;
    resetBtn.innerHTML = `Reset<br><small>${shortcutKeyOffset}</small>`;
  }

  function syncShortcutPanelState() {
    const core = window.__sigitalllPadCore;
    const channels = core?.channels;
    const routeTargets = getRouteMicTargets();

    const badge = $('#shortcutRouteBadge');
    if (badge) {
      badge.textContent = `ROUTE: CH1=${String(channelRoutes[1]).toUpperCase()} · CH2=${String(channelRoutes[2]).toUpperCase()}`;
    }

    $$('[data-shortcut-toggle-mute]').forEach(btn => {
      const ch = Number(btn.dataset.shortcutToggleMute);
      const muteToggle = $(`.mix-toggle.mute-toggle[data-channel="${ch}"]`);
      const isMuted = muteToggle
        ? muteToggle.classList.contains('active')
        : Boolean(channels?.get?.(ch)?.mute);
      btn.classList.toggle('active', isMuted);
    });

    $$('[data-shortcut-insert]').forEach(btn => {
      const [chStr, insKey] = String(btn.dataset.shortcutInsert || '').split(':');
      const ch = Number(chStr);
      const slotBtn = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
      const graph = channels?.get?.(ch);
      const isActive = slotBtn
        ? slotBtn.classList.contains('active')
        : Boolean(graph?.inserts?.state?.[insKey]);
      btn.classList.toggle('active', isActive);
    });

    $$('[data-shortcut-route-insert]').forEach(btn => {
      const insKey = String(btn.dataset.shortcutRouteInsert || '').trim();
      if (!insKey) return;
      const isActive = routeTargets.some(ch => {
        const slotBtn = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
        const graph = channels?.get?.(ch);
        return slotBtn
          ? slotBtn.classList.contains('active')
          : Boolean(graph?.inserts?.state?.[insKey]);
      });
      btn.classList.toggle('active', isActive);
    });

    $$('[data-shortcut-fx]').forEach(btn => {
      const [chStr, fxKey] = String(btn.dataset.shortcutFx || '').split(':');
      const ch = Number(chStr);
      const fxInput = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
      const isFxOn = fxInput ? Number(fxInput.value) > 0 : false;
      btn.classList.toggle('active', isFxOn);
    });

    $$('[data-shortcut-route-fx]').forEach(btn => {
      const fxKey = String(btn.dataset.shortcutRouteFx || '').trim();
      if (!fxKey) return;
      const isFxOn = routeTargets.some(ch => {
        const inp = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
        return inp ? Number(inp.value) > 0 : false;
      });
      btn.classList.toggle('active', isFxOn);
    });

    updateKeyResetLabel();
  }

  function ensureDockPermanent() {
    const dock = $('#channelBottomDock');
    if (!dock) return;
    dock.hidden = false;
    dock.style.display = 'grid';
    dock.style.visibility = 'visible';
    dock.style.opacity = '1';
  }

  function setShortcutPanelOpen(open) {
    const isOpen = Boolean(open);
    const panel = $('#quickShortcutPanel');
    const toggleBtn = $('#dockHideToggleBtn');
    const hideIcon = $('#dockHideIcon');
    const hideLabel = $('#dockHideLabel');

    if (isOpen) {
      setPadPanelOpen(false);
    }

    if (panel) {
      panel.hidden = !isOpen;
      panel.setAttribute('aria-hidden', String(!isOpen));
      panel.style.display = isOpen ? 'block' : 'none';
    }
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      toggleBtn.classList.toggle('active', isOpen);
    }
    if (hideIcon) {
      hideIcon.textContent = isOpen ? '▼' : '▲';
    }
    if (hideLabel) {
      hideLabel.textContent = isOpen ? 'Hide' : 'Show';
    }
    if (isOpen) {
      syncShortcutPanelState();
    }
  }

  function setPadPanelOpen(open) {
    const isOpen = Boolean(open);
    const padPanel = $('#padDetailPanel');
    const padBtn = $('[data-dock-tab="pad"]');

    if (isOpen) {
      setShortcutPanelOpen(false);
    }

    if (padPanel) {
      padPanel.hidden = !isOpen;
      padPanel.classList.toggle('is-open', isOpen);
      padPanel.setAttribute('aria-hidden', String(!isOpen));
      padPanel.style.display = isOpen ? 'block' : 'none';
    }
    if (padBtn) {
      padBtn.classList.toggle('active', isOpen);
      padBtn.setAttribute('aria-pressed', String(isOpen));
    }
  }

  function setMixerHiddenState(hidden) {
    mixerPageHidden = Boolean(hidden);
    const show = !mixerPageHidden;
    const shell = $('.app-shell');

    if (shell) {
      shell.classList.toggle('mixer-hidden', mixerPageHidden);
      shell.classList.toggle('is-hidden', mixerPageHidden);
      if (show) {
        shell.removeAttribute('hidden');
      }
    }

    const controlBtn = $('[data-dock-tab="kontrol"]');
    if (controlBtn) {
      controlBtn.classList.toggle('active', show);
      controlBtn.setAttribute('aria-pressed', String(show));
    }

    if (mixerPageHidden) {
      closeBottomLabelEditor();
      setShortcutPanelOpen(false);
      setPadPanelOpen(false);
    }

    syncMixerVisibilityToNative(show);
    ensureDockPermanent();
  }

  function getDockKey(btn, index = 0) {
    return btn?.dataset?.dockTab || btn?.id || `dock-${index}`;
  }

  function applyDockContentVisibility(btn, index = 0) {
    if (!btn) return;
    const key = getDockKey(btn, index);
    const isContentHidden = hiddenDockBarContents.has(key);
    btn.classList.toggle('bar-content-hidden', isContentHidden);

    const tabKey = btn?.dataset?.dockTab || '';
    if (btn.id === 'dockHideToggleBtn' || tabKey === 'hide-toggle' || tabKey === 'show') {
      setShortcutPanelOpen(!isContentHidden);
      ensureDockPermanent();
      return;
    }

    if (tabKey === 'pad') {
      setPadPanelOpen(!isContentHidden);
      ensureDockPermanent();
      return;
    }

    if (tabKey === 'kontrol') {
      setMixerHiddenState(isContentHidden);
      return;
    }

    const selector = btn?.dataset?.scrollTarget;
    const target = selector ? $(selector) : null;
    if (target && target.tagName !== 'DIALOG') {
      target.hidden = isContentHidden;
      target.style.display = isContentHidden ? 'none' : '';
    }
    ensureDockPermanent();
  }

  function setActiveDockBar(btn, allButtons, index = 0) {
    if (!btn) return;
    const key = getDockKey(btn, index);
    activeDockKey = key;

    allButtons.forEach((b, idx) => {
      const bKey = getDockKey(b, idx);
      if (bKey !== 'kontrol' && bKey !== 'pad' && b.id !== 'dockHideToggleBtn') {
        b.classList.toggle('active', bKey === activeDockKey);
      }
    });
  }

  function toggleDockBarContent(btn, index = 0, forceHidden = null) {
    if (!btn) return;
    const key = getDockKey(btn, index);
    const nextHidden = typeof forceHidden === 'boolean'
      ? Boolean(forceHidden)
      : !hiddenDockBarContents.has(key);

    if (nextHidden) {
      hiddenDockBarContents.add(key);
    } else {
      hiddenDockBarContents.delete(key);
    }

    applyDockContentVisibility(btn, index);
    const btnTitle = btn.textContent.trim() || key;
    notify(
      nextHidden
        ? `Halaman bar "${btnTitle}" disembunyikan (2x klik untuk menampilkan).`
        : `Halaman bar "${btnTitle}" ditampilkan.`
    );
  }

  function getEditableLabelKey(el, index) {
    const strip = el.closest('.channel-strip[data-channel]');
    if (strip?.dataset.channel) {
      return `ch-${strip.dataset.channel}`;
    }
    return `idx-${index}`;
  }

  function readSavedBottomLabels() {
    try {
      const raw = localStorage.getItem(BOTTOM_LABEL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function writeSavedBottomLabels(data) {
    try {
      localStorage.setItem(BOTTOM_LABEL_STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function getContrastTextColor(hexColor) {
    if (!hexColor || !/^#[0-9a-fA-F]{6}$/.test(hexColor)) return '';
    const r = parseInt(hexColor.slice(1, 3), 16) / 255;
    const g = parseInt(hexColor.slice(3, 5), 16) / 255;
    const b = parseInt(hexColor.slice(5, 7), 16) / 255;
    const toLinear = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    return luminance > 0.42 ? '#14171b' : '#f3f5f7';
  }

  function applyBottomLabelStyle(el, nameText, bgColor) {
    if (!el) return;
    const base = defaultBottomLabels.get(el);
    const currentText = el.textContent.trim();
    const finalText =
      typeof nameText === 'string' && nameText.trim().length > 0
        ? nameText.trim()
        : (base?.text ?? currentText);

    el.textContent = finalText;

    if (bgColor && bgColor !== 'default') {
      el.style.backgroundColor = bgColor;
      el.style.color = getContrastTextColor(bgColor);
      el.dataset.customBg = bgColor;
    } else {
      el.style.backgroundColor = '';
      el.style.color = '';
      delete el.dataset.customBg;
    }
  }

  function closeBottomLabelEditor() {
    if (cleanupBottomLabelEditor) {
      cleanupBottomLabelEditor();
      cleanupBottomLabelEditor = null;
    }
    if (activeBottomLabelEditor) {
      activeBottomLabelEditor.remove();
      activeBottomLabelEditor = null;
    }
  }

  function openBottomLabelEditor(el, key) {
    closeBottomLabelEditor();

    const base = defaultBottomLabels.get(el) || {
      text: el.textContent.trim(),
      bg: 'default'
    };
    const currentBg = el.dataset.customBg || 'default';
    const currentPickerHex = /^#[0-9a-fA-F]{6}$/.test(currentBg) ? currentBg : '#32363b';

    const editor = document.createElement('div');
    editor.className = 'bottom-label-editor';
    editor.innerHTML = `
      <div class="bottom-label-editor-title">EDIT BAR LABEL</div>
      <label>
        NAMA
        <input type="text" class="label-name-input" maxlength="24" placeholder="Nama bar..." />
      </label>
      <label>
        WARNA BG
        <div class="bottom-label-swatches"></div>
        <div class="bottom-label-color-row">
          <span>Custom</span>
          <input type="color" class="label-color-input" value="${currentPickerHex}" />
        </div>
      </label>
      <div class="bottom-label-actions">
        <button type="button" class="reset-label-btn">RESET</button>
        <button type="button" class="save-btn">SIMPAN</button>
      </div>
    `;

    const nameInput = $('.label-name-input', editor);
    const colorInput = $('.label-color-input', editor);
    const swatchesWrap = $('.bottom-label-swatches', editor);
    const resetBtn = $('.reset-label-btn', editor);
    const saveBtn = $('.save-btn', editor);

    nameInput.value = el.textContent.trim();
    let selectedBg = currentBg;

    const preview = () => {
      applyBottomLabelStyle(el, nameInput.value, selectedBg);
    };

    presetBgColors.forEach(hex => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'bottom-label-swatch';
      sw.style.backgroundColor = hex;
      sw.title = hex;
      sw.addEventListener('click', () => {
        selectedBg = hex;
        colorInput.value = hex;
        preview();
      });
      swatchesWrap.appendChild(sw);
    });

    nameInput.addEventListener('input', preview);
    colorInput.addEventListener('input', () => {
      selectedBg = colorInput.value;
      preview();
    });

    const saveAndClose = () => {
      const nextText = nameInput.value.trim() || base.text;
      applyBottomLabelStyle(el, nextText, selectedBg);

      const saved = readSavedBottomLabels();
      saved[key] = { text: nextText, bg: selectedBg };
      writeSavedBottomLabels(saved);

      closeBottomLabelEditor();
      notify(`Label "${nextText}" diperbarui.`);
    };

    resetBtn.addEventListener('click', () => {
      selectedBg = 'default';
      nameInput.value = base.text;
      colorInput.value = '#32363b';
      applyBottomLabelStyle(el, base.text, 'default');

      const saved = readSavedBottomLabels();
      delete saved[key];
      writeSavedBottomLabels(saved);

      closeBottomLabelEditor();
      notify(`Label dikembalikan ke "${base.text}".`);
    });

    saveBtn.addEventListener('click', saveAndClose);

    nameInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveAndClose();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeBottomLabelEditor();
      }
    });

    document.body.appendChild(editor);
    activeBottomLabelEditor = editor;

    const rect = el.getBoundingClientRect();
    const edRect = editor.getBoundingClientRect();
    const pad = 8;
    const dockHeight = $('#channelBottomDock')?.getBoundingClientRect().height || 44;
    const maxBottom = window.innerHeight - dockHeight - pad;
    const left = Math.max(
      pad,
      Math.min(window.innerWidth - edRect.width - pad, rect.left + rect.width / 2 - edRect.width / 2)
    );
    const preferredTop = rect.top - edRect.height - 8;
    const top = Math.max(pad, Math.min(maxBottom - edRect.height, preferredTop));
    editor.style.left = `${Math.round(left)}px`;
    editor.style.top = `${Math.round(top)}px`;

    nameInput.focus();
    nameInput.select();

    const onOutsidePointerDown = e => {
      if (!editor.contains(e.target) && !el.contains(e.target)) {
        saveAndClose();
      }
    };

    const onKeyDown = e => {
      if (e.key === 'Escape') {
        closeBottomLabelEditor();
      }
    };

    const attachTimer = setTimeout(() => {
      document.addEventListener('pointerdown', onOutsidePointerDown, true);
      document.addEventListener('keydown', onKeyDown);
    }, 30);

    cleanupBottomLabelEditor = () => {
      clearTimeout(attachTimer);
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }

  function initInputTargetSelects() {
    $$('.input-target-select').forEach((sel, idx) => {
      const ch = getSelectChannelNumber(sel, idx);
      if (sel.value) {
        channelRoutes[ch] = normalizeInputRoute(sel.value);
      }
      sel.value = channelRoutes[ch];

      if (sel.dataset.routeBound === '1') return;
      sel.dataset.routeBound = '1';

      const onRouteChange = () => setChannelInputRoute(ch, sel.value, false);
      sel.addEventListener('change', onRouteChange);
      sel.addEventListener('input', onRouteChange);
    });

    if (!document.body.dataset.routeDelegated) {
      document.body.dataset.routeDelegated = '1';
      document.addEventListener('change', e => {
        const target = e.target;
        if (target && target.matches('.input-target-select')) {
          const all = $$('.input-target-select');
          const idx = all.indexOf(target);
          const ch = getSelectChannelNumber(target, idx);
          setChannelInputRoute(ch, target.value, false);
        }
      });
    }

    syncRouteSelectsUI();
  }

  function initBottomDockAndLabels() {
    ensureDockPermanent();

    try {
      const raw = localStorage.getItem(BOTTOM_LABEL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        let changed = false;
        Object.keys(parsed).forEach(key => {
          if (key.startsWith('dock-')) {
            delete parsed[key];
            changed = true;
          }
        });
        if (changed) {
          localStorage.setItem(BOTTOM_LABEL_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    } catch (_) {}

    const dockButtons = $$('.dock-tab-btn');

    if (!activeDockKey) {
      const preActive = dockButtons.find(b => b.classList.contains('active')) || dockButtons[0];
      if (preActive) {
        activeDockKey = getDockKey(preActive, dockButtons.indexOf(preActive));
      }
    }

    dockButtons.forEach((btn, idx) => {
      const key = getDockKey(btn, idx);
      const tabKey = btn.dataset.dockTab || '';

      if (tabKey !== 'kontrol' && tabKey !== 'pad' && btn.id !== 'dockHideToggleBtn') {
        btn.classList.toggle('active', key === activeDockKey);
      }
      applyDockContentVisibility(btn, idx);

      if (btn.dataset.dockBound === '1') return;
      btn.dataset.dockBound = '1';

      let clickTimer = null;

      btn.addEventListener('click', e => {
        if (btn.id === 'dockHideToggleBtn' || tabKey === 'hide-toggle' || tabKey === 'kontrol' || tabKey === 'pad') {
          e.preventDefault();
        }

        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          clickTimer = null;

          if (btn.id === 'dockHideToggleBtn' || tabKey === 'hide-toggle') {
            const panel = $('#quickShortcutPanel');
            const nextOpen = panel ? panel.hidden : true;
            setShortcutPanelOpen(nextOpen);
            ensureDockPermanent();
            return;
          }

          if (tabKey === 'kontrol') {
            setMixerHiddenState(!mixerPageHidden);
            return;
          }

          if (tabKey === 'pad') {
            const padPanel = $('#padDetailPanel');
            const isOpen = padPanel ? padPanel.classList.contains('is-open') && !padPanel.hidden : false;
            setPadPanelOpen(!isOpen);
            ensureDockPermanent();
            return;
          }

          if (btn.dataset.scrollTarget === '#openSettingsButton') {
            const settingsBtn = $('#openSettingsButton');
            const settingsDialog = $('#settingsDialog');
            if (settingsBtn) {
              settingsBtn.click();
            } else if (settingsDialog && typeof settingsDialog.showModal === 'function') {
              settingsDialog.showModal();
            }
            return;
          }

          setMixerHiddenState(false);
          setActiveDockBar(btn, dockButtons, idx);

          const selector = btn.dataset.scrollTarget;
          if (selector) {
            $(selector)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
          }
        }, 120);
      });

      btn.addEventListener('dblclick', e => {
        e.preventDefault();
        e.stopPropagation();
        clearTimeout(clickTimer);
        clickTimer = null;
        setActiveDockBar(btn, dockButtons, idx);
        toggleDockBarContent(btn, idx);
      });
    });

    const padCloseBtn = $('#padCloseBtn');
    if (padCloseBtn && padCloseBtn.dataset.bound !== '1') {
      padCloseBtn.dataset.bound = '1';
      padCloseBtn.addEventListener('click', () => {
        setPadPanelOpen(false);
        ensureDockPermanent();
      });
    }

    const editableTargets = $$('.channel-bottom-label');
    const saved = readSavedBottomLabels();

    editableTargets.forEach((el, index) => {
      const key = getEditableLabelKey(el, index);
      if (!defaultBottomLabels.has(el)) {
        defaultBottomLabels.set(el, {
          text: el.textContent.trim(),
          bg: 'default'
        });
      }

      if (saved[key]) {
        applyBottomLabelStyle(el, saved[key].text, saved[key].bg);
      }

      if (el.dataset.labelBound === '1') return;
      el.dataset.labelBound = '1';
      el.addEventListener('dblclick', e => {
        e.preventDefault();
        e.stopPropagation();
        openBottomLabelEditor(el, key);
      });
    });
  }

  function initBottomHideToggle() {
    const core = window.__sigitalllPadCore;
    ensureDockPermanent();

    $$('[data-shortcut-toggle-mute]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const ch = Number(btn.dataset.shortcutToggleMute);
      btn.addEventListener('click', () => {
        const targetMute = $(`.mix-toggle.mute-toggle[data-channel="${ch}"]`);
        if (targetMute) {
          targetMute.click();
        } else if (core?.channels?.get(ch)) {
          const graph = core.channels.get(ch);
          graph.mute = !graph.mute;
          core.refreshChannelGains?.();
          window.MixerAudioGraph?.setChannelToggle?.(ch, 'mute', graph.mute);
        }
        syncShortcutPanelState();
      });
    });

    $$('[data-shortcut-insert]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const [chStr, insKey] = String(btn.dataset.shortcutInsert || '').split(':');
      const ch = Number(chStr);
      btn.addEventListener('click', async () => {
        const targetSlot = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
        if (targetSlot) {
          targetSlot.click();
        } else {
          if (!core?.getContext?.()) {
            await core?.startAudio?.();
          }
          const graph = core?.channels?.get?.(ch);
          if (graph?.inserts && insKey in graph.inserts.state) {
            graph.inserts.state[insKey] = !graph.inserts.state[insKey];
            graph.inserts.rebuild();
          }
        }
        syncShortcutPanelState();
      });
    });

    $$('[data-shortcut-route-insert]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const insKey = String(btn.dataset.shortcutRouteInsert || '').trim();
      btn.addEventListener('click', async () => {
        if (!insKey) return;
        const routeTargets = getRouteMicTargets();
        const primaryCh = routeTargets[0];
        const refSlot = $(`.insert-slot[data-channel="${primaryCh}"][data-insert="${insKey}"]`);
        const refGraph = core?.channels?.get?.(primaryCh);
        const currentlyActive = refSlot
          ? refSlot.classList.contains('active')
          : Boolean(refGraph?.inserts?.state?.[insKey]);

        await core?.toggleInsertOnRoute?.(insKey, !currentlyActive, primaryCh);
      });
    });

    $$('[data-shortcut-fx]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const [chStr, fxKey] = String(btn.dataset.shortcutFx || '').split(':');
      const ch = Number(chStr);
      btn.addEventListener('click', () => {
        const input = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
        if (!input) return;
        const nextVal = Number(input.value) > 0 ? 0 : 45;
        core?.applyEffect?.(input, nextVal);
        window.MixerAudioGraph?.setChannelSend?.(ch, fxKey, nextVal);
        syncShortcutPanelState();
      });
    });

    $$('[data-shortcut-route-fx]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const fxKey = String(btn.dataset.shortcutRouteFx || '').trim();
      btn.addEventListener('click', async () => {
        if (!fxKey) return;
        if (!core?.getContext?.()) {
          await core?.startAudio?.();
        }
        const routeTargets = getRouteMicTargets();
        const isAnyOn = routeTargets.some(ch => {
          const inp = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
          return inp ? Number(inp.value) > 0 : false;
        });
        const nextVal = isAnyOn ? 0 : 45;
        core?.applyFxToRoute?.(fxKey, nextVal, null);
        routeTargets.forEach(ch => {
          window.MixerAudioGraph?.setChannelSend?.(ch, fxKey, nextVal);
        });
      });
    });

    const keyDownBtn = $('#shortcutKeyDown');
    if (keyDownBtn && keyDownBtn.dataset.bound !== '1') {
      keyDownBtn.dataset.bound = '1';
      keyDownBtn.addEventListener('click', () => {
        shortcutKeyOffset = Math.max(-12, shortcutKeyOffset - 1);
        updateKeyResetLabel();
        notify(`Key shift: ${shortcutKeyOffset > 0 ? `+${shortcutKeyOffset}` : shortcutKeyOffset}`);
      });
    }

    const keyUpBtn = $('#shortcutKeyUp');
    if (keyUpBtn && keyUpBtn.dataset.bound !== '1') {
      keyUpBtn.dataset.bound = '1';
      keyUpBtn.addEventListener('click', () => {
        shortcutKeyOffset = Math.min(12, shortcutKeyOffset + 1);
        updateKeyResetLabel();
        notify(`Key shift: ${shortcutKeyOffset > 0 ? `+${shortcutKeyOffset}` : shortcutKeyOffset}`);
      });
    }

    const keyResetBtn = $('#shortcutKeyReset');
    if (keyResetBtn && keyResetBtn.dataset.bound !== '1') {
      keyResetBtn.dataset.bound = '1';
      keyResetBtn.addEventListener('click', () => {
        shortcutKeyOffset = 0;
        updateKeyResetLabel();
        notify('Key shift direset ke 0.');
      });
    }

    const clearFxBtn = $('#shortcutClearFx');
    if (clearFxBtn && clearFxBtn.dataset.bound !== '1') {
      clearFxBtn.dataset.bound = '1';
      clearFxBtn.addEventListener('click', () => {
        $$('[data-fx]').forEach(input => {
          core?.applyEffect?.(input, 0);
          const ch = Number(input.dataset.channel);
          const fxKey = input.dataset.fx;
          if (ch && fxKey) {
            window.MixerAudioGraph?.setChannelSend?.(ch, fxKey, 0);
          }
        });
        syncShortcutPanelState();
        notify('Semua efek dimatikan.');
      });
    }

    syncShortcutPanelState();
  }

  function resetRouteAndViewState() {
    closeBottomLabelEditor();
    hiddenDockBarContents.clear();
    const dockButtons = $$('.dock-tab-btn');
    activeDockKey = dockButtons[0] ? getDockKey(dockButtons[0], 0) : null;
    dockButtons.forEach((btn, idx) => {
      const key = getDockKey(btn, idx);
      applyDockContentVisibility(btn, idx);
      const tabKey = btn.dataset.dockTab || '';
      if (tabKey !== 'kontrol' && tabKey !== 'pad' && btn.id !== 'dockHideToggleBtn') {
        btn.classList.toggle('active', key === activeDockKey);
      }
    });
    channelRoutes[1] = '1';
    channelRoutes[2] = '1';
    activeInputRoute = '1';
    setMixerHiddenState(false);
    setShortcutPanelOpen(false);
    setPadPanelOpen(false);
    shortcutKeyOffset = 0;
    syncRouteSelectsUI();
    syncShortcutPanelState();
    ensureDockPermanent();
  }

  function initRouteStateModule() {
    initInputTargetSelects();
    initBottomDockAndLabels();
    initBottomHideToggle();
  }

  window.RouteStateController = {
    channelRoutes,
    getActiveInputRoute: () => activeInputRoute,
    normalizeInputRoute,
    getTargetsForChannel,
    getRouteMicTargets,
    setChannelInputRoute,
    setInputRoute,
    syncRouteSelectsUI,
    setMixerHiddenState,
    isMixerHidden: () => mixerPageHidden,
    setShortcutPanelOpen,
    setPadPanelOpen,
    getShortcutKeyOffset: () => shortcutKeyOffset,
    getActiveDockBars: () => (activeDockKey ? [activeDockKey] : []),
    toggleDockBarContent,
    syncShortcutPanelState,
    closeBottomLabelEditor,
    resetRouteAndViewState
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRouteStateModule, { once: true });
  } else {
    initRouteStateModule();
  }
})();

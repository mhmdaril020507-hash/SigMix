(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const BOTTOM_LABEL_STORAGE_KEY = 'sigitalll_channel_bottom_labels_v1';
  const MAX_ACTIVE_DOCK_BARS = 3;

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

  const activeDockBars = [];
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
        const fxInput = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
        return fxInput ? Number(fxInput.value) > 0 : false;
      });
      btn.classList.toggle('active', isFxOn);
    });

    updateKeyResetLabel();
  }

  function ensureDockPermanent() {
    const dock = $('#channelBottomDock');
    if (!dock) return;
    dock.hidden = false;
    dock.style.display = 'flex';
    dock.style.visibility = 'visible';
    dock.style.opacity = '1';
  }

  function getDockKey(btn, index = 0) {
    return btn?.dataset?.dockTab || btn?.id || `dock-${index}`;
  }

  function getDockContentTarget(btn) {
    const tabKey = btn?.dataset?.dockTab || '';
    if (tabKey === 'show') {
      return $('#quickShortcutPanel');
    }
    if (tabKey === 'pad') {
      return $('#padDetailPanel') || $('.channel-strip[data-channel="6"]');
    }
    if (tabKey === 'kontrol') {
      return $('.channel-grid');
    }
    if (tabKey === 'sglink') {
      return $('.channel-strip[data-channel="3"]');
    }
    if (tabKey === 'account') {
      return $('#settingsDialog') || $('#openSettingsButton');
    }
    const selector = btn?.dataset?.scrollTarget;
    return selector ? $(selector) : null;
  }

  function applyDockContentVisibility(btn, index = 0) {
    if (!btn) return;
    const key = getDockKey(btn, index);
    const isContentHidden = hiddenDockBarContents.has(key);
    btn.classList.toggle('bar-content-hidden', isContentHidden);

    if (btn.id === 'dockHideToggleBtn') {
      mixerPageHidden = isContentHidden;
      const panel = $('#quickShortcutPanel');
      const hideIcon = $('#dockHideIcon');
      const hideLabel = $('#dockHideLabel');

      if (panel) {
        panel.hidden = isContentHidden;
      }
      btn.setAttribute('aria-expanded', String(!isContentHidden));
      if (hideIcon) {
        hideIcon.textContent = isContentHidden ? '▲' : '▼';
      }
      if (hideLabel) {
        hideLabel.textContent = isContentHidden ? 'Show' : 'Hide';
      }
      if (!isContentHidden) {
        syncShortcutPanelState();
      }
      ensureDockPermanent();
      return;
    }

    const target = getDockContentTarget(btn);
    if (target && target.tagName !== 'DIALOG') {
      target.hidden = isContentHidden;
      target.style.display = isContentHidden ? 'none' : '';
    }
    ensureDockPermanent();
  }

  function setActiveDockBar(btn, allButtons, index = 0) {
    if (!btn) return;
    const key = getDockKey(btn, index);
    const existingIdx = activeDockBars.indexOf(key);

    if (existingIdx !== -1) {
      activeDockBars.splice(existingIdx, 1);
    } else {
      activeDockBars.push(key);
      while (activeDockBars.length > MAX_ACTIVE_DOCK_BARS) {
        activeDockBars.shift();
      }
    }

    if (activeDockBars.length === 0) {
      activeDockBars.push(key);
    }

    allButtons.forEach((b, idx) => {
      const bKey = getDockKey(b, idx);
      b.classList.toggle('active', activeDockBars.includes(bKey));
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
    notify(
      nextHidden
        ? `Halaman bar "${btn.textContent.trim()}" disembunyikan (2x klik untuk menampilkan).`
        : `Halaman bar "${btn.textContent.trim()}" ditampilkan.`
    );
  }

  function setMixerHiddenState(hidden) {
    const hideBtn = $('#dockHideToggleBtn');
    const dockButtons = $$('.dock-tab-btn');
    const idx = hideBtn ? dockButtons.indexOf(hideBtn) : -1;
    const key = hideBtn ? getDockKey(hideBtn, idx) : 'show';

    mixerPageHidden = Boolean(hidden);
    if (mixerPageHidden) {
      hiddenDockBarContents.add(key);
    } else {
      hiddenDockBarContents.delete(key);
    }

    const shell = $('.app-shell');
    if (shell) {
      shell.classList.toggle('mixer-hidden', mixerPageHidden);
    }

    if (hideBtn) {
      applyDockContentVisibility(hideBtn, idx);
    } else {
      const panel = $('#quickShortcutPanel');
      if (panel) panel.hidden = !mixerPageHidden;
    }

    ensureDockPermanent();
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
    const left = Math.max(
      pad,
      Math.min(window.innerWidth - edRect.width - pad, rect.left + rect.width / 2 - edRect.width / 2)
    );
    const top = Math.max(pad, rect.top - edRect.height - 8);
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

    if (activeDockBars.length === 0) {
      dockButtons.forEach((b, idx) => {
        if (b.classList.contains('active') && activeDockBars.length < MAX_ACTIVE_DOCK_BARS) {
          activeDockBars.push(getDockKey(b, idx));
        }
      });
      if (activeDockBars.length === 0 && dockButtons[0]) {
        activeDockBars.push(getDockKey(dockButtons[0], 0));
      }
    }

    dockButtons.forEach((btn, idx) => {
      const key = getDockKey(btn, idx);
      btn.classList.toggle('active', activeDockBars.includes(key));
      applyDockContentVisibility(btn, idx);

      if (btn.dataset.dockBound === '1') return;
      btn.dataset.dockBound = '1';

      let singleClickTimer = null;

      btn.addEventListener('click', e => {
        if (btn.id === 'dockHideToggleBtn') {
          e.preventDefault();
        }
        clearTimeout(singleClickTimer);
        singleClickTimer = setTimeout(() => {
          setActiveDockBar(btn, dockButtons, idx);

          if (btn.id === 'dockHideToggleBtn') {
            const nextHidden = !hiddenDockBarContents.has(key);
            if (nextHidden) hiddenDockBarContents.add(key);
            else hiddenDockBarContents.delete(key);
            applyDockContentVisibility(btn, idx);
            return;
          }

          const selector = btn.dataset.scrollTarget;
          if (selector) {
            $(selector)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
          }
        }, 180);
      });

      btn.addEventListener('dblclick', e => {
        e.preventDefault();
        e.stopPropagation();
        clearTimeout(singleClickTimer);
        setActiveDockBar(btn, dockButtons, idx);
        toggleDockBarContent(btn, idx);
      });
    });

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
        core?.applyFxToRoute?.(fxKey, isAnyOn ? 0 : 45, null);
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
        $$('[data-fx]').forEach(input => core?.applyEffect?.(input, 0));
        syncShortcutPanelState();
        notify('Semua efek dimatikan.');
      });
    }

    syncShortcutPanelState();
  }

  function resetRouteAndViewState() {
    closeBottomLabelEditor();
    hiddenDockBarContents.clear();
    activeDockBars.length = 0;
    $$('.dock-tab-btn').forEach((btn, idx) => {
      applyDockContentVisibility(btn, idx);
      btn.classList.toggle('active', idx === 0);
    });
    if ($$('.dock-tab-btn')[0]) {
      activeDockBars.push(getDockKey($$('.dock-tab-btn')[0], 0));
    }
    setMixerHiddenState(false);
    shortcutKeyOffset = 0;
    setInputRoute('1', true);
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
    getShortcutKeyOffset: () => shortcutKeyOffset,
    getActiveDockBars: () => [...activeDockBars],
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

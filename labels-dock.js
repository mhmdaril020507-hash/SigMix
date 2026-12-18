(() => {
  'use strict';

  const core = window.__sigitalllCore;
  const $ = core?.$ || ((sel, root = document) => root.querySelector(sel));
  const $$ = core?.$$ || ((sel, root = document) => [...root.querySelectorAll(sel)]);
  const channels = core?.channels || new Map();
  const BOTTOM_LABEL_STORAGE_KEY = core?.BOTTOM_LABEL_STORAGE_KEY || 'sigitalll_bottom_labels_v1';
  const MAX_ACTIVE_DOCK_BARS = 3;

  const notify = core?.notify || (msg => {
    const toast = $('#toast');
    if (!toast || !msg) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 2600);
  });
  const setPressed = core?.setPressed || ((el, pressed) => el?.setAttribute('aria-pressed', String(Boolean(pressed))));
  const applyEffect = core?.applyEffect || ((input, val) => {
    if (!input) return;
    input.value = String(val);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const refreshChannelGains = core?.refreshChannelGains || (() => {});
  const startAudio = core?.startAudio || (async () => {});
  const hooks = core?.hooks || {};

  // --------------------------------------------------
  // BOTTOM DOCK BAR + DBLCLICK / LONG-PRESS GANTI NAMA & WARNA BG
  // --------------------------------------------------

  const defaultBottomLabels = new WeakMap();
  let activeBottomLabelEditor = null;
  let cleanupBottomLabelEditor = null;

  const activeDockBars = [];
  const hiddenDockBarContents = new Set();

  const presetBgColors = [
    '#2b2f36',
    '#32363b',
    '#3a86ff',
    '#27321d',
    '#3b3118',
    '#4a2222'
  ];

  function ensureDockAlwaysVisible() {
    const dock = $('#channelBottomDock') || $('.channel-bottom-dock');
    if (!dock) return;
    dock.hidden = false;
    dock.removeAttribute('aria-hidden');
    dock.style.display = 'grid';
    dock.style.visibility = 'visible';
    dock.style.opacity = '1';
  }

  function getDockBarKey(btn, index = 0) {
    return btn?.dataset?.dockTab || btn?.id || `dock-${index}`;
  }

  function getDockBarContentTarget(btn) {
    const tabName = btn?.dataset?.dockTab || '';
    if (btn?.id === 'dockHideToggleBtn' || tabName === 'show') {
      return $('#quickShortcutPanel');
    }
    if (tabName === 'pad') {
      return $('#padDetailPanel') || $('.channel-strip[data-channel="6"]');
    }
    if (tabName === 'kontrol') {
      return $('.channel-grid');
    }
    if (tabName === 'sglink') {
      return $('.channel-strip[data-channel="3"]');
    }
    if (tabName === 'account') {
      return $('#settingsDialog') || $('#openSettingsButton');
    }
    const selector = btn?.dataset?.scrollTarget;
    return selector ? $(selector) : null;
  }

  function applyDockBarContentVisibility(btn, index = 0) {
    if (!btn) return;
    const key = getDockBarKey(btn, index);
    const isHidden = hiddenDockBarContents.has(key);
    btn.classList.toggle('bar-content-hidden', isHidden);

    if (btn.id === 'dockHideToggleBtn' || btn.dataset.dockTab === 'show') {
      const panel = $('#quickShortcutPanel');
      const hideIcon = $('#dockHideIcon');
      const hideLabel = $('#dockHideLabel');
      if (panel) {
        panel.hidden = isHidden;
        panel.style.display = isHidden ? 'none' : '';
      }
      btn.setAttribute('aria-expanded', String(!isHidden));
      if (hideIcon) hideIcon.textContent = isHidden ? '▲' : '▼';
      if (hideLabel) hideLabel.textContent = isHidden ? 'Show' : 'Hide';
      ensureDockAlwaysVisible();
      return;
    }

    const target = getDockBarContentTarget(btn);
    if (target && target.tagName !== 'DIALOG') {
      target.hidden = isHidden;
      target.classList.toggle('dock-bar-section-hidden', isHidden);
      target.style.display = isHidden ? 'none' : '';
    }
    ensureDockAlwaysVisible();
  }

  function updateActiveDockBar(btn, allButtons, index = 0) {
    if (!btn) return;
    const key = getDockBarKey(btn, index);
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
      const isActive = activeDockBars.includes(getDockBarKey(b, idx));
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
  }

  function toggleDockBarContentOnDblClick(btn, index = 0) {
    if (!btn) return;
    const key = getDockBarKey(btn, index);
    const nextHidden = !hiddenDockBarContents.has(key);

    if (nextHidden) {
      hiddenDockBarContents.add(key);
    } else {
      hiddenDockBarContents.delete(key);
    }

    applyDockBarContentVisibility(btn, index);
    notify(
      nextHidden
        ? `Isi bar "${btn.textContent.trim()}" disembunyikan (2x klik untuk menampilkan).`
        : `Isi bar "${btn.textContent.trim()}" ditampilkan.`
    );
  }

  function getEditableLabelKey(el, index) {
    if (el.dataset.labelKey) return el.dataset.labelKey;
    const strip = el.closest('.channel-strip[data-channel]');
    if (strip?.dataset.channel) return `ch-${strip.dataset.channel}`;
    if (el.id) return `id-${el.id}`;
    return `idx-${index}`;
  }

  function getLabelTextTarget(el) {
    return el.querySelector('.label-text') || el;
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
    const textTarget = getLabelTextTarget(el);
    const currentText = textTarget.textContent.trim();
    textTarget.textContent =
      typeof nameText === 'string' && nameText.trim().length > 0
        ? nameText.trim()
        : (base?.text ?? currentText);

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

  function getViewportBounds() {
    const vv = window.visualViewport;
    if (vv) {
      return { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height };
    }
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }

  function positionBottomLabelEditor(editor, anchorEl) {
    if (!editor || !anchorEl) return;

    const vp = getViewportBounds();
    const rect = anchorEl.getBoundingClientRect();
    const edRect = editor.getBoundingClientRect();
    const pad = 10;
    const keyboardOpen = window.innerHeight - vp.height > 120;

    const left = Math.max(
      vp.left + pad,
      Math.min(
        vp.left + vp.width - edRect.width - pad,
        rect.left + rect.width / 2 - edRect.width / 2
      )
    );

    let top;
    if (keyboardOpen) {
      top = vp.top + pad;
    } else {
      top = rect.top - edRect.height - 8;
      if (top < vp.top + pad) top = rect.bottom + 8;
      if (top + edRect.height > vp.top + vp.height - pad) {
        top = Math.max(vp.top + pad, vp.top + vp.height - edRect.height - pad);
      }
    }

    editor.style.left = `${Math.round(left)}px`;
    editor.style.top = `${Math.round(top)}px`;
  }

  function closeBottomLabelEditor() {
    cleanupBottomLabelEditor?.();
    cleanupBottomLabelEditor = null;
    activeBottomLabelEditor?.remove();
    activeBottomLabelEditor = null;
  }

  function openBottomLabelEditor(el, key) {
    closeBottomLabelEditor();

    const textTarget = getLabelTextTarget(el);
    const base = defaultBottomLabels.get(el) || {
      text: textTarget.textContent.trim(),
      bg: 'default'
    };
    const currentBg = el.dataset.customBg || 'default';
    const currentPickerHex = /^#[0-9a-fA-F]{6}$/.test(currentBg) ? currentBg : '#32363b';

    const editor = document.createElement('div');
    editor.className = 'bottom-label-editor';
    editor.setAttribute('role', 'dialog');
    editor.setAttribute('aria-label', 'Edit nama dan warna label');
    editor.innerHTML = `
      <div class="bottom-label-editor-title">EDIT BAR LABEL</div>
      <label>
        NAMA
        <input type="text" class="label-name-input" maxlength="24" placeholder="ganti nama..." />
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

    nameInput.value = textTarget.textContent.trim();
    let selectedBg = currentBg;

    const preview = () => {
      applyBottomLabelStyle(el, nameInput.value, selectedBg);
      swatchesWrap.querySelectorAll('.bottom-label-swatch').forEach(sw => {
        sw.classList.toggle(
          'active',
          selectedBg !== 'default' && sw.dataset.hex === selectedBg.toLowerCase()
        );
      });
    };

    presetBgColors.forEach(hex => {
      const normalized = hex.toLowerCase();
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'bottom-label-swatch';
      sw.dataset.hex = normalized;
      sw.style.backgroundColor = hex;
      sw.title = hex;
      sw.setAttribute('aria-label', `Warna ${hex}`);
      sw.addEventListener('click', () => {
        selectedBg = normalized;
        colorInput.value = normalized;
        preview();
      });
      swatchesWrap.appendChild(sw);
    });

    preview();

    nameInput.addEventListener('input', preview);
    colorInput.addEventListener('input', () => {
      selectedBg = colorInput.value.toLowerCase();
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

    const cancelAndClose = () => {
      applyBottomLabelStyle(el, base.text, currentBg);
      closeBottomLabelEditor();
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
        cancelAndClose();
      }
    });

    document.body.appendChild(editor);
    activeBottomLabelEditor = editor;
    positionBottomLabelEditor(editor, el);

    nameInput.focus({ preventScroll: true });
    nameInput.select();

    const repositionNow = () => {
      if (activeBottomLabelEditor?.isConnected) {
        positionBottomLabelEditor(activeBottomLabelEditor, el);
      }
    };

    requestAnimationFrame(repositionNow);
    const keyboardSettleTimer = setTimeout(repositionNow, 220);

    const onOutsidePointerDown = e => {
      if (!editor.contains(e.target) && !el.contains(e.target)) {
        saveAndClose();
      }
    };

    const onKeyDown = e => {
      if (e.key === 'Escape') cancelAndClose();
    };

    const vv = window.visualViewport;
    const attachTimer = setTimeout(() => {
      document.addEventListener('pointerdown', onOutsidePointerDown, true);
      document.addEventListener('keydown', onKeyDown);
      window.addEventListener('resize', repositionNow, { passive: true });
      window.addEventListener('scroll', repositionNow, { passive: true, capture: true });
      vv?.addEventListener('resize', repositionNow, { passive: true });
      vv?.addEventListener('scroll', repositionNow, { passive: true });
    }, 30);

    cleanupBottomLabelEditor = () => {
      clearTimeout(keyboardSettleTimer);
      clearTimeout(attachTimer);
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', repositionNow);
      window.removeEventListener('scroll', repositionNow, { capture: true });
      vv?.removeEventListener('resize', repositionNow);
      vv?.removeEventListener('scroll', repositionNow);
    };
  }

  function focusControlConsoleView() {
    ['#recordPanel', '#playerPanel', '#echoDetailPanel', '#padDetailPanel'].forEach(id => {
      const el = $(id);
      if (!el) return;
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      el.classList.remove('is-open', 'open', 'active');
      if (id === '#recordPanel' || id === '#playerPanel') {
        el.style.display = 'none';
      }
    });

    const scenePage = $('#scenePage');
    if (scenePage) {
      scenePage.hidden = false;
      scenePage.setAttribute('aria-hidden', 'false');
      scenePage.style.display = 'block';
    }

    $$('.top-tab-bar .top-tab').forEach(tab => {
      const isScene = tab.dataset.tab === 'scene';
      tab.classList.toggle('active', isScene);
      tab.setAttribute('aria-pressed', String(isScene));
    });
  }

  function scrollToDockTarget(selector, tabName) {
    if (!selector) return;
    const target = $(selector);
    if (!target) return;

    if (tabName === 'account' && target.tagName === 'BUTTON' && typeof target.click === 'function') {
      target.click();
      return;
    }

    const grid = $('.channel-grid');
    if (grid && grid.contains(target) && grid.scrollWidth > grid.clientWidth) {
      const targetLeft = target.getBoundingClientRect().left - grid.getBoundingClientRect().left + grid.scrollLeft;
      grid.scrollTo({
        left: Math.max(0, targetLeft - 12),
        behavior: 'smooth'
      });
    }

    target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
  }

  function initBottomDockAndLabels() {
    ensureDockAlwaysVisible();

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
          activeDockBars.push(getDockBarKey(b, idx));
        }
      });
      if (activeDockBars.length === 0 && dockButtons[0]) {
        activeDockBars.push(getDockBarKey(dockButtons[0], 0));
      }
    }

    dockButtons.forEach((btn, idx) => {
      const isActive = activeDockBars.includes(getDockBarKey(btn, idx));
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
      applyDockBarContentVisibility(btn, idx);

      if (btn.dataset.dockBound === 'true') return;
      btn.dataset.dockBound = 'true';

      let clickTimer = 0;

      btn.addEventListener('click', e => {
        if (btn.id === 'dockHideToggleBtn') {
          e.preventDefault();
        }
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          clickTimer = 0;
          updateActiveDockBar(btn, dockButtons, idx);

          const tabName = btn.dataset.dockTab;
          if (tabName === 'kontrol') {
            focusControlConsoleView();
          }

          scrollToDockTarget(btn.dataset.scrollTarget, tabName);
        }, 180);
      });

      btn.addEventListener('dblclick', e => {
        e.preventDefault();
        e.stopPropagation();
        clearTimeout(clickTimer);
        clickTimer = 0;
        updateActiveDockBar(btn, dockButtons, idx);
        toggleDockBarContentOnDblClick(btn, idx);
      });
    });

    const editableTargets = $$('.channel-bottom-label');
    const saved = readSavedBottomLabels();

    editableTargets.forEach((el, index) => {
      if (el.dataset.labelBound === 'true') return;
      el.dataset.labelBound = 'true';

      const key = getEditableLabelKey(el, index);
      const textTarget = getLabelTextTarget(el);
      defaultBottomLabels.set(el, {
        text: textTarget.textContent.trim(),
        bg: 'default'
      });

      if (saved[key]) {
        applyBottomLabelStyle(el, saved[key].text, saved[key].bg);
      }

      el.title = el.title || 'Klik 2x atau tekan lama untuk ganti nama & warna';

      el.addEventListener('dblclick', e => {
        e.preventDefault();
        e.stopPropagation();
        openBottomLabelEditor(el, key);
      });

      let pressTimer = 0;
      let startX = 0;
      let startY = 0;

      const clearPress = () => {
        clearTimeout(pressTimer);
        pressTimer = 0;
      };

      el.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        startX = e.clientX;
        startY = e.clientY;
        clearPress();
        pressTimer = setTimeout(() => {
          pressTimer = 0;
          openBottomLabelEditor(el, key);
        }, 450);
      });

      el.addEventListener('pointermove', e => {
        if (!pressTimer) return;
        if (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8) {
          clearPress();
        }
      });

      el.addEventListener('pointerup', clearPress);
      el.addEventListener('pointercancel', clearPress);
      el.addEventListener('contextmenu', e => {
        if (e.pointerType !== 'mouse') e.preventDefault();
      });
    });
  }

  // --------------------------------------------------
  // TOGGLE HIDE / SHOW HALAMAN MIXER + SHORTCUT PANEL
  // --------------------------------------------------

  let mixerPageHidden = false;
  let shortcutKeyOffset = 0;

  function updateKeyResetLabel() {
    const resetBtn = $('#shortcutKeyReset');
    if (resetBtn) {
      resetBtn.innerHTML = `Reset<br><small>${shortcutKeyOffset}</small>`;
    }
  }

  function syncShortcutPanelState() {
    $$('[data-shortcut-toggle-mute]').forEach(btn => {
      const ch = Number(btn.dataset.shortcutToggleMute);
      const muteToggle = $(`.mix-toggle.mute-toggle[data-channel="${ch}"]`);
      const isMuted = muteToggle
        ? muteToggle.classList.contains('active')
        : Boolean(channels.get(ch)?.mute);
      btn.classList.toggle('active', isMuted);
      setPressed(btn, isMuted);
    });

    $$('[data-shortcut-insert]').forEach(btn => {
      const [chStr, insKey] = String(btn.dataset.shortcutInsert || '').split(':');
      const ch = Number(chStr);
      const slotBtn = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
      const graph = channels.get(ch);
      const isActive = slotBtn
        ? slotBtn.classList.contains('active')
        : Boolean(graph?.inserts?.state?.[insKey]);
      btn.classList.toggle('active', isActive);
      setPressed(btn, isActive);
    });

    $$('[data-shortcut-fx]').forEach(btn => {
      const [chStr, fxKey] = String(btn.dataset.shortcutFx || '').split(':');
      const ch = Number(chStr);
      const fxInput = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
      const isFxOn = fxInput ? Number(fxInput.value) > 0 : false;
      btn.classList.toggle('active', isFxOn);
      setPressed(btn, isFxOn);
    });

    updateKeyResetLabel();
  }

  function setMixerHiddenState(hidden) {
    mixerPageHidden = Boolean(hidden);

    const shell = $('.app-shell');
    const panel = $('#quickShortcutPanel');
    const hideBtn = $('#dockHideToggleBtn');
    const hideIcon = $('#dockHideIcon');
    const hideLabel = $('#dockHideLabel');

    shell?.classList.toggle('mixer-hidden', mixerPageHidden);
    if (panel) {
      panel.hidden = !mixerPageHidden;
      panel.style.display = mixerPageHidden ? '' : 'none';
    }
    hideBtn?.setAttribute('aria-expanded', String(!mixerPageHidden));
    if (hideIcon) hideIcon.textContent = mixerPageHidden ? '▲' : '▼';
    if (hideLabel) hideLabel.textContent = mixerPageHidden ? 'Show' : 'Hide';

    ensureDockAlwaysVisible();
    if (mixerPageHidden) syncShortcutPanelState();
  }

  function adjustShortcutKey(delta) {
    shortcutKeyOffset = Math.max(-12, Math.min(12, shortcutKeyOffset + delta));
    updateKeyResetLabel();
    notify(`Key shift: ${shortcutKeyOffset > 0 ? `+${shortcutKeyOffset}` : shortcutKeyOffset}`);
  }

  function initBottomHideToggle() {
    ensureDockAlwaysVisible();

    $$('[data-shortcut-toggle-mute]').forEach(btn => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      const ch = Number(btn.dataset.shortcutToggleMute);
      btn.addEventListener('click', () => {
        const targetMute = $(`.mix-toggle.mute-toggle[data-channel="${ch}"]`);
        if (targetMute) {
          targetMute.click();
        } else if (channels.get(ch)) {
          channels.get(ch).mute = !channels.get(ch).mute;
          refreshChannelGains();
          syncShortcutPanelState();
        }
      });
    });

    $$('[data-shortcut-insert]').forEach(btn => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      const [chStr, insKey] = String(btn.dataset.shortcutInsert || '').split(':');
      const ch = Number(chStr);
      btn.addEventListener('click', async () => {
        const targetSlot = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
        if (targetSlot) {
          targetSlot.click();
          return;
        }
        if (!core?.getContext?.()) await startAudio();
        const graph = channels.get(ch);
        if (graph?.inserts && insKey in graph.inserts.state) {
          window.__sigitalllAudioDialog?.setSingleInsertState?.(ch, insKey, !graph.inserts.state[insKey]);
          syncShortcutPanelState();
        }
      });
    });

    $$('[data-shortcut-fx]').forEach(btn => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      const [chStr, fxKey] = String(btn.dataset.shortcutFx || '').split(':');
      const ch = Number(chStr);
      btn.addEventListener('click', () => {
        const input = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
        if (!input) return;
        applyEffect(input, Number(input.value) > 0 ? 0 : 45);
      });
    });

    const bindOnce = (selector, handler) => {
      const el = $(selector);
      if (el && el.dataset.bound !== 'true') {
        el.dataset.bound = 'true';
        el.addEventListener('click', handler);
      }
    };

    bindOnce('#shortcutKeyDown', () => adjustShortcutKey(-1));
    bindOnce('#shortcutKeyUp', () => adjustShortcutKey(1));
    bindOnce('#shortcutKeyReset', () => {
      shortcutKeyOffset = 0;
      updateKeyResetLabel();
      notify('Key shift direset ke 0.');
    });

    bindOnce('#shortcutClearFx', () => {
      $$('[data-fx]').forEach(input => applyEffect(input, 0));
      notify('Semua efek dimatikan.');
    });

    syncShortcutPanelState();
  }

  hooks.syncShortcutPanelState = syncShortcutPanelState;
  hooks.setMixerHiddenState = setMixerHiddenState;
  hooks.resetShortcutKeyOffset = () => {
    shortcutKeyOffset = 0;
    updateKeyResetLabel();
  };
  hooks.closeBottomLabelEditor = closeBottomLabelEditor;

  window.__sigitalllLabelsDock = {
    initBottomDockAndLabels,
    initBottomHideToggle,
    setMixerHiddenState,
    syncShortcutPanelState,
    closeBottomLabelEditor,
    getActiveDockBars: () => [...activeDockBars],
    toggleDockBarContentOnDblClick
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initBottomDockAndLabels();
      initBottomHideToggle();
    }, { once: true });
  } else {
    initBottomDockAndLabels();
    initBottomHideToggle();
  }
})();

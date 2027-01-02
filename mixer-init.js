(() => {
  'use strict';

  const core = window.__sigitalllCore;
  if (!core) return;

  const {
    $,
    $$,
    channels,
    activeChannelIds,
    micChannelIds,
    defaults,
    notify,
    setPressed,
    setFader,
    initCapOnlyFaders,
    masterOutputGain,
    ensurePlayerConnected,
    applyEffect,
    startAudio,
    browserLevelFromChannel3,
    setChannel3State,
    applyLevel,
    refreshChannelGains,
    disconnectChannelMic,
    connectMic,
    updatePan,
    timeText,
    stopPlayer,
    stopPadPlayback,
    autoEnableChannels1And2,
    hooks
  } = core;

  const SEND_FX_OPTIONS = [
    { label: 'None', fx: 'none' },
    { label: 'Chorus', fx: 'chorus' },
    { label: 'Delay', fx: 'echo' },
    { label: 'Reverb', fx: 'reverb' },
    { label: 'Harmony', fx: 'harm' },
    { label: 'Aux 5', fx: 'aux5' },
    { label: 'Aux 6', fx: 'aux6' }
  ];

  const INITIAL_SEND_SLOTS = [
    { slot: '1', label: 'None', fx: 'none', val: 0 },
    { slot: '2', label: 'Chorus', fx: 'chorus', val: 0 },
    { slot: '3', label: 'Delay', fx: 'echo', val: 12 },
    { slot: '4', label: 'Reverb', fx: 'reverb', val: 8 },
    { slot: '5', label: 'None', fx: 'none', val: 0 },
    { slot: '6', label: 'None', fx: 'none', val: 0 }
  ];

  const player = core.getPlayer?.() || $('#audioPlayer');
  let audioStartPromise = null;
  let activeSendPicker = null;
  let cleanupSendPicker = null;
  let cleanupPanDrag = null;
  let isSyncingMixerVisibility = false;
  let activeKnobDrag = null;

  function getBridge() {
    return window.AndroidBridge || null;
  }

  function invokeBridge(methodNames, ...args) {
    const bridge = getBridge();
    if (!bridge) return false;
    const names = Array.isArray(methodNames) ? methodNames : [methodNames];
    for (const name of names) {
      if (typeof bridge[name] === 'function') {
        try {
          bridge[name](...args);
          return true;
        } catch (_) {}
      }
    }
    return false;
  }

  function syncNativeMixerVisibility() {
    const isHidden = Boolean(hooks?.isMixerHiddenState?.() ?? false);
    invokeBridge(
      ['setMixerVisible', 'onMixerVisibilityChanged', 'setMixerDrawerVisible'],
      !isHidden
    );
  }

  function setMixerHiddenAndSync(hidden) {
    if (isSyncingMixerVisibility) return;
    isSyncingMixerVisibility = true;
    try {
      const targetHidden = Boolean(hidden);
      if (typeof hooks?.applyMixerVisibilityState === 'function') {
        hooks.applyMixerVisibilityState(!targetHidden, { syncNative: true });
      } else {
        hooks?.setMixerHiddenState?.(targetHidden);
        syncNativeMixerVisibility();
      }
      hooks?.syncShortcutPanelState?.();
    } finally {
      isSyncingMixerVisibility = false;
    }
  }

  function safeStartAudio() {
    if (typeof startAudio !== 'function') return Promise.resolve();
    if (audioStartPromise) return audioStartPromise;

    audioStartPromise = Promise.resolve()
      .then(() => startAudio())
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        audioStartPromise = null;
      });

    return audioStartPromise;
  }

  function syncPlayerButtons(isPlaying) {
    const playPlayer = $('#playPlayer');
    const togglePlayBtn = $('#togglePlayAudioBtn');
    const stopBtn = $('#stopPlayAudioBtn');
    const hasMedia = Boolean(player?.src);

    if (playPlayer) {
      playPlayer.textContent = isPlaying ? 'Ⅱ' : '▶';
    }
    if (togglePlayBtn) {
      togglePlayBtn.textContent = isPlaying ? 'Ⅱ Pause' : '▶ Play';
    }
    if (stopBtn) {
      stopBtn.disabled = !hasMedia;
    }
  }

  async function togglePlayerPlayback() {
    if (!player) return;
    if (!player.src) {
      notify?.('Pilih file audio terlebih dahulu.');
      $('#audioFile')?.click();
      return;
    }

    if (!core.getContext?.()) {
      await safeStartAudio();
    } else {
      ensurePlayerConnected?.();
    }

    const context = core.getContext?.();
    if (context?.state === 'suspended') {
      await context.resume().catch(() => {});
    }

    try {
      const playerState = $('#playerState');
      if (player.paused) {
        await player.play();
        syncPlayerButtons(true);
        if (playerState) playerState.textContent = 'PLAYING';
      } else {
        player.pause();
        syncPlayerButtons(false);
        if (playerState) playerState.textContent = 'PAUSED';
      }
    } catch (error) {
      console.error(error);
      syncPlayerButtons(false);
      notify?.('Audio tidak dapat diputar. Periksa format file.');
    }
  }

  function handleStopPlayer() {
    stopPlayer?.();
    if (player) {
      try {
        player.pause();
        player.currentTime = 0;
      } catch (_) {}
    }
    syncPlayerButtons(false);
    const playerState = $('#playerState');
    const playerProgress = $('#playerProgress');
    const currentTime = $('#currentTime');
    if (playerState && player?.src) playerState.textContent = 'STOPPED';
    if (playerProgress) playerProgress.style.width = '0%';
    if (currentTime) currentTime.textContent = '0:00';
  }

  function resumeContextIfSuspended() {
    const context = core.getContext?.();
    if (context && context.state === 'suspended') {
      context.resume().catch(() => {});
    }
  }

  function triggerAutoStartAudio() {
    if (typeof autoEnableChannels1And2 === 'function') {
      autoEnableChannels1And2(false).catch(() => {});
    }
  }

  // --------------------------------------------------
  // SEND SLOT PICKER & SLOT 6 VISIBILITY
  // --------------------------------------------------

  function closeSendFxPicker() {
    if (cleanupSendPicker) {
      cleanupSendPicker();
      cleanupSendPicker = null;
    }
    if (activeSendPicker) {
      activeSendPicker.remove();
      activeSendPicker = null;
    }
  }

  function getChannelNumberFromControl(controlEl) {
    if (!controlEl) return 1;
    const fromAttr = Number(controlEl.dataset.channel);
    if (Number.isFinite(fromAttr) && fromAttr > 0) return fromAttr;
    const strip = controlEl.closest('[data-channel]');
    const fromStrip = Number(strip?.dataset.channel);
    return Number.isFinite(fromStrip) && fromStrip > 0 ? fromStrip : 1;
  }

  function setControlVisualAndFx(controlEl, fxKey, labelText, explicitVal = null, applyAudio = true) {
    if (!controlEl) return;
    const cleanFx = String(fxKey || 'none').trim().toLowerCase();
    const isNone = cleanFx === 'none';
    const nameEl = controlEl.querySelector('.knob-name');
    const inputEl = controlEl.querySelector('input[type="range"]');
    const knobEl = controlEl.querySelector('.knob');
    const outputEl = controlEl.querySelector('output');

    controlEl.dataset.fx = cleanFx;
    if (nameEl && labelText) {
      nameEl.textContent = labelText;
    }

    if (inputEl) {
      inputEl.dataset.fx = cleanFx;
      const minVal = Number(inputEl.min || 0);
      const maxVal = Number(inputEl.max || 100);
      const span = (maxVal - minVal) || 100;

      let nextVal;
      if (isNone) {
        nextVal = 0;
      } else if (explicitVal !== null && explicitVal !== undefined) {
        nextVal = Number(explicitVal);
      } else {
        nextVal = Number(inputEl.value || 0);
      }

      const clampedVal = isNone
        ? 0
        : Math.max(minVal, Math.min(maxVal, Number.isFinite(nextVal) ? nextVal : 0));
      inputEl.value = String(clampedVal);
      inputEl.dataset.prevFxVal = String(clampedVal);

      const pct = isNone
        ? 0
        : Math.max(0, Math.min(100, Math.round(((clampedVal - minVal) / span) * 100)));
      if (knobEl) {
        knobEl.style.setProperty('--knob-angle', `${-135 + pct * 2.7}deg`);
        knobEl.style.setProperty('--knob-pct', String(pct));
      }
      if (outputEl) {
        outputEl.textContent = String(pct);
      }

      if (applyAudio) {
        applyEffect?.(inputEl, clampedVal);
      }
    }
  }

  function syncSendSlot6Visibility(rowEl) {
    if (!rowEl) return;
    const slot5 = rowEl.querySelector('.knob-control[data-send-slot="5"]');
    const slot6 = rowEl.querySelector('.knob-control[data-send-slot="6"]');
    if (!slot5 || !slot6) return;

    const slot5IsNone = (slot5.dataset.fx || 'none').toLowerCase() === 'none';

    if (slot5IsNone) {
      slot6.hidden = true;
      slot6.setAttribute('data-send-hidden', 'true');
      setControlVisualAndFx(slot6, 'none', 'None', 0, true);
    } else {
      slot6.hidden = false;
      slot6.removeAttribute('data-send-hidden');
    }
  }

  function applyFxChoiceToControl(controlEl, fxKey, labelText, explicitVal = null) {
    if (!controlEl) return;
    const cleanFx = String(fxKey || 'none').trim().toLowerCase();
    const targetVal = cleanFx === 'none' ? 0 : explicitVal;
    setControlVisualAndFx(controlEl, cleanFx, labelText, targetVal, true);

    const rowEl = controlEl.closest('.knob-row');
    syncSendSlot6Visibility(rowEl);

    const panelApi = window.SigitalllSendPanel || window.__sigitalllSendPanel;
    const ch = getChannelNumberFromControl(controlEl);
    const slot = Number(controlEl.dataset.sendSlot || 1);

    if (panelApi?.setSlotFeature) {
      panelApi.setSlotFeature(ch, slot, cleanFx);
    } else if (panelApi?.setActiveFeature) {
      panelApi.setActiveFeature(cleanFx, { channel: ch, slot });
    }

    hooks?.syncShortcutPanelState?.();
  }

  function resetSendSlotsToDefault() {
    closeSendFxPicker();
    $$('.card-sends .knob-row').forEach((rowEl) => {
      INITIAL_SEND_SLOTS.forEach((cfg) => {
        const ctrl = rowEl.querySelector(`.knob-control[data-send-slot="${cfg.slot}"]`);
        if (!ctrl) return;
        setControlVisualAndFx(ctrl, cfg.fx, cfg.label, cfg.val, true);
      });
      syncSendSlot6Visibility(rowEl);
    });
    const panelApi = window.SigitalllSendPanel || window.__sigitalllSendPanel;
    panelApi?.resetFeatures?.();
    hooks?.syncShortcutPanelState?.();
  }

  function openSendFxPicker(controlEl, anchorX, anchorY) {
    closeSendFxPicker();

    const currentFx = (controlEl.dataset.fx || 'none').toLowerCase();
    const menu = document.createElement('div');
    menu.className = 'send-fx-picker';
    menu.setAttribute('role', 'menu');
    menu.style.position = 'fixed';
    menu.style.zIndex = '99999';
    menu.style.display = 'flex';
    menu.style.flexDirection = 'column';
    menu.style.gap = '4px';
    menu.style.padding = '6px';
    menu.style.borderRadius = '8px';
    menu.style.background = '#1b1f26';
    menu.style.border = '1px solid rgba(255,255,255,0.16)';
    menu.style.boxShadow = '0 10px 28px rgba(0,0,0,0.55)';

    SEND_FX_OPTIONS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'send-fx-picker-btn';
      btn.textContent = opt.label;
      btn.style.padding = '6px 12px';
      btn.style.textAlign = 'left';
      btn.style.cursor = 'pointer';
      if (opt.fx === currentFx) btn.classList.add('active');

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        applyFxChoiceToControl(controlEl, opt.fx, opt.label);
        closeSendFxPicker();
      });

      menu.appendChild(btn);
    });

    const hostDialog = controlEl.closest('dialog[open]');
    const hostContainer = hostDialog || document.body;
    hostContainer.appendChild(menu);
    activeSendPicker = menu;

    const rect = menu.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(
      pad,
      Math.min(window.innerWidth - rect.width - pad, anchorX - rect.width / 2)
    );
    const fitsBelow = anchorY + rect.height <= window.innerHeight - pad;
    const top = fitsBelow
      ? Math.max(pad, anchorY)
      : Math.max(pad, Math.min(window.innerHeight - rect.height - pad, anchorY - rect.height));

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;

    const onDocClick = (e) => {
      if (!menu.contains(e.target) && !controlEl.contains(e.target)) {
        closeSendFxPicker();
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeSendFxPicker();
    };

    const timer = setTimeout(() => {
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onKeyDown);
    }, 30);

    cleanupSendPicker = () => {
      clearTimeout(timer);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }

  function initSendSlotPickers() {
    $$('.card-sends .knob-row').forEach((rowEl) => {
      syncSendSlot6Visibility(rowEl);
    });

    $$('.card-sends .knob-control[data-send-slot]').forEach((controlEl) => {
      const nameEl = controlEl.querySelector('.knob-name');
      if (!nameEl || nameEl.dataset.sendPickerBound === '1') return;
      nameEl.dataset.sendPickerBound = '1';

      if (nameEl.tagName === 'BUTTON' && !nameEl.getAttribute('type')) {
        nameEl.setAttribute('type', 'button');
      }

      nameEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const rect = nameEl.getBoundingClientRect();
        const x = e.clientX || rect.left + rect.width / 2;
        const y = e.clientY || rect.bottom;
        openSendFxPicker(controlEl, x, y);
      });
    });
  }

  function ensureUnifiedKnobDragListeners() {
    if (document.body.dataset.unifiedKnobDragBound === '1') return;
    document.body.dataset.unifiedKnobDragBound = '1';

    document.addEventListener('pointermove', (e) => {
      if (!activeKnobDrag || e.pointerId !== activeKnobDrag.pointerId) return;

      const { control, input, ch } = activeKnobDrag;
      const currentFxKey = String(control.dataset.fx || input.dataset.fx || 'none')
        .trim()
        .toLowerCase();

      if (currentFxKey === 'none') {
        input.value = '0';
        applyEffect?.(input, 0);
        return;
      }

      if (
        !activeKnobDrag.moved &&
        Math.hypot(e.clientX - activeKnobDrag.startX, e.clientY - activeKnobDrag.startY) > 4
      ) {
        activeKnobDrag.moved = true;
      }

      const dx = e.clientX - activeKnobDrag.lastX;
      const dy = activeKnobDrag.lastY - e.clientY;
      activeKnobDrag.lastX = e.clientX;
      activeKnobDrag.lastY = e.clientY;

      const delta = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      const minVal = Number(input.min || 0);
      const maxVal = Number(input.max || 100);
      const span = (maxVal - minVal) || 100;
      const nextVal = Math.max(
        minVal,
        Math.min(maxVal, activeKnobDrag.currentFloatVal + delta * (span / 75))
      );

      if (!Number.isNaN(nextVal)) {
        activeKnobDrag.currentFloatVal = nextVal;
        const rounded = Math.round(nextVal);
        if (rounded !== activeKnobDrag.lastCommittedInt) {
          activeKnobDrag.lastCommittedInt = rounded;
          input.value = String(rounded);
          applyEffect?.(input, rounded);
          window.__sigitalllAudioDialog?.applyFxToRoute?.(currentFxKey, rounded, ch);
        }
      }
    });

    const finishKnobDrag = (e) => {
      if (!activeKnobDrag || e.pointerId !== activeKnobDrag.pointerId) return;
      const session = activeKnobDrag;
      activeKnobDrag = null;
      try {
        session.captureEl?.releasePointerCapture?.(e.pointerId);
      } catch (_) {}
    };

    document.addEventListener('pointerup', finishKnobDrag);
    document.addEventListener('pointercancel', finishKnobDrag);
  }

  function initControlsAndBindings() {
    initCapOnlyFaders?.();
    window.__sigitalllAudioDialog?.initAudioDialogBindings?.();
    window.__sigitalllLabelsDock?.initBottomDockAndLabels?.();
    window.__sigitalllLabelsDock?.initBottomHideToggle?.();
    initSendSlotPickers();
    ensureUnifiedKnobDragListeners();
    syncNativeMixerVisibility();

    // --------------------------------------------------
    // PAN CONTROL (ABAIKAN KETUKAN, HANYA GESER VERTIKAL)
    // --------------------------------------------------
    function formatPanLabel(val) {
      const n = Math.round(Number(val) || 0);
      if (n === 0) return 'C';
      return n < 0 ? `L${Math.abs(n)}` : `R${n}`;
    }

    function syncPanUI(wrapEl, value) {
      if (!wrapEl) return;
      const input = wrapEl.querySelector('input[type="range"][data-pan]');
      const thumb = wrapEl.querySelector('.pan-thumb');
      const box = wrapEl.closest('.pan-box');
      const output = box ? box.querySelector('.pan-header output') : null;

      if (!input) return;
      const min = Number(input.min ?? -100);
      const max = Number(input.max ?? 100);
      const span = (max - min) || 1;
      const clamped = Math.max(min, Math.min(max, Math.round(Number(value) || 0)));

      input.value = String(clamped);

      const pct = ((clamped - min) / span) * 100;
      if (thumb) {
        thumb.style.setProperty('--pan-pct', String(pct));
      }
      if (output) {
        output.textContent = formatPanLabel(clamped);
      }

      updatePan?.(input);
    }

    let activePanDrag = null;
    const PAN_DRAG_THRESHOLD_PX = 10;
    const PAN_DRAG_RANGE_PX = 200;

    function handleWindowPanMove(e) {
      if (!activePanDrag || e.pointerId !== activePanDrag.pointerId) return;

      const { wrap, input, startX, startY, startValue } = activePanDrag;
      const distanceMoved = Math.hypot(e.clientX - startX, e.clientY - startY);

      if (!activePanDrag.hasDragged && distanceMoved < PAN_DRAG_THRESHOLD_PX) {
        return;
      }

      activePanDrag.hasDragged = true;

      const min = Number(input.min ?? -100);
      const max = Number(input.max ?? 100);
      const span = max - min;
      const step = Number(input.step) > 0 ? Number(input.step) : 1;

      const deltaY = startY - e.clientY;
      const rawValue = startValue + (deltaY / PAN_DRAG_RANGE_PX) * span;
      const steppedValue = Math.round(rawValue / step) * step;

      syncPanUI(wrap, steppedValue);
    }

    function handleWindowPanEnd(e) {
      if (!activePanDrag || e.pointerId !== activePanDrag.pointerId) return;

      const { wrap, startValue, hasDragged } = activePanDrag;

      if (!hasDragged) {
        syncPanUI(wrap, startValue);
      }

      cleanupPanDrag?.();
    }

    cleanupPanDrag = () => {
      activePanDrag = null;
      window.removeEventListener('pointermove', handleWindowPanMove);
      window.removeEventListener('pointerup', handleWindowPanEnd);
      window.removeEventListener('pointercancel', handleWindowPanEnd);
    };

    $$('.channel-strip .pan-box .pan-slider-wrap').forEach((wrap) => {
      if (wrap.dataset.panVerticalBound === '1') return;
      wrap.dataset.panVerticalBound = '1';

      const input = wrap.querySelector('input[type="range"][data-pan]');
      if (!input) return;

      syncPanUI(wrap, input.value);

      input.addEventListener('input', () => {
        if (activePanDrag && !activePanDrag.hasDragged) {
          input.value = String(activePanDrag.startValue);
          return;
        }
        syncPanUI(wrap, input.value);
      });

      wrap.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        syncPanUI(wrap, 0);
      });

      wrap.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();

        cleanupPanDrag?.();
        activePanDrag = {
          pointerId: e.pointerId,
          wrap,
          input,
          startX: e.clientX,
          startY: e.clientY,
          startValue: Number(input.value) || 0,
          hasDragged: false
        };

        window.addEventListener('pointermove', handleWindowPanMove);
        window.addEventListener('pointerup', handleWindowPanEnd);
        window.addEventListener('pointercancel', handleWindowPanEnd);
      });
    });

    // --------------------------------------------------
    // KNOB EFFECT CONTROL (TEKAN DULU UNTUK GESER)
    // --------------------------------------------------
    $$('.knob-control').forEach((control) => {
      const input = $('input[type="range"][data-fx]', control);
      if (!input || control.dataset.knobBound === '1') return;
      control.dataset.knobBound = '1';

      const ch = getChannelNumberFromControl(control);
      const initialFx = (control.dataset.fx || input.dataset.fx || 'none').toLowerCase();
      const initialVal =
        initialFx === 'none' ? 0 : Number(input.value ?? defaults?.[ch]?.effects?.[initialFx] ?? 0);
      applyEffect?.(input, initialVal);

      const getActiveFxKey = () =>
        String(control.dataset.fx || input.dataset.fx || 'none').trim().toLowerCase();

      const syncFromInput = () => {
        const currentFxKey = getActiveFxKey();
        input.dataset.fx = currentFxKey;
        if (currentFxKey === 'none') {
          input.value = '0';
          applyEffect?.(input, 0);
          window.__sigitalllAudioDialog?.applyFxToRoute?.('none', 0, ch);
          return;
        }
        const val = Number(input.value || 0);
        applyEffect?.(input, val);
        window.__sigitalllAudioDialog?.applyFxToRoute?.(currentFxKey, val, ch);
      };

      input.addEventListener('input', syncFromInput);
      input.addEventListener('change', syncFromInput);

      const knobTarget = $('.knob', control) || control;
      knobTarget.style.touchAction = 'none';

      knobTarget.addEventListener('pointerdown', (e) => {
        if (control.hasAttribute('data-send-slot')) return;
        if (e.target?.closest?.('.knob-name')) return;
        if (activeKnobDrag) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

        const currentFxKey = getActiveFxKey();
        input.dataset.fx = currentFxKey;
        if (currentFxKey === 'none') {
          input.value = '0';
          applyEffect?.(input, 0);
          return;
        }

        e.preventDefault();
        e.stopPropagation();

        try {
          knobTarget.setPointerCapture?.(e.pointerId);
        } catch (_) {}

        const startNumeric = Number(input.value || 0);
        activeKnobDrag = {
          pointerId: e.pointerId,
          captureEl: knobTarget,
          control,
          input,
          ch,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          currentFloatVal: startNumeric,
          lastCommittedInt: Math.round(startNumeric),
          moved: false
        };
      });
    });

    // --------------------------------------------------
    // MUTE / SOLO TOGGLES
    // --------------------------------------------------
    $$('.mix-toggle').forEach((button) => {
      if (button.dataset.mixBound === '1') return;
      button.dataset.mixBound = '1';

      button.addEventListener('click', async () => {
        if (button.dataset.toggling === '1') return;
        button.dataset.toggling = '1';

        try {
          if (!core.getContext?.()) await safeStartAudio();

          const n = Number(button.dataset.channel);
          const toggleType = button.dataset.toggle;
          button.classList.toggle('active');
          const isNowActive = button.classList.contains('active');
          setPressed?.(button, isNowActive);

          if (n === 5) {
            masterOutputGain?.();
            window.MixerAudioGraph?.setChannelToggle?.(n, toggleType, isNowActive);
            hooks?.syncShortcutPanelState?.();
            return;
          }

          const graph = channels?.get?.(n);
          if (graph) {
            if (toggleType === 'mute') graph.mute = isNowActive;
            else if (toggleType === 'solo') graph.solo = isNowActive;
            refreshChannelGains?.();
          }
          window.MixerAudioGraph?.setChannelToggle?.(n, toggleType, isNowActive);
          hooks?.syncShortcutPanelState?.();
        } finally {
          delete button.dataset.toggling;
        }
      });
    });

    // --------------------------------------------------
    // INSERT SLOTS
    // --------------------------------------------------
    $$('.insert-slot').forEach((button) => {
      if (!button.dataset.insert || !button.dataset.channel || button.dataset.insertBound === '1') return;
      button.dataset.insertBound = '1';

      button.addEventListener('click', async () => {
        if (button.dataset.toggling === '1') return;
        button.dataset.toggling = '1';

        try {
          if (!core.getContext?.()) await safeStartAudio();

          const n = Number(button.dataset.channel);
          const key = button.dataset.insert;
          const nextActive = !button.classList.contains('active');
          const activeInputRoute = window.__sigitalllAudioDialog?.getActiveInputRoute?.() || '1';

          if ((n === 1 || n === 2) && activeInputRoute === '1+2') {
            await window.__sigitalllAudioDialog?.toggleInsertOnRoute?.(key, nextActive, n);
            return;
          }

          window.__sigitalllAudioDialog?.setSingleInsertState?.(n, key, nextActive);
          hooks?.syncShortcutPanelState?.();
        } finally {
          delete button.dataset.toggling;
        }
      });
    });

    // --------------------------------------------------
    // MIC SOURCE BUTTONS
    // --------------------------------------------------
    $$('[data-action="mic"]').forEach((button) => {
      if (button.dataset.micBound === '1') return;
      button.dataset.micBound = '1';
      button.addEventListener('click', () => {
        const ch = Number(button.dataset.channel);
        if (micChannelIds?.includes(ch)) connectMic?.(ch);
      });
    });

    // --------------------------------------------------
    // INITIAL FADERS SYNC
    // --------------------------------------------------
    const allChannelIds = Array.from(new Set([...(activeChannelIds || []), 5]));
    for (const n of allChannelIds) {
      const faderInput = $(`.channel-fader[data-channel="${n}"]`);
      if (faderInput) setFader?.(n, faderInput.value);
    }
    syncPlayerButtons(!player?.paused && Boolean(player?.src));
  }

  // --------------------------------------------------
  // TOP BAR & RESET HANDLERS
  // --------------------------------------------------

  $('#audioStart')?.addEventListener('click', () => {
    void safeStartAudio();
  });

  $('#helpButton')?.addEventListener('click', () => {
    const dlg = $('#helpDialog');
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      dlg.showModal();
    }
  });

  $('#resetButton')?.addEventListener('click', () => {
    const usbState = hooks?.getUsbState?.();
    stopPadPlayback?.();
    handleStopPlayer();
    window.softStopBrowserPcm?.();
    setMixerHiddenAndSync(false);
    hooks?.resetShortcutKeyOffset?.();

    if (usbState) {
      usbState.interfaceGain = 1.0;
      usbState.sampleRateOverride = 'auto';
    }

    for (const ch of micChannelIds || []) disconnectChannelMic?.(ch);
    hooks?.syncGuestPowerButtons?.(11);

    window.__sigitalllAudioDialog?.setActiveInputRoute?.('1');
    $$('.input-target-select').forEach((sel) => {
      sel.value = '1';
    });

    const allChannelIds = Array.from(new Set([...(activeChannelIds || []), 5]));
    for (const n of allChannelIds) {
      const strip = $(`.channel-strip[data-channel="${n}"]`);
      const fader = $(`.channel-fader[data-channel="${n}"]`);
      const def = defaults?.[n];

      if (strip && fader && def) {
        fader.value = String(def.level);
        applyLevel?.(n, def.level);
        setFader?.(n, def.level);
        strip.querySelectorAll('.mix-toggle').forEach((button) => {
          button.classList.remove('active');
          setPressed?.(button, false);
          window.MixerAudioGraph?.setChannelToggle?.(n, button.dataset.toggle, false);
        });
      }

      const pan = strip ? $('[data-pan]', strip) : $(`[data-pan="${n}"]`);
      if (pan) {
        pan.value = '0';
        updatePan?.(pan);
      }

      const graph = channels?.get?.(n);
      if (graph) {
        graph.mute = false;
        graph.solo = false;
      }

      if ((n === 1 || n === 2) && def?.effects) {
        for (const [effect, value] of Object.entries(def.effects)) {
          const control = $(`[data-fx="${effect}"][data-channel="${n}"]`);
          if (control) {
            control.value = String(value);
            applyEffect?.(control, value);
          }
        }
        if (graph?.inserts?.state) {
          for (const insKey of Object.keys(graph.inserts.state)) {
            window.__sigitalllAudioDialog?.setSingleInsertState?.(n, insKey, false);
          }
        }
      }

      if ((n === 3 || n === 4) && graph?.inserts && def?.inserts) {
        for (const [insKey, insVal] of Object.entries(def.inserts)) {
          window.__sigitalllAudioDialog?.setSingleInsertState?.(n, insKey, Boolean(insVal));
        }
      }
    }

    resetSendSlotsToDefault();

    core.setCurrentDuckDepth?.(0);
    hooks?.wireUsbSplitterToChannels?.();
    if (defaults?.[3]) {
      setChannel3State?.(defaults[3].level, browserLevelFromChannel3?.(defaults[3].level), true);
    }
    refreshChannelGains?.();
    masterOutputGain?.();
    hooks?.syncShortcutPanelState?.();
    hooks?.syncAudioDialogUI?.();

    notify?.('Semua level dan efek dikembalikan ke pengaturan awal.');
  });

  // --------------------------------------------------
  // BROWSER MODAL, PLAYER & PAD
  // --------------------------------------------------

  $('#openBrowserModal')?.addEventListener('click', async () => {
    if (!core.getContext?.()) await safeStartAudio();
    const opened = invokeBridge(
      ['openBrowser', 'openSplitBrowser', 'showSplitBrowser'],
      'https://m.youtube.com'
    );
    if (!opened) {
      notify?.('Fitur In-App Browser tersedia pada aplikasi Android.');
    }
  });

  $('#audioFile')?.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    if (!file || !player) return;

    const prevUrl = core.getPlayerUrl?.();
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const nextUrl = URL.createObjectURL(file);
    core.setPlayerUrl?.(nextUrl);
    player.src = nextUrl;
    player.load();
    ensurePlayerConnected?.();

    const fileNameEl = $('#fileName');
    const playerStateEl = $('#playerState');
    const playerProgressEl = $('#playerProgress');
    const trackNameEl = $('#playerTrackName');
    const playPauseBtn = $('#togglePlayAudioBtn');
    const stopBtn = $('#stopPlayAudioBtn');

    if (fileNameEl) fileNameEl.textContent = file.name;
    if (trackNameEl) trackNameEl.textContent = file.name;
    if (playerStateEl) playerStateEl.textContent = 'FILE LOADED';
    if (playerProgressEl) playerProgressEl.style.width = '0%';
    if (playPauseBtn) playPauseBtn.disabled = false;
    if (stopBtn) stopBtn.disabled = false;
    syncPlayerButtons(false);

    notify?.(`${file.name} berhasil dimuat ke player (Channel 4).`);
  });

  $('#playPlayer')?.addEventListener('click', () => {
    void togglePlayerPlayback();
  });

  $('#togglePlayAudioBtn')?.addEventListener('click', () => {
    void togglePlayerPlayback();
  });

  $('#stopPlayer')?.addEventListener('click', handleStopPlayer);
  $('#stopPlayAudioBtn')?.addEventListener('click', handleStopPlayer);

  if (player) {
    player.addEventListener('play', () => {
      syncPlayerButtons(true);
      const playerState = $('#playerState');
      if (playerState) playerState.textContent = 'PLAYING';
    });

    player.addEventListener('pause', () => {
      if (!player.ended) {
        syncPlayerButtons(false);
        const playerState = $('#playerState');
        if (playerState) playerState.textContent = 'PAUSED';
      }
    });

    player.addEventListener('timeupdate', () => {
      const playerProgress = $('#playerProgress');
      const currentTime = $('#currentTime');
      if (playerProgress) {
        playerProgress.style.width = `${player.duration ? (player.currentTime / player.duration) * 100 : 0}%`;
      }
      if (currentTime && typeof timeText === 'function') {
        currentTime.textContent = timeText(player.currentTime);
      }
    });

    player.addEventListener('loadedmetadata', () => {
      const durationEl = $('#duration');
      if (durationEl && typeof timeText === 'function') {
        durationEl.textContent = timeText(player.duration);
      }
    });

    player.addEventListener('ended', () => {
      const playerState = $('#playerState');
      try {
        player.currentTime = 0;
      } catch (_) {}
      syncPlayerButtons(false);
      if (playerState) playerState.textContent = 'PLAYBACK COMPLETE';
    });
  }

  $('#padAudioFile')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    let context = core.getContext?.();
    if (!context) await safeStartAudio();
    context = core.getContext?.();
    if (!context) return;

    stopPadPlayback?.();

    const prevPadUrl = core.getPadUrl?.();
    if (prevPadUrl) URL.revokeObjectURL(prevPadUrl);
    const nextPadUrl = URL.createObjectURL(file);
    core.setPadUrl?.(nextPadUrl);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const decodedBuffer = await context.decodeAudioData(arrayBuffer);
      core.setPadBuffer?.(decodedBuffer);

      const nameEl = $('#padFileName');
      const durEl = $('#padDuration');
      const stateEl = $('#padState');
      if (nameEl) nameEl.textContent = file.name;
      if (durEl && typeof timeText === 'function') {
        durEl.textContent = timeText(decodedBuffer.duration);
      }
      if (stateEl) stateEl.textContent = 'Ready';

      notify?.(`${file.name} siap dipicu di Channel PAD.`);
    } catch (error) {
      console.error(error);
      notify?.('File audio PAD tidak dapat didekode.');
    }
  });

  $('#triggerPad')?.addEventListener('click', async () => {
    const padBuffer = core.getPadBuffer?.();
    if (!padBuffer) {
      notify?.('Pilih file SFX atau jingle terlebih dahulu.');
      $('#padAudioFile')?.click();
      return;
    }

    let context = core.getContext?.();
    if (!context) await safeStartAudio();
    context = core.getContext?.();
    if (context?.state === 'suspended') await context.resume().catch(() => {});

    const ch6 = channels?.get?.(6);
    if (!context || !ch6) return;

    const prevRafId = core.getPadRafId?.();
    if (prevRafId) {
      cancelAnimationFrame(prevRafId);
      core.setPadRafId?.(null);
    }

    const prevSource = core.getPadActiveSource?.();
    if (prevSource) {
      try {
        prevSource.onended = null;
        prevSource.stop();
        prevSource.disconnect();
      } catch (_) {}
      core.setPadActiveSource?.(null);
    }

    const src = context.createBufferSource();
    src.buffer = padBuffer;
    src.connect(ch6.input);

    const startedAt = context.currentTime;
    const duration = padBuffer.duration;
    src.start(startedAt);
    core.setPadActiveSource?.(src);

    const stateEl = $('#padState');
    const bar = $('#padProgress');
    const cur = $('#padCurrentTime');
    if (stateEl) stateEl.textContent = 'Triggered';

    const tickProgress = () => {
      if (core.getPadActiveSource?.() !== src || !context) return;
      const elapsed = Math.max(0, context.currentTime - startedAt);
      const pct = Math.min(100, (elapsed / Math.max(0.01, duration)) * 100);
      if (bar) bar.style.width = `${pct}%`;
      if (cur && typeof timeText === 'function') {
        cur.textContent = timeText(elapsed);
      }
      if (elapsed < duration) {
        core.setPadRafId?.(requestAnimationFrame(tickProgress));
      } else {
        core.setPadRafId?.(null);
      }
    };
    core.setPadRafId?.(requestAnimationFrame(tickProgress));

    src.onended = () => {
      if (core.getPadActiveSource?.() === src) core.setPadActiveSource?.(null);
      const rafId = core.getPadRafId?.();
      if (rafId) {
        cancelAnimationFrame(rafId);
        core.setPadRafId?.(null);
      }
      if (bar) bar.style.width = '0%';
      if (cur) cur.textContent = '0:00';
      if (stateEl) stateEl.textContent = 'Ready';
    };
  });

  $('#stopPad')?.addEventListener('click', () => stopPadPlayback?.());

  window.__sigitalllControls = Object.freeze({
    syncNativeMixerVisibility,
    setMixerHiddenAndSync,
    safeStartAudio,
    syncPlayerButtons,
    initSendSlotPickers,
    resetSendSlotsToDefault
  });

  // --------------------------------------------------
  // BOOTSTRAP, VISIBILITY & CLEANUP
  // --------------------------------------------------

  const onDomReady = () => {
    initControlsAndBindings();
    triggerAutoStartAudio();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }

  document.addEventListener('pointerdown', resumeContextIfSuspended, { passive: true });
  document.addEventListener('touchstart', resumeContextIfSuspended, { passive: true });

  document.addEventListener('visibilitychange', () => {
    syncNativeMixerVisibility();
    if (document.visibilityState === 'visible' && core.getMixerAutoResumeEnabled?.()) {
      resumeContextIfSuspended();
      Promise.resolve(window.refreshAudioOutputRoute?.()).catch(() => {});
    }
  });

  window.addEventListener('focus', () => {
    syncNativeMixerVisibility();
    if (core.getMixerAutoResumeEnabled?.()) {
      resumeContextIfSuspended();
    }
  });

  window.addEventListener('pagehide', () => {
    const usbState = hooks?.getUsbState?.();
    if (usbState?.refreshTimer) {
      clearTimeout(usbState.refreshTimer);
      usbState.refreshTimer = null;
    }
    cleanupPanDrag?.();
    closeSendFxPicker();
    hooks?.closeBottomLabelEditor?.();
    window.softStopBrowserPcm?.();
    window.stopBrowserPcm?.();
    stopPadPlayback?.();
    hooks?.disconnectUsbInterfaceGraph?.();

    const padUrl = core.getPadUrl?.();
    if (padUrl) {
      URL.revokeObjectURL(padUrl);
      core.setPadUrl?.(null);
    }

    for (const ch of micChannelIds || []) disconnectChannelMic?.(ch);

    const playerUrl = core.getPlayerUrl?.();
    if (playerUrl) {
      URL.revokeObjectURL(playerUrl);
      core.setPlayerUrl?.(null);
    }
  });
})();

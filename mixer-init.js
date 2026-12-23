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

  const player = core.getPlayer?.() || $('#audioPlayer');

  function getBridge() {
    return window.AndroidBridge || null;
  }

  function syncNativeMixerVisibility() {
    const isHidden = Boolean(hooks?.isMixerHiddenState?.() ?? false);
    try {
      getBridge()?.setMixerVisible?.(!isHidden);
    } catch (_) {}
  }

  function setMixerHiddenAndSync(hidden) {
    hooks?.setMixerHiddenState?.(Boolean(hidden));
    syncNativeMixerVisibility();
    hooks?.syncShortcutPanelState?.();
  }

  function safeStartAudio() {
    if (typeof startAudio !== 'function') return Promise.resolve();
    try {
      return Promise.resolve(startAudio()).catch((err) => {
        console.error(err);
      });
    } catch (err) {
      console.error(err);
      return Promise.resolve();
    }
  }

  function syncPlayerButtons(isPlaying) {
    const playPlayer = $('#playPlayer');
    const togglePlayBtn = $('#togglePlayAudioBtn');
    const stopBtn = $('#stopPlayAudioBtn');

    if (playPlayer) {
      playPlayer.textContent = isPlaying ? 'Ⅱ' : '▶';
    }
    if (togglePlayBtn) {
      togglePlayBtn.textContent = isPlaying ? 'Ⅱ Pause' : '▶ Play';
    }
    if (stopBtn && player?.src) {
      stopBtn.disabled = false;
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
    syncPlayerButtons(false);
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

  function initControlsAndBindings() {
    initCapOnlyFaders?.();
    window.__sigitalllAudioDialog?.initAudioDialogBindings?.();
    window.__sigitalllLabelsDock?.initBottomDockAndLabels?.();
    window.__sigitalllLabelsDock?.initBottomHideToggle?.();
    syncNativeMixerVisibility();

    // --------------------------------------------------
    // PAN CONTROL
    // --------------------------------------------------
    $$('.channel-strip[data-channel] [data-pan], [data-pan]').forEach((input) => {
      if (input.dataset.panBound === '1') return;
      input.dataset.panBound = '1';

      const wrap = input.closest('.pan-slider-wrap') || input.parentElement;
      let activePointerId = null;

      const setPanFromClientX = (clientX) => {
        if (!wrap) return;
        const rect = wrap.getBoundingClientRect();
        if (rect.width <= 0) return;

        const thumbPad = 6;
        const usableWidth = Math.max(1, rect.width - thumbPad * 2);
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left - thumbPad) / usableWidth));
        input.value = String(Math.round(ratio * 200 - 100));
        updatePan?.(input);
      };

      updatePan?.(input);
      input.addEventListener('input', () => updatePan?.(input));

      wrap?.addEventListener('pointerdown', (e) => {
        activePointerId = e.pointerId;
        e.preventDefault();
        try {
          wrap.setPointerCapture?.(e.pointerId);
        } catch (_) {}
        setPanFromClientX(e.clientX);
      });

      wrap?.addEventListener('pointermove', (e) => {
        if (activePointerId === e.pointerId) setPanFromClientX(e.clientX);
      });

      const releasePan = (e) => {
        if (activePointerId !== e.pointerId) return;
        activePointerId = null;
        try {
          wrap.releasePointerCapture?.(e.pointerId);
        } catch (_) {}
      };

      wrap?.addEventListener('pointerup', releasePan);
      wrap?.addEventListener('pointercancel', releasePan);
      wrap?.addEventListener('dblclick', () => {
        input.value = '0';
        updatePan?.(input);
      });
    });

    // --------------------------------------------------
    // KNOB EFFECT CONTROL
    // --------------------------------------------------
    $$('.knob-control').forEach((control) => {
      const input = $('input[type="range"][data-fx]', control);
      if (!input || control.dataset.knobBound === '1') return;
      control.dataset.knobBound = '1';

      const ch = Number(input.dataset.channel);
      const fx = input.dataset.fx;
      applyEffect?.(input, defaults?.[ch]?.effects?.[fx] ?? 0);

      let activePointerId = null;
      let lastX = 0;
      let lastY = 0;
      let currentFloatVal = Number(input.value || 0);

      const syncFromInput = () => {
        currentFloatVal = Number(input.value || 0);
        window.__sigitalllAudioDialog?.applyFxToRoute?.(fx, currentFloatVal, ch);
      };

      input.addEventListener('input', syncFromInput);
      input.addEventListener('change', syncFromInput);

      control.addEventListener('pointerdown', (e) => {
        activePointerId = e.pointerId;
        lastX = e.clientX;
        lastY = e.clientY;
        currentFloatVal = Number(input.value || 0);
        try {
          control.setPointerCapture?.(e.pointerId);
        } catch (_) {}
      });

      control.addEventListener('pointermove', (e) => {
        if (activePointerId !== e.pointerId) return;
        const dx = e.clientX - lastX;
        const dy = lastY - e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;

        const delta = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
        const minVal = Number(input.min || 0);
        const maxVal = Number(input.max || 100);
        const span = (maxVal - minVal) || 100;
        const nextVal = Math.max(minVal, Math.min(maxVal, currentFloatVal + delta * (span / 170)));
        if (!Number.isNaN(nextVal)) {
          currentFloatVal = nextVal;
          input.value = String(Math.round(nextVal));
          window.__sigitalllAudioDialog?.applyFxToRoute?.(fx, currentFloatVal, ch);
        }
      });

      const endDrag = (e) => {
        if (activePointerId !== e.pointerId) return;
        activePointerId = null;
        try {
          control.releasePointerCapture?.(e.pointerId);
        } catch (_) {}
      };

      control.addEventListener('pointerup', endDrag);
      control.addEventListener('pointercancel', endDrag);
    });

    // --------------------------------------------------
    // MUTE / SOLO TOGGLES
    // --------------------------------------------------
    $$('.mix-toggle').forEach((button) => {
      if (button.dataset.mixBound === '1') return;
      button.dataset.mixBound = '1';

      button.addEventListener('click', async () => {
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
      });
    });

    // --------------------------------------------------
    // INSERT SLOTS
    // --------------------------------------------------
    $$('.insert-slot').forEach((button) => {
      if (!button.dataset.insert || !button.dataset.channel || button.dataset.insertBound === '1') return;
      button.dataset.insertBound = '1';

      button.addEventListener('click', async () => {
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
    for (const n of [...(activeChannelIds || []), 5]) {
      const faderInput = $(`.channel-fader[data-channel="${n}"]`);
      if (faderInput) setFader?.(n, faderInput.value);
    }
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

    for (const n of [...(activeChannelIds || []), 5]) {
      const strip = $(`.channel-strip[data-channel="${n}"]`);
      const fader = $(`.channel-fader[data-channel="${n}"]`);
      const def = defaults?.[n];

      if (strip && fader && def) {
        fader.value = String(def.level);
        applyLevel?.(n, def.level);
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
          if (control) applyEffect?.(control, value);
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
    const bridge = getBridge();
    if (typeof bridge?.openBrowser === 'function') {
      bridge.openBrowser('https://m.youtube.com');
    } else {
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
    syncPlayerButtons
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

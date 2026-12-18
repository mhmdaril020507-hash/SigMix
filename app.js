(() => {
  'use strict';

  const MIXER_STATE_KEY = 'sigitalll_mixer_state_v1';
  const DEFAULT_FADER = 78;
  const DEFAULT_MASTER_FADER = 82;

  const state = {
    engineRunning: false,
    autoResume: true,
    browserGain: 2.0,
    jitterPreset: 0.38,
    inputRoute: '1',
    guestActive: false,
    channels: {}
  };

  const CHANNEL_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  let audioCtx = null;
  let meterRafId = null;
  let lastMeterUpdate = 0;

  function createDefaultChannelState(chId) {
    const isMaster = Number(chId) === 5;
    return {
      level: isMaster ? DEFAULT_MASTER_FADER : DEFAULT_FADER,
      pan: 0,
      mute: false,
      solo: false,
      inserts: {},
      fx: {
        echo: Number(chId) === 1 || Number(chId) === 2 ? 12 : 0,
        reverb: Number(chId) === 1 || Number(chId) === 2 ? 8 : 0,
        harm: 0,
        chorus: 0
      }
    };
  }

  function initDefaultState() {
    state.channels = {};
    CHANNEL_IDS.forEach((id) => {
      state.channels[id] = createDefaultChannelState(id);
    });
  }

  function levelToDbText(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return '-∞ dB';
    const norm = Math.max(0, Math.min(1, num / 100));
    const db = (norm - 0.78) * 35;
    if (Math.abs(db) < 0.05) return '0.0 dB';
    return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
  }

  function panToText(val) {
    const num = Number(val) || 0;
    if (num === 0) return 'C';
    const pct = Math.round((Math.abs(num) / 100) * 100);
    return num < 0 ? `L${pct}` : `R${pct}`;
  }

  function updateFaderVisual(strip, level) {
    const safeLevel = Math.max(0, Math.min(100, Number(level) || 0));
    const cap = strip?.querySelector('.fader-cap');
    const readout = strip?.querySelector('.fader-db');
    if (cap) {
      cap.style.setProperty('--fader', String(safeLevel));
    }
    if (readout) {
      readout.textContent = levelToDbText(safeLevel);
    }
  }

  function updatePanVisual(strip, panVal) {
    const safePan = Math.max(-100, Math.min(100, Number(panVal) || 0));
    const pct = ((safePan + 100) / 200) * 100;
    const thumb = strip?.querySelector('.pan-thumb');
    const fill = strip?.querySelector('.pan-fill');
    const output = strip?.querySelector('.pan-header output');

    if (thumb) {
      thumb.style.setProperty('--pan-pct', String(pct));
    }
    if (fill) {
      if (safePan < 0) {
        fill.style.setProperty('--pan-fill-left', `${pct}%`);
        fill.style.setProperty('--pan-fill-width', `${50 - pct}%`);
      } else if (safePan > 0) {
        fill.style.setProperty('--pan-fill-left', '50%');
        fill.style.setProperty('--pan-fill-width', `${pct - 50}%`);
      } else {
        fill.style.setProperty('--pan-fill-left', '50%');
        fill.style.setProperty('--pan-fill-width', '0%');
      }
    }
    if (output) {
      output.textContent = panToText(safePan);
    }
  }

  function updateKnobVisual(knobControl, val) {
    const num = Math.max(0, Math.min(100, Number(val) || 0));
    const angle = -135 + (num / 100) * 270;
    const knob = knobControl?.querySelector('.knob');
    const output = knobControl?.querySelector('output');
    if (knob) {
      knob.style.setProperty('--knob-pct', String(num));
      knob.style.setProperty('--knob-angle', `${angle.toFixed(1)}deg`);
    }
    if (output) {
      output.textContent = `${String(Math.round(num)).padStart(2, '0')}%`;
    }
  }

  function syncStripToDom(chId) {
    const chState = state.channels[chId];
    const strip = document.querySelector(`.channel-strip[data-channel="${chId}"]`);
    if (!chState || !strip) return;

    const faderInput = strip.querySelector('.channel-fader');
    if (faderInput) {
      faderInput.value = String(chState.level);
    }
    updateFaderVisual(strip, chState.level);

    const panInput = strip.querySelector('input[type="range"][data-pan]');
    if (panInput) {
      panInput.value = String(chState.pan);
    }
    updatePanVisual(strip, chState.pan);

    const muteBtn = strip.querySelector('.mute-toggle');
    if (muteBtn) {
      muteBtn.classList.toggle('active', Boolean(chState.mute));
    }

    const soloBtn = strip.querySelector('.solo-toggle');
    if (soloBtn) {
      soloBtn.classList.toggle('active', Boolean(chState.solo));
    }

    strip.querySelectorAll('.insert-slot[data-insert]').forEach((btn) => {
      const slotKey = btn.dataset.insert;
      const isActive = Boolean(chState.inserts[slotKey]);
      btn.classList.toggle('active', isActive);
    });

    strip.querySelectorAll('.knob-control').forEach((kc) => {
      const fxInput = kc.querySelector('input[type="range"][data-fx]');
      if (!fxInput) return;
      const fxKey = fxInput.dataset.fx;
      const fxVal = Number(chState.fx[fxKey] ?? 0);
      fxInput.value = String(fxVal);
      updateKnobVisual(kc, fxVal);
    });
  }

  function syncAllChannelsToDom() {
    CHANNEL_IDS.forEach(syncStripToDom);

    document.querySelectorAll('.input-target-select').forEach((sel) => {
      sel.value = state.inputRoute;
    });

    const guestBtn = document.querySelector('.guest-power-btn[data-guest-toggle="11"]');
    if (guestBtn) {
      guestBtn.classList.toggle('active', Boolean(state.guestActive));
      guestBtn.setAttribute('aria-pressed', String(Boolean(state.guestActive)));
      guestBtn.textContent = state.guestActive ? 'ON' : 'OFF';
    }
  }

  function setEngineRunning(running) {
    state.engineRunning = Boolean(running);
    const light = document.getElementById('engineLight');
    const statusText = document.getElementById('engineStatus');
    if (light) {
      light.classList.toggle('active', state.engineRunning);
    }
    if (statusText) {
      statusText.textContent = state.engineRunning ? 'ENGINE ONLINE' : 'ENGINE OFFLINE';
    }
    if (state.engineRunning) {
      startMeterLoop();
    } else {
      stopMeterLoop();
    }
  }

  function ensureAudioContext() {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AudioContextCtor({ latencyHint: 'interactive' });
      } catch (_) {
        return null;
      }
    }
    if (audioCtx.state === 'suspended' && state.autoResume) {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function setMeterHeight(el, pct) {
    if (!el) return;
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    el.style.height = `${clamped.toFixed(1)}%`;
  }

  function readLiveLevel(chId) {
    const levelSources = [
      window.__sigitalllLiveLevels,
      window.__mixerLiveLevels
    ];

    for (const src of levelSources) {
      if (!src || typeof src !== 'object') continue;
      const entry = src[chId] ?? src[String(chId)];
      if (typeof entry === 'number' && Number.isFinite(entry)) {
        const clean = Math.max(0, Math.min(100, entry));
        return { left: clean, right: clean };
      }
      if (entry && typeof entry === 'object') {
        const l = Number(entry.L ?? entry.l ?? entry.left ?? 0);
        const r = Number(entry.R ?? entry.r ?? entry.right ?? l);
        return {
          left: Number.isFinite(l) ? Math.max(0, Math.min(100, l)) : 0,
          right: Number.isFinite(r) ? Math.max(0, Math.min(100, r)) : 0
        };
      }
    }

    // Tanpa sumber sinyal input aktif, meter bernilai 0%
    return { left: 0, right: 0 };
  }

  function startMeterLoop() {
    if (meterRafId) return;
    const tick = (now) => {
      meterRafId = requestAnimationFrame(tick);
      if (now - lastMeterUpdate < 80) return;
      lastMeterUpdate = now;

      CHANNEL_IDS.forEach((chId) => {
        const ch = state.channels[chId];
        const leftEl = document.getElementById(`meter${chId}L`);
        const rightEl = document.getElementById(`meter${chId}R`);

        if (!ch || ch.mute || !state.engineRunning) {
          setMeterHeight(leftEl, 0);
          setMeterHeight(rightEl, 0);
          return;
        }

        const live = readLiveLevel(chId);
        const faderScale = Math.max(0, Math.min(1, (Number(ch.level) || 0) / 100));
        const outL = live.left > 0.2 ? live.left * faderScale : 0;
        const outR = live.right > 0.2 ? live.right * faderScale : 0;

        setMeterHeight(leftEl, outL);
        setMeterHeight(rightEl, outR);
      });
    };
    meterRafId = requestAnimationFrame(tick);
  }

  function stopMeterLoop() {
    if (meterRafId) {
      cancelAnimationFrame(meterRafId);
      meterRafId = null;
    }
    CHANNEL_IDS.forEach((chId) => {
      setMeterHeight(document.getElementById(`meter${chId}L`), 0);
      setMeterHeight(document.getElementById(`meter${chId}R`), 0);
    });
  }

  window.showToast = function showToast(msg) {
    if (!msg) return;
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = String(msg);
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  };

  window.exportMixerState = function exportMixerState() {
    return {
      inputRoute: state.inputRoute,
      guestActive: state.guestActive,
      channels: JSON.parse(JSON.stringify(state.channels))
    };
  };

  function applyIncomingState(incoming, shouldSave) {
    if (!incoming || typeof incoming !== 'object') return;
    if (typeof incoming.inputRoute === 'string') {
      state.inputRoute = incoming.inputRoute;
    }
    if (typeof incoming.guestActive === 'boolean') {
      state.guestActive = incoming.guestActive;
    }
    if (incoming.channels && typeof incoming.channels === 'object') {
      Object.entries(incoming.channels).forEach(([chKey, chData]) => {
        const chId = Number(chKey);
        if (!state.channels[chId] || !chData || typeof chData !== 'object') return;
        const target = state.channels[chId];
        if (typeof chData.level === 'number') target.level = chData.level;
        if (typeof chData.pan === 'number') target.pan = chData.pan;
        if (typeof chData.mute === 'boolean') target.mute = chData.mute;
        if (typeof chData.solo === 'boolean') target.solo = chData.solo;
        if (chData.inserts && typeof chData.inserts === 'object') {
          target.inserts = { ...target.inserts, ...chData.inserts };
        }
        if (chData.fx && typeof chData.fx === 'object') {
          target.fx = { ...target.fx, ...chData.fx };
        }
      });
    }
    syncAllChannelsToDom();
    if (shouldSave) {
      saveStateToStorage();
    }
  }

  window.importMixerState = function importMixerState(incoming) {
    applyIncomingState(incoming, true);
  };

  window.setBrowserSourceLevel = function setBrowserSourceLevel(gainVal) {
    const num = Number(gainVal);
    if (Number.isFinite(num)) {
      state.browserGain = Math.max(0, Math.min(2.5, num));
    }
  };

  window.setBrowserJitterPreset = function setBrowserJitterPreset(jitterVal) {
    const num = Number(jitterVal);
    if (Number.isFinite(num)) {
      state.jitterPreset = num;
    }
  };

  window.setMixerAutoResume = function setMixerAutoResume(enabled) {
    state.autoResume = Boolean(enabled);
    if (state.autoResume && audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  };

  function saveStateToStorage() {
    try {
      localStorage.setItem(MIXER_STATE_KEY, JSON.stringify(window.exportMixerState()));
    } catch (_) {}
  }

  function loadStateFromStorage() {
    initDefaultState();
    try {
      const raw = localStorage.getItem(MIXER_STATE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      applyIncomingState(parsed, false);
    } catch (_) {}
  }

  function bindChannelInteractions() {
    document.querySelectorAll('.channel-strip[data-channel]').forEach((strip) => {
      const chId = Number(strip.dataset.channel);
      const chState = state.channels[chId];
      if (!chState) return;

      // Inisialisasi status insert awal dari DOM
      strip.querySelectorAll('.insert-slot[data-insert]').forEach((btn) => {
        const key = btn.dataset.insert;
        chState.inserts[key] = btn.classList.contains('active');
        btn.addEventListener('click', () => {
          chState.inserts[key] = !chState.inserts[key];
          btn.classList.toggle('active', chState.inserts[key]);
          saveStateToStorage();
        });
      });

      // Fader drag vertikal
      const faderInput = strip.querySelector('.channel-fader');
      const faderCap = strip.querySelector('.fader-cap');
      if (faderInput && faderCap) {
        let draggingFader = false;
        let startY = 0;
        let startLevel = chState.level;

        const onPointerMove = (e) => {
          if (!draggingFader) return;
          const rect = faderInput.getBoundingClientRect();
          const height = Math.max(40, rect.height || 180);
          const deltaY = e.clientY - startY;
          const deltaPct = -(deltaY / height) * 100;
          const nextLevel = Math.max(0, Math.min(100, startLevel + deltaPct));
          chState.level = Math.round(nextLevel * 2) / 2;
          faderInput.value = String(chState.level);
          updateFaderVisual(strip, chState.level);
          saveStateToStorage();
        };

        const onPointerUp = (e) => {
          if (!draggingFader) return;
          draggingFader = false;
          try {
            faderCap.releasePointerCapture(e.pointerId);
          } catch (_) {}
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
        };

        faderCap.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          draggingFader = true;
          startY = e.clientY;
          startLevel = chState.level;
          try {
            faderCap.setPointerCapture(e.pointerId);
          } catch (_) {}
          window.addEventListener('pointermove', onPointerMove);
          window.addEventListener('pointerup', onPointerUp);
          window.addEventListener('pointercancel', onPointerUp);
        });

        faderInput.addEventListener('input', () => {
          chState.level = Number(faderInput.value) || 0;
          updateFaderVisual(strip, chState.level);
          saveStateToStorage();
        });
      }

      // Pan drag horizontal
      const panInput = strip.querySelector('input[type="range"][data-pan]');
      const panWrap = strip.querySelector('.pan-slider-wrap');
      if (panInput && panWrap) {
        let draggingPan = false;

        const updateFromClientX = (clientX) => {
          const rect = panWrap.getBoundingClientRect();
          if (!rect.width) return;
          const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          const val = Math.round((ratio * 200 - 100) / 5) * 5;
          chState.pan = Math.max(-100, Math.min(100, val));
          panInput.value = String(chState.pan);
          updatePanVisual(strip, chState.pan);
          saveStateToStorage();
        };

        const onPanMove = (e) => {
          if (!draggingPan) return;
          updateFromClientX(e.clientX);
        };

        const onPanUp = () => {
          if (!draggingPan) return;
          draggingPan = false;
          window.removeEventListener('pointermove', onPanMove);
          window.removeEventListener('pointerup', onPanUp);
          window.removeEventListener('pointercancel', onPanUp);
        };

        panWrap.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          draggingPan = true;
          updateFromClientX(e.clientX);
          window.addEventListener('pointermove', onPanMove);
          window.addEventListener('pointerup', onPanUp);
          window.addEventListener('pointercancel', onPanUp);
        });
      }

      // Knob drag vertikal
      strip.querySelectorAll('.knob-control').forEach((kc) => {
        const fxInput = kc.querySelector('input[type="range"][data-fx]');
        if (!fxInput) return;
        const fxKey = fxInput.dataset.fx;
        let draggingKnob = false;
        let startY = 0;
        let startVal = Number(chState.fx[fxKey] ?? 0);

        const onKnobMove = (e) => {
          if (!draggingKnob) return;
          const deltaY = startY - e.clientY;
          const nextVal = Math.max(0, Math.min(100, Math.round(startVal + deltaY * 0.8)));
          chState.fx[fxKey] = nextVal;
          fxInput.value = String(nextVal);
          updateKnobVisual(kc, nextVal);
          saveStateToStorage();
        };

        const onKnobUp = (e) => {
          if (!draggingKnob) return;
          draggingKnob = false;
          try {
            kc.releasePointerCapture(e.pointerId);
          } catch (_) {}
          window.removeEventListener('pointermove', onKnobMove);
          window.removeEventListener('pointerup', onKnobUp);
          window.removeEventListener('pointercancel', onKnobUp);
        };

        kc.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          draggingKnob = true;
          startY = e.clientY;
          startVal = Number(chState.fx[fxKey] ?? 0);
          try {
            kc.setPointerCapture(e.pointerId);
          } catch (_) {}
          window.addEventListener('pointermove', onKnobMove);
          window.addEventListener('pointerup', onKnobUp);
          window.addEventListener('pointercancel', onKnobUp);
        });
      });

      // Mute & Solo / Dim
      strip.querySelectorAll('.mix-toggle[data-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const type = btn.dataset.toggle;
          if (type === 'mute') {
            chState.mute = !chState.mute;
            btn.classList.toggle('active', chState.mute);
          } else if (type === 'solo') {
            chState.solo = !chState.solo;
            btn.classList.toggle('active', chState.solo);
          }
          saveStateToStorage();
        });
      });
    });

    // Input target select
    document.querySelectorAll('.input-target-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        state.inputRoute = sel.value;
        document.querySelectorAll('.input-target-select').forEach((other) => {
          other.value = state.inputRoute;
        });
        saveStateToStorage();
      });
    });

    // Guest toggle
    const guestBtn = document.querySelector('.guest-power-btn[data-guest-toggle="11"]');
    if (guestBtn) {
      guestBtn.addEventListener('click', () => {
        state.guestActive = !state.guestActive;
        guestBtn.classList.toggle('active', state.guestActive);
        guestBtn.setAttribute('aria-pressed', String(state.guestActive));
        guestBtn.textContent = state.guestActive ? 'ON' : 'OFF';
        saveStateToStorage();
      });
    }
  }

  function bindTopBarAndDialogs() {
    const helpButton = document.getElementById('helpButton');
    const helpDialog = document.getElementById('helpDialog');
    if (helpButton && helpDialog) {
      helpButton.addEventListener('click', () => {
        if (typeof helpDialog.showModal === 'function') {
          if (!helpDialog.open) helpDialog.showModal();
        } else {
          helpDialog.setAttribute('open', '');
        }
      });
    }

    const resetButton = document.getElementById('resetButton');
    if (resetButton) {
      resetButton.addEventListener('click', () => {
        initDefaultState();
        state.inputRoute = '1';
        state.guestActive = false;
        syncAllChannelsToDom();
        saveStateToStorage();
        const msg = typeof window.getMixerText === 'function'
          ? window.getMixerText('resetMixToast', 'Semua level dan efek dikembalikan ke pengaturan awal.')
          : 'Semua level dan efek dikembalikan ke pengaturan awal.';
        window.showToast(msg);
      });
    }

    document.querySelectorAll('.top-tab[data-tab]').forEach((tab) => {
      const tabName = tab.dataset.tab;
      if (tabName === 'settings') return; // Ditangani settings.js
      tab.addEventListener('click', () => {
        document.querySelectorAll('.top-tab[data-tab]').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-pressed', String(active));
        });

        if (tabName === 'audio') {
          const audioDialog = document.getElementById('audioDialog');
          if (audioDialog && typeof audioDialog.showModal === 'function' && !audioDialog.open) {
            audioDialog.showModal();
          }
        }
      });
    });

    document.addEventListener('pointerdown', () => {
      ensureAudioContext();
      if (!state.engineRunning) {
        setEngineRunning(true);
      }
    }, { once: true });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.autoResume && audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    });
  }

  function initApp() {
    loadStateFromStorage();
    syncAllChannelsToDom();
    bindChannelInteractions();
    bindTopBarAndDialogs();
    setEngineRunning(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp, { once: true });
  } else {
    initApp();
  }
})();

(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const STORAGE_KEY = 'sigitalll_browser_audio_config_v1';
  const CONFIG_VERSION = 2;
  const VALID_MIC_QUEUES = ['auto', '0.25', '0.5', '1/4', '1/2', '1', '2', '4'];
  const VALID_BUFFER_MODES = ['stable', 'balanced', 'fast', 'fastest'];
  const MIXER_HIDDEN_CLASS = 'mixer-hidden';
  const MAX_RUNTIME_BOOST_SEC = 0.4;
  const UNDERRUN_STEP_SEC = 0.06;

  const DEFAULT_CONFIG = {
    version: CONFIG_VERSION,
    transferMs: 1,
    queueCount: 3,
    cpuPriority: 'max',
    bufferMode: 'stable',
    micQueue: 'auto',
    growAfterDropout: true,
    outputPath: 'media',
    baseJitterSec: 0.25,
    maxJitterSec: 0.85,
    minJitterSec: 0.1
  };

  function clampNumber(val, fallback, min = -Infinity, max = Infinity) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeMicQueue(val) {
    const clean = String(val ?? 'auto').trim();
    if (clean === '1/4') return '0.25';
    if (clean === '1/2') return '0.5';
    return VALID_MIC_QUEUES.includes(clean) ? clean : DEFAULT_CONFIG.micQueue;
  }

  function getMicQueueMultiplier(micQueueVal = 'auto') {
    const normalized = normalizeMicQueue(micQueueVal);
    const map = {
      '0.25': 0.25,
      '0.5': 0.5,
      '1': 1,
      '2': 2,
      '4': 4,
      auto: 1
    };
    return map[normalized] ?? 1;
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };

      let parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_CONFIG };

      // Konfigurasi lama (sebelum versi 2) bisa menyimpan jitter yang terlalu kecil
      // sehingga audio browser putus-putus. Nilai jitter & mode buffer dipulihkan.
      if (Number(parsed.version) !== CONFIG_VERSION) {
        parsed = {
          ...parsed,
          baseJitterSec: DEFAULT_CONFIG.baseJitterSec,
          minJitterSec: DEFAULT_CONFIG.minJitterSec,
          maxJitterSec: DEFAULT_CONFIG.maxJitterSec,
          bufferMode: DEFAULT_CONFIG.bufferMode
        };
      }

      const minJitter = clampNumber(parsed.minJitterSec, DEFAULT_CONFIG.minJitterSec, 0.01, 0.5);
      const maxJitter = clampNumber(
        parsed.maxJitterSec,
        DEFAULT_CONFIG.maxJitterSec,
        Math.max(0.1, minJitter + 0.05),
        2.0
      );

      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        version: CONFIG_VERSION,
        transferMs: clampNumber(parsed.transferMs, DEFAULT_CONFIG.transferMs, 0.5, 100),
        queueCount: Math.round(clampNumber(parsed.queueCount, DEFAULT_CONFIG.queueCount, 1, 32)),
        cpuPriority:
          typeof parsed.cpuPriority === 'string' && parsed.cpuPriority.trim()
            ? parsed.cpuPriority.trim()
            : DEFAULT_CONFIG.cpuPriority,
        bufferMode: VALID_BUFFER_MODES.includes(parsed.bufferMode)
          ? parsed.bufferMode
          : DEFAULT_CONFIG.bufferMode,
        micQueue: normalizeMicQueue(parsed.micQueue),
        outputPath:
          typeof parsed.outputPath === 'string' && parsed.outputPath.trim()
            ? parsed.outputPath.trim()
            : DEFAULT_CONFIG.outputPath,
        minJitterSec: minJitter,
        maxJitterSec: maxJitter,
        baseJitterSec: clampNumber(
          parsed.baseJitterSec,
          DEFAULT_CONFIG.baseJitterSec,
          minJitter,
          maxJitter
        ),
        growAfterDropout:
          typeof parsed.growAfterDropout === 'boolean'
            ? parsed.growAfterDropout
            : DEFAULT_CONFIG.growAfterDropout
      };
    } catch (_) {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  const state = loadConfig();
  let runtimeJitterBoostSec = 0;
  let mixerVisible = true;
  let keepBrowserAlive = false;
  let underrunCount = 0;
  let lastUnderrunAt = 0;

  // Statistik aliran PCM dari panel browser menuju Channel 3
  const pcm = {
    total: 0,
    ok: 0,
    fail: 0,
    consecutiveFail: 0,
    lastOkAt: 0,
    lastRecoverAt: 0,
    rate: 0,
    channels: 0
  };

  // --------------------------------------------------
  // JITTER BUFFER
  // --------------------------------------------------

  function computeEffectiveJitterSec() {
    const modeMultiplier =
      {
        stable: 1.25,
        balanced: 1.0,
        fast: 0.75,
        fastest: 0.55
      }[state.bufferMode] ?? 1.0;

    const queueMultiplier = Math.max(0.65, Math.min(2.0, state.queueCount / 3));
    const transferMultiplier = Math.max(0.75, Math.min(1.6, state.transferMs / 1));

    const target =
      state.baseJitterSec * modeMultiplier * queueMultiplier * transferMultiplier +
      runtimeJitterBoostSec;

    return Math.max(state.minJitterSec, Math.min(state.maxJitterSec, Number(target.toFixed(3))));
  }

  function pushJitterToEngine(sec) {
    if (typeof window.setBrowserJitterPreset === 'function') {
      try {
        window.setBrowserJitterPreset(sec);
      } catch (_) {}
    }
  }

  // --------------------------------------------------
  // STATUS HOOK BROWSER → CHANNEL 3
  // --------------------------------------------------

  function hasNativeBridge() {
    return Boolean(
      window.AndroidBridge && typeof window.AndroidBridge.openBrowser === 'function'
    );
  }

  function renderBrowserHookStatus(effectiveSec = computeEffectiveJitterSec()) {
    const el = $('#audioHookBrowserVal');
    if (!el) return;

    const bufferMs = Math.round(effectiveSec * 1000);
    const age = pcm.lastOkAt ? Date.now() - pcm.lastOkAt : Infinity;

    let text;
    if (age < 2000) {
      text = `PCM aktif → Channel 3 · ${bufferMs} ms · ${state.bufferMode} · underrun ${underrunCount}`;
    } else if (pcm.consecutiveFail > 0) {
      text = 'PCM masuk, tetapi engine mixer belum berjalan. Ketuk layar sekali.';
    } else if (!hasNativeBridge()) {
      text = 'Hook browser hanya tersedia di aplikasi Android';
    } else {
      text = `Menunggu audio browser · putar video di panel atas (${bufferMs} ms)`;
    }
    el.textContent = text;
  }

  // --------------------------------------------------
  // MONITOR ALIRAN PCM (membungkus pushBrowserPcm milik app.js)
  // --------------------------------------------------

  function recoverMixerAudio() {
    if (typeof window.resumeAudioEngine === 'function') {
      try {
        window.resumeAudioEngine();
      } catch (_) {}
    }
    if (typeof window.refreshAudioOutputRoute === 'function') {
      Promise.resolve(window.refreshAudioOutputRoute()).catch(() => {});
    }
  }

  function installPcmMonitor() {
    const original = window.pushBrowserPcm;
    if (typeof original !== 'function') return false;
    if (original.__sigMonitored) return true;

    const wrapped = async function (...args) {
      let ok = false;
      try {
        ok = Boolean(await original.apply(this, args));
      } catch (_) {
        ok = false;
      }

      const now = Date.now();
      pcm.total += 1;
      pcm.rate = Number(args[1]) || pcm.rate;
      pcm.channels = Number(args[2]) || pcm.channels;

      if (ok) {
        pcm.ok += 1;
        pcm.consecutiveFail = 0;
        pcm.lastOkAt = now;
      } else {
        pcm.fail += 1;
        pcm.consecutiveFail += 1;
        if (pcm.consecutiveFail >= 3 && now - pcm.lastRecoverAt > 2000) {
          pcm.lastRecoverAt = now;
          recoverMixerAudio();
        }
      }
      return ok;
    };

    wrapped.__sigMonitored = true;
    window.pushBrowserPcm = wrapped;
    return true;
  }

  // --------------------------------------------------
  // KIRIM KONFIGURASI KE MIXER & ANDROID
  // --------------------------------------------------

  function applyToMixerEngine(triggerRouteRefresh = false) {
    const effectiveSec = computeEffectiveJitterSec();

    pushJitterToEngine(effectiveSec);

    if (window.AndroidBridge && typeof window.AndroidBridge.setAudioOutputPath === 'function') {
      try {
        window.AndroidBridge.setAudioOutputPath(state.outputPath);
      } catch (_) {}
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.setAudioBufferConfig === 'function') {
      try {
        const bufferSizeLabel = `${Math.round(effectiveSec * 1000)}ms`;
        window.AndroidBridge.setAudioBufferConfig(
          bufferSizeLabel,
          Number(state.transferMs),
          Math.round(Number(state.queueCount)),
          String(state.bufferMode),
          String(state.cpuPriority)
        );
      } catch (_) {}
    }

    updateDialogReadouts(effectiveSec);
    saveConfig(state);

    if (triggerRouteRefresh && typeof window.refreshAudioOutputRoute === 'function') {
      Promise.resolve(window.refreshAudioOutputRoute()).catch(() => {});
    }
  }

  function updateDialogReadouts(effectiveSec = computeEffectiveJitterSec()) {
    const bufferMs = (effectiveSec * 1000).toFixed(1);
    const totalQueueMs = (state.transferMs * state.queueCount).toFixed(1);

    const bufferReadout = $('#audioBufferReadout');
    if (bufferReadout) {
      bufferReadout.textContent =
        `Split Browser CH3: ${bufferMs} ms (${state.bufferMode}) · Antrean: ${state.transferMs} ms × ${state.queueCount} (${totalQueueMs} ms) · Jalur: ${state.outputPath.toUpperCase()}`;
    }

    const growReadout = $('#audioGrowReadout');
    if (growReadout) {
      growReadout.textContent =
        `Aktif sekarang: jitter browser ${bufferMs} ms · auto-grow ${state.growAfterDropout ? 'ON' : 'OFF'} · antrean mic ${state.micQueue}`;
    }

    const cpuDesc = $('#audioCpuPriorityDesc');
    if (cpuDesc) {
      cpuDesc.textContent = `Mode ${state.cpuPriority} aktif · Sinkron dengan buffer browser ${bufferMs} ms`;
    }

    const routeEl = $('#audioRouteReadout');
    if (routeEl) {
      routeEl.textContent = `${state.outputPath}, ${state.bufferMode}`;
    }

    renderBrowserHookStatus(effectiveSec);
  }

  function syncControlsFromState() {
    const setActiveInGroup = (selector, attrName, currentValue) => {
      $$(selector).forEach(btn => {
        const val = btn.dataset[attrName];
        btn.classList.toggle('active', String(val) === String(currentValue));
      });
    };

    setActiveInGroup('#audioTransferLengthGroup .seg-btn', 'transferMs', state.transferMs);
    setActiveInGroup('#audioQueueGroup .seg-btn', 'queue', state.queueCount);
    setActiveInGroup('#audioCpuPriorityGroup .seg-btn', 'cpuPriority', state.cpuPriority);
    setActiveInGroup('#audioBufferModeGroup .seg-btn', 'bufferMode', state.bufferMode);
    setActiveInGroup('#audioMicQueueGroup .seg-btn', 'micQueue', state.micQueue);
    setActiveInGroup('#audioOutputPathGroup .seg-btn', 'outputPath', state.outputPath);

    const growToggle = $('#audioGrowAfterDropoutToggle');
    if (growToggle) {
      growToggle.checked = Boolean(state.growAfterDropout);
    }

    updateDialogReadouts();
  }

  function bindSegmentedControls() {
    $$('#audioTransferLengthGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const parsed = Number(btn.dataset.transferMs);
        if (!Number.isFinite(parsed) || parsed <= 0) return;
        state.transferMs = parsed;
        runtimeJitterBoostSec = 0;
        syncControlsFromState();
        applyToMixerEngine(false);
      });
    });

    $$('#audioQueueGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const parsed = Math.round(Number(btn.dataset.queue));
        if (!Number.isFinite(parsed) || parsed <= 0) return;
        state.queueCount = parsed;
        runtimeJitterBoostSec = 0;
        syncControlsFromState();
        applyToMixerEngine(false);
      });
    });

    $$('#audioCpuPriorityGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.cpuPriority) return;
        state.cpuPriority = btn.dataset.cpuPriority;
        syncControlsFromState();
        applyToMixerEngine(false);
      });
    });

    $$('#audioBufferModeGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.bufferMode) return;
        state.bufferMode = btn.dataset.bufferMode;
        runtimeJitterBoostSec = 0;
        syncControlsFromState();
        applyToMixerEngine(false);
      });
    });

    $$('#audioMicQueueGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.micQueue) return;
        state.micQueue = normalizeMicQueue(btn.dataset.micQueue);
        syncControlsFromState();
        applyToMixerEngine(false);
      });
    });

    $$('#audioOutputPathGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.outputPath) return;
        state.outputPath = btn.dataset.outputPath;
        syncControlsFromState();
        applyToMixerEngine(true);
      });
    });

    $('#audioGrowAfterDropoutToggle')?.addEventListener('change', e => {
      state.growAfterDropout = Boolean(e.target.checked);
      if (!state.growAfterDropout) {
        runtimeJitterBoostSec = 0;
      }
      syncControlsFromState();
      applyToMixerEngine(false);
    });

    $('.top-tab[data-tab="audio"]')?.addEventListener('click', () => {
      installPcmMonitor();
      syncControlsFromState();
      applyToMixerEngine(false);
    });

    $('#applyAudioButton')?.addEventListener('click', () => {
      applyToMixerEngine(true);
    });
  }

  // --------------------------------------------------
  // VISIBILITAS MIXER (selaras dengan tombol Hide/Show di app.js)
  // --------------------------------------------------

  function syncNativeMixerVisibility(visible) {
    const wantVisible = Boolean(visible);
    const shell = $('.app-shell');
    const isHidden = shell ? shell.classList.contains(MIXER_HIDDEN_CLASS) : false;

    // Memakai tombol dock yang sama dengan app.js supaya panel pintasan
    // dan ikon Hide/Show ikut sinkron.
    if (shell && isHidden === wantVisible) {
      const toggle = $('#dockHideToggleBtn');
      if (toggle) {
        toggle.click();
      } else {
        shell.classList.toggle(MIXER_HIDDEN_CLASS, !wantVisible);
      }
    }

    mixerVisible = wantVisible;

    if (window.AndroidBridge && typeof window.AndroidBridge.setMixerVisible === 'function') {
      try {
        window.AndroidBridge.setMixerVisible(mixerVisible);
      } catch (_) {}
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.keepBrowserMediaAlive === 'function') {
      try {
        window.AndroidBridge.keepBrowserMediaAlive(keepBrowserAlive || !mixerVisible);
      } catch (_) {}
    }
  }

  function bindLifecycleAudioGuard() {
    // Resume audio saat aplikasi kembali sudah ditangani app.js
    // (visibilitychange + pointerdown). Di sini hanya menjaga media browser.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') return;
      if (
        keepBrowserAlive &&
        window.AndroidBridge &&
        typeof window.AndroidBridge.keepBrowserMediaAlive === 'function'
      ) {
        try {
          window.AndroidBridge.keepBrowserMediaAlive(true);
        } catch (_) {}
      }
    });
  }

  // --------------------------------------------------
  // API PUBLIK
  // --------------------------------------------------

  window.BrowserAudioController = {
    getConfig() {
      return {
        ...state,
        micQueueMultiplier: getMicQueueMultiplier(state.micQueue),
        effectiveJitterSec: computeEffectiveJitterSec(),
        mixerVisible,
        keepBrowserAlive
      };
    },

    getStatus() {
      return {
        pcmActive: pcm.lastOkAt > 0 && Date.now() - pcm.lastOkAt < 2000,
        pcmChunks: pcm.ok,
        pcmFailed: pcm.fail,
        sampleRate: pcm.rate,
        channels: pcm.channels,
        underruns: underrunCount,
        effectiveJitterSec: computeEffectiveJitterSec(),
        runtimeBoostSec: runtimeJitterBoostSec
      };
    },

    getEffectiveJitterSec() {
      return computeEffectiveJitterSec();
    },

    getMicQueueMultiplier() {
      return getMicQueueMultiplier(state.micQueue);
    },

    setKeepBrowserAlive(enabled) {
      keepBrowserAlive = Boolean(enabled);
      if (window.AndroidBridge && typeof window.AndroidBridge.keepBrowserMediaAlive === 'function') {
        try {
          window.AndroidBridge.keepBrowserMediaAlive(keepBrowserAlive);
        } catch (_) {}
      }
      return keepBrowserAlive;
    },

    setMixerVisible(visible) {
      syncNativeMixerVisibility(visible);
      return mixerVisible;
    },

    // Dipanggil dari settings.js saat preset jitter diganti,
    // agar hanya ada satu pemilik nilai jitter.
    setBaseJitter(sec) {
      const v = Number(sec);
      if (!Number.isFinite(v) || v <= 0) return computeEffectiveJitterSec();
      state.baseJitterSec = clampNumber(v, DEFAULT_CONFIG.baseJitterSec, state.minJitterSec, state.maxJitterSec);
      runtimeJitterBoostSec = 0;
      syncControlsFromState();
      applyToMixerEngine(false);
      return computeEffectiveJitterSec();
    },

    configure(nextCfg = {}) {
      if (!nextCfg || typeof nextCfg !== 'object') return this.getConfig();
      if (typeof nextCfg.bufferMode === 'string' && VALID_BUFFER_MODES.includes(nextCfg.bufferMode)) {
        state.bufferMode = nextCfg.bufferMode;
      }
      if (typeof nextCfg.micQueue === 'string') {
        state.micQueue = normalizeMicQueue(nextCfg.micQueue);
      }
      if (typeof nextCfg.jitterSec === 'number' && Number.isFinite(nextCfg.jitterSec)) {
        state.baseJitterSec = clampNumber(
          nextCfg.jitterSec,
          state.baseJitterSec,
          state.minJitterSec,
          state.maxJitterSec
        );
      }
      syncControlsFromState();
      applyToMixerEngine(false);
      return this.getConfig();
    },

    // Dipanggil app.js (pushBrowserPcm) saat buffer PCM kosong padahal stream masih berjalan.
    onStreamUnderrun() {
      underrunCount += 1;
      lastUnderrunAt = Date.now();

      if (state.growAfterDropout) {
        runtimeJitterBoostSec = Math.min(
          MAX_RUNTIME_BOOST_SEC,
          Number((runtimeJitterBoostSec + UNDERRUN_STEP_SEC).toFixed(3))
        );
      }

      const nextEffective = computeEffectiveJitterSec();
      pushJitterToEngine(nextEffective);
      updateDialogReadouts(nextEffective);
      return nextEffective;
    },

    resetToDefaults() {
      Object.assign(state, DEFAULT_CONFIG);
      runtimeJitterBoostSec = 0;
      underrunCount = 0;
      syncControlsFromState();
      applyToMixerEngine(true);
    }
  };

  // --------------------------------------------------
  // INISIALISASI
  // --------------------------------------------------

  function init() {
    installPcmMonitor();
    syncControlsFromState();
    bindSegmentedControls();
    bindLifecycleAudioGuard();
    applyToMixerEngine(false);

    // Jembatan Android bisa terpasang beberapa saat setelah halaman dimuat.
    window.addEventListener('load', () => {
      installPcmMonitor();
      applyToMixerEngine(false);
    }, { once: true });
    setTimeout(() => {
      installPcmMonitor();
      applyToMixerEngine(false);
    }, 1500);

    // Jitter turun perlahan kalau sudah stabil selama 30 detik.
    setInterval(() => {
      if (runtimeJitterBoostSec <= 0) return;
      if (Date.now() - lastUnderrunAt < 30000) return;
      runtimeJitterBoostSec = Math.max(0, Number((runtimeJitterBoostSec - 0.02).toFixed(3)));
      const next = computeEffectiveJitterSec();
      pushJitterToEngine(next);
      updateDialogReadouts(next);
    }, 10000);

    // Status hook di dialog Audio diperbarui saat dialog terbuka.
    setInterval(() => {
      const dlg = $('#audioDialog');
      if (dlg && dlg.open) renderBrowserHookStatus();
    }, 700);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

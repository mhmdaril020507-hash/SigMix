(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const STORAGE_KEY = 'sigitalll_browser_audio_config_v1';
  const VALID_MIC_QUEUES = ['auto', '0.25', '0.5', '1/4', '1/2', '1', '2', '4'];
  const VALID_BUFFER_MODES = ['stable', 'balanced', 'fast', 'fastest'];
  const MIXER_LOWERED_CLASS = 'mixer-lowered';
  const DOUBLE_TAP_DELAY_MS = 260;

  const DEFAULT_CONFIG = {
    transferMs: 1,
    queueCount: 3,
    cpuPriority: 'max',
    bufferMode: 'balanced',
    micQueue: 'auto',
    growAfterDropout: true,
    outputPath: 'media',
    baseJitterSec: 0.25,
    maxJitterSec: 0.85,
    minJitterSec: 0.04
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
      'auto': 1
    };
    return map[normalized] ?? 1;
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw);

      const minJitter = clampNumber(
        parsed.minJitterSec,
        DEFAULT_CONFIG.minJitterSec,
        0.01,
        0.5
      );
      const maxJitter = clampNumber(
        parsed.maxJitterSec,
        DEFAULT_CONFIG.maxJitterSec,
        Math.max(0.1, minJitter + 0.05),
        2.0
      );

      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        transferMs: clampNumber(parsed.transferMs, DEFAULT_CONFIG.transferMs, 0.5, 100),
        queueCount: clampNumber(parsed.queueCount, DEFAULT_CONFIG.queueCount, 1, 32),
        cpuPriority: typeof parsed.cpuPriority === 'string' ? parsed.cpuPriority : DEFAULT_CONFIG.cpuPriority,
        bufferMode: VALID_BUFFER_MODES.includes(parsed.bufferMode)
          ? parsed.bufferMode
          : DEFAULT_CONFIG.bufferMode,
        micQueue: normalizeMicQueue(parsed.micQueue),
        outputPath: typeof parsed.outputPath === 'string' ? parsed.outputPath : DEFAULT_CONFIG.outputPath,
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
  let shouldKeepYoutubePlaying = false;
  let keepAliveIntervalId = null;

  function findYoutubeElements() {
    const iframes = $$('iframe[src*="youtube.com"], iframe[src*="youtu.be"], iframe[id*="youtube"], iframe[id*="yt"]');
    const videos = $$('video, audio');
    return { iframes, videos };
  }

  function postCommandToYoutubeIframe(iframe, funcName, args = []) {
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: funcName,
          args
        }),
        '*'
      );
    } catch (_) {}
  }

  function ensureKeepAliveInterval() {
    if (keepAliveIntervalId !== null) return;
    keepAliveIntervalId = setInterval(() => {
      if (shouldKeepYoutubePlaying) {
        keepYoutubeAliveInBackground();
      }
    }, 1500);
  }

  function keepYoutubeAliveInBackground() {
    const { iframes, videos } = findYoutubeElements();

    iframes.forEach(frame => {
      if (frame.style.display === 'none') {
        frame.style.display = 'block';
      }
      if (frame.style.visibility === 'hidden') {
        frame.style.visibility = 'visible';
      }
      if (shouldKeepYoutubePlaying) {
        postCommandToYoutubeIframe(frame, 'playVideo');
      }
    });

    videos.forEach(media => {
      if (!media.dataset.sigKeepAliveBound) {
        media.dataset.sigKeepAliveBound = '1';
        media.addEventListener(
          'play',
          () => {
            shouldKeepYoutubePlaying = true;
            ensureKeepAliveInterval();
          },
          { passive: true }
        );
        media.addEventListener(
          'playing',
          () => {
            shouldKeepYoutubePlaying = true;
            ensureKeepAliveInterval();
          },
          { passive: true }
        );
      }

      if (shouldKeepYoutubePlaying && media.paused && !media.ended) {
        media.play().catch(() => {});
      }
    });

    if (typeof window.resumeAudioEngine === 'function') {
      try {
        window.resumeAudioEngine();
      } catch (_) {}
    } else if (typeof window.refreshAudioOutputRoute === 'function') {
      window.refreshAudioOutputRoute().catch(() => {});
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.keepBrowserMediaAlive === 'function') {
      try {
        window.AndroidBridge.keepBrowserMediaAlive(Boolean(shouldKeepYoutubePlaying));
      } catch (_) {}
    }
  }

  function setMixerLowered(lowered) {
    const shell = $('.app-shell') || document.body;
    if (!shell) return;
    shell.classList.toggle(MIXER_LOWERED_CLASS, Boolean(lowered));

    if (lowered) {
      keepYoutubeAliveInBackground();
    }
  }

  function isVideoOrOutsideControlArea(target) {
    if (!target || !(target instanceof Element)) return false;
    if (target.closest('.top-tab-bar, dialog, button, input, select, textarea, .channel-strip')) {
      return false;
    }
    return Boolean(
      target.closest('iframe, video, audio, [data-video-area], [data-browser-panel], .browser-panel')
    );
  }

  function bindMixerTapGestures() {
    let singleTapTimer = null;

    document.addEventListener(
      'click',
      event => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const tabBar = target.closest('.top-tab-bar');
        if (tabBar) {
          if (target.closest('.top-tab, .reset-button')) return;

          if (singleTapTimer !== null) {
            clearTimeout(singleTapTimer);
            singleTapTimer = null;
            setMixerLowered(true);
            return;
          }

          singleTapTimer = setTimeout(() => {
            singleTapTimer = null;
            setMixerLowered(false);
          }, DOUBLE_TAP_DELAY_MS);
          return;
        }

        if (isVideoOrOutsideControlArea(target)) {
          setMixerLowered(true);
        }
      },
      { passive: true }
    );
  }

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

  function applyToMixerEngine(triggerRouteRefresh = false) {
    const effectiveSec = computeEffectiveJitterSec();

    if (typeof window.setBrowserJitterPreset === 'function') {
      window.setBrowserJitterPreset(effectiveSec);
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.setAudioOutputPath === 'function') {
      try {
        window.AndroidBridge.setAudioOutputPath(state.outputPath);
      } catch (_) {}
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.setAudioBufferConfig === 'function') {
      try {
        window.AndroidBridge.setAudioBufferConfig(
          JSON.stringify({
            transferMs: state.transferMs,
            queueCount: state.queueCount,
            bufferMode: state.bufferMode,
            micQueue: state.micQueue,
            micQueueMultiplier: getMicQueueMultiplier(state.micQueue),
            cpuPriority: state.cpuPriority,
            outputPath: state.outputPath,
            browserJitterMs: Math.round(effectiveSec * 1000)
          })
        );
      } catch (_) {}
    }

    updateDialogReadouts(effectiveSec);
    saveConfig(state);

    if (triggerRouteRefresh && typeof window.refreshAudioOutputRoute === 'function') {
      window.refreshAudioOutputRoute().catch(() => {});
    }
  }

  function updateDialogReadouts(effectiveSec = computeEffectiveJitterSec()) {
    const bufferMs = (effectiveSec * 1000).toFixed(1);
    const totalQueueMs = (state.transferMs * state.queueCount).toFixed(1);

    const bufferReadout = $('#audioBufferReadout');
    if (bufferReadout) {
      bufferReadout.textContent =
        `Browser CH3: ${bufferMs} ms (${state.bufferMode}) · Antrean: ${state.transferMs} ms × ${state.queueCount} (${totalQueueMs} ms) · Jalur: ${state.outputPath.toUpperCase()}`;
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

    const hookBrowserEl = $('#audioHookBrowserVal');
    if (hookBrowserEl) {
      hookBrowserEl.textContent = `PCM bus → Channel 3 (${bufferMs} ms · ${state.bufferMode})`;
    }

    const routeEl = $('#audioRouteReadout');
    if (routeEl) {
      routeEl.textContent = `${state.outputPath}, ${state.bufferMode}`;
    }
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
        const parsed = Number(btn.dataset.queue);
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
      applyToMixerEngine(false);
    });

    $('.top-tab[data-tab="audio"]')?.addEventListener('click', () => {
      syncControlsFromState();
      applyToMixerEngine(false);
    });

    $('#applyAudioButton')?.addEventListener('click', () => {
      applyToMixerEngine(true);
    });
  }

  function bindBackgroundPlaybackGuard() {
    window.addEventListener(
      'message',
      event => {
        try {
          const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (data && data.event === 'onStateChange' && data.info === 1) {
            shouldKeepYoutubePlaying = true;
            ensureKeepAliveInterval();
          } else if (data && data.event === 'onStateChange' && (data.info === 2 || data.info === 0)) {
            shouldKeepYoutubePlaying = false;
          }
        } catch (_) {}
      },
      { passive: true }
    );

    window.addEventListener(
      'scroll',
      () => {
        keepYoutubeAliveInBackground();
      },
      { passive: true }
    );

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        keepYoutubeAliveInBackground();
      } else if (shouldKeepYoutubePlaying) {
        keepYoutubeAliveInBackground();
      }
    });

    ensureKeepAliveInterval();
  }

  window.BrowserAudioController = {
    getConfig() {
      return {
        ...state,
        micQueueMultiplier: getMicQueueMultiplier(state.micQueue),
        effectiveJitterSec: computeEffectiveJitterSec(),
        keepYoutubePlaying: shouldKeepYoutubePlaying
      };
    },
    getEffectiveJitterSec() {
      return computeEffectiveJitterSec();
    },
    getMicQueueMultiplier() {
      return getMicQueueMultiplier(state.micQueue);
    },
    setKeepYoutubePlaying(enabled) {
      shouldKeepYoutubePlaying = Boolean(enabled);
      if (shouldKeepYoutubePlaying) {
        ensureKeepAliveInterval();
        keepYoutubeAliveInBackground();
      }
      return shouldKeepYoutubePlaying;
    },
    ensureYoutubePlaying() {
      shouldKeepYoutubePlaying = true;
      ensureKeepAliveInterval();
      keepYoutubeAliveInBackground();
    },
    setMixerLowered(lowered) {
      setMixerLowered(lowered);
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
    onStreamUnderrun() {
      const increment = state.growAfterDropout ? 0.06 : 0.015;
      runtimeJitterBoostSec = Math.min(0.4, Number((runtimeJitterBoostSec + increment).toFixed(3)));
      const nextEffective = computeEffectiveJitterSec();
      if (typeof window.setBrowserJitterPreset === 'function') {
        window.setBrowserJitterPreset(nextEffective);
      }
      updateDialogReadouts(nextEffective);
      return nextEffective;
    },
    resetToDefaults() {
      Object.assign(state, DEFAULT_CONFIG);
      runtimeJitterBoostSec = 0;
      syncControlsFromState();
      applyToMixerEngine(true);
    }
  };

  function init() {
    syncControlsFromState();
    bindSegmentedControls();
    bindBackgroundPlaybackGuard();
    bindMixerTapGestures();
    applyToMixerEngine(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

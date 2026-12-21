(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const STORAGE_KEY = 'sigitalll_browser_audio_config_v1';
  const VALID_MIC_QUEUES = ['auto', '0.25', '0.5', '1/4', '1/2', '1', '2', '4'];
  const VALID_BUFFER_MODES = ['stable', 'balanced', 'fast', 'fastest'];
  const MIXER_HIDDEN_CLASS = 'mixer-hidden';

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

  // Jalur Web Audio Channel 3 (Browser) untuk PCM masuk & meter
  let audioCtx = null;
  let ch3InputGain = null;
  let ch3FaderGain = null;
  let ch3Splitter = null;
  let ch3AnalyserL = null;
  let ch3AnalyserR = null;
  let ch3MeterRafId = null;
  let nextPcmPlayTime = 0;
  let ch3Muted = false;
  let ch3FaderLinear = 0.78;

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

  function applyCh3Gain() {
    if (!ch3FaderGain || !audioCtx) return;
    const effective = ch3Muted ? 0 : ch3FaderLinear;
    ch3FaderGain.gain.setTargetAtTime(effective, audioCtx.currentTime, 0.01);
  }

  function readPeakPercent(analyser) {
    if (!analyser) return 0;
    const buf = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const norm = Math.abs((buf[i] - 128) / 128);
      if (norm > peak) peak = norm;
    }
    return Math.min(100, Math.round(peak * 100));
  }

  function startCh3MeterLoop() {
    if (ch3MeterRafId) cancelAnimationFrame(ch3MeterRafId);
    const meterL = $('#meter3L');
    const meterR = $('#meter3R');

    const step = () => {
      if (meterL) meterL.style.height = readPeakPercent(ch3AnalyserL) + '%';
      if (meterR) meterR.style.height = readPeakPercent(ch3AnalyserR) + '%';
      ch3MeterRafId = requestAnimationFrame(step);
    };
    ch3MeterRafId = requestAnimationFrame(step);
  }

  function ensureCh3AudioGraph(sampleRate) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtx) {
      audioCtx = new AudioCtx(sampleRate ? { sampleRate } : undefined);
      ch3InputGain = audioCtx.createGain();
      ch3FaderGain = audioCtx.createGain();
      ch3Splitter = audioCtx.createChannelSplitter(2);
      ch3AnalyserL = audioCtx.createAnalyser();
      ch3AnalyserR = audioCtx.createAnalyser();

      ch3AnalyserL.fftSize = 256;
      ch3AnalyserR.fftSize = 256;

      ch3InputGain.connect(ch3FaderGain);
      ch3FaderGain.connect(audioCtx.destination);

      ch3FaderGain.connect(ch3Splitter);
      ch3Splitter.connect(ch3AnalyserL, 0);
      ch3Splitter.connect(ch3AnalyserR, 1);

      applyCh3Gain();
      startCh3MeterLoop();
    }

    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function base64Pcm16ToInt16(base64Str) {
    const clean = String(base64Str || '').replace(/\s+/g, '');
    const binary = atob(clean);
    const byteLen = binary.length;
    const sampleCount = Math.floor(byteLen / 2);
    const out = new Int16Array(sampleCount);

    for (let i = 0; i < sampleCount; i++) {
      const lo = binary.charCodeAt(i * 2) & 0xff;
      const hi = binary.charCodeAt(i * 2 + 1) & 0xff;
      let val = (hi << 8) | lo;
      if (val >= 0x8000) val -= 0x10000;
      out[i] = val;
    }
    return out;
  }

  window.pushBrowserPcm = function (base64Audio, sampleRate = 48000, channels = 2) {
    if (!base64Audio) return;
    const sr = clampNumber(sampleRate, 48000, 8000, 96000);
    const ch = Number(channels) === 1 ? 1 : 2;

    const ctx = ensureCh3AudioGraph(sr);
    if (!ctx || !ch3InputGain) return;

    let pcm16;
    try {
      pcm16 = base64Pcm16ToInt16(base64Audio);
    } catch (_) {
      return;
    }

    const frames = Math.floor(pcm16.length / ch);
    if (frames <= 0) return;

    const buffer = ctx.createBuffer(ch, frames, sr);
    for (let c = 0; c < ch; c++) {
      const channelData = buffer.getChannelData(c);
      for (let i = 0; i < frames; i++) {
        channelData[i] = pcm16[i * ch + c] / 32768;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ch3InputGain);

    const now = ctx.currentTime;
    const jitterPad = Math.min(0.15, computeEffectiveJitterSec() * 0.25);
    if (nextPcmPlayTime < now + 0.005) {
      nextPcmPlayTime = now + Math.max(0.01, jitterPad);
    }
    src.start(nextPcmPlayTime);
    nextPcmPlayTime += buffer.duration;
  };

  window.softStopBrowserPcm = function () {
    nextPcmPlayTime = audioCtx ? audioCtx.currentTime : 0;
  };

  function syncNativeMixerVisibility(visible) {
    mixerVisible = Boolean(visible);
    const shell = $('.app-shell') || document.body;
    if (shell) {
      shell.classList.toggle(MIXER_HIDDEN_CLASS, !mixerVisible);
    }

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

  function applyToMixerEngine(triggerRouteRefresh = false) {
    const effectiveSec = computeEffectiveJitterSec();

    if (typeof window.setBrowserJitterPreset === 'function') {
      try {
        window.setBrowserJitterPreset(effectiveSec);
      } catch (_) {}
    }

    if (window.AndroidBridge && typeof window.AndroidBridge.setAudioOutputPath === 'function') {
      try {
        window.AndroidBridge.setAudioOutputPath(state.outputPath);
      } catch (_) {}
    }

    // Sesuai tanda tangan Java: setAudioBufferConfig(String bufferSize, float transferMs, int queueCount, String bufferMode, String cpuPriority)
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

    const hookBrowserEl = $('#audioHookBrowserVal');
    if (hookBrowserEl) {
      hookBrowserEl.textContent = `Split Android PCM → Channel 3 (${bufferMs} ms · ${state.bufferMode})`;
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

  function bindCh3Controls() {
    const fader = $('#faderCh3');
    const dbOut = $('#faderDb3');
    const muteBtn = $('#muteCh3');

    if (fader) {
      const updateGainFromFader = () => {
        const val = parseFloat(fader.value);
        ch3FaderLinear = Number.isFinite(val) ? Math.max(0, Math.min(1, val / 100)) : 0.78;
        if (dbOut) {
          if (ch3FaderLinear <= 0.0001) {
            dbOut.textContent = '-∞ dB';
          } else {
            const db = 20 * Math.log10(ch3FaderLinear / 0.78);
            dbOut.textContent = (db >= 0 ? '+' : '') + db.toFixed(1) + ' dB';
          }
        }
        applyCh3Gain();
      };
      fader.addEventListener('input', updateGainFromFader);
      updateGainFromFader();
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        ch3Muted = !ch3Muted;
        muteBtn.classList.toggle('active', ch3Muted);
        applyCh3Gain();
      });
    }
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

  function bindLifecycleAudioGuard() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
        if (typeof window.resumeAudioEngine === 'function') {
          try {
            window.resumeAudioEngine();
          } catch (_) {}
        }
        if (typeof window.refreshAudioOutputRoute === 'function') {
          Promise.resolve(window.refreshAudioOutputRoute()).catch(() => {});
        }
      } else if (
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
        try {
          window.setBrowserJitterPreset(nextEffective);
        } catch (_) {}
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
    bindCh3Controls();
    bindSegmentedControls();
    bindLifecycleAudioGuard();
    applyToMixerEngine(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

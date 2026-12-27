(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const STORAGE_KEY = 'sigitalll_browser_audio_config_v1';
  const VALID_MIC_QUEUES = ['auto', '0.25', '0.5', '1', '2', '4'];
  const VALID_MIC_PRESETS = ['unprocessed', 'voice', 'generic', 'camcorder'];
  const VALID_BUFFER_MODES = ['stable', 'balanced', 'fast', 'fastest'];
  const VALID_OUTPUT_PATHS = ['media', 'game'];

  const DEFAULT_CONFIG = {
    transferMs: 1,
    queueCount: 3,
    cpuPriority: 'max',
    bufferMode: 'stable',
    micQueue: 'auto',
    micPreset: 'unprocessed',
    growAfterDropout: false,
    liveMode: true,
    lightMode: false,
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
    const raw = String(val ?? 'auto').trim();
    const mapped = raw === '1/4' ? '0.25' : raw === '1/2' ? '0.5' : raw;
    return VALID_MIC_QUEUES.includes(mapped) ? mapped : DEFAULT_CONFIG.micQueue;
  }

  function normalizeMicPreset(val) {
    const raw = String(val ?? 'unprocessed').trim().toLowerCase();
    return VALID_MIC_PRESETS.includes(raw) ? raw : DEFAULT_CONFIG.micPreset;
  }

  function getMicQueueMultiplier(micQueueVal = 'auto') {
    const norm = normalizeMicQueue(micQueueVal);
    if (norm === 'auto') return 1;
    const num = Number(norm);
    return Number.isFinite(num) && num > 0 ? num : 1;
  }

  function getPadOrCore() {
    return window.__sigitalllPadCore || window.__sigitalllCore || null;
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
        cpuPriority:
          typeof parsed.cpuPriority === 'string' && parsed.cpuPriority.trim()
            ? parsed.cpuPriority.trim()
            : DEFAULT_CONFIG.cpuPriority,
        bufferMode: VALID_BUFFER_MODES.includes(String(parsed.bufferMode))
          ? String(parsed.bufferMode)
          : DEFAULT_CONFIG.bufferMode,
        micQueue: normalizeMicQueue(parsed.micQueue),
        micPreset: normalizeMicPreset(parsed.micPreset),
        outputPath: VALID_OUTPUT_PATHS.includes(String(parsed.outputPath))
          ? String(parsed.outputPath)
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
            : DEFAULT_CONFIG.growAfterDropout,
        liveMode:
          typeof parsed.liveMode === 'boolean'
            ? parsed.liveMode
            : DEFAULT_CONFIG.liveMode,
        lightMode:
          typeof parsed.lightMode === 'boolean'
            ? parsed.lightMode
            : DEFAULT_CONFIG.lightMode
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
  let isCalibrating = false;
  let isTestingLatency = false;
  let isSyncingBrowserVol = false;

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

  function syncModesToCore() {
    const core = getPadOrCore();
    if (core && typeof core.applyAudioModesFromController === 'function') {
      try {
        core.applyAudioModesFromController();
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

    if (window.AndroidBridge && typeof window.AndroidBridge.setAudioBufferConfig === 'function') {
      try {
        const payload = {
          transferMs: state.transferMs,
          queueCount: state.queueCount,
          bufferMode: state.bufferMode,
          micQueue: state.micQueue,
          micQueueMultiplier: getMicQueueMultiplier(state.micQueue),
          micPreset: state.micPreset,
          cpuPriority: state.cpuPriority,
          growAfterDropout: state.growAfterDropout,
          liveMode: state.liveMode,
          lightMode: state.lightMode,
          outputPath: state.outputPath,
          browserJitterMs: Math.round(effectiveSec * 1000)
        };
        if (window.AndroidBridge.setAudioBufferConfig.length >= 5) {
          window.AndroidBridge.setAudioBufferConfig(
            state.micQueue,
            state.transferMs,
            state.queueCount,
            state.bufferMode,
            state.cpuPriority
          );
        } else {
          window.AndroidBridge.setAudioBufferConfig(JSON.stringify(payload));
        }
      } catch (_) {}
    }

    updateDialogReadouts(effectiveSec);
    saveConfig(state);

    if (triggerRouteRefresh && typeof window.refreshAudioOutputRoute === 'function') {
      Promise.resolve(window.refreshAudioOutputRoute()).catch(() => {});
    }
  }

  function syncAudioStatusGrid() {
    const diag = getPadOrCore()?.getAudioDiagnostics?.();
    if (!diag) return;

    const setText = (sel, val) => {
      const el = $(sel);
      if (el && val !== undefined && val !== null) {
        el.textContent = String(val);
      }
    };

    setText('#audioSampleRateVal', `${diag.sampleRate} Hz`);
    setText('#audioInputChVal', `${diag.inputChannels} ch`);
    setText('#audioBurstVal', `${diag.burstFrames} fr`);
    setText('#audioBufferFramesVal', `${diag.bufferFrames} fr (${diag.bufferMs} ms)`);
    setText('#audioDropoutsVal', String(diag.dropouts));
    setText('#audioLatencyVal', `${diag.latencyMs} ms`);
    setText('#audioEngineAppVal', diag.engineAppMs);
    setText('#audioMmapVal', diag.mmapStatus);
    setText('#audioLoadPerPartVal', diag.loadSummary);
    setText('#audioDirectUsbStatusVal', diag.usbStatus);
    setText('#audioCpuStatusVal', diag.cpuStatus);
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
        `Aktif sekarang: jitter browser ${bufferMs} ms · auto-grow ${state.growAfterDropout ? 'ON' : 'OFF'} · antrean mic ${state.micQueue} · preset ${state.micPreset}`;
    }

    const cpuDesc = $('#audioCpuPriorityDesc');
    if (cpuDesc) {
      cpuDesc.textContent =
        `Mode ${state.cpuPriority} aktif · Live ${state.liveMode ? 'ON' : 'OFF'} · Light ${state.lightMode ? 'ON' : 'OFF'}`;
    }

    const hookBrowserEl = $('#audioHookBrowserVal');
    if (hookBrowserEl) {
      hookBrowserEl.textContent = `PCM bus → Channel 3 (${bufferMs} ms · ${state.bufferMode})`;
    }

    const routeEl = $('#audioRouteReadout');
    if (routeEl) {
      routeEl.textContent = `${state.outputPath}, ${state.bufferMode}`;
    }

    syncAudioStatusGrid();
  }

  function formatBrowserSliderDb(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 'Browser -∞ dB';
    const db = (20 * Math.log10(n / 78)).toFixed(1);
    const sign = Number(db) > 0 ? '+' : '';
    return `Browser ${sign}${db} dB`;
  }

  function syncBrowserSliderFromCh3() {
    if (isSyncingBrowserVol) return;
    isSyncingBrowserVol = true;
    try {
      const browserSlider = $('#audioBrowserVolumeSlider');
      const browserDbReadout = $('#audioBrowserVolumeReadout');
      const ch3Fader = $('#faderCh3') || $('.channel-fader[data-channel="3"]');
      if (!browserSlider) return;

      if (ch3Fader && String(browserSlider.value) !== String(ch3Fader.value)) {
        browserSlider.value = String(ch3Fader.value);
      }
      if (browserDbReadout) {
        browserDbReadout.textContent = formatBrowserSliderDb(browserSlider.value);
      }
    } finally {
      isSyncingBrowserVol = false;
    }
  }

  window.onNativeBrowserVolume = window.syncChannel3FromBrowserVolume = function (vol) {
    const clamped = clampNumber(vol, 0, 0, 1);
    const sliderVal = Math.round(clamped * 78);
    const browserSlider = $('#audioBrowserVolumeSlider');
    const browserDbReadout = $('#audioBrowserVolumeReadout');
    const ch3Fader = $('#faderCh3') || $('.channel-fader[data-channel="3"]');
    const core = getPadOrCore();

    isSyncingBrowserVol = true;
    try {
      if (browserSlider) browserSlider.value = String(sliderVal);
      if (browserDbReadout) browserDbReadout.textContent = formatBrowserSliderDb(sliderVal);
      if (ch3Fader) {
        ch3Fader.value = String(sliderVal);
        ch3Fader.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (core?.applyLevel) {
        core.applyLevel(3, sliderVal);
      }
    } finally {
      isSyncingBrowserVol = false;
    }
  };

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
    setActiveInGroup('#audioMicPresetGroup .seg-btn', 'micPreset', state.micPreset);
    setActiveInGroup('#audioOutputPathGroup .seg-btn', 'outputPath', state.outputPath);

    const growToggle = $('#audioGrowAfterDropoutToggle');
    if (growToggle) {
      growToggle.checked = Boolean(state.growAfterDropout);
    }

    const liveToggle = $('#audioLiveModeToggle');
    if (liveToggle) {
      liveToggle.checked = Boolean(state.liveMode);
    }

    const lightToggle = $('#audioLightModeToggle');
    if (lightToggle) {
      lightToggle.checked = Boolean(state.lightMode);
    }

    syncBrowserSliderFromCh3();
    updateDialogReadouts();
  }

  function findCalibrationStartButton() {
    return (
      $('#runCalibrationButton') ||
      $('#startAutoCalibrateBtn') ||
      $('#autoCalibrateStart') ||
      $('[data-action="start-calibration"]') ||
      null
    );
  }

  function setCalibrationStatus(text, isError = false) {
    const el =
      $('#audioCalibStatus') ||
      $('#autoCalibrateStatus') ||
      $('#calibrationStatus') ||
      $('[data-calibration-status]');
    if (!el) return;
    el.textContent = text;
    el.style.color = isError ? '#ff6b6b' : '';
  }

  async function ensureAudioContextReady() {
    const core = getPadOrCore();
    let ctx = core?.getContext?.();

    if (!ctx || ctx.state === 'closed') {
      if (typeof core?.startAudio === 'function') {
        await core.startAudio().catch(() => {});
        ctx = core.getContext?.();
      } else {
        const startBtn = $('#audioStart');
        if (startBtn) {
          startBtn.click();
          for (let i = 0; i < 10; i++) {
            await new Promise(r => setTimeout(r, 50));
            ctx = getPadOrCore()?.getContext?.();
            if (ctx && ctx.state !== 'closed') break;
          }
        }
      }
    }

    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    return ctx;
  }

  async function startAutoCalibration(durationMs = 2500) {
    if (isCalibrating) return;
    isCalibrating = true;

    const btn = findCalibrationStartButton();
    if (btn) btn.disabled = true;

    let rafId = null;
    setCalibrationStatus('Mengukur stabilitas aliran audio & noise lantai…', false);

    try {
      const core = getPadOrCore();
      const ctx = await ensureAudioContextReady();

      if (!ctx) {
        setCalibrationStatus('Audio engine belum aktif.', true);
        return;
      }

      const ch1 = core?.channels?.get?.(1) || core?.channels?.get?.(2);
      const analyser = ch1?.gateAnalyser || ch1?.left;

      if (!analyser) {
        setCalibrationStatus('Analyser channel tidak ditemukan.', true);
        return;
      }

      const buf = new Float32Array(analyser.fftSize);
      let sumRms = 0;
      let samples = 0;
      const t0 = performance.now();

      await new Promise(resolve => {
        function step(now) {
          if (!isCalibrating) {
            resolve();
            return;
          }
          analyser.getFloatTimeDomainData(buf);
          let sq = 0;
          for (let i = 0; i < buf.length; i++) {
            sq += buf[i] * buf[i];
          }
          sumRms += Math.sqrt(sq / buf.length);
          samples += 1;

          const elapsed = now - t0;
          const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
          setCalibrationStatus(`Kalibrasi berjalan (${pct}%)…`, false);

          if (elapsed < durationMs) {
            rafId = requestAnimationFrame(step);
          } else {
            resolve();
          }
        }
        rafId = requestAnimationFrame(step);
      });

      const avgRms = samples > 0 ? sumRms / samples : 0;
      const suggestedJitterSec =
        runtimeJitterBoostSec > 0.08
          ? Math.min(state.maxJitterSec, Number((computeEffectiveJitterSec() + 0.04).toFixed(3)))
          : state.baseJitterSec;

      window.BrowserAudioController.configure({
        jitterSec: suggestedJitterSec
      });

      setCalibrationStatus(
        `Selesai · RMS: ${avgRms.toFixed(4)} · Jitter: ${(computeEffectiveJitterSec() * 1000).toFixed(1)} ms`,
        false
      );
    } catch (err) {
      console.error(err);
      setCalibrationStatus('Kalibrasi gagal.', true);
    } finally {
      if (rafId !== null) cancelAnimationFrame(rafId);
      isCalibrating = false;
      if (btn) btn.disabled = false;
    }
  }

  function setLatencyTestStatus(text, isError = false) {
    const el = $('#audioLatencyTestStatus');
    if (!el) return;
    el.textContent = text;
    el.style.color = isError ? '#ff6b6b' : '';
  }

  async function runRoundTripLatencyTest() {
    if (isTestingLatency) return;
    isTestingLatency = true;

    const btn = $('#runLatencyTestButton');
    if (btn) btn.disabled = true;

    setLatencyTestStatus('Menyiapkan audio engine & mengirim 4 pulsa tick…', false);

    try {
      const ctx = await ensureAudioContextReady();

      if (!ctx) {
        setLatencyTestStatus('Audio engine belum aktif.', true);
        return;
      }

      const outputTarget = ctx.destination;
      const probeGain = ctx.createGain();
      probeGain.gain.setValueAtTime(0.002, ctx.currentTime);
      probeGain.connect(outputTarget);

      const pulseCount = 4;
      const stepSec = 0.14;
      const pulseDurSec = 0.03;

      const perfStart = performance.now();
      const ctxStart = ctx.currentTime;

      for (let i = 0; i < pulseCount; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1200, ctxStart + i * stepSec);

        const tOn = ctxStart + i * stepSec;
        const tOff = tOn + pulseDurSec;

        gain.gain.setValueAtTime(0.0001, tOn);
        gain.gain.exponentialRampToValueAtTime(0.05, tOn + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, tOff);

        osc.connect(gain);
        gain.connect(probeGain);

        osc.start(tOn);
        osc.stop(tOff + 0.01);
      }

      const totalScheduleMs = (pulseCount - 1) * stepSec * 1000 + pulseDurSec * 1000;
      await new Promise(resolve => setTimeout(resolve, Math.round(totalScheduleMs + 140)));

      try {
        probeGain.disconnect();
      } catch (_) {}

      const elapsedMs = performance.now() - perfStart;
      const baseLatMs = Math.max(0, (ctx.baseLatency || 0) * 1000);
      const outLatMs = Math.max(0, (ctx.outputLatency || 0) * 1000);
      const jitterMs = computeEffectiveJitterSec() * 1000;

      const measuredDeltaMs = Math.max(1, elapsedMs - totalScheduleMs);
      const roundTripMs = Math.max(
        2,
        Math.round(measuredDeltaMs + baseLatMs + outLatMs)
      );

      const latValEl = $('#audioLatencyVal');
      if (latValEl) {
        latValEl.textContent = `${roundTripMs} ms`;
      }

      setLatencyTestStatus(
        `Selesai · Round-trip: ${roundTripMs} ms (base ${baseLatMs.toFixed(1)} ms · jitter CH3 ${jitterMs.toFixed(1)} ms)`,
        false
      );
    } catch (err) {
      console.error('Latency test error:', err);
      setLatencyTestStatus('Uji latency gagal dijalankan.', true);
    } finally {
      isTestingLatency = false;
      if (btn) btn.disabled = false;
    }
  }

  function bindSegmentedControls() {
    $$('#audioTransferLengthGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const parsed = Number(btn.dataset.transferMs);
        if (!Number.isFinite(parsed) || parsed <= 0) return;
        state.transferMs = clampNumber(parsed, DEFAULT_CONFIG.transferMs, 0.5, 100);
        runtimeJitterBoostSec = 0;
        syncControlsFromState();
        applyToMixerEngine(false);
      });
    });

    $$('#audioQueueGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const parsed = Number(btn.dataset.queue);
        if (!Number.isFinite(parsed) || parsed <= 0) return;
        state.queueCount = clampNumber(parsed, DEFAULT_CONFIG.queueCount, 1, 32);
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

    $$('#audioMicPresetGroup .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.micPreset) return;
        state.micPreset = normalizeMicPreset(btn.dataset.micPreset);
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

    $('#audioLiveModeToggle')?.addEventListener('change', e => {
      state.liveMode = Boolean(e.target.checked);
      if (state.liveMode && runtimeJitterBoostSec > 0.04) {
        runtimeJitterBoostSec = 0.04;
      }
      syncControlsFromState();
      applyToMixerEngine(false);
      syncModesToCore();
    });

    $('#audioLightModeToggle')?.addEventListener('change', e => {
      state.lightMode = Boolean(e.target.checked);
      syncControlsFromState();
      applyToMixerEngine(false);
      syncModesToCore();
    });

    const browserSlider = $('#audioBrowserVolumeSlider');
    const browserDbReadout = $('#audioBrowserVolumeReadout');
    const ch3Fader = $('#faderCh3') || $('.channel-fader[data-channel="3"]');

    if (browserSlider && browserSlider.dataset.ch3Bound !== '1') {
      browserSlider.dataset.ch3Bound = '1';
      syncBrowserSliderFromCh3();

      browserSlider.addEventListener('input', () => {
        if (isSyncingBrowserVol) return;
        isSyncingBrowserVol = true;
        try {
          const val = Number(browserSlider.value);
          if (browserDbReadout) {
            browserDbReadout.textContent = formatBrowserSliderDb(val);
          }
          const core = getPadOrCore();
          if (ch3Fader && Number(ch3Fader.value) !== val) {
            ch3Fader.value = String(val);
            ch3Fader.dispatchEvent(new Event('input', { bubbles: true }));
          } else if (core?.applyLevel) {
            core.applyLevel(3, val);
          }
        } finally {
          isSyncingBrowserVol = false;
        }
      });
    }

    if (ch3Fader && browserSlider && ch3Fader.dataset.browserSliderBound !== '1') {
      ch3Fader.dataset.browserSliderBound = '1';
      ch3Fader.addEventListener('input', () => {
        syncBrowserSliderFromCh3();
      });
    }

    const calBtn = findCalibrationStartButton();
    if (calBtn && calBtn.dataset.calBound !== '1') {
      calBtn.dataset.calBound = '1';
      calBtn.addEventListener('click', () => {
        startAutoCalibration(2500);
      });
    }

    const latencyBtn = $('#runLatencyTestButton');
    if (latencyBtn && latencyBtn.dataset.latencyBound !== '1') {
      latencyBtn.dataset.latencyBound = '1';
      latencyBtn.addEventListener('click', () => {
        runRoundTripLatencyTest();
      });
    }

    $('.top-tab[data-tab="audio"]')?.addEventListener('click', () => {
      syncControlsFromState();
      applyToMixerEngine(false);
    });

    $('#applyAudioButton')?.addEventListener('click', () => {
      applyToMixerEngine(true);
      syncModesToCore();
    });
  }

  window.BrowserAudioController = {
    getConfig() {
      return {
        ...state,
        micQueueMultiplier: getMicQueueMultiplier(state.micQueue),
        effectiveJitterSec: computeEffectiveJitterSec()
      };
    },
    getEffectiveJitterSec() {
      return computeEffectiveJitterSec();
    },
    getMicQueueMultiplier() {
      return getMicQueueMultiplier(state.micQueue);
    },
    getMicPreset() {
      return state.micPreset;
    },
    configure(nextCfg = {}) {
      if (!nextCfg || typeof nextCfg !== 'object') return this.getConfig();
      if (typeof nextCfg.transferMs === 'number' && Number.isFinite(nextCfg.transferMs)) {
        state.transferMs = clampNumber(nextCfg.transferMs, state.transferMs, 0.5, 100);
      }
      if (typeof nextCfg.queueCount === 'number' && Number.isFinite(nextCfg.queueCount)) {
        state.queueCount = clampNumber(nextCfg.queueCount, state.queueCount, 1, 32);
      }
      if (typeof nextCfg.cpuPriority === 'string' && nextCfg.cpuPriority.trim()) {
        state.cpuPriority = nextCfg.cpuPriority.trim();
      }
      if (typeof nextCfg.bufferMode === 'string' && VALID_BUFFER_MODES.includes(nextCfg.bufferMode)) {
        state.bufferMode = nextCfg.bufferMode;
      }
      if (typeof nextCfg.micQueue === 'string') {
        state.micQueue = normalizeMicQueue(nextCfg.micQueue);
      }
      if (typeof nextCfg.micPreset === 'string') {
        state.micPreset = normalizeMicPreset(nextCfg.micPreset);
      }
      if (typeof nextCfg.outputPath === 'string' && VALID_OUTPUT_PATHS.includes(nextCfg.outputPath)) {
        state.outputPath = nextCfg.outputPath;
      }
      if (typeof nextCfg.growAfterDropout === 'boolean') {
        state.growAfterDropout = nextCfg.growAfterDropout;
        if (!state.growAfterDropout) runtimeJitterBoostSec = 0;
      }
      if (typeof nextCfg.liveMode === 'boolean') {
        state.liveMode = nextCfg.liveMode;
      }
      if (typeof nextCfg.lightMode === 'boolean') {
        state.lightMode = nextCfg.lightMode;
      }
      if (typeof nextCfg.minJitterSec === 'number' && Number.isFinite(nextCfg.minJitterSec)) {
        state.minJitterSec = clampNumber(nextCfg.minJitterSec, state.minJitterSec, 0.01, 0.5);
      }
      if (typeof nextCfg.maxJitterSec === 'number' && Number.isFinite(nextCfg.maxJitterSec)) {
        state.maxJitterSec = clampNumber(
          nextCfg.maxJitterSec,
          state.maxJitterSec,
          Math.max(0.1, state.minJitterSec + 0.05),
          2.0
        );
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
      syncModesToCore();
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
      syncModesToCore();
      return nextEffective;
    },
    resetToDefaults() {
      Object.assign(state, { ...DEFAULT_CONFIG });
      runtimeJitterBoostSec = 0;
      syncControlsFromState();
      applyToMixerEngine(true);
      syncModesToCore();
    }
  };

  function init() {
    syncControlsFromState();
    bindSegmentedControls();
    applyToMixerEngine(false);
    syncModesToCore();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  const toast = $('#toast');
  const channels = new Map();
  const activeChannelIds = [1, 2, 3, 4, 6, 11];
  const micChannelIds = [1, 2, 11];
  const MAX_INSERT_SLOTS = 6;

  const defaults = {
    1: { level: 78, effects: { echo: 0, reverb: 0, harm: 0, chorus: 0 } },
    2: { level: 78, effects: { echo: 0, reverb: 0, harm: 0, chorus: 0 } },
    3: { level: 78, inserts: { trans: false, eq: false, wide: false, duck: false } },
    4: { level: 78, inserts: { trans: false, eq: false, wide: false, duck: false } },
    6: { level: 78 },
    11: { level: 78 },
    5: { level: 82 }
  };

  const SETTINGS_STORAGE_KEY = 'sigitalll_mixer_settings_v1';
  const BROWSER_CONFIG_STORAGE_KEY = 'sigitalll_browser_audio_config_v1';
  const BOTTOM_LABEL_STORAGE_KEY = 'sigitalll_channel_bottom_labels_v1';
  const VALID_MIC_QUEUES = ['auto', '0.25', '0.5', '1/4', '1/2', '1', '2', '4'];
  const VALID_BUFFER_MODES = ['stable', 'balanced', 'fast', 'fastest'];
  const MIXER_HIDDEN_CLASS = 'mixer-hidden';

  const DEFAULT_BROWSER_CONFIG = {
    transferMs: 8,
    queueCount: 6,
    cpuPriority: 'max',
    bufferMode: 'balanced',
    micQueue: 'auto',
    micPreset: 'unprocessed',
    growAfterDropout: true,
    outputPath: 'media',
    baseJitterSec: 0.35,
    maxJitterSec: 1.0,
    minJitterSec: 0.08,
    lightMode: false,
    liveMode: false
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
    return VALID_MIC_QUEUES.includes(clean) ? clean : DEFAULT_BROWSER_CONFIG.micQueue;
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

  function loadBrowserConfig() {
    try {
      const raw = localStorage.getItem(BROWSER_CONFIG_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_BROWSER_CONFIG };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ...DEFAULT_BROWSER_CONFIG };
      }

      const minJitter = clampNumber(
        parsed.minJitterSec,
        DEFAULT_BROWSER_CONFIG.minJitterSec,
        0.01,
        0.5
      );
      const maxJitter = clampNumber(
        parsed.maxJitterSec,
        DEFAULT_BROWSER_CONFIG.maxJitterSec,
        Math.max(0.1, minJitter + 0.05),
        2.0
      );

      return {
        ...DEFAULT_BROWSER_CONFIG,
        ...parsed,
        transferMs: clampNumber(parsed.transferMs, DEFAULT_BROWSER_CONFIG.transferMs, 0.5, 100),
        queueCount: Math.round(clampNumber(parsed.queueCount, DEFAULT_BROWSER_CONFIG.queueCount, 1, 32)),
        cpuPriority:
          typeof parsed.cpuPriority === 'string' && parsed.cpuPriority.trim()
            ? parsed.cpuPriority.trim()
            : DEFAULT_BROWSER_CONFIG.cpuPriority,
        bufferMode: VALID_BUFFER_MODES.includes(parsed.bufferMode)
          ? parsed.bufferMode
          : DEFAULT_BROWSER_CONFIG.bufferMode,
        micQueue: normalizeMicQueue(parsed.micQueue),
        micPreset:
          typeof parsed.micPreset === 'string' && parsed.micPreset.trim()
            ? parsed.micPreset.trim()
            : DEFAULT_BROWSER_CONFIG.micPreset,
        outputPath:
          typeof parsed.outputPath === 'string' && parsed.outputPath.trim()
            ? parsed.outputPath.trim()
            : DEFAULT_BROWSER_CONFIG.outputPath,
        minJitterSec: minJitter,
        maxJitterSec: maxJitter,
        baseJitterSec: clampNumber(
          parsed.baseJitterSec,
          DEFAULT_BROWSER_CONFIG.baseJitterSec,
          minJitter,
          maxJitter
        ),
        growAfterDropout:
          typeof parsed.growAfterDropout === 'boolean'
            ? parsed.growAfterDropout
            : DEFAULT_BROWSER_CONFIG.growAfterDropout,
        lightMode: Boolean(parsed.lightMode),
        liveMode: Boolean(parsed.liveMode)
      };
    } catch (_) {
      return { ...DEFAULT_BROWSER_CONFIG };
    }
  }

  function saveBrowserConfig(cfg) {
    try {
      localStorage.setItem(BROWSER_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  const browserState = loadBrowserConfig();
  let runtimeJitterBoostSec = 0;

  let mixerVisible = true;
  let mixerPageHidden = false;
  let keepBrowserAlive = false;

  function computeEffectiveJitterSec() {
    const modeMultiplier =
      {
        stable: 1.25,
        balanced: 1.0,
        fast: 0.78,
        fastest: 0.62
      }[browserState.bufferMode] ?? 1.0;

    const queueMultiplier = Math.max(0.75, Math.min(1.6, browserState.queueCount / 6));
    const transferMultiplier = Math.max(0.85, Math.min(1.25, browserState.transferMs / 8));

    const target =
      browserState.baseJitterSec * modeMultiplier * queueMultiplier * transferMultiplier +
      runtimeJitterBoostSec;

    return Math.max(
      browserState.minJitterSec,
      Math.min(browserState.maxJitterSec, Number(target.toFixed(3)))
    );
  }

  function readSavedMixerSettings() {
    try {
      if (window.__sigitalllMixerSettings && typeof window.__sigitalllMixerSettings === 'object') {
        return window.__sigitalllMixerSettings;
      }
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function writeSavedMixerSettings(partial) {
    try {
      const merged = {
        ...readSavedMixerSettings(),
        ...partial
      };
      window.__sigitalllMixerSettings = merged;
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch (_) {}
  }

  const initialMixerSettings = readSavedMixerSettings();

  const usbState = {
    directUsb: initialMixerSettings.directUsb !== undefined ? Boolean(initialMixerSettings.directUsb) : true,
    connected: false,
    deviceId: '',
    preferredDeviceId: String(initialMixerSettings.preferredDeviceId || ''),
    sampleRateOverride: ['auto', '44100', '48000'].includes(String(initialMixerSettings.sampleRateOverride || 'auto'))
      ? String(initialMixerSettings.sampleRateOverride || 'auto')
      : 'auto',
    label: 'Belum ada interface USB',
    devices: [],
    stream: null,
    sourceNode: null,
    splitterNode: null,
    bufferSamples: [64, 128, 256, 512].includes(Number(initialMixerSettings.bufferSamples))
      ? Number(initialMixerSettings.bufferSamples)
      : 128,
    autoBuffer: Boolean(initialMixerSettings.autoBuffer),
    dropouts: 0,
    refreshTimer: 0
  };

  let context = null;
  let masterGain = null;
  let masterSplitter = null;
  let masterL = null;
  let masterR = null;

  let meterAnimationRunning = false;
  let lastMeterFrameTime = 0;

  let playerSource = null;
  let playerBoundEl = null;
  let playerUrl = null;
  let toastTimer = 0;

  let padBuffer = null;
  let padActiveSource = null;
  let padUrl = null;
  let padRafId = 0;

  let browserInputGain = null;
  let browserSourceLevel = 1.17;
  let browserPcmNextTime = 0;
  let browserPcmActive = false;
  let browserPcmSources = [];
  let lastBrowserPcmPushAt = 0;
  let browserPcmPushCount = 0;
  let lastBrowserPcmInfo = null;
  const pendingBrowserPcmQueue = [];
  let lastUnderrunBoostAt = 0;

  let isSyncingCh3Browser = false;
  let shortcutKeyOffset = 0;

  let browserPcmJitterTarget = Math.max(
    0.04,
    Math.min(
      0.85,
      Number(initialMixerSettings.jitterPreset ?? computeEffectiveJitterSec())
    )
  );
  let mixerAutoResumeEnabled = initialMixerSettings.autoResume !== false;

  function getActiveMicQueueMultiplier() {
    return getMicQueueMultiplier(browserState.micQueue);
  }

  window.setBrowserJitterPreset = function (seconds) {
    const val = Number(seconds);
    if (!Number.isFinite(val) || val <= 0) return;
    browserPcmJitterTarget = Math.max(0.01, Math.min(1.0, val));
    writeSavedMixerSettings({ jitterPreset: browserPcmJitterTarget });
  };

  window.setMixerAutoResume = function (enabled) {
    mixerAutoResumeEnabled = Boolean(enabled);
    writeSavedMixerSettings({ autoResume: mixerAutoResumeEnabled });
  };

  let currentDuckDepth = 0;

  const meterScratchBuffer = new Float32Array(256);
  const gateScratchBuffer = new Float32Array(256);

  function getAndroidBridge() {
    return window.AndroidBridge || null;
  }

  function callAndroidBridge(methodNames, ...args) {
    const bridge = getAndroidBridge();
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

  function notifyAndroidMixerVisibility(isVisible) {
    callAndroidBridge(
      ['setMixerVisible', 'onMixerVisibilityChanged', 'setMixerDrawerVisible'],
      Boolean(isVisible)
    );
  }

  function notifyAndroidKeepBrowserAlive(keepAlive) {
    callAndroidBridge('keepBrowserMediaAlive', Boolean(keepAlive));
  }

  function applyMixerVisibilityState(nextVisible, { syncNative = true } = {}) {
    const isVisible = Boolean(nextVisible);
    mixerVisible = isVisible;
    mixerPageHidden = !isVisible;

    const shell = $('.app-shell') || document.body;
    const panel = $('#quickShortcutPanel');
    const hideBtn = $('#dockHideToggleBtn');
    const hideIcon = $('#dockHideIcon');
    const hideLabel = $('#dockHideLabel');

    if (shell) {
      shell.classList.toggle(MIXER_HIDDEN_CLASS, mixerPageHidden);
    }

    if (panel) {
      panel.hidden = false;
      if (!mixerPageHidden) {
        panel.classList.remove('is-open');
      }
    }

    if (hideBtn) {
      hideBtn.setAttribute('aria-expanded', String(mixerVisible));
    }

    if (hideIcon) {
      hideIcon.textContent = mixerPageHidden ? '▲' : '▼';
    }

    if (hideLabel) {
      hideLabel.textContent = mixerPageHidden ? 'Show' : 'Hide';
    }

    if (syncNative) {
      notifyAndroidMixerVisibility(mixerVisible);
      notifyAndroidKeepBrowserAlive(keepBrowserAlive || mixerPageHidden);
    }

    syncShortcutPanelState();
  }

  function setMixerHiddenState(hidden) {
    applyMixerVisibilityState(!Boolean(hidden), { syncNative: true });
  }

  function updateBrowserDialogReadouts(effectiveSec = computeEffectiveJitterSec()) {
    const bufferMs = (effectiveSec * 1000).toFixed(1);
    const totalQueueMs = (browserState.transferMs * browserState.queueCount).toFixed(1);

    const bufferReadout = $('#audioBufferReadout');
    if (bufferReadout && bufferReadout.closest('#audioBufferModeGroup')) {
      bufferReadout.textContent =
        `Split Browser CH3: ${bufferMs} ms (${browserState.bufferMode}) · Antrean: ${browserState.transferMs} ms × ${browserState.queueCount} (${totalQueueMs} ms) · Jalur: ${browserState.outputPath.toUpperCase()}`;
    }

    const growReadout = $('#audioGrowReadout');
    if (growReadout) {
      growReadout.textContent =
        `Aktif sekarang: jitter browser ${bufferMs} ms · auto-grow ${browserState.growAfterDropout ? 'ON' : 'OFF'} · antrean mic ${browserState.micQueue}`;
    }

    const cpuDesc = $('#audioCpuPriorityDesc');
    if (cpuDesc) {
      cpuDesc.textContent = `Mode ${browserState.cpuPriority} aktif · Sinkron dengan buffer browser ${bufferMs} ms`;
    }

    const hookBrowserEl = $('#audioHookBrowserVal');
    if (hookBrowserEl) {
      hookBrowserEl.textContent = `Split Android PCM → Channel 3 (${bufferMs} ms · ${browserState.bufferMode})`;
    }

    const routeEl = $('#audioRouteReadout');
    if (routeEl) {
      routeEl.textContent = `${browserState.outputPath}, ${browserState.bufferMode}`;
    }
  }

  function syncBrowserControlsFromState() {
    const setActiveInGroup = (selector, attrName, currentValue) => {
      $$(selector).forEach(btn => {
        btn.classList.toggle('active', String(btn.dataset[attrName]) === String(currentValue));
      });
    };

    setActiveInGroup('#audioTransferLengthGroup .seg-btn', 'transferMs', browserState.transferMs);
    setActiveInGroup('#audioQueueGroup .seg-btn', 'queue', browserState.queueCount);
    setActiveInGroup('#audioCpuPriorityGroup .seg-btn', 'cpuPriority', browserState.cpuPriority);
    setActiveInGroup('#audioBufferModeGroup .seg-btn', 'bufferMode', browserState.bufferMode);
    setActiveInGroup('#audioMicQueueGroup .seg-btn', 'micQueue', browserState.micQueue);
    setActiveInGroup('#audioOutputPathGroup .seg-btn', 'outputPath', browserState.outputPath);

    const growToggle = $('#audioGrowAfterDropoutToggle');
    if (growToggle) {
      growToggle.checked = Boolean(browserState.growAfterDropout);
    }

    updateBrowserDialogReadouts();
  }

  function applyBrowserConfigToEngine(triggerRouteRefresh = false) {
    const effectiveSec = computeEffectiveJitterSec();
    browserPcmJitterTarget = effectiveSec;

    if (typeof window.setBrowserJitterPreset === 'function') {
      window.setBrowserJitterPreset(effectiveSec);
    }

    callAndroidBridge('setAudioOutputPath', browserState.outputPath);
    callAndroidBridge(
      'setAudioBufferConfig',
      `${Math.round(effectiveSec * 1000)}ms`,
      Number(browserState.transferMs),
      Math.round(Number(browserState.queueCount)),
      String(browserState.bufferMode),
      String(browserState.cpuPriority)
    );

    updateBrowserDialogReadouts(effectiveSec);
    saveBrowserConfig(browserState);
    syncAudioDialogUI();

    if (triggerRouteRefresh && typeof window.refreshAudioOutputRoute === 'function') {
      Promise.resolve(window.refreshAudioOutputRoute()).catch(() => {});
    }
  }

  window.BrowserAudioController = {
    getConfig() {
      return {
        ...browserState,
        micQueueMultiplier: getMicQueueMultiplier(browserState.micQueue),
        effectiveJitterSec: computeEffectiveJitterSec(),
        mixerVisible,
        keepBrowserAlive
      };
    },
    getEffectiveJitterSec() {
      return computeEffectiveJitterSec();
    },
    getMicQueueMultiplier() {
      return getMicQueueMultiplier(browserState.micQueue);
    },
    setKeepBrowserAlive(enabled) {
      keepBrowserAlive = Boolean(enabled);
      notifyAndroidKeepBrowserAlive(keepBrowserAlive || mixerPageHidden);
      return keepBrowserAlive;
    },
    setMixerVisible(visible) {
      applyMixerVisibilityState(Boolean(visible), { syncNative: true });
      return mixerVisible;
    },
    configure(nextCfg = {}) {
      if (!nextCfg || typeof nextCfg !== 'object') return this.getConfig();
      if (typeof nextCfg.bufferMode === 'string' && VALID_BUFFER_MODES.includes(nextCfg.bufferMode)) {
        browserState.bufferMode = nextCfg.bufferMode;
      }
      if (typeof nextCfg.micQueue === 'string') {
        browserState.micQueue = normalizeMicQueue(nextCfg.micQueue);
      }
      if (typeof nextCfg.jitterSec === 'number' && Number.isFinite(nextCfg.jitterSec)) {
        browserState.baseJitterSec = clampNumber(
          nextCfg.jitterSec,
          browserState.baseJitterSec,
          browserState.minJitterSec,
          browserState.maxJitterSec
        );
      }
      runtimeJitterBoostSec = 0;
      syncBrowserControlsFromState();
      applyBrowserConfigToEngine(false);
      return this.getConfig();
    },
    onStreamUnderrun() {
      const increment = browserState.growAfterDropout ? 0.03 : 0.008;
      runtimeJitterBoostSec = Math.min(0.25, Number((runtimeJitterBoostSec + increment).toFixed(3)));
      const nextEffective = computeEffectiveJitterSec();
      browserPcmJitterTarget = nextEffective;
      writeSavedMixerSettings({ jitterPreset: nextEffective });
      updateBrowserDialogReadouts(nextEffective);
      syncAudioDialogUI();
      return nextEffective;
    },
    resetToDefaults() {
      Object.assign(browserState, DEFAULT_BROWSER_CONFIG);
      runtimeJitterBoostSec = 0;
      syncBrowserControlsFromState();
      applyBrowserConfigToEngine(true);
    }
  };

  function initBrowserControls() {
    syncBrowserControlsFromState();
    applyBrowserConfigToEngine(false);

    const bindGroup = (selector, attr, onSelect) => {
      $$(selector).forEach(btn => {
        if (btn.dataset.ctrlBound === '1') return;
        btn.dataset.ctrlBound = '1';
        btn.addEventListener('click', () => {
          onSelect(btn.dataset[attr]);
          runtimeJitterBoostSec = 0;
          syncBrowserControlsFromState();
          applyBrowserConfigToEngine(attr === 'outputPath');
        });
      });
    };

    bindGroup('#audioTransferLengthGroup .seg-btn', 'transferMs', val => {
      const parsed = Number(val);
      if (Number.isFinite(parsed) && parsed > 0) browserState.transferMs = parsed;
    });

    bindGroup('#audioQueueGroup .seg-btn', 'queue', val => {
      const parsed = Math.round(Number(val));
      if (Number.isFinite(parsed) && parsed > 0) browserState.queueCount = parsed;
    });

    bindGroup('#audioCpuPriorityGroup .seg-btn', 'cpuPriority', val => {
      if (val) browserState.cpuPriority = val;
    });

    bindGroup('#audioBufferModeGroup .seg-btn', 'bufferMode', val => {
      if (val) browserState.bufferMode = val;
    });

    bindGroup('#audioMicQueueGroup .seg-btn', 'micQueue', val => {
      if (val) browserState.micQueue = normalizeMicQueue(val);
    });

    bindGroup('#audioOutputPathGroup .seg-btn', 'outputPath', val => {
      if (val) browserState.outputPath = val;
    });

    const growToggle = $('#audioGrowAfterDropoutToggle');
    if (growToggle && growToggle.dataset.ctrlBound !== '1') {
      growToggle.dataset.ctrlBound = '1';
      growToggle.addEventListener('change', e => {
        browserState.growAfterDropout = Boolean(e.target.checked);
        if (!browserState.growAfterDropout) {
          runtimeJitterBoostSec = 0;
        }
        applyBrowserConfigToEngine(false);
      });
    }
  }

  const channelRoutes = {
    1: '1',
    2: '1'
  };

  let activeInputRoute = '1';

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

  function syncRouteSelectsUI() {
    $$('.input-target-select').forEach((sel, idx) => {
      const ch = getSelectChannelNumber(sel, idx);
      const route = channelRoutes[ch] || '1';
      if (sel.value !== route) {
        sel.value = route;
      }
    });

    activeInputRoute = channelRoutes[1] || '1';
    wireUsbSplitterToChannels();
    syncShortcutPanelState();
    syncAudioDialogUI();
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

  function buildMicInputChain(ctx, inputNode, initialGateGain) {
    const humCut = ctx.createBiquadFilter();
    humCut.type = 'highpass';
    humCut.frequency.value = 80;
    humCut.Q.value = 0.707;

    const hissCut = ctx.createBiquadFilter();
    hissCut.type = 'lowpass';
    hissCut.frequency.value = 14500;
    hissCut.Q.value = 0.707;

    const micGuardComp = ctx.createDynamicsCompressor();
    micGuardComp.threshold.value = -14;
    micGuardComp.knee.value = 8;
    micGuardComp.ratio.value = 4;
    micGuardComp.attack.value = 0.003;
    micGuardComp.release.value = 0.12;

    const gateGain = ctx.createGain();
    gateGain.gain.value = initialGateGain;

    const gateAnalyser = ctx.createAnalyser();
    gateAnalyser.fftSize = 256;
    gateAnalyser.smoothingTimeConstant = 0.2;

    inputNode.connect(humCut);
    humCut.connect(hissCut);
    hissCut.connect(micGuardComp);
    micGuardComp.connect(gateAnalyser);
    micGuardComp.connect(gateGain);

    return { gateGain, gateAnalyser };
  }

  function evaluateGateRms(graph, dtSec, openThreshold = 0.004, closeThreshold = 0.002, holdMs = 240, releaseTc = 0.08) {
    if (!context || !graph?.gateGain || !graph?.gateAnalyser) return;

    const data = graph.gateAnalyser.fftSize === gateScratchBuffer.length
      ? gateScratchBuffer
      : new Float32Array(graph.gateAnalyser.fftSize);
    graph.gateAnalyser.getFloatTimeDomainData(data);

    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      sum += data[i] * data[i];
    }
    const rms = Math.sqrt(sum / data.length);
    const now = performance.now();

    if (rms >= openThreshold) {
      graph.gateOpen = true;
      graph.gateHoldUntil = now + holdMs;
    } else if (rms < closeThreshold && (graph.gateHoldUntil ?? 0) <= now) {
      graph.gateOpen = false;
    }

    const target = graph.gateOpen ? 1.0 : 0.0;
    const tc = graph.gateOpen ? 0.003 : releaseTc;
    const current = graph.gateGain.gain.value;
    const alpha = 1 - Math.exp(-dtSec / tc);
    const next = current + (target - current) * alpha;

    graph.gateGain.gain.setTargetAtTime(next < 0.001 ? 0 : next, context.currentTime, 0.003);
  }

  const ch12Module = {
    ids: [1, 2],

    getTargets(sourceCh = null) {
      if (sourceCh === 1 || sourceCh === 2) {
        return getTargetsForChannel(sourceCh);
      }
      return [...new Set([...getTargetsForChannel(1), ...getTargetsForChannel(2)])];
    },

    wireUsbSplitter(ctx, sourceNode, splitterNode) {
      if (!ctx || !sourceNode) return splitterNode;
      const ch1 = channels.get(1);
      const ch2 = channels.get(2);
      if (!ch1 || !ch2) return splitterNode;

      let splitter = splitterNode;
      if (!splitter) {
        splitter = ctx.createChannelSplitter(2);
        sourceNode.connect(splitter);
      }

      try {
        splitter.disconnect();
      } catch (_) {}

      const t1 = getTargetsForChannel(1);
      const t2 = getTargetsForChannel(2);

      if (t1.includes(1)) splitter.connect(ch1.input, 0);
      if (t1.includes(2)) splitter.connect(ch2.input, 0);
      if (t2.includes(1)) splitter.connect(ch1.input, 1);
      if (t2.includes(2)) splitter.connect(ch2.input, 1);

      return splitter;
    },

    buildGraph(ctx, _number, sum) {
      const input = ctx.createGain();
      const { gateGain, gateAnalyser } = buildMicInputChain(ctx, input, 1.0);

      const insertOut = ctx.createGain();

      const stripHpf = ctx.createBiquadFilter();
      stripHpf.type = 'highpass';
      stripHpf.frequency.value = 90;
      const stripComp = ctx.createDynamicsCompressor();
      stripComp.threshold.value = -20;
      stripComp.knee.value = 10;
      stripComp.ratio.value = 3.5;
      stripComp.attack.value = 0.004;
      stripComp.release.value = 0.14;
      stripHpf.connect(stripComp);

      const tuneFilter = ctx.createBiquadFilter();
      tuneFilter.type = 'peaking';
      tuneFilter.frequency.value = 2800;
      tuneFilter.Q.value = 1.6;
      tuneFilter.gain.value = 3.5;

      const distShaper = ctx.createWaveShaper();
      const distCurve = new Float32Array(2048);
      for (let i = 0; i < distCurve.length; i++) {
        const x = (i * 2) / (distCurve.length - 1) - 1;
        distCurve[i] = Math.tanh(x * 4.5);
      }
      distShaper.curve = distCurve;
      distShaper.oversample = '2x';
      const distTrim = ctx.createGain();
      distTrim.gain.value = 0.65;
      distShaper.connect(distTrim);

      const megaFilter = ctx.createBiquadFilter();
      megaFilter.type = 'bandpass';
      megaFilter.frequency.value = 1400;
      megaFilter.Q.value = 2.4;
      const megaGain = ctx.createGain();
      megaGain.gain.value = 1.8;
      megaFilter.connect(megaGain);

      const tremGain = ctx.createGain();
      tremGain.gain.value = 1.0;
      const tremLfo = ctx.createOscillator();
      const tremDepth = ctx.createGain();
      tremLfo.frequency.value = 5.5;
      tremDepth.gain.value = 0.35;
      tremLfo.connect(tremDepth);
      tremDepth.connect(tremGain.gain);
      tremLfo.start();

      const insertAutoPan = ctx.createStereoPanner();
      const panLfo = ctx.createOscillator();
      const panDepth = ctx.createGain();
      panLfo.frequency.value = 0.6;
      panDepth.gain.value = 0.6;
      panLfo.connect(panDepth);
      panDepth.connect(insertAutoPan.pan);
      panLfo.start();

      const inserts = {
        state: {
          strip: false,
          tune: false,
          dist: false,
          mega: false,
          trem: false,
          pan: false
        },
        nodes: {
          strip: { in: stripHpf, out: stripComp },
          tune: { in: tuneFilter, out: tuneFilter },
          dist: { in: distShaper, out: distTrim },
          mega: { in: megaFilter, out: megaGain },
          trem: { in: tremGain, out: tremGain },
          pan: { in: insertAutoPan, out: insertAutoPan }
        },
        insertOut,
        rebuild() {
          try {
            gateGain.disconnect();
            stripComp.disconnect();
            tuneFilter.disconnect();
            distTrim.disconnect();
            megaGain.disconnect();
            tremGain.disconnect();
            insertAutoPan.disconnect();
          } catch (_) {}

          let cursor = gateGain;
          const order = ['strip', 'tune', 'dist', 'mega', 'trem', 'pan'];
          for (const key of order) {
            if (this.state[key]) {
              cursor.connect(this.nodes[key].in);
              cursor = this.nodes[key].out;
            }
          }
          cursor.connect(insertOut);
        }
      };

      inserts.rebuild();
      insertOut.connect(sum);

      const delay = ctx.createDelay(1.0);
      const feedback = ctx.createGain();
      const echo = ctx.createGain();
      delay.delayTime.value = 0.22;
      feedback.gain.value = 0.22;
      echo.gain.value = 0;
      insertOut.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(echo);
      echo.connect(sum);

      const reverb = ctx.createConvolver();
      const reverbWet = ctx.createGain();
      reverb.buffer = makeImpulse();
      reverbWet.gain.value = 0;
      insertOut.connect(reverb);
      reverb.connect(reverbWet);
      reverbWet.connect(sum);

      const chorusDelay = ctx.createDelay(0.1);
      const chorusWet = ctx.createGain();
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      chorusDelay.delayTime.value = 0.024;
      chorusWet.gain.value = 0;
      lfo.frequency.value = 0.75;
      depth.gain.value = 0.007;
      lfo.connect(depth);
      depth.connect(chorusDelay.delayTime);
      lfo.start();
      insertOut.connect(chorusDelay);
      chorusDelay.connect(chorusWet);
      chorusWet.connect(sum);

      const shaper = ctx.createWaveShaper();
      const harmWet = ctx.createGain();
      const curve = new Float32Array(2048);
      for (let i = 0; i < curve.length; i++) {
        const x = (i * 2) / (curve.length - 1) - 1;
        curve[i] = Math.tanh(x * 2.2);
      }
      shaper.curve = curve;
      shaper.oversample = '2x';
      harmWet.gain.value = 0;
      insertOut.connect(shaper);
      shaper.connect(harmWet);
      harmWet.connect(sum);

      return {
        input,
        gateGain,
        gateAnalyser,
        gateOpen: true,
        inserts,
        oscillators: [tremLfo, panLfo, lfo],
        effects: {
          echo,
          reverb: reverbWet,
          chorus: chorusWet,
          harm: harmWet
        }
      };
    },

    updateGate(graph, dtSec) {
      if (!context || !graph?.gateGain || !graph?.gateAnalyser) return;

      const hasMic = graph.sources.some(item => item.kind === 'mic');
      const hasUsbOnCh12 = usbState.connected && (graph.number === 1 || graph.number === 2);

      if (!hasMic && !hasUsbOnCh12) {
        graph.gateOpen = false;
        graph.gateGain.gain.setTargetAtTime(0, context.currentTime, 0.006);
        return;
      }

      evaluateGateRms(graph, dtSec, 0.004, 0.002, 240, 0.08);
    },

    updateVisualState() {
      this.ids.forEach(ch => {
        const strip = $(`.channel-strip[data-channel="${ch}"]`);
        if (!strip) return;
        strip.classList.toggle('usb-connected', usbState.connected);
        const bottomLabel = $('.channel-bottom-label', strip);
        if (bottomLabel && !bottomLabel.dataset.customBg) {
          bottomLabel.textContent = usbState.connected ? `MIC ${ch} · USB` : `MIC ${ch}`;
        }
      });
    },

    syncUiOnly() {
      for (const n of this.ids) {
        const strip = $(`.channel-strip[data-channel="${n}"]`);
        const fader = $(`.channel-fader[data-channel="${n}"]`);
        const muteBtn = strip ? $('.mix-toggle.mute-toggle', strip) : null;

        if (muteBtn) {
          muteBtn.classList.remove('active');
        }

        const targetLevel = Number(fader?.value || defaults[n]?.level || 78);
        if (fader) {
          fader.value = String(targetLevel);
        }

        const graph = channels.get(n);
        if (graph) {
          graph.mute = false;
          graph.level = targetLevel;
        }

        setFader(n, targetLevel);
      }

      refreshChannelGains();
      masterOutputGain();
      syncShortcutPanelState();
    },

    async autoEnable(enableMicStream = false) {
      this.syncUiOnly();
      await startAudio().catch(() => {});
      refreshChannelGains();
      masterOutputGain();
      syncShortcutPanelState();

      if (enableMicStream) {
        for (const n of this.ids) {
          const graph = channels.get(n);
          const hasMic = graph?.sources?.some(item => item.kind === 'mic');
          if (!hasMic) {
            await connectMic(n).catch(() => {});
          }
        }
      }
    }
  };

  function cleanupChannelOscillators() {
    channels.forEach(graph => {
      if (!Array.isArray(graph?.oscillators)) return;
      graph.oscillators.forEach(osc => {
        try {
          osc.stop();
        } catch (_) {}
        try {
          osc.disconnect();
        } catch (_) {}
      });
      graph.oscillators = [];
    });
  }

  function getRouteMicTargets() {
    const rawTargets = typeof ch12Module?.getTargets === 'function'
      ? ch12Module.getTargets(null)
      : [];
    const validIds = Array.isArray(ch12Module?.ids) ? ch12Module.ids : [1, 2];
    const targets = rawTargets.filter(ch => validIds.includes(ch));
    return targets.length > 0 ? targets : [validIds[0]];
  }

  function notify(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  }

  function dbFor(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return '-∞';
    if (n <= 78) {
      const curved = (n / 78) ** 0.72;
      return (-36 + curved * 36).toFixed(1);
    }
    return `+${(((n - 78) / 22) * 6).toFixed(1)}`;
  }

  function gainFor(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    const db = n <= 78
      ? -36 + ((n / 78) ** 0.72) * 36
      : ((n - 78) / 22) * 6;
    return 10 ** (db / 20);
  }

  function computeCapTopPx(control, cap, ratio) {
    const trackH = control.clientHeight || control.getBoundingClientRect().height || 0;
    const capH = cap.offsetHeight || cap.getBoundingClientRect().height || 34;
    const halfCap = capH / 2;
    const maxTop = Math.max(0, trackH - halfCap);
    const minTop = Math.min(maxTop, halfCap);
    const clampedRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    return maxTop - clampedRatio * Math.max(0, maxTop - minTop);
  }

  function setFader(number, value) {
    const strip = $(`.channel-strip[data-channel="${number}"]`);
    if (!strip) return;

    const faderInput = $('.channel-fader', strip);
    const faderControl = $('.fader-control', strip);
    const cap = $('.fader-cap', strip);
    const dbOut = $('.fader-db', strip);

    const min = faderInput ? Number(faderInput.min ?? 0) : 0;
    const max = faderInput ? Number(faderInput.max ?? 100) : 100;
    const step = faderInput ? Number(faderInput.step ?? 0.5) : 0.5;

    const rawNum = Number(value);
    const safeNum = Number.isFinite(rawNum) ? rawNum : min;
    const clamped = Math.min(max, Math.max(min, safeNum));
    const stepped =
      step > 0
        ? Number((Math.round((clamped - min) / step) * step + min).toFixed(4))
        : clamped;
    const finalVal = Math.min(max, Math.max(min, stepped));
    const span = max - min || 1;
    const ratio = (finalVal - min) / span;
    const pct = ratio * 100;

    if (faderInput) {
      faderInput.value = String(finalVal);
      faderInput.style.setProperty('--fader', String(pct));
    }

    if (faderControl) {
      faderControl.style.setProperty('--fader', String(pct));
    }

    if (cap) {
      cap.style.setProperty('--fader', String(pct));
      if (faderControl) {
        cap.style.top = `${computeCapTopPx(faderControl, cap, ratio)}px`;
        cap.style.bottom = 'auto';
      }
    }

    if (dbOut) {
      dbOut.textContent = `${dbFor(finalVal)} dB`;
    }

    if (number === 3) {
      const dialogSlider = $('#audioBrowserVolumeSlider');
      const dialogReadout = $('#audioBrowserVolumeReadout');
      if (dialogSlider && Number(dialogSlider.value) !== finalVal) {
        dialogSlider.value = String(finalVal);
      }
      if (dialogReadout) {
        dialogReadout.textContent = `Browser ${dbFor(finalVal)} dB`;
      }
    }

    if (number === 5) {
      const masterVal = $('#masterValue');
      if (masterVal) {
        masterVal.innerHTML = `${dbFor(finalVal)} <small>dB</small>`;
      }
    }
  }

  function initCapOnlyFaders() {
    const getTravelPx = (control, cap) => {
      const trackH = control.clientHeight || control.getBoundingClientRect().height || 0;
      const capH = cap.offsetHeight || cap.getBoundingClientRect().height || 34;
      return Math.max(1, trackH - capH);
    };

    const syncVisualCap = (strip, control, slider, cap) => {
      const min = Number(slider.min ?? 0);
      const max = Number(slider.max ?? 100);
      const span = max - min || 100;
      const fallback = defaults[Number(strip.dataset.channel)]?.level ?? 0;
      const rawVal = Number(slider.value);
      const val = Math.max(min, Math.min(max, Number.isFinite(rawVal) ? rawVal : fallback));
      const ratio = (val - min) / span;

      cap.style.top = `${computeCapTopPx(control, cap, ratio)}px`;
      cap.style.bottom = 'auto';
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(entries => {
            for (const entry of entries) {
              const control = entry.target;
              const strip = control.closest('.channel-strip[data-channel]');
              const slider = strip ? $('.channel-fader', strip) : null;
              const cap = strip ? $('.fader-cap', strip) : null;
              if (strip && control && slider && cap) {
                syncVisualCap(strip, control, slider, cap);
              }
            }
          })
        : null;

    $$('.channel-strip[data-channel]').forEach(strip => {
      const number = Number(strip.dataset.channel);
      const control = $('.fader-control', strip);
      const slider = $('.channel-fader', strip);
      const cap = $('.fader-cap', strip);
      if (!control || !slider || !cap || control.dataset.capBound === '1') return;
      control.dataset.capBound = '1';

      if (resizeObserver) resizeObserver.observe(control);

      const min = Number(slider.min ?? 0);
      const max = Number(slider.max ?? 100);
      const span = max - min || 100;

      const initialVal = Number(slider.value || defaults[number]?.level || 0);
      setFader(number, initialVal);
      syncVisualCap(strip, control, slider, cap);

      control.addEventListener('pointerdown', e => {
        if (!cap.contains(e.target)) {
          e.preventDefault();
          e.stopPropagation();
        }
      });

      cap.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();

        try {
          cap.setPointerCapture(e.pointerId);
        } catch (_) {}

        let lastY = e.clientY;
        const startRaw = Number(slider.value);
        let floatVal = Math.max(
          min,
          Math.min(max, Number.isFinite(startRaw) ? startRaw : (defaults[number]?.level ?? 0))
        );

        const onPointerMove = moveEvent => {
          moveEvent.preventDefault();
          const dy = lastY - moveEvent.clientY;
          lastY = moveEvent.clientY;
          const travel = getTravelPx(control, cap);
          floatVal = Math.max(min, Math.min(max, floatVal + (dy / travel) * span));
          const rounded = Math.round(floatVal * 2) / 2;
          slider.value = String(rounded);
          applyLevel(number, rounded, true);
          syncVisualCap(strip, control, slider, cap);
        };

        const onPointerUp = upEvent => {
          try {
            if (cap.hasPointerCapture(upEvent.pointerId)) {
              cap.releasePointerCapture(upEvent.pointerId);
            }
          } catch (_) {}
          cap.removeEventListener('pointermove', onPointerMove);
          cap.removeEventListener('pointerup', onPointerUp);
          cap.removeEventListener('pointercancel', onPointerUp);
          syncVisualCap(strip, control, slider, cap);
          slider.dispatchEvent(new Event('change', { bubbles: true }));
        };

        cap.addEventListener('pointermove', onPointerMove);
        cap.addEventListener('pointerup', onPointerUp);
        cap.addEventListener('pointercancel', onPointerUp);
      });

      const onSliderUpdate = () => {
        const rounded = Math.round(Number(slider.value || 0) * 2) / 2;
        slider.value = String(rounded);
        applyLevel(number, rounded, true);
        syncVisualCap(strip, control, slider, cap);
      };

      slider.addEventListener('input', () => {
        applyLevel(number, slider.value, true);
        syncVisualCap(strip, control, slider, cap);
      });
      slider.addEventListener('change', onSliderUpdate);
    });

    const dialogSlider = $('#audioBrowserVolumeSlider');
    const ch3Slider = $('.channel-fader[data-channel="3"]');
    if (dialogSlider && ch3Slider && dialogSlider.dataset.ch3DialogBound !== '1') {
      dialogSlider.dataset.ch3DialogBound = '1';
      dialogSlider.addEventListener('input', () => {
        ch3Slider.value = String(dialogSlider.value);
        applyLevel(3, dialogSlider.value, true);
        const strip3 = $('.channel-strip[data-channel="3"]');
        const ctrl3 = strip3 ? $('.fader-control', strip3) : null;
        const cap3 = strip3 ? $('.fader-cap', strip3) : null;
        if (strip3 && ctrl3 && cap3) {
          syncVisualCap(strip3, ctrl3, ch3Slider, cap3);
        }
      });
    }
  }

  const defaultBottomLabels = new WeakMap();
  let activeBottomLabelEditor = null;
  let cleanupBottomLabelEditor = null;

  const presetBgColors = ['#2b2f36', '#32363b', '#3a86ff', '#27321d', '#3b3118', '#4a2222'];

  function getEditableLabelKey(el, index) {
    const strip = el.closest('.channel-strip[data-channel]');
    return strip?.dataset.channel ? `ch-${strip.dataset.channel}` : `idx-${index}`;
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

  const MAX_SEND_SCALE = 12;

  function zeroAllChannelEffects(chNum) {
    const chEffects = channels.get(chNum)?.effects;
    if (!chEffects || !context || context.state === 'closed') return;
    Object.values(chEffects).forEach(fxNode => {
      if (fxNode?.gain) {
        fxNode.gain.cancelScheduledValues(context.currentTime);
        fxNode.gain.setTargetAtTime(0, context.currentTime, 0.003);
      }
    });
  }

  function applyEffect(input, explicitValue = null) {
    if (!input) return;

    const control = input.closest('.knob-control') || input.parentElement;
    const rawFx = control?.dataset?.fx || input.dataset.fx || 'none';
    const fxKey = String(rawFx).trim().toLowerCase();
    const prevFxKey = String(input.dataset.activeFxKey || '').trim().toLowerCase();
    const fxSwitched = Boolean(prevFxKey && prevFxKey !== fxKey);

    if (control) control.dataset.fx = fxKey;
    input.dataset.fx = fxKey;

    const panelApply = window.__sigitalllSendPanel?.applyEffect;
    if (typeof panelApply === 'function' && panelApply !== applyEffect) {
      return panelApply(input, fxSwitched ? 0 : explicitValue);
    }

    const n = Number(input.dataset.channel || control?.dataset?.channel);
    if (!ch12Module.ids.includes(n)) return;

    if (fxSwitched) {
      zeroAllChannelEffects(n);
      input.value = '0';
      delete input.dataset.prevFxVal;
    }

    const min = Number(input.min ?? 0);
    const max = Number(input.max ?? MAX_SEND_SCALE);
    const span = max - min || MAX_SEND_SCALE;
    const hasPrev = input.dataset.prevFxVal !== undefined && input.dataset.prevFxVal !== '';
    const prevVal = hasPrev ? Number(input.dataset.prevFxVal) : 0;

    const raw = fxSwitched
      ? 0
      : explicitValue !== null
        ? Number(explicitValue)
        : Number(input.value);

    const clamped =
      fxKey === 'none'
        ? 0
        : Math.max(min, Math.min(max, Math.round(Number.isFinite(raw) ? raw : 0)));

    input.value = String(clamped);
    input.dataset.activeFxKey = fxKey;

    const ratio = fxKey === 'none' ? 0 : Math.max(0, Math.min(1, (clamped - min) / span));
    const pct = Math.round(ratio * 100);
    if (!control) {
      input.dataset.prevFxVal = String(clamped);
      return;
    }

    const knob = $('.knob', control);
    const output = $('output', control);
    const nameEl = $('.knob-name', control);

    if (knob) {
      knob.style.setProperty('--knob-angle', `${-135 + ratio * 270}deg`);
      knob.style.setProperty('--knob-pct', String(pct));
    }

    const isBypassed = control.classList.contains('is-bypassed') || control.dataset.bypassed === 'true';
    const isActive = fxKey !== 'none' && !isBypassed && clamped > 0;
    control.classList.toggle('is-active', isActive);
    nameEl?.classList.toggle('active', isActive);

    if (output) {
      if (fxSwitched || clamped === 0 || fxKey === 'none') {
        output.textContent = '0';
      } else if (isBypassed) {
        output.textContent = 'OFF';
      } else {
        const isDecreasing = Number.isFinite(prevVal) && clamped < prevVal;
        output.textContent = isDecreasing ? '-' : `${clamped}`;
      }
    }

    input.dataset.prevFxVal = String(clamped);

    zeroAllChannelEffects(n);
    if (fxKey !== 'none' && !isBypassed) {
      const node = channels.get(n)?.effects?.[fxKey];
      if (node?.gain && context && context.state !== 'closed') {
        const maximum = { echo: 0.42, reverb: 0.45, chorus: 0.45, harm: 0.5 };
        const targetGain = ratio <= 0 ? 0 : ratio * (maximum[fxKey] ?? 0.42);
        node.gain.cancelScheduledValues(context.currentTime);
        node.gain.setTargetAtTime(targetGain, context.currentTime, 0.003);
      }
    }

    syncShortcutPanelState();
  }

  function applyFxToRoute(fxName, value, sourceCh = null) {
    if (!fxName) return;

    const panelApplyRoute = window.__sigitalllSendPanel?.applyFxToRoute;
    if (typeof panelApplyRoute === 'function' && panelApplyRoute !== applyFxToRoute) {
      return panelApplyRoute(fxName, value, sourceCh);
    }

    const cleanFx = String(fxName).trim().toLowerCase();
    const effectiveVal = cleanFx === 'none' ? 0 : value;
    const chNum = Number(sourceCh);
    const validIds = Array.isArray(ch12Module?.ids) ? ch12Module.ids : [1, 2];

    if (validIds.includes(chNum)) {
      const ownInput =
        $(`input[type="range"][data-channel="${chNum}"][data-fx="${cleanFx}"]`) ||
        $(`.channel-strip[data-channel="${chNum}"] [data-fx="${cleanFx}"]`);
      if (ownInput) applyEffect(ownInput, effectiveVal);
    }

    const targets = validIds.includes(chNum)
      ? getTargetsForChannel(chNum)
      : ch12Module.getTargets(null);

    for (const targetCh of targets) {
      const targetInput =
        $(`input[type="range"][data-channel="${targetCh}"][data-fx="${cleanFx}"]`) ||
        $(`.channel-strip[data-channel="${targetCh}"] [data-fx="${cleanFx}"]`);
      if (targetInput) applyEffect(targetInput, effectiveVal);
    }

    syncShortcutPanelState();
  }

  function isSlotBypassed(slotBtn) {
    return Boolean(slotBtn?.classList.contains('is-bypassed') || slotBtn?.dataset?.bypassed === 'true');
  }

  async function toggleInsertOnRoute(insertKey, forceState = null, sourceCh = null) {
    if (!insertKey) return;
    if (!context) await startAudio();

    const targets = ch12Module.getTargets(sourceCh);
    for (const ch of targets) {
      const slotBtn = $(`.insert-slot[data-channel="${ch}"][data-insert="${insertKey}"]`);
      const graph = channels.get(ch);
      const nextState =
        typeof forceState === 'boolean'
          ? forceState
          : slotBtn
            ? isSlotBypassed(slotBtn) || !slotBtn.classList.contains('active')
            : !Boolean(graph?.inserts?.state?.[insertKey]);

      if (slotBtn) {
        slotBtn.classList.toggle('active', nextState);
        slotBtn.classList.toggle('is-bypassed', !nextState);
        slotBtn.dataset.bypassed = String(!nextState);
        slotBtn.setAttribute('aria-pressed', String(nextState));
      }

      if (graph?.inserts && insertKey in graph.inserts.state) {
        graph.inserts.state[insertKey] = nextState;
        graph.inserts.rebuild();
      }
    }

    syncShortcutPanelState();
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
          const ch = getSelectChannelNumber(target, all.indexOf(target));
          setChannelInputRoute(ch, target.value, false);
        }
      });
    }

    syncRouteSelectsUI();
  }

  function applyBottomLabelStyle(el, nameText, bgColor) {
    if (!el) return;
    const base = defaultBottomLabels.get(el);
    const currentText = el.textContent.trim();
    el.textContent =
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

    const preview = () => applyBottomLabelStyle(el, nameInput.value, selectedBg);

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
      if (e.key === 'Escape') closeBottomLabelEditor();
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

  function initBottomDockAndLabels() {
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

    const dockButtons = $$('.dock-tab-btn:not(#dockHideToggleBtn)');
    dockButtons.forEach(btn => {
      if (btn.dataset.dockBound === '1') return;
      btn.dataset.dockBound = '1';
      btn.addEventListener('click', () => {
        dockButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (btn.dataset.scrollTarget) {
          $(btn.dataset.scrollTarget)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      });
    });

    const editableTargets = $$('.channel-bottom-label');
    const saved = readSavedBottomLabels();

    editableTargets.forEach((el, index) => {
      const key = getEditableLabelKey(el, index);
      if (!defaultBottomLabels.has(el)) {
        defaultBottomLabels.set(el, { text: el.textContent.trim(), bg: 'default' });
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

  function updateKeyResetLabel() {
    const resetBtn = $('#shortcutKeyReset');
    if (resetBtn) {
      resetBtn.innerHTML = `Reset<br><small>${shortcutKeyOffset}</small>`;
    }
  }

  function syncShortcutPanelState() {
    const routeTargets = getRouteMicTargets();

    const badge = $('#shortcutRouteBadge');
    if (badge) {
      badge.textContent = `ROUTE: CH1=${String(channelRoutes[1]).toUpperCase()} · CH2=${String(channelRoutes[2]).toUpperCase()}`;
    }

    $$('[data-shortcut-toggle-mute]').forEach(btn => {
      const ch = Number(btn.dataset.shortcutToggleMute);
      const muteToggle = $(`.mix-toggle.mute-toggle[data-channel="${ch}"]`);
      btn.classList.toggle(
        'active',
        muteToggle ? muteToggle.classList.contains('active') : Boolean(channels.get(ch)?.mute)
      );
    });

    $$('[data-shortcut-insert]').forEach(btn => {
      const [chStr, insKey] = String(btn.dataset.shortcutInsert || '').split(':');
      const ch = Number(chStr);
      const slotBtn = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
      const isSlotActive = slotBtn
        ? slotBtn.classList.contains('active') && !isSlotBypassed(slotBtn)
        : Boolean(channels.get(ch)?.inserts?.state?.[insKey]);
      btn.classList.toggle('active', isSlotActive);
    });

    $$('[data-shortcut-route-insert]').forEach(btn => {
      const insKey = String(btn.dataset.shortcutRouteInsert || '').trim();
      if (!insKey) return;
      const isActive = routeTargets.some(ch => {
        const slotBtn = $(`.insert-slot[data-channel="${ch}"][data-insert="${insKey}"]`);
        return slotBtn
          ? slotBtn.classList.contains('active') && !isSlotBypassed(slotBtn)
          : Boolean(channels.get(ch)?.inserts?.state?.[insKey]);
      });
      btn.classList.toggle('active', isActive);
    });

    $$('[data-shortcut-fx]').forEach(btn => {
      const [chStr, fxKey] = String(btn.dataset.shortcutFx || '').split(':');
      const fxInput = $(`input[type="range"][data-channel="${Number(chStr)}"][data-fx="${fxKey}"]`);
      const ctrl = fxInput?.closest('.knob-control');
      const bypassed = isSlotBypassed(ctrl);
      btn.classList.toggle('active', fxInput ? !bypassed && Number(fxInput.value) > 0 : false);
    });

    $$('[data-shortcut-route-fx]').forEach(btn => {
      const fxKey = String(btn.dataset.shortcutRouteFx || '').trim();
      if (!fxKey) return;
      const isFxOn = routeTargets.some(ch => {
        const inp = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
        const ctrl = inp?.closest('.knob-control');
        const bypassed = isSlotBypassed(ctrl);
        return inp ? !bypassed && Number(inp.value) > 0 : false;
      });
      btn.classList.toggle('active', isFxOn);
    });

    updateKeyResetLabel();
  }

  function initBottomHideToggle() {
    const hideBtn = $('#dockHideToggleBtn');
    if (hideBtn && hideBtn.dataset.hideBound !== '1') {
      hideBtn.dataset.hideBound = '1';
      hideBtn.addEventListener('click', e => {
        e.preventDefault();
        setMixerHiddenState(!mixerPageHidden);
      });
    }

    $$('[data-shortcut-toggle-mute]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const ch = Number(btn.dataset.shortcutToggleMute);
      btn.addEventListener('click', () => {
        const targetMute = $(`.mix-toggle.mute-toggle[data-channel="${ch}"]`);
        if (targetMute) {
          targetMute.click();
        } else if (channels.get(ch)) {
          channels.get(ch).mute = !channels.get(ch).mute;
          refreshChannelGains();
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
          if (!context) await startAudio();
          const graph = channels.get(ch);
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
        const primaryCh = getRouteMicTargets()[0];
        const refSlot = $(`.insert-slot[data-channel="${primaryCh}"][data-insert="${insKey}"]`);
        const currentlyActive = refSlot
          ? refSlot.classList.contains('active') && !isSlotBypassed(refSlot)
          : Boolean(channels.get(primaryCh)?.inserts?.state?.[insKey]);
        await toggleInsertOnRoute(insKey, !currentlyActive, primaryCh);
      });
    });

    $$('[data-shortcut-fx]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const [chStr, fxKey] = String(btn.dataset.shortcutFx || '').split(':');
      btn.addEventListener('click', () => {
        const input = $(`input[type="range"][data-channel="${Number(chStr)}"][data-fx="${fxKey}"]`);
        if (!input) return;
        applyEffect(input, Number(input.value) > 0 ? 0 : 8);
        syncShortcutPanelState();
      });
    });

    $$('[data-shortcut-route-fx]').forEach(btn => {
      if (btn.dataset.shortcutBound === '1') return;
      btn.dataset.shortcutBound = '1';
      const fxKey = String(btn.dataset.shortcutRouteFx || '').trim();
      btn.addEventListener('click', async () => {
        if (!fxKey) return;
        if (!context) await startAudio();
        const isAnyOn = getRouteMicTargets().some(ch => {
          const inp = $(`input[type="range"][data-channel="${ch}"][data-fx="${fxKey}"]`);
          const ctrl = inp?.closest('.knob-control');
          return inp ? !isSlotBypassed(ctrl) && Number(inp.value) > 0 : false;
        });
        applyFxToRoute(fxKey, isAnyOn ? 0 : 8, null);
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
        $$('[data-fx]').forEach(input => applyEffect(input, 0));
        syncShortcutPanelState();
        notify('Semua efek dimatikan.');
      });
    }

    syncShortcutPanelState();
  }

  function masterOutputGain() {
    if (!context || !masterGain) return;

    const strip = $('.channel-strip[data-channel="5"]');
    const graph5 = channels.get(5);
    const muted = strip ? $('.mute-toggle', strip)?.classList.contains('active') : Boolean(graph5?.mute);
    const dimmed = strip ? $('.solo-toggle', strip)?.classList.contains('active') : Boolean(graph5?.solo);
    const level = Number($('.channel-fader[data-channel="5"]')?.value ?? graph5?.level ?? defaults[5].level);
    const gain = muted ? 0 : gainFor(level) * (dimmed ? 0.25 : 1);

    masterGain.gain.cancelScheduledValues(context.currentTime);
    masterGain.gain.setTargetAtTime(gain, context.currentTime, 0.004);
  }

  function makeImpulse() {
    const length = Math.floor(context.sampleRate * 1.4);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.4;
      }
    }
    return buffer;
  }

  function attachBrowserBusToCh3() {
    const ch3 = channels.get(3);
    if (!context || !ch3 || !browserInputGain) return;
    try {
      browserInputGain.disconnect();
    } catch (_) {}
    browserInputGain.gain.cancelScheduledValues(context.currentTime);
    browserInputGain.gain.setTargetAtTime(browserSourceLevel, context.currentTime, 0.004);
    browserInputGain.connect(ch3.input);
  }

  function makeChannel(number) {
    const sum = context.createGain();
    const panner = context.createStereoPanner();
    const splitter = context.createChannelSplitter(2);
    const left = context.createAnalyser();
    const right = context.createAnalyser();

    left.fftSize = right.fftSize = 256;
    left.smoothingTimeConstant = 0.12;
    right.smoothingTimeConstant = 0.12;

    if (number === 1 || number === 2) {
      const ch12 = ch12Module.buildGraph(context, number, sum);
      sum.connect(panner);
      panner.connect(splitter);
      splitter.connect(left, 0);
      splitter.connect(right, 1);
      panner.connect(masterGain);

      return {
        number,
        input: ch12.input,
        sum,
        panner,
        splitter,
        left,
        right,
        sources: [],
        mute: false,
        solo: false,
        level: defaults[number]?.level ?? 78,
        gateGain: ch12.gateGain,
        gateAnalyser: ch12.gateAnalyser,
        gateOpen: ch12.gateOpen,
        inserts: ch12.inserts,
        oscillators: ch12.oscillators,
        effects: ch12.effects
      };
    }

    const input = context.createGain();
    input.connect(sum);

    const graph = {
      number,
      input,
      sum,
      panner,
      splitter,
      left,
      right,
      sources: [],
      mute: false,
      solo: false,
      level: defaults[number]?.level ?? 78,
      effects: {}
    };

    if (micChannelIds.includes(number)) {
      const { gateGain, gateAnalyser } = buildMicInputChain(context, input, 0.0);
      try {
        input.disconnect(sum);
      } catch (_) {}
      gateGain.connect(sum);
      graph.gateGain = gateGain;
      graph.gateAnalyser = gateAnalyser;
      graph.gateOpen = false;
    } else if (number === 3 || number === 4) {
      const insertOut = context.createGain();

      const transShaper = context.createWaveShaper();
      const transCurve = new Float32Array(2048);
      for (let i = 0; i < transCurve.length; i++) {
        const x = (i * 2) / (transCurve.length - 1) - 1;
        transCurve[i] = Math.tanh(x * 1.85) * 1.08;
      }
      transShaper.curve = transCurve;
      transShaper.oversample = '2x';
      const transTrim = context.createGain();
      transTrim.gain.value = 0.94;
      transShaper.connect(transTrim);

      const eqFilter = context.createBiquadFilter();
      eqFilter.type = 'peaking';
      eqFilter.frequency.value = 1850;
      eqFilter.Q.value = 1.25;
      eqFilter.gain.value = 3.0;

      const wideIn = context.createGain();
      const wideSplitter = context.createChannelSplitter(2);
      const wideMerger = context.createChannelMerger(2);
      const wideLeftGain = context.createGain();
      const wideRightDelay = context.createDelay(0.05);
      const wideRightGain = context.createGain();
      const wideOut = context.createGain();

      wideLeftGain.gain.value = 1.0;
      wideRightDelay.delayTime.value = 0.011;
      wideRightGain.gain.value = 1.05;

      const wireWide = () => {
        try {
          wideIn.disconnect();
          wideSplitter.disconnect();
          wideLeftGain.disconnect();
          wideRightDelay.disconnect();
          wideRightGain.disconnect();
          wideMerger.disconnect();
        } catch (_) {}

        wideIn.connect(wideSplitter);
        wideSplitter.connect(wideLeftGain, 0);
        wideSplitter.connect(wideRightDelay, 1);
        wideRightDelay.connect(wideRightGain);

        wideLeftGain.connect(wideMerger, 0, 0);
        wideRightGain.connect(wideMerger, 0, 1);
        wideLeftGain.connect(wideRightDelay);
        wideMerger.connect(wideOut);
      };
      wireWide();

      const duckGain = context.createGain();
      duckGain.gain.value = 1.0;

      graph.inserts = {
        state: {
          trans: Boolean(defaults[number]?.inserts?.trans),
          eq: Boolean(defaults[number]?.inserts?.eq),
          wide: Boolean(defaults[number]?.inserts?.wide),
          duck: Boolean(defaults[number]?.inserts?.duck)
        },
        nodes: {
          trans: { in: transShaper, out: transTrim },
          eq: { in: eqFilter, out: eqFilter },
          wide: { in: wideIn, out: wideOut },
          duck: { in: duckGain, out: duckGain }
        },
        duckGain,
        insertOut,
        rebuild() {
          try {
            input.disconnect();
            transTrim.disconnect();
            eqFilter.disconnect();
            wideOut.disconnect();
            duckGain.disconnect();
          } catch (_) {}

          wireWide();

          let cursor = input;
          for (const key of ['trans', 'eq', 'wide', 'duck']) {
            if (this.state[key]) {
              cursor.connect(this.nodes[key].in);
              cursor = this.nodes[key].out;
            }
          }
          cursor.connect(insertOut);

          if (number === 3 && browserInputGain) {
            attachBrowserBusToCh3();
          }
        }
      };

      try {
        input.disconnect(sum);
      } catch (_) {}
      graph.inserts.rebuild();
      insertOut.connect(sum);
    }

    sum.connect(panner);
    panner.connect(splitter);
    splitter.connect(left, 0);
    splitter.connect(right, 1);
    panner.connect(masterGain);

    return graph;
  }

  function ensurePlayerConnected() {
    const audioPlayerEl = $('#audioPlayer');
    const ch4 = channels.get(4);
    if (!context || !ch4 || !audioPlayerEl) return;

    try {
      audioPlayerEl.loop = false;
      audioPlayerEl.preservesPitch = true;
    } catch (_) {}

    if (!playerSource || playerBoundEl !== audioPlayerEl) {
      try {
        playerSource = context.createMediaElementSource(audioPlayerEl);
        playerBoundEl = audioPlayerEl;
      } catch (_) {}
    }

    if (playerSource) {
      try {
        playerSource.disconnect();
      } catch (_) {}
      playerSource.connect(ch4.input);
    }
  }

  function ensureBrowserBusConnected(forceReconnect = false) {
    const ch3 = channels.get(3);
    if (!context || !ch3) return;

    if (!browserInputGain) {
      browserInputGain = context.createGain();
      browserInputGain.gain.value = browserSourceLevel;
      browserInputGain.connect(ch3.input);
      return;
    }

    browserInputGain.gain.cancelScheduledValues(context.currentTime);
    browserInputGain.gain.setTargetAtTime(browserSourceLevel, context.currentTime, 0.004);
    if (forceReconnect) {
      attachBrowserBusToCh3();
    }
  }

  function reconnectChannelGraph() {
    if (!context || context.state === 'closed') return;

    if (!masterGain) masterGain = context.createGain();
    if (!masterSplitter) masterSplitter = context.createChannelSplitter(2);
    if (!masterL) {
      masterL = context.createAnalyser();
      masterL.fftSize = 256;
      masterL.smoothingTimeConstant = 0.12;
    }
    if (!masterR) {
      masterR = context.createAnalyser();
      masterR.fftSize = 256;
      masterR.smoothingTimeConstant = 0.12;
    }

    try {
      masterGain.disconnect();
      masterSplitter.disconnect();
    } catch (_) {}

    masterGain.connect(masterSplitter);
    masterSplitter.connect(masterL, 0);
    masterSplitter.connect(masterR, 1);
    masterGain.connect(context.destination);

    for (const n of activeChannelIds) {
      const graph = channels.get(n);
      if (!graph) continue;
      try {
        graph.panner.disconnect();
        graph.splitter.disconnect();
      } catch (_) {}
      graph.panner.connect(graph.splitter);
      graph.splitter.connect(graph.left, 0);
      graph.splitter.connect(graph.right, 1);
      graph.panner.connect(masterGain);
    }

    ensureBrowserBusConnected(true);
    ensurePlayerConnected();
  }

  let startAudioPromise = null;

  function resolveLatencyHintFromBuffer() {
    if (usbState.bufferSamples <= 128) return 'interactive';
    if (usbState.bufferSamples >= 512) return 'playback';
    return 'balanced';
  }

  async function startAudio() {
    if (startAudioPromise) return startAudioPromise;

    startAudioPromise = (async () => {
      if (context && context.state !== 'closed') {
        if (context.state === 'suspended') {
          await context.resume().catch(() => {});
        }
        refreshChannelGains();
        masterOutputGain();
        updateEngine();
        syncAudioDialogUI();
        animateMeters();
        flushPendingBrowserPcm();
        return;
      }

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        notify('Browser belum mendukung Web Audio.');
        return;
      }

      try {
        const ctxOptions = { latencyHint: resolveLatencyHintFromBuffer() };
        if (usbState.sampleRateOverride === '44100' || usbState.sampleRateOverride === '48000') {
          ctxOptions.sampleRate = Number(usbState.sampleRateOverride);
        }

        context = new AudioContextClass(ctxOptions);

        context.addEventListener('statechange', () => {
          if (context && context.state === 'suspended' && (usbState.connected || browserPcmActive)) {
            usbState.dropouts += 1;
            syncAudioDialogUI();
          }
          if (context && context.state === 'running') {
            flushPendingBrowserPcm();
          }
          updateEngine();
        });

        masterGain = context.createGain();
        masterSplitter = context.createChannelSplitter(2);
        masterL = context.createAnalyser();
        masterR = context.createAnalyser();
        masterL.fftSize = masterR.fftSize = 256;
        masterL.smoothingTimeConstant = 0.12;
        masterR.smoothingTimeConstant = 0.12;

        cleanupChannelOscillators();
        channels.clear();
        for (const n of activeChannelIds) {
          channels.set(n, makeChannel(n));
        }

        channels.set(5, {
          level: defaults[5].level,
          mute: false,
          solo: false,
          sources: []
        });

        ensureBrowserBusConnected(true);
        ensurePlayerConnected();

        for (const n of activeChannelIds) {
          const graph = channels.get(n);
          const faderInput = $(`.channel-fader[data-channel="${n}"]`);
          const panInput = $(`.channel-strip[data-channel="${n}"] [data-pan], [data-pan="${n}"]`);

          if (graph && faderInput) graph.level = Number(faderInput.value);
          if (graph && panInput) graph.panner.pan.value = Number(panInput.value) / 100;
          if (graph) graph.sum.gain.value = gainFor(graph.level);
        }

        $$('.insert-slot[data-channel][data-insert]').forEach(btn => {
          const chNum = Number(btn.dataset.channel);
          const insKey = btn.dataset.insert;
          const graph = channels.get(chNum);
          if (graph?.inserts && insKey in graph.inserts.state) {
            graph.inserts.state[insKey] = btn.classList.contains('active') && !isSlotBypassed(btn);
          }
        });
        for (const chNum of activeChannelIds) {
          channels.get(chNum)?.inserts?.rebuild();
        }

        reconnectChannelGraph();
        if (usbState.sourceNode) wireUsbSplitterToChannels();
        refreshChannelGains();
        masterOutputGain();
        syncShortcutPanelState();
        syncAudioDialogUI();

        if (context.state === 'suspended') {
          await context.resume().catch(() => {});
        }

        updateEngine();
        animateMeters();
        flushPendingBrowserPcm();
      } catch (error) {
        console.error(error);
        cleanupChannelOscillators();
        if (context) context.close().catch(() => {});
        context = null;
        masterGain = null;
        browserInputGain = null;
        masterSplitter = null;
        masterL = null;
        masterR = null;
        meterAnimationRunning = false;
      }
    })().finally(() => {
      startAudioPromise = null;
    });

    return startAudioPromise;
  }

  window.refreshAudioOutputRoute = async function () {
    if (!context || context.state === 'closed') {
      await startAudio();
      return;
    }
    if (context.state === 'suspended') {
      await context.resume().catch(() => {});
    }
    ensureBrowserBusConnected(true);
    ensurePlayerConnected();
    refreshChannelGains();
    masterOutputGain();
    updateEngine();
    syncAudioDialogUI();
    animateMeters();
    flushPendingBrowserPcm();
  };

  function updateEngine() {
    const active = context?.state === 'running';
    const engineLight = $('#engineLight');
    const engineStatus = $('#engineStatus');
    const audioStart = $('#audioStart');
    const powerLabel = $('#powerLabel');

    engineLight?.classList.toggle('active', Boolean(active || usbState.connected));
    if (engineStatus) {
      engineStatus.textContent = usbState.connected
        ? `USB READY · ${usbState.label.toUpperCase()}`
        : active
          ? 'ENGINE ONLINE'
          : 'ENGINE OFFLINE';
    }
    audioStart?.classList.toggle('running', Boolean(active));
    if (powerLabel) {
      powerLabel.textContent = active ? 'AUDIO ACTIVE' : 'START AUDIO';
    }
  }

  function browserLevelFromChannel3(channelLevel) {
    const pct = Math.max(0, Math.min(100, Number(channelLevel) || 0));
    return pct <= 0 ? 0 : Number(((pct / 100) * 1.5).toFixed(4));
  }

  function channelLevelFromBrowser01(vol01) {
    const v = Math.max(0, Math.min(1, Number(vol01) || 0));
    return v <= 0 ? 0 : Math.round(Math.min(100, v * 100));
  }

  function pushChannel3ToBrowser(channelLevel, notifyNative = true) {
    if (isSyncingCh3Browser) return;
    isSyncingCh3Browser = true;
    try {
      const safeLevel = Math.max(0, Math.min(100, Number(channelLevel) || 0));
      const busGain = browserLevelFromChannel3(safeLevel);
      if (typeof window.setBrowserSourceLevel === 'function') {
        window.setBrowserSourceLevel(busGain);
      } else if (browserInputGain && context && context.state !== 'closed') {
        browserInputGain.gain.cancelScheduledValues(context.currentTime);
        browserInputGain.gain.setTargetAtTime(busGain, context.currentTime, 0.004);
      }
      if (notifyNative) {
        callAndroidBridge(['setBrowserVolume', 'setSplitBrowserVolume'], safeLevel / 100);
      }
    } finally {
      isSyncingCh3Browser = false;
    }
  }

  function applyLevel(number, value, notifyNative = true) {
    const numVal = Number(value);
    const graph = channels.get(number);

    if (graph) graph.level = numVal;
    if (number === 3) pushChannel3ToBrowser(numVal, notifyNative);
    if (number === 5) {
      masterOutputGain();
    } else if (graph && context) {
      refreshChannelGains();
    }

    setFader(number, numVal);
  }

  window.syncChannel3FromBrowserVolume = function (vol01) {
    if (isSyncingCh3Browser) return;
    isSyncingCh3Browser = true;
    try {
      const clamped01 = Math.max(0, Math.min(1, Number(vol01) || 0));
      const nextLevel = typeof channelLevelFromBrowser01 === 'function'
        ? channelLevelFromBrowser01(clamped01)
        : Math.round(clamped01 * 1000) / 10;

      const busGain = nextLevel <= 0 ? 0 : Math.max(0.05, Math.min(1.5, clamped01 * 1.5));
      if (typeof window.setBrowserSourceLevel === 'function') {
        window.setBrowserSourceLevel(busGain);
      }

      const graph = typeof channels !== 'undefined' ? channels.get(3) : null;
      if (graph) {
        graph.level = nextLevel;
      }
      if (typeof context !== 'undefined' && context && context.state !== 'closed') {
        refreshChannelGains();
      }
    } finally {
      isSyncingCh3Browser = false;
    }
  };

  window.onNativeBrowserVolume = function (vol01) {
    window.syncChannel3FromBrowserVolume(vol01);
  };

  function refreshChannelGains() {
    if (typeof context === 'undefined' || !context || context.state === 'closed') return;
    const soloActive = Array.isArray(activeChannelIds)
      ? activeChannelIds.some(n => channels.get(n)?.solo)
      : false;

    for (const n of activeChannelIds) {
      const graph = channels.get(n);
      const strip = $(`.channel-strip[data-channel="${n}"]`);
      if (!graph || !graph.sum || !graph.sum.gain) continue;

      const suppressed = soloActive && !graph.solo;
      const gain = graph.mute || suppressed ? 0 : gainFor(graph.level);

      graph.sum.gain.cancelScheduledValues(context.currentTime);
      graph.sum.gain.setTargetAtTime(gain, context.currentTime, 0.004);
      if (strip) {
        strip.classList.toggle('solo-suppressed', suppressed);
      }
    }
  }

  function disconnectChannelMic(number) {
    const graph = typeof channels !== 'undefined' ? channels.get(number) : null;
    if (!graph || !Array.isArray(graph.sources)) return;

    graph.sources
      .filter(item => item.kind === 'mic')
      .forEach(item => {
        try {
          item.source?.disconnect();
        } catch (_) {}
        item.stream?.getTracks?.().forEach(track => {
          try {
            track.stop();
          } catch (_) {}
        });
      });

    graph.sources = graph.sources.filter(item => item.kind !== 'mic');
  }

  async function connectMic(number) {
    if (!Array.isArray(micChannelIds) || !micChannelIds.includes(number)) return;

    if (typeof callAndroidBridge === 'function') {
      callAndroidBridge('requestMicPermission');
    }
    if (typeof context === 'undefined' || !context) {
      if (typeof startAudio === 'function') await startAudio();
    }
    if (typeof context === 'undefined' || !context) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      if (typeof notify === 'function') notify('Akses mic memerlukan HTTPS atau localhost.');
      return;
    }

    const graph = channels.get(number);
    const button = $(`.source-button[data-channel="${number}"]`);
    const state = $(`#micState${number}`);
    if (!graph || !graph.input) return;

    if (graph.sources.some(item => item.kind === 'mic')) {
      disconnectChannelMic(number);
      button?.classList.remove('connected');
      if (state) state.textContent = 'Microphone disconnected';
      if (typeof notify === 'function') {
        notify(`Microphone dilepas dari Channel ${number === 11 ? 'GUEST' : number}.`);
      }
      return;
    }

    disconnectChannelMic(number);
    if (button) button.disabled = true;
    if (state) state.textContent = 'Meminta izin mic…';

    try {
      const micPreset = (typeof browserState !== 'undefined' && browserState?.micPreset) || 'unprocessed';
      const micQueueMult = typeof getActiveMicQueueMultiplier === 'function' ? getActiveMicQueueMultiplier() : 1;
      const sampleRate = context.sampleRate || 48000;
      const bufferSamples = (typeof usbState !== 'undefined' && Number(usbState?.bufferSamples) > 0)
        ? Number(usbState.bufferSamples)
        : 256;
      const baseMicLatency = bufferSamples / sampleRate;
      const targetMicLatency = Math.max(
        0.004,
        Math.min(0.25, Number((baseMicLatency * micQueueMult).toFixed(4)))
      );

      const presetConstraintsMap = {
        unprocessed: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        voice: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        generic: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
        camcorder: { echoCancellation: false, noiseSuppression: false, autoGainControl: true }
      };

      const audioConstraints = {
        ...(presetConstraintsMap[micPreset] || presetConstraintsMap.unprocessed),
        latency: targetMicLatency
      };

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      } catch (_) {
        const { latency, ...dspOnlyConstraints } = audioConstraints;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: Object.keys(dspOnlyConstraints).length > 0 ? dspOnlyConstraints : true
          });
        } catch (_) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      }

      const source = context.createMediaStreamSource(stream);
      source.connect(graph.input);
      graph.sources.push({ source, stream, kind: 'mic' });

      const track = stream.getAudioTracks()[0];
      if (state) state.textContent = track?.label || 'Microphone connected';
      button?.classList.add('connected');

      track?.addEventListener('ended', () => {
        disconnectChannelMic(number);
        if (state) state.textContent = 'Microphone disconnected';
        button?.classList.remove('connected');
      });

      if (typeof notify === 'function') {
        notify(`Microphone terhubung ke Channel ${number === 11 ? 'GUEST' : number}. Gunakan headset untuk mencegah feedback.`);
      }
    } catch (error) {
      console.error(error);
      disconnectChannelMic(number);
      if (state) {
        state.textContent = error.name === 'NotAllowedError' ? 'Permission denied' : 'No device connected';
      }
      if (typeof notify === 'function') {
        notify(error.name === 'NotAllowedError' ? 'Izin microphone ditolak.' : 'Microphone tidak dapat diakses.');
      }
    } finally {
      if (button) button.disabled = false;
    }
  }

  window.setBrowserSourceLevel = function (value01) {
    const raw = Number(value01);
    const safeLevel = Number.isFinite(raw) ? Math.max(0, Math.min(2.0, raw)) : 1.5;
    browserSourceLevel = safeLevel;

    if (typeof browserInputGain !== 'undefined' && browserInputGain &&
        typeof context !== 'undefined' && context && context.state !== 'closed') {
      browserInputGain.gain.cancelScheduledValues(context.currentTime);
      browserInputGain.gain.setTargetAtTime(safeLevel, context.currentTime, 0.004);
    }
  };

  function decodeBase64Int16(base64Str) {
    const clean = String(base64Str).replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  }

  function resampleChannelLinear(channelSamples, srcRate, dstRate, forcedOutLength = null) {
    if (channelSamples.length === 0) {
      return new Float32Array(forcedOutLength || 0);
    }
    if (srcRate === dstRate && (!forcedOutLength || forcedOutLength === channelSamples.length)) {
      return channelSamples;
    }
    const ratio = srcRate / dstRate;
    const outLength = forcedOutLength || Math.max(1, Math.round(channelSamples.length / ratio));
    const out = new Float32Array(outLength);
    const maxIdx = channelSamples.length - 1;

    for (let i = 0; i < outLength; i++) {
      const srcPos = i * ratio;
      const idx0 = Math.min(maxIdx, Math.floor(srcPos));
      const idx1 = Math.min(maxIdx, idx0 + 1);
      out[i] = channelSamples[idx0] + (channelSamples[idx1] - channelSamples[idx0]) * (srcPos - idx0);
    }

    return out;
  }

  function stopBrowserSourceItem(item) {
    if (!item || !item.source) return;
    try {
      item.source.onended = null;
      item.source.stop();
      item.source.disconnect();
    } catch (_) {}
  }

  function flushPendingBrowserPcm() {
    if (typeof context === 'undefined' || !context || context.state !== 'running') return;
    if (typeof ensureBrowserBusConnected === 'function') ensureBrowserBusConnected(true);
    while (Array.isArray(pendingBrowserPcmQueue) && pendingBrowserPcmQueue.length > 0) {
      const item = pendingBrowserPcmQueue.shift();
      scheduleDecodedPcm(item.samples, item.rate, item.chCount);
    }
  }

  function scheduleDecodedPcm(int16Samples, rate, chCount) {
    if (typeof context === 'undefined' || !context || context.state !== 'running') return false;
    const ch3 = channels.get(3);
    if (!ch3) return false;
    if (!browserInputGain && typeof ensureBrowserBusConnected === 'function') ensureBrowserBusConnected(true);
    if (!browserInputGain) return false;

    const frameCount = Math.floor(int16Samples.length / chCount);
    if (frameCount <= 0) return false;

    const now = context.currentTime;
    browserInputGain.gain.cancelScheduledValues(now);
    browserInputGain.gain.setTargetAtTime(browserSourceLevel, now, 0.004);

    browserPcmSources = browserPcmSources.filter(item => {
      if (item.endTime <= now - 0.02) {
        stopBrowserSourceItem(item);
        return false;
      }
      return true;
    });

    const jitterTarget = typeof browserPcmJitterTarget === 'number' && Number.isFinite(browserPcmJitterTarget)
      ? browserPcmJitterTarget
      : 0.38;
    const maxLeadSec = Math.max(0.25, Math.min(1.2, jitterTarget * 2.0));
    if (browserPcmNextTime > now + maxLeadSec) {
      browserPcmSources.forEach(stopBrowserSourceItem);
      browserPcmSources = [];
      browserPcmNextTime = now + Math.min(0.4, jitterTarget);
    }

    while (browserPcmSources.length > 24) {
      stopBrowserSourceItem(browserPcmSources.shift());
    }

    const targetRate = context.sampleRate;
    const rawChannels = [];
    let sharedOutFrames = null;

    for (let ch = 0; ch < chCount; ch++) {
      const raw = new Float32Array(frameCount);
      for (let i = 0; i < frameCount; i++) {
        raw[i] = Math.max(-1, Math.min(1, (int16Samples[i * chCount + ch] || 0) / 32768));
      }
      const resampled = resampleChannelLinear(raw, rate, targetRate, sharedOutFrames);
      if (sharedOutFrames === null) sharedOutFrames = resampled.length;
      rawChannels.push(resampled);
    }

    const audioBuffer = context.createBuffer(chCount, sharedOutFrames, targetRate);
    for (let ch = 0; ch < chCount; ch++) {
      audioBuffer.getChannelData(ch).set(rawChannels[ch]);
    }

    const source = context.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(browserInputGain);

    let scheduledStart;
    if (browserPcmNextTime <= now + 0.002) {
      const streamWasFlowing =
        browserPcmNextTime > 0 &&
        (now - lastBrowserPcmPushAt) < 0.25 &&
        (now - lastUnderrunBoostAt) > 2.5;

      if (streamWasFlowing) {
        if (typeof usbState !== 'undefined' && usbState) {
          usbState.dropouts = (Number(usbState.dropouts) || 0) + 1;
        }
        lastUnderrunBoostAt = now;
        window.BrowserAudioController?.onStreamUnderrun?.();
      }
      const prebufferSec = Math.min(0.18, Math.max(0.03, jitterTarget * 0.45));
      scheduledStart = now + prebufferSec;
    } else {
      scheduledStart = browserPcmNextTime;
    }

    lastBrowserPcmPushAt = now;
    source.start(scheduledStart);
    const endTime = scheduledStart + audioBuffer.duration;
    browserPcmNextTime = endTime;
    browserPcmActive = true;

    browserPcmSources.push({ source, startTime: scheduledStart, endTime });

    source.onended = () => {
      try {
        source.disconnect();
      } catch (_) {}
      browserPcmSources = browserPcmSources.filter(item => item.source !== source);
      if (browserPcmSources.length === 0 && context && context.currentTime >= browserPcmNextTime - 0.01) {
        browserPcmActive = false;
      }
    };

    return true;
  }

  window.pushBrowserPcm = function (pcmData, sampleRate = 48000, channelCount = 2) {
    if (!pcmData) return false;

    const rate = Number(sampleRate);
    if (!Number.isFinite(rate) || rate < 8000 || rate > 192000) return false;

    const chCount = Math.max(1, Math.min(2, Number(channelCount) || 1));
    let int16Samples = null;

    try {
      if (typeof pcmData === 'string') {
        if (!pcmData.length) return false;
        int16Samples = decodeBase64Int16(pcmData);
      } else if (Array.isArray(pcmData)) {
        int16Samples = Int16Array.from(pcmData);
      } else if (Array.isArray(pcmData?.samples)) {
        int16Samples = Int16Array.from(pcmData.samples);
      }
    } catch (error) {
      console.error('Browser PCM decode error:', error);
      return false;
    }

    if (!int16Samples || int16Samples.length <= 0) return false;

    browserPcmPushCount = (Number(browserPcmPushCount) || 0) + 1;
    lastBrowserPcmInfo = {
      rate,
      chCount,
      samples: int16Samples.length,
      ctxState: context?.state || 'none',
      hasGain: Boolean(browserInputGain),
      browserSourceLevel,
      ch3Gain: channels.get(3)?.sum?.gain?.value ?? null
    };

    if (typeof context === 'undefined' || !context || context.state === 'closed') {
      pendingBrowserPcmQueue.push({ samples: int16Samples, rate, chCount });
      if (pendingBrowserPcmQueue.length > 32) pendingBrowserPcmQueue.shift();
      if (typeof startAudio === 'function') {
        startAudio().then(flushPendingBrowserPcm).catch(() => {});
      }
      return true;
    }

    if (context.state === 'suspended') {
      pendingBrowserPcmQueue.push({ samples: int16Samples, rate, chCount });
      if (pendingBrowserPcmQueue.length > 32) pendingBrowserPcmQueue.shift();
      context.resume().then(flushPendingBrowserPcm).catch(() => {});
      return true;
    }

    if (pendingBrowserPcmQueue.length > 0) flushPendingBrowserPcm();
    return scheduleDecodedPcm(int16Samples, rate, chCount);
  };

  window.stopBrowserPcm = function () {
    if (Array.isArray(pendingBrowserPcmQueue)) pendingBrowserPcmQueue.length = 0;
    if (Array.isArray(browserPcmSources)) {
      browserPcmSources.forEach(stopBrowserSourceItem);
    }
    browserPcmSources = [];
    browserPcmNextTime = 0;
    browserPcmActive = false;
    lastBrowserPcmPushAt = 0;
    return true;
  };

  window.softStopBrowserPcm = function () {
    return window.stopBrowserPcm();
  };

  window.onNativeSplitBrowserChanged = function (stateInfo) {
    if (!stateInfo) return;
    if (typeof stateInfo.volume === 'number' && typeof window.syncChannel3FromBrowserVolume === 'function') {
      window.syncChannel3FromBrowserVolume(stateInfo.volume);
    }
    if (stateInfo.isOpen === false) {
      window.stopBrowserPcm();
    }
  };

  const meterDisplayState = new Map();
  const clipHoldUntil = new Map();

  function analyzeMeter(analyser) {
    if (!analyser) return { level: 0, peak: 0 };

    const data = analyser.fftSize === meterScratchBuffer.length
      ? meterScratchBuffer
      : new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);

    let sum = 0;
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const absSample = Math.abs(data[i]);
      if (absSample > peak) peak = absSample;
      sum += data[i] * data[i];
    }

    const rms = Math.sqrt(sum / data.length);
    if (rms < 0.00002) return { level: 0, peak };

    const db = 20 * Math.log10(Math.min(1, rms));
    const normalized = Math.max(0, Math.min(1, (db + 62) / 62));

    return { level: (normalized ** 1.05) * 100, peak };
  }

  function updateNoiseGate(graph, dtSec) {
    if (!context || !graph?.gateGain || !graph?.gateAnalyser) return;

    if (graph.number === 1 || graph.number === 2) {
      ch12Module.updateGate(graph, dtSec);
      return;
    }

    if (!graph.sources.some(item => item.kind === 'mic')) {
      graph.gateOpen = false;
      graph.gateGain.gain.setTargetAtTime(0, context.currentTime, 0.006);
      return;
    }

    evaluateGateRms(graph, dtSec, 0.004, 0.002, 220, 0.09);
  }

  function stepMeterBallistics(id, targetValue, dtSec) {
    const clampedTarget = Math.max(0, Math.min(100, Number(targetValue) || 0));
    const prev = meterDisplayState.get(id) ?? 0;

    let next;
    if (clampedTarget >= prev) {
      const attackAlpha = 1 - Math.exp(-dtSec / 0.008);
      next = prev + (clampedTarget - prev) * attackAlpha;
      if (clampedTarget - next < 0.5) next = clampedTarget;
    } else {
      const releaseAlpha = 1 - Math.exp(-dtSec / 0.34);
      next = prev + (clampedTarget - prev) * releaseAlpha;
      if (next < 0.05) next = 0;
    }

    meterDisplayState.set(id, next);
    return next;
  }

  function meter(id, value, dtSec = 0.016) {
    const node = document.getElementById(id);
    if (!node) return 0;
    const smoothed = stepMeterBallistics(id, value, dtSec);
    node.style.height = `${smoothed.toFixed(2)}%`;
    return smoothed;
  }

  function setClipState(clipEl, key, isClippingNow, nowMs) {
    if (!clipEl) return;
    if (isClippingNow) clipHoldUntil.set(key, nowMs + 240);
    clipEl.classList.toggle('clipping', (clipHoldUntil.get(key) ?? 0) > nowMs);
  }

  function updateChannelSideClip(channelNumber, side, isClippingNow, nowMs) {
    const strip = $(`.channel-strip[data-channel="${channelNumber}"]`);
    if (!strip) return;
    const tracks = $$('.meter-track', strip);
    const track = side === 'L' ? tracks[0] : tracks[1];
    const clipEl = track ? $('.clip-light', track) : null;
    setClipState(clipEl, `ch-${channelNumber}-${side}`, isClippingNow, nowMs);
  }

  function updateDuckingEnvelope(micPeakLevel, dtSec) {
    if (!context) return;

    const activeVoice = micPeakLevel > 40;
    const targetDepth = activeVoice ? Math.min(0.35, ((micPeakLevel - 40) / 60) * 0.25 + 0.1) : 0;

    const tc = activeVoice ? 0.025 : 0.42;
    const alpha = 1 - Math.exp(-dtSec / tc);
    currentDuckDepth += (targetDepth - currentDuckDepth) * alpha;
    if (!activeVoice && currentDuckDepth < 0.002) currentDuckDepth = 0;

    const targetGain = Math.max(0.65, 1 - currentDuckDepth);

    for (const chNum of [3, 4]) {
      const ch = channels.get(chNum);
      const duckNode = ch?.inserts?.duckGain;
      if (!duckNode) continue;
      const enabled = Boolean(ch.inserts.state?.duck);
      duckNode.gain.setTargetAtTime(enabled ? targetGain : 1.0, context.currentTime, 0.008);
    }
  }

  function animateMeters() {
    if (meterAnimationRunning) return;
    meterAnimationRunning = true;
    lastMeterFrameTime = performance.now();

    function frame(now) {
      if (!context || context.state === 'closed') {
        meterAnimationRunning = false;
        return;
      }

      const dtSec = Math.max(0.001, Math.min(0.05, (now - lastMeterFrameTime) / 1000));
      lastMeterFrameTime = now;

      let micMaxLevel = 0;

      for (const n of activeChannelIds) {
        const graph = channels.get(n);
        if (!graph) continue;

        if (micChannelIds.includes(n)) updateNoiseGate(graph, dtSec);

        const mL = analyzeMeter(graph.left);
        const mR = analyzeMeter(graph.right);

        if (micChannelIds.includes(n)) {
          micMaxLevel = Math.max(micMaxLevel, mL.level, mR.level);
        }

        const dispL = meter(`meter${n}L`, mL.level, dtSec);
        const dispR = meter(`meter${n}R`, mR.level, dtSec);

        updateChannelSideClip(n, 'L', mL.peak >= 0.985 || dispL >= 96, now);
        updateChannelSideClip(n, 'R', mR.peak >= 0.985 || dispR >= 96, now);
      }

      updateDuckingEnvelope(micMaxLevel, dtSec);

      const masterStatL = analyzeMeter(masterL);
      const masterStatR = analyzeMeter(masterR);

      const left = meter('masterMeterL', masterStatL.level, dtSec);
      const right = meter('masterMeterR', masterStatR.level, dtSec);

      meter('meter5L', masterStatL.level, dtSec);
      meter('meter5R', masterStatR.level, dtSec);

      const clipLActive = masterStatL.peak >= 0.985 || left >= 96;
      const clipRActive = masterStatR.peak >= 0.985 || right >= 96;

      setClipState($('#clipL'), 'master-L', clipLActive, now);
      setClipState($('#clipR'), 'master-R', clipRActive, now);
      updateChannelSideClip(5, 'L', clipLActive, now);
      updateChannelSideClip(5, 'R', clipRActive, now);

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  function updatePan(input) {
    if (!input) return;

    const strip = input.closest('.channel-strip[data-channel]');
    const n = Number(input.dataset.pan || strip?.dataset.channel);
    const raw = Number(input.value);
    const value = Math.max(-100, Math.min(100, Number.isFinite(raw) ? raw : 0));
    input.value = String(value);

    const graph = channels.get(n);
    const panBox = input.closest('.pan-box') || input.parentElement;
    const outputEl = $('.pan-header output', panBox) || $('output', panBox);
    const trackEl = $('.pan-track', panBox);
    const fillEl = $('.pan-fill', panBox);
    const thumbEl = $('.pan-thumb', panBox);

    const pct = ((value + 100) / 200) * 100;
    const angleDeg = (value / 100) * 135;
    const leftPct = Math.min(50, pct);
    const widthPct = Math.abs(pct - 50);

    if (thumbEl) {
      thumbEl.style.setProperty('--pan-pct', String(pct));
      thumbEl.style.setProperty('--knob-angle', `${angleDeg}deg`);
      thumbEl.style.setProperty('--pan-angle', `${angleDeg}deg`);
    }
    [trackEl, fillEl].forEach(el => {
      if (!el) return;
      el.style.setProperty('--pan-fill-left', `${leftPct}%`);
      el.style.setProperty('--pan-fill-width', `${widthPct}%`);
    });

    if (outputEl) {
      outputEl.textContent =
        value === 0 ? 'C' : value < 0 ? `L${Math.round(Math.abs(value) * 0.64)}` : `R${Math.round(value * 0.64)}`;
    }

    if (strip) strip.dataset.panValue = String(value);

    if (graph?.panner && context && context.state !== 'closed') {
      graph.panner.pan.cancelScheduledValues(context.currentTime);
      graph.panner.pan.setTargetAtTime(value / 100, context.currentTime, 0.004);
    }
  }

  const timeText = seconds =>
    Number.isFinite(seconds)
      ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
      : '0:00';

  const player = $('#audioPlayer');

  function stopPlayer() {
    if (!player) return;
    player.pause();
    player.currentTime = 0;

    const playPlayer = $('#playPlayer');
    const playerState = $('#playerState');
    if (playPlayer) playPlayer.textContent = '▶';
    if (playerState) playerState.textContent = 'PLAYER READY';
  }

  function stopPadPlayback() {
    if (padActiveSource) {
      try {
        padActiveSource.onended = null;
        padActiveSource.stop();
        padActiveSource.disconnect();
      } catch (_) {}
      padActiveSource = null;
    }

    cancelAnimationFrame(padRafId);

    const bar = $('#padProgress');
    const cur = $('#padCurrentTime');
    const state = $('#padState');
    if (bar) bar.style.width = '0%';
    if (cur) cur.textContent = '0:00';
    if (state && padBuffer) state.textContent = 'Ready';
  }

  function findUsbAudioInput(inputs) {
    if (!Array.isArray(inputs) || inputs.length === 0) return null;
    if (usbState.preferredDeviceId) {
      const explicit = inputs.find(d => d.deviceId === usbState.preferredDeviceId);
      if (explicit) return explicit;
    }
    return (
      inputs.find(d =>
        /usb|interface|scarlett|focusrite|behringer|zoom|roland|yamaha|line|dac|audio/i.test(d.label)
      ) ||
      inputs.find(d => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications') ||
      inputs[0]
    );
  }

  function disconnectUsbInterfaceGraph() {
    if (usbState.splitterNode) {
      try {
        usbState.splitterNode.disconnect();
      } catch (_) {}
      usbState.splitterNode = null;
    }
    if (usbState.sourceNode) {
      try {
        usbState.sourceNode.disconnect();
      } catch (_) {}
      usbState.sourceNode = null;
    }
    if (usbState.stream) {
      usbState.stream.getTracks().forEach(t => {
        try {
          t.stop();
        } catch (_) {}
      });
      usbState.stream = null;
    }
    usbState.connected = false;
    usbState.deviceId = '';
  }

  function wireUsbSplitterToChannels() {
    if (!context || !usbState.sourceNode) return;
    usbState.splitterNode = ch12Module.wireUsbSplitter(context, usbState.sourceNode, usbState.splitterNode);
  }

  function populateAudioDeviceSelect() {
    const sel = $('#audioDeviceSelect');
    if (!sel) return;

    const prevVal = usbState.preferredDeviceId || sel.value;
    sel.innerHTML = '';

    if (!usbState.devices.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Default / Otomatis';
      sel.appendChild(opt);
      return;
    }

    usbState.devices.forEach((dev, idx) => {
      const opt = document.createElement('option');
      opt.value = dev.deviceId || `dev-${idx}`;
      opt.textContent = dev.label || `Input Audio ${idx + 1}`;
      sel.appendChild(opt);
    });

    if (prevVal && [...sel.options].some(o => o.value === prevVal)) {
      sel.value = prevVal;
    } else if (usbState.deviceId && [...sel.options].some(o => o.value === usbState.deviceId)) {
      sel.value = usbState.deviceId;
    }
  }

  function updateUsbVisualState() {
    updateEngine();
    ch12Module.updateVisualState();
    populateAudioDeviceSelect();
    syncAudioDialogUI();
  }

  async function syncUsbAudioInterface(autoConnect = true) {
    if (!usbState.directUsb) {
      disconnectUsbInterfaceGraph();
      usbState.label = 'Direct USB dimatikan';
      updateUsbVisualState();
      return;
    }

    if (!navigator.mediaDevices?.enumerateDevices) {
      usbState.label = 'Browser tidak mendukung mediaDevices';
      updateUsbVisualState();
      return;
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter(d => d.kind === 'audioinput');
      usbState.devices = inputs;

      const candidate = findUsbAudioInput(inputs);
      if (!candidate) {
        disconnectUsbInterfaceGraph();
        usbState.label = 'Interface USB terlepas';
        updateUsbVisualState();
        return;
      }

      const candidateLabel = candidate.label || 'USB Audio Interface';
      const changed = candidate.deviceId !== usbState.deviceId;

      if (!autoConnect && !usbState.stream) {
        usbState.label = candidateLabel;
        updateUsbVisualState();
        return;
      }

      if (!changed && usbState.stream && usbState.connected) {
        wireUsbSplitterToChannels();
        updateUsbVisualState();
        return;
      }

      if (!context) await startAudio();
      if (!context) return;

      disconnectUsbInterfaceGraph();

      const audioConstraints = {
        deviceId: candidate.deviceId ? { exact: candidate.deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 2,
        latency: usbState.bufferSamples / (context.sampleRate || 48000)
      };

      if (usbState.sampleRateOverride === '44100' || usbState.sampleRateOverride === '48000') {
        audioConstraints.sampleRate = Number(usbState.sampleRateOverride);
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
      const track = stream.getAudioTracks()[0];
      const resolvedLabel = track?.label || candidateLabel;

      track?.addEventListener('ended', () => {
        usbState.dropouts += 1;
        disconnectUsbInterfaceGraph();
        usbState.label = 'Kabel USB terputus';
        updateUsbVisualState();
        notify('Koneksi interface USB terputus.');
      });

      usbState.stream = stream;
      usbState.sourceNode = context.createMediaStreamSource(stream);
      usbState.deviceId = candidate.deviceId || 'active';
      usbState.label = resolvedLabel;
      usbState.connected = true;

      wireUsbSplitterToChannels();
      updateUsbVisualState();
      notify(`Interface USB terhubung: ${resolvedLabel}`);
    } catch (err) {
      disconnectUsbInterfaceGraph();
      usbState.label =
        err?.name === 'NotAllowedError' ? 'Izin audio/mikrofon diperlukan' : 'Menunggu interface USB';
      updateUsbVisualState();
    }
  }

  function scheduleUsbSync(autoConnect = true) {
    clearTimeout(usbState.refreshTimer);
    usbState.refreshTimer = setTimeout(() => {
      syncUsbAudioInterface(autoConnect).catch(() => {});
    }, 120);
  }

  function pushAudioSettingsToNativeAndController() {
    const targetRate =
      usbState.sampleRateOverride === '44100' || usbState.sampleRateOverride === '48000'
        ? Number(usbState.sampleRateOverride)
        : context?.sampleRate || 48000;

    browserPcmJitterTarget = Math.max(0.01, Math.min(1.0, computeEffectiveJitterSec()));

    writeSavedMixerSettings({
      directUsb: usbState.directUsb,
      preferredDeviceId: usbState.preferredDeviceId,
      sampleRateOverride: usbState.sampleRateOverride,
      bufferSamples: usbState.bufferSamples,
      autoBuffer: usbState.autoBuffer,
      jitterPreset: browserPcmJitterTarget
    });
    saveBrowserConfig(browserState);

    if (getAndroidBridge()) {
      callAndroidBridge(
        ['applyAudioSettings', 'setAudioConfig'],
        JSON.stringify({
          directUsb: usbState.directUsb,
          deviceId: usbState.preferredDeviceId || usbState.deviceId || '',
          bufferSamples: usbState.bufferSamples,
          autoBuffer: usbState.autoBuffer,
          micQueue: browserState.micQueue || 'auto',
          micQueueMultiplier: getActiveMicQueueMultiplier(),
          sampleRate: targetRate
        })
      );
    }
  }

  function applyAudioModesFromController() {
    const isLightMode = Boolean(browserState.lightMode);
    const heavyInserts = ['dist', 'mega', 'trem', 'pan'];

    [1, 2, 11].forEach(chId => {
      const graph = channels.get(chId);
      heavyInserts.forEach(fxName => {
        const slot = $(`.insert-slot[data-channel="${chId}"][data-insert="${fxName}"]`);
        if (isLightMode && slot?.classList.contains('active')) slot.classList.remove('active');
        if (isLightMode && graph?.inserts?.state && fxName in graph.inserts.state) {
          graph.inserts.state[fxName] = false;
        }
      });

      if (isLightMode && graph?.effects && context) {
        ['chorus', 'harm'].forEach(sendKey => {
          graph.effects[sendKey]?.gain?.setTargetAtTime(0, context.currentTime, 0.004);
          const fxSlider = $(`input[type="range"][data-channel="${chId}"][data-fx="${sendKey}"]`);
          if (fxSlider && Number(fxSlider.value) > 0) applyEffect(fxSlider, 0);
        });
      }

      if (isLightMode && graph?.inserts?.rebuild) graph.inserts.rebuild();
    });

    if (browserState.liveMode && typeof window.setBrowserJitterPreset === 'function') {
      window.setBrowserJitterPreset(computeEffectiveJitterSec());
    }

    syncShortcutPanelState();
  }

  async function applyAudioSettings(options = {}) {
    const devSel = $('#audioDeviceSelect');
    const srSel = $('#audioSampleRateSelect');
    const usbToggleEl = $('#audioDirectUsbToggle');
    const autoToggleEl = $('#audioAutoBufferToggle');

    if (devSel) usbState.preferredDeviceId = devSel.value;
    if (srSel && ['auto', '44100', '48000'].includes(srSel.value)) usbState.sampleRateOverride = srSel.value;
    if (usbToggleEl) usbState.directUsb = Boolean(usbToggleEl.checked);
    if (typeof options.bufferSamples === 'number') usbState.bufferSamples = options.bufferSamples;
    if (typeof options.autoBuffer === 'boolean') {
      usbState.autoBuffer = options.autoBuffer;
    } else if (autoToggleEl) {
      usbState.autoBuffer = Boolean(autoToggleEl.checked);
    }

    const previousSampleRate = context?.sampleRate || 0;
    const desiredSampleRate =
      usbState.sampleRateOverride === '44100' || usbState.sampleRateOverride === '48000'
        ? Number(usbState.sampleRateOverride)
        : 0;

    pushAudioSettingsToNativeAndController();
    applyAudioModesFromController();

    const needsContextRecreate =
      Boolean(options.recreateContext) ||
      (context &&
        context.state !== 'closed' &&
        desiredSampleRate > 0 &&
        previousSampleRate !== desiredSampleRate);

    if (needsContextRecreate && context && context.state !== 'closed') {
      disconnectUsbInterfaceGraph();
      window.stopBrowserPcm();
      meterAnimationRunning = false;
      cleanupChannelOscillators();

      try {
        await context.close();
      } catch (_) {}
      context = null;
      masterGain = null;
      browserInputGain = null;
      masterSplitter = null;
      masterL = null;
      masterR = null;
      playerSource = null;
      playerBoundEl = null;

      await startAudio();
    } else if (context && context.state === 'suspended') {
      await context.resume().catch(() => {});
    }

    if (usbState.directUsb) {
      usbState.deviceId = '';
      await syncUsbAudioInterface(true);
    } else {
      disconnectUsbInterfaceGraph();
      usbState.label = 'Direct USB dimatikan';
      updateUsbVisualState();
    }

    syncAudioDialogUI();

    if (options.showToast) {
      notify(`Audio: ${usbState.bufferSamples} smp · ${usbState.sampleRateOverride.toUpperCase()}`);
    }
  }

  function setGuestPowerButtonState(ch, isOn) {
    $$(`.guest-power-btn[data-guest-toggle="${ch}"]`).forEach(btn => {
      btn.classList.toggle('active', Boolean(isOn));
      btn.textContent = isOn ? 'ON' : 'OFF';
      btn.setAttribute('aria-pressed', String(Boolean(isOn)));
    });
  }

  function syncAudioDialogUI() {
    const specEl = $('#audioDirectUsbSpec');
    const readoutEl = $('#audioBufferReadout');
    const srEl = $('#audioSampleRateVal');
    const latEl = $('#audioLatencyVal');
    const dropEl = $('#audioDropoutsVal');
    const usbToggleEl = $('#audioDirectUsbToggle');
    const autoToggleEl = $('#audioAutoBufferToggle');
    const srSel = $('#audioSampleRateSelect');

    if (usbToggleEl && usbToggleEl.checked !== usbState.directUsb) usbToggleEl.checked = usbState.directUsb;
    if (autoToggleEl && autoToggleEl.checked !== usbState.autoBuffer) autoToggleEl.checked = usbState.autoBuffer;
    if (srSel && srSel.value !== usbState.sampleRateOverride) srSel.value = usbState.sampleRateOverride;

    const rate =
      usbState.sampleRateOverride === '44100' || usbState.sampleRateOverride === '48000'
        ? Number(usbState.sampleRateOverride)
        : context?.sampleRate || 48000;

    const bufferMs = ((usbState.bufferSamples / rate) * 1000).toFixed(1);
    const baseLatMs = (context?.baseLatency || 0) * 1000;
    const totalLatencyMs = Math.max(2, Math.round((usbState.bufferSamples / rate) * 1000 * 2 + baseLatMs));

    if (specEl) {
      specEl.textContent = usbState.connected
        ? `${usbState.label} · ${rate} Hz · CH1=${channelRoutes[1]} CH2=${channelRoutes[2]}`
        : usbState.label;
    }

    $$('#audioBufferGroup .buffer-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.buffer) === usbState.bufferSamples);
    });

    if (readoutEl && !readoutEl.closest('#audioBufferModeGroup')) {
      const modeText = usbState.directUsb ? 'Direct USB' : 'System Audio';
      const bMs = (computeEffectiveJitterSec() * 1000).toFixed(1);
      readoutEl.textContent =
        `In use: ${usbState.bufferSamples} sample (${bufferMs} ms) · ${modeText} · Browser CH3: ${bMs} ms (${browserState.bufferMode})`;
    }

    updateBrowserDialogReadouts();

    if (srEl) srEl.textContent = `${(rate / 1000).toFixed(rate % 1000 === 0 ? 0 : 1)} kHz`;
    if (latEl) latEl.textContent = `${totalLatencyMs} ms`;
    if (dropEl) dropEl.textContent = String(usbState.dropouts);
  }

  window.onNativeUsbAudioChanged = function (info) {
    if (!info) return;
    const specEl = $('#audioDirectUsbSpec');
    const srEl = $('#audioSampleRateVal');

    if (info.hasUsb && info.deviceName) {
      usbState.label = info.deviceName;
      if (specEl) specEl.textContent = `${info.deviceName} · ${info.sampleRate || 48000} Hz · Native USB`;
    } else if (info.hasWired && !usbState.connected) {
      usbState.label = 'Wired Headset terdeteksi · Low Latency';
      if (specEl) specEl.textContent = usbState.label;
    }

    if (srEl && info.sampleRate) {
      const khz = info.sampleRate / 1000;
      srEl.textContent = `${Number.isInteger(khz) ? khz : khz.toFixed(1)} kHz`;
    }

    updateEngine();
    if (usbState.directUsb) {
      scheduleUsbSync(true);
    } else {
      syncAudioDialogUI();
    }
  };

  function resumeContextIfSuspended() {
    if (!context || context.state === 'closed') return;
    if (context.state === 'suspended') {
      context.resume().then(flushPendingBrowserPcm).catch(() => {});
    }
  }

  window.exportMixerState = function () {
    const snapshot = {
      version: 1,
      maxInsertSlots: MAX_INSERT_SLOTS,
      inputRoute: activeInputRoute,
      channelRoutes: { ...channelRoutes },
      bufferSamples: usbState.bufferSamples,
      autoBuffer: usbState.autoBuffer,
      sampleRateOverride: usbState.sampleRateOverride,
      directUsb: usbState.directUsb,
      micQueue: browserState.micQueue || 'auto',
      channels: {}
    };

    for (const n of [...activeChannelIds, 5]) {
      const fader = $(`.channel-fader[data-channel="${n}"]`);
      const pan = $(`.channel-strip[data-channel="${n}"] [data-pan], [data-pan="${n}"]`);
      const graph = channels.get(n);

      snapshot.channels[n] = {
        level: Number(fader?.value ?? graph?.level ?? defaults[n]?.level ?? 78),
        pan: Number(pan?.value ?? 0),
        mute: Boolean(graph?.mute),
        solo: Boolean(graph?.solo),
        inserts: graph?.inserts?.state ? { ...graph.inserts.state } : undefined
      };
    }

    return snapshot;
  };

  window.importMixerState = function (snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;

    if (snapshot.channelRoutes && typeof snapshot.channelRoutes === 'object') {
      if (snapshot.channelRoutes[1]) channelRoutes[1] = normalizeInputRoute(snapshot.channelRoutes[1]);
      if (snapshot.channelRoutes[2]) channelRoutes[2] = normalizeInputRoute(snapshot.channelRoutes[2]);
      syncRouteSelectsUI();
    } else if (snapshot.inputRoute && ['1', '2', '1+2'].includes(normalizeInputRoute(snapshot.inputRoute))) {
      setInputRoute(snapshot.inputRoute, true);
    }

    if (snapshot.bufferSamples) usbState.bufferSamples = Number(snapshot.bufferSamples) || 128;
    if (typeof snapshot.autoBuffer === 'boolean') usbState.autoBuffer = snapshot.autoBuffer;
    if (snapshot.sampleRateOverride && ['auto', '44100', '48000'].includes(String(snapshot.sampleRateOverride))) {
      usbState.sampleRateOverride = String(snapshot.sampleRateOverride);
    }
    if (typeof snapshot.directUsb === 'boolean') usbState.directUsb = snapshot.directUsb;
    if (snapshot.micQueue) window.BrowserAudioController.configure({ micQueue: snapshot.micQueue });
    pushAudioSettingsToNativeAndController();

    if (snapshot.channels && typeof snapshot.channels === 'object') {
      Object.entries(snapshot.channels).forEach(([chKey, cfg]) => {
        const n = Number(chKey);
        if (!Number.isFinite(n)) return;

        if (typeof cfg.level === 'number') {
          const fader = $(`.channel-fader[data-channel="${n}"]`);
          if (fader) fader.value = String(cfg.level);
          applyLevel(n, cfg.level, false);
        }

        if (typeof cfg.pan === 'number') {
          const strip = $(`.channel-strip[data-channel="${n}"]`);
          const pan = strip ? $('[data-pan]', strip) : $(`[data-pan="${n}"]`);
          if (pan) {
            pan.value = String(cfg.pan);
            updatePan(pan);
          }
        }

        const graph = channels.get(n);
        if (graph) {
          graph.mute = Boolean(cfg.mute);
          graph.solo = Boolean(cfg.solo);
          const strip = $(`.channel-strip[data-channel="${n}"]`);
          $('.mute-toggle', strip)?.classList.toggle('active', graph.mute);
          $('.solo-toggle', strip)?.classList.toggle('active', graph.solo);

          if (cfg.inserts && graph.inserts?.state) {
            Object.entries(cfg.inserts).forEach(([insKey, enabled]) => {
              if (insKey in graph.inserts.state) {
                graph.inserts.state[insKey] = Boolean(enabled);
                const slotEl = $(`.insert-slot[data-channel="${n}"][data-insert="${insKey}"]`);
                slotEl?.classList.toggle('active', Boolean(enabled));
                slotEl?.classList.toggle('is-bypassed', !Boolean(enabled));
                if (slotEl) slotEl.dataset.bypassed = String(!Boolean(enabled));
              }
            });
            graph.inserts.rebuild();
          }
        }
      });
    }

    refreshChannelGains();
    masterOutputGain();
    syncShortcutPanelState();
    syncAudioDialogUI();
    notify('Preset state mixer berhasil dimuat.');
    return true;
  };

  function bindAllDomEvents() {
    initCapOnlyFaders();
    initInputTargetSelects();
    initBottomDockAndLabels();
    initBottomHideToggle();

    document.addEventListener('insert-effect-change', () => {
      syncShortcutPanelState();
    });

    document.addEventListener('insert-effect-toggle', event => {
      const slotEl = event.target?.closest?.('.insert-slot');
      const ch = Number(slotEl?.dataset?.channel || slotEl?.closest?.('.channel-strip')?.dataset?.channel);
      const insKey = slotEl?.dataset?.insert;
      const enabled = Boolean(event.detail?.enabled);
      if (ch && insKey && channels.get(ch)?.inserts && insKey in channels.get(ch).inserts.state) {
        channels.get(ch).inserts.state[insKey] = enabled;
        channels.get(ch).inserts.rebuild();
      }
      syncShortcutPanelState();
    });

    const audioTabBtn = $('.top-tab[data-tab="audio"]');
    const audioDialog = $('#audioDialog');

    if (audioTabBtn && audioTabBtn.dataset.bound !== '1') {
      audioTabBtn.dataset.bound = '1';
      audioTabBtn.addEventListener('click', async () => {
        $$('.top-tab-bar .top-tab').forEach(t => t.classList.toggle('active', t === audioTabBtn));
        syncBrowserControlsFromState();
        applyBrowserConfigToEngine(false);
        await syncUsbAudioInterface(usbState.directUsb);
        syncAudioDialogUI();
        audioDialog?.showModal();
      });
    }

    const closeAudioBtn = $('#closeAudioButton');
    if (closeAudioBtn && closeAudioBtn.dataset.bound !== '1') {
      closeAudioBtn.dataset.bound = '1';
      closeAudioBtn.addEventListener('click', () => audioDialog?.close());
    }

    const applyAudioBtn = $('#applyAudioButton');
    if (applyAudioBtn && applyAudioBtn.dataset.bound !== '1') {
      applyAudioBtn.dataset.bound = '1';
      applyAudioBtn.addEventListener('click', async () => {
        applyBrowserConfigToEngine(false);
        await applyAudioSettings({ showToast: true });
        audioDialog?.close();
      });
    }

    const usbToggleEl = $('#audioDirectUsbToggle');
    if (usbToggleEl && usbToggleEl.dataset.bound !== '1') {
      usbToggleEl.dataset.bound = '1';
      usbToggleEl.addEventListener('change', async e => {
        usbState.directUsb = Boolean(e.target.checked);
        await applyAudioSettings({ showToast: false });
      });
    }

    const devSel = $('#audioDeviceSelect');
    if (devSel && devSel.dataset.bound !== '1') {
      devSel.dataset.bound = '1';
      devSel.addEventListener('change', async e => {
        usbState.preferredDeviceId = e.target.value;
        await applyAudioSettings({ showToast: false });
      });
    }

    const srSel = $('#audioSampleRateSelect');
    if (srSel && srSel.dataset.bound !== '1') {
      srSel.dataset.bound = '1';
      srSel.addEventListener('change', async e => {
        usbState.sampleRateOverride = e.target.value;
        await applyAudioSettings({ recreateContext: true, showToast: false });
      });
    }

    $$('#audioBufferGroup .buffer-btn').forEach(btn => {
      if (btn.dataset.bound === '1') return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', async () => {
        await applyAudioSettings({
          bufferSamples: Number(btn.dataset.buffer) || 128,
          autoBuffer: false,
          showToast: false
        });
      });
    });

    const autoToggleEl = $('#audioAutoBufferToggle');
    if (autoToggleEl && autoToggleEl.dataset.bound !== '1') {
      autoToggleEl.dataset.bound = '1';
      autoToggleEl.addEventListener('change', async e => {
        const autoOn = Boolean(e.target.checked);
        await applyAudioSettings({
          bufferSamples: autoOn ? (usbState.connected ? 128 : 256) : usbState.bufferSamples,
          autoBuffer: autoOn,
          showToast: false
        });
      });
    }

    const latencyTestBtn = $('#runLatencyTestButton');
    if (latencyTestBtn && latencyTestBtn.dataset.bound !== '1') {
      latencyTestBtn.dataset.bound = '1';
      latencyTestBtn.addEventListener('click', async () => {
        if (!context) await startAudio();
        if (context?.state === 'suspended') await context.resume().catch(() => {});
        if (!context || !masterGain) return;

        const statusEl = $('#audioLatencyTestStatus');
        if (statusEl) statusEl.textContent = 'Mengirim 4 pulsa tick...';

        const t0 = performance.now();
        for (let i = 0; i < 4; i++) {
          const osc = context.createOscillator();
          const g = context.createGain();
          osc.frequency.value = 1200;
          g.gain.value = 0.08;
          osc.connect(g);
          g.connect(masterGain);

          const startAt = context.currentTime + i * 0.14;
          osc.start(startAt);
          osc.stop(startAt + 0.03);
        }

        setTimeout(() => {
          const roundTripMs = Math.max(2, Math.round(performance.now() - t0 - 420));
          const latEl = $('#audioLatencyVal');
          if (latEl) latEl.textContent = `${roundTripMs} ms`;
          if (statusEl) statusEl.textContent = `Selesai · Estimasi round-trip: ${roundTripMs} ms`;
        }, 620);
      });
    }

    $$('.guest-power-btn').forEach(btn => {
      if (btn.dataset.guestBound === '1') return;
      btn.dataset.guestBound = '1';
      btn.addEventListener('click', async () => {
        const ch = Number(btn.dataset.guestToggle || 11);
        const wantOn = !btn.classList.contains('active');

        if (wantOn) {
          if (!context) await startAudio();
          if (!channels.get(ch)?.sources?.some(item => item.kind === 'mic')) {
            await connectMic(ch);
          }
          setGuestPowerButtonState(ch, Boolean(channels.get(ch)?.sources?.some(item => item.kind === 'mic')));
        } else {
          disconnectChannelMic(ch);
          setGuestPowerButtonState(ch, false);
          notify('Jalur Guest dimatikan.');
        }
      });
    });

    const audioStartBtn = $('#audioStart');
    if (audioStartBtn && audioStartBtn.dataset.bound !== '1') {
      audioStartBtn.dataset.bound = '1';
      audioStartBtn.addEventListener('click', startAudio);
    }

    const helpBtn = $('#helpButton');
    if (helpBtn && helpBtn.dataset.bound !== '1') {
      helpBtn.dataset.bound = '1';
      helpBtn.addEventListener('click', () => $('#helpDialog')?.showModal());
    }

    const resetBtn = $('#resetButton');
    if (resetBtn && resetBtn.dataset.bound !== '1') {
      resetBtn.dataset.bound = '1';
      resetBtn.addEventListener('click', () => {
        stopPadPlayback();
        setMixerHiddenState(false);
        shortcutKeyOffset = 0;

        window.BrowserAudioController.resetToDefaults();
        applyAudioModesFromController();

        for (const ch of micChannelIds) disconnectChannelMic(ch);
        setGuestPowerButtonState(11, false);
        setInputRoute('1', true);

        for (const n of [...activeChannelIds, 5]) {
          const strip = $(`.channel-strip[data-channel="${n}"]`);
          const fader = $(`.channel-fader[data-channel="${n}"]`);

          if (strip && fader) {
            fader.value = String(defaults[n].level);
            applyLevel(n, fader.value, false);
            strip.querySelectorAll('.mix-toggle').forEach(button => button.classList.remove('active'));
          }

          const pan = strip ? $('[data-pan]', strip) : $(`[data-pan="${n}"]`);
          if (pan) {
            pan.value = '0';
            updatePan(pan);
          }

          const graph = channels.get(n);
          if (graph) {
            graph.mute = false;
            graph.solo = false;
          }

          if (ch12Module.ids.includes(n)) {
            for (const [effect, value] of Object.entries(defaults[n].effects)) {
              const fxTarget =
                $(`input[type="range"][data-fx="${effect}"][data-channel="${n}"]`) ||
                $(`[data-fx="${effect}"][data-channel="${n}"]`);
              if (fxTarget) applyEffect(fxTarget, value);
            }

            if (graph?.inserts) {
              for (const insKey of Object.keys(graph.inserts.state)) {
                graph.inserts.state[insKey] = false;
                const slotEl = $(`.insert-slot[data-channel="${n}"][data-insert="${insKey}"]`);
                slotEl?.classList.remove('active', 'is-bypassed');
                if (slotEl) slotEl.dataset.bypassed = 'false';
              }
              graph.inserts.rebuild();
            }
          }

          if ((n === 3 || n === 4) && graph?.inserts && defaults[n].inserts) {
            for (const [insKey, insVal] of Object.entries(defaults[n].inserts)) {
              graph.inserts.state[insKey] = insVal;
              const slotEl = $(`.insert-slot[data-channel="${n}"][data-insert="${insKey}"]`);
              slotEl?.classList.toggle('active', Boolean(insVal));
              slotEl?.classList.toggle('is-bypassed', false);
              if (slotEl) slotEl.dataset.bypassed = 'false';
            }
            graph.inserts.rebuild();
          }
        }

        currentDuckDepth = 0;
        wireUsbSplitterToChannels();
        pushChannel3ToBrowser(defaults[3].level, true);
        refreshChannelGains();
        masterOutputGain();
        syncShortcutPanelState();
        syncAudioDialogUI();

        notify('Semua level dan efek dikembalikan ke pengaturan awal.');
      });
    }

    $$('.knob-control').forEach(control => {
      const input = $('input[type="range"][data-fx]', control);
      if (!input || control.dataset.knobBound === '1') return;
      control.dataset.knobBound = '1';

      const ch = Number(input.dataset.channel);
      const fx = input.dataset.fx;
      applyEffect(input, defaults[ch]?.effects?.[fx] ?? 0);

      const syncFromInput = () => {
        const currentFxKey = (input.dataset.fx || fx || 'none').toLowerCase();
        const nextVal = currentFxKey === 'none' ? 0 : Number(input.value || 0);
        if (currentFxKey === 'none') {
          input.value = '0';
        }
        applyFxToRoute(currentFxKey, nextVal, ch);
      };

      input.addEventListener('input', syncFromInput);
      input.addEventListener('change', syncFromInput);
    });

    $$('.mix-toggle').forEach(button => {
      if (button.dataset.mixBound === '1') return;
      button.dataset.mixBound = '1';

      button.addEventListener('click', () => {
        const n = Number(button.dataset.channel);
        const graph = channels.get(n);
        button.classList.toggle('active');

        if (n === 5) {
          masterOutputGain();
          syncShortcutPanelState();
          return;
        }

        if (graph) {
          if (button.dataset.toggle === 'mute') {
            graph.mute = button.classList.contains('active');
          } else {
            graph.solo = button.classList.contains('active');
          }
          refreshChannelGains();
        }
        syncShortcutPanelState();
      });
    });

    $$('[data-action="mic"]').forEach(button => {
      if (button.dataset.micBound === '1') return;
      button.dataset.micBound = '1';
      button.addEventListener('click', () => {
        const ch = Number(button.dataset.channel);
        if (micChannelIds.includes(ch)) connectMic(ch);
      });
    });

    const openBrowserBtn = $('#openBrowserModal');
    if (openBrowserBtn && openBrowserBtn.dataset.bound !== '1') {
      openBrowserBtn.dataset.bound = '1';
      openBrowserBtn.addEventListener('click', async () => {
        if (!context) await startAudio();
        const opened = callAndroidBridge(
          ['openBrowser', 'openSplitBrowser', 'showSplitBrowser'],
          'https://m.youtube.com'
        );
        if (!opened) notify('Split browser Android tidak tersedia di konteks ini.');
      });
    }

    const audioFileInput = $('#audioFile');
    if (audioFileInput && audioFileInput.dataset.bound !== '1') {
      audioFileInput.dataset.bound = '1';
      audioFileInput.addEventListener('change', event => {
        const file = event.target.files?.[0];
        if (!file || !player) return;

        if (playerUrl) URL.revokeObjectURL(playerUrl);
        playerUrl = URL.createObjectURL(file);
        player.src = playerUrl;
        player.load();
        ensurePlayerConnected();

        const fileNameEl = $('#fileName');
        const playerStateEl = $('#playerState');
        const playerProgressEl = $('#playerProgress');

        if (fileNameEl) fileNameEl.textContent = file.name;
        if (playerStateEl) playerStateEl.textContent = 'FILE LOADED';
        if (playerProgressEl) playerProgressEl.style.width = '0%';

        notify(`${file.name} berhasil dimuat ke player (Channel 4).`);
      });
    }

    const playPlayerBtn = $('#playPlayer');
    if (playPlayerBtn && playPlayerBtn.dataset.bound !== '1') {
      playPlayerBtn.dataset.bound = '1';
      playPlayerBtn.addEventListener('click', async () => {
        if (!player) return;
        if (!player.src) {
          notify('Pilih file audio terlebih dahulu.');
          $('#audioFile')?.click();
          return;
        }
        if (!context) {
          await startAudio();
        } else {
          ensurePlayerConnected();
        }

        try {
          const playerState = $('#playerState');
          if (player.paused) {
            await player.play();
            playPlayerBtn.textContent = 'Ⅱ';
            if (playerState) playerState.textContent = 'PLAYING';
          } else {
            player.pause();
            playPlayerBtn.textContent = '▶';
            if (playerState) playerState.textContent = 'PAUSED';
          }
        } catch (error) {
          console.error(error);
          notify('Audio tidak dapat diputar. Periksa format file.');
        }
      });
    }

    const stopPlayerBtn = $('#stopPlayer');
    if (stopPlayerBtn && stopPlayerBtn.dataset.bound !== '1') {
      stopPlayerBtn.dataset.bound = '1';
      stopPlayerBtn.addEventListener('click', stopPlayer);
    }

    if (player && player.dataset.playerBound !== '1') {
      player.dataset.playerBound = '1';
      player.addEventListener('timeupdate', () => {
        const playerProgress = $('#playerProgress');
        const currentTime = $('#currentTime');
        if (playerProgress) {
          playerProgress.style.width = `${player.duration ? (player.currentTime / player.duration) * 100 : 0}%`;
        }
        if (currentTime) currentTime.textContent = timeText(player.currentTime);
      });

      player.addEventListener('loadedmetadata', () => {
        const durationEl = $('#duration');
        if (durationEl) durationEl.textContent = timeText(player.duration);
      });

      player.addEventListener('ended', () => {
        const playPlayer = $('#playPlayer');
        const playerState = $('#playerState');
        if (playPlayer) playPlayer.textContent = '▶';
        if (playerState) playerState.textContent = 'PLAYBACK COMPLETE';
      });
    }

    const padFileInput = $('#padAudioFile');
    if (padFileInput && padFileInput.dataset.bound !== '1') {
      padFileInput.dataset.bound = '1';
      padFileInput.addEventListener('change', async event => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!context) await startAudio();
        if (!context) return;

        stopPadPlayback();
        if (padUrl) URL.revokeObjectURL(padUrl);
        padUrl = URL.createObjectURL(file);

        try {
          padBuffer = await context.decodeAudioData(await file.arrayBuffer());
          const nameEl = $('#padFileName');
          const durEl = $('#padDuration');
          const stateEl = $('#padState');
          if (nameEl) nameEl.textContent = file.name;
          if (durEl) durEl.textContent = timeText(padBuffer.duration);
          if (stateEl) stateEl.textContent = 'Ready';
          notify(`${file.name} siap dipicu di Channel PAD.`);
        } catch (error) {
          console.error(error);
          notify('File audio PAD tidak dapat didekode.');
        }
      });
    }

    const triggerPadBtn = $('#triggerPad');
    if (triggerPadBtn && triggerPadBtn.dataset.bound !== '1') {
      triggerPadBtn.dataset.bound = '1';
      triggerPadBtn.addEventListener('click', async () => {
        if (!padBuffer) {
          notify('Pilih file SFX atau jingle terlebih dahulu.');
          $('#padAudioFile')?.click();
          return;
        }
        if (!context) await startAudio();
        if (context?.state === 'suspended') await context.resume().catch(() => {});

        const ch6 = channels.get(6);
        if (!context || !ch6) return;

        if (padActiveSource) {
          try {
            padActiveSource.onended = null;
            padActiveSource.stop();
            padActiveSource.disconnect();
          } catch (_) {}
        }
        cancelAnimationFrame(padRafId);

        const src = context.createBufferSource();
        src.buffer = padBuffer;
        src.connect(ch6.input);

        const startedAt = context.currentTime;
        const duration = padBuffer.duration;
        src.start(startedAt);
        padActiveSource = src;

        const stateEl = $('#padState');
        const bar = $('#padProgress');
        const cur = $('#padCurrentTime');
        if (stateEl) stateEl.textContent = 'Triggered';

        const tickProgress = () => {
          if (!padActiveSource || padActiveSource !== src || !context) return;
          const elapsed = Math.max(0, context.currentTime - startedAt);
          if (bar) bar.style.width = `${Math.min(100, (elapsed / Math.max(0.01, duration)) * 100)}%`;
          if (cur) cur.textContent = timeText(elapsed);
          if (elapsed < duration) padRafId = requestAnimationFrame(tickProgress);
        };
        padRafId = requestAnimationFrame(tickProgress);

        src.onended = () => {
          if (padActiveSource === src) padActiveSource = null;
          cancelAnimationFrame(padRafId);
          if (bar) bar.style.width = '0%';
          if (cur) cur.textContent = '0:00';
          if (stateEl) stateEl.textContent = 'Ready';
        };
      });
    }

    const stopPadBtn = $('#stopPad');
    if (stopPadBtn && stopPadBtn.dataset.bound !== '1') {
      stopPadBtn.dataset.bound = '1';
      stopPadBtn.addEventListener('click', stopPadPlayback);
    }

    for (const n of [...activeChannelIds, 5]) {
      const faderInput = $(`.channel-fader[data-channel="${n}"]`);
      if (faderInput) setFader(n, faderInput.value);
    }
  }

  function triggerAutoStartAudio() {
    bindAllDomEvents();
    initBrowserControls();
    pushAudioSettingsToNativeAndController();
    applyAudioModesFromController();
    ch12Module.syncUiOnly();
    updateEngine();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', triggerAutoStartAudio, { once: true });
  } else {
    triggerAutoStartAudio();
  }

  document.addEventListener('pointerdown', resumeContextIfSuspended, { passive: true });
  document.addEventListener('touchstart', resumeContextIfSuspended, { passive: true });

  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    if (usbState.directUsb) {
      scheduleUsbSync(true);
    } else {
      syncAudioDialogUI();
    }
    if (document.visibilityState === 'visible' && mixerAutoResumeEnabled) {
      window.refreshAudioOutputRoute?.().catch(() => {});
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (context && context.state === 'suspended') {
        context.resume().then(flushPendingBrowserPcm).catch(() => {});
      }
      if (mixerAutoResumeEnabled) {
        window.refreshAudioOutputRoute().catch(() => {});
      }
    } else if (keepBrowserAlive || mixerPageHidden) {
      notifyAndroidKeepBrowserAlive(true);
    }
  });

  window.addEventListener('pagehide', () => {
    clearTimeout(usbState.refreshTimer);
    clearTimeout(toastTimer);
    meterAnimationRunning = false;
    closeBottomLabelEditor();
    stopPadPlayback();
    window.stopBrowserPcm();
    disconnectUsbInterfaceGraph();
    cleanupChannelOscillators();

    if (padUrl) {
      URL.revokeObjectURL(padUrl);
      padUrl = null;
    }

    for (const ch of micChannelIds) disconnectChannelMic(ch);

    if (playerUrl) {
      URL.revokeObjectURL(playerUrl);
      playerUrl = null;
    }

    if (context && context.state !== 'closed') context.close().catch(() => {});

    context = null;
    masterGain = null;
    browserInputGain = null;
    masterSplitter = null;
    masterL = null;
    masterR = null;
    playerSource = null;
    playerBoundEl = null;
    channels.clear();
  });

  function getAudioDiagnostics() {
    const ctx = context;
    const sampleRate =
      usbState.sampleRateOverride === '44100' || usbState.sampleRateOverride === '48000'
        ? Number(usbState.sampleRateOverride)
        : ctx?.sampleRate || 48000;

    const burstFrames = usbState.bufferSamples || 128;
    const effectiveJitterSec = computeEffectiveJitterSec();
    const bufferFrames = Math.max(burstFrames, Math.round(effectiveJitterSec * sampleRate));
    const bufferMs = ((bufferFrames / sampleRate) * 1000).toFixed(1);
    const baseLatMs = ((ctx?.baseLatency || 0) * 1000).toFixed(2);
    const totalLatMs = Math.max(2, Math.round((burstFrames / sampleRate) * 1000 * 2 + (ctx?.baseLatency || 0) * 1000));

    const chLevelPct = n => {
      const fader = $(`.channel-fader[data-channel="${n}"]`);
      const g = channels.get(n);
      if (g?.mute) return 0;
      return Math.max(0, Math.min(100, Math.round(Number(fader?.value ?? g?.level ?? 0))));
    };

    return {
      running: ctx?.state === 'running',
      sampleRate,
      inputChannels: usbState.connected ? 2 : 1,
      burstFrames,
      bufferFrames,
      bufferMs,
      dropouts: usbState.dropouts || 0,
      latencyMs: totalLatMs,
      engineAppMs: Number(baseLatMs) > 0 ? `${baseLatMs} ms` : `${((burstFrames / sampleRate) * 1000).toFixed(2)} ms`,
      mmapStatus: getAndroidBridge() ? 'bridge' : 'no / no',
      loadSummary: `Mic 1 ${chLevelPct(1)}% / Mic 2 ${chLevelPct(2)}% / Browser ${chLevelPct(3)}% / Player ${chLevelPct(4)}% / Master ${chLevelPct(5)}%`,
      usbStatus: usbState.connected
        ? `Terhubung (${usbState.label}) · dropouts ${usbState.dropouts || 0}`
        : `${usbState.label} · dropouts ${usbState.dropouts || 0}`,
      cpuStatus: `${String(browserState.cpuPriority || 'max').toUpperCase()} · ${browserState.lightMode ? 'Light ON' : 'Normal'}`
    };
  }

  window.__sigitalllCore = {
    $,
    $$,
    channels,
    activeChannelIds,
    micChannelIds,
    defaults,
    maxInsertSlots: MAX_INSERT_SLOTS,
    notify,
    setPressed: (btn, isActive) => {
      if (!btn) return;
      const active = Boolean(isActive);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    },
    setFader,
    initCapOnlyFaders,
    masterOutputGain,
    ensurePlayerConnected,
    applyEffect,
    startAudio,
    browserLevelFromChannel3,
    setChannel3State: (ch3Level, browserGain, notifyNative = true) => {
      const fader = $('.channel-fader[data-channel="3"]');
      if (fader) fader.value = String(ch3Level);
      if (typeof window.setBrowserSourceLevel === 'function' && browserGain !== undefined) {
        window.setBrowserSourceLevel(browserGain);
      }
      applyLevel(3, ch3Level, notifyNative);
    },
    applyLevel,
    refreshChannelGains,
    disconnectChannelMic,
    connectMic,
    updatePan,
    timeText,
    stopPlayer,
    stopPadPlayback,
    autoEnableChannels1And2: (enableMic = false) => ch12Module.autoEnable(enableMic),
    getContext: () => context,
    getPlayer: () => player,
    getPlayerUrl: () => playerUrl,
    setPlayerUrl: url => {
      playerUrl = url;
    },
    getPadUrl: () => padUrl,
    setPadUrl: url => {
      padUrl = url;
    },
    getPadBuffer: () => padBuffer,
    setPadBuffer: buf => {
      padBuffer = buf;
    },
    getPadActiveSource: () => padActiveSource,
    setPadActiveSource: src => {
      padActiveSource = src;
    },
    getPadRafId: () => padRafId,
    setPadRafId: id => {
      padRafId = id;
    },
    setCurrentDuckDepth: val => {
      currentDuckDepth = Number(val) || 0;
    },
    getMixerAutoResumeEnabled: () => mixerAutoResumeEnabled,
    getAudioDiagnostics,
    hooks: {
      isMixerHiddenState: () => mixerPageHidden,
      setMixerHiddenState,
      applyMixerVisibilityState,
      syncShortcutPanelState,
      resetShortcutKeyOffset: () => {
        shortcutKeyOffset = 0;
        updateKeyResetLabel();
      },
      syncGuestPowerButtons: (ch = 11) => {
        const connected = Boolean(channels.get(ch)?.sources?.some(item => item.kind === 'mic'));
        setGuestPowerButtonState(ch, connected);
      },
      syncAudioDialogUI,
      wireUsbSplitterToChannels,
      getUsbState: () => usbState,
      disconnectUsbInterfaceGraph,
      closeBottomLabelEditor
    }
  };

  window.__sigitalllPadCore = {
    getContext: () => context,
    getBrowserInputGain: () => browserInputGain,
    getBrowserPcmStats: () => ({
      count: browserPcmPushCount,
      last: lastBrowserPcmInfo,
      active: browserPcmActive,
      sources: browserPcmSources.length,
      queued: pendingBrowserPcmQueue.length
    }),
    startAudio,
    channels,
    applyLevel,
    setFader,
    refreshChannelGains,
    setInputRoute,
    setChannelInputRoute,
    channelRoutes,
    applyAudioSettings,
    applyAudioModesFromController,
    getAudioDiagnostics
  };
})();

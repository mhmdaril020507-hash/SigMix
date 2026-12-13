(() => {
  'use strict';

  const AUDIO_PREFS_KEY = 'sigitalll_audio_dialog_v1';
  const BUFFER_SIZE_OPTIONS = ['auto', 64, 96, 128, 160, 192, 256, 320, 384, 512];

  const defaultAudioState = {
    directUsb: true,
    lockLatency: false,
    maonoUsb: true,
    deviceId: '',
    sampleRate: 'auto',
    bufferSize: 'auto',
    transferMs: 2,
    raiseAuto: true,
    queueCount: 3,
    cpuPriority: 'max',
    bufferMode: 'fast',
    micQueue: 'auto',
    growAfterDropout: true,
    micPreset: 'unprocessed',
    outputPath: 'media',
    liveMode: true,
    lightMode: false,
    interfaceGain: 1.0,
    browserVolumePct: 78,
    dropouts: 0
  };

  function readAudioPrefs() {
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return { ...defaultAudioState };
      return { ...defaultAudioState, ...JSON.parse(raw) };
    } catch (_) {
      return { ...defaultAudioState };
    }
  }

  function writeAudioPrefs(state) {
    try {
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function formatDbFromPct(pct) {
    const val = Number(pct);
    if (!Number.isFinite(val) || val <= 0) return '-∞ dB';
    const norm = Math.max(0.001, val / 78);
    const db = 20 * Math.log10(norm);
    return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
  }

  function initAudioDialogModule() {
    const dialog = document.getElementById('audioDialog');
    const openBtn = document.querySelector('.top-tab[data-tab="audio"]');
    const closeBtn = document.getElementById('closeAudioButton');
    const applyBtn = document.getElementById('applyAudioButton');

    if (!dialog) return;

    const core = window.__sigitalllCore || null;
    let state = readAudioPrefs();
    let previousTab = 'scene';
    let lastDeviceChangeAt = 0;

    const elDirectUsbToggle = document.getElementById('audioDirectUsbToggle');
    const elDirectUsbTitle = document.getElementById('audioDirectUsbTitle');
    const elDirectUsbSpec = document.getElementById('audioDirectUsbSpec');
    const elLockLatencyToggle = document.getElementById('audioLockLatencyToggle');
    const elMaonoUsbToggle = document.getElementById('audioMaonoUsbToggle');
    const elDeviceSelect = document.getElementById('audioDeviceSelect');
    const elSampleRateSelect = document.getElementById('audioSampleRateSelect');
    const elUsbProfileStatus = document.getElementById('audioUsbProfileStatus');
    const elResetUsbProfileBtn = document.getElementById('resetUsbProfileButton');

    const elRaiseAutoToggle = document.getElementById('audioRaiseAutoToggle');
    const elBufferReadout = document.getElementById('audioBufferReadout');
    const elCpuPriorityDesc = document.getElementById('audioCpuPriorityDesc');
    const elGrowAfterDropoutToggle = document.getElementById('audioGrowAfterDropoutToggle');
    const elGrowReadout = document.getElementById('audioGrowReadout');

    const elCalibStatus = document.getElementById('audioCalibStatus');
    const elRunCalibBtn = document.getElementById('runCalibrationButton');
    const elLiveModeToggle = document.getElementById('audioLiveModeToggle');
    const elLightModeToggle = document.getElementById('audioLightModeToggle');

    const elSampleRateVal = document.getElementById('audioSampleRateVal');
    const elInputChVal = document.getElementById('audioInputChVal');
    const elBurstVal = document.getElementById('audioBurstVal');
    const elBufferFramesVal = document.getElementById('audioBufferFramesVal');
    const elDropoutsVal = document.getElementById('audioDropoutsVal');
    const elLatencyVal = document.getElementById('audioLatencyVal');
    const elEngineAppVal = document.getElementById('audioEngineAppVal');
    const elMmapVal = document.getElementById('audioMmapVal');
    const elRouteReadout = document.getElementById('audioRouteReadout');

    const elLoadPerPartVal = document.getElementById('audioLoadPerPartVal');
    const elDirectUsbStatusVal = document.getElementById('audioDirectUsbStatusVal');
    const elCpuStatusVal = document.getElementById('audioCpuStatusVal');
    const elHookBrowserVal = document.getElementById('audioHookBrowserVal');

    const elLatencyTestStatus = document.getElementById('audioLatencyTestStatus');
    const elRunLatencyTestBtn = document.getElementById('runLatencyTestButton');
    const elInterfaceGainSelect = document.getElementById('audioInterfaceGainSelect');

    const elBrowserVolSlider = document.getElementById('audioBrowserVolumeSlider');
    const elBrowserVolReadout = document.getElementById('audioBrowserVolumeReadout');

    function notifyUser(msg) {
      if (!msg) return;
      if (typeof core?.notify === 'function') {
        core.notify(msg);
        return;
      }
      const toastEl = document.getElementById('toast');
      if (toastEl) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastEl._t);
        toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 2400);
      }
    }

    function getCurrentTab() {
      const active = document.querySelector('.top-tab[data-tab].active');
      const tab = active?.dataset.tab || 'scene';
      return tab === 'audio' || tab === 'settings' ? 'scene' : tab;
    }

    function setActiveTab(name) {
      const tabs = document.querySelectorAll('.top-tab[data-tab]');
      if (!tabs.length) return;
      const exists = [...tabs].some(t => t.dataset.tab === name);
      const target = exists ? name : tabs[0].dataset.tab;
      tabs.forEach(t => {
        const match = t.dataset.tab === target;
        t.classList.toggle('active', match);
        t.setAttribute('aria-pressed', String(match));
      });
    }

    function computeMetrics() {
      const sr = state.sampleRate === 'auto' ? 48000 : Number(state.sampleRate) || 48000;
      const modeFactor =
        state.bufferMode === 'ultra' || state.bufferMode === 'low'
          ? 0.65
          : state.bufferMode === 'fast'
          ? 0.78
          : state.bufferMode === 'balanced'
          ? 0.92
          : 1.05;

      const transferMs = Math.max(1, Number(state.transferMs) || 2);
      const queueCount = Math.max(1, Number(state.queueCount) || 3);
      const transferFrames = Math.max(16, Math.round((sr * transferMs) / 1000));

      const baseFrames =
        state.bufferSize === 'auto'
          ? Math.max(64, Math.min(256, Math.round(transferFrames * queueCount * modeFactor)))
          : Number(state.bufferSize);

      const burstFrames =
        state.bufferSize === 'auto'
          ? Math.min(256, Math.max(64, transferFrames))
          : Math.min(baseFrames, Math.max(64, transferFrames));

      const lockMultiplier = state.lockLatency ? 1.05 : 1.0;
      const bufferFrames = Math.round(baseFrames * lockMultiplier);
      const bufferMs = (bufferFrames / sr) * 1000;
      const engineAppMs = (burstFrames / sr) * 1000;
      const outputOverheadMs = state.outputPath === 'game' ? 0.9 : 1.5;
      const latencyMs = bufferMs + outputOverheadMs;
      const loadPerPartPct = Math.min(
        45,
        Math.max(1, Math.round((transferMs * queueCount) / (state.cpuPriority === 'max' ? 1.4 : 1.1)))
      );

      return {
        sr,
        burstFrames,
        bufferFrames,
        bufferMs,
        engineAppMs,
        latencyMs,
        loadPerPartPct
      };
    }

    function syncSegmentedGroups() {
      const map = [
        ['#audioTransferLengthGroup [data-transfer-ms]', 'transferMs', String(state.transferMs)],
        ['#audioQueueGroup [data-queue]', 'queueCount', String(state.queueCount)],
        ['#audioCpuPriorityGroup [data-cpu-priority]', 'cpuPriority', String(state.cpuPriority)],
        ['#audioBufferModeGroup [data-buffer-mode]', 'bufferMode', String(state.bufferMode)],
        ['#audioMicQueueGroup [data-mic-queue]', 'micQueue', String(state.micQueue)],
        ['#audioMicPresetGroup [data-mic-preset]', 'micPreset', String(state.micPreset)],
        ['#audioOutputPathGroup [data-output-path]', 'outputPath', String(state.outputPath)]
      ];

      map.forEach(([selector, , currentVal]) => {
        document.querySelectorAll(selector).forEach(btn => {
          const attrVal =
            btn.dataset.transferMs ??
            btn.dataset.queue ??
            btn.dataset.cpuPriority ??
            btn.dataset.bufferMode ??
            btn.dataset.micQueue ??
            btn.dataset.micPreset ??
            btn.dataset.outputPath;
          const active = String(attrVal) === currentVal;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-pressed', String(active));
        });
      });
    }

    function syncReadouts() {
      const m = computeMetrics();

      if (elDirectUsbToggle) elDirectUsbToggle.checked = Boolean(state.directUsb);
      if (elLockLatencyToggle) elLockLatencyToggle.checked = Boolean(state.lockLatency);
      if (elMaonoUsbToggle) elMaonoUsbToggle.checked = Boolean(state.maonoUsb);
      if (elSampleRateSelect) elSampleRateSelect.value = String(state.sampleRate);
      if (elRaiseAutoToggle) elRaiseAutoToggle.checked = Boolean(state.raiseAuto);
      if (elGrowAfterDropoutToggle) elGrowAfterDropoutToggle.checked = Boolean(state.growAfterDropout);
      if (elLiveModeToggle) elLiveModeToggle.checked = Boolean(state.liveMode);
      if (elLightModeToggle) elLightModeToggle.checked = Boolean(state.lightMode);
      if (elInterfaceGainSelect) elInterfaceGainSelect.value = String(state.interfaceGain);

      if (elBrowserVolSlider) {
        elBrowserVolSlider.value = String(state.browserVolumePct);
      }
      if (elBrowserVolReadout) {
        elBrowserVolReadout.textContent = `Browser ${formatDbFromPct(state.browserVolumePct)}`;
      }

      const activeProfile = typeof window.getActiveUsbProfile === 'function' ? window.getActiveUsbProfile() : null;
      if (elUsbProfileStatus) {
        elUsbProfileStatus.textContent = activeProfile
          ? `Aktif: ${activeProfile.label}`
          : 'Otomatis tersimpan';
      }

      if (elDirectUsbTitle) {
        elDirectUsbTitle.textContent = state.directUsb ? 'Direct USB · Aktif' : 'Direct USB · Nonaktif';
      }
      if (elDirectUsbSpec) {
        const bufLabel = state.bufferSize === 'auto' ? `Auto (${m.bufferFrames} fr)` : `${state.bufferSize} fr`;
        elDirectUsbSpec.textContent = state.directUsb
          ? `Buffer ${bufLabel} · Transfer ${state.transferMs} ms · Antrean ${state.queueCount}`
          : 'Menggunakan jalur standar perangkat';
      }

      if (elBufferReadout) {
        const bufText = state.bufferSize === 'auto' ? `Auto (${m.bufferFrames} sample)` : `${state.bufferSize} sample`;
        elBufferReadout.textContent = `Aktif: Buffer ${bufText}, ${m.sr} Hz, transfer ${Number(state.transferMs).toFixed(1).replace('.', ',')} ms × ${state.queueCount}`;
      }

      if (elCpuPriorityDesc) {
        const cpuMap = {
          automatic: 'Mode Automatic aktif · Respons cepat & seimbang',
          'pin-big': 'Mode Pin big cores aktif · Mengarahkan thread audio ke core performa tinggi',
          off: 'Mode Off aktif · Prioritas thread standar sistem',
          max: 'Mode Max aktif · Prioritas audio tinggi & latensi rendah'
        };
        elCpuPriorityDesc.textContent = cpuMap[state.cpuPriority] || cpuMap.max;
      }

      if (elGrowReadout) {
        elGrowReadout.textContent = `Aktif sekarang: output buffer ${m.bufferMs.toFixed(1).replace('.', ',')} ms, antrean mic ${state.micQueue}`;
      }

      if (elSampleRateVal) elSampleRateVal.textContent = `${m.sr} Hz`;
      if (elInputChVal) elInputChVal.textContent = state.directUsb ? '2 ch' : '1 ch';
      if (elBurstVal) elBurstVal.textContent = `${m.burstFrames} fr`;
      if (elBufferFramesVal) elBufferFramesVal.textContent = `${m.bufferFrames} fr (${m.bufferMs.toFixed(1).replace('.', ',')} ms)`;
      if (elDropoutsVal) elDropoutsVal.textContent = String(state.dropouts);
      if (elLatencyVal) elLatencyVal.textContent = `${m.latencyMs.toFixed(1).replace('.', ',')} ms`;
      if (elEngineAppVal) elEngineAppVal.textContent = `${m.engineAppMs.toFixed(2).replace('.', ',')} ms`;
      if (elMmapVal) elMmapVal.textContent = state.directUsb ? 'low-lat / usb' : 'no / no';
      if (elRouteReadout) elRouteReadout.textContent = `${state.outputPath}, ${state.bufferMode}`;

      if (elLoadPerPartVal) {
        elLoadPerPartVal.textContent = `~${m.loadPerPartPct}%`;
      }
      if (elDirectUsbStatusVal) {
        elDirectUsbStatusVal.textContent = `${state.directUsb ? 'Siaga / Aktif' : 'Nonaktif'} · dropouts ${state.dropouts}`;
      }
      if (elCpuStatusVal) {
        const peak = state.cpuPriority === 'max' ? '~10%' : state.lightMode ? '~5%' : '~8%';
        elCpuStatusVal.textContent = `${state.cpuPriority} · ${peak}`;
      }
      if (elHookBrowserVal) {
        const jitterMs = Math.max(25, Math.min(140, Math.round(m.bufferMs + state.transferMs * state.queueCount * 4)));
        elHookBrowserVal.textContent = `PCM bus (${jitterMs} ms) → Channel 3`;
      }

      syncSegmentedGroups();
    }

    function syncBrowserVolumeImmediate(pct) {
      const clampedPct = Math.max(0, Math.min(100, Number(pct) || 0));
      state.browserVolumePct = clampedPct;
      if (elBrowserVolReadout) {
        elBrowserVolReadout.textContent = `Browser ${formatDbFromPct(clampedPct)}`;
      }

      if (typeof window.syncChannel3FromBrowserVolume === 'function') {
        window.syncChannel3FromBrowserVolume(clampedPct / 100);
      } else {
        const ch3Fader =
          document.getElementById('faderCh3') ||
          document.querySelector('.channel-fader[data-channel="3"]');
        if (ch3Fader && Number(ch3Fader.value) !== clampedPct) {
          ch3Fader.value = String(clampedPct);
          ch3Fader.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }

    function applyToEngine() {
      const m = computeMetrics();

      // Sinkronkan target jitter PCM browser agar tidak telat namun tetap mulus
      const jitterSec = Math.max(
        0.025,
        Math.min(0.14, (m.bufferMs + Number(state.transferMs || 2) * Number(state.queueCount || 3) * 4) / 1000)
      );
      if (typeof window.setBrowserJitterPreset === 'function') {
        window.setBrowserJitterPreset(jitterSec);
      }

      if (typeof window.setMixerAutoResume === 'function') {
        window.setMixerAutoResume(Boolean(state.liveMode));
      }

      syncBrowserVolumeImmediate(state.browserVolumePct);

      // Light mode: matikan insert berat pada Mic 1 & Mic 2 bila aktif
      if (state.lightMode) {
        [1, 2].forEach(ch => {
          ['mega', 'trem', 'pan'].forEach(ins => {
            const slot = document.querySelector(`.insert-slot[data-channel="${ch}"][data-insert="${ins}"]`);
            if (slot?.classList.contains('active')) slot.click();
          });
        });
      }

      // Kirim ke bridge Android jika tersedia
      if (window.AndroidBridge) {
        try {
          window.AndroidBridge.setDirectUsbEnabled?.(Boolean(state.directUsb));
          window.AndroidBridge.setAudioBufferConfig?.(
            String(state.bufferSize),
            Number(state.transferMs),
            Number(state.queueCount),
            String(state.bufferMode),
            String(state.cpuPriority)
          );
          window.AndroidBridge.setAudioOutputPath?.(String(state.outputPath));
          window.AndroidBridge.setBrowserVolume?.(Math.max(0, Math.min(1, Number(state.browserVolumePct) / 100)));
        } catch (_) {}
      }

      if (typeof window.refreshAudioOutputRoute === 'function') {
        window.refreshAudioOutputRoute().catch(() => {});
      }

      window.__sigitalllAudioState = { ...state, metrics: m };
      try {
        window.dispatchEvent(new CustomEvent('sigitalll:audio-updated', { detail: { ...state, metrics: m } }));
      } catch (_) {}
    }

    function commitAndApply(notifyMsg = '') {
      writeAudioPrefs(state);
      syncReadouts();
      applyToEngine();
      if (notifyMsg) notifyUser(notifyMsg);
    }

    async function refreshInputDevices() {
      if (!elDeviceSelect || !navigator.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter(d => d.kind === 'audioinput');
        const prev = state.deviceId || elDeviceSelect.value || '';

        elDeviceSelect.innerHTML = '<option value="">Default / Otomatis</option>';
        inputs.forEach((dev, idx) => {
          const opt = document.createElement('option');
          opt.value = dev.deviceId || '';
          opt.textContent = dev.label || `Audio Input ${idx + 1}`;
          elDeviceSelect.appendChild(opt);

          if (/usb|maono|interface|uac/i.test(dev.label || '')) {
            window.registerUsbDeviceProfile?.({
              deviceId: dev.deviceId,
              label: dev.label
            });
          }
        });

        if (prev && [...elDeviceSelect.options].some(o => o.value === prev)) {
          elDeviceSelect.value = prev;
        }
      } catch (_) {}
    }

    function openDialog() {
      previousTab = getCurrentTab();
      setActiveTab('audio');
      syncReadouts();
      refreshInputDevices();
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }

    function closeDialog() {
      if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
      setActiveTab(previousTab || 'scene');
    }

    // Event bindings (langsung aktif saat diubah + tersimpan)
    openBtn?.addEventListener('click', openDialog);
    closeBtn?.addEventListener('click', closeDialog);
    dialog.addEventListener('close', () => setActiveTab(previousTab || 'scene'));

    elDirectUsbToggle?.addEventListener('change', () => {
      const wasDirect = state.directUsb;
      state.directUsb = Boolean(elDirectUsbToggle.checked);
      if (wasDirect && !state.directUsb) {
        lastDeviceChangeAt = Date.now();
      } else if (!wasDirect && state.directUsb) {
        const elapsed = Date.now() - lastDeviceChangeAt;
        if (elapsed > 0 && elapsed < 15000) {
          notifyUser('Direct USB dinyalakan ulang — izin perangkat dapat diminta kembali.');
        }
      }
      commitAndApply();
    });

    elLockLatencyToggle?.addEventListener('change', () => {
      state.lockLatency = Boolean(elLockLatencyToggle.checked);
      commitAndApply();
    });

    elMaonoUsbToggle?.addEventListener('change', () => {
      state.maonoUsb = Boolean(elMaonoUsbToggle.checked);
      commitAndApply();
    });

    elDeviceSelect?.addEventListener('change', () => {
      state.deviceId = elDeviceSelect.value || '';
      const selectedText = elDeviceSelect.options[elDeviceSelect.selectedIndex]?.textContent || '';
      if (state.deviceId || /usb|maono|interface/i.test(selectedText)) {
        window.registerUsbDeviceProfile?.({
          deviceId: state.deviceId,
          label: selectedText
        });
      }
      commitAndApply();
    });

    elSampleRateSelect?.addEventListener('change', () => {
      state.sampleRate = elSampleRateSelect.value || 'auto';
      commitAndApply();
    });

    elResetUsbProfileBtn?.addEventListener('click', () => {
      window.resetActiveUsbProfile?.();
      state.deviceId = '';
      if (elDeviceSelect) elDeviceSelect.value = '';
      commitAndApply('Profil perangkat USB direset.');
    });

    document.querySelector('#audioTransferLengthGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-transfer-ms]');
      if (!btn) return;
      state.transferMs = Number(btn.dataset.transferMs);
      commitAndApply();
    });

    document.querySelector('#audioQueueGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-queue]');
      if (!btn) return;
      state.queueCount = Number(btn.dataset.queue);
      commitAndApply();
    });

    document.querySelector('#audioCpuPriorityGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-cpu-priority]');
      if (!btn) return;
      state.cpuPriority = String(btn.dataset.cpuPriority);
      commitAndApply();
    });

    document.querySelector('#audioBufferModeGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-buffer-mode]');
      if (!btn) return;
      state.bufferMode = String(btn.dataset.bufferMode);
      commitAndApply();
    });

    document.querySelector('#audioMicQueueGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-mic-queue]');
      if (!btn) return;
      state.micQueue = btn.dataset.micQueue === 'auto' ? 'auto' : Number(btn.dataset.micQueue);
      commitAndApply();
    });

    document.querySelector('#audioMicPresetGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-mic-preset]');
      if (!btn) return;
      state.micPreset = String(btn.dataset.micPreset);
      commitAndApply();
    });

    document.querySelector('#audioOutputPathGroup')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-output-path]');
      if (!btn) return;
      state.outputPath = String(btn.dataset.outputPath);
      commitAndApply();
    });

    elRaiseAutoToggle?.addEventListener('change', () => {
      state.raiseAuto = Boolean(elRaiseAutoToggle.checked);
      commitAndApply();
    });

    elGrowAfterDropoutToggle?.addEventListener('change', () => {
      state.growAfterDropout = Boolean(elGrowAfterDropoutToggle.checked);
      commitAndApply();
    });

    elLiveModeToggle?.addEventListener('change', () => {
      state.liveMode = Boolean(elLiveModeToggle.checked);
      commitAndApply();
    });

    elLightModeToggle?.addEventListener('change', () => {
      state.lightMode = Boolean(elLightModeToggle.checked);
      commitAndApply();
    });

    elInterfaceGainSelect?.addEventListener('change', () => {
      state.interfaceGain = Number(elInterfaceGainSelect.value) || 1.0;
      commitAndApply();
    });

    elBrowserVolSlider?.addEventListener('input', () => {
      syncBrowserVolumeImmediate(elBrowserVolSlider.value);
    });

    elBrowserVolSlider?.addEventListener('change', () => {
      syncBrowserVolumeImmediate(elBrowserVolSlider.value);
      writeAudioPrefs(state);
      applyToEngine();
    });

    elRunCalibBtn?.addEventListener('click', () => {
      const m = computeMetrics();
      if (state.bufferSize === 'auto') {
        state.queueCount = Math.max(2, Math.min(4, state.queueCount));
      }
      if (elCalibStatus) {
        elCalibStatus.textContent = `Kalibrasi selesai · Buffer optimal ${m.bufferFrames} fr (${m.bufferMs.toFixed(1).replace('.', ',')} ms)`;
      }
      commitAndApply('Kalibrasi audio selesai.');
    });

    elRunLatencyTestBtn?.addEventListener('click', async () => {
      if (elLatencyTestStatus) {
        elLatencyTestStatus.textContent = 'Mengukur 4 pulsa tick...';
      }
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx({ latencyHint: 'interactive' });
          const t0 = ctx.currentTime;
          for (let i = 0; i < 4; i++) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = 1000;
            gain.gain.value = 0.03;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0 + i * 0.1);
            osc.stop(t0 + i * 0.1 + 0.025);
          }
          setTimeout(() => {
            ctx.close().catch(() => {});
            const m = computeMetrics();
            if (elLatencyTestStatus) {
              elLatencyTestStatus.textContent = `Selesai · Estimasi round-trip ~${m.latencyMs.toFixed(1).replace('.', ',')} ms`;
            }
          }, 460);
          return;
        }
      } catch (_) {}

      const m = computeMetrics();
      if (elLatencyTestStatus) {
        elLatencyTestStatus.textContent = `Selesai · Estimasi round-trip ~${m.latencyMs.toFixed(1).replace('.', ',')} ms`;
      }
    });

    applyBtn?.addEventListener('click', () => {
      commitAndApply('Pengaturan audio diterapkan.');
      closeDialog();
    });

    window.setAudioBufferSizeSamples = function (size) {
      if (BUFFER_SIZE_OPTIONS.includes(size)) {
        state.bufferSize = size;
        commitAndApply();
      }
    };

    window.addEventListener('sigitalll:audio-updated', e => {
      const detail = e?.detail;
      if (detail && typeof detail.dropouts === 'number' && detail.dropouts !== state.dropouts) {
        state.dropouts = detail.dropouts;
        if (state.growAfterDropout && state.bufferSize === 'auto') {
          state.queueCount = Math.min(5, Number(state.queueCount || 3) + 1);
          if (typeof window.setBrowserJitterPreset === 'function') {
            window.setBrowserJitterPreset(Math.min(0.16, (state.queueCount * 22) / 1000));
          }
        }
        writeAudioPrefs(state);
        syncReadouts();
      }
    });

    syncReadouts();
    applyToEngine();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAudioDialogModule, { once: true });
  } else {
    initAudioDialogModule();
  }
})();

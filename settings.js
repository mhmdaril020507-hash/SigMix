(() => {
  'use strict';

  const STORAGE_KEY = 'sigitalll_mixer_settings_v1';
  const USB_PROFILES_KEY = 'sigitalll_usb_profiles_v1';
  const MAX_BROWSER_GAIN = 2.5;
  const MIN_SPLIT_WEIGHT = 0.15;
  const MAX_SPLIT_WEIGHT = 0.85;

  const defaultSettings = {
    language: 'id',
    jitterPreset: 0.38,
    browserGain: 2.0,
    autoResume: true,
    splitWeight: 0.48,
    homeUrl: 'home',
    activeUsbProfileKey: ''
  };

  const TRANSLATIONS = {
    id: {
      tipHeadphone: 'Tips: disarankan menggunakan headphone untuk monitoring',
      connectMic: 'Hubungkan microphone',
      connectGuest: 'Hubungkan guest',
      noDevice: 'Belum ada perangkat terhubung',
      browserGuide: 'Putar video di browser; gunakan volume YouTube dan fader Channel 3 untuk mengatur level suara.',
      browserAudioNoteIdle: 'Putar video di browser agar audio masuk ke Channel 3.',
      browserAudioNoteActive: 'Audio browser aktif di Channel 3',
      chooseAudio: 'Pilih file audio',
      loadSfx: 'Muat SFX / jingle',
      padReady: 'Siap',
      helpTitle: 'Siap untuk live?',
      helpStep1: 'Mixer aktif otomatis saat aplikasi dibuka.',
      helpStep2: 'Hubungkan microphone di Channel 1 & 2. Efek vokal tersedia pada knob tiap channel.',
      helpStep3: 'Buka menu Browser di atas lalu putar video agar masuk ke Channel 3.',
      helpStep4: 'Channel 4: pilih file audio lokal untuk diputar lewat mixer.',
      helpStep5: 'Channel Pad dan Aux 1–4 mengatur level soundboard serta routing atau monitoring channel.',
      helpOk: 'MENGERTI',
      settingsTitle: 'Pengaturan Mixer & Browser',
      secAudioBrowser: 'Audio & Browser (Channel 3)',
      secUsbProfile: 'Profil Khusus Interface USB',
      usbProfileLabel: 'Perangkat USB Tersimpan',
      usbProfileDefault: 'Otomatis / Perangkat Aktif',
      langLabel: 'Bahasa / Language',
      jitterLabel: 'Preset Jitter Buffer PCM',
      jitterLow: 'Low Latency (0.25s)',
      jitterBalanced: 'Balanced (0.38s)',
      jitterSafe: 'Extra Safe / Anti-Stall (0.55s)',
      gainLabel: 'Gain Bawaan Browser',
      autoResumeLabel: 'Auto-Resume Audio saat Kembali',
      secSplitDisplay: 'Split Screen & Tampilan',
      splitLabel: 'Tinggi Default Panel Browser',
      splitSmall: 'Kecil (35%)',
      splitMedium: 'Sedang (48%)',
      splitLarge: 'Besar (62%)',
      homeUrlLabel: 'URL Beranda (Tombol ⌂)',
      homeShortcut: 'Halaman Pintasan Bawaan',
      homeYoutube: 'YouTube Mobile (m.youtube.com)',
      homeGoogle: 'Google',
      secQuickPreset: 'Preset Mixer Cepat',
      presetSholawat: 'Vocal / Live',
      presetDj: 'DJ / Musik',
      resetSettings: 'Reset Pengaturan',
      saveSettings: 'Simpan & Terapkan',
      resetMixToast: 'Semua level dan efek dikembalikan ke pengaturan awal.',
      settingsSavedToast: 'Pengaturan mixer dan browser disimpan.',
      settingsResetToast: 'Pengaturan dikembalikan ke bawaan.',
      presetVocalToast: 'Preset Vocal / Live diterapkan.',
      presetDjToast: 'Preset DJ / Musik diterapkan.',
      usbProfileResetToast: 'Profil perangkat USB direset.'
    },
    en: {
      tipHeadphone: 'Tip: headphone monitoring is recommended',
      connectMic: 'Connect microphone',
      connectGuest: 'Connect guest',
      noDevice: 'No device connected',
      browserGuide: 'Play a video in the browser; use the YouTube volume and Channel 3 fader to adjust audio level.',
      browserAudioNoteIdle: 'Play a video in the browser to route audio to Channel 3.',
      browserAudioNoteActive: 'Browser audio active on Channel 3',
      chooseAudio: 'Choose an audio file',
      loadSfx: 'Load SFX / jingle',
      padReady: 'Ready',
      helpTitle: 'Ready to go live?',
      helpStep1: 'The mixer activates automatically when the app opens.',
      helpStep2: 'Connect microphones on Channels 1 & 2. Voice effects are on each channel knob.',
      helpStep3: 'Open the Browser menu above and play a video to route it to Channel 3.',
      helpStep4: 'Channel 4: select a local audio file to play through the mixer.',
      helpStep5: 'Pad and Aux 1–4 control soundboard level as well as channel routing and monitoring.',
      helpOk: 'GOT IT',
      settingsTitle: 'Mixer & Browser Settings',
      secAudioBrowser: 'Audio & Browser (Channel 3)',
      secUsbProfile: 'USB Interface Custom Profile',
      usbProfileLabel: 'Saved USB Device',
      usbProfileDefault: 'Auto / Active Device',
      langLabel: 'Language / Bahasa',
      jitterLabel: 'PCM Jitter Buffer Preset',
      jitterLow: 'Low Latency (0.25s)',
      jitterBalanced: 'Balanced (0.38s)',
      jitterSafe: 'Extra Safe / Anti-Stall (0.55s)',
      gainLabel: 'Default Browser Gain',
      autoResumeLabel: 'Auto-Resume Audio on Return',
      secSplitDisplay: 'Split Screen & Display',
      splitLabel: 'Default Browser Panel Height',
      splitSmall: 'Small (35%)',
      splitMedium: 'Medium (48%)',
      splitLarge: 'Large (62%)',
      homeUrlLabel: 'Home URL (⌂ Button)',
      homeShortcut: 'Default Shortcut Page',
      homeYoutube: 'YouTube Mobile (m.youtube.com)',
      homeGoogle: 'Google',
      secQuickPreset: 'Quick Mixer Presets',
      presetSholawat: 'Vocal / Live',
      presetDj: 'DJ / Music',
      resetSettings: 'Reset Settings',
      saveSettings: 'Save & Apply',
      resetMixToast: 'All levels and effects have been reset to default.',
      settingsSavedToast: 'Mixer and browser settings saved.',
      settingsResetToast: 'Settings restored to default.',
      presetVocalToast: 'Vocal / Live preset applied.',
      presetDjToast: 'DJ / Music preset applied.',
      usbProfileResetToast: 'USB device profile reset.'
    }
  };

  function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
  }

  function callAndroidBridge(methodName, ...args) {
    const bridge = window.AndroidBridge;
    if (!bridge || typeof bridge[methodName] !== 'function') return false;
    try {
      bridge[methodName](...args);
      return true;
    } catch (_) {
      return false;
    }
  }

  function initSettingsModule() {
    const dialog = document.getElementById('settingsDialog');
    const openBtn = document.getElementById('openSettingsButton') || document.querySelector('.top-tab[data-tab="settings"]');
    const closeBtn = document.getElementById('closeSettingsButton');
    const saveBtn = document.getElementById('saveSettingsButton');
    const resetBtn = document.getElementById('resetSettingsButton');
    const resetUsbProfileBtn = document.getElementById('resetUsbProfileButton');

    const elLang = document.getElementById('setLanguage');
    const elJitter = document.getElementById('setJitterPreset');
    const elGain = document.getElementById('setBrowserGain');
    const elAutoResume = document.getElementById('setAutoResume');
    const elSplit = document.getElementById('setSplitWeight');
    const elHomeUrl = document.getElementById('setHomeUrl');
    const elUsbProfile = document.getElementById('setUsbProfile');
    const elUsbProfileStatus = document.getElementById('audioUsbProfileStatus');

    let previousActiveTab = 'scene';
    let isSyncingGainForm = false;

    function showToast(msg) {
      if (!msg) return;
      if (typeof window.showToast === 'function') {
        window.showToast(msg);
        return;
      }
      const toastEl = document.getElementById('toast');
      if (toastEl) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastEl._hideTimer);
        toastEl._hideTimer = setTimeout(() => {
          toastEl.classList.remove('show');
        }, 3000);
      }
    }

    function getCurrentActiveTab() {
      const active = document.querySelector('.top-tab[data-tab].active');
      const tab = active?.dataset.tab || 'scene';
      return tab === 'settings' || tab === 'audio' ? 'scene' : tab;
    }

    function setActiveTab(tabName) {
      const tabs = document.querySelectorAll('.top-tab[data-tab]');
      if (!tabs.length) return;
      const targetExists = [...tabs].some(t => t.dataset.tab === tabName);
      const resolved = targetExists ? tabName : tabs[0].dataset.tab;
      tabs.forEach(tab => {
        const isMatch = tab.dataset.tab === resolved;
        tab.classList.toggle('active', isMatch);
        tab.setAttribute('aria-pressed', String(isMatch));
      });
    }

    function loadUsbProfiles() {
      try {
        const raw = localStorage.getItem(USB_PROFILES_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (_) {
        return {};
      }
    }

    function saveUsbProfiles(profiles) {
      try {
        localStorage.setItem(USB_PROFILES_KEY, JSON.stringify(profiles));
      } catch (_) {}
    }

    function normalizeSettings(rawObj) {
      const parsed = rawObj && typeof rawObj === 'object' ? rawObj : {};
      return {
        language: parsed.language === 'en' ? 'en' : 'id',
        jitterPreset: clampNumber(parsed.jitterPreset, 0.05, 2.0, defaultSettings.jitterPreset),
        browserGain: clampNumber(parsed.browserGain, 0, MAX_BROWSER_GAIN, defaultSettings.browserGain),
        autoResume: typeof parsed.autoResume === 'boolean' ? parsed.autoResume : defaultSettings.autoResume,
        splitWeight: clampNumber(parsed.splitWeight, MIN_SPLIT_WEIGHT, MAX_SPLIT_WEIGHT, defaultSettings.splitWeight),
        homeUrl: typeof parsed.homeUrl === 'string' && parsed.homeUrl.trim()
          ? parsed.homeUrl.trim()
          : defaultSettings.homeUrl,
        activeUsbProfileKey: typeof parsed.activeUsbProfileKey === 'string' ? parsed.activeUsbProfileKey : ''
      };
    }

    function loadSettings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...defaultSettings };
        return normalizeSettings(JSON.parse(raw));
      } catch (_) {
        return { ...defaultSettings };
      }
    }

    function saveSettings(cfg) {
      const clean = normalizeSettings(cfg);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      } catch (_) {}
      return clean;
    }

    function updateUsbProfileStatusText(cfg) {
      if (!elUsbProfileStatus) return;
      const profiles = loadUsbProfiles();
      const activeKey = cfg?.activeUsbProfileKey || '';
      const activeProf = activeKey ? profiles[activeKey] : null;
      if (activeProf?.label) {
        elUsbProfileStatus.textContent = activeProf.label;
      } else if (activeKey) {
        elUsbProfileStatus.textContent = activeKey.slice(0, 20);
      } else {
        elUsbProfileStatus.textContent = window.getMixerText('usbProfileDefault', 'Otomatis / Perangkat Aktif');
      }
    }

    function populateUsbProfileDropdown(selectedKey = '') {
      if (!elUsbProfile) return;
      const profiles = loadUsbProfiles();
      const prev = selectedKey || elUsbProfile.value || '';

      elUsbProfile.innerHTML = '';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = window.getMixerText('usbProfileDefault', 'Otomatis / Perangkat Aktif');
      elUsbProfile.appendChild(defOpt);

      Object.entries(profiles).forEach(([key, prof]) => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = prof?.label || key;
        elUsbProfile.appendChild(opt);
      });

      if (prev && [...elUsbProfile.options].some(o => o.value === prev)) {
        elUsbProfile.value = prev;
      } else {
        elUsbProfile.value = '';
      }
    }

    function applyLanguage(lang, activeCfg = null) {
      const safeLang = lang === 'en' ? 'en' : 'id';
      const dict = TRANSLATIONS[safeLang] || TRANSLATIONS.id;
      document.documentElement.lang = safeLang;

      document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key && Object.prototype.hasOwnProperty.call(dict, key)) {
          el.textContent = dict[key];
        }
      });

      window.__sigitalllLang = safeLang;
      window.__sigitalllStrings = dict;
      const cfg = activeCfg ? normalizeSettings(activeCfg) : loadSettings();
      populateUsbProfileDropdown(cfg.activeUsbProfileKey);
      updateUsbProfileStatusText(cfg);
    }

    window.getMixerText = function(key, fallback = '') {
      const lang = window.__sigitalllLang === 'en' ? 'en' : 'id';
      return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.id?.[key] ?? fallback;
    };

    window.registerUsbDeviceProfile = function(deviceInfo) {
      if (!deviceInfo) return '';
      const key = deviceInfo.deviceId
        ? `id:${deviceInfo.deviceId}`
        : `lbl:${String(deviceInfo.label || '').trim().toLowerCase()}`;
      if (!key || key === 'lbl:') return '';

      const profiles = loadUsbProfiles();
      const existing = profiles[key] || {};
      const curSettings = loadSettings();

      profiles[key] = {
        label: deviceInfo.label || existing.label || key,
        deviceId: deviceInfo.deviceId || existing.deviceId || '',
        bufferSamples: existing.bufferSamples ?? 128,
        sampleRateOverride: existing.sampleRateOverride ?? 'auto',
        directUsb: existing.directUsb ?? true,
        browserGain: existing.browserGain ?? curSettings.browserGain
      };
      saveUsbProfiles(profiles);
      populateUsbProfileDropdown(curSettings.activeUsbProfileKey || key);
      updateUsbProfileStatusText(curSettings);
      return key;
    };

    window.getActiveUsbProfile = function() {
      const cur = loadSettings();
      if (!cur.activeUsbProfileKey) return null;
      const profiles = loadUsbProfiles();
      return profiles[cur.activeUsbProfileKey] || null;
    };

    window.resetActiveUsbProfile = function() {
      const cur = loadSettings();
      const profiles = loadUsbProfiles();
      if (cur.activeUsbProfileKey && profiles[cur.activeUsbProfileKey]) {
        delete profiles[cur.activeUsbProfileKey];
        saveUsbProfiles(profiles);
      }
      const nextCfg = saveSettings({ ...cur, activeUsbProfileKey: '' });
      syncForm(nextCfg);
      applySettingsToApp(nextCfg, false);
    };

    function syncForm(cfg) {
      const clean = normalizeSettings(cfg);
      isSyncingGainForm = true;
      try {
        if (elLang) elLang.value = clean.language;
        if (elJitter) elJitter.value = String(clean.jitterPreset);
        if (elGain) elGain.value = String(clean.browserGain);
        if (elAutoResume) elAutoResume.checked = Boolean(clean.autoResume);
        if (elSplit) elSplit.value = String(clean.splitWeight);
        if (elHomeUrl) elHomeUrl.value = String(clean.homeUrl);
        populateUsbProfileDropdown(clean.activeUsbProfileKey);
        updateUsbProfileStatusText(clean);
      } finally {
        isSyncingGainForm = false;
      }
    }

    function openSettingsDialog() {
      previousActiveTab = getCurrentActiveTab();
      syncForm(loadSettings());
      setActiveTab('settings');
      if (dialog && typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else if (dialog) {
        dialog.setAttribute('open', '');
      }
    }

    function closeSettingsDialog() {
      if (dialog && typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else if (dialog) {
        dialog.removeAttribute('open');
      }
      setActiveTab(previousActiveTab || 'scene');
    }

    function applySettingsToApp(cfg, persistUsbProfile = false) {
      const clean = normalizeSettings(cfg);
      applyLanguage(clean.language, clean);

      if (typeof window.setBrowserSourceLevel === 'function') {
        window.setBrowserSourceLevel(clean.browserGain);
      }

      if (typeof window.setBrowserJitterPreset === 'function') {
        window.setBrowserJitterPreset(clean.jitterPreset);
      }
      if (window.BrowserAudioController && typeof window.BrowserAudioController.configure === 'function') {
        window.BrowserAudioController.configure({ jitterSec: clean.jitterPreset });
      }

      if (typeof window.setMixerAutoResume === 'function') {
        window.setMixerAutoResume(Boolean(clean.autoResume));
      }

      if (persistUsbProfile && clean.activeUsbProfileKey) {
        const profiles = loadUsbProfiles();
        const existing = profiles[clean.activeUsbProfileKey];
        if (existing) {
          profiles[clean.activeUsbProfileKey] = {
            ...existing,
            browserGain: clean.browserGain
          };
          saveUsbProfiles(profiles);
        }
      }

      const normVol01 = clampNumber(clean.browserGain / MAX_BROWSER_GAIN, 0, 1, 0);
      callAndroidBridge('setBrowserVolume', normVol01);
      callAndroidBridge('setSplitWeight', clean.splitWeight);
      callAndroidBridge('setHomeUrl', clean.homeUrl);

      window.__sigitalllMixerSettings = { ...clean };
      updateUsbProfileStatusText(clean);

      try {
        window.dispatchEvent(new CustomEvent('sigitalll:settings-updated', { detail: { ...clean } }));
      } catch (_) {}
    }

    function applyQuickPresetState(mode) {
      if (typeof window.importMixerState !== 'function') return false;
      try {
        if (mode === 'vocal') {
          window.importMixerState({
            inputRoute: '1+2',
            channels: {
              1: { level: 82, pan: 0, mute: false, solo: false, inserts: { strip: true, tune: true, dist: false, mega: false, trem: false, pan: false } },
              2: { level: 80, pan: 0, mute: false, solo: false, inserts: { strip: true, tune: true, dist: false, mega: false, trem: false, pan: false } },
              3: { level: 68, pan: 0, mute: false, solo: false, inserts: { trans: false, eq: true, wide: false, duck: true } },
              5: { level: 84, mute: false, solo: false }
            }
          });
          return true;
        }
        if (mode === 'dj') {
          window.importMixerState({
            inputRoute: '1',
            channels: {
              1: { level: 76, pan: 0, mute: false, solo: false, inserts: { strip: true, tune: false, dist: false, mega: false, trem: false, pan: false } },
              3: { level: 86, pan: 0, mute: false, solo: false, inserts: { trans: true, eq: true, wide: true, duck: false } },
              4: { level: 84, pan: 0, mute: false, solo: false, inserts: { trans: true, eq: true, wide: true, duck: false } },
              5: { level: 88, mute: false, solo: false }
            }
          });
          return true;
        }
      } catch (_) {}
      return false;
    }

    window.exportMixerConfigJson = function() {
      return JSON.stringify({
        settings: loadSettings(),
        usbProfiles: loadUsbProfiles(),
        mixer: typeof window.exportMixerState === 'function' ? window.exportMixerState() : null
      }, null, 2);
    };

    const initial = loadSettings();
    syncForm(initial);
    applySettingsToApp(initial, false);

    elUsbProfile?.addEventListener('change', () => {
      const key = elUsbProfile.value;
      const cur = loadSettings();
      if (!key) {
        const updated = saveSettings({ ...cur, activeUsbProfileKey: '' });
        applySettingsToApp(updated, false);
        return;
      }
      const profiles = loadUsbProfiles();
      const prof = profiles[key];
      const nextCfg = saveSettings({
        ...cur,
        activeUsbProfileKey: key,
        browserGain: typeof prof?.browserGain === 'number' ? prof.browserGain : cur.browserGain
      });
      syncForm(nextCfg);
      applySettingsToApp(nextCfg, false);
    });

    resetUsbProfileBtn?.addEventListener('click', () => {
      window.resetActiveUsbProfile();
      showToast(window.getMixerText('usbProfileResetToast'));
    });

    elGain?.addEventListener('change', () => {
      if (isSyncingGainForm) return;
      const val = clampNumber(elGain.value, 0, MAX_BROWSER_GAIN, 0);
      const cur = loadSettings();
      const nextCfg = saveSettings({ ...cur, browserGain: val });
      applySettingsToApp(nextCfg, true);
    });

    elLang?.addEventListener('change', () => {
      applyLanguage(elLang.value, loadSettings());
    });

    openBtn?.addEventListener('click', openSettingsDialog);
    closeBtn?.addEventListener('click', closeSettingsDialog);
    dialog?.addEventListener('close', () => setActiveTab(previousActiveTab || 'scene'));

    saveBtn?.addEventListener('click', () => {
      const next = saveSettings({
        language: elLang?.value === 'en' ? 'en' : 'id',
        jitterPreset: elJitter?.value ?? defaultSettings.jitterPreset,
        browserGain: elGain?.value ?? defaultSettings.browserGain,
        autoResume: Boolean(elAutoResume?.checked),
        splitWeight: elSplit?.value ?? defaultSettings.splitWeight,
        homeUrl: elHomeUrl?.value ?? defaultSettings.homeUrl,
        activeUsbProfileKey: elUsbProfile?.value ?? ''
      });
      applySettingsToApp(next, true);
      closeSettingsDialog();
      showToast(window.getMixerText('settingsSavedToast'));
    });

    resetBtn?.addEventListener('click', () => {
      const cleanDefault = saveSettings(defaultSettings);
      syncForm(cleanDefault);
      applySettingsToApp(cleanDefault, false);
      showToast(window.getMixerText('settingsResetToast'));
    });

    document.getElementById('presetSholawat')?.addEventListener('click', () => {
      const cfg = saveSettings({ ...loadSettings(), jitterPreset: 0.45, browserGain: 2.0 });
      syncForm(cfg);
      applySettingsToApp(cfg, true);
      applyQuickPresetState('vocal');
      closeSettingsDialog();
      showToast(window.getMixerText('presetVocalToast'));
    });

    document.getElementById('presetDj')?.addEventListener('click', () => {
      const cfg = saveSettings({ ...loadSettings(), jitterPreset: 0.38, browserGain: 2.2 });
      syncForm(cfg);
      applySettingsToApp(cfg, true);
      applyQuickPresetState('dj');
      closeSettingsDialog();
      showToast(window.getMixerText('presetDjToast'));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSettingsModule, { once: true });
  } else {
    initSettingsModule();
  }
})();

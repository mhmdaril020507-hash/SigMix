(() => {
  'use strict';

  const STORAGE_KEY = 'sigitalll_scene_preset_v1';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const SCENE_PRESETS = {
    live: {
      label: 'Live Streaming',
      faders: {
        1: 81,
        2: 79,
        11: 76,
        3: 66,
        4: 70,
        6: 76,
        7: 78,
        8: 78,
        9: 78,
        10: 78,
        5: 84
      },
      sends: {
        1: { echo: 15, reverb: 10, harm: 0, chorus: 6 },
        2: { echo: 15, reverb: 10, harm: 0, chorus: 6 }
      },
      inserts: {
        '1:strip': true,
        '1:tune': true,
        '1:dist': false,
        '1:mega': false,
        '1:trem': false,
        '1:pan': false,
        '2:strip': true,
        '2:tune': true,
        '2:dist': false,
        '2:mega': false,
        '2:trem': false,
        '2:pan': false,
        '3:eq': true,
        '3:duck': true,
        '3:wide': false,
        '3:trans': false,
        '4:eq': true,
        '4:duck': true,
        '4:wide': false,
        '4:trans': false
      },
      mutes: { 1: false, 2: false, 11: false, 3: false, 4: false, 6: false, 5: false }
    },
    podcast: {
      label: 'Podcast',
      faders: {
        1: 83,
        2: 81,
        11: 79,
        3: 55,
        4: 58,
        6: 62,
        7: 74,
        8: 74,
        9: 74,
        10: 74,
        5: 82
      },
      sends: {
        1: { echo: 0, reverb: 0, harm: 0, chorus: 0 },
        2: { echo: 0, reverb: 0, harm: 0, chorus: 0 }
      },
      inserts: {
        '1:strip': true,
        '1:tune': false,
        '1:dist': false,
        '1:mega': false,
        '1:trem': false,
        '1:pan': false,
        '2:strip': true,
        '2:tune': false,
        '2:dist': false,
        '2:mega': false,
        '2:trem': false,
        '2:pan': false,
        '3:eq': true,
        '3:duck': true,
        '3:wide': false,
        '3:trans': false,
        '4:eq': true,
        '4:duck': true,
        '4:wide': false,
        '4:trans': false
      },
      mutes: { 1: false, 2: false, 11: false, 3: false, 4: false, 6: false, 5: false }
    },
    karaoke: {
      label: 'Karaoke',
      faders: {
        1: 84,
        2: 82,
        11: 75,
        3: 82,
        4: 84,
        6: 78,
        7: 84,
        8: 84,
        9: 80,
        10: 82,
        5: 86
      },
      sends: {
        1: { echo: 35, reverb: 30, harm: 10, chorus: 20 },
        2: { echo: 35, reverb: 30, harm: 10, chorus: 20 }
      },
      inserts: {
        '1:strip': true,
        '1:tune': true,
        '1:dist': false,
        '1:mega': false,
        '1:trem': false,
        '1:pan': false,
        '2:strip': true,
        '2:tune': true,
        '2:dist': false,
        '2:mega': false,
        '2:trem': false,
        '2:pan': false,
        '3:eq': true,
        '3:duck': false,
        '3:wide': true,
        '3:trans': false,
        '4:eq': true,
        '4:duck': false,
        '4:wide': true,
        '4:trans': false
      },
      mutes: { 1: false, 2: false, 11: false, 3: false, 4: false, 6: false, 5: false }
    }
  };

  function notify(msg) {
    if (!msg) return;
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
      return;
    }
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 2800);
  }

  function updateKnobVisual(rangeEl, value) {
    const num = Math.max(0, Math.min(100, Number(value) || 0));
    rangeEl.value = String(num);
    const angle = -135 + (num / 100) * 270;
    const control = rangeEl.closest('.knob-control');
    const knob = control?.querySelector('.knob');
    const out = control?.querySelector('output');

    if (knob) {
      knob.style.setProperty('--knob-angle', `${angle.toFixed(1)}deg`);
      knob.style.setProperty('--knob-pct', String(num));
    }
    if (out) {
      out.textContent = `${String(Math.round(num)).padStart(2, '0')}%`;
    }
    rangeEl.dispatchEvent(new Event('input', { bubbles: true }));
    rangeEl.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setFaderValue(channelId, value) {
    const fader = $(`.channel-fader[data-channel="${channelId}"]`);
    if (!fader) return;
    fader.value = String(value);
    fader.dispatchEvent(new Event('input', { bubbles: true }));
    fader.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setInsertState(key, active) {
    const [ch, slot] = key.split(':');
    const btn = $(`.insert-slot[data-channel="${ch}"][data-insert="${slot}"]`);
    if (!btn) return;
    btn.classList.toggle('active', Boolean(active));
    btn.setAttribute('aria-pressed', String(Boolean(active)));
    btn.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setMuteState(channelId, muted) {
    const btn = $(`.mix-toggle.mute-toggle[data-channel="${channelId}"]`);
    if (!btn) return;
    const isCurrentlyMuted = btn.classList.contains('active');
    if (isCurrentlyMuted !== Boolean(muted)) {
      btn.click();
    }
  }

  function applyScenePreset(presetKey, silent = false) {
    const preset = SCENE_PRESETS[presetKey];
    if (!preset) return;

    Object.entries(preset.faders || {}).forEach(([ch, val]) => {
      setFaderValue(ch, val);
    });

    Object.entries(preset.sends || {}).forEach(([ch, fxMap]) => {
      Object.entries(fxMap || {}).forEach(([fxName, val]) => {
        const rangeEl = $(`.knob-control input[data-channel="${ch}"][data-fx="${fxName}"]`);
        if (rangeEl) updateKnobVisual(rangeEl, val);
      });
    });

    Object.entries(preset.inserts || {}).forEach(([key, active]) => {
      setInsertState(key, active);
    });

    Object.entries(preset.mutes || {}).forEach(([ch, muted]) => {
      setMuteState(ch, muted);
    });

    $$('[data-scene-preset]').forEach(btn => {
      const active = btn.dataset.scenePreset === presetKey;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    try {
      localStorage.setItem(STORAGE_KEY, presetKey);
    } catch (_) {}

    if (!silent) {
      notify(`Scene "${preset.label}" diterapkan`);
    }
  }

  function setScenePageVisible(visible) {
    const page = $('#scenePage');
    if (!page) return;
    page.hidden = !visible;
    page.setAttribute('aria-hidden', String(!visible));
    page.style.display = visible ? 'block' : 'none';
  }

  function syncScenePageWithTabs() {
    const recordOpen = Boolean($('#recordPanel') && !$('#recordPanel').hidden);
    const playerOpen = Boolean($('#playerPanel') && !$('#playerPanel').hidden);
    setScenePageVisible(!recordOpen && !playerOpen);
  }

  function buildScenePage() {
    if ($('#scenePage')) return;

    const grid = $('.channel-grid');
    if (!grid || !grid.parentNode) return;

    const page = document.createElement('section');
    page.id = 'scenePage';
    page.className = 'scene-page';
    page.setAttribute('aria-label', 'Halaman Scene');

    const bar = document.createElement('div');
    bar.id = 'scenePresetBar';
    bar.className = 'scene-preset-bar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Preset Scene Cepat');
    bar.style.cssText = [
      'display:flex',
      'flex-wrap:wrap',
      'align-items:center',
      'gap:8px',
      'margin:8px 14px 4px',
      'padding:8px 12px',
      'border-radius:12px',
      'background:rgba(20,24,32,0.85)',
      'border:1px solid rgba(255,255,255,0.08)'
    ].join(';');

    const title = document.createElement('span');
    title.textContent = 'SCENE:';
    title.style.cssText = 'font-size:11px;font-weight:700;letter-spacing:0.08em;color:#94a3b8;margin-right:4px;';
    bar.appendChild(title);

    [
      { key: 'live', label: 'Live Streaming' },
      { key: 'podcast', label: 'Podcast' },
      { key: 'karaoke', label: 'Karaoke' }
    ].forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.scenePreset = item.key;
      btn.textContent = item.label;
      btn.addEventListener('click', () => applyScenePreset(item.key, false));
      bar.appendChild(btn);
    });

    page.appendChild(bar);
    grid.parentNode.insertBefore(page, grid);

    $$('.top-tab-bar .top-tab, #closeRecordPanelBtn, #closePlayerPanelBtn').forEach(el => {
      el.addEventListener('click', () => {
        requestAnimationFrame(syncScenePageWithTabs);
      });
    });

    syncScenePageWithTabs();
  }

  function init() {
    buildScenePage();

    let savedPreset = '';
    try {
      savedPreset = localStorage.getItem(STORAGE_KEY) || '';
    } catch (_) {}

    if (savedPreset && SCENE_PRESETS[savedPreset]) {
      $$('[data-scene-preset]').forEach(btn => {
        const active = btn.dataset.scenePreset === savedPreset;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

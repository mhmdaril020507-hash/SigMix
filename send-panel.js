(() => {
  'use strict';

  const MAX_SEND = 12;
  const MAX_SLOTS = 6;
  const MAX_INSERT_SLOTS = 6;
  const DRAG_DISTANCE_PX = 120;
  const SMOOTH_FACTOR = 0.28;
  const DOUBLE_TAP_MS = 320;

  const FX_OPTIONS = [
    { key: 'none', label: 'None' },
    { key: 'chorus', label: 'Chorus' },
    { key: 'echo', label: 'Delay' },
    { key: 'reverb', label: 'Reverb' },
    { key: 'harm', label: 'Harmony' },
  ];

  const INSERT_EFFECTS = [
    { id: 'autopan', name: 'AutoPan', category: 'modulation', cpu: null },
    { id: 'bass-booster', name: 'Bass booster', category: 'eq-tone', cpu: null },
    { id: 'channel-strip', name: 'Channel strip', category: 'eq-tone', cpu: null },
    { id: 'chorus', name: 'Chorus', category: 'modulation', cpu: null },
    { id: 'comp', name: 'Comp', category: 'dynamics', cpu: null },
    { id: 'de-esser', name: 'De-Esser', category: 'dynamics', cpu: null },
    { id: 'denoise', name: 'Denoise', category: 'utility', cpu: null },
    { id: 'distortion', name: 'Distortion', category: 'eq-tone', cpu: null },
    { id: 'ducking', name: 'Ducking', category: 'dynamics', cpu: null },
    { id: 'echo', name: 'Echo', category: 'time-space', cpu: null },
    { id: 'eq', name: 'EQ', category: 'eq-tone', cpu: null },
    { id: 'expander', name: 'Expander', category: 'dynamics', cpu: null },
    { id: 'feedback-killer', name: 'Feedback killer', category: 'utility', cpu: 'cpu sedang' },
    { id: 'flanger', name: 'Flanger', category: 'modulation', cpu: null },
    { id: 'harmonizer', name: 'Harmonizer', category: 'utility', cpu: null },
    { id: 'limiter', name: 'Limiter', category: 'dynamics', cpu: null },
    { id: 'megaphone', name: 'Megaphone', category: 'eq-tone', cpu: null },
    { id: 'meter-suite', name: 'Meter suite', category: 'utility', cpu: null },
    { id: 'multi-band', name: 'Multi band', category: 'dynamics', cpu: 'cpu sedang' },
    { id: 'phaser', name: 'Phaser', category: 'modulation', cpu: null },
    { id: 'pitch-corrector', name: 'Pitch corrector', category: 'utility', cpu: null },
    { id: 'reverb', name: 'Reverb', category: 'time-space', cpu: null },
    { id: 'stereo-wider', name: 'Stereo wider', category: 'modulation', cpu: null },
    { id: 'transposer', name: 'Transposer', category: 'utility', cpu: null },
    { id: 'tremolo', name: 'Tremolo', category: 'modulation', cpu: null },
    { id: 'unyson', name: 'Unyson', category: 'modulation', cpu: null },
  ];

  const CATEGORY_LABELS = {
    'modulation': 'Modulation',
    'eq-tone': 'EQ & Tone',
    'dynamics': 'Dynamics',
    'time-space': 'Time & Space',
    'utility': 'Utility & Pitch',
  };

  const DEFAULT_DETAIL_PARAMS = {
    mix: { label: 'Mix / Wet', min: 0, max: 100, step: 1, unit: '%', defaultValue: 65 },
    drive: { label: 'Drive', min: 0, max: 100, step: 1, unit: '%', defaultValue: 40 },
    tone: { label: 'Tone', min: 200, max: 12000, step: 10, unit: 'Hz', defaultValue: 3500 },
    rate: { label: 'Rate', min: 0.1, max: 12, step: 0.1, unit: 'Hz', defaultValue: 1.5 },
    depth: { label: 'Depth', min: 0, max: 100, step: 1, unit: '%', defaultValue: 45 },
    delayMs: { label: 'Delay Time', min: 5, max: 1200, step: 5, unit: 'ms', defaultValue: 260 },
    feedback: { label: 'Feedback', min: 0, max: 90, step: 1, unit: '%', defaultValue: 35 },
    threshold: { label: 'Threshold', min: -60, max: 0, step: 1, unit: 'dB', defaultValue: -18 },
    ratio: { label: 'Ratio', min: 1, max: 20, step: 0.5, unit: ':1', defaultValue: 4 },
    attack: { label: 'Attack', min: 0.5, max: 100, step: 0.5, unit: 'ms', defaultValue: 10 },
    release: { label: 'Release', min: 10, max: 500, step: 5, unit: 'ms', defaultValue: 120 },
    low: { label: 'Low', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    mid: { label: 'Mid', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    high: { label: 'High', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    pitch: { label: 'Pitch / Shift', min: -12, max: 12, step: 1, unit: 'st', defaultValue: 0 },
    sensitivity: { label: 'Sensitivity', min: 0, max: 100, step: 1, unit: '%', defaultValue: 50 },
  };

  const EFFECT_PARAM_SETS = {
    'autopan': ['rate', 'depth', 'mix'],
    'bass-booster': ['drive', 'low', 'mix'],
    'channel-strip': ['low', 'mid', 'high', 'threshold', 'mix'],
    'chorus': ['rate', 'depth', 'delayMs', 'mix'],
    'comp': ['threshold', 'ratio', 'attack', 'release', 'mix'],
    'de-esser': ['threshold', 'tone', 'mix'],
    'denoise': ['threshold', 'sensitivity', 'mix'],
    'distortion': ['drive', 'tone', 'mix'],
    'ducking': ['threshold', 'attack', 'release', 'mix'],
    'echo': ['delayMs', 'feedback', 'tone', 'mix'],
    'eq': ['low', 'mid', 'high'],
    'expander': ['threshold', 'ratio', 'release', 'mix'],
    'feedback-killer': ['sensitivity', 'mix'],
    'flanger': ['rate', 'depth', 'feedback', 'mix'],
    'harmonizer': ['pitch', 'tone', 'mix'],
    'limiter': ['threshold', 'release', 'mix'],
    'megaphone': ['drive', 'tone', 'mix'],
    'meter-suite': ['sensitivity'],
    'multi-band': ['low', 'mid', 'high', 'threshold', 'mix'],
    'phaser': ['rate', 'depth', 'feedback', 'mix'],
    'pitch-corrector': ['sensitivity', 'mix'],
    'reverb': ['delayMs', 'tone', 'mix'],
    'stereo-wider': ['depth', 'delayMs', 'mix'],
    'transposer': ['pitch', 'mix'],
    'tremolo': ['rate', 'depth', 'mix'],
    'unyson': ['depth', 'rate', 'mix'],
  };

  const EQD_BAND_META = [
    { index: 0, chip: 'B1', name: 'Band 1 (Low)', color: '#22d3ee', minHz: 25, maxHz: 500 },
    { index: 1, chip: 'B2', name: 'Band 2 (Low-Mid)', color: '#a855f7', minHz: 120, maxHz: 2500 },
    { index: 2, chip: 'B3', name: 'Band 3 (High-Mid)', color: '#facc15', minHz: 400, maxHz: 8000 },
    { index: 3, chip: 'B4', name: 'Band 4 (High)', color: '#fb923c', minHz: 1500, maxHz: 18000 },
  ];

  const EQD_PRESETS = {
    flat: {
      eqOn: true,
      hpfOn: false,
      hpfFreq: 60,
      bands: [
        { freq: 110, gain: 0, q: 2.0 },
        { freq: 450, gain: 0, q: 2.0 },
        { freq: 1370, gain: 0, q: 2.5 },
        { freq: 6500, gain: 0, q: 2.0 },
      ],
    },
    vocal: {
      eqOn: true,
      hpfOn: true,
      hpfFreq: 85,
      bands: [
        { freq: 130, gain: -2.0, q: 1.8 },
        { freq: 340, gain: -1.5, q: 2.2 },
        { freq: 2800, gain: 3.5, q: 2.4 },
        { freq: 8500, gain: 2.5, q: 1.6 },
      ],
    },
    warm: {
      eqOn: true,
      hpfOn: true,
      hpfFreq: 55,
      bands: [
        { freq: 115, gain: 4.0, q: 1.6 },
        { freq: 310, gain: 2.5, q: 1.8 },
        { freq: 1800, gain: -1.5, q: 2.2 },
        { freq: 7200, gain: 1.0, q: 1.8 },
      ],
    },
    bright: {
      eqOn: true,
      hpfOn: true,
      hpfFreq: 95,
      bands: [
        { freq: 120, gain: -1.5, q: 2.0 },
        { freq: 420, gain: -1.0, q: 2.2 },
        { freq: 2400, gain: 2.0, q: 2.0 },
        { freq: 9500, gain: 4.5, q: 1.4 },
      ],
    },
  };

  const EMPTY_PARAMS = Object.freeze({
    delayTime: 0,
    stereoSpread: 0,
    feedback: 0,
    damping: 0,
    highPass: 0,
    wetMix: 0,
  });

  const FX_FEATURE_CONFIGS = {
    none: { ...EMPTY_PARAMS, pingPong: false, maxGain: 0 },
    chorus: { delayTime: 24, stereoSpread: 35, feedback: 15, damping: 4800, highPass: 160, wetMix: 0, pingPong: false, maxGain: 0.45 },
    echo: { delayTime: 320, stereoSpread: 18, feedback: 42, damping: 3600, highPass: 180, wetMix: 0, pingPong: false, maxGain: 0.42 },
    reverb: { delayTime: 480, stereoSpread: 55, feedback: 52, damping: 3200, highPass: 150, wetMix: 0, pingPong: false, maxGain: 0.45 },
    harm: { delayTime: 18, stereoSpread: 22, feedback: 25, damping: 5200, highPass: 200, wetMix: 0, pingPong: false, maxGain: 0.5 },
  };

  const SEND_PRESETS = {
    slapback: { delayTime: 115, stereoSpread: 8, feedback: 22, damping: 4200, highPass: 220, wetMix: 3, pingPong: false },
    vocal: { delayTime: 320, stereoSpread: 18, feedback: 42, damping: 3600, highPass: 180, wetMix: 4, pingPong: false },
    dub: { delayTime: 460, stereoSpread: 28, feedback: 64, damping: 2200, highPass: 140, wetMix: 6, pingPong: true },
    ambient: { delayTime: 620, stereoSpread: 36, feedback: 58, damping: 5400, highPass: 200, wetMix: 5, pingPong: true },
  };

  const DEFAULT_SLOT_MAP = {
    1: { fx: 'none', label: 'None', wetMix: 0 },
    2: { fx: 'chorus', label: 'Chorus', wetMix: 0 },
    3: { fx: 'echo', label: 'Delay', wetMix: 0 },
    4: { fx: 'reverb', label: 'Reverb', wetMix: 0 },
    5: { fx: 'none', label: 'None', wetMix: 0 },
    6: { fx: 'none', label: 'None', wetMix: 0 },
  };

  const slotStates = Object.create(null);
  const insertStates = Object.create(null);
  const insertDetailStates = Object.create(null);
  const initialDomSnapshots = Object.create(null);

  const sendState = {
    activeChannel: 1,
    activeSlot: 1,
  };

  let pickerEl = null;
  let pickerTriggerEl = null;
  let floatingFaderEl = null;
  let floatingFaderSize = { width: 0, height: 0 };
  let activeSendDrag = null;
  let dragRafId = 0;
  let pendingDragEvent = null;
  let isApplyingGraph = false;
  let singleClickTimer = 0;
  let lastTapAt = 0;
  let lastTapKey = '';
  let openDetailForSlotFn = null;
  let eqDetailApi = null;

  function isDoubleTap(key) {
    const now = Date.now();
    if (lastTapKey === key && now - lastTapAt <= DOUBLE_TAP_MS) {
      lastTapAt = 0;
      lastTapKey = '';
      return true;
    }
    lastTapAt = now;
    lastTapKey = key;
    return false;
  }

  function normalizeFxKey(fxKey) {
    const key = String(fxKey || 'none').trim().toLowerCase();
    return key in FX_FEATURE_CONFIGS ? key : 'none';
  }

  function getFxLabel(fxKey) {
    const clean = normalizeFxKey(fxKey);
    return FX_OPTIONS.find((o) => o.key === clean)?.label || 'None';
  }

  function cloneParams(src) {
    return {
      delayTime: Number(src?.delayTime ?? 0),
      stereoSpread: Number(src?.stereoSpread ?? 0),
      feedback: Number(src?.feedback ?? 0),
      damping: Number(src?.damping ?? 0),
      highPass: Number(src?.highPass ?? 0),
      wetMix: Number(src?.wetMix ?? 0),
    };
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function getSlotKey(channelNum = sendState.activeChannel, slotNum = sendState.activeSlot) {
    return `ch${Number(channelNum) || 1}:slot${Number(slotNum) || 1}`;
  }

  function getChannelIndexForRow(rowEl) {
    if (!rowEl) return 1;
    const directCh =
      rowEl.dataset?.sendsChannel ||
      rowEl.dataset?.channel ||
      rowEl.closest?.('[data-sends-channel]')?.dataset?.sendsChannel ||
      rowEl.closest?.('[data-channel]')?.dataset?.channel;
    if (directCh) return Number(directCh) || 1;
    const allRows = [...document.querySelectorAll('.fx-section .knob-row, .knob-row[data-sends-channel]')];
    const foundIdx = allRows.indexOf(rowEl);
    return foundIdx >= 0 ? foundIdx + 1 : 1;
  }

  function resolveChannelFromSlotEl(slotEl) {
    if (!slotEl) return sendState.activeChannel || 1;
    const direct =
      slotEl.dataset?.channel ||
      slotEl.closest?.('[data-sends-channel]')?.dataset?.sendsChannel ||
      slotEl.closest?.('[data-channel]')?.dataset?.channel;
    if (direct) return Number(direct) || 1;
    return getChannelIndexForRow(slotEl.closest?.('.knob-row'));
  }

  function findRowElement(channelNum) {
    const ch = Number(channelNum) || 1;
    return (
      document.querySelector(`.knob-row[data-sends-channel="${ch}"]`) ||
      document.querySelector(`.fx-section[data-channel="${ch}"] .knob-row`) ||
      document.querySelector(`[data-channel="${ch}"] .fx-section .knob-row`) ||
      null
    );
  }

  function findSlotElement(channelNum, slotNum) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    const direct =
      document.querySelector(`.knob-control[data-channel="${ch}"][data-send-slot="${sl}"]`) ||
      document.querySelector(`[data-channel="${ch}"] .knob-control[data-send-slot="${sl}"]`) ||
      document.querySelector(`.knob-row[data-sends-channel="${ch}"] .knob-control[data-send-slot="${sl}"]`) ||
      document.querySelector(`.channel-send-knob[data-channel="${ch}"][data-send-slot="${sl}"]`);
    if (direct) return direct;
    const rowEl = findRowElement(ch);
    if (!rowEl) return null;
    return rowEl.querySelector(`.knob-control[data-send-slot="${sl}"]`) || rowEl.querySelectorAll('.knob-control')[sl - 1] || null;
  }

  function readDomSlotDefaults(channelNum, slotNum) {
    const key = getSlotKey(channelNum, slotNum);
    if (initialDomSnapshots[key]) return initialDomSnapshots[key];
    const slotEl = findSlotElement(channelNum, slotNum);
    const def = DEFAULT_SLOT_MAP[slotNum] || { fx: 'none', label: 'None', wetMix: 0 };
    const inp = slotEl?.querySelector?.('input[type="range"]');
    const rawFx = slotEl?.dataset?.fx || slotEl?.dataset?.sendFx || inp?.dataset?.fx || def.fx;
    const snap = { fx: normalizeFxKey(rawFx), wetMix: 0 };
    initialDomSnapshots[key] = snap;
    return snap;
  }

  function ensureFloatingFader() {
    if (floatingFaderEl) return floatingFaderEl;
    const el = document.createElement('div');
    el.className = 'floating-fader-popup';
    el.hidden = true;
    el.innerHTML = `
      <span class="floating-fader-value" id="floatingFaderValue">0</span>
      <div class="floating-fader-track">
        <div class="floating-fader-fill" id="floatingFaderFill"></div>
        <div class="floating-fader-thumb" id="floatingFaderThumb"></div>
      </div>
      <span class="floating-fader-label" id="floatingFaderLabel">SEND</span>
    `;
    document.body.appendChild(el);
    floatingFaderEl = el;
    return el;
  }

  function positionFloatingFader(targetEl, anchorPoint = null, forceMeasure = false) {
    const popup = ensureFloatingFader();
    if (!targetEl && !anchorPoint) return;
    const wasHidden = popup.hidden;
    if (wasHidden) popup.hidden = false;
    if (forceMeasure || wasHidden || !floatingFaderSize.width) {
      const popRect = popup.getBoundingClientRect();
      floatingFaderSize = { width: popRect.width || 64, height: popRect.height || 160 };
    }
    const pad = 8;
    const gapX = 18;
    let refX;
    let refY;
    if (anchorPoint && Number.isFinite(anchorPoint.x) && Number.isFinite(anchorPoint.y)) {
      refX = anchorPoint.x;
      refY = anchorPoint.y;
    } else if (targetEl && targetEl.isConnected) {
      const rect = targetEl.getBoundingClientRect();
      refX = rect.right;
      refY = rect.top + rect.height / 2;
    } else {
      return;
    }
    let left = refX + gapX;
    if (left + floatingFaderSize.width > window.innerWidth - pad) {
      left = clamp(refX - floatingFaderSize.width - gapX, pad, Math.max(pad, window.innerWidth - floatingFaderSize.width - pad));
    }
    const top = clamp(refY - floatingFaderSize.height / 2, pad, Math.max(pad, window.innerHeight - floatingFaderSize.height - pad));
    popup.style.left = `${Math.round(left)}px`;
    popup.style.top = `${Math.round(top)}px`;
  }

  function updateFloatingFader(targetEl, val, min, max, labelText, displayText, anchorPoint = null, shouldReposition = false) {
    const popup = ensureFloatingFader();
    const span = max - min || 1;
    const pct = clamp(((Number(val) - min) / span) * 100, 0, 100);
    const valEl = popup.querySelector('#floatingFaderValue');
    const fillEl = popup.querySelector('#floatingFaderFill');
    const thumbEl = popup.querySelector('#floatingFaderThumb');
    const lblEl = popup.querySelector('#floatingFaderLabel');
    if (valEl) valEl.textContent = displayText ?? String(Math.round(val));
    if (fillEl) fillEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    if (thumbEl) thumbEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    if (lblEl && labelText) lblEl.textContent = labelText;
    if (popup.hidden || shouldReposition) {
      positionFloatingFader(targetEl, anchorPoint, popup.hidden);
    }
  }

  function hideFloatingFader() {
    if (floatingFaderEl) floatingFaderEl.hidden = true;
  }

  function makeSlotEntry(channelNum, slotNum, fxKey = null, wetMixOverride = 0) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    const domDef = readDomSlotDefaults(ch, sl);
    const cleanFx = normalizeFxKey(fxKey ?? domDef.fx);
    if (cleanFx === 'none') {
      return {
        channel: ch,
        slot: sl,
        fx: 'none',
        label: 'None',
        enabled: false,
        bypassed: false,
        pingPong: false,
        preset: '',
        params: { ...EMPTY_PARAMS },
      };
    }
    const cfg = FX_FEATURE_CONFIGS[cleanFx] || FX_FEATURE_CONFIGS.echo;
    const params = cloneParams(cfg);
    const parsedWet = Number(wetMixOverride);
    params.wetMix = Math.round(clamp(Number.isFinite(parsedWet) ? parsedWet : 0, 0, MAX_SEND));
    return {
      channel: ch,
      slot: sl,
      fx: cleanFx,
      label: getFxLabel(cleanFx),
      enabled: params.wetMix > 0,
      bypassed: false,
      pingPong: false,
      preset: '',
      params,
    };
  }

  function getSlotState(channelNum = sendState.activeChannel, slotNum = sendState.activeSlot) {
    const key = getSlotKey(channelNum, slotNum);
    if (!slotStates[key]) slotStates[key] = makeSlotEntry(channelNum, slotNum, null, 0);
    return slotStates[key];
  }

  function clearSlotFeature(channelNum, slotNum) {
    const key = getSlotKey(channelNum, slotNum);
    slotStates[key] = makeSlotEntry(channelNum, slotNum, 'none', 0);
    return slotStates[key];
  }

  function createSlotElement(channelNum, slotNum) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    const wrap = document.createElement('div');
    wrap.className = 'knob-control';
    wrap.dataset.channel = String(ch);
    wrap.dataset.sendSlot = String(sl);
    wrap.dataset.fx = 'none';
    wrap.dataset.bypassed = 'false';
    wrap.innerHTML = `
      <button type="button" class="knob-name" data-send-picker-bound="1">None</button>
      <div class="knob"><i></i></div>
      <output>0</output>
      <input type="range" min="0" max="${MAX_SEND}" value="0" data-fx="none" data-channel="${ch}" tabindex="-1" />
    `;
    initChannelSendKnobDrag(wrap);
    return wrap;
  }

  function ensureSlotElement(channelNum, slotNum) {
    const ch = Number(channelNum) || 1;
    const sl = Number(slotNum) || 1;
    let el = findSlotElement(ch, sl);
    if (el) {
      setBarVisibility(el, true);
      return el;
    }
    const rowEl = findRowElement(ch);
    if (!rowEl) return null;
    el = createSlotElement(ch, sl);
    rowEl.appendChild(el);
    return el;
  }

  function setBarVisibility(ctrl, visible) {
    if (!ctrl) return;
    ctrl.hidden = !visible;
    if (visible) {
      ctrl.style.removeProperty('display');
      ctrl.removeAttribute('data-send-hidden');
    } else {
      ctrl.style.display = 'none';
      ctrl.setAttribute('data-send-hidden', 'true');
    }
  }

  function getEffectiveSlotFx(ch, ctrl, idx) {
    const sl = Number(ctrl.dataset.sendSlot) || idx + 1;
    const key = getSlotKey(ch, sl);
    const btnText = (ctrl.querySelector('.knob-name')?.textContent || '').trim().toLowerCase();
    if (btnText === 'none') {
      if (slotStates[key] && slotStates[key].fx !== 'none') clearSlotFeature(ch, sl);
      ctrl.dataset.fx = 'none';
      return 'none';
    }
    return normalizeFxKey(slotStates[key]?.fx ?? ctrl.dataset.fx ?? btnText);
  }

  function normalizeNoneBars(channelNum) {
    const ch = Number(channelNum) || sendState.activeChannel;
    const rowEl = findRowElement(ch);
    if (!rowEl) return;
    const controls = [...rowEl.querySelectorAll('.knob-control')];
    if (controls.length === 0) return;
    const fxList = controls.map((ctrl, idx) => getEffectiveSlotFx(ch, ctrl, idx));
    if (fxList.every((fx) => fx === 'none')) {
      controls.forEach((ctrl, idx) => setBarVisibility(ctrl, idx === 0));
      return;
    }
    let keptOneNone = false;
    controls.forEach((ctrl, idx) => {
      if (fxList[idx] === 'none') {
        setBarVisibility(ctrl, !keptOneNone);
        keptOneNone = true;
      } else {
        setBarVisibility(ctrl, true);
      }
    });
  }

  function appendOneNoneBarBelow(channelNum, afterSlotNum) {
    const ch = Number(channelNum) || sendState.activeChannel;
    const rowEl = findRowElement(ch);
    const controls = rowEl ? [...rowEl.querySelectorAll('.knob-control')] : [];
    const maxExistingSlot = controls.reduce(
      (max, c, idx) => Math.max(max, Number(c.dataset.sendSlot) || idx + 1),
      0
    );
    const nextSlot = Math.min(MAX_SLOTS, Math.max(Number(afterSlotNum) + 1, maxExistingSlot + 1));
    if (nextSlot <= afterSlotNum || nextSlot > MAX_SLOTS) return;
    clearSlotFeature(ch, nextSlot);
    const newEl = ensureSlotElement(ch, nextSlot);
    if (newEl) syncSlotVisual(ch, nextSlot, false, null, false);
  }

  function removeSlotFeature(channelNum, slotNum) {
    const ch = Number(channelNum) || sendState.activeChannel;
    const sl = Number(slotNum) || sendState.activeSlot;
    clearSlotFeature(ch, sl);
    findSlotElement(ch, sl)?.remove();
    normalizeNoneBars(ch);
    applyChannelAudioGraph(ch);
  }

  function pruneSlotBars(channelNum, maxBars = 3) {
    const ch = Number(channelNum) || sendState.activeChannel;
    const limit = Math.max(1, Number(maxBars) || 1);
    const rowEl = findRowElement(ch);
    if (!rowEl) return;
    [...rowEl.querySelectorAll('.knob-control')].forEach((bar, idx) => {
      if (idx >= limit) {
        const sl = Number(bar.dataset.sendSlot) || idx + 1;
        clearSlotFeature(ch, sl);
        bar.remove();
      }
    });
    normalizeNoneBars(ch);
    applyChannelAudioGraph(ch);
  }

  function getUsedFxInChannel(channelNum, excludeSlotNum) {
    const ch = Number(channelNum) || 1;
    const exSl = Number(excludeSlotNum);
    const used = new Set();
    for (let sl = 1; sl <= MAX_SLOTS; sl += 1) {
      if (sl === exSl) continue;
      const stateFx = normalizeFxKey(slotStates[getSlotKey(ch, sl)]?.fx);
      if (stateFx !== 'none') used.add(stateFx);
      const el = findSlotElement(ch, sl);
      if (el && !el.hidden && el.style.display !== 'none') {
        const domFx = normalizeFxKey(el?.dataset?.fx || el?.querySelector?.('input[type="range"]')?.dataset?.fx);
        if (domFx !== 'none') used.add(domFx);
      }
    }
    return used;
  }

  function resetAudioNode(ctx, node) {
    if (!node || !ctx || ctx.state === 'closed') return;
    if (node.gain) {
      node.gain.cancelScheduledValues(ctx.currentTime);
      node.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
    }
    if (node.feedback?.gain?.setTargetAtTime) {
      node.feedback.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
    }
    if (typeof node.setPingPong === 'function') node.setPingPong(false);
  }

  function applyChannelAudioGraph(channelNum) {
    if (isApplyingGraph) return;
    isApplyingGraph = true;
    try {
      const ch = Number(channelNum) || sendState.activeChannel;
      const core = window.__sigitalllCore;
      const ctx = core?.getContext?.();
      const chEffects = core?.channels?.get?.(ch)?.effects;
      if (!chEffects || !ctx || ctx.state === 'closed') return;

      const activeByFx = Object.create(null);
      for (let sl = 1; sl <= MAX_SLOTS; sl += 1) {
        const sState = slotStates[getSlotKey(ch, sl)];
        if (!sState) continue;
        const fxKey = normalizeFxKey(sState.fx);
        const wet = clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND);
        if (fxKey === 'none' || sState.bypassed || !sState.enabled || wet <= 0) continue;
        if (!activeByFx[fxKey] || wet > activeByFx[fxKey].wet) {
          activeByFx[fxKey] = { wet, sState };
        }
      }

      Object.entries(chEffects).forEach(([fxKey, node]) => {
        if (!node) return;
        const entry = activeByFx[fxKey];
        if (!entry) {
          resetAudioNode(ctx, node);
          return;
        }
        const { wet, sState } = entry;
        if (node.delayTime?.setTargetAtTime) {
          node.delayTime.setTargetAtTime(clamp(Number(sState.params.delayTime) || 0, 0, 2000) / 1000, ctx.currentTime, 0.01);
        }
        if (node.feedback?.gain?.setTargetAtTime) {
          node.feedback.gain.setTargetAtTime(clamp(Number(sState.params.feedback) || 0, 0, 95) / 100, ctx.currentTime, 0.01);
        }
        if (node.highPass?.frequency?.setTargetAtTime) {
          node.highPass.frequency.setTargetAtTime(clamp(Number(sState.params.highPass) || 20, 20, 20000), ctx.currentTime, 0.01);
        }
        if (node.damping?.frequency?.setTargetAtTime) {
          node.damping.frequency.setTargetAtTime(clamp(Number(sState.params.damping) || 8000, 200, 20000), ctx.currentTime, 0.01);
        }
        if (typeof node.setPingPong === 'function') node.setPingPong(Boolean(sState.pingPong));
        if (node.gain) {
          const maxGain = FX_FEATURE_CONFIGS[fxKey]?.maxGain ?? 0.42;
          node.gain.cancelScheduledValues(ctx.currentTime);
          node.gain.setTargetAtTime((wet / MAX_SEND) * maxGain, ctx.currentTime, 0.005);
        }
      });
    } finally {
      isApplyingGraph = false;
    }
  }

  function syncAudioNodeWetGain(channelNum, fxKey, wetVal, isEnabled) {
    const cleanFx = normalizeFxKey(fxKey);
    const core = window.__sigitalllCore;
    const ctx = core?.getContext?.();
    const chEffects = core?.channels?.get?.(Number(channelNum))?.effects;
    if (!chEffects || !ctx || ctx.state === 'closed') return;
    if (cleanFx === 'none') {
      applyChannelAudioGraph(channelNum);
      return;
    }
    const effectNode = chEffects[cleanFx];
    if (!effectNode) return;
    const safeWet = clamp(Number(wetVal) || 0, 0, MAX_SEND);
    if (!isEnabled || safeWet <= 0) {
      resetAudioNode(ctx, effectNode);
      return;
    }
    const maxGain = FX_FEATURE_CONFIGS[cleanFx]?.maxGain ?? 0.42;
    effectNode.gain?.cancelScheduledValues(ctx.currentTime);
    effectNode.gain?.setTargetAtTime((safeWet / MAX_SEND) * maxGain, ctx.currentTime, 0.003);
  }

  function syncSlotVisual(channelNum, slotNum, decreaseMarker = false, visualFloatVal = null, applyGraph = true) {
    const sState = getSlotState(channelNum, slotNum);
    const isNone = sState.fx === 'none';
    const isBypassed = !isNone && Boolean(sState.bypassed);
    const slotEl = findSlotElement(channelNum, slotNum);
    const clampedVal = isNone ? 0 : Math.round(clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND));
    const smoothSource = visualFloatVal !== null && Number.isFinite(Number(visualFloatVal))
      ? clamp(Number(visualFloatVal), 0, MAX_SEND)
      : clampedVal;
    const pct = isNone ? 0 : (smoothSource / MAX_SEND) * 100;

    if (slotEl) {
      slotEl.dataset.fx = sState.fx;
      slotEl.dataset.bypassed = String(isBypassed);
      slotEl.classList.toggle('is-bypassed', isBypassed);

      if (slotEl.classList.contains('channel-send-knob')) {
        slotEl.dataset.value = String(clampedVal);
        slotEl.setAttribute('aria-valuenow', String(clampedVal));
        slotEl.setAttribute('aria-valuemax', String(MAX_SEND));
        slotEl.style.setProperty('--pct', `${pct.toFixed(1)}%`);
        slotEl.style.setProperty('--angle', `${(-135 + pct * 2.7).toFixed(1)}deg`);
      } else {
        const nameEl = slotEl.querySelector('.knob-name');
        if (nameEl) {
          nameEl.textContent = sState.label;
          nameEl.dataset.sendPickerBound = '1';
          nameEl.classList.toggle('is-bypassed', isBypassed);
          nameEl.setAttribute('aria-pressed', String(!isBypassed));
        }

        const rangeInput = slotEl.querySelector('input[type="range"]');
        const knobEl = slotEl.querySelector('.knob');
        const outputEl = slotEl.querySelector('output');

        if (rangeInput) {
          rangeInput.dataset.fx = sState.fx;
          rangeInput.min = '0';
          rangeInput.max = String(MAX_SEND);
          rangeInput.value = String(clampedVal);
          rangeInput.dataset.prevFxVal = String(clampedVal);
        }

        if (knobEl) {
          knobEl.style.setProperty('--knob-angle', `${(-135 + pct * 2.7).toFixed(1)}deg`);
          knobEl.style.setProperty('--knob-pct', String(Math.round(pct)));
        }

        const active = !isNone && !isBypassed && clampedVal > 0;
        slotEl.classList.toggle('is-active', active);
        nameEl?.classList.toggle('active', active);

        if (outputEl) {
          if (isNone) outputEl.textContent = '0';
          else if (decreaseMarker) outputEl.textContent = '-';
          else if (isBypassed) outputEl.textContent = 'OFF';
          else outputEl.textContent = `${clampedVal}`;
        }
      }
    }

    if (applyGraph) applyChannelAudioGraph(channelNum);
  }

  function toggleSendSlotBypass(channelNum, slotNum) {
    const ch = Number(channelNum) || sendState.activeChannel;
    const sl = Number(slotNum) || sendState.activeSlot;
    const sState = getSlotState(ch, sl);
    if (!sState || sState.fx === 'none') return;
    sState.bypassed = !sState.bypassed;
    if (!sState.bypassed && (Number(sState.params.wetMix) || 0) === 0) {
      sState.params.wetMix = 4;
      sState.enabled = true;
    }
    sendState.activeChannel = ch;
    sendState.activeSlot = sl;
    syncSlotVisual(ch, sl, false, null, true);
  }

  function applyEffect(input, explicitValue = null) {
    if (!input) return;
    const slotEl = input.closest('.knob-control');
    const ch = Number(
      input.dataset.channel ||
        slotEl?.dataset?.channel ||
        slotEl?.closest('[data-sends-channel]')?.dataset?.sendsChannel ||
        slotEl?.closest('[data-channel]')?.dataset?.channel ||
        sendState.activeChannel ||
        1
    );
    const slotNum = Number(slotEl?.dataset?.sendSlot || sendState.activeSlot || 1);
    const fxKey = normalizeFxKey(slotEl?.dataset?.fx || input.dataset.fx);

    if (fxKey === 'none') {
      clearSlotFeature(ch, slotNum);
      syncSlotVisual(ch, slotNum, false);
      normalizeNoneBars(ch);
      return;
    }

    let sState = getSlotState(ch, slotNum);
    if (sState.fx !== fxKey) {
      slotStates[getSlotKey(ch, slotNum)] = makeSlotEntry(ch, slotNum, fxKey, 0);
      sState = getSlotState(ch, slotNum);
    }

    const prevVal = input.dataset.prevFxVal !== undefined && input.dataset.prevFxVal !== ''
      ? Number(input.dataset.prevFxVal)
      : Number(sState.params.wetMix) || 0;
    const raw = explicitValue !== null ? Number(explicitValue) : Number(input.value);
    const clamped = Math.round(clamp(Number.isFinite(raw) ? raw : 0, 0, MAX_SEND));
    const isDecreasing = Number.isFinite(prevVal) && clamped < prevVal;

    sState.params.wetMix = clamped;
    sState.enabled = clamped > 0;
    if (clamped > 0) sState.bypassed = false;

    syncSlotVisual(ch, slotNum, isDecreasing);
  }

  function applyFxToRoute(fxName, value, sourceCh = null) {
    const fxKey = normalizeFxKey(fxName);
    const chNum = Number(sourceCh);
    const targets = new Set();
    if (chNum === 1 || chNum === 2) targets.add(chNum);

    const routeSelects = [...document.querySelectorAll('.input-target-select')];
    const targetChs = [];
    routeSelects.forEach((sel, idx) => {
      const selCh = Number(sel?.dataset?.channel || sel?.closest?.('[data-channel]')?.dataset?.channel || (idx === 1 ? 2 : 1));
      if (!chNum || selCh === chNum) {
        const val = String(sel.value || '1').toLowerCase();
        if (val === '2') targetChs.push(2);
        else if (val === '1+2' || val === 'both' || val === 'stereo') targetChs.push(1, 2);
        else targetChs.push(1);
      }
    });

    if (targetChs.length === 0) targetChs.push(1);
    targetChs.forEach((t) => targets.add(t));

    targets.forEach((targetCh) => {
      const matchingSlots = [...document.querySelectorAll(`.knob-control[data-channel="${targetCh}"][data-fx="${fxKey}"]`)];
      if (matchingSlots.length > 0) {
        matchingSlots.forEach((slotEl) => {
          const inp = slotEl.querySelector('input[type="range"]');
          if (inp) {
            applyEffect(inp, fxKey === 'none' ? 0 : value);
          } else {
            const slNum = Number(slotEl.dataset.sendSlot || 1);
            if (fxKey === 'none') {
              clearSlotFeature(targetCh, slNum);
            } else {
              const s = getSlotState(targetCh, slNum);
              const nextVal = Math.round(clamp(Number(value) || 0, 0, MAX_SEND));
              s.params.wetMix = nextVal;
              s.enabled = nextVal > 0;
              if (nextVal > 0) s.bypassed = false;
            }
            syncSlotVisual(targetCh, slNum, false);
          }
        });
      } else {
        const clampedVal = fxKey === 'none' ? 0 : Math.round(clamp(Number(value) || 0, 0, MAX_SEND));
        syncAudioNodeWetGain(targetCh, fxKey, clampedVal, clampedVal > 0);
      }
      normalizeNoneBars(targetCh);
    });
  }

  function setSlotFeature(channelNum, slotNum, fxKey) {
    const ch = Number(channelNum) || sendState.activeChannel;
    const sl = Number(slotNum) || sendState.activeSlot;
    const cleanFx = normalizeFxKey(fxKey);
    const prevFx = normalizeFxKey(getSlotState(ch, sl).fx);

    slotStates[getSlotKey(ch, sl)] = makeSlotEntry(ch, sl, cleanFx, 0);
    sendState.activeChannel = ch;
    sendState.activeSlot = sl;

    syncSlotVisual(ch, sl, false);
    if (prevFx === 'none' && cleanFx !== 'none') appendOneNoneBarBelow(ch, sl);
    normalizeNoneBars(ch);
    applyChannelAudioGraph(ch);
  }

  function resetFeatures() {
    Object.keys(slotStates).forEach((k) => delete slotStates[k]);
    const channelsToInit = new Set([1, 2, sendState.activeChannel]);
    document.querySelectorAll('.knob-control[data-channel][data-send-slot]').forEach((el) => {
      const c = Number(el.dataset.channel);
      if (c > 0) channelsToInit.add(c);
    });
    channelsToInit.forEach((ch) => {
      for (let sl = 1; sl <= MAX_SLOTS; sl += 1) {
        slotStates[getSlotKey(ch, sl)] = makeSlotEntry(ch, sl, null, 0);
        syncSlotVisual(ch, sl, false, null, false);
      }
      normalizeNoneBars(ch);
      applyChannelAudioGraph(ch);
    });
    sendState.activeSlot = 1;
  }

  function applySendPreset(presetKey, channelNum = sendState.activeChannel, slotNum = sendState.activeSlot) {
    const preset = SEND_PRESETS[presetKey];
    if (!preset) return;
    const sState = getSlotState(channelNum, slotNum);
    if (sState.fx === 'none') return;
    sState.preset = presetKey;
    sState.pingPong = Boolean(preset.pingPong);
    Object.keys(sState.params).forEach((key) => {
      if (key in preset) sState.params[key] = preset[key];
    });
    sState.enabled = Number(sState.params.wetMix) > 0;
    if (sState.enabled) sState.bypassed = false;
    syncSlotVisual(channelNum, slotNum, false);
  }

  function closeFxPicker() {
    if (pickerEl) {
      pickerEl.remove();
      pickerEl = null;
    }
    pickerTriggerEl = null;
  }

  function openFxPicker(triggerBtn, slotEl) {
    if (!triggerBtn || !slotEl) return;
    if (pickerEl && pickerTriggerEl === triggerBtn) {
      closeFxPicker();
      return;
    }
    closeFxPicker();

    const chNum = resolveChannelFromSlotEl(slotEl);
    const slotNum = Number(slotEl.dataset.sendSlot || 1);
    const currentFx = normalizeFxKey(getSlotState(chNum, slotNum).fx);
    const usedFx = getUsedFxInChannel(chNum, slotNum);

    const menu = document.createElement('div');
    menu.className = 'send-fx-picker';
    menu.setAttribute('role', 'menu');
    menu.style.position = 'fixed';
    menu.style.zIndex = '99999';
    menu.addEventListener('click', (e) => e.stopPropagation());

    FX_OPTIONS.forEach((opt) => {
      if (opt.key !== 'none' && usedFx.has(opt.key)) return;
      if (opt.key === currentFx && opt.key !== 'none') return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'send-fx-picker-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setSlotFeature(chNum, slotNum, opt.key);
        closeFxPicker();
      });
      menu.appendChild(btn);
    });

    const hostDialog = slotEl.closest('dialog[open]');
    (hostDialog || document.body).appendChild(menu);
    pickerEl = menu;
    pickerTriggerEl = triggerBtn;

    const rect = triggerBtn.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const pad = 8;
    const left = clamp(rect.left, pad, Math.max(pad, window.innerWidth - menuRect.width - pad));
    const fitsBelow = rect.bottom + 4 + menuRect.height <= window.innerHeight - pad;
    const top = fitsBelow
      ? rect.bottom + 4
      : clamp(rect.top - menuRect.height - 4, pad, Math.max(pad, window.innerHeight - menuRect.height - pad));

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }

  function stepDragFrame() {
    dragRafId = 0;
    const moveEvent = pendingDragEvent;
    pendingDragEvent = null;
    if (!moveEvent || !activeSendDrag) return;

    const sState = getSlotState(activeSendDrag.chNum, activeSendDrag.slotNum);
    if (sState.fx === 'none') {
      hideFloatingFader();
      return;
    }

    const deltaY = activeSendDrag.startY - moveEvent.clientY;
    const rawTarget = clamp(activeSendDrag.startVal + (deltaY / DRAG_DISTANCE_PX) * MAX_SEND, 0, MAX_SEND);
    activeSendDrag.smoothVal += (rawTarget - activeSendDrag.smoothVal) * SMOOTH_FACTOR;

    const nextVal = Math.round(clamp(activeSendDrag.smoothVal, 0, MAX_SEND));
    sState.params.wetMix = nextVal;
    sState.enabled = nextVal > 0;
    if (nextVal > 0) sState.bypassed = false;

    syncSlotVisual(activeSendDrag.chNum, activeSendDrag.slotNum, false, activeSendDrag.smoothVal, true);
    updateFloatingFader(
      activeSendDrag.captureEl,
      activeSendDrag.smoothVal,
      0,
      MAX_SEND,
      sState.label || 'SEND',
      `${nextVal}`,
      { x: activeSendDrag.startX, y: activeSendDrag.startY },
      false
    );
  }

  function initChannelSendKnobDrag(controlEl) {
    if (!controlEl || controlEl.dataset.sendKnobDragBound === '1') return;
    controlEl.dataset.sendKnobDragBound = '1';

    const nameBtn = controlEl.querySelector('.knob-name');
    if (nameBtn) nameBtn.dataset.sendPickerBound = '1';

    const knobEl = controlEl.classList.contains('channel-send-knob')
      ? controlEl
      : controlEl.querySelector('.knob') || controlEl;
    knobEl.style.touchAction = 'none';

    const chNum = resolveChannelFromSlotEl(controlEl);
    const slotNum = Number(controlEl.dataset.sendSlot || 1);
    if (!controlEl.dataset.channel) controlEl.dataset.channel = String(chNum);

    const key = getSlotKey(chNum, slotNum);
    if (!slotStates[key]) slotStates[key] = makeSlotEntry(chNum, slotNum, null, 0);
    syncSlotVisual(chNum, slotNum, false, null, false);

    knobEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.knob-name')) return;
      if (activeSendDrag) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

      const sState = getSlotState(chNum, slotNum);
      if (sState.fx === 'none') return;

      const startWet = clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND);
      e.preventDefault();
      e.stopPropagation();

      try {
        knobEl.setPointerCapture?.(e.pointerId);
      } catch (_) {}

      activeSendDrag = {
        pointerId: e.pointerId,
        captureEl: knobEl,
        chNum,
        slotNum,
        startX: e.clientX,
        startY: e.clientY,
        startVal: startWet,
        smoothVal: startWet,
      };

      sendState.activeChannel = chNum;
      sendState.activeSlot = slotNum;

      updateFloatingFader(
        knobEl,
        startWet,
        0,
        MAX_SEND,
        sState.label || 'SEND',
        `${Math.round(startWet)}`,
        { x: e.clientX, y: e.clientY },
        true
      );
    });

    knobEl.addEventListener('keydown', (e) => {
      const sState = getSlotState(chNum, slotNum);
      if (sState.fx === 'none') return;
      let delta = 0;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = 1;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = -1;
      else return;
      e.preventDefault();
      const currentVal = clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND);
      const nextVal = Math.round(clamp(currentVal + delta, 0, MAX_SEND));
      sState.params.wetMix = nextVal;
      sState.enabled = nextVal > 0;
      if (nextVal > 0) sState.bypassed = false;
      sendState.activeChannel = chNum;
      sendState.activeSlot = slotNum;
      syncSlotVisual(chNum, slotNum, nextVal < currentVal);
      updateFloatingFader(knobEl, nextVal, 0, MAX_SEND, sState.label || 'SEND', `${nextVal}`, null, true);
    });
  }

  document.addEventListener('pointermove', (e) => {
    if (!activeSendDrag || e.pointerId !== activeSendDrag.pointerId) return;
    e.preventDefault();
    pendingDragEvent = { clientX: e.clientX, clientY: e.clientY };
    if (!dragRafId) dragRafId = requestAnimationFrame(stepDragFrame);
  });

  const finishActiveKnobDrag = (e) => {
    if (!activeSendDrag || e.pointerId !== activeSendDrag.pointerId) return;
    if (dragRafId) {
      cancelAnimationFrame(dragRafId);
      dragRafId = 0;
    }
    pendingDragEvent = null;

    const session = activeSendDrag;
    activeSendDrag = null;

    const sState = getSlotState(session.chNum, session.slotNum);
    if (sState && sState.fx !== 'none') {
      const finalVal = Math.round(clamp(session.smoothVal, 0, MAX_SEND));
      sState.params.wetMix = finalVal;
      sState.enabled = finalVal > 0;
      if (finalVal > 0) sState.bypassed = false;
      syncSlotVisual(session.chNum, session.slotNum, false);
    }

    try {
      session.captureEl?.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
    hideFloatingFader();
  };

  document.addEventListener('pointerup', finishActiveKnobDrag);
  document.addEventListener('pointercancel', finishActiveKnobDrag);

  window.addEventListener('blur', () => {
    if (dragRafId) {
      cancelAnimationFrame(dragRafId);
      dragRafId = 0;
    }
    pendingDragEvent = null;
    if (activeSendDrag) {
      activeSendDrag = null;
      hideFloatingFader();
    }
  });

  function initSendPanelControls() {
    const panelEl = document.getElementById('sendPanel');
    if (!panelEl) return;

    const targetSelect = panelEl.querySelector('#sendTargetSelect');
    const statusEl = panelEl.querySelector('#sendPanelStatus');
    const clearAllBtn = panelEl.querySelector('#sendClearAllBtn');
    const applyBtn = panelEl.querySelector('#sendApplyBtn');

    function getTargetChannels() {
      const val = String(targetSelect?.value || '1');
      if (val === '2') return [2];
      if (val === '1+2') return [1, 2];
      return [1];
    }

    function updateStatusText(msg = null) {
      if (!statusEl) return;
      if (msg) {
        statusEl.textContent = msg;
        return;
      }
      const label = targetSelect?.selectedOptions?.[0]?.textContent?.trim() || 'IN 1';
      statusEl.textContent = `Siap · Target: ${label}`;
    }

    function syncCardFromState(fxKey) {
      const card = panelEl.querySelector(`[data-fx-card="${fxKey}"]`);
      if (!card) return;
      const targets = getTargetChannels();
      const firstCh = targets[0] || 1;
      const sState = getSlotState(firstCh, 1);
      const val = sState.fx === fxKey ? Math.round(clamp(Number(sState.params.wetMix) || 0, 0, MAX_SEND)) : 0;
      const isActive = sState.fx === fxKey && !sState.bypassed && val > 0;

      const slider = card.querySelector(`input[data-send-fx="${fxKey}"]`);
      const out = card.querySelector('.fx-val');
      const toggleBtn = card.querySelector(`[data-send-toggle="${fxKey}"]`);

      if (slider) slider.value = String(val);
      if (out) out.textContent = String(val);
      card.classList.toggle('is-active', isActive);
      toggleBtn?.classList.toggle('active', isActive);
    }

    function applySendValue(fxKey, rawVal) {
      const cleanFx = normalizeFxKey(fxKey);
      const val = Math.round(clamp(Number(rawVal) || 0, 0, MAX_SEND));
      getTargetChannels().forEach((ch) => {
        const current = getSlotState(ch, 1);
        if (val === 0 && current.fx === cleanFx) {
          clearSlotFeature(ch, 1);
        } else if (val > 0) {
          slotStates[getSlotKey(ch, 1)] = makeSlotEntry(ch, 1, cleanFx, val);
          slotStates[getSlotKey(ch, 1)].enabled = true;
          slotStates[getSlotKey(ch, 1)].bypassed = false;
        }
        syncSlotVisual(ch, 1, false, null, true);
      });
      syncCardFromState(cleanFx);
      updateStatusText(`${getFxLabel(cleanFx)}: ${val}/${MAX_SEND}`);
    }

    panelEl.querySelectorAll('input[type="range"][data-send-fx]').forEach((input) => {
      input.addEventListener('input', () => applySendValue(input.dataset.sendFx, input.value));
    });

    panelEl.querySelectorAll('[data-send-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fxKey = btn.dataset.sendToggle;
        const targets = getTargetChannels();
        const ch = targets[0] || 1;
        const sState = getSlotState(ch, 1);
        const currentVal = sState.fx === fxKey ? Number(sState.params.wetMix) || 0 : 0;
        const isCurrentlyOn = sState.fx === fxKey && !sState.bypassed && currentVal > 0;
        applySendValue(fxKey, isCurrentlyOn ? 0 : (currentVal > 0 ? currentVal : 6));
      });
    });

    panelEl.querySelectorAll('[data-send-reset]').forEach((btn) => {
      btn.addEventListener('click', () => applySendValue(btn.dataset.sendReset, 0));
    });

    targetSelect?.addEventListener('change', () => {
      ['echo', 'reverb', 'chorus', 'harm'].forEach(syncCardFromState);
      updateStatusText();
    });

    clearAllBtn?.addEventListener('click', () => {
      ['echo', 'reverb', 'chorus', 'harm'].forEach((fxKey) => applySendValue(fxKey, 0));
      updateStatusText('Semua Send direset ke 0');
    });

    applyBtn?.addEventListener('click', () => {
      getTargetChannels().forEach((ch) => applyChannelAudioGraph(ch));
      updateStatusText('Pengaturan Send diterapkan');
    });
  }

  function buildEqDetailStudioMarkup() {
    return `
      <section class="eq-detail-studio" id="eqDetailStudio" aria-label="MixAr EQ Detail Studio" data-eqd-mount="insert-detail">
        <header class="eqd-header">
          <div class="eqd-title-wrap">
            <h3 class="eqd-title">MixAr Curve Studio</h3>
            <p class="eqd-sub" id="eqdSubtitle">Parametric EQ (20 Hz – 20 kHz) · Klik &amp; geser titik kurva atau knob</p>
          </div>

          <div class="eqd-mode-tabs" role="tablist" aria-label="Mode Studio">
            <button type="button" class="eqd-tab active" data-eqd-mode="peq" role="tab" aria-selected="true">PEQ</button>
            <button type="button" class="eqd-tab" data-eqd-mode="gate" role="tab" aria-selected="false">Gate</button>
            <button type="button" class="eqd-tab" data-eqd-mode="comp" role="tab" aria-selected="false">Comp</button>
          </div>

          <div class="eqd-top-actions">
            <label class="eqd-sr-only" for="eqdPresetSelect">Preset EQ</label>
            <select class="eqd-preset-select" id="eqdPresetSelect">
              <option value="flat">Preset: Flat / Default</option>
              <option value="vocal">Preset: Vocal Clarity</option>
              <option value="warm">Preset: Warm Low-Mid</option>
              <option value="bright">Preset: Air &amp; Presence</option>
            </select>
            <button type="button" class="eqd-reset-btn" id="eqdResetBtn">Reset</button>
          </div>
        </header>

        <div class="eqd-stage">
          <div class="eqd-toolbar">
            <div class="eqd-left-toggles">
              <button type="button" class="eqd-pill is-eq-on" id="eqdToggleEqBtn" aria-pressed="true">EQ: ON</button>
              <button type="button" class="eqd-pill is-hpf-on" id="eqdToggleHpfBtn" aria-pressed="true">HPF: ON</button>
            </div>

            <div class="eqd-band-chips" id="eqdBandChips" role="group" aria-label="Pilih Band EQ">
              <button type="button" class="eqd-band-chip" data-eqd-band="lowcut">Lowcut</button>
              <button type="button" class="eqd-band-chip" data-eqd-band="0" style="--band-accent:#22d3ee;">B1</button>
              <button type="button" class="eqd-band-chip" data-eqd-band="1" style="--band-accent:#a855f7;">B2</button>
              <button type="button" class="eqd-band-chip is-selected" data-eqd-band="2" style="--band-accent:#facc15;">B3</button>
              <button type="button" class="eqd-band-chip" data-eqd-band="3" style="--band-accent:#fb923c;">B4</button>
            </div>
          </div>

          <div class="eqd-graph-shell">
            <div class="eqd-y-axis" aria-hidden="true">
              <span>+15</span>
              <span>+10</span>
              <span>+5</span>
              <span>0</span>
              <span>-5</span>
              <span>-10</span>
              <span>-15</span>
            </div>

            <div class="eqd-canvas-wrap" id="eqdCanvasWrap">
              <svg id="eqdSvg" viewBox="0 0 800 380" preserveAspectRatio="none" role="img" aria-label="Kurva Parametric EQ 20 Hz sampai 20 kHz">
                <defs>
                  <linearGradient id="eqdFillLowcut" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#ef4444" stop-opacity="0.10" />
                    <stop offset="100%" stop-color="#ef4444" stop-opacity="0.48" />
                  </linearGradient>
                  <linearGradient id="eqdFillB0" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.45" />
                    <stop offset="50%" stop-color="#22d3ee" stop-opacity="0.14" />
                    <stop offset="100%" stop-color="#22d3ee" stop-opacity="0.45" />
                  </linearGradient>
                  <linearGradient id="eqdFillB1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#a855f7" stop-opacity="0.52" />
                    <stop offset="50%" stop-color="#a855f7" stop-opacity="0.18" />
                    <stop offset="100%" stop-color="#a855f7" stop-opacity="0.52" />
                  </linearGradient>
                  <linearGradient id="eqdFillB2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#eab308" stop-opacity="0.50" />
                    <stop offset="50%" stop-color="#eab308" stop-opacity="0.16" />
                    <stop offset="100%" stop-color="#eab308" stop-opacity="0.50" />
                  </linearGradient>
                  <linearGradient id="eqdFillB3" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#fb923c" stop-opacity="0.45" />
                    <stop offset="50%" stop-color="#fb923c" stop-opacity="0.14" />
                    <stop offset="100%" stop-color="#fb923c" stop-opacity="0.45" />
                  </linearGradient>
                </defs>

                <g id="eqdGridLayer"></g>
                <line id="eqdZeroLine" x1="0" y1="190" x2="800" y2="190" stroke="#64748b" stroke-width="1.3" />

                <path id="eqdAreaLowcut" d="" fill="url(#eqdFillLowcut)" />
                <path id="eqdAreaB0" d="" fill="url(#eqdFillB0)" />
                <path id="eqdAreaB1" d="" fill="url(#eqdFillB1)" />
                <path id="eqdAreaB2" d="" fill="url(#eqdFillB2)" />
                <path id="eqdAreaB3" d="" fill="url(#eqdFillB3)" />

                <path id="eqdMainCurve" d="" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linejoin="round" />

                <g id="eqdNodesLayer">
                  <ellipse class="eqd-node" id="eqdNodeLowcut" cx="110" cy="275" rx="10" ry="15" fill="#ef4444" stroke="#ffffff" stroke-width="2.2" />
                  <ellipse class="eqd-node" id="eqdNodeB0" cx="205" cy="190" rx="10" ry="15" fill="#22d3ee" stroke="#ffffff" stroke-width="2.2" />
                  <ellipse class="eqd-node" id="eqdNodeB1" cx="465" cy="95" rx="10" ry="15" fill="#a855f7" stroke="#ffffff" stroke-width="2.2" />
                  <ellipse class="eqd-node" id="eqdNodeB2" cx="555" cy="245" rx="10" ry="15" fill="#facc15" stroke="#ffffff" stroke-width="2.2" />
                  <ellipse class="eqd-node" id="eqdNodeB3" cx="680" cy="190" rx="10" ry="15" fill="#fb923c" stroke="#ffffff" stroke-width="2.2" />
                </g>
              </svg>
            </div>
          </div>

          <div class="eqd-x-axis" id="eqdXAxis" aria-hidden="true">
            <span>20</span>
            <span>50</span>
            <span>100</span>
            <span>250</span>
            <span>500</span>
            <span>1k</span>
            <span>2.5k</span>
            <span>5k</span>
            <span>10k</span>
            <span>20k</span>
          </div>
        </div>

        <footer class="eqd-bottom-bar">
          <div class="eqd-knobs-group" id="eqdKnobsGroup">
            <div class="eqd-knob-box">
              <span class="eqd-knob-lbl">FREQ</span>
              <button type="button" class="eqd-knob-btn" id="eqdKnobFreq" aria-label="Frekuensi Band" style="--eqd-angle: 28deg;">
                <span class="eqd-knob-pointer"></span>
              </button>
              <output class="eqd-knob-val" id="eqdValFreq">1.37 kHz</output>
            </div>

            <div class="eqd-knob-box">
              <span class="eqd-knob-lbl">Q</span>
              <button type="button" class="eqd-knob-btn" id="eqdKnobQ" aria-label="Faktor Q Band" style="--eqd-angle: -20deg;">
                <span class="eqd-knob-pointer"></span>
              </button>
              <output class="eqd-knob-val" id="eqdValQ">2.5</output>
            </div>

            <div class="eqd-knob-box">
              <span class="eqd-knob-lbl">GAIN</span>
              <button type="button" class="eqd-knob-btn" id="eqdKnobGain" aria-label="Gain Band" style="--eqd-angle: -54deg;">
                <span class="eqd-knob-pointer"></span>
              </button>
              <output class="eqd-knob-val" id="eqdValGain">-6.3 dB</output>
            </div>
          </div>

          <aside class="eqd-readout-box" id="eqdReadoutBox" aria-live="polite">
            <div class="eqd-readout-head" id="eqdReadoutTitle">Band 3 (High-Mid)</div>
            <div class="eqd-readout-line">
              <span>Freq: <strong id="eqdReadoutFreq">1.37 kHz</strong></span>
              <span>Gain: <strong id="eqdReadoutGain">-6.3 dB</strong></span>
            </div>
            <div class="eqd-readout-line">
              <span>Q Factor: <strong id="eqdReadoutQ">2.5</strong></span>
            </div>
          </aside>
        </footer>
      </section>
    `;
  }

  function initEqDetailStudio(hostContainer = null, initialValues = null, onStateChange = null) {
    const scope = hostContainer || document;
    const root = scope.querySelector('#eqDetailStudio') || document.getElementById('eqDetailStudio');
    const svg = root?.querySelector('#eqdSvg') || document.getElementById('eqdSvg');
    const gridLayer = root?.querySelector('#eqdGridLayer') || document.getElementById('eqdGridLayer');
    if (!root || !svg || !gridLayer) return null;

    const SVG_W = 800;
    const SVG_H = 380;
    const CENTER_Y = SVG_H / 2;
    const MAX_DB = 15;
    const MIN_FREQ = 20;
    const MAX_FREQ = 20000;

    const defaultBands = [
      { freq: 112, gain: 0.0, q: 2.0 },
      { freq: 920, gain: 7.4, q: 2.6 },
      { freq: 1370, gain: -6.3, q: 2.5 },
      { freq: 6800, gain: 0.0, q: 2.0 },
    ];

    const eqdState = {
      mode: initialValues?.mode || 'peq',
      eqOn: initialValues?.eqOn !== undefined ? Boolean(initialValues.eqOn) : true,
      hpfOn: initialValues?.hpfOn !== undefined ? Boolean(initialValues.hpfOn) : true,
      hpfFreq: Number.isFinite(Number(initialValues?.hpfFreq)) ? Number(initialValues.hpfFreq) : 48,
      selected: initialValues?.selected !== undefined ? initialValues.selected : 2,
      bands: Array.isArray(initialValues?.bands) && initialValues.bands.length === 4
        ? initialValues.bands.map((b, i) => ({
            freq: Number.isFinite(Number(b?.freq)) ? Number(b.freq) : defaultBands[i].freq,
            gain: Number.isFinite(Number(b?.gain)) ? Number(b.gain) : defaultBands[i].gain,
            q: Number.isFinite(Number(b?.q)) ? Number(b.q) : defaultBands[i].q,
          }))
        : defaultBands.map((b) => ({ ...b })),
    };

    const toggleEqBtn = root.querySelector('#eqdToggleEqBtn');
    const toggleHpfBtn = root.querySelector('#eqdToggleHpfBtn');
    const presetSelect = root.querySelector('#eqdPresetSelect');
    const resetBtn = root.querySelector('#eqdResetBtn');
    const subtitleEl = root.querySelector('#eqdSubtitle');

    const areaLowcut = root.querySelector('#eqdAreaLowcut');
    const areaB0 = root.querySelector('#eqdAreaB0');
    const areaB1 = root.querySelector('#eqdAreaB1');
    const areaB2 = root.querySelector('#eqdAreaB2');
    const areaB3 = root.querySelector('#eqdAreaB3');
    const mainCurve = root.querySelector('#eqdMainCurve');

    const nodeLowcut = root.querySelector('#eqdNodeLowcut');
    const bandNodes = [
      root.querySelector('#eqdNodeB0'),
      root.querySelector('#eqdNodeB1'),
      root.querySelector('#eqdNodeB2'),
      root.querySelector('#eqdNodeB3'),
    ];

    const knobFreq = root.querySelector('#eqdKnobFreq');
    const knobQ = root.querySelector('#eqdKnobQ');
    const knobGain = root.querySelector('#eqdKnobGain');

    const valFreq = root.querySelector('#eqdValFreq');
    const valQ = root.querySelector('#eqdValQ');
    const valGain = root.querySelector('#eqdValGain');

    const readoutTitle = root.querySelector('#eqdReadoutTitle');
    const readoutFreq = root.querySelector('#eqdReadoutFreq');
    const readoutGain = root.querySelector('#eqdReadoutGain');
    const readoutQ = root.querySelector('#eqdReadoutQ');

    function emitChange() {
      if (typeof onStateChange === 'function') {
        onStateChange({
          ...eqdState,
          bands: eqdState.bands.map((b) => ({ ...b })),
        });
      }
    }

    function freqToX(hz) {
      const minLog = Math.log10(MIN_FREQ);
      const maxLog = Math.log10(MAX_FREQ);
      const norm = clamp((Math.log10(clamp(hz, MIN_FREQ, MAX_FREQ)) - minLog) / (maxLog - minLog), 0, 1);
      return norm * SVG_W;
    }

    function xToFreq(x) {
      const minLog = Math.log10(MIN_FREQ);
      const maxLog = Math.log10(MAX_FREQ);
      const norm = clamp(x / SVG_W, 0, 1);
      return Math.pow(10, minLog + norm * (maxLog - minLog));
    }

    function gainToY(db) {
      const clampedDb = clamp(db, -MAX_DB, MAX_DB);
      return CENTER_Y - (clampedDb / MAX_DB) * (CENTER_Y - 22);
    }

    function yToGain(y) {
      const rawDb = ((CENTER_Y - y) / (CENTER_Y - 22)) * MAX_DB;
      return Math.round(clamp(rawDb, -MAX_DB, MAX_DB) * 10) / 10;
    }

    function formatHz(hz) {
      return hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`;
    }

    function formatDb(db) {
      const rounded = Math.round(db * 10) / 10;
      return `${rounded > 0 ? `+${rounded.toFixed(1)}` : rounded.toFixed(1)} dB`;
    }

    function buildGrid() {
      gridLayer.innerHTML = '';
      const ns = 'http://www.w3.org/2000/svg';

      [15, 10, 5, 0, -5, -10, -15].forEach((db) => {
        if (db === 0) return;
        const y = gainToY(db);
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', '0');
        line.setAttribute('x2', String(SVG_W));
        line.setAttribute('y1', y.toFixed(1));
        line.setAttribute('y2', y.toFixed(1));
        line.setAttribute('stroke', '#383c47');
        line.setAttribute('stroke-width', '1');
        gridLayer.appendChild(line);
      });

      [20, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 20000].forEach((hz) => {
        const x = freqToX(hz);
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', x.toFixed(1));
        line.setAttribute('x2', x.toFixed(1));
        line.setAttribute('y1', '0');
        line.setAttribute('y2', String(SVG_H));
        line.setAttribute('stroke', '#383c47');
        line.setAttribute('stroke-width', '1');
        gridLayer.appendChild(line);
      });
    }

    function evalBandDb(hz, band) {
      const octDiff = Math.log2(Math.max(MIN_FREQ, hz) / Math.max(MIN_FREQ, band.freq));
      const bw = 1 / Math.max(0.3, band.q);
      return band.gain * Math.exp(-0.5 * Math.pow(octDiff / bw, 2));
    }

    function evalLowcutDb(hz) {
      if (!eqdState.hpfOn) return 0;
      const ratio = eqdState.hpfFreq / Math.max(MIN_FREQ, hz);
      if (ratio <= 0.15) return 0;
      return -Math.min(MAX_DB, Math.pow(ratio, 2.6) * 7.8);
    }

    function renderCurve() {
      const steps = 220;
      const dx = SVG_W / steps;

      const mainPts = [];
      const lcPts = [];
      const bPts = [[], [], [], []];

      for (let i = 0; i <= steps; i += 1) {
        const x = i * dx;
        const hz = xToFreq(x);

        const lcDb = eqdState.eqOn ? evalLowcutDb(hz) : 0;
        const bDbs = eqdState.bands.map((b) => (eqdState.eqOn ? evalBandDb(hz, b) : 0));
        const totalDb = clamp(lcDb + bDbs[0] + bDbs[1] + bDbs[2] + bDbs[3], -MAX_DB, MAX_DB);

        mainPts.push(`${x.toFixed(1)},${gainToY(totalDb).toFixed(1)}`);
        lcPts.push(`${x.toFixed(1)},${gainToY(lcDb).toFixed(1)}`);
        for (let bIdx = 0; bIdx < 4; bIdx += 1) {
          bPts[bIdx].push(`${x.toFixed(1)},${gainToY(bDbs[bIdx]).toFixed(1)}`);
        }
      }

      mainCurve?.setAttribute('d', `M ${mainPts.join(' L ')}`);
      mainCurve?.setAttribute('stroke', eqdState.eqOn ? '#facc15' : '#64748b');

      const showAreas = eqdState.eqOn && eqdState.mode === 'peq';
      areaLowcut?.setAttribute('d', showAreas && eqdState.hpfOn ? `M 0,${CENTER_Y} L ${lcPts.join(' L ')} L ${SVG_W},${CENTER_Y} Z` : '');
      areaB0?.setAttribute('d', showAreas ? `M 0,${CENTER_Y} L ${bPts[0].join(' L ')} L ${SVG_W},${CENTER_Y} Z` : '');
      areaB1?.setAttribute('d', showAreas ? `M 0,${CENTER_Y} L ${bPts[1].join(' L ')} L ${SVG_W},${CENTER_Y} Z` : '');
      areaB2?.setAttribute('d', showAreas ? `M 0,${CENTER_Y} L ${bPts[2].join(' L ')} L ${SVG_W},${CENTER_Y} Z` : '');
      areaB3?.setAttribute('d', showAreas ? `M 0,${CENTER_Y} L ${bPts[3].join(' L ')} L ${SVG_W},${CENTER_Y} Z` : '');

      if (nodeLowcut) {
        const lcX = freqToX(eqdState.hpfFreq);
        const lcY = gainToY(evalLowcutDb(eqdState.hpfFreq));
        nodeLowcut.setAttribute('cx', lcX.toFixed(1));
        nodeLowcut.setAttribute('cy', lcY.toFixed(1));
        nodeLowcut.style.display = eqdState.hpfOn ? '' : 'none';
        nodeLowcut.classList.toggle('is-active', eqdState.selected === 'lowcut');
      }

      eqdState.bands.forEach((b, idx) => {
        const node = bandNodes[idx];
        if (!node) return;
        const cx = freqToX(b.freq);
        const cy = gainToY(b.gain);
        node.setAttribute('cx', cx.toFixed(1));
        node.setAttribute('cy', cy.toFixed(1));
        node.classList.toggle('is-active', eqdState.selected === idx);
      });
    }

    function renderControls() {
      if (toggleEqBtn) {
        toggleEqBtn.classList.toggle('is-eq-on', eqdState.eqOn);
        toggleEqBtn.setAttribute('aria-pressed', String(eqdState.eqOn));
        toggleEqBtn.textContent = eqdState.eqOn ? 'EQ: ON' : 'EQ: OFF';
      }

      if (toggleHpfBtn) {
        toggleHpfBtn.classList.toggle('is-hpf-on', eqdState.hpfOn);
        toggleHpfBtn.setAttribute('aria-pressed', String(eqdState.hpfOn));
        toggleHpfBtn.textContent = eqdState.hpfOn ? 'HPF: ON' : 'HPF: OFF';
      }

      root.querySelectorAll('.eqd-band-chip').forEach((chip) => {
        const target = chip.dataset.eqdBand;
        const isSel = target === 'lowcut' ? eqdState.selected === 'lowcut' : Number(target) === eqdState.selected;
        chip.classList.toggle('is-selected', isSel);
      });

      if (eqdState.selected === 'lowcut') {
        const hzText = formatHz(eqdState.hpfFreq);
        const gainText = formatDb(evalLowcutDb(eqdState.hpfFreq));
        const qText = '24dB';
        if (valFreq) valFreq.textContent = hzText;
        if (valQ) valQ.textContent = qText;
        if (valGain) valGain.textContent = gainText;
        if (readoutTitle) readoutTitle.textContent = 'Lowcut (HPF)';
        if (readoutFreq) readoutFreq.textContent = hzText;
        if (readoutGain) readoutGain.textContent = gainText;
        if (readoutQ) readoutQ.textContent = qText;
        knobFreq?.style.setProperty('--eqd-angle', '-45deg');
        knobQ?.style.setProperty('--eqd-angle', '0deg');
        knobGain?.style.setProperty('--eqd-angle', '-35deg');
        return;
      }

      const idx = clamp(Number(eqdState.selected) || 0, 0, 3);
      const meta = EQD_BAND_META[idx];
      const band = eqdState.bands[idx];
      const hzText = formatHz(band.freq);
      const qText = band.q.toFixed(1);
      const gainText = formatDb(band.gain);

      if (valFreq) valFreq.textContent = hzText;
      if (valQ) valQ.textContent = qText;
      if (valGain) valGain.textContent = gainText;
      if (readoutTitle) readoutTitle.textContent = meta.name;
      if (readoutFreq) readoutFreq.textContent = hzText;
      if (readoutGain) readoutGain.textContent = gainText;
      if (readoutQ) readoutQ.textContent = qText;

      const freqNorm = clamp((Math.log10(band.freq) - Math.log10(MIN_FREQ)) / (Math.log10(MAX_FREQ) - Math.log10(MIN_FREQ)), 0, 1);
      const qNorm = clamp((band.q - 0.4) / 9.6, 0, 1);
      const gainNorm = clamp((band.gain + MAX_DB) / (MAX_DB * 2), 0, 1);

      knobFreq?.style.setProperty('--eqd-angle', `${((freqNorm - 0.5) * 260).toFixed(1)}deg`);
      knobQ?.style.setProperty('--eqd-angle', `${((qNorm - 0.5) * 260).toFixed(1)}deg`);
      knobGain?.style.setProperty('--eqd-angle', `${((gainNorm - 0.5) * 260).toFixed(1)}deg`);
    }

    function renderAll(notify = true) {
      renderCurve();
      renderControls();
      if (notify) emitChange();
    }

    function setSelected(target) {
      eqdState.selected = target;
      renderAll();
    }

    function svgCoordsFromClient(clientX, clientY) {
      const rect = svg.getBoundingClientRect();
      const x = clamp(((clientX - rect.left) / Math.max(1, rect.width)) * SVG_W, 0, SVG_W);
      const y = clamp(((clientY - rect.top) / Math.max(1, rect.height)) * SVG_H, 0, SVG_H);
      return { x, y };
    }

    function bindDragTarget(el, onMoveFn) {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();
        try {
          el.setPointerCapture?.(e.pointerId);
        } catch (_) {}

        const moveHandler = (mv) => {
          if (mv.pointerId !== e.pointerId) return;
          onMoveFn(mv);
          renderAll();
        };

        const upHandler = (up) => {
          if (up.pointerId !== e.pointerId) return;
          el.removeEventListener('pointermove', moveHandler);
          el.removeEventListener('pointerup', upHandler);
          el.removeEventListener('pointercancel', upHandler);
        };

        el.addEventListener('pointermove', moveHandler);
        el.addEventListener('pointerup', upHandler);
        el.addEventListener('pointercancel', upHandler);
      });
    }

    bindDragTarget(nodeLowcut, (mv) => {
      eqdState.selected = 'lowcut';
      const { x } = svgCoordsFromClient(mv.clientX, mv.clientY);
      eqdState.hpfFreq = clamp(xToFreq(x), 20, 450);
    });

    bandNodes.forEach((node, idx) => {
      bindDragTarget(node, (mv) => {
        eqdState.selected = idx;
        const { x, y } = svgCoordsFromClient(mv.clientX, mv.clientY);
        const meta = EQD_BAND_META[idx];
        eqdState.bands[idx].freq = clamp(xToFreq(x), meta.minHz, meta.maxHz);
        eqdState.bands[idx].gain = yToGain(y);
      });
    });

    function bindRotaryKnob(btn, onDeltaY) {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();
        let lastY = e.clientY;
        try {
          btn.setPointerCapture?.(e.pointerId);
        } catch (_) {}

        const moveHandler = (mv) => {
          if (mv.pointerId !== e.pointerId) return;
          const dy = lastY - mv.clientY;
          lastY = mv.clientY;
          onDeltaY(dy);
          renderAll();
        };

        const upHandler = (up) => {
          if (up.pointerId !== e.pointerId) return;
          btn.removeEventListener('pointermove', moveHandler);
          btn.removeEventListener('pointerup', upHandler);
          btn.removeEventListener('pointercancel', upHandler);
        };

        btn.addEventListener('pointermove', moveHandler);
        btn.addEventListener('pointerup', upHandler);
        btn.addEventListener('pointercancel', upHandler);
      });
    }

    bindRotaryKnob(knobFreq, (dy) => {
      if (eqdState.selected === 'lowcut') {
        eqdState.hpfFreq = clamp(eqdState.hpfFreq + dy * 1.5, 20, 450);
        return;
      }
      const idx = clamp(Number(eqdState.selected) || 0, 0, 3);
      const band = eqdState.bands[idx];
      const meta = EQD_BAND_META[idx];
      const x = freqToX(band.freq) + dy * 2.2;
      band.freq = clamp(xToFreq(x), meta.minHz, meta.maxHz);
    });

    bindRotaryKnob(knobQ, (dy) => {
      if (eqdState.selected === 'lowcut') return;
      const idx = clamp(Number(eqdState.selected) || 0, 0, 3);
      const band = eqdState.bands[idx];
      band.q = Math.round(clamp(band.q + dy * 0.03, 0.4, 10.0) * 10) / 10;
    });

    bindRotaryKnob(knobGain, (dy) => {
      if (eqdState.selected === 'lowcut') return;
      const idx = clamp(Number(eqdState.selected) || 0, 0, 3);
      const band = eqdState.bands[idx];
      band.gain = Math.round(clamp(band.gain + dy * 0.12, -MAX_DB, MAX_DB) * 10) / 10;
    });

    root.querySelectorAll('.eqd-band-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const target = chip.dataset.eqdBand;
        setSelected(target === 'lowcut' ? 'lowcut' : Number(target));
      });
    });

    toggleEqBtn?.addEventListener('click', () => {
      eqdState.eqOn = !eqdState.eqOn;
      renderAll();
    });

    toggleHpfBtn?.addEventListener('click', () => {
      eqdState.hpfOn = !eqdState.hpfOn;
      if (!eqdState.hpfOn && eqdState.selected === 'lowcut') {
        eqdState.selected = 2;
      }
      renderAll();
    });

    presetSelect?.addEventListener('change', () => {
      const p = EQD_PRESETS[presetSelect.value];
      if (!p) return;
      eqdState.eqOn = p.eqOn;
      eqdState.hpfOn = p.hpfOn;
      eqdState.hpfFreq = p.hpfFreq;
      eqdState.bands = p.bands.map((b) => ({ ...b }));
      renderAll();
    });

    function resetStudio() {
      if (presetSelect) presetSelect.value = 'flat';
      eqdState.mode = 'peq';
      eqdState.eqOn = true;
      eqdState.hpfOn = true;
      eqdState.hpfFreq = 48;
      eqdState.selected = 2;
      eqdState.bands = defaultBands.map((b) => ({ ...b }));
      root.querySelectorAll('.eqd-tab').forEach((t) => {
        const active = t.dataset.eqdMode === 'peq';
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      if (subtitleEl) {
        subtitleEl.textContent = 'Parametric EQ (20 Hz – 20 kHz) · Klik & geser titik kurva atau knob';
      }
      renderAll();
    }

    resetBtn?.addEventListener('click', resetStudio);

    root.querySelectorAll('.eqd-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const mode = tab.dataset.eqdMode || 'peq';
        eqdState.mode = mode;
        root.querySelectorAll('.eqd-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        if (subtitleEl) {
          subtitleEl.textContent =
            mode === 'peq'
              ? 'Parametric EQ (20 Hz – 20 kHz) · Klik & geser titik kurva atau knob'
              : mode === 'gate'
                ? 'Gate Mode · Atur titik & parameter band'
                : 'Compressor Mode · Atur titik & parameter band';
        }
        renderAll();
      });
    });

    buildGrid();
    renderAll(false);

    return {
      selectBand: setSelected,
      reset: resetStudio,
      getState: () => ({
        ...eqdState,
        bands: eqdState.bands.map((b) => ({ ...b })),
      }),
    };
  }

  function initInsertEffectDetailPage(deps) {
    const {
      slugifyEffect,
      isSlotOccupied,
      isInsertBypassed,
      setInsertBypassed,
      getInsertSlotContext,
      openInsertPickerForSlot,
      syncChannelInsertState,
    } = deps;

    let detailViewEl = document.getElementById('insertEffectDetailView');
    if (!detailViewEl) {
      detailViewEl = document.createElement('section');
      detailViewEl.id = 'insertEffectDetailView';
      detailViewEl.className = 'insert-detail-overlay';
      detailViewEl.hidden = true;
      detailViewEl.setAttribute('aria-hidden', 'true');
      detailViewEl.innerHTML = `
        <div class="insert-detail-card" role="dialog" aria-modal="true" aria-labelledby="fxDetailTitle">
          <div class="insert-detail-header">
            <div>
              <div class="insert-detail-meta" id="fxDetailMeta">CH 1 · INSERT 1/6</div>
              <h2 class="insert-detail-title" id="fxDetailTitle">Efek</h2>
            </div>
            <div class="insert-detail-header-actions">
              <button type="button" class="insert-detail-toggle" id="fxDetailBypassBtn">AKTIF</button>
              <button type="button" class="insert-detail-close" id="fxDetailCloseBtn" aria-label="Tutup detail efek">✕</button>
            </div>
          </div>
          <div class="insert-detail-body" id="fxDetailParamsContainer"></div>
          <div class="insert-detail-footer">
            <button type="button" class="insert-detail-btn" id="fxDetailChangeBtn">Ganti Efek</button>
            <button type="button" class="insert-detail-btn" id="fxDetailResetBtn">Reset</button>
            <button type="button" class="insert-detail-btn primary" id="fxDetailDoneBtn">Selesai</button>
          </div>
        </div>
      `;
      document.body.appendChild(detailViewEl);
    }

    const titleEl = detailViewEl.querySelector('#fxDetailTitle');
    const metaEl = detailViewEl.querySelector('#fxDetailMeta');
    const bypassBtn = detailViewEl.querySelector('#fxDetailBypassBtn');
    const closeBtn = detailViewEl.querySelector('#fxDetailCloseBtn');
    const changeBtn = detailViewEl.querySelector('#fxDetailChangeBtn');
    const resetBtn = detailViewEl.querySelector('#fxDetailResetBtn');
    const doneBtn = detailViewEl.querySelector('#fxDetailDoneBtn');
    const paramsContainer = detailViewEl.querySelector('#fxDetailParamsContainer');

    let currentSlotEl = null;
    let currentEffectMeta = null;
    let activeEqStudioInstance = null;

    function extractCleanSlotName(slotEl) {
      if (!slotEl) return '';
      const fromAttr = slotEl.dataset?.effect || slotEl.dataset?.insert || slotEl.getAttribute('aria-label') || '';
      if (fromAttr.trim()) return fromAttr.trim();

      const textChild = slotEl.querySelector?.('.insert-slot-name, .fx-name, span, strong');
      const rawText = (textChild ? textChild.textContent : slotEl.textContent) || '';
      return rawText
        .replace(/^(slot\s*\d+\s*[:\-–—]?\s*)/i, '')
        .replace(/\s*(aktif|bypass|on|off)\s*$/i, '')
        .trim();
    }

    function findEffectMeta(slotEl) {
      const rawName = extractCleanSlotName(slotEl);
      const slug = slugifyEffect(rawName);
      const matched =
        INSERT_EFFECTS.find((item) => item.id === slug) ||
        INSERT_EFFECTS.find((item) => item.name.toLowerCase() === rawName.toLowerCase()) ||
        INSERT_EFFECTS.find((item) => slug && slug.includes(item.id));

      return (
        matched || {
          id: slug || 'custom-effect',
          name: rawName || 'Insert Effect',
          category: 'utility',
          cpu: null,
        }
      );
    }

    function getDetailStateKey(slotEl, effectId) {
      const { chId, slotIndex } = getInsertSlotContext(slotEl);
      return `ch${chId}:slot${slotIndex}:${effectId}`;
    }

    function buildDefaultValues(effectId) {
      if (effectId === 'eq') {
        return {
          mode: 'peq',
          eqOn: true,
          hpfOn: true,
          hpfFreq: 48,
          selected: 2,
          bands: [
            { freq: 112, gain: 0.0, q: 2.0 },
            { freq: 920, gain: 7.4, q: 2.6 },
            { freq: 1370, gain: -6.3, q: 2.5 },
            { freq: 6800, gain: 0.0, q: 2.0 },
          ],
        };
      }
      const keys = EFFECT_PARAM_SETS[effectId] || ['drive', 'tone', 'mix'];
      const values = {};
      keys.forEach((k) => {
        const def = DEFAULT_DETAIL_PARAMS[k] || DEFAULT_DETAIL_PARAMS.mix;
        values[k] = def.defaultValue;
      });
      return values;
    }

    function getOrCreateDetailValues(slotEl, effectId) {
      const key = getDetailStateKey(slotEl, effectId);
      if (!insertDetailStates[key]) insertDetailStates[key] = buildDefaultValues(effectId);
      return insertDetailStates[key];
    }

    function syncHeaderBadge() {
      if (!currentSlotEl || !currentEffectMeta) return;
      const { chId, slotIndex } = getInsertSlotContext(currentSlotEl);
      const catLabel = CATEGORY_LABELS[currentEffectMeta.category] || currentEffectMeta.category;
      const cpuPart = currentEffectMeta.cpu ? ` · ${currentEffectMeta.cpu.toUpperCase()}` : '';
      if (metaEl) metaEl.textContent = `CH ${chId} · INSERT ${slotIndex}/${MAX_INSERT_SLOTS} · ${catLabel}${cpuPart}`;
      if (titleEl) titleEl.textContent = currentEffectMeta.name;
      const active = !isInsertBypassed(currentSlotEl);
      if (bypassBtn) {
        bypassBtn.textContent = active ? 'AKTIF' : 'BYPASS';
        bypassBtn.classList.toggle('is-bypassed', !active);
        bypassBtn.setAttribute('aria-pressed', String(active));
      }
    }

    function renderParams(slotEl, effectMeta) {
      if (!paramsContainer) return;
      activeEqStudioInstance = null;
      const vals = getOrCreateDetailValues(slotEl, effectMeta.id);

      if (effectMeta.id === 'eq') {
        detailViewEl.classList.add('is-eq-mode');
        paramsContainer.innerHTML = buildEqDetailStudioMarkup();
        const key = getDetailStateKey(slotEl, effectMeta.id);
        activeEqStudioInstance = initEqDetailStudio(paramsContainer, vals, (nextEqState) => {
          insertDetailStates[key] = nextEqState;
        });
        eqDetailApi = activeEqStudioInstance;
        return;
      }

      detailViewEl.classList.remove('is-eq-mode');
      const paramKeys = EFFECT_PARAM_SETS[effectMeta.id] || ['drive', 'tone', 'mix'];
      paramsContainer.innerHTML = '';

      paramKeys.forEach((pKey) => {
        const spec = DEFAULT_DETAIL_PARAMS[pKey] || DEFAULT_DETAIL_PARAMS.mix;
        const currentVal = clamp(Number(vals[pKey] ?? spec.defaultValue), spec.min, spec.max);
        vals[pKey] = currentVal;

        const row = document.createElement('div');
        row.className = 'insert-detail-param';

        const topRow = document.createElement('div');
        topRow.className = 'insert-detail-param-head';

        const labelSpan = document.createElement('span');
        labelSpan.className = 'insert-detail-param-label';
        labelSpan.textContent = spec.label;

        const valSpan = document.createElement('output');
        valSpan.className = 'insert-detail-param-val';
        valSpan.textContent = `${currentVal}${spec.unit ? ` ${spec.unit}` : ''}`;

        topRow.appendChild(labelSpan);
        topRow.appendChild(valSpan);

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.className = 'insert-detail-slider';
        slider.min = String(spec.min);
        slider.max = String(spec.max);
        slider.step = String(spec.step);
        slider.value = String(currentVal);

        slider.addEventListener('input', () => {
          const nextNum = Number(slider.value);
          vals[pKey] = nextNum;
          valSpan.textContent = `${nextNum}${spec.unit ? ` ${spec.unit}` : ''}`;
        });

        row.appendChild(topRow);
        row.appendChild(slider);
        paramsContainer.appendChild(row);
      });
    }

    function openDetailForSlot(slotEl) {
      if (!slotEl || !isSlotOccupied(slotEl)) return;
      currentSlotEl = slotEl;
      currentEffectMeta = findEffectMeta(slotEl);
      syncHeaderBadge();
      renderParams(currentSlotEl, currentEffectMeta);
      detailViewEl.hidden = false;
      detailViewEl.setAttribute('aria-hidden', 'false');
    }

    function closeDetailView() {
      if (currentSlotEl && currentEffectMeta?.id === 'eq' && activeEqStudioInstance?.getState) {
        const key = getDetailStateKey(currentSlotEl, currentEffectMeta.id);
        insertDetailStates[key] = activeEqStudioInstance.getState();
      }
      if (currentSlotEl?.parentElement) syncChannelInsertState(currentSlotEl.parentElement);
      detailViewEl.classList.remove('is-eq-mode');
      detailViewEl.hidden = true;
      detailViewEl.setAttribute('aria-hidden', 'true');
      activeEqStudioInstance = null;
      currentSlotEl = null;
      currentEffectMeta = null;
    }

    bypassBtn?.addEventListener('click', () => {
      if (!currentSlotEl) return;
      setInsertBypassed(currentSlotEl, !isInsertBypassed(currentSlotEl));
      syncHeaderBadge();
    });

    resetBtn?.addEventListener('click', () => {
      if (!currentSlotEl || !currentEffectMeta) return;
      const key = getDetailStateKey(currentSlotEl, currentEffectMeta.id);
      insertDetailStates[key] = buildDefaultValues(currentEffectMeta.id);
      renderParams(currentSlotEl, currentEffectMeta);
    });

    changeBtn?.addEventListener('click', () => {
      const targetSlot = currentSlotEl;
      closeDetailView();
      if (targetSlot) openInsertPickerForSlot(targetSlot);
    });

    closeBtn?.addEventListener('click', closeDetailView);
    doneBtn?.addEventListener('click', closeDetailView);

    detailViewEl.addEventListener('click', (e) => {
      if (e.target === detailViewEl) closeDetailView();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !detailViewEl.hidden) closeDetailView();
    });

    return { openDetailForSlot, closeDetailView };
  }

  function initInsertEffectPicker() {
    const modalEl = document.getElementById('insertEffectPicker');
    if (!modalEl) return;

    const targetLabel = document.getElementById('fxPickerTarget');
    const searchInput = document.getElementById('fxSearchInput');
    const categoryTabs = document.getElementById('fxCategoryTabs');
    const listContainer = document.getElementById('fxListContainer');
    const closeBtn = document.getElementById('fxPickerClose');
    const cancelBtn = document.getElementById('fxCancelBtn');
    const applyBtn = document.getElementById('fxApplyBtn');
    const clearBtn = document.getElementById('fxClearSlotBtn');

    if (!listContainer || !applyBtn || !clearBtn || !closeBtn || !cancelBtn) return;

    let activeSlotEl = null;
    let activeCategory = 'all';
    let selectedEffect = null;

    function slugifyEffect(name) {
      return String(name || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    }

    function isSlotOccupied(slotEl) {
      if (!slotEl || slotEl.classList.contains('insert-add-bar')) return false;
      const text = (slotEl.textContent || '').trim();
      return Boolean(text) && !/kosong|empty|tanpa insert|\+/i.test(text) && !slotEl.classList.contains('empty-slot');
    }

    function isInsertBypassed(slotEl) {
      return Boolean(slotEl?.classList.contains('is-bypassed') || slotEl?.dataset?.bypassed === 'true');
    }

    function syncChannelInsertState(containerEl) {
      const list = containerEl || activeSlotEl?.parentElement;
      if (!list) return;
      const chId = list.dataset?.channel || list.closest?.('.channel-strip')?.dataset?.channel || '';
      if (!chId) return;
      insertStates[`ch${chId}`] = [...list.querySelectorAll('.insert-slot:not(.insert-add-bar)')].map((slot, idx) => {
        const text = (slot.textContent || '').trim();
        const occupied = isSlotOccupied(slot);
        const bypassed = occupied && isInsertBypassed(slot);
        return {
          slot: idx + 1,
          effect: occupied ? text : null,
          insertKey: occupied ? (slot.dataset.insert || slugifyEffect(text)) : null,
          active: occupied && !bypassed,
          bypassed,
        };
      });
    }

    function setInsertBypassed(slotEl, bypassed) {
      if (!slotEl || !isSlotOccupied(slotEl)) return false;
      const nextBypassed = Boolean(bypassed);
      const nextActive = !nextBypassed;
      slotEl.classList.toggle('is-bypassed', nextBypassed);
      slotEl.classList.toggle('active', nextActive);
      slotEl.dataset.bypassed = String(nextBypassed);
      slotEl.setAttribute('aria-pressed', String(nextActive));
      syncChannelInsertState(slotEl.parentElement);
      return nextActive;
    }

    function toggleInsertSlotActive(slotEl) {
      if (!slotEl || !isSlotOccupied(slotEl)) return false;
      return setInsertBypassed(slotEl, !isInsertBypassed(slotEl));
    }

    function getOccupiedInsertCount(containerEl) {
      if (!containerEl) return 0;
      return [...containerEl.querySelectorAll('.insert-slot:not(.insert-add-bar)')].filter(isSlotOccupied).length;
    }

    function createInsertAddBar(channelNum = '') {
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = 'insert-slot insert-add-bar';
      bar.dataset.insertAddSlot = 'true';
      if (channelNum) bar.dataset.channel = String(channelNum);
      bar.setAttribute('aria-label', 'Tambah efek insert');
      bar.innerHTML = `<span class="insert-add-plus">+</span><span class="insert-add-text">Tambah Insert</span>`;
      return bar;
    }

    function ensureInsertAddBars() {
      const containers = new Set();
      document.querySelectorAll('.insert-slot:not(.insert-add-bar)').forEach((slot) => {
        if (!slot.closest('.master-strip') && slot.parentElement) containers.add(slot.parentElement);
      });
      document.querySelectorAll('[data-insert-list], .insert-slots, .insert-list').forEach((el) => {
        if (!el.closest('.master-strip')) containers.add(el);
      });

      containers.forEach((container) => {
        const chNum = container.dataset?.channel || container.closest?.('[data-channel]')?.dataset?.channel || '';
        const occupiedCount = getOccupiedInsertCount(container);
        const existingBars = [...container.querySelectorAll('.insert-add-bar')];

        if (occupiedCount >= MAX_INSERT_SLOTS) {
          existingBars.forEach((bar) => bar.remove());
        } else {
          const addBar = existingBars[0] || createInsertAddBar(chNum);
          existingBars.slice(1).forEach((dup) => dup.remove());
          if (chNum && !addBar.dataset.channel) addBar.dataset.channel = String(chNum);
          container.appendChild(addBar);
        }
        syncChannelInsertState(container);
      });
    }

    function getInsertSlotContext(slotEl) {
      const strip = slotEl.closest('.channel-strip');
      const chId = strip?.dataset.channel || (strip?.classList.contains('master-strip') ? 'MASTER' : 'CH');
      const slots = Array.from(slotEl.parentElement?.querySelectorAll('.insert-slot:not(.insert-add-bar)') || []);
      const idx = slots.indexOf(slotEl);
      return { chId, slotIndex: idx >= 0 ? idx + 1 : slots.length + 1 };
    }

    function closeInsertPicker() {
      modalEl.hidden = true;
      modalEl.setAttribute('aria-hidden', 'true');
      activeSlotEl = null;
      selectedEffect = null;
      clearBtn.hidden = false;
    }

    function applyInsertSelection() {
      if (!activeSlotEl || !selectedEffect) return;
      const parent = activeSlotEl.parentElement;
      const slug = slugifyEffect(selectedEffect);

      if (activeSlotEl.classList.contains('insert-add-bar')) {
        if (getOccupiedInsertCount(parent) >= MAX_INSERT_SLOTS) {
          closeInsertPicker();
          return;
        }
        const chId = activeSlotEl.dataset.channel || activeSlotEl.closest('.channel-strip')?.dataset?.channel || '';
        const newSlot = document.createElement('button');
        newSlot.type = 'button';
        newSlot.className = 'insert-slot active';
        newSlot.dataset.bypassed = 'false';
        newSlot.setAttribute('aria-pressed', 'true');
        if (chId) newSlot.dataset.channel = String(chId);
        newSlot.dataset.insert = slug;
        newSlot.dataset.effect = selectedEffect;
        newSlot.textContent = selectedEffect;
        parent?.insertBefore(newSlot, activeSlotEl);
      } else {
        activeSlotEl.textContent = selectedEffect;
        activeSlotEl.classList.remove('empty-slot', 'is-bypassed');
        activeSlotEl.classList.add('active');
        activeSlotEl.dataset.bypassed = 'false';
        activeSlotEl.setAttribute('aria-pressed', 'true');
        activeSlotEl.dataset.insert = slug;
        activeSlotEl.dataset.effect = selectedEffect;
      }

      ensureInsertAddBars();
      syncChannelInsertState(parent);
      closeInsertPicker();
    }

    function renderInsertEffects() {
      const query = (searchInput?.value || '').trim().toLowerCase();
      const filtered = INSERT_EFFECTS.filter((fx) => {
        const matchCat = activeCategory === 'all' || fx.category === activeCategory;
        const matchQuery = !query || fx.name.toLowerCase().includes(query);
        return matchCat && matchQuery;
      });

      listContainer.innerHTML = '';
      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'fx-empty';
        empty.textContent = 'Efek tidak ditemukan.';
        listContainer.appendChild(empty);
        return;
      }

      filtered.forEach((fx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fx-item' + (selectedEffect === fx.name ? ' selected' : '');
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(selectedEffect === fx.name));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'fx-item-name';
        nameSpan.textContent = fx.name;
        btn.appendChild(nameSpan);

        if (fx.cpu) {
          const badge = document.createElement('span');
          badge.className = 'fx-cpu-badge';
          badge.textContent = fx.cpu;
          btn.appendChild(badge);
        }

        btn.addEventListener('click', () => {
          selectedEffect = fx.name;
          applyBtn.disabled = false;
          renderInsertEffects();
        });

        btn.addEventListener('dblclick', () => {
          selectedEffect = fx.name;
          applyInsertSelection();
        });

        listContainer.appendChild(btn);
      });
    }

    function openInsertPickerForSlot(slotEl) {
      if (!slotEl || slotEl.getAttribute('aria-disabled') === 'true') return;
      const isAddBar = slotEl.classList.contains('insert-add-bar');
      if (isAddBar && getOccupiedInsertCount(slotEl.parentElement) >= MAX_INSERT_SLOTS) {
        ensureInsertAddBars();
        return;
      }
      activeSlotEl = slotEl;
      const { chId, slotIndex } = getInsertSlotContext(slotEl);
      if (targetLabel) {
        targetLabel.textContent = isAddBar
          ? `CH ${chId} · Baru (Slot ${slotIndex}/${MAX_INSERT_SLOTS})`
          : `CH ${chId} · Slot ${slotIndex}/${MAX_INSERT_SLOTS}`;
      }
      const occupied = isSlotOccupied(slotEl);
      selectedEffect = isAddBar || !occupied ? null : (slotEl.textContent || '').trim();
      applyBtn.disabled = !selectedEffect;
      clearBtn.hidden = isAddBar;
      activeCategory = 'all';
      if (searchInput) searchInput.value = '';
      categoryTabs?.querySelectorAll('.fx-cat-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.cat === 'all');
      });
      renderInsertEffects();
      modalEl.hidden = false;
      modalEl.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => searchInput?.focus());
    }

    function clearInsertSlot() {
      if (!activeSlotEl || activeSlotEl.classList.contains('insert-add-bar')) return;
      const parent = activeSlotEl.parentElement;
      activeSlotEl.textContent = 'Tanpa insert';
      activeSlotEl.classList.remove('active', 'is-bypassed');
      activeSlotEl.classList.add('empty-slot');
      activeSlotEl.dataset.bypassed = 'false';
      activeSlotEl.removeAttribute('aria-pressed');
      delete activeSlotEl.dataset.effect;
      delete activeSlotEl.dataset.insert;
      ensureInsertAddBars();
      syncChannelInsertState(parent);
      closeInsertPicker();
    }

    const detailController = initInsertEffectDetailPage({
      slugifyEffect,
      isSlotOccupied,
      isInsertBypassed,
      setInsertBypassed,
      getInsertSlotContext,
      openInsertPickerForSlot,
      syncChannelInsertState,
    });
    openDetailForSlotFn = detailController.openDetailForSlot;

    document.addEventListener('click', (event) => {
      const slot = event.target.closest('.insert-slot');
      if (slot) {
        event.preventDefault();
        event.stopPropagation();

        if (isSlotOccupied(slot)) {
          const key = `insert:${slot.dataset.channel || ''}:${slot.dataset.insert || slot.textContent.trim()}`;
          if (isDoubleTap(key)) {
            if (singleClickTimer) {
              clearTimeout(singleClickTimer);
              singleClickTimer = 0;
            }
            toggleInsertSlotActive(slot);
            return;
          }

          if (singleClickTimer) clearTimeout(singleClickTimer);
          singleClickTimer = window.setTimeout(() => {
            singleClickTimer = 0;
            if (slot.isConnected) openDetailForSlotFn?.(slot);
          }, DOUBLE_TAP_MS);
          return;
        }

        openInsertPickerForSlot(slot);
        return;
      }

      if (event.target.closest('#insertEffectPicker [data-fx-close]')) {
        closeInsertPicker();
      }
    });

    searchInput?.addEventListener('input', renderInsertEffects);

    categoryTabs?.addEventListener('click', (event) => {
      const tab = event.target.closest('.fx-cat-btn');
      if (!tab) return;
      activeCategory = tab.dataset.cat;
      categoryTabs.querySelectorAll('.fx-cat-btn').forEach((btn) => {
        btn.classList.toggle('active', btn === tab);
      });
      renderInsertEffects();
    });

    applyBtn.addEventListener('click', applyInsertSelection);
    clearBtn.addEventListener('click', clearInsertSlot);
    closeBtn.addEventListener('click', closeInsertPicker);
    cancelBtn.addEventListener('click', closeInsertPicker);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modalEl.hidden) closeInsertPicker();
    });

    ensureInsertAddBars();
  }

  function initCurveStudio() {
    const svgEl = document.getElementById('curveSvg');
    const graphBox = document.getElementById('graphBox');
    if (!svgEl) return;

    const curveState = {
      mode: 'peq',
      peq: {
        on: true,
        hpf: true,
        selected: 0,
        lowcut: { x: 60, y: 210 },
        bands: [
          { x: 150, y: 140, q: 2.5, color: '#06b6d4', label: 'Band 1 (Low)' },
          { x: 270, y: 140, q: 2.5, color: '#a855f7', label: 'Band 2 (Low-Mid)' },
          { x: 390, y: 140, q: 2.5, color: '#eab308', label: 'Band 3 (High-Mid)' },
          { x: 510, y: 140, q: 2.5, color: '#f97316', label: 'Band 4 (High)' },
        ],
      },
      gate: { on: true, thr: -40, range: 40, atk: 10, rel: 80 },
      comp: { on: true, thr: -20, ratio: 2.5, atk: 25, rel: 140 },
    };

    let draggingTarget = null;
    let activeKnob = null;
    let knobStartY = 0;
    let knobStartNorm = 0;

    function formatFreq(xNorm) {
      const hz = Math.round(20 * Math.pow(1000, clamp(xNorm, 0, 1)));
      return hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${hz} Hz`;
    }

    function formatGainFromY(y, height = 280) {
      const centerY = height / 2;
      const db = clamp(((centerY - y) / (height * 0.43)) * 15, -15, 15);
      return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
    }

    function buildPeqPaths(peq, width = 600, height = 280) {
      const centerY = height / 2;
      const steps = 160;
      const dx = width / steps;

      const bandOffset = (x, band) => {
        const gain = band.y - centerY;
        const qWidth = 90 / (band.q || 2.5);
        const dist = (x - band.x) / qWidth;
        return gain / (1 + dist * dist);
      };

      const lowcutOffset = (x) => {
        if (!peq.hpf) return 0;
        const cutDepth = peq.lowcut.y - centerY;
        if (x <= peq.lowcut.x) return cutDepth;
        const dist = (x - peq.lowcut.x) / 34;
        return cutDepth / (1 + Math.pow(dist, 2.5));
      };

      const mainPts = [];
      const lcPts = [];
      const bandPts = [[], [], [], []];

      for (let i = 0; i <= steps; i++) {
        const x = i * dx;
        const yLc = lowcutOffset(x);
        const y0 = bandOffset(x, peq.bands[0]);
        const y1 = bandOffset(x, peq.bands[1]);
        const y2 = bandOffset(x, peq.bands[2]);
        const y3 = bandOffset(x, peq.bands[3]);

        lcPts.push(`${x.toFixed(1)} ${(centerY + yLc).toFixed(1)}`);
        bandPts[0].push(`${x.toFixed(1)} ${(centerY + y0).toFixed(1)}`);
        bandPts[1].push(`${x.toFixed(1)} ${(centerY + y1).toFixed(1)}`);
        bandPts[2].push(`${x.toFixed(1)} ${(centerY + y2).toFixed(1)}`);
        bandPts[3].push(`${x.toFixed(1)} ${(centerY + y3).toFixed(1)}`);

        const yTotal = clamp(centerY + yLc + y0 + y1 + y2 + y3, 10, height - 10);
        mainPts.push(`${x.toFixed(1)} ${yTotal.toFixed(1)}`);
      }

      return {
        curve: 'M ' + mainPts.join(' L '),
        fillLowcut: peq.hpf ? `M 0 ${centerY} L ` + lcPts.join(' L ') + ` L ${width} ${centerY} Z` : '',
        fillB0: `M 0 ${centerY} L ` + bandPts[0].join(' L ') + ` L ${width} ${centerY} Z`,
        fillB1: `M 0 ${centerY} L ` + bandPts[1].join(' L ') + ` L ${width} ${centerY} Z`,
        fillB2: `M 0 ${centerY} L ` + bandPts[2].join(' L ') + ` L ${width} ${centerY} Z`,
        fillB3: `M 0 ${centerY} L ` + bandPts[3].join(' L ') + ` L ${width} ${centerY} Z`,
      };
    }

    function buildGatePaths(gate, width = 600, height = 280) {
      const thrNorm = (gate.thr + 80) / 80;
      const xKnee = clamp(thrNorm * width, 85, width - 25);
      const yKnee = height - thrNorm * height;
      const rangeDrop = (gate.range / 80) * (height - 16 - yKnee);
      const yFloor = Math.min(height - 16, yKnee + Math.max(0, rangeDrop));
      const xFloor = Math.max(25, xKnee - 65);

      return {
        curve: `M 0 ${yFloor.toFixed(1)} L ${xFloor.toFixed(1)} ${yFloor.toFixed(1)} L ${xKnee.toFixed(1)} ${yKnee.toFixed(1)} L ${width} 0`,
        fill: `M 0 ${height} L 0 ${yFloor.toFixed(1)} L ${xFloor.toFixed(1)} ${yFloor.toFixed(1)} L ${xKnee.toFixed(1)} ${yKnee.toFixed(1)} L ${width} 0 L ${width} ${height} Z`,
        x1: xFloor,
        y1: yFloor,
        x2: xKnee,
        y2: yKnee,
      };
    }

    function buildCompPaths(comp, width = 600, height = 280) {
      const norm = (comp.thr + 60) / 60;
      const xKnee = clamp(norm * width, 30, width - 70);
      const yKnee = clamp(height - norm * height, 20, height - 20);
      const slope = 1 / Math.max(1, comp.ratio);
      const dx = width - 25 - xKnee;
      const yEnd = Math.max(15, yKnee - dx * slope);

      return {
        curve: `M 0 ${height} L ${xKnee.toFixed(1)} ${yKnee.toFixed(1)} L ${width - 25} ${yEnd.toFixed(1)}`,
        fill: `M 0 ${height} L ${xKnee.toFixed(1)} ${yKnee.toFixed(1)} L ${width - 25} ${yEnd.toFixed(1)} L ${width - 25} ${height} Z`,
        x1: xKnee,
        y1: yKnee,
        x2: width - 25,
        y2: yEnd,
      };
    }

    function renderHeaderMeta() {
      const sub = document.getElementById('modeSubtitle');
      const toggles = document.getElementById('modeToggles');
      const bandSel = document.getElementById('bandSelector');
      const yAxis = document.getElementById('yAxisLabels');
      const xAxis = document.getElementById('xAxisLabels');
      const refLine = document.getElementById('refLine');
      const peqLayer = document.getElementById('peqLayer');
      const dynLayer = document.getElementById('dynLayer');

      if (peqLayer) peqLayer.style.display = curveState.mode === 'peq' ? 'block' : 'none';
      if (dynLayer) dynLayer.style.display = curveState.mode !== 'peq' ? 'block' : 'none';

      if (curveState.mode === 'peq') {
        if (sub) sub.textContent = 'Parametric EQ (20 Hz – 20 kHz) · Klik & geser titik kurva atau knob';
        refLine?.setAttribute('y1', '140');
        refLine?.setAttribute('y2', '140');
        if (yAxis) yAxis.innerHTML = '<span>+15</span><span>+10</span><span>+5</span><span>0</span><span>-5</span><span>-10</span><span>-15</span>';
        if (xAxis) xAxis.innerHTML = '<span>20</span><span>50</span><span>100</span><span>250</span><span>500</span><span>1k</span><span>2.5k</span><span>5k</span><span>10k</span><span>20k</span>';
        if (toggles) {
          toggles.innerHTML = `
            <button type="button" class="toggle-pill ${curveState.peq.on ? 'on' : ''}" onclick="window.__curveStudio.togglePeqOn()">${curveState.peq.on ? 'EQ: ON' : 'EQ: OFF'}</button>
            <button type="button" class="toggle-pill ${curveState.peq.hpf ? 'warn' : ''}" onclick="window.__curveStudio.toggleHpf()">HPF: ${curveState.peq.hpf ? 'ON' : 'OFF'}</button>
          `;
        }
        if (bandSel) {
          bandSel.innerHTML =
            `<button type="button" class="band-chip ${curveState.peq.selected === 'lowcut' ? 'selected' : ''}" onclick="window.__curveStudio.selectBand('lowcut')">Lowcut</button>` +
            curveState.peq.bands
              .map(
                (b, idx) =>
                  `<button type="button" class="band-chip ${curveState.peq.selected === idx ? 'selected' : ''}" style="border-bottom:2px solid ${b.color};" onclick="window.__curveStudio.selectBand(${idx})">B${idx + 1}</button>`
              )
              .join('');
        }
      } else if (curveState.mode === 'gate') {
        if (sub) sub.textContent = 'Noise Gate Transfer Curve · Geser titik threshold & floor atau atur knob';
        refLine?.setAttribute('y1', '280');
        refLine?.setAttribute('y2', '0');
        if (yAxis) yAxis.innerHTML = '<span>0</span><span>-20</span><span>-40</span><span>-60</span><span>-80</span>';
        if (xAxis) xAxis.innerHTML = '<span>-80</span><span>-60</span><span>-40</span><span>-20</span><span>0 dB</span>';
        if (bandSel) bandSel.innerHTML = '';
        if (toggles) {
          toggles.innerHTML = `<button type="button" class="toggle-pill ${curveState.gate.on ? 'on' : ''}" onclick="window.__curveStudio.toggleGateOn()">${curveState.gate.on ? 'GATE: ON' : 'GATE: OFF'}</button>`;
        }
      } else {
        if (sub) sub.textContent = 'Compressor Transfer Curve · Geser titik threshold & ratio atau atur knob';
        refLine?.setAttribute('y1', '280');
        refLine?.setAttribute('y2', '0');
        if (yAxis) yAxis.innerHTML = '<span>0</span><span>-15</span><span>-30</span><span>-45</span><span>-60</span>';
        if (xAxis) xAxis.innerHTML = '<span>-60</span><span>-45</span><span>-30</span><span>-15</span><span>0 dB</span>';
        if (bandSel) bandSel.innerHTML = '';
        if (toggles) {
          toggles.innerHTML = `<button type="button" class="toggle-pill ${curveState.comp.on ? 'on' : ''}" onclick="window.__curveStudio.toggleCompOn()">${curveState.comp.on ? 'COMP: ON' : 'COMP: OFF'}</button>`;
        }
      }
    }

    function renderCurveCanvas() {
      if (curveState.mode === 'peq') {
        const res = buildPeqPaths(curveState.peq, 600, 280);
        const curveEl = document.getElementById('peqCurve');
        curveEl?.setAttribute('d', res.curve);
        curveEl?.setAttribute('stroke', curveState.peq.on ? '#eab308' : '#64748b');

        ['fillLowcut', 'fillB0', 'fillB1', 'fillB2', 'fillB3'].forEach((id) => {
          document.getElementById(id)?.setAttribute('d', curveState.peq.on ? res[id] : '');
        });

        const lcNode = document.getElementById('nodeLowcut');
        if (lcNode) {
          lcNode.setAttribute('cx', curveState.peq.lowcut.x);
          lcNode.setAttribute('cy', curveState.peq.lowcut.y);
          lcNode.style.display = curveState.peq.on && curveState.peq.hpf ? 'block' : 'none';
          lcNode.setAttribute('stroke-width', curveState.peq.selected === 'lowcut' ? '3' : '1.5');
        }

        curveState.peq.bands.forEach((b, idx) => {
          const node = document.getElementById('nodeB' + idx);
          if (!node) return;
          node.setAttribute('cx', b.x);
          node.setAttribute('cy', b.y);
          node.style.display = curveState.peq.on ? 'block' : 'none';
          node.setAttribute('stroke-width', curveState.peq.selected === idx ? '3' : '1.5');
        });
      } else if (curveState.mode === 'gate') {
        const g = buildGatePaths(curveState.gate, 600, 280);
        const cEl = document.getElementById('dynCurve');
        const fEl = document.getElementById('dynFill');
        cEl?.setAttribute('d', g.curve);
        cEl?.setAttribute('stroke', curveState.gate.on ? '#f59e0b' : '#64748b');
        fEl?.setAttribute('d', curveState.gate.on ? g.fill : '');
        fEl?.setAttribute('fill', 'url(#gradDyn)');
        document.getElementById('dynNode1')?.setAttribute('cx', g.x1);
        document.getElementById('dynNode1')?.setAttribute('cy', g.y1);
        document.getElementById('dynNode2')?.setAttribute('cx', g.x2);
        document.getElementById('dynNode2')?.setAttribute('cy', g.y2);
      } else {
        const c = buildCompPaths(curveState.comp, 600, 280);
        const cEl = document.getElementById('dynCurve');
        const fEl = document.getElementById('dynFill');
        cEl?.setAttribute('d', c.curve);
        cEl?.setAttribute('stroke', curveState.comp.on ? '#3b82f6' : '#64748b');
        fEl?.setAttribute('d', curveState.comp.on ? c.fill : '');
        fEl?.setAttribute('fill', '#3b82f6');
        fEl?.setAttribute('fill-opacity', '0.18');
        document.getElementById('dynNode1')?.setAttribute('cx', c.x1);
        document.getElementById('dynNode1')?.setAttribute('cy', c.y1);
        document.getElementById('dynNode2')?.setAttribute('cx', c.x2);
        document.getElementById('dynNode2')?.setAttribute('cy', c.y2);
      }
    }

    function makeKnobHtml(label, normVal, key, textVal) {
      const clampedVal = clamp(normVal, 0, 1);
      const deg = (clampedVal - 0.5) * 270;
      return `
        <div class="knob-item">
          <span class="knob-title">${label}</span>
          <div class="rotary-knob" data-key="${key}" data-norm="${clampedVal}">
            <div class="knob-needle" style="transform: rotate(${deg.toFixed(1)}deg);"></div>
          </div>
          <span class="knob-readout">${textVal}</span>
        </div>
      `;
    }

    function renderKnobsAndReadout() {
      const container = document.getElementById('knobsContainer');
      const readout = document.getElementById('statusReadout');
      if (!container || !readout) return;

      if (curveState.mode === 'peq') {
        const sel = curveState.peq.selected;
        if (sel === 'lowcut') {
          const freqHz = Math.round(20 + (curveState.peq.lowcut.x / 600) * 600);
          const norm = (curveState.peq.lowcut.x - 20) / 180;
          container.innerHTML = makeKnobHtml('HPF Freq', norm, 'peq_lc_freq', `${freqHz} Hz`);
          readout.innerHTML = `<strong>Node:</strong> Lowcut HPF<br><strong>Cutoff:</strong> ${freqHz} Hz (24 dB/oct)`;
        } else {
          const band = curveState.peq.bands[sel] || curveState.peq.bands[0];
          const freqTxt = formatFreq(band.x / 600);
          const gainTxt = formatGainFromY(band.y, 280);
          const qNorm = (band.q - 0.5) / 9.5;
          const gainNorm = (255 - band.y) / 230;
          const freqNorm = (band.x - 30) / 540;

          container.innerHTML =
            makeKnobHtml('Freq', freqNorm, 'peq_freq', freqTxt) +
            makeKnobHtml('Q', qNorm, 'peq_q', band.q.toFixed(1)) +
            makeKnobHtml('Gain', gainNorm, 'peq_gain', gainTxt);

          readout.innerHTML = `<strong>${band.label}</strong><br><strong>Freq:</strong> ${freqTxt} · <strong>Gain:</strong> ${gainTxt}<br><strong>Q Factor:</strong> ${band.q.toFixed(1)}`;
        }
      } else if (curveState.mode === 'gate') {
        const g = curveState.gate;
        container.innerHTML =
          makeKnobHtml('Threshold', (g.thr + 80) / 80, 'gate_thr', `${g.thr.toFixed(1)} dB`) +
          makeKnobHtml('Range', g.range / 80, 'gate_range', `${Math.round(g.range)} dB`) +
          makeKnobHtml('Attack', g.atk / 100, 'gate_atk', `${g.atk.toFixed(1)} ms`) +
          makeKnobHtml('Release', g.rel / 400, 'gate_rel', `${Math.round(g.rel)} ms`);

        readout.innerHTML = `<strong>Gate Status:</strong> ${g.on ? 'Active' : 'Bypass'}<br><strong>Thr:</strong> ${g.thr.toFixed(1)} dB · <strong>Range:</strong> ${Math.round(g.range)} dB<br><strong>Atk/Rel:</strong> ${g.atk.toFixed(1)}ms / ${Math.round(g.rel)}ms`;
      } else {
        const c = curveState.comp;
        container.innerHTML =
          makeKnobHtml('Threshold', (c.thr + 60) / 60, 'comp_thr', `${c.thr.toFixed(1)} dB`) +
          makeKnobHtml('Ratio', (c.ratio - 1) / 9, 'comp_ratio', `${c.ratio.toFixed(1)}:1`) +
          makeKnobHtml('Attack', c.atk / 150, 'comp_atk', `${c.atk.toFixed(1)} ms`) +
          makeKnobHtml('Release', c.rel / 500, 'comp_rel', `${Math.round(c.rel)} ms`);

        readout.innerHTML = `<strong>Comp Status:</strong> ${c.on ? 'Active' : 'Bypass'}<br><strong>Thr:</strong> ${c.thr.toFixed(1)} dB · <strong>Ratio:</strong> ${c.ratio.toFixed(1)}:1<br><strong>Atk/Rel:</strong> ${c.atk.toFixed(1)}ms / ${Math.round(c.rel)}ms`;
      }

      attachKnobEvents();
    }

    function applyKnobDelta(key, newNorm) {
      const n = clamp(newNorm, 0, 1);
      if (key === 'peq_lc_freq') curveState.peq.lowcut.x = 20 + n * 180;
      else if (key === 'peq_freq') {
        const b = curveState.peq.bands[curveState.peq.selected];
        if (b) b.x = 30 + n * 540;
      } else if (key === 'peq_q') {
        const b = curveState.peq.bands[curveState.peq.selected];
        if (b) b.q = 0.5 + n * 9.5;
      } else if (key === 'peq_gain') {
        const b = curveState.peq.bands[curveState.peq.selected];
        if (b) b.y = 255 - n * 230;
      } else if (key === 'gate_thr') curveState.gate.thr = -80 + n * 80;
      else if (key === 'gate_range') curveState.gate.range = n * 80;
      else if (key === 'gate_atk') curveState.gate.atk = 0.1 + n * 99.9;
      else if (key === 'gate_rel') curveState.gate.rel = 5 + n * 395;
      else if (key === 'comp_thr') curveState.comp.thr = -60 + n * 60;
      else if (key === 'comp_ratio') curveState.comp.ratio = 1 + n * 9;
      else if (key === 'comp_atk') curveState.comp.atk = 0.1 + n * 149.9;
      else if (key === 'comp_rel') curveState.comp.rel = 10 + n * 490;

      renderCurveCanvas();
      renderKnobsAndReadout();
    }

    function attachKnobEvents() {
      document.querySelectorAll('#knobsContainer .rotary-knob').forEach((knob) => {
        const onStart = (clientY) => {
          activeKnob = knob.dataset.key;
          knobStartY = clientY;
          knobStartNorm = parseFloat(knob.dataset.norm || '0.5');
        };
        knob.addEventListener('mousedown', (e) => {
          onStart(e.clientY);
          e.preventDefault();
        });
        knob.addEventListener('touchstart', (e) => {
          if (e.touches.length) {
            onStart(e.touches[0].clientY);
            e.preventDefault();
          }
        }, { passive: false });
      });
    }

    function handlePointerMove(clientX, clientY) {
      if (activeKnob) {
        const deltaNorm = (knobStartY - clientY) / 140;
        applyKnobDelta(activeKnob, knobStartNorm + deltaNorm);
        return;
      }
      if (!draggingTarget) return;

      const rect = svgEl.getBoundingClientRect();
      const x = clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 600, 0, 600);
      const y = clamp(((clientY - rect.top) / Math.max(1, rect.height)) * 280, 0, 280);

      if (draggingTarget === 'lowcut') {
        curveState.peq.lowcut.x = clamp(x, 20, 200);
        curveState.peq.lowcut.y = clamp(y, 150, 265);
      } else if (draggingTarget.startsWith('band_')) {
        const idx = parseInt(draggingTarget.split('_')[1], 10);
        const b = curveState.peq.bands[idx];
        if (b) {
          b.x = clamp(x, 30, 570);
          b.y = clamp(y, 25, 255);
        }
      } else if (curveState.mode === 'gate') {
        if (draggingTarget === 'dyn2') curveState.gate.thr = clamp((x / 600) * 80 - 80, -80, 0);
        else if (draggingTarget === 'dyn1') curveState.gate.range = clamp((y / 280) * 80, 0, 80);
      } else if (curveState.mode === 'comp') {
        if (draggingTarget === 'dyn1') curveState.comp.thr = clamp((x / 600) * 60 - 60, -60, 0);
        else if (draggingTarget === 'dyn2') {
          const xKnee = ((curveState.comp.thr + 60) / 60) * 600;
          const yKnee = 280 - ((curveState.comp.thr + 60) / 60) * 280;
          const dx = Math.max(20, 575 - xKnee);
          const slope = Math.max(0.1, (yKnee - y) / dx);
          curveState.comp.ratio = clamp(1 / slope, 1, 10);
        }
      }

      renderCurveCanvas();
      renderKnobsAndReadout();
    }

    function renderAll() {
      renderHeaderMeta();
      renderCurveCanvas();
      renderKnobsAndReadout();
    }

    function switchMode(newMode) {
      curveState.mode = newMode;
      document.getElementById('tabPeq')?.classList.toggle('active', newMode === 'peq');
      document.getElementById('tabGate')?.classList.toggle('active', newMode === 'gate');
      document.getElementById('tabComp')?.classList.toggle('active', newMode === 'comp');
      renderAll();
    }

    function applyCurvePreset(presetName) {
      if (presetName === 'flat') {
        curveState.peq.hpf = false;
        curveState.peq.bands.forEach((b) => { b.y = 140; });
      } else if (presetName === 'vocal') {
        curveState.peq.hpf = true;
        curveState.peq.lowcut = { x: 68, y: 215 };
        curveState.peq.bands[0] = { x: 140, y: 152, q: 2.0, color: '#06b6d4', label: 'Band 1 (Low)' };
        curveState.peq.bands[1] = { x: 255, y: 128, q: 2.2, color: '#a855f7', label: 'Band 2 (Low-Mid)' };
        curveState.peq.bands[2] = { x: 385, y: 112, q: 2.8, color: '#eab308', label: 'Band 3 (High-Mid)' };
        curveState.peq.bands[3] = { x: 515, y: 104, q: 2.0, color: '#f97316', label: 'Band 4 (High)' };
      } else if (presetName === 'warm') {
        curveState.peq.hpf = true;
        curveState.peq.lowcut = { x: 52, y: 205 };
        curveState.peq.bands[0] = { x: 135, y: 108, q: 1.8, color: '#06b6d4', label: 'Band 1 (Low)' };
        curveState.peq.bands[1] = { x: 265, y: 118, q: 2.0, color: '#a855f7', label: 'Band 2 (Low-Mid)' };
        curveState.peq.bands[2] = { x: 395, y: 148, q: 2.5, color: '#eab308', label: 'Band 3 (High-Mid)' };
        curveState.peq.bands[3] = { x: 510, y: 132, q: 2.2, color: '#f97316', label: 'Band 4 (High)' };
      } else if (presetName === 'bright') {
        curveState.peq.hpf = true;
        curveState.peq.lowcut = { x: 75, y: 220 };
        curveState.peq.bands[0] = { x: 145, y: 145, q: 2.2, color: '#06b6d4', label: 'Band 1 (Low)' };
        curveState.peq.bands[1] = { x: 270, y: 140, q: 2.5, color: '#a855f7', label: 'Band 2 (Low-Mid)' };
        curveState.peq.bands[2] = { x: 410, y: 105, q: 2.6, color: '#eab308', label: 'Band 3 (High-Mid)' };
        curveState.peq.bands[3] = { x: 530, y: 86, q: 1.8, color: '#f97316', label: 'Band 4 (High)' };
      }
      renderAll();
    }

    function resetCurrentMode() {
      const sel = document.getElementById('presetSelect');
      if (sel) sel.value = 'flat';
      if (curveState.mode === 'peq') {
        curveState.peq.on = true;
        curveState.peq.hpf = true;
        curveState.peq.selected = 0;
        curveState.peq.lowcut = { x: 60, y: 210 };
        curveState.peq.bands = [
          { x: 150, y: 140, q: 2.5, color: '#06b6d4', label: 'Band 1 (Low)' },
          { x: 270, y: 140, q: 2.5, color: '#a855f7', label: 'Band 2 (Low-Mid)' },
          { x: 390, y: 140, q: 2.5, color: '#eab308', label: 'Band 3 (High-Mid)' },
          { x: 510, y: 140, q: 2.5, color: '#f97316', label: 'Band 4 (High)' },
        ];
      } else if (curveState.mode === 'gate') {
        curveState.gate = { on: true, thr: -40, range: 40, atk: 10, rel: 80 };
      } else {
        curveState.comp = { on: true, thr: -20, ratio: 2.5, atk: 25, rel: 140 };
      }
      renderAll();
    }

    document.getElementById('nodeLowcut')?.addEventListener('mousedown', (e) => {
      curveState.peq.selected = 'lowcut';
      draggingTarget = 'lowcut';
      renderHeaderMeta();
      renderKnobsAndReadout();
      e.preventDefault();
    });
    document.getElementById('nodeLowcut')?.addEventListener('touchstart', (e) => {
      curveState.peq.selected = 'lowcut';
      draggingTarget = 'lowcut';
      renderHeaderMeta();
      renderKnobsAndReadout();
      e.preventDefault();
    }, { passive: false });

    for (let i = 0; i < 4; i++) {
      const node = document.getElementById('nodeB' + i);
      const startBand = (e) => {
        curveState.peq.selected = i;
        draggingTarget = 'band_' + i;
        renderAll();
        e.preventDefault();
      };
      node?.addEventListener('mousedown', startBand);
      node?.addEventListener('touchstart', startBand, { passive: false });
    }

    document.getElementById('dynNode1')?.addEventListener('mousedown', (e) => { draggingTarget = 'dyn1'; e.preventDefault(); });
    document.getElementById('dynNode1')?.addEventListener('touchstart', (e) => { draggingTarget = 'dyn1'; e.preventDefault(); }, { passive: false });
    document.getElementById('dynNode2')?.addEventListener('mousedown', (e) => { draggingTarget = 'dyn2'; e.preventDefault(); });
    document.getElementById('dynNode2')?.addEventListener('touchstart', (e) => { draggingTarget = 'dyn2'; e.preventDefault(); }, { passive: false });

    window.addEventListener('mousemove', (e) => handlePointerMove(e.clientX, e.clientY));
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
        if (draggingTarget || activeKnob) e.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('mouseup', () => {
      draggingTarget = null;
      activeKnob = null;
    });
    window.addEventListener('touchend', () => {
      draggingTarget = null;
      activeKnob = null;
    });

    if (graphBox) graphBox.style.touchAction = 'none';

    window.switchMode = switchMode;
    window.applyPreset = applyCurvePreset;
    window.resetCurrentMode = resetCurrentMode;
    window.__curveStudio = {
      togglePeqOn: () => { curveState.peq.on = !curveState.peq.on; renderAll(); },
      toggleHpf: () => { curveState.peq.hpf = !curveState.peq.hpf; renderAll(); },
      selectBand: (idx) => { curveState.peq.selected = idx; renderAll(); },
      toggleGateOn: () => { curveState.gate.on = !curveState.gate.on; renderAll(); },
      toggleCompOn: () => { curveState.comp.on = !curveState.comp.on; renderAll(); },
    };

    renderAll();
  }

  const repositionOnViewportChange = () => {
    if (activeSendDrag?.captureEl && floatingFaderEl && !floatingFaderEl.hidden) {
      const anchor =
        Number.isFinite(activeSendDrag.startX) && Number.isFinite(activeSendDrag.startY)
          ? { x: activeSendDrag.startX, y: activeSendDrag.startY }
          : null;
      positionFloatingFader(activeSendDrag.captureEl, anchor, true);
    }
    if (pickerEl && pickerTriggerEl) {
      closeFxPicker();
    }
  };

  window.addEventListener('scroll', repositionOnViewportChange, { passive: true });
  window.addEventListener('resize', repositionOnViewportChange);

  document.addEventListener('click', (e) => {
    const nameBtn = e.target.closest('.fx-section .knob-name');
    if (nameBtn) {
      e.preventDefault();
      e.stopPropagation();

      const slotEl = nameBtn.closest('.knob-control');
      const chNum = resolveChannelFromSlotEl(slotEl);
      const slNum = Number(slotEl?.dataset?.sendSlot || 1);
      const sState = getSlotState(chNum, slNum);

      if (sState && sState.fx !== 'none') {
        const key = `send:${chNum}:${slNum}`;
        if (isDoubleTap(key)) {
          if (singleClickTimer) {
            clearTimeout(singleClickTimer);
            singleClickTimer = 0;
          }
          closeFxPicker();
          toggleSendSlotBypass(chNum, slNum);
          return;
        }

        if (singleClickTimer) clearTimeout(singleClickTimer);
        singleClickTimer = window.setTimeout(() => {
          singleClickTimer = 0;
          if (nameBtn.isConnected && slotEl?.isConnected) {
            openFxPicker(nameBtn, slotEl);
          }
        }, DOUBLE_TAP_MS);
        return;
      }

      openFxPicker(nameBtn, slotEl);
      return;
    }

    if (pickerEl && !pickerEl.contains(e.target)) {
      closeFxPicker();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeFxPicker();
      hideFloatingFader();
    }
  });

  initSendPanelControls();
  initInsertEffectPicker();
  initCurveStudio();
  eqDetailApi = initEqDetailStudio();

  document
    .querySelectorAll('.channel-send-knob, .fx-section .knob-control[data-send-slot], .knob-control')
    .forEach(initChannelSendKnobDrag);

  [...document.querySelectorAll('.fx-section .knob-row, .knob-row')].forEach((rowEl) => {
    normalizeNoneBars(getChannelIndexForRow(rowEl));
  });

  window.SigitalllSendPanel = {
    open: () => {},
    close: hideFloatingFader,
    openInsertDetail: (slotEl) => openDetailForSlotFn?.(slotEl),
    eqDetail: eqDetailApi,
    applyPreset: applySendPreset,
    applyEffect,
    applyFxToRoute,
    setSlotFeature,
    toggleSendSlotBypass,
    removeSlotFeature,
    pruneSlotBars,
    normalizeNoneBars,
    resetFeatures,
    clearSlotFeature,
    getSlotState: (channelNum, slotNum) => {
      const s = getSlotState(channelNum, slotNum);
      return { ...s, params: { ...s.params } };
    },
    getState: () => {
      const current = getSlotState(sendState.activeChannel, sendState.activeSlot);
      return {
        activeChannel: sendState.activeChannel,
        activeSlot: sendState.activeSlot,
        activeFx: current.fx,
        enabled: current.enabled && !current.bypassed,
        bypassed: current.bypassed,
        pingPong: current.pingPong,
        preset: current.preset,
        params: { ...current.params },
        slots: Object.fromEntries(
          Object.entries(slotStates).map(([k, v]) => [k, { ...v, params: { ...v.params } }])
        ),
        inserts: Object.fromEntries(
          Object.entries(insertStates).map(([k, v]) => [k, v.map((item) => ({ ...item }))])
        ),
        insertDetails: Object.fromEntries(
          Object.entries(insertDetailStates).map(([k, v]) => [k, { ...v }])
        ),
        eqDetail: eqDetailApi?.getState?.() || null,
      };
    },
  };

  window.__sigitalllSendPanel = {
    applyEffect,
    applyFxToRoute,
  };
})();
